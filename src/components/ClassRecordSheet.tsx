import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  assessmentColumnLabel,
  assessmentMax,
  computeAssessmentMps,
  computeSTBreakdown,
  computeTerm,
  extraMaxes,
  getSTSubWeights,
  getTermExamAssessment,
  partScoreSum,
  SUBJECT_TYPES,
  TERM_LABELS,
  type Assessment,
  type Category,
  type PartScore,
  type SubjectType,
  type TransmutationRow,
  type Weights,
} from "@/lib/grading";
import { Layers } from "lucide-react";

const cell = "border border-black px-1 py-0.5";
const thCell = `${cell} bg-[#d9d9d9] font-semibold text-center align-middle`;
const numCell = `${cell} text-center font-mono tabular-nums`;

function formatStudentName(stu: {
  last_name: string;
  first_name: string;
  middle_name?: string | null;
}) {
  const middle = stu.middle_name ? ` ${stu.middle_name}` : "";
  return `${stu.last_name}, ${stu.first_name}${middle}`.toUpperCase();
}

function CombinedScoreInput({
  initial,
  max,
  onSave,
  onFocus,
  onBlur,
  readOnly,
  previewValue,
}: {
  initial: number | null;
  max: number;
  onSave: (v: number | null) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  readOnly?: boolean;
  previewValue?: number | null;
}) {
  const [val, setVal] = useState(initial?.toString() ?? "");
  const ref = useRef(initial);
  useEffect(() => {
    setVal(initial?.toString() ?? "");
    ref.current = initial;
  }, [initial]);

  // ADDITIVE: Excel-style fill preview — show the dragged value faintly
  // in empty cells while dragging, without touching saved state.
  const showPreview = val === "" && previewValue !== undefined && previewValue !== null;

  if (readOnly) {
    return (
      <div className="w-full text-center py-0.5 text-[10px] font-mono">
        {initial === null ? "" : Math.round(initial)}
      </div>
    );
  }

  return (
    <input
      type="number"
      inputMode="decimal"
      value={showPreview ? String(previewValue) : val}
      min={0}
      max={max}
      step="1"
      onChange={(e) => setVal(e.target.value)}
      onFocus={onFocus}
      onBlur={() => {
        onBlur?.();
        // If this blur was caused by starting a fill-drag, skip save.
        if ((window as any).__eclassFilling) return;
        const num = val === "" ? null : Number(val);
        if (num === ref.current) return;
        if (num !== null && (Number.isNaN(num) || num < 0 || num > max)) {
          toast.error(`Score must be 0–${max}`);
          setVal(ref.current?.toString() ?? "");
          return;
        }
        if (ref.current !== null && ref.current !== undefined) {
          const ok = confirm(
            `Replace existing score ${ref.current} with ${num === null ? "(blank)" : num}?`,
          );
          if (!ok) {
            setVal(ref.current?.toString() ?? "");
            return;
          }
        }
        onSave(num);
      }}
      className={`w-full min-w-[36px] px-0.5 py-0.5 text-center bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-primary text-[10px] font-mono print:bg-transparent print:ring-0 ${showPreview ? "text-primary/50" : ""}`}
    />
  );
}

export interface BulkFillTarget {
  studentId: string;
  assessmentId: string;
  score: number | null;
  part: number;
}

export interface ClassRecordSheetProps {
  section: Record<string, unknown>;
  term: number;
  subjectType: SubjectType;
  students: Array<{
    id: string;
    last_name: string;
    first_name: string;
    middle_name?: string | null;
    sex?: string | null;
  }>;
  onEditAssessment?: (aid: string) => void;
  onOpenDetails?: (aid: string) => void;
  byCat: { WW: Assessment[]; PT: Assessment[]; ST: Assessment[] };
  scoreMap: Record<string, Record<string, PartScore>>;
  weights: Weights;
  trans: TransmutationRow[];
  onSaveScore: (
    studentId: string,
    assessmentId: string,
    score: number | null,
    part: number,
  ) => void;
  onDeleteAssessment?: (aid: string) => void;
  // ADDITIVE: optional bulk saver for Excel-style fill. When provided,
  // a fill-drag commits with ONE call instead of N single saves.
  // Existing onSaveScore behaviour is untouched.
  onBulkFill?: (targets: BulkFillTarget[]) => void | Promise<void>;
}

