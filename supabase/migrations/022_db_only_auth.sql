-- End-user accounts without auth.users row: profiles.id is standalone UUID.
-- Auth is password + server-issued auth_token (RLS-friendly via SECURITY DEFINER RPCs).
-- Owners keep Supabase Auth; their profiles.id still equals auth.users.id.

SET search_path = public;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1) Drop FK so end_user rows can exist without auth.users
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- ---------------------------------------------------------------------------
-- 2) Columns for DB-only auth
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS auth_token TEXT,
  ADD COLUMN IF NOT EXISTS token_expires_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- 3) Phone unique for end users only (normalized 966… in app + RPC)
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS idx_profiles_phone_end_user;
CREATE UNIQUE INDEX idx_profiles_phone_end_user
  ON public.profiles (phone)
  WHERE role = 'end_user' AND phone IS NOT NULL AND btrim(phone) <> '';

-- ---------------------------------------------------------------------------
-- 4) Helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.normalize_sa_phone_digits(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  d text := regexp_replace(coalesce(p_raw, ''), '\D', '', 'g');
BEGIN
  IF d LIKE '966%' AND length(d) >= 12 THEN
    RETURN d;
  END IF;
  IF d LIKE '05%' AND length(d) >= 10 THEN
    RETURN '966' || substring(d from 2);
  END IF;
  IF length(d) = 9 AND substring(d, 1, 1) = '5' THEN
    RETURN '966' || d;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_from_token(request_token text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id
  FROM public.profiles p
  WHERE p.auth_token = request_token
    AND p.token_expires_at > now()
    AND p.role = 'end_user'::public.app_profile_role
  LIMIT 1;
$$;

COMMENT ON FUNCTION public.current_user_from_token(text) IS
  'Returns profiles.id for a valid end_user auth_token; used by SECURITY DEFINER RPCs.';

GRANT EXECUTE ON FUNCTION public.current_user_from_token(text) TO anon;
GRANT EXECUTE ON FUNCTION public.current_user_from_token(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5) Leads trigger: allow inserts from end_user RPC (no auth.uid())
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.leads_enforce_rate_limits()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  dup_recent integer;
  hourly integer;
  daily_guest integer;
  ctx text;
BEGIN
  ctx := coalesce(nullif(trim(current_setting('app.lead_insert_context', true)), ''), '');

  IF ctx IS DISTINCT FROM 'end_user_rpc' THEN
    IF NEW.user_id IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'lead_user_must_match_auth' USING ERRCODE = '23514';
    END IF;
  END IF;

  SELECT count(*)::integer INTO dup_recent
  FROM public.leads
  WHERE user_id = NEW.user_id
    AND office_id = NEW.office_id
    AND created_at > now() - interval '90 seconds';

  IF dup_recent >= 1 THEN
    RAISE EXCEPTION 'lead_duplicate_cooldown_90s' USING ERRCODE = '23514';
  END IF;

  SELECT count(*)::integer INTO hourly
  FROM public.leads
  WHERE user_id = NEW.user_id
    AND created_at > now() - interval '1 hour';

  IF hourly >= 50 THEN
    RAISE EXCEPTION 'lead_hourly_quota' USING ERRCODE = '23514';
  END IF;

  IF ctx IS DISTINCT FROM 'end_user_rpc' AND public.auth_is_anonymous() THEN
    SELECT count(*)::integer INTO daily_guest
    FROM public.leads
    WHERE user_id = NEW.user_id
      AND created_at > now() - interval '24 hours';
    IF daily_guest >= 100 THEN
      RAISE EXCEPTION 'lead_guest_daily_quota' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6) RPC: register
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_user_register(
  p_display_name text,
  p_phone text,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text := public.normalize_sa_phone_digits(p_phone);
  v_id uuid := gen_random_uuid();
  v_token text := encode(gen_random_bytes(32), 'hex');
  v_exp timestamptz := now() + interval '30 days';
BEGIN
  IF length(trim(coalesce(p_display_name, ''))) < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_NAME');
  END IF;
  IF length(coalesce(p_password, '')) < 6 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'WEAK_PASSWORD');
  END IF;
  IF v_phone IS NULL OR length(v_phone) < 12 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_PHONE');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles x
    WHERE x.phone = v_phone AND x.role = 'end_user'::public.app_profile_role
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'PHONE_EXISTS');
  END IF;

  INSERT INTO public.profiles (
    id,
    display_name,
    phone,
    role,
    status,
    password_hash,
    auth_token,
    token_expires_at,
    email
  )
  VALUES (
    v_id,
    trim(p_display_name),
    v_phone,
    'end_user'::public.app_profile_role,
    'active',
    crypt(p_password, gen_salt('bf')),
    v_token,
    v_exp,
    NULL
  );

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_id,
    'auth_token', v_token,
    'expires_at', v_exp,
    'display_name', trim(p_display_name),
    'phone', v_phone
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'PHONE_EXISTS');
END;
$$;

GRANT EXECUTE ON FUNCTION public.end_user_register(text, text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.end_user_register(text, text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7) RPC: login
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_user_login(p_phone text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text := public.normalize_sa_phone_digits(p_phone);
  v_row public.profiles%ROWTYPE;
  v_token text;
  v_exp timestamptz := now() + interval '30 days';
BEGIN
  IF v_phone IS NULL OR length(v_phone) < 12 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_PHONE');
  END IF;

  SELECT * INTO v_row
  FROM public.profiles p
  WHERE p.phone = v_phone
    AND p.role = 'end_user'::public.app_profile_role
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'USER_NOT_FOUND');
  END IF;

  IF v_row.status IS DISTINCT FROM 'active' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'ACCOUNT_BLOCKED');
  END IF;

  IF v_row.password_hash IS NULL OR v_row.password_hash = ''
     OR crypt(coalesce(p_password, ''), v_row.password_hash) IS DISTINCT FROM v_row.password_hash THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_CREDENTIALS');
  END IF;

  v_token := encode(gen_random_bytes(32), 'hex');

  UPDATE public.profiles
  SET auth_token = v_token,
      token_expires_at = v_exp,
      updated_at = now()
  WHERE id = v_row.id;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_row.id,
    'auth_token', v_token,
    'expires_at', v_exp,
    'display_name', v_row.display_name,
    'phone', v_row.phone
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.end_user_login(text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.end_user_login(text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8) RPC: logout (invalidate token)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_user_logout(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET auth_token = NULL,
      token_expires_at = NULL,
      updated_at = now()
  WHERE auth_token = p_token
    AND role = 'end_user'::public.app_profile_role;
  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.end_user_logout(text) TO anon;
GRANT EXECUTE ON FUNCTION public.end_user_logout(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9) RPC: submit lead as end user (bypasses auth.uid() check via session flag)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_user_submit_lead(
  p_token text,
  p_office_id uuid,
  p_office_name text,
  p_city text,
  p_contact_type public.contact_type,
  p_service_context text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := public.current_user_from_token(p_token);
  v_city text := nullif(trim(coalesce(p_city, '')), '');
  v_name text := trim(coalesce(p_office_name, ''));
  v_ctx text := nullif(trim(coalesce(p_service_context, '')), '');
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_SESSION');
  END IF;

  IF length(v_name) = 0 OR length(v_name) > 200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_OFFICE_NAME');
  END IF;

  IF v_city IS NOT NULL AND char_length(v_city) > 120 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_CITY');
  END IF;

  IF v_ctx IS NOT NULL AND char_length(v_ctx) > 1200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_SERVICE_CONTEXT');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.offices o
    WHERE o.id = p_office_id
      AND o.moderation_status = 'approved'
      AND o.visibility_published = true
  ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'OFFICE_NOT_PUBLISHED');
  END IF;

  PERFORM set_config('app.lead_insert_context', 'end_user_rpc', true);

  INSERT INTO public.leads (
    user_id,
    office_id,
    office_name,
    city,
    contact_type,
    source,
    service_context
  )
  VALUES (
    v_uid,
    p_office_id,
    v_name,
    v_city,
    p_contact_type,
    'app',
    v_ctx
  );

  RETURN jsonb_build_object('ok', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('ok', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.end_user_submit_lead(text, uuid, text, text, public.contact_type, text) TO anon;
GRANT EXECUTE ON FUNCTION public.end_user_submit_lead(text, uuid, text, text, public.contact_type, text) TO authenticated;

COMMENT ON FUNCTION public.end_user_submit_lead IS
  'Inserts a lead row for a DB-only end user; uses set_config for leads_enforce_rate_limits.';
