-- Same as mahala_app/supabase/migrations/012_profiles_email_sync_from_auth.sql
-- Admin office detail reads profiles.email for owner email (fetchOfficeAdminDetail).

CREATE OR REPLACE FUNCTION public.sync_profile_email_from_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auth_user_email_sync ON auth.users;
CREATE TRIGGER trg_auth_user_email_sync
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.sync_profile_email_from_auth();

UPDATE public.profiles p
SET email = u.email
FROM auth.users u
WHERE p.id = u.id
  AND u.email IS NOT NULL
  AND btrim(u.email) <> ''
  AND (p.email IS NULL OR btrim(p.email) = '');

COMMENT ON FUNCTION public.sync_profile_email_from_auth() IS
  'Syncs auth.users.email into public.profiles.email on update (e.g. anonymous → email bind).';