export function ClassRecordSheet({
  section,
  term,
  subjectType,
  students,
  byCat,
  scoreMap,
  weights,
  trans,
  onSaveScore,
  onDeleteAssessment,
  onEditAssessment,
  onOpenDetails,
  onBulkFill,
}: ClassRecordSheetProps) {
  const activeCats = (["WW", "PT", "ST"] as Category[]).filter(
    (c) => c !== "ST" || weights.st > 0,
  );
  const catWeight: Record<Category, number> = {
    WW: weights.ww,
    PT: weights.pt,
    ST: weights.st,
  };

  const males = students.filter((s) => (s.sex ?? "M").toUpperCase() === "M");
  const females = students.filter((s) => (s.sex ?? "").toUpperCase() === "F");

  // Term Exam MPS: TE is always the last ST column.
  const termExam = getTermExamAssessment(byCat.ST);
  const teMps = computeAssessmentMps(
    scoreMap as Record<string, Record<string, PartScore>>,
    termExam,
    students.map((s) => s.id),
  );

  const subjectTypeLabel =
    SUBJECT_TYPES.find((t) => t.value === subjectType)?.label ?? subjectType;

  const preparedBy = String((section as any).prepared_by ?? (section as any).teacher_name ?? "").trim();
  const checkedBy = String((section as any).checked_by ?? (section as any).adviser ?? "").trim();
  const getLocalPos = (key: string, fallback: string) => {
    const v = (section as any)[key];
    if (v) return String(v).trim() || fallback;
    try {
      if (typeof window !== "undefined") {
        const ls = localStorage.getItem(`eclass_${key}_${(section as any).id}`);
        if (ls) return ls.trim() || fallback;
      }
    } catch {}
    return fallback;
  };
  const preparedByPos = getLocalPos("prepared_by_position", "Subject Teacher");
  const checkedByPos = getLocalPos("checked_by_position", "Master Teacher II");

  // ST now shows: [ST1,ST2,TE] + [WS ST1, WS ST2, WS TE] + PS + WS  (no separate Total)
  // WW/PT keep: [scores] + Total + PS + WS
  // Finals: Initial Grade + Term Grade (transmuted) — Letter Grade hidden per term
  const totalCols =
    2 +
    activeCats.reduce((acc, c) => {
      if (c === "ST") {
        const n = byCat[c].length;
        // assessment cols + WS breakdown cols (n) + PS + WS
        return acc + n + n + 2;
      }
      return acc + byCat[c].length + 3;
    }, 0) +
    2;

  const [focusedId, setFocusedId] = useState<string | null>(null);

  // ADDITIVE-ONLY: Excel-style fill-drag state. Nothing existing removed.
  // orderedStudents mirrors visual row order (males then females).
  const orderedStudents = [...males, ...females];
  const rowIndexOf = (studentId: string) =>
    orderedStudents.findIndex((s) => s.id === studentId);
  const [fillDrag, setFillDrag] = useState<{
    assessmentId: string;
    value: number;
    max: number;
    startRow: number;
    endRow: number;
  } | null>(null);
  const fillDragRef = useRef<typeof fillDrag>(null);
  fillDragRef.current = fillDrag;

  const isInFillRange = (assessmentId: string, rowIndex: number) => {
    if (!fillDrag || fillDrag.assessmentId !== assessmentId) return false;
    const lo = Math.min(fillDrag.startRow, fillDrag.endRow);
    const hi = Math.max(fillDrag.startRow, fillDrag.endRow);
    return rowIndex >= lo && rowIndex <= hi;
  };

  const handleFillStart = (
    e: React.MouseEvent,
    assessmentId: string,
    value: number | null,
    max: number,
    rowIndex: number,
  ) => {
    if (value === null || value === undefined) {
      toast.error("Enter a score first, then drag the corner to fill");
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    (window as any).__eclassFilling = true;
    setFillDrag({ assessmentId, value, max, startRow: rowIndex, endRow: rowIndex });
  };

  const handleFillEnter = (assessmentId: string, rowIndex: number) => {
    setFillDrag((prev) => {
      if (!prev || prev.assessmentId !== assessmentId) return prev;
      if (prev.endRow === rowIndex) return prev;
      return { ...prev, endRow: rowIndex };
    });
  };

  // Commit on mouse-up anywhere (added once, additive).
  useEffect(() => {
    const onUp = () => {
      const drag = fillDragRef.current;
      (window as any).__eclassFilling = false;
      if (!drag) return;
      const lo = Math.min(drag.startRow, drag.endRow);
      const hi = Math.max(drag.startRow, drag.endRow);
      setFillDrag(null);
      if (hi === lo) return; // single click on handle — no fill
      const targets: BulkFillTarget[] = [];
      let existingCount = 0;
      for (let i = lo; i <= hi; i++) {
        const stu = orderedStudents[i];
        if (!stu) continue;
        if (i === drag.startRow) continue; // source already has the value
        const rec = (scoreMap[stu.id]?.[drag.assessmentId] ?? {}) as PartScore;
        const cur = partScoreSum(rec);
        if (cur !== null && cur !== undefined && cur !== drag.value) existingCount++;
        targets.push({ studentId: stu.id, assessmentId: drag.assessmentId, score: drag.value, part: 1 });
      }
      if (!targets.length) return;
      if (existingCount > 0) {
        const ok = confirm(
          `Fill ${targets.length} student${targets.length === 1 ? "" : "s"} with ${drag.value}? This will replace ${existingCount} existing score${existingCount === 1 ? "" : "s"}.`,
        );
        if (!ok) return;
      }
      if (onBulkFill) {
        onBulkFill(targets);
      } else {
        targets.forEach((t) => onSaveScore(t.studentId, t.assessmentId, t.score, t.part));
        toast.success(`Filled ${targets.length} students with ${drag.value}`);
      }
    };
    window.addEventListener("mouseup", onUp);
    return () => window.removeEventListener("mouseup", onUp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderedStudents.length, scoreMap, onBulkFill, onSaveScore]);

  // One assessment cell, shared by WW/PT and ST so the Excel fill handle
  // works everywhere (multi-part/read-only cells keep no handle).
  const renderScoreCell = (
    a: Assessment,
    stu: (typeof students)[0],
    sScores: Record<string, PartScore>,
    globalRow: number,
  ) => {
    const rec: PartScore = sScores[a.id] ?? {};
    const hasExtras = extraMaxes(a).length > 0;
    const sum = partScoreSum(rec);
    const inRange = isInFillRange(a.id, globalRow);
    return (
      <td
        key={a.id}
        className={`${numCell} p-0 relative select-none ${inRange ? "bg-blue-200" : ""}`}
        onMouseEnter={() => handleFillEnter(a.id, globalRow)}
      >
        <div className="relative">
          <CombinedScoreInput
            initial={sum}
            max={assessmentMax(a)}
            readOnly={hasExtras}
            previewValue={inRange ? fillDrag?.value ?? null : null}
            onSave={(v) => onSaveScore(stu.id, a.id, v, 1)}
            onFocus={() => setFocusedId(stu.id)}
            onBlur={() =>
              setFocusedId((cur) => (cur === stu.id ? null : cur))
            }
          />
          {/* Excel-style fill handle: small corner box, drag down. Hidden for multi-part (read-only) cells + print. */}
          {!hasExtras && (
            <span
              title="Drag down to fill (Excel fill)"
              onMouseDown={(e) =>
                handleFillStart(e, a.id, sum, assessmentMax(a), globalRow)
              }
              className="print:hidden absolute bottom-0 right-0 h-2.5 w-2.5 translate-x-[1px] translate-y-[1px] cursor-crosshair border border-white bg-primary hover:bg-primary/70"
            />
          )}
        </div>
      </td>
    );
  };

  const renderStudentRow = (stu: (typeof students)[0], idx: number) => {
    const sScores = scoreMap[stu.id] ?? {};
    const r = computeTerm(sScores, byCat, weights, trans);
    const isFocused = focusedId === stu.id;
    // Global visual row index (males block then females block).
    const globalRow = rowIndexOf(stu.id);
    const displayIdx = globalRow >= 0 ? globalRow : idx;
    return (
      <tr
        key={stu.id}
        className={isFocused ? "bg-yellow-200 print:bg-transparent" : ""}
      >
        <td className={`${cell} text-center w-8`}>{displayIdx + 1}</td>
        <td
          className={`${cell} text-left font-medium whitespace-nowrap min-w-[160px] ${
            isFocused ? "bg-yellow-300 print:bg-transparent" : ""
          }`}
        >
          {formatStudentName(stu)}
        </td>
        {activeCats.map((cat) => {
          if (cat === "ST") {
            const result = r.st;
            const breakdown = r.stBreakdown;
            return (
              <Fragment key={cat}>
                {byCat[cat].map((a) => renderScoreCell(a, stu, sScores, globalRow))}
                {/* WS ST1, WS ST2, WS TE — 30 / 30 / 40 of ST weight */}
                {byCat.ST.map((_, i) => {
                  const item = breakdown?.items[i];
                  return (
                    <td key={`ws-${i}`} className={`${numCell} bg-[#fff7cc]`}>
                      {item && item.ws > 0 ? item.ws.toFixed(2) : ""}
                    </td>
                  );
                })}
                <td className={`${numCell} font-semibold bg-[#e8f0fe]`}>
                  {result.ps > 0 ? result.ps.toFixed(2) : ""}
                </td>
                <td className={`${numCell} font-semibold bg-[#d9ead3]`}>
                  {result.ws > 0 ? result.ws.toFixed(2) : ""}
                </td>
              </Fragment>
            );
          }
          const catKey = cat.toLowerCase() as "ww" | "pt";
          const result = r[catKey];
          return (
            <Fragment key={cat}>
              {byCat[cat].map((a) => renderScoreCell(a, stu, sScores, globalRow))}
              <td className={`${numCell} font-semibold`}>
                {result.total > 0 ? Math.round(result.total) : ""}
              </td>
              <td className={numCell}>
                {result.ps > 0 ? result.ps.toFixed(2) : ""}
              </td>
              <td className={numCell}>
                {result.ws > 0 ? result.ws.toFixed(2) : ""}
              </td>
            </Fragment>
          );
        })}
        <td className={`${numCell} font-semibold`}>
          {r.initial > 0 ? r.initial.toFixed(2) : ""}
        </td>
        <td className={`${numCell} font-bold`}>
          {r.transmuted > 0 ? r.transmuted : ""}
        </td>
      </tr>
    );
  };

  return (
    <div
      id="class-record-sheet"
      className="bg-white text-black text-[10px] leading-tight print:text-[9px]"
    >
      {/* DepEd header */}
      <div className="border-2 border-black print:break-inside-avoid">
        <div className="flex flex-row items-start justify-between px-3 py-2 border-b border-black print:flex-row print:items-start print:justify-between print:px-3 print:py-2">
          <img
            src="/images/deped-seal.png"
            alt="DepEd Seal"
            className="h-16 w-16 shrink-0 object-contain print:h-14 print:w-14"
          />
          <div className="flex-1 text-center px-4 print:px-4">
            <div className="text-sm font-bold uppercase tracking-wide print:text-[13px] print:leading-tight">
              Strengthened Senior High School Class Record
            </div>
            <div className="text-[10px] italic mt-0.5 print:text-[9px] print:mt-0.5">
              (Pursuant to DepEd Order 15 series of 2026)
            </div>
          </div>
          <img
            src="/images/deped-logo.png"
            alt="DepEd"
            className="h-16 w-auto shrink-0 object-contain print:h-14 print:w-auto"
          />
        </div>

        {/* Top meta block: table-auto (NOT fixed) so long values like
            "SANTA MONICA NATIONAL HIGH SCHOOL" wrap instead of overlapping
            neighbouring cells. Column widths via colgroup; values break words. */}
        <table className="eclass-meta-top w-full border-collapse text-[10px] print:text-[9px]">
          <colgroup>
            <col style={{ width: "11%" }} />
            <col style={{ width: "27%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "27%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "12%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td className="border border-black px-1 py-0.5 font-bold whitespace-normal">
                REGION
              </td>
              <td
                className="border border-black px-1 py-0.5 uppercase"
                style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}
              >
                {String(section.region ?? "")}
              </td>
              <td className="border border-black px-1 py-0.5 font-bold whitespace-normal">
                DIVISION
              </td>
              <td
                className="border border-black px-1 py-0.5 uppercase"
                style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}
              >
                {String(section.division ?? "")}
              </td>
              <td
                rowSpan={2}
                className="border border-black px-1 py-0.5 font-bold whitespace-normal align-middle"
              >
                SCHOOL YEAR
              </td>
              <td
                rowSpan={2}
                className="border border-black px-1 py-0.5 uppercase align-middle"
                style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}
              >
                {String(section.school_year ?? "")}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-1 py-0.5 font-bold whitespace-normal">
                SCHOOL NAME
              </td>
              <td
                className="border border-black px-1 py-0.5 uppercase"
                style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}
              >
                {String(section.school_name ?? "")}
              </td>
              <td className="border border-black px-1 py-0.5 font-bold whitespace-normal">
                SCHOOL ID
              </td>
              <td
                className="border border-black px-1 py-0.5 uppercase"
                style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}
              >
                {String(section.school_id ?? "")}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Second meta row: table (not grid) so screen == print.
            The old `grid grid-cols-2 md:grid-cols-6` collapsed to 2 columns in print
            because `md:` is a screen breakpoint — hence the mismatched printout.
            Table with fixed layout guarantees 6 equal columns on screen AND paper.
            No data removed — same 6 fields, same values. */}
        <table className="eclass-meta-table w-full border-collapse table-fixed text-[10px] print:text-[9px]">
          <tbody>
            <tr>
              {(
                [
                  ["TERM", TERM_LABELS[term - 1] ?? `TERM ${term}`],
                  [
                    "GRADE LEVEL AND SECTION",
                    `${section.grade_level ?? ""} - ${section.section_name ?? ""}`,
                  ],
                  ["TEACHER", section.teacher_name],
                  ["TRACK", section.track || section.strand],
                  ["SUBJECT", section.subject_name],
                  ["SUBJECT TYPE", subjectTypeLabel],
                ] as Array<[string, unknown]>
              ).map(([label, value]) => (
                <td
                  key={String(label)}
                  className="border border-black px-2 py-1.5 align-top text-left w-[16.666%] print:px-1.5 print:py-1"
                  style={{ overflowWrap: "anywhere" }}
                >
                  <div className="font-bold text-[9px] leading-tight print:text-[8px] print:leading-tight">
                    {String(label)}
                  </div>
                  <div className="uppercase mt-0.5 leading-tight print:mt-0.5">
                    {String(value ?? "")}
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {/* Grading table */}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse border-2 border-black">
          <thead>
            <tr>
              <th rowSpan={2} className={`${thCell} w-8`}>
                #
              </th>
              <th rowSpan={2} className={`${thCell} text-left min-w-[160px]`}>
                LEARNERS&apos; NAMES
              </th>
              {activeCats.map((cat) => {
                const n = byCat[cat].length;
                const span = cat === "ST" ? n + n + 2 : n + 3;
                return (
                  <th key={cat} colSpan={span} className={thCell}>
                    {cat === "WW" &&
                      `WRITTEN / ORAL WORKS (${Math.round(weights.ww * 100)}%)`}
                    {cat === "PT" &&
                      `PRODUCT / PERFORMANCE TASKS (${Math.round(weights.pt * 100)}%)`}
                    {cat === "ST" &&
                      `SUMMATIVE TESTS & TERM EXAMINATION (${Math.round(weights.st * 100)}%)`}
                  </th>
                );
              })}
              <th rowSpan={2} className={`${thCell} min-w-[52px]`}>
                Initial
                <br />
                Grade
              </th>
              <th rowSpan={2} className={`${thCell} min-w-[52px]`}>
                Term
                <br />
                Grade
              </th>
            </tr>
            <tr>
              {activeCats.map((cat) => (
                <Fragment key={cat}>
                  {byCat[cat].map((a, i) => {
                    const extras = extraMaxes(a);
                    return (
                      <th
                        key={a.id}
                        className={`${thCell} min-w-[36px] relative group`}
                        title={a.notes ? `${a.name}\n\n${a.notes}` : a.name}
                      >
                        <div>{assessmentColumnLabel(cat, i, byCat[cat].length)}</div>
                        <div className="flex justify-center gap-1 print:hidden">
                          {onEditAssessment && (
                            <button
                              type="button"
                              onClick={() => onEditAssessment(a.id)}
                              className="text-primary text-[9px] hover:underline"
                              title="Edit name / notes / max score"
                            >
                              ✎
                            </button>
                          )}
                          {extras.length > 0 && onOpenDetails && (
                            <button
                              type="button"
                              onClick={() => onOpenDetails(a.id)}
                              className="text-indigo-700 hover:underline"
                              title={`View per-part details (base + ${extras.length} extra)`}
                            >
                              <Layers className="h-3 w-3 inline" />
                            </button>
                          )}
                          {onDeleteAssessment && (
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Delete ${a.name}?`)) onDeleteAssessment(a.id);
                              }}
                              className="text-destructive text-[9px] hover:underline"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </th>
                    );
                  })}
                  {cat === "ST" ? (
                    <>
                      {byCat[cat].map((_, i) => {
                        const subW = getSTSubWeights(byCat[cat].length)[i] ?? 0;
                        const lab = assessmentColumnLabel(cat, i, byCat[cat].length);
                        return (
                          <th key={`ws-${lab}`} className={`${thCell} min-w-[44px] bg-[#fff7cc] !text-black text-[9px]`}>
                            WS {lab}
                            <div className="font-normal text-[8px]">({Math.round(subW * 100)}%)</div>
                          </th>
                        );
                      })}
                      <th className={`${thCell} min-w-[40px] bg-[#e8f0fe] !text-black`}>PS</th>
                      <th className={`${thCell} min-w-[40px] bg-[#d9ead3] !text-black`}>WS</th>
                    </>
                  ) : (
                    <>
                      <th className={`${thCell} min-w-[40px]`}>Total</th>
                      <th className={`${thCell} min-w-[40px]`}>PS</th>
                      <th className={`${thCell} min-w-[40px]`}>WS</th>
                    </>
                  )}
                </Fragment>
              ))}
            </tr>
            <tr className="font-semibold">
              <td colSpan={2} className={`${cell} bg-[#d9d9d9] uppercase`}>
                Highest Possible Score
              </td>
              {activeCats.map((cat) => {
                const totalHPS = byCat[cat].reduce(
                  (s, a) => s + assessmentMax(a),
                  0,
                );
                if (cat === "ST") {
                  const subWs = getSTSubWeights(byCat[cat].length);
                  return (
                    <Fragment key={cat}>
                      {byCat[cat].map((a) => (
                        <td key={a.id} className={`${numCell} bg-[#f5f5f5]`}>
                          {assessmentMax(a)}
                        </td>
                      ))}
                      {byCat[cat].map((_, i) => (
                        <td key={`hps-ws-${i}`} className={`${numCell} bg-[#fff7cc]`}>
                          {subWs[i] ? `${Math.round(subWs[i] * 100)}%` : ""}
                        </td>
                      ))}
                      <td className={`${numCell} bg-[#e8f0fe]`}>
                        {totalHPS > 0 ? "100.00" : ""}
                      </td>
                      <td className={`${numCell} bg-[#d9ead3]`}>
                        {totalHPS > 0 ? `${Math.round(catWeight[cat] * 100)}%` : ""}
                      </td>
                    </Fragment>
                  );
                }
                return (
                  <Fragment key={cat}>
                    {byCat[cat].map((a) => (
                      <td key={a.id} className={`${numCell} bg-[#f5f5f5]`}>
                        {assessmentMax(a)}
                      </td>
                    ))}
                    <td className={`${numCell} bg-[#f5f5f5]`}>{totalHPS || ""}</td>
                    <td className={`${numCell} bg-[#f5f5f5]`}>
                      {totalHPS > 0 ? "100.00" : ""}
                    </td>
                    <td className={`${numCell} bg-[#f5f5f5]`}>
                      {totalHPS > 0 ? `${Math.round(catWeight[cat] * 100)}%` : ""}
                    </td>
                  </Fragment>
                );
              })}
              <td colSpan={2} className={`${cell} bg-[#f5f5f5]`} />
            </tr>
          </thead>
          <tbody>
            {!!males.length && (
              <tr>
                <td
                  colSpan={totalCols}
                  className={`${cell} bg-[#d9d9d9] font-bold uppercase tracking-wide py-1`}
                >
                  Male
                </td>
              </tr>
            )}
            {males.map((stu, i) => renderStudentRow(stu, i))}
            {!!females.length && (
              <tr>
                <td
                  colSpan={totalCols}
                  className={`${cell} bg-[#d9d9d9] font-bold uppercase tracking-wide py-1`}
                >
                  Female
                </td>
              </tr>
            )}
            {females.map((stu, i) => renderStudentRow(stu, i))}
            {termExam && (
              <>
                <tr>
                  <td colSpan={totalCols} className={`${cell} bg-[#d9d9d9] font-bold uppercase tracking-wide py-1`}>
                    Term Exam MPS — {termExam.name} (HPS {teMps.hps})
                  </td>
                </tr>
                {(
                  [
                    ["Total Raw Score", teMps.hasData ? String(Math.round(teMps.totalRaw)) : "—"],
                    ["Mean Score (Total ÷ Takers)", teMps.hasData ? teMps.mean.toFixed(2) : "—"],
                    ["MPS % (Mean ÷ HPS × 100)", teMps.hasData ? `${teMps.mps.toFixed(2)}%` : "—"],
                    ["No. of Takers / Enrolled", `${teMps.takers} / ${teMps.enrolled}`],
                  ] as [string, string][]
                ).map(([label, value]) => (
                  <tr key={label}>
                    <td colSpan={2} className={`${cell} uppercase font-semibold bg-[#f5f5f5]`}>
                      {label}
                    </td>
                    {activeCats.map((cat) => (
                      <Fragment key={`${label}-${cat}`}>
                        {byCat[cat].map((a) => (
                          <td key={a.id} className={`${numCell} font-bold bg-yellow-50 print:bg-transparent`}>
                            {a.id === termExam.id ? value : ""}
                          </td>
                        ))}
                        {cat === "ST" ? (
                          <>
                            {byCat[cat].map((_, i) => (
                              <td key={`mps-ws-${i}`} className={`${cell} bg-[#f5f5f5]`} />
                            ))}
                            <td className={`${cell} bg-[#f5f5f5]`} />
                            <td className={`${cell} bg-[#f5f5f5]`} />
                          </>
                        ) : (
                          <>
                            <td className={`${cell} bg-[#f5f5f5]`} />
                            <td className={`${cell} bg-[#f5f5f5]`} />
                            <td className={`${cell} bg-[#f5f5f5]`} />
                          </>
                        )}
                      </Fragment>
                    ))}
                    <td colSpan={2} className={`${cell} bg-[#f5f5f5]`} />
                  </tr>
                ))}
              </>
            )}
            {!students.length && (
              <tr>
                <td
                  colSpan={totalCols}
                  className={`${cell} text-center text-muted-foreground py-6`}
                >
                  Add students first.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {termExam && (
        <div className="mt-2 border border-black px-2 py-1.5 text-[10px] leading-snug">
          <span className="font-bold uppercase">Term Exam MPS Computation ({termExam.name}): </span>
          {teMps.hasData ? (
            <span>
              Total {Math.round(teMps.totalRaw)} ÷ Takers {teMps.takers} = Mean {teMps.mean.toFixed(2)} ÷ HPS {teMps.hps} × 100 ={" "}
              <span className="font-bold">{teMps.mps.toFixed(2)}%</span>
              <span className="text-muted-foreground"> (Enrolled: {teMps.enrolled}; blank/absent excluded)</span>
            </span>
          ) : (
            <span className="italic text-muted-foreground">No term exam scores entered yet.</span>
          )}
        </div>
      )}

      {/* Signature footer - Prepared by (left) / Checked by (right) — utilizes bottom space, stays side-by-side in print */}
      <div className="term-footer mt-10 flex flex-col sm:flex-row justify-between gap-8 px-2 sm:px-6 print:mt-3 print:gap-6 print:flex-row print:justify-between print:px-2 print:pb-0">
        <div className="flex-1 flex flex-col items-center sm:items-start text-center sm:text-left min-w-0 print:items-start">
          <div className="text-[10px] uppercase tracking-wide print:text-[9px]">Prepared by:</div>
          {/* Signature space - blank area for handwritten signature */}
          <div className="h-14 sm:h-16 w-full max-w-[260px] border-b border-black mt-6 mb-2 print:h-10 print:mt-3 print:mb-1.5" aria-hidden />
          <div className="font-bold uppercase text-[11px] tracking-wide border-b border-black sm:border-0 pb-0.5 min-w-[180px] max-w-[260px] w-full text-center sm:text-left print:text-[10px] print:min-w-[160px] print:pb-0">
            {preparedBy || "_________________________"}
          </div>
          <div className="text-[9px] italic mt-1 print:text-[8px] print:mt-1">{preparedByPos}</div>
        </div>
        <div className="flex-1 flex flex-col items-center sm:items-end text-center sm:text-right min-w-0 print:items-end">
          <div className="text-[10px] uppercase tracking-wide print:text-[9px]">Checked by:</div>
          <div className="h-14 sm:h-16 w-full max-w-[260px] border-b border-black mt-6 mb-2 print:h-10 print:mt-3 print:mb-1.5" aria-hidden />
          <div className="font-bold uppercase text-[11px] tracking-wide border-b border-black sm:border-0 pb-0.5 min-w-[180px] max-w-[260px] w-full text-center sm:text-right print:text-[10px] print:min-w-[160px] print:pb-0">
            {checkedBy || "_________________________"}
          </div>
          <div className="text-[9px] italic mt-1 print:text-[8px] print:mt-1">{checkedByPos}</div>
        </div>
      </div>
    </div>
  );
}
