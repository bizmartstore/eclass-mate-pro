
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS extra_max_scores numeric[] NOT NULL DEFAULT '{}';

-- Migrate legacy single additional_max_score into the new array
UPDATE public.assessments
SET extra_max_scores = ARRAY[additional_max_score]
WHERE additional_max_score IS NOT NULL
  AND additional_max_score > 0
  AND (extra_max_scores IS NULL OR array_length(extra_max_scores, 1) IS NULL);
