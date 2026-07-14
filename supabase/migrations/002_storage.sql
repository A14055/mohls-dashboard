-- Create buckets in Dashboard: Storage → New bucket (private): office-images, office-documents
-- Or uncomment if your project allows bucket SQL:

-- INSERT INTO storage.buckets (id, name, public) VALUES ('office-images', 'office-images', false)
-- ON CONFLICT (id) DO NOTHING;
-- INSERT INTO storage.buckets (id, name, public) VALUES ('office-documents', 'office-documents', false)
-- ON CONFLICT (id) DO NOTHING;

-- Minimal storage RLS (adjust paths to match upload convention in admin-hub code:
-- office-images: offices/{officeId}/...
-- office-documents: offices/{officeId}/documents/...)

-- Uncomment after buckets exist:

/*
CREATE POLICY "Admins manage office-images"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'office-images'
  AND public.is_admin(auth.uid())
)
WITH CHECK (
  bucket_id = 'office-images'
  AND public.is_admin(auth.uid())
);

CREATE POLICY "Admins manage office-documents"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'office-documents'
  AND public.is_admin(auth.uid())
)
WITH CHECK (
  bucket_id = 'office-documents'
  AND public.is_admin(auth.uid())
);

-- Owners: INSERT/UPDATE/SELECT own prefixes (example)
CREATE POLICY "Owners office-images"
ON storage.objects FOR ALL TO authenticated
USING (
  bucket_id = 'office-images'
  AND EXISTS (
    SELECT 1 FROM public.offices o
    WHERE split_part(storage.objects.name, '/', 2) = o.id::text
      AND o.owner_id = auth.uid()
  )
)
WITH CHECK (
  bucket_id = 'office-images'
  AND EXISTS (
    SELECT 1 FROM public.offices o
    WHERE split_part(storage.objects.name, '/', 2) = o.id::text
      AND o.owner_id = auth.uid()
  )
);
*/
