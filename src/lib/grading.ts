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
  teacher_id?: string | null;
}

/**
 * Built-in DepEd SHS transmutation table (Initial → Transmuted).
 * Mirrors the seeded `transmutation_table` rows (teacher_id IS NULL).
 * Used as a permanent fallback so grades are ALWAYS reflected even if
 * the DB table is empty / has gaps / fails to load. No data is wiped —
 * this is read-only in-memory fallback.
 */
export const DEFAULT_TRANSMUTATION_TABLE: TransmutationRow[] = [
  { min_initial: 100, max_initial: 100, transmuted: 100 },
  { min_initial: 98.4, max_initial: 99.99, transmuted: 99 },
  { min_initial: 96.8, max_initial: 98.39, transmuted: 98 },
  { min_initial: 95.2, max_initial: 96.79, transmuted: 97 },
  { min_initial: 93.6, max_initial: 95.19, transmuted: 96 },
  { min_initial: 92.0, max_initial: 93.59, transmuted: 95 },
  { min_initial: 90.4, max_initial: 91.99, transmuted: 94 },
  { min_initial: 88.8, max_initial: 90.39, transmuted: 93 },
  { min_initial: 87.2, max_initial: 88.79, transmuted: 92 },
  { min_initial: 85.6, max_initial: 87.19, transmuted: 91 },
  { min_initial: 84.0, max_initial: 85.59, transmuted: 90 },
  { min_initial: 82.4, max_initial: 83.99, transmuted: 89 },
  { min_initial: 80.8, max_initial: 82.39, transmuted: 88 },
  { min_initial: 79.2, max_initial: 80.79, transmuted: 87 },
  { min_initial: 77.6, max_initial: 79.19, transmuted: 86 },
  { min_initial: 76.0, max_initial: 77.59, transmuted: 85 },
  { min_initial: 74.4, max_initial: 75.99, transmuted: 84 },
  { min_initial: 72.8, max_initial: 74.39, transmuted: 83 },
  { min_initial: 71.2, max_initial: 72.79, transmuted: 82 },
  { min_initial: 69.6, max_initial: 71.19, transmuted: 81 },
  { min_initial: 68.0, max_initial: 69.59, transmuted: 80 },
  { min_initial: 66.4, max_initial: 67.99, transmuted: 79 },
  { min_initial: 64.8, max_initial: 66.39, transmuted: 78 },
  { min_initial: 63.2, max_initial: 64.79, transmuted: 77 },
  { min_initial: 61.6, max_initial: 63.19, transmuted: 76 },
  { min_initial: 60.0, max_initial: 61.59, transmuted: 75 },
  { min_initial: 56.0, max_initial: 59.99, transmuted: 74 },
  { min_initial: 52.0, max_initial: 55.99, transmuted: 73 },
  { min_initial: 48.0, max_initial: 51.99, transmuted: 72 },
  { min_initial: 44.0, max_initial: 47.99, transmuted: 71 },
  { min_initial: 40.0, max_initial: 43.99, transmuted: 70 },
  { min_initial: 36.0, max_initial: 39.99, transmuted: 69 },
  { min_initial: 32.0, max_initial: 35.99, transmuted: 68 },
  { min_initial: 28.0, max_initial: 31.99, transmuted: 67 },
  { min_initial: 24.0, max_initial: 27.99, transmuted: 66 },
  { min_initial: 20.0, max_initial: 23.99, transmuted: 65 },
  { min_initial: 16.0, max_initial: 19.99, transmuted: 64 },
  { min_initial: 12.0, max_initial: 15.99, transmuted: 63 },
  { min_initial: 8.0, max_initial: 11.99, transmuted: 62 },
  { min_initial: 4.0, max_initial: 7.99, transmuted: 61 },
  { min_initial: 0.0, max_initial: 3.99, transmuted: 60 },
];

