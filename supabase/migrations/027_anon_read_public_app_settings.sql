-- Why: DB-only end-user accounts (introduced in 022_db_only_auth.sql) reach
-- PostgREST as the `anon` role. The previous anon policy on `app_settings`
-- (023_app_mobile_sections.sql) only exposes `app.mobile_sections`, so the
-- Flutter app silently received empty rows for `app.contacts`, `app.status`
-- and `app.features`. The mobile settings screen therefore always showed
-- the in-app defaults regardless of what the dashboard saved — looking like
-- "the dashboard doesn't save". The data was saved fine; the read was
-- blocked by RLS.
--
-- Fix: extend the existing authenticated-only public-read policy to anon as
-- well, for every non-secret key. Writes remain locked to super_admin via
-- `settings_admin_all` (hardened in 018_rls_anonymous_hardening.sql).

SET search_path = public;

-- Drop the narrow mobile_sections-only anon policy first so we can replace
-- it with a single broader rule. Keeping both would still work (policies
-- are OR'ed) but the unified rule is easier to reason about.
DROP POLICY IF EXISTS app_settings_anon_read_mobile_sections ON public.app_settings;
DROP POLICY IF EXISTS app_settings_anon_public_read ON public.app_settings;

CREATE POLICY app_settings_anon_public_read ON public.app_settings
  FOR SELECT TO anon, authenticated
  USING (key NOT LIKE 'secret.%');

-- PostgREST table-level GRANT: RLS gates rows, but the role still needs the
-- table-level SELECT privilege. Hosted Supabase usually provisions this via
-- 009_public_api_grants, but assert it here so this migration is
-- self-contained.
GRANT SELECT ON public.app_settings TO anon;

-- Seed defaults so an out-of-the-box deploy already has rows the mobile app
-- can read on first launch (matches the in-app fallback shape). The admin
-- panel `upsertSettingsKey` will overwrite these with `ON CONFLICT (key)`.
INSERT INTO public.app_settings (key, value, updated_at) VALUES
  (
    'app.status',
    '{"enabled": true}'::jsonb,
    now()
  ),
  (
    'app.contacts',
    jsonb_build_object(
      'support_whatsapp', '+966500000000',
      'support_phone',    '+966112223344',
      'support_email',    'support@muhla.link',
      'telegram_handle',  '@muhla_link',
      'welcome_message',  'أهلاً بكم في مهلة لينك، يسعدنا تواصلكم مع المكتب.'
    ),
    now()
  ),
  (
    'app.features',
    '{"favorites": true, "financing": true, "reviews": false, "referral": true}'::jsonb,
    now()
  )
ON CONFLICT (key) DO NOTHING;
