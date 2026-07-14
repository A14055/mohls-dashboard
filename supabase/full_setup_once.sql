-- =============================================================================
-- AUTO-GENERATED — لا تُعدَّل يدوياً؛ شغّل: bash build_full_setup_once.sh
-- ادمن تجريبي: admin@muhla.local / MuhlaDash#2026!
-- يتخطى migrations/002_storage.sql (مجرد تعليقات).
-- =============================================================================

-- === migrations/001_initial_schema.sql ===

-- Muhla Admin / Mobile — PostgreSQL schema for Supabase
-- Apply in Supabase SQL Editor or: supabase db push

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.app_profile_role AS ENUM ('end_user', 'office_owner');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.admin_role AS ENUM ('super_admin', 'moderator', 'viewer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.office_moderation_status AS ENUM (
    'draft',
    'submitted',
    'pending_review',
    'approved',
    'rejected',
    'suspended'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.submission_status AS ENUM (
    'draft',
    'submitted',
    'pending_review',
    'approved',
    'rejected',
    'changes_requested'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.document_review_status AS ENUM (
    'pending_upload',
    'pending_review',
    'approved',
    'rejected'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.contact_type AS ENUM ('whatsapp', 'phone');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  role public.app_profile_role NOT NULL DEFAULT 'end_user',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked', 'deactivated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles (status);

-- ---------------------------------------------------------------------------
-- Admins (dashboard access)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admins (
  profile_id UUID PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  role public.admin_role NOT NULL DEFAULT 'viewer',
  active BOOLEAN NOT NULL DEFAULT true,
  invited_at TIMESTAMPTZ,
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admins_active ON public.admins (active);

-- ---------------------------------------------------------------------------
-- Taxonomies
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar TEXT NOT NULL,
  name_en TEXT,
  region TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar TEXT NOT NULL,
  name_en TEXT,
  slug TEXT UNIQUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.financing_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar TEXT NOT NULL,
  name_en TEXT,
  slug TEXT UNIQUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Offices
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  phone TEXT,
  whatsapp TEXT,
  city_id UUID REFERENCES public.cities (id),
  city_name_snapshot TEXT,
  description TEXT,
  logo_url TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  moderation_status public.office_moderation_status NOT NULL DEFAULT 'draft',
  visibility_published BOOLEAN NOT NULL DEFAULT false,
  priority INT NOT NULL DEFAULT 0,
  rating NUMERIC(4, 2) NOT NULL DEFAULT 0,
  is_fast_execution BOOLEAN NOT NULL DEFAULT false,
  review_notes_owner TEXT,
  review_notes_admin TEXT,
  rejection_reason TEXT,
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles (id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_offices_owner ON public.offices (owner_id);
CREATE INDEX IF NOT EXISTS idx_offices_moderation ON public.offices (moderation_status);
CREATE INDEX IF NOT EXISTS idx_offices_city ON public.offices (city_id);
CREATE INDEX IF NOT EXISTS idx_offices_published ON public.offices (visibility_published, moderation_status);

CREATE TABLE IF NOT EXISTS public.office_financing_types (
  office_id UUID NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  financing_type_id UUID NOT NULL REFERENCES public.financing_types (id) ON DELETE CASCADE,
  PRIMARY KEY (office_id, financing_type_id)
);

CREATE TABLE IF NOT EXISTS public.office_categories (
  office_id UUID NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories (id) ON DELETE CASCADE,
  PRIMARY KEY (office_id, category_id)
);

-- ---------------------------------------------------------------------------
-- Submissions (audit / versioning)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.office_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id UUID NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  version INT NOT NULL,
  status public.submission_status NOT NULL DEFAULT 'draft',
  payload_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  reviewer_notes_internal TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  UNIQUE (office_id, version)
);

CREATE INDEX IF NOT EXISTS idx_office_submissions_office ON public.office_submissions (office_id);

-- ---------------------------------------------------------------------------
-- Documents metadata (files in Storage)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.office_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  office_id UUID NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  submission_id UUID REFERENCES public.office_submissions (id) ON DELETE SET NULL,
  document_key TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_name TEXT,
  mime_type TEXT,
  file_size BIGINT,
  review_status public.document_review_status NOT NULL DEFAULT 'pending_review',
  rejection_reason TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles (id)
);

CREATE INDEX IF NOT EXISTS idx_office_documents_office ON public.office_documents (office_id);

-- ---------------------------------------------------------------------------
-- Leads / Favorites / Notifications
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  office_id UUID NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  office_name TEXT NOT NULL,
  city TEXT,
  contact_type public.contact_type NOT NULL,
  source TEXT NOT NULL DEFAULT 'app',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_leads_office ON public.leads (office_id);
CREATE INDEX IF NOT EXISTS idx_leads_created ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user ON public.leads (user_id);

CREATE TABLE IF NOT EXISTS public.favorites (
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  office_id UUID NOT NULL REFERENCES public.offices (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, office_id)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT,
  body TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Activity logs (admin audit)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  entity_name TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_created ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_actor ON public.activity_logs (actor_id);

-- ---------------------------------------------------------------------------
-- App settings (key-value)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.profiles (id)
);

-- ---------------------------------------------------------------------------
-- Helper: is admin (VOLATILE: SET LOCAL row_security is not allowed in STABLE/IMMUTABLE.)
-- ---------------------------------------------------------------------------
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

CREATE OR REPLACE FUNCTION public.is_office_owner(check_uid UUID, check_office UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.offices o
    WHERE o.id = check_office AND o.owner_id = check_uid
  );
$$;

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(COALESCE(NEW.email::text, ''), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financing_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_financing_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- DROP first so this migration is safe to re-run (e.g. full_setup_once.sql on existing DB).
DROP POLICY IF EXISTS profiles_select_self ON public.profiles;
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
DROP POLICY IF EXISTS admins_select ON public.admins;
DROP POLICY IF EXISTS admins_manage_super ON public.admins;
DROP POLICY IF EXISTS cities_public_read ON public.cities;
DROP POLICY IF EXISTS cities_admin_write ON public.cities;
DROP POLICY IF EXISTS cities_admin_upd ON public.cities;
DROP POLICY IF EXISTS cities_admin_del ON public.cities;
DROP POLICY IF EXISTS categories_public_read ON public.categories;
DROP POLICY IF EXISTS categories_admin_all ON public.categories;
DROP POLICY IF EXISTS financing_public_read ON public.financing_types;
DROP POLICY IF EXISTS financing_admin_all ON public.financing_types;
DROP POLICY IF EXISTS offices_admin_all ON public.offices;
DROP POLICY IF EXISTS offices_owner_select ON public.offices;
DROP POLICY IF EXISTS offices_owner_ins ON public.offices;
DROP POLICY IF EXISTS offices_owner_upd ON public.offices;
DROP POLICY IF EXISTS offices_public_browse ON public.offices;
DROP POLICY IF EXISTS oft_admin ON public.office_financing_types;
DROP POLICY IF EXISTS oft_public_read ON public.office_financing_types;
DROP POLICY IF EXISTS ofc_admin ON public.office_categories;
DROP POLICY IF EXISTS ofc_public_read ON public.office_categories;
DROP POLICY IF EXISTS subs_admin ON public.office_submissions;
DROP POLICY IF EXISTS subs_owner_read ON public.office_submissions;
DROP POLICY IF EXISTS docs_admin ON public.office_documents;
DROP POLICY IF EXISTS docs_owner_rw ON public.office_documents;
DROP POLICY IF EXISTS leads_insert ON public.leads;
DROP POLICY IF EXISTS leads_select_own_or_admin ON public.leads;
DROP POLICY IF EXISTS leads_admin_all ON public.leads;
DROP POLICY IF EXISTS fav_own ON public.favorites;
DROP POLICY IF EXISTS fav_admin ON public.favorites;
DROP POLICY IF EXISTS notif_own ON public.notifications;
DROP POLICY IF EXISTS notif_admin ON public.notifications;
DROP POLICY IF EXISTS activity_admin_select ON public.activity_logs;
DROP POLICY IF EXISTS activity_admin_insert ON public.activity_logs;
DROP POLICY IF EXISTS settings_public_read_placeholder ON public.app_settings;
DROP POLICY IF EXISTS settings_admin_all ON public.app_settings;

-- Profiles: user reads self; admin reads all
CREATE POLICY profiles_select_self ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin(auth.uid()));

-- Admins: each user may read their own membership row; admins may read all (for staff lists)
CREATE POLICY admins_select ON public.admins FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY admins_manage_super ON public.admins FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- Taxonomies: public read, admin write
CREATE POLICY cities_public_read ON public.cities FOR SELECT TO authenticated USING (true);
CREATE POLICY cities_admin_write ON public.cities FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY cities_admin_upd ON public.cities FOR UPDATE TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY cities_admin_del ON public.cities FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE POLICY categories_public_read ON public.categories FOR SELECT TO authenticated USING (true);
CREATE POLICY categories_admin_all ON public.categories FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY financing_public_read ON public.financing_types FOR SELECT TO authenticated USING (true);
CREATE POLICY financing_admin_all ON public.financing_types FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Offices
CREATE POLICY offices_admin_all ON public.offices FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY offices_owner_select ON public.offices FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

CREATE POLICY offices_owner_ins ON public.offices FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY offices_owner_upd ON public.offices FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND moderation_status IN ('draft', 'rejected'));

-- End-users: browse approved + published only
CREATE POLICY offices_public_browse ON public.offices FOR SELECT TO authenticated
  USING (
    moderation_status = 'approved' AND visibility_published = true
  );

-- Junctions follow office access (simplified: admin all, mirror office policies via EXISTS)
CREATE POLICY oft_admin ON public.office_financing_types FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY oft_public_read ON public.office_financing_types FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id
        AND (
          (o.moderation_status = 'approved' AND o.visibility_published)
          OR o.owner_id = auth.uid()
        )
    )
  );

CREATE POLICY ofc_admin ON public.office_categories FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY ofc_public_read ON public.office_categories FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id
        AND (
          (o.moderation_status = 'approved' AND o.visibility_published)
          OR o.owner_id = auth.uid()
        )
    )
  );

-- Submissions & documents
CREATE POLICY subs_admin ON public.office_submissions FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY subs_owner_read ON public.office_submissions FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.offices o WHERE o.id = office_id AND o.owner_id = auth.uid())
  );

CREATE POLICY docs_admin ON public.office_documents FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY docs_owner_rw ON public.office_documents FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.offices o WHERE o.id = office_id AND o.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.offices o WHERE o.id = office_id AND o.owner_id = auth.uid())
  );

-- Leads: insert by authenticated users (mobile); admins read all
CREATE POLICY leads_insert ON public.leads FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY leads_select_own_or_admin ON public.leads FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()) OR user_id = auth.uid());

CREATE POLICY leads_admin_all ON public.leads FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Favorites
CREATE POLICY fav_own ON public.favorites FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY fav_admin ON public.favorites FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- Notifications
CREATE POLICY notif_own ON public.notifications FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY notif_admin ON public.notifications FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Activity logs: admin only (+ insert own for app if needed — here admin inserts only)
CREATE POLICY activity_admin_select ON public.activity_logs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY activity_admin_insert ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

-- Settings: authenticated read minimal — only admins full
CREATE POLICY settings_public_read_placeholder ON public.app_settings FOR SELECT TO authenticated
  USING (key NOT LIKE 'secret.%');

CREATE POLICY settings_admin_all ON public.app_settings FOR ALL TO authenticated
  USING (public.is_super_admin(auth.uid()))
  WITH CHECK (public.is_super_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage policies (run after creating buckets: office-images, office-documents)
-- Enable in Dashboard → Storage → New bucket → public:false
-- ---------------------------------------------------------------------------
-- See supabase/migrations/002_storage.sql

-- === migrations/003_activity_logs_actor_guard.sql ===

-- Ensure audit rows cannot spoof another administrator’s identity via RLS.

DROP POLICY IF EXISTS activity_admin_insert ON public.activity_logs;

CREATE POLICY activity_admin_insert ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    AND actor_id = auth.uid()
  );

-- === migrations/004_storage_office_buckets.sql ===

-- Private buckets + RLS aligned with admin-hub uploads (anon key + authenticated JWT).

INSERT INTO storage.buckets (id, name, public)
VALUES ('office-images', 'office-images', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('office-documents', 'office-documents', false)
ON CONFLICT (id) DO NOTHING;

-- storage.objects expects policies on role "authenticated" (Supabase JWT users).

DROP POLICY IF EXISTS "admins_manage_office_images_v1" ON storage.objects;
CREATE POLICY "admins_manage_office_images_v1" ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'office-images'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'office-images'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "admins_manage_office_documents_v1" ON storage.objects;
CREATE POLICY "admins_manage_office_documents_v1" ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'office-documents'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'office-documents'
    AND public.is_admin(auth.uid())
  );

-- Office owners operate under path: offices/<office_uuid>/...

DROP POLICY IF EXISTS "owners_rw_office_images_v1" ON storage.objects;
CREATE POLICY "owners_rw_office_images_v1" ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'office-images'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'office-images'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "owners_rw_office_documents_v1" ON storage.objects;
CREATE POLICY "owners_rw_office_documents_v1" ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'office-documents'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'office-documents'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );

-- === migrations/007_cities_slug.sql ===

-- City slugs for public catalog + deterministic seed upserts.
ALTER TABLE public.cities ADD COLUMN IF NOT EXISTS slug TEXT;

DO $$
BEGIN
  ALTER TABLE public.cities ADD CONSTRAINT cities_slug_key UNIQUE (slug);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- === migrations/008_admins_select_own_row.sql ===

-- Allow dashboard login: read own admins row without depending on is_admin() + nested RLS.
DROP POLICY IF EXISTS admins_select ON public.admins;
CREATE POLICY admins_select ON public.admins FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin(auth.uid()));

-- === migrations/009_public_api_grants.sql ===

-- PostgREST requires base privileges on tables; RLS still filters rows per role.
-- Fixes: "permission denied for table ... TO anon/authenticated/service_role".

GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated, service_role;

-- === migrations/010_admins_rls_no_recursion.sql ===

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

-- === migrations/011_admins_rest_grants.sql ===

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

-- === migrations/012_admin_helpers_volatile.sql ===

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

-- === mahala_app migrations/005_mobile_banners_and_office_media.sql ===

-- Banners for Flutter home carousel + optional office imagery/filters alignment.
-- Run after 001_* in Supabase SQL Editor.

-- ---------------------------------------------------------------------------
-- Banners
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_ar TEXT NOT NULL,
  subtitle_ar TEXT,
  image_url TEXT NOT NULL,
  link_url TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_banners_active_sort ON public.banners (active, sort_order DESC);

ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS banners_public_read_authenticated ON public.banners;
CREATE POLICY banners_public_read_authenticated ON public.banners FOR SELECT TO authenticated USING (active = true);

DROP POLICY IF EXISTS banners_public_read_anon ON public.banners;
CREATE POLICY banners_public_read_anon ON public.banners FOR SELECT TO anon USING (active = true);

DROP POLICY IF EXISTS banners_admin_all ON public.banners;
CREATE POLICY banners_admin_all ON public.banners FOR ALL TO authenticated
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- Office optional fields (Flutter filters / visuals)
-- ---------------------------------------------------------------------------
ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT;

ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS installment_label TEXT;

ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS down_payment_percent NUMERIC(5, 2);

ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS annual_interest_percent NUMERIC(6, 3);

-- === mahala_app migrations/006_storage_buckets_owner_rls.sql ===

-- Storage buckets (logos / covers / banners) + owner junction writes + office owner update split.
-- Apply after 001 + 004 + 005.

-- ---------------------------------------------------------------------------
-- Buckets (public read for marketplace image URLs)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('office-logos', 'office-logos', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

INSERT INTO storage.buckets (id, name, public)
VALUES ('office-covers', 'office-covers', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

INSERT INTO storage.buckets (id, name, public)
VALUES ('banners', 'banners', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- ---------------------------------------------------------------------------
-- Storage policies: public read market images + admin manage + owner prefix
-- Path convention: offices/{office_uuid}/...
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS office_logos_public_read ON storage.objects;
CREATE POLICY office_logos_public_read_anon ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'office-logos');
CREATE POLICY office_logos_public_read_auth ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'office-logos');

DROP POLICY IF EXISTS office_covers_public_read ON storage.objects;
CREATE POLICY office_covers_public_read_anon ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'office-covers');
CREATE POLICY office_covers_public_read_auth ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'office-covers');

DROP POLICY IF EXISTS banners_public_read ON storage.objects;
CREATE POLICY banners_public_read_anon ON storage.objects FOR SELECT TO anon USING (bucket_id = 'banners');
CREATE POLICY banners_public_read_auth ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'banners');

DROP POLICY IF EXISTS office_logos_admin_all ON storage.objects;
CREATE POLICY office_logos_admin_all ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'office-logos' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'office-logos' AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS office_covers_admin_all ON storage.objects;
CREATE POLICY office_covers_admin_all ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'office-covers' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'office-covers' AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS banners_admin_all ON storage.objects;
CREATE POLICY banners_admin_all ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'banners' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'banners' AND public.is_admin(auth.uid()));

DROP POLICY IF EXISTS office_logos_owner_rw ON storage.objects;
CREATE POLICY office_logos_owner_rw ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'office-logos'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'office-logos'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS office_covers_owner_rw ON storage.objects;
CREATE POLICY office_covers_owner_rw ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'office-covers'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'office-covers'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Offices: owner may update profile while approved (cannot self-approve)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS offices_owner_upd ON public.offices;

CREATE POLICY offices_owner_update_non_approved ON public.offices FOR UPDATE TO authenticated
  USING (
    owner_id = auth.uid()
    AND moderation_status IN ('draft', 'submitted', 'pending_review', 'rejected')
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND moderation_status <> 'approved'
    AND moderation_status <> 'suspended'
  );

CREATE POLICY offices_owner_update_approved_display ON public.offices FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND moderation_status = 'approved')
  WITH CHECK (owner_id = auth.uid() AND moderation_status = 'approved');

-- ---------------------------------------------------------------------------
-- Junctions: owners manage rows for offices they own
-- ---------------------------------------------------------------------------
CREATE POLICY office_categories_owner_all ON public.office_categories FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  );

CREATE POLICY office_financing_types_owner_all ON public.office_financing_types FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- Anon reads (browse without authenticated session if project enables anon RPC)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS cities_public_read_anon ON public.cities;
CREATE POLICY cities_public_read_anon ON public.cities FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS categories_public_read_anon ON public.categories;
CREATE POLICY categories_public_read_anon ON public.categories FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS financing_public_read_anon ON public.financing_types;
CREATE POLICY financing_public_read_anon ON public.financing_types FOR SELECT TO anon USING (true);

DROP POLICY IF EXISTS offices_public_browse_anon ON public.offices;
CREATE POLICY offices_public_browse_anon ON public.offices FOR SELECT TO anon USING (
  moderation_status = 'approved' AND visibility_published = true
);

DROP POLICY IF EXISTS oft_public_read_anon ON public.office_financing_types;
CREATE POLICY oft_public_read_anon ON public.office_financing_types FOR SELECT TO anon USING (
  EXISTS (
    SELECT 1 FROM public.offices o
    WHERE o.id = office_id
      AND o.moderation_status = 'approved'
      AND o.visibility_published = true
  )
);

DROP POLICY IF EXISTS ofc_public_read_anon ON public.office_categories;
CREATE POLICY ofc_public_read_anon ON public.office_categories FOR SELECT TO anon USING (
  EXISTS (
    SELECT 1 FROM public.offices o
    WHERE o.id = office_id
      AND o.moderation_status = 'approved'
      AND o.visibility_published = true
  )
);

DROP POLICY IF EXISTS leads_insert_anon ON public.leads;
CREATE POLICY leads_insert_anon ON public.leads FOR INSERT TO anon WITH CHECK (true);

-- === migrations/013_reapply_rest_grants.sql ===

-- PostgREST: 42501 permission denied — tables created AFTER migrations/009 did not inherit ALL TABLES grants.
-- Run once on hosted DB (Dashboard → SQL). Safe to repeat.
--
-- Applies to anon/authenticated/service_role reading offices, leads, joins, banners tables from later migrations.

GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;

GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated, service_role;

-- === seed_data_only_fragment.sql ===

