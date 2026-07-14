-- Banner deep-link to office + click analytics (mobile + dashboard).
-- Apply after 001 / 005 / 020 as needed.

ALTER TABLE public.banners
  ADD COLUMN IF NOT EXISTS office_id UUID REFERENCES public.offices (id) ON DELETE SET NULL;

ALTER TABLE public.banners
  ADD COLUMN IF NOT EXISTS banner_type TEXT NOT NULL DEFAULT 'external';

ALTER TABLE public.banners
  ADD COLUMN IF NOT EXISTS click_count INT NOT NULL DEFAULT 0;

DO $$
BEGIN
  ALTER TABLE public.banners
    ADD CONSTRAINT banners_banner_type_check
    CHECK (banner_type IN ('external', 'office'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.banners
    ADD CONSTRAINT banners_target_check
    CHECK (
      banner_type = 'external'
      OR (banner_type = 'office' AND office_id IS NOT NULL)
    );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_banners_office_id ON public.banners (office_id);

CREATE OR REPLACE FUNCTION public.track_banner_click(p_banner_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.banners
  SET click_count = click_count + 1,
      updated_at = now()
  WHERE id = p_banner_id
    AND active = true;
END;
$$;

COMMENT ON FUNCTION public.track_banner_click(uuid) IS
  'Increments banners.click_count; callable from mobile (anon/auth) for analytics.';

GRANT EXECUTE ON FUNCTION public.track_banner_click(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.track_banner_click(uuid) TO anon;
