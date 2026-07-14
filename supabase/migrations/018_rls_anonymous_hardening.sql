-- Anonymous JWTs use role "authenticated". Differentiate with auth.jwt()->>'is_anonymous'.
-- Hardens owner/admin paths, validates leads, removes permissive anon lead insert, adds rate limits.
-- Guest → registered: use Supabase linkIdentity / upgrade anonymous user (preserves user id → leads/favorites stay linked).
SET search_path = public;

-- ---------------------------------------------------------------------------
-- JWT helper (use in policies; cheap STABLE)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_is_anonymous()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

COMMENT ON FUNCTION public.auth_is_anonymous() IS
  'True when session is from GoTrue anonymous sign-in. Use in RLS to block owner/admin mutations.';

GRANT EXECUTE ON FUNCTION public.auth_is_anonymous() TO authenticated, anon;

-- ---------------------------------------------------------------------------
-- Profiles: anonymous may only touch directory fields (name/phone/avatar/updated_at)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.profiles_anonymous_update_guard()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF public.auth_is_anonymous() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION 'anonymous_profile_locked_fields' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_anonymous_guard ON public.profiles;
CREATE TRIGGER trg_profiles_anonymous_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_anonymous_update_guard();

-- ---------------------------------------------------------------------------
-- Leads: anti-spam (server-side; complements client debounce)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.leads_enforce_rate_limits()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  dup_recent integer;
  hourly integer;
  daily_guest integer;
BEGIN
  IF NEW.user_id IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'lead_user_must_match_auth' USING ERRCODE = '23514';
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

  IF public.auth_is_anonymous() THEN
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

DROP TRIGGER IF EXISTS trg_leads_rate_limits ON public.leads;
CREATE TRIGGER trg_leads_rate_limits
  BEFORE INSERT ON public.leads
  FOR EACH ROW
  EXECUTE FUNCTION public.leads_enforce_rate_limits();

-- ---------------------------------------------------------------------------
-- Admins (no anonymous reads — avoids probing admin surface)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS admins_select ON public.admins;
CREATE POLICY admins_select_registered ON public.admins FOR SELECT TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND (profile_id = auth.uid() OR public.is_admin(auth.uid()))
  );

DROP POLICY IF EXISTS admins_manage_super ON public.admins;
CREATE POLICY admins_manage_super ON public.admins FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND public.is_super_admin(auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND public.is_super_admin(auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Taxonomy admin writes (registered staff only)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS cities_admin_write ON public.cities;
CREATE POLICY cities_admin_write ON public.cities FOR INSERT TO authenticated
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS cities_admin_upd ON public.cities;
CREATE POLICY cities_admin_upd ON public.cities FOR UPDATE TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS cities_admin_del ON public.cities;
CREATE POLICY cities_admin_del ON public.cities FOR DELETE TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS categories_admin_all ON public.categories;
CREATE POLICY categories_admin_all ON public.categories FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS financing_admin_all ON public.financing_types;
CREATE POLICY financing_admin_all ON public.financing_types FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- Offices: owner/admin mutations require non-anonymous session
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS offices_admin_all ON public.offices;
CREATE POLICY offices_admin_all ON public.offices FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS offices_owner_select ON public.offices;
CREATE POLICY offices_owner_select ON public.offices FOR SELECT TO authenticated
  USING (NOT public.auth_is_anonymous() AND owner_id = auth.uid());

DROP POLICY IF EXISTS offices_owner_ins ON public.offices;
CREATE POLICY offices_owner_ins ON public.offices FOR INSERT TO authenticated
  WITH CHECK (NOT public.auth_is_anonymous() AND owner_id = auth.uid());

DROP POLICY IF EXISTS offices_owner_upd ON public.offices;
DROP POLICY IF EXISTS offices_owner_update_non_approved ON public.offices;
DROP POLICY IF EXISTS offices_owner_update_approved_display ON public.offices;

CREATE POLICY offices_owner_update_non_approved ON public.offices FOR UPDATE TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND owner_id = auth.uid()
    AND moderation_status IN ('draft', 'submitted', 'pending_review', 'rejected')
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND owner_id = auth.uid()
    AND moderation_status <> 'approved'
    AND moderation_status <> 'suspended'
  );

CREATE POLICY offices_owner_update_approved_display ON public.offices FOR UPDATE TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND owner_id = auth.uid()
    AND moderation_status = 'approved'
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND owner_id = auth.uid()
    AND moderation_status IN ('approved', 'pending_review')
  );

