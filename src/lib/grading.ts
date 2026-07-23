// SSHS DepEd grading engine

export type SubjectType =
  | "CORE"
  | "ACADEMIC_ELECTIVE"
  | "ACADEMIC_ELECTIVE_FAS"
  | "TECHPRO_ELECTIVE"
  | "TECHPRO_WORK_IMMERSION"
  | "OLD_CORE"
  | "OLD_ACADEMIC"
  | "OLD_WORK_IMMERSION"
  | "OLD_TVL_SPORTS_ARTS";

export const SUBJECT_TYPES: { value: SubjectType; label: string }[] = [
  { value: "CORE", label: "New: Core Subject (20/50/30)" },
  { value: "ACADEMIC_ELECTIVE", label: "New: Academic Elective (20/50/30)" },
  {
    value: "ACADEMIC_ELECTIVE_FAS",
    label: "New: Academic Elective – Field Exp./Sports/Arts (15/70/15)",
  },
  { value: "TECHPRO_ELECTIVE", label: "New: TechPro Elective (15/65/20)" },
  { value: "TECHPRO_WORK_IMMERSION", label: "New: TechPro Work Immersion (20/80/0)" },
  { value: "OLD_CORE", label: "Old: Core Subjects – All Tracks (25/50/25)" },
  { value: "OLD_ACADEMIC", label: "Old: Academic Track except Immersion (25/45/30)" },
  {
    value: "OLD_WORK_IMMERSION",
    label: "Old: Work Immersion / Culminating Activity – Academic (35/40/25)",
  },
  {
    value: "OLD_TVL_SPORTS_ARTS",
    label: "Old: TVL / Sports / Arts and Design Track (20/60/20)",
  },
];

export interface Weights {
  ww: number; // written/oral
  pt: number; // performance/product
  st: number; // summative + term exam
}

export function getWeights(t: SubjectType): Weights {
  switch (t) {
    case "CORE":
    case "ACADEMIC_ELECTIVE":
      return { ww: 0.2, pt: 0.5, st: 0.3 };
    case "ACADEMIC_ELECTIVE_FAS":
      return { ww: 0.15, pt: 0.7, st: 0.15 };
    case "TECHPRO_ELECTIVE":
      return { ww: 0.15, pt: 0.65, st: 0.2 };
    case "TECHPRO_WORK_IMMERSION":
      return { ww: 0.2, pt: 0.8, st: 0 };
    case "OLD_CORE":
      return { ww: 0.25, pt: 0.5, st: 0.25 };
    case "OLD_ACADEMIC":
      return { ww: 0.25, pt: 0.45, st: 0.3 };
    case "OLD_WORK_IMMERSION":
      return { ww: 0.35, pt: 0.4, st: 0.25 };
    case "OLD_TVL_SPORTS_ARTS":
      return { ww: 0.2, pt: 0.6, st: 0.2 };
  }
}

export type Category = "WW" | "PT" | "ST";

export interface Assessment {
  id: string;
  name: string;
  highest_score: number;
  additional_max_score?: number | null;
  extra_max_scores?: number[] | null;
  category: Category;
  position: number;
  notes?: string | null;
}

/** Scores by part number: 1 = base, 2..N = extra parts. */
export type PartScore = { [part: number]: number | null };

export interface ScoreMap {
  [studentId: string]: { [assessmentId: string]: PartScore };
}

export interface CategoryResult {
  total: number;
  hps: number;
  ps: number;
  ws: number;
}

export function extraMaxes(a: Assessment): number[] {
  if (a.extra_max_scores && a.extra_max_scores.length)
    return a.extra_max_scores.map((n) => Number(n) || 0).filter((n) => n > 0);
  if (a.additional_max_score && Number(a.additional_max_score) > 0)
    return [Number(a.additional_max_score)];
  return [];
}

export function assessmentMax(a: Assessment): number {
  return Number(a.highest_score || 0) + extraMaxes(a).reduce((s, n) => s + n, 0);
}

