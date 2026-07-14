-- Owner-facing fields for mobile directory (work hours + financing conditions).
ALTER TABLE public.offices
  ADD COLUMN IF NOT EXISTS work_hours_text text,
  ADD COLUMN IF NOT EXISTS financing_conditions_text text;
