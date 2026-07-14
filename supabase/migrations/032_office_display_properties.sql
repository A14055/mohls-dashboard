-- Admin-managed mobile display: featured carousel + detail badges (separate from owner tags).

ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS display_properties TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_offices_featured ON public.offices (is_featured)
  WHERE is_featured = true AND moderation_status = 'approved' AND visibility_published = true;

COMMENT ON COLUMN public.offices.is_featured IS
  'When true, office appears in mobile home horizontal «مزوّدون مميّزون» (if section enabled).';
COMMENT ON COLUMN public.offices.display_properties IS
  'Arabic labels set by admin only; shown on mobile office details when non-empty.';
