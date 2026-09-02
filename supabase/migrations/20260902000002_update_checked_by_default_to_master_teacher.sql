-- Change default Checked by position from 'School Head / Principal' to 'Master Teacher II'
UPDATE public.sections
SET checked_by_position = 'Master Teacher II'
WHERE checked_by_position = 'School Head / Principal'
  OR checked_by_position IS NULL;

-- Ensure future nulls default to Master Teacher II (backfill)
UPDATE public.sections
SET checked_by_position = 'Master Teacher II'
WHERE checked_by_position IS NULL OR checked_by_position = '';
