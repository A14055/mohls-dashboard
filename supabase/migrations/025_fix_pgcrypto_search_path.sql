-- Fixes runtime error: function gen_random_bytes(integer) does not exist.
-- Cause: SECURITY DEFINER RPCs in 022_db_only_auth.sql declare `SET search_path = public`,
-- but Supabase installs pgcrypto into the `extensions` schema, so gen_random_bytes / crypt /
-- gen_salt are not visible inside the function body.
-- Fix: include `extensions` in the function search_path (covers hosted Supabase) and keep
-- `public` first so own helpers/types resolve unchanged.

SET search_path = public, extensions;

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- end_user_register: identical body to 022, only search_path changed.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_user_register(
  p_display_name text,
  p_phone text,
  p_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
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
-- end_user_login: identical body to 022, only search_path changed.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_user_login(p_phone text, p_password text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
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
