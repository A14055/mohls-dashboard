-- Optional context captured when user taps WhatsApp (e.g. financing label).
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS service_context text;
