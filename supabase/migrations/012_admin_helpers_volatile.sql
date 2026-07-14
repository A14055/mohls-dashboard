-- STABLE + SET LOCAL row_security raises: "SET is not allowed in a non-volatile function" (SQLSTATE 0A000).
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