function toFiniteNumber(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : (v as number);
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** Normalize DB rows (NUMERIC may arrive as strings), drop invalid, sort by min ascending. */
export function normalizeTransmutationTable(
  table: TransmutationRow[],
): TransmutationRow[] {
  const rows: TransmutationRow[] = [];
  for (const r of table ?? []) {
    const lo = toFiniteNumber((r as any).min_initial);
    const hi = toFiniteNumber((r as any).max_initial);
    const t = toFiniteNumber((r as any).transmuted);
    if (lo === null || hi === null || t === null) continue;
    const min = Math.min(lo, hi);
    const max = Math.max(lo, hi);
    rows.push({ ...r, min_initial: min, max_initial: max, transmuted: Math.round(t) });
  }
  rows.sort((a, b) => a.min_initial - b.min_initial || a.max_initial - b.max_initial);
  return rows;
}

/**
 * Pick the effective table from rows visible via RLS (global defaults have
 * teacher_id IS NULL, customs have teacher_id = uid).
 * Teacher customs fully replace globals when present — never mix both, so
 * overlapping ranges can't produce wrong first-match results.
 */
export function selectEffectiveTransmutationTable(
  rows: TransmutationRow[],
  uid?: string | null,
): TransmutationRow[] {
  const list = rows ?? [];
  if (uid) {
    const own = list.filter((r) => (r as any).teacher_id === uid);
    if (own.length) return own;
  } else {
    const owned = list.filter((r) => (r as any).teacher_id != null);
    if (owned.length) {
      // No uid known but custom rows exist alongside globals: customs win.
      // Group check: if rows share identical ranges, prefer the custom set.
      const firstOwner = (owned[0] as any).teacher_id;
      const sameOwner = list.filter((r) => (r as any).teacher_id === firstOwner);
      if (sameOwner.length) return sameOwner;
    }
  }
  const globals = list.filter((r) => (r as any).teacher_id == null);
  // Rows without teacher_id field (older selects) are treated as-is.
  if (!globals.length && list.length && !(list[0] as any).hasOwnProperty?.("teacher_id")) return list;
  return globals.length ? globals : list;
}

export function transmute(initial: number, table: TransmutationRow[]): number {
  const raw = toFiniteNumber(initial);
  if (raw === null || Number.isNaN(raw)) return 60;
  // DepEd table is 2-decimal: round first so FP sums (e.g. 84.9999999,
  // 98.395) land inside a range instead of falling through gaps.
  const rounded = Math.round(raw * 100) / 100;
  if (rounded <= 0) return 60;
  const clamped = Math.min(100, Math.max(0, rounded));

  let rows = normalizeTransmutationTable(table);
  if (!rows.length) rows = [...DEFAULT_TRANSMUTATION_TABLE];

  // 1) Exact range hit (inclusive, tiny epsilon for FP safety).
  const EPS = 1e-9;
  for (const r of rows) {
    if (clamped + EPS >= r.min_initial && clamped - EPS <= r.max_initial)
      return r.transmuted;
  }
  // 2) Gap-proof fallback: nearest range whose max is <= initial.
  // Guarantees EVERY initial maps to a table value (nothing unreflected).
  let fallback: TransmutationRow | null = null;
  for (const r of rows) {
    if (r.max_initial <= clamped && (!fallback || r.max_initial > fallback.max_initial)) {
      fallback = r;
    }
  }
  if (fallback) return (fallback as TransmutationRow).transmuted;
  // 3) Below the lowest range → lowest transmuted (60); above highest → highest (100).
  if (clamped < rows[0].min_initial) return rows[0].transmuted;
  return rows[rows.length - 1].transmuted;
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

/** Internal ST sub-weights: ST1 30%, ST2 30%, TE 40% of the ST component (e.g. 30% of grade) */
export const ST_SUBWEIGHTS = [0.30, 0.30, 0.40] as const;

export function getSTSubWeights(count: number): number[] {
  if (count === 3) return [...ST_SUBWEIGHTS];
  if (count === 2) return [0.5, 0.5];
  if (count === 1) return [1];
  if (count <= 0) return [];
  // fallback: equal distribution
  return Array(count).fill(1 / count);
}

export function stColumnLabel(index: number, count: number): string {
  return assessmentColumnLabel("ST", index, count);
}

export function assessmentColumnLabel(
  category: Category,
  index: number,
  count: number,
): string {
  if (category === "ST") {
    if (count === 3) return (["ST1", "ST2", "TE"] as const)[index] ?? String(index + 1);
    if (count === 2) return (["ST1", "TE"] as const)[index] ?? String(index + 1);
    if (count === 1) return "TE";
    return `ST${index + 1}`;
  }
  return String(index + 1);
}

export interface STBreakdownItem {
  index: number;
  label: string;
  hps: number;
  raw: number | null;
  ps: number;
  ws: number;
  subWeight: number;
}

export interface STBreakdown {
  items: STBreakdownItem[];
  ps: number;
  ws: number;
}

export function computeSTBreakdown(
  scores: { [aid: string]: PartScore | number | null | undefined },
  stAssessments: Assessment[],
  stWeight: number,
): STBreakdown | null {
  if (!stAssessments.length || stWeight <= 0) return null;
  const subWeights = getSTSubWeights(stAssessments.length);
  const items: STBreakdownItem[] = stAssessments.map((a, i) => {
    const raw = partScoreSum(scores[a.id]);
    const hps = assessmentMax(a);
    const subW = subWeights[i] ?? 1 / stAssessments.length;
    const label = stColumnLabel(i, stAssessments.length);
    if (raw === null || hps === 0) {
      return { index: i, label, hps, raw, ps: 0, ws: 0, subWeight: subW };
    }
    const ps = (raw / hps) * 100;
    // Excel: =IFERROR(IF(AD17="","",ROUND(AD17/$AD$14*$AG$14,2)),"")
    // where $AG$14 is sub-weight percent (30/30/40) — matches AD17/HPS*AG14
    // i.e. PS * subWeight (not yet multiplied by overall ST weight). This yields 25.00 for 25/30*30.
    const ws = ps * subW;
    return { index: i, label, hps, raw, ps, ws, subWeight: subW };
  });
  // aggregated PS is weighted average using subWeights (same as sum of item.ws when ws = ps*subW)
  const any = items.some((it) => it.raw !== null);
  const ps = any ? items.reduce((s, it) => s + it.ps * it.subWeight, 0) : 0;
  // Final ST WS = weighted PS * overall ST weight (e.g. 30%) — e.g. 83.60*0.30 = 25.08
  const ws = any ? ps * stWeight : 0;
  return { items, ps, ws };
}

export function remarks(g: number): "Passed" | "Failed" {
  return g >= 75 ? "Passed" : "Failed";
}

export interface AssessmentMps {
  totalRaw: number;
  takers: number;
  enrolled: number;
  mean: number;
  hps: number;
  mps: number;
  hasData: boolean;
}

/** Term Exam is always the last ST column (TE). Single SA → TE, SA1+TE → last, SA1+SA2+TE → last. */
export function getTermExamAssessment(stAssessments: Assessment[]): Assessment | null {
  if (!stAssessments.length) return null;
  return stAssessments[stAssessments.length - 1];
}

/**
 * MPS (Mean Percentage Score) for one assessment (Term Exam):
 *   mean = totalRaw / takers
 *   mps  = mean / hps * 100  ===  totalRaw / (takers * hps) * 100
 * Only learners with an entered score count as takers (absent/blank excluded).
 */
export function computeAssessmentMps(
  scoreMap: Record<string, Record<string, PartScore | number | null | undefined>>,
  assessment: Assessment | null,
  studentIds: string[],
): AssessmentMps {
  const enrolled = studentIds.length;
  if (!assessment) {
    return { totalRaw: 0, takers: 0, enrolled, mean: 0, hps: 0, mps: 0, hasData: false };
  }
  const hps = assessmentMax(assessment);
  let totalRaw = 0;
  let takers = 0;
  for (const sid of studentIds) {
    const s = partScoreSum(scoreMap[sid]?.[assessment.id]);
    if (s !== null && s !== undefined && !Number.isNaN(s)) {
      totalRaw += s;
      takers += 1;
    }
  }
  if (!takers || hps <= 0) {
    return { totalRaw, takers, enrolled, mean: 0, hps, mps: 0, hasData: false };
  }
  const mean = totalRaw / takers;
  const mps = (mean / hps) * 100;
  return { totalRaw, takers, enrolled, mean, hps, mps, hasData: true };
}

export interface TermComputation {
  ww: CategoryResult;
  pt: CategoryResult;
  st: CategoryResult;
  /** Detailed WS breakdown for ST1/ST2/TE (30/30/40) when ST exists */
  stBreakdown?: STBreakdown | null;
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
  // When ST has entries, prefer subweighted breakdown (ST1 30%, ST2 30%, TE 40%) for WS
  // to match the sample layout (WS ST1, WS ST2, WS TE before PS/WS).
  // computeCategory uses HPS-proportional PS; breakdown uses 30/30/40 weighting.
  // For terms with 3 ST cols we use breakdown WS for initial; otherwise fallback.
  const stCat = computeCategory(studentScores, assessmentsByCat.ST, weights.st);
  const breakdown = computeSTBreakdown(studentScores, assessmentsByCat.ST, weights.st);

  let st: CategoryResult = stCat;
  if (breakdown && assessmentsByCat.ST.length === 3) {
    const any = breakdown.items.some((it) => it.raw !== null);
    if (any) {
      // Use breakdown ps/ws for ST, but keep total/hps from category (sum raw/hps)
      st = { total: stCat.total, hps: stCat.hps, ps: breakdown.ps, ws: breakdown.ws };
    }
  }

  const initial = ww.ws + pt.ws + st.ws;
  const transmuted = transmute(initial, table);
  return {
    ww,
    pt,
    st,
    stBreakdown: breakdown,
    initial,
    transmuted,
    letter: letterGrade(transmuted),
    remarks: remarks(transmuted),
  };
}
