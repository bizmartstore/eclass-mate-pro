import { supabase } from "@/integrations/supabase/client";

/**
 * Fetch ALL rows for a Supabase PostgREST query that would otherwise be capped at 1000 rows.
 * Supabase's default `limit` is 1000 and max is 1000 on many projects. Using `.range()`
 * pagination lets us retrieve thousands of rows reliably.
 *
 * Usage:
 *   const scores = await fetchAllRows<any>("student_scores", "id, score", q => q.eq("teacher_id", uid));
 *   const allStudents = await fetchAllRows<any>("students", "*", q => q.eq("section_id", sectionId).order("last_name"));
 *
 * It automatically orders by `id` for deterministic pagination if no order is applied yet.
 * For queries that already call `.order()`, that order is kept and `id` is added as tie-breaker.
 */
export async function fetchAllRows<T = any>(
  table: string,
  select: string,
  apply?: (q: any) => any,
  opts?: { batch?: number; orderBy?: string },
): Promise<T[]> {
  const batch = opts?.batch ?? 1000;
  const orderBy = opts?.orderBy ?? "id";
  let offset = 0;
  const all: T[] = [];

  while (true) {
    let q: any = (supabase as any).from(table).select(select);
    if (apply) q = apply(q);
    // Ensure deterministic order for range pagination. If caller already ordered, keep it and add id as secondary.
    // We can't introspect applied order easily, so we always add a stable order. PostgREST allows multiple .order() calls.
    try {
      q = q.order(orderBy, { ascending: true });
    } catch {
      // ignore if column doesn't exist (e.g. transmutation_table has no id ordering needed)
    }
    q = q.range(offset, offset + batch - 1);
    const { data, error } = await q;
    if (error) throw error;
    const chunk = (data ?? []) as T[];
    all.push(...chunk);
    if (chunk.length < batch) break;
    offset += batch;
    // safety guard for infinite loops
    if (offset > 100000) break;
  }
  return all;
}

/**
 * Convenience for queries that use `.in("assessment_id", ids)` where ids may be empty.
 * Returns [] if ids is empty to avoid Supabase error.
 */
export async function fetchScoresByAssessmentIds(
  assessmentIds: string[],
  select = "*",
): Promise<any[]> {
  if (!assessmentIds.length) return [];
  // If many ids, chunk the `in` clause to avoid URL length limits, then merge.
  // For Supabase, `.in` with > 100 ids can get lengthy; chunk in 80s.
  const idChunks: string[][] = [];
  for (let i = 0; i < assessmentIds.length; i += 80) idChunks.push(assessmentIds.slice(i, i + 80));

  const all: any[] = [];
  for (const chunk of idChunks) {
    const rows = await fetchAllRows<any>("student_scores", select, (q) => q.in("assessment_id", chunk));
    all.push(...rows);
  }
  return all;
}
