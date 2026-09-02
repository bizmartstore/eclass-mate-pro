-- Add signature fields for Prepared by / Checked by on class record footer
ALTER TABLE public.sections
  ADD COLUMN IF NOT EXISTS prepared_by text,
  ADD COLUMN IF NOT EXISTS checked_by text;

-- Backfill from existing teacher_name / adviser if null
UPDATE public.sections
SET prepared_by = COALESCE(prepared_by, teacher_name)
WHERE prepared_by IS NULL AND teacher_name IS NOT NULL;

UPDATE public.sections
SET checked_by = COALESCE(checked_by, adviser)
WHERE checked_by IS NULL AND adviser IS NOT NULL;
