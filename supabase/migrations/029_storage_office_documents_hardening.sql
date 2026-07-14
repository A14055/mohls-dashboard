-- Align office-documents storage RLS with office-logos / office-covers (migration 018).
-- Path used by the app: offices/<office_uuid>/documents/<file_name>

DROP POLICY IF EXISTS "admins_manage_office_documents_v1" ON storage.objects;
CREATE POLICY "admins_manage_office_documents_v1" ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-documents'
    AND public.is_admin(auth.uid())
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-documents'
    AND public.is_admin(auth.uid())
  );

DROP POLICY IF EXISTS "owners_rw_office_documents_v1" ON storage.objects;
CREATE POLICY "owners_rw_office_documents_v1" ON storage.objects FOR ALL TO authenticated
  USING (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-documents'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    NOT public.auth_is_anonymous()
    AND bucket_id = 'office-documents'
    AND EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id::text = split_part(storage.objects.name, '/', 2)
        AND o.owner_id = auth.uid()
    )
  );