-- Fragment: rows + auth bootstrap appended after migrations in full_setup_once.sql.
-- عدِّل ثم bash build_full_setup_once.sh؛ أو عدِّل seed.sql وانسخ المنطق الموازي لهنا.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Cities
INSERT INTO public.cities (id, name_ar, name_en, slug, sort_order)
VALUES
(gen_random_uuid(), 'الرياض', 'Riyadh', 'riyadh', 0),
(gen_random_uuid(), 'جدة', 'Jeddah', 'jeddah', 0),
(gen_random_uuid(), 'مكة المكرمة', 'Makkah', 'makkah', 0),
(gen_random_uuid(), 'المدينة المنورة', 'Madinah', 'madinah', 0),
(gen_random_uuid(), 'الدمام', 'Dammam', 'dammam', 0),
(gen_random_uuid(), 'الخبر', 'Khobar', 'khobar', 0),
(gen_random_uuid(), 'الظهران', 'Dhahran', 'dhahran', 0),
(gen_random_uuid(), 'الطائف', 'Taif', 'taif', 0),
(gen_random_uuid(), 'أبها', 'Abha', 'abha', 0),
(gen_random_uuid(), 'خميس مشيط', 'Khamis Mushait', 'khamis-mushait', 0),
(gen_random_uuid(), 'تبوك', 'Tabuk', 'tabuk', 0),
(gen_random_uuid(), 'بريدة', 'Buraidah', 'buraidah', 0),
(gen_random_uuid(), 'حائل', 'Hail', 'hail', 0),
(gen_random_uuid(), 'نجران', 'Najran', 'najran', 0),
(gen_random_uuid(), 'جازان', 'Jazan', 'jazan', 0),
(gen_random_uuid(), 'ينبع', 'Yanbu', 'yanbu', 0),
(gen_random_uuid(), 'الجبيل', 'Jubail', 'jubail', 0),
(gen_random_uuid(), 'الأحساء', 'Al Ahsa', 'al-ahsa', 0),
(gen_random_uuid(), 'عرعر', 'Arar', 'arar', 0),
(gen_random_uuid(), 'سكاكا', 'Sakaka', 'sakaka', 0),
(gen_random_uuid(), 'القريات', 'Qurayyat', 'qurayyat', 0),
(gen_random_uuid(), 'الباحة', 'Al Bahah', 'al-bahah', 0),
(gen_random_uuid(), 'بيشة', 'Bisha', 'bisha', 0),
(gen_random_uuid(), 'الرس', 'Ar Rass', 'ar-rass', 0),
(gen_random_uuid(), 'عنيزة', 'Unaizah', 'unaizah', 0),
(gen_random_uuid(), 'صبيا', 'Sabya', 'sabya', 0),
(gen_random_uuid(), 'القنفذة', 'Al Qunfudhah', 'al-qunfudhah', 0),
(gen_random_uuid(), 'حفر الباطن', 'Hafar Al Batin', 'hafar-al-batin', 0),
(gen_random_uuid(), 'رابغ', 'Rabigh', 'rabigh', 0),
(gen_random_uuid(), 'شرورة', 'Sharurah', 'sharurah', 0)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.categories (id, name_ar, name_en, slug, sort_order)
VALUES
(gen_random_uuid(), 'تمويل سيارات', 'Car Financing', 'car-financing', 0),
(gen_random_uuid(), 'تمويل عقاري', 'Real Estate Financing', 'real-estate-financing', 0),
(gen_random_uuid(), 'تمويل شخصي', 'Personal Financing', 'personal-financing', 0),
(gen_random_uuid(), 'تمويل أعمال', 'Business Financing', 'business-financing', 0),
(gen_random_uuid(), 'تمويل بدون دفعة أولى', 'No Down Payment Financing', 'no-down-payment', 0),
(gen_random_uuid(), 'تمويل تقسيط', 'Installment Financing', 'installment-financing', 0),
(gen_random_uuid(), 'تمويل أجهزة وإلكترونيات', 'Electronics Financing', 'electronics-financing', 0),
(gen_random_uuid(), 'تمويل أثاث', 'Furniture Financing', 'furniture-financing', 0),
(gen_random_uuid(), 'تمويل دراسي', 'Educational Financing', 'educational-financing', 0),
(gen_random_uuid(), 'تمويل طبي', 'Medical Financing', 'medical-financing', 0),
(gen_random_uuid(), 'تمويل سياحي', 'Travel Financing', 'travel-financing', 0),
(gen_random_uuid(), 'تمويل مشاريع صغيرة', 'Small Business Financing', 'small-business-financing', 0),
(gen_random_uuid(), 'بطاقات ائتمانية', 'Credit Cards', 'credit-cards', 0),
(gen_random_uuid(), 'شراء الآن وادفع لاحقاً', 'Buy Now Pay Later', 'bnpl', 0),
(gen_random_uuid(), 'تمويل إسلامي', 'Islamic Financing', 'islamic-financing', 0),
(gen_random_uuid(), 'إعادة تمويل', 'Refinancing', 'refinancing', 0)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.financing_types (id, name_ar, name_en, slug, sort_order)
VALUES
(gen_random_uuid(), 'بدون دفعة أولى', 'No Down Payment', 'no-down-payment', 0),
(gen_random_uuid(), 'تقسيط شهري', 'Monthly Installments', 'monthly-installments', 0),
(gen_random_uuid(), 'تقسيط مرن', 'Flexible Installments', 'flexible-installments', 0),
(gen_random_uuid(), 'شراء الآن وادفع لاحقاً', 'Buy Now Pay Later', 'bnpl', 0),
(gen_random_uuid(), 'تمويل متوافق مع الشريعة', 'Sharia Compliant Financing', 'sharia-compliant', 0),
(gen_random_uuid(), 'تمويل سريع', 'Fast Financing', 'fast-financing', 0),
(gen_random_uuid(), 'موافقة فورية', 'Instant Approval', 'instant-approval', 0),
(gen_random_uuid(), 'بدون كفيل', 'No Guarantor', 'no-guarantor', 0),
(gen_random_uuid(), 'بدون تحويل راتب', 'No Salary Transfer', 'no-salary-transfer', 0),
(gen_random_uuid(), 'تمويل طويل الأجل', 'Long Term Financing', 'long-term-financing', 0),
(gen_random_uuid(), 'تمويل قصير الأجل', 'Short Term Financing', 'short-term-financing', 0),
(gen_random_uuid(), 'تقسيط 6 أشهر', '6 Months Installments', '6-months', 0),
(gen_random_uuid(), 'تقسيط 12 شهر', '12 Months Installments', '12-months', 0),
(gen_random_uuid(), 'تقسيط 24 شهر', '24 Months Installments', '24-months', 0),
(gen_random_uuid(), 'تقسيط 36 شهر', '36 Months Installments', '36-months', 0),
(gen_random_uuid(), 'تمويل للموظفين', 'Employee Financing', 'employee-financing', 0),
(gen_random_uuid(), 'تمويل للمتقاعدين', 'Retiree Financing', 'retiree-financing', 0),
(gen_random_uuid(), 'تمويل للمقيمين', 'Expat Financing', 'expat-financing', 0),
(gen_random_uuid(), 'تمويل بدون فوائد', 'Zero Interest Financing', 'zero-interest', 0),
(gen_random_uuid(), 'تمويل إلكتروني', 'Digital Financing', 'digital-financing', 0)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.banners (id, title_ar, subtitle_ar, image_url, link_url, sort_order, active)
VALUES
  (
    'd4000004-0000-4000-8000-000000000401',
    'اكتشف أفضل المكاتب',
    'خدمات تأجير وتمويل متوافقة مع احتياجك',
    'https://placehold.co/1200x400/6366f1/ffffff/png?text=Muhla',
    NULL,
    1,
    true
  ),
  (
    'd4000004-0000-4000-8000-000000000402',
    'مهلة لينك',
    'نساعدك على مقارنة العروض بسهولة',
    'https://placehold.co/1200x400/10b981/ffffff/png?text=Welcome',
    NULL,
    2,
    true
  )
ON CONFLICT (id) DO UPDATE SET
  title_ar = EXCLUDED.title_ar,
  subtitle_ar = EXCLUDED.subtitle_ar,
  image_url = EXCLUDED.image_url,
  link_url = EXCLUDED.link_url,
  sort_order = EXCLUDED.sort_order,
  active = EXCLUDED.active;

-- Dashboard admin (auth.users + public.admins) is provisioned ONLY via scripts:
--   npm run bootstrap:admin
-- Uses Supabase Admin API (service_role) — never INSERT into auth.users / auth.identities in SQL.

INSERT INTO public.app_settings (key, value, updated_at)
VALUES (
  'public.welcome',
  '{"title_ar":"مهلة لينك","tagline_ar":"خدمات ومكاتب في مكان واحد"}'::jsonb,
  now()
)
ON CONFLICT (key) DO NOTHING;
