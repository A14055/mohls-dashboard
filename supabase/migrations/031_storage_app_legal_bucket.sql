-- PDF uploads for privacy policy / terms (public read for mobile url_launcher).

INSERT INTO storage.buckets (id, name, public)
VALUES ('app-legal', 'app-legal', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS app_legal_public_read_anon ON storage.objects;
CREATE POLICY app_legal_public_read_anon ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'app-legal');

DROP POLICY IF EXISTS app_legal_public_read_auth ON storage.objects;
CREATE POLICY app_legal_public_read_auth ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'app-legal');

DROP POLICY IF EXISTS app_legal_admin_all ON storage.objects;
CREATE POLICY app_legal_admin_all ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'app-legal' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'app-legal' AND public.is_admin(auth.uid()));
