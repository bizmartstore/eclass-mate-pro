
ALTER TABLE public.assessments ADD COLUMN IF NOT EXISTS additional_max_score numeric;

ALTER TABLE public.student_scores ADD COLUMN IF NOT EXISTS part smallint NOT NULL DEFAULT 1;
ALTER TABLE public.student_scores DROP CONSTRAINT IF EXISTS student_scores_student_id_assessment_id_key;
ALTER TABLE public.student_scores ADD CONSTRAINT student_scores_student_assessment_part_key UNIQUE (student_id, assessment_id, part);
