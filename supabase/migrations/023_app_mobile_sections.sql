-- Mobile home UI flags (read by Flutter; writable by admins via existing settings_admin_all).
INSERT INTO public.app_settings (key, value, updated_at)
VALUES (
  'app.mobile_sections',
  '{"show_horizontal_offices": true, "show_rating": false}'::jsonb,
  now()
)
ON CONFLICT (key) DO NOTHING;

-- Allow unauthenticated app bootstrap to read only this key (home before login).
DROP POLICY IF EXISTS app_settings_anon_read_mobile_sections ON public.app_settings;
CREATE POLICY app_settings_anon_read_mobile_sections ON public.app_settings
  FOR SELECT TO anon
  USING (key = 'app.mobile_sections');
