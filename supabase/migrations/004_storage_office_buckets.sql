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
