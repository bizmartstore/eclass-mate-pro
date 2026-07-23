import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { extraMaxes, partMax, type Assessment } from "@/lib/grading";

export const Route = createFileRoute("/_authenticated/quick-entry")({
  head: () => ({
    meta: [
      { title: "Quick Score Entry — SSHS E-Class Record" },
      {
        name: "description",
        content:
          "Mobile-friendly score entry. Pick a section, term and assessment, then tap through students to record scores fast.",
      },
      { property: "og:title", content: "Quick Score Entry — SSHS E-Class Record" },
      {
        property: "og:description",
        content: "Mobile-first way to record class scores in seconds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: QuickEntry,
});

function QuickEntry() {
  const qc = useQueryClient();
  const [sectionId, setSectionId] = useState<string>("");
  const [term, setTerm] = useState<string>("1");
  const [assessmentId, setAssessmentId] = useState<string>("");
  const [part, setPart] = useState<"1" | "2">("1");

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sections")
        .select("id, grade_level, section_name, subject_name")
        .order("section_name");
      if (error) throw error;
      return data;
    },
  });

  const termNum = Number(term);

  const { data: assessments = [] } = useQuery({
    queryKey: ["assessments", sectionId, termNum],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessments")
        .select("*")
        .eq("section_id", sectionId)
        .eq("term", termNum)
        .order("category")
        .order("position");
      if (error) throw error;
      return data as Assessment[];
    },
    enabled: !!sectionId,
  });

  const assessment = assessments.find((a) => a.id === assessmentId) ?? null;
  const hasP2 =
    !!assessment?.additional_max_score && assessment.additional_max_score > 0;
  const max =
    part === "2"
      ? Number(assessment?.additional_max_score ?? 0)
      : Number(assessment?.highest_score ?? 0);

  const { data: students = [] } = useQuery({
    queryKey: ["students", sectionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, last_name, first_name, sex")
        .eq("section_id", sectionId)
        .order("last_name");
      if (error) throw error;
      return data;
    },
    enabled: !!sectionId,
  });

  const sortedStudents = useMemo(
    () =>
      [...students].sort((a, b) => {
        const sa = (a.sex ?? "M").toUpperCase() === "F" ? 1 : 0;
        const sb = (b.sex ?? "M").toUpperCase() === "F" ? 1 : 0;
        if (sa !== sb) return sa - sb;
        return a.last_name.localeCompare(b.last_name);
      }),
    [students],
  );

  const { data: scoresRaw = [] } = useQuery({
    queryKey: ["scores-quick", assessmentId],
    queryFn: async () => {
      if (!assessmentId) return [];
      const { data, error } = await supabase
        .from("student_scores")
        .select("student_id, score, part")
        .eq("assessment_id", assessmentId);
      if (error) throw error;
      return data;
    },
    enabled: !!assessmentId,
  });

  const scoreLookup = useMemo(() => {
    const m: Record<string, { p1: number | null; p2: number | null }> = {};
    for (const r of scoresRaw as any[]) {
      if (!m[r.student_id]) m[r.student_id] = { p1: null, p2: null };
      if (r.part === 2) m[r.student_id].p2 = r.score;
      else m[r.student_id].p1 = r.score;
    }
    return m;
  }, [scoresRaw]);

  async function saveScore(
    studentId: string,
    score: number | null,
    prev: number | null,
  ) {
    if (score !== null && (Number.isNaN(score) || score < 0 || score > max)) {
      toast.error(`Score must be 0–${max}`);
      return false;
    }
    if (prev !== null && score !== prev) {
      const ok = confirm(
        `Replace existing score ${prev} with ${score === null ? "(blank)" : score}?`,
      );
      if (!ok) return false;
    }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return false;
    const { error } = await supabase.from("student_scores").upsert(
      {
        teacher_id: u.user.id,
        student_id: studentId,
        assessment_id: assessmentId,
        part: Number(part),
        score,
      },
      { onConflict: "student_id,assessment_id,part" },
    );
    if (error) {
      toast.error(error.message);
      return false;
    }
    qc.invalidateQueries({ queryKey: ["scores-quick", assessmentId] });
    return true;
  }

  return (
    <div className="max-w-lg mx-auto p-3 space-y-3">
      <div>
        <h1 className="text-xl font-bold">Quick Score Entry</h1>
        <p className="text-xs text-muted-foreground">
          Mobile-friendly: pick section → term → assessment, then enter scores per student.
        </p>
      </div>

      <Card className="p-3 space-y-3">
        <div className="space-y-1">
          <Label className="text-xs">Section</Label>
          <Select value={sectionId} onValueChange={(v) => { setSectionId(v); setAssessmentId(""); }}>
            <SelectTrigger><SelectValue placeholder="Choose section" /></SelectTrigger>
            <SelectContent>
              {sections.map((s: any) => (
                <SelectItem key={s.id} value={s.id}>
                  Grade {s.grade_level} - {s.section_name} · {s.subject_name ?? ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-xs">Term</Label>
            <Select value={term} onValueChange={(v) => { setTerm(v); setAssessmentId(""); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Term 1</SelectItem>
                <SelectItem value="2">Term 2</SelectItem>
                <SelectItem value="3">Term 3</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Assessment</Label>
            <Select value={assessmentId} onValueChange={setAssessmentId} disabled={!sectionId}>
              <SelectTrigger><SelectValue placeholder="Quiz / PT / Test" /></SelectTrigger>
              <SelectContent>
                {assessments.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    [{a.category}] {a.name} ({a.highest_score}
                    {a.additional_max_score ? `+${a.additional_max_score}` : ""})
                  </SelectItem>
                ))}
                {!assessments.length && (
                  <div className="px-3 py-2 text-xs text-muted-foreground">
                    No assessments yet
                  </div>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        {hasP2 && (
          <div className="space-y-1">
            <Label className="text-xs">Which part are you entering?</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={part === "1" ? "default" : "outline"}
                onClick={() => setPart("1")}
                className={part === "1" ? "" : "bg-blue-50"}
              >
                Part 1 · max {assessment?.highest_score}
              </Button>
              <Button
                type="button"
                variant={part === "2" ? "default" : "outline"}
                onClick={() => setPart("2")}
                className={part === "2" ? "" : "bg-amber-50"}
              >
                Part 2 · max {assessment?.additional_max_score}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {assessment && (
        <Card className="divide-y">
          {sortedStudents.map((s: any, i) => {
            const rec = scoreLookup[s.id] ?? { p1: null, p2: null };
            const current = part === "2" ? rec.p2 : rec.p1;
            const other = part === "2" ? rec.p1 : rec.p2;
            return (
              <StudentRow
                key={s.id}
                index={i + 1}
                name={`${s.last_name}, ${s.first_name}`}
                sex={(s.sex ?? "M").toUpperCase()}
                current={current}
                other={other}
                otherLabel={hasP2 ? (part === "2" ? "P1" : "P2") : null}
                max={max}
                onSave={(v) => saveScore(s.id, v, current)}
              />
            );
          })}
          {!sortedStudents.length && (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No students in this section.
            </div>
          )}
        </Card>
      )}
      {!assessment && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          Pick a section, term and assessment to start.
        </Card>
      )}
    </div>
  );
}

function StudentRow({
  index,
  name,
  sex,
  current,
  other,
  otherLabel,
  max,
  onSave,
}: {
  index: number;
  name: string;
  sex: string;
  current: number | null;
  other: number | null;
  otherLabel: string | null;
  max: number;
  onSave: (v: number | null) => Promise<boolean>;
}) {
  const [val, setVal] = useState(current?.toString() ?? "");
  const [saving, setSaving] = useState(false);

  return (
    <div
      className={`flex items-center gap-3 p-3 ${
        sex === "F" ? "bg-pink-50/40" : "bg-blue-50/30"
      }`}
    >
      <div className="w-6 text-xs text-muted-foreground">{index}</div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm truncate">{name}</div>
        <div className="text-[10px] text-muted-foreground">
          {sex === "F" ? "Female" : "Male"}
          {otherLabel && other !== null && ` · ${otherLabel}: ${other}`}
        </div>
      </div>
      <Input
        type="number"
        inputMode="decimal"
        min={0}
        max={max}
        step="0.01"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={`/${max}`}
        className="w-24 h-12 text-center text-lg font-mono"
      />
      <Button
        size="sm"
        disabled={saving || val === (current?.toString() ?? "")}
        onClick={async () => {
          setSaving(true);
          const num = val === "" ? null : Number(val);
          const ok = await onSave(num);
          setSaving(false);
          if (!ok) setVal(current?.toString() ?? "");
          else toast.success("Saved", { duration: 800 });
        }}
      >
        {saving ? "…" : "Save"}
      </Button>
    </div>
  );
}
