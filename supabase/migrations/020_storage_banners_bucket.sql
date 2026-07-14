-- Public banner images for mobile home carousel (`banners.image_url`).
-- Aligns with admin-hub `uploadBannerImage` → bucket `banners`, path `admin/...`.

INSERT INTO storage.buckets (id, name, public)
VALUES ('banners', 'banners', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS banners_public_read_anon ON storage.objects;
CREATE POLICY banners_public_read_anon ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'banners');

DROP POLICY IF EXISTS banners_public_read_auth ON storage.objects;
CREATE POLICY banners_public_read_auth ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'banners');

DROP POLICY IF EXISTS banners_admin_all ON storage.objects;
CREATE POLICY banners_admin_all ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'banners' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'banners' AND public.is_admin(auth.uid()));