-- ---------------------------------------------------------------------------
-- Junctions + submissions + documents
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS oft_admin ON public.office_financing_types;
CREATE POLICY oft_admin ON public.office_financing_types FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS ofc_admin ON public.office_categories;
CREATE POLICY ofc_admin ON public.office_categories FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS office_categories_owner_all ON public.office_categories;
CREATE POLICY office_categories_owner_all ON public.office_categories FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS office_financing_types_owner_all ON public.office_financing_types;
CREATE POLICY office_financing_types_owner_all ON public.office_financing_types FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS subs_admin ON public.office_submissions;
CREATE POLICY subs_admin ON public.office_submissions FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS subs_owner_read ON public.office_submissions;
CREATE POLICY subs_owner_read ON public.office_submissions FOR SELECT TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND EXISTS (SELECT 1 FROM public.offices o WHERE o.id = office_id AND o.owner_id = auth.uid())
  );

DROP POLICY IF EXISTS docs_admin ON public.office_documents;
CREATE POLICY docs_admin ON public.office_documents FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS docs_owner_rw ON public.office_documents;
CREATE POLICY docs_owner_rw ON public.office_documents FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND EXISTS (SELECT 1 FROM public.offices o WHERE o.id = office_id AND o.owner_id = auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND EXISTS (SELECT 1 FROM public.offices o WHERE o.id = office_id AND o.owner_id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Leads: strict INSERT + remove permissive anon policy (if present)
-- ---------------------------------------------------------------------------
-- Column from migration 014; required by policy below. Safe if already applied.
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS service_context text;

DROP POLICY IF EXISTS leads_insert ON public.leads;
DROP POLICY IF EXISTS leads_insert_anon ON public.leads;

CREATE POLICY leads_insert_authenticated ON public.leads FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND user_id IS NOT NULL
    AND source = 'app'
    AND length(trim(office_name)) > 0
    AND length(trim(office_name)) <= 200
    AND (city IS NULL OR char_length(trim(city)) <= 120)
    AND (service_context IS NULL OR char_length(service_context) <= 1200)
    AND contact_type IN ('whatsapp', 'phone')
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id
        AND o.moderation_status = 'approved'
        AND o.visibility_published = true
    )
  );

DROP POLICY IF EXISTS leads_select_own_or_admin ON public.leads;
CREATE POLICY leads_select_own_or_admin ON public.leads FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()) OR user_id = auth.uid());

DROP POLICY IF EXISTS leads_admin_all ON public.leads;
CREATE POLICY leads_admin_all ON public.leads FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- Notifications: no client INSERT via anon JWT; read/update own only
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS notif_own ON public.notifications;
DROP POLICY IF EXISTS notif_admin ON public.notifications;

CREATE POLICY notif_select_own ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY notif_update_own ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY notif_delete_own ON public.notifications FOR DELETE TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY notif_admin_all ON public.notifications FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- Activity logs + app settings admin (registered super_admin per 010)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS activity_admin_select ON public.activity_logs;
CREATE POLICY activity_admin_select ON public.activity_logs FOR SELECT TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS activity_admin_insert ON public.activity_logs;
CREATE POLICY activity_admin_insert ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS settings_admin_all ON public.app_settings;
CREATE POLICY settings_admin_all ON public.app_settings FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND public.is_super_admin(auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND public.is_super_admin(auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Favorites: admin browse hardened
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS fav_admin ON public.favorites;
CREATE POLICY fav_admin ON public.favorites FOR SELECT TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));

-- Banners table is optional (created in mahala_app 005 / full_setup); skip if missing.
DO $b$
BEGIN
  IF to_regclass('public.banners') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS banners_admin_all ON public.banners';
    EXECUTE $p$
CREATE POLICY banners_admin_all ON public.banners FOR ALL TO authenticated
  USING (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()))
  WITH CHECK (NOT public.auth_is_anonymous() AND public.is_admin(auth.uid()));
    $p$;
  END IF;
END
$b$;

-- ---------------------------------------------------------------------------
-- Storage: block anonymous uploads (owner/admin paths)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS office_logos_admin_all ON storage.objects;
CREATE POLICY office_logos_admin_all ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-logos'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-logos'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS office_covers_admin_all ON storage.objects;
CREATE POLICY office_covers_admin_all ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-covers'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-covers'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS banners_admin_all ON storage.objects;
CREATE POLICY banners_admin_all ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'banners'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'banners'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS office_logos_owner_rw ON storage.objects;
CREATE POLICY office_logos_owner_rw ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-logos'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-logos'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS office_covers_owner_rw ON storage.objects;
CREATE POLICY office_covers_owner_rw ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-covers'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-covers'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );
