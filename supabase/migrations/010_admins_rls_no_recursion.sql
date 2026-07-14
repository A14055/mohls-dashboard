-- RLS on auth session user still applies inside plain SECURITY DEFINER SQL against public.admins,
-- which made policies on admins recurse (is_admin + admins_manage_super subqueries).
-- Must be VOLATILE: SET LOCAL row_security is invalid in STABLE/IMMUTABLE (Postgres 0A000).
SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_admin(check_uid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SET LOCAL row_security TO off;
  RETURN EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.profile_id = check_uid AND a.active = true
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin(check_uid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  SET LOCAL row_security TO off;
  RETURN EXISTS (
    SELECT 1 FROM public.admins a
    WHERE a.profile_id = check_uid AND a.active = true AND a.role = 'super_admin'
  );
END;
$$;

DROP POLICY IF EXISTS admins_manage_super ON public.admins;
CREATE POLICY admins_manage_super ON public.admins FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

DROP POLICY IF EXISTS settings_admin_all ON public.app_settings;
CREATE POLICY settings_admin_all ON public.app_settings FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- PostgREST needs table privileges in addition to RLS; replaces may leave roles without EXECUTE on helpers.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.profiles TO anon;
GRANT ALL ON TABLE public.profiles TO postgres, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admins TO authenticated;
GRANT SELECT ON TABLE public.admins TO anon;
GRANT ALL ON TABLE public.admins TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated;
