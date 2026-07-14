-- City slugs for public catalog + deterministic seed upserts.
ALTER TABLE public.cities ADD COLUMN IF NOT EXISTS slug TEXT;

DO $$
BEGIN
  ALTER TABLE public.cities ADD CONSTRAINT cities_slug_key UNIQUE (slug);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
