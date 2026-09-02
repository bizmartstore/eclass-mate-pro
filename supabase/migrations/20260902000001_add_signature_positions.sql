-- Allow user to customize the position/title under Prepared by / Checked by
ALTER TABLE public.sections
  ADD COLUMN IF NOT EXISTS prepared_by_position text,
  ADD COLUMN IF NOT EXISTS checked_by_position text;

-- Backfill sensible defaults
UPDATE public.sections
SET prepared_by_position = COALESCE(prepared_by_position, 'Subject Teacher')
WHERE prepared_by_position IS NULL;

UPDATE public.sections
SET checked_by_position = COALESCE(checked_by_position, 'School Head / Principal')
WHERE checked_by_position IS NULL;
