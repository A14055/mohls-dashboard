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
