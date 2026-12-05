-- Classroom Shoutouts: organized admin messages per section/subject
-- Supports highlighted lists: retakers (needs retake) and no_quiz (missing/needs to take)
CREATE TABLE public.classroom_shoutouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES public.sections(id) ON DELETE CASCADE,
  subject_name TEXT,
  title TEXT NOT NULL,
  intro_text TEXT,
  retakers TEXT[] NOT NULL DEFAULT '{}',
  no_quiz_names TEXT[] NOT NULL DEFAULT '{}',
  footer_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.classroom_shoutouts TO authenticated;
GRANT ALL ON public.classroom_shoutouts TO service_role;
ALTER TABLE public.classroom_shoutouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own shoutouts" ON public.classroom_shoutouts FOR ALL USING (auth.uid() = teacher_id) WITH CHECK (auth.uid() = teacher_id);
CREATE INDEX ON public.classroom_shoutouts(section_id);
CREATE INDEX ON public.classroom_shoutouts(teacher_id);
CREATE TRIGGER trg_shoutouts_updated BEFORE UPDATE ON public.classroom_shoutouts FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
