-- Optional gallery images (public URLs), same bucket convention as cover/logo.
ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS gallery_image_urls text[] NOT NULL DEFAULT '{}';