export function partMax(a: Assessment, part: number): number {
  if (part <= 1) return Number(a.highest_score || 0);
  return extraMaxes(a)[part - 2] ?? 0;
}

export function partCount(a: Assessment): number {
  return 1 + extraMaxes(a).length;
}

export function partScoreSum(
  rec: PartScore | number | null | undefined,
): number | null {
  if (rec === null || rec === undefined) return null;
  if (typeof rec === "number") return Number.isNaN(rec) ? null : rec;
  const vals = Object.values(rec).filter(
    (v): v is number => v !== null && v !== undefined && !Number.isNaN(v as number),
  );
  if (!vals.length) return null;
  return vals.reduce((s, v) => s + v, 0);
}

export function computeCategory(
  scores: { [aid: string]: PartScore | number | null | undefined },
  assessments: Assessment[],
  weight: number,
): CategoryResult {
  let total = 0;
  let hps = 0;
  let any = false;
  for (const a of assessments) {
    const s = partScoreSum(scores[a.id]);
    if (s !== null && !Number.isNaN(s)) {
      total += s;
      hps += assessmentMax(a);
      any = true;
    }
  }
  if (!any || hps === 0) return { total: 0, hps: 0, ps: 0, ws: 0 };
  const ps = (total / hps) * 100;
  return { total, hps, ps, ws: ps * weight };
}

export interface TransmutationRow {
  min_initial: number;
  max_initial: number;
  transmuted: number;
}

export function transmute(initial: number, table: TransmutationRow[]): number {
  if (initial <= 0) return 60;
  for (const r of table) {
    if (initial >= r.min_initial && initial <= r.max_initial)
      return r.transmuted;
  }
  return Math.round(initial);
}

export function letterGrade(g: number): string {
  if (g >= 90) return "Outstanding";
  if (g >= 85) return "Very Satisfactory";
  if (g >= 80) return "Satisfactory";
  if (g >= 75) return "Fairly Satisfactory";
  return "Did Not Meet Expectations";
}

/** Single-letter grade shown on the printed DepEd class record (e.g. 84 → B). */
export function shortLetterGrade(g: number): string {
  if (g >= 90) return "A";
  if (g >= 80) return "B";
  if (g >= 75) return "C";
  return "D";
}

export const TERM_LABELS = ["FIRST TERM", "SECOND TERM", "THIRD TERM"] as const;

export function assessmentColumnLabel(
  category: Category,
  index: number,
  count: number,
): string {
  if (category === "ST") {
    if (count === 3) return (["SA1", "SA2", "TE"] as const)[index] ?? String(index + 1);
    if (count === 2) return (["SA1", "TE"] as const)[index] ?? String(index + 1);
    if (count === 1) return "TE";
    return `SA${index + 1}`;
  }
  return String(index + 1);
}

export function remarks(g: number): "Passed" | "Failed" {
  return g >= 75 ? "Passed" : "Failed";
}

export interface TermComputation {
  ww: CategoryResult;
  pt: CategoryResult;
  st: CategoryResult;
  initial: number;
  transmuted: number;
  letter: string;
  remarks: "Passed" | "Failed";
}

export function computeTerm(
  studentScores: { [aid: string]: PartScore | number | null | undefined },
  assessmentsByCat: { WW: Assessment[]; PT: Assessment[]; ST: Assessment[] },
  weights: Weights,
  table: TransmutationRow[],
): TermComputation {
  const ww = computeCategory(studentScores, assessmentsByCat.WW, weights.ww);
  const pt = computeCategory(studentScores, assessmentsByCat.PT, weights.pt);
  const st = computeCategory(studentScores, assessmentsByCat.ST, weights.st);
  const initial = ww.ws + pt.ws + st.ws;
  const transmuted = transmute(initial, table);
  return {
    ww,
    pt,
    st,
    initial,
    transmuted,
    letter: letterGrade(transmuted),
    remarks: remarks(transmuted),
  };
}
