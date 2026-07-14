-- If you already ran 010 before grants were embedded, run this once (or run 009_public_api_grants.sql).
-- Fixes PostgREST: "permission denied for table admins" | "permission denied for table profiles".

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT ON TABLE public.profiles TO anon;
GRANT ALL ON TABLE public.profiles TO postgres, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admins TO authenticated;
GRANT SELECT ON TABLE public.admins TO anon;
GRANT ALL ON TABLE public.admins TO postgres, service_role;

GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated;
