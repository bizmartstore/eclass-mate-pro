import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  ArrowLeft,
  Save,
  Printer,
  Pencil,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Expand,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows, fetchScoresByAssessmentIds } from "@/lib/supabase-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClassRecordSheet } from "@/components/ClassRecordSheet";
import {
  computeTerm,
  getWeights,
  SUBJECT_TYPES,
  type Assessment,
  type Category,
  type SubjectType,
  type TransmutationRow,
} from "@/lib/grading";

export const Route = createFileRoute("/_authenticated/sections/$id")({
  component: SectionDetail,
});

function SectionDetail() {
  const { id } = Route.useParams();

  const { data: section } = useQuery({
    queryKey: ["section", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sections")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  if (!section) return <div className="p-6">Loading…</div>;

  return (
    <div className="space-y-4 max-w-none mx-auto">
      <div className="flex items-center gap-2 print:hidden">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/sections">
            <ArrowLeft className="h-4 w-4 mr-1" /> All Sections
          </Link>
        </Button>
      </div>
      <div className="print:hidden">
        <h1 className="text-2xl md:text-3xl font-bold">
          Grade {section.grade_level} - {section.section_name}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {section.subject_name || "(no subject)"} • {section.strand} • {section.school_year} • {section.semester}
        </p>
      </div>

      <Tabs defaultValue="students">
        <TabsList className="grid grid-cols-4 md:grid-cols-7 w-full print:hidden">
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="input">Input Data</TabsTrigger>
          <TabsTrigger value="t1">Term 1</TabsTrigger>
          <TabsTrigger value="t2">Term 2</TabsTrigger>
          <TabsTrigger value="t3">Term 3</TabsTrigger>
          <TabsTrigger value="checker">Score Checker</TabsTrigger>
          <TabsTrigger value="summary">Summary</TabsTrigger>
        </TabsList>
        <TabsContent value="students"><StudentsTab sectionId={id} /></TabsContent>
        <TabsContent value="input"><InputDataTab section={section} /></TabsContent>
        <TabsContent value="t1"><TermGrid section={section} term={1} subjectType={section.subject_type as SubjectType} /></TabsContent>
        <TabsContent value="t2"><TermGrid section={section} term={2} subjectType={section.subject_type as SubjectType} /></TabsContent>
        <TabsContent value="t3"><TermGrid section={section} term={3} subjectType={section.subject_type as SubjectType} /></TabsContent>
        <TabsContent value="checker"><ScoreCheckerTab sectionId={id} subjectType={section.subject_type as SubjectType} /></TabsContent>
        <TabsContent value="summary"><SummaryTab sectionId={id} subjectType={section.subject_type as SubjectType} /></TabsContent>
      </Tabs>
    </div>
  );
}

/* -------------------- Students -------------------- */

function StudentsTab({ sectionId }: { sectionId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [bulk, setBulk] = useState("");
  const [form, setForm] = useState({
    id: "",
    lrn: "",
    last_name: "",
    first_name: "",
    middle_name: "",
    sex: "M",
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", sectionId],
    queryFn: async () => {
      return fetchAllRows("students", "*", (q) => q.eq("section_id", sectionId).order("last_name"));
    },
  });

  const filtered = students
    .filter((s) => {
      const q = search.toLowerCase();
      return (
        !q ||
        s.last_name.toLowerCase().includes(q) ||
        s.first_name.toLowerCase().includes(q) ||
        (s.lrn ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const sa = (a.sex ?? "M").toUpperCase() === "F" ? 1 : 0;
      const sb = (b.sex ?? "M").toUpperCase() === "F" ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return a.last_name.localeCompare(b.last_name);
    });

  const save = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const payload = {
        teacher_id: u.user.id,
        section_id: sectionId,
        lrn: form.lrn || null,
        last_name: form.last_name,
        first_name: form.first_name,
        middle_name: form.middle_name || null,
        sex: form.sex,
      };
      if (form.id) {
        const { error } = await supabase
          .from("students")
          .update(payload)
          .eq("id", form.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("students").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students", sectionId] });
      setOpen(false);
      setForm({ id: "", lrn: "", last_name: "", first_name: "", middle_name: "", sex: "M" });
      toast.success("Saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const bulkAdd = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const rows = bulk
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          // Format: LastName, FirstName MiddleName  OR  LastName, FirstName, MiddleName
          const [last, rest] = line.split(",");
          const r = (rest ?? "").trim().split(/\s+/);
          return {
            teacher_id: u.user!.id,
            section_id: sectionId,
            last_name: (last ?? "").trim() || line,
            first_name: r[0] ?? "",
            middle_name: r.slice(1).join(" ") || null,
            sex: "M",
          };
        });
      if (!rows.length) return;
      const { error } = await supabase.from("students").insert(rows);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students", sectionId] });
      setBulkOpen(false);
      setBulk("");
      toast.success("Students added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (sid: string) => {
      const { error } = await supabase.from("students").delete().eq("id", sid);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["students", sectionId] }),
  });

  return (
    <div className="space-y-4 mt-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Input
          placeholder="Search by name or LRN..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <div className="flex-1" />
        <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
          <DialogTrigger asChild>
            <Button variant="outline"><Plus className="h-4 w-4 mr-1" />Bulk Add</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Bulk Add Students</DialogTitle></DialogHeader>
            <p className="text-xs text-muted-foreground">
              One per line. Format: <code>LastName, FirstName MiddleName</code>
            </p>
            <textarea
              className="w-full h-48 border rounded p-2 text-sm font-mono"
              value={bulk}
              onChange={(e) => setBulk(e.target.value)}
              placeholder="Dela Cruz, Juan Santos&#10;Reyes, Maria Lopez"
            />
            <DialogFooter>
              <Button onClick={() => bulkAdd.mutate()} disabled={bulkAdd.isPending}>
                Add Students
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setForm({ id: "", lrn: "", last_name: "", first_name: "", middle_name: "", sex: "M" }); }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-1" />Add Student</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{form.id ? "Edit Student" : "Add Student"}</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label="LRN" className="col-span-2"><Input value={form.lrn} onChange={(e) => setForm({ ...form, lrn: e.target.value })} /></Field>
              <Field label="Last Name"><Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></Field>
              <Field label="First Name"><Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></Field>
              <Field label="Middle Name"><Input value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} /></Field>
              <Field label="Sex">
                <Select value={form.sex} onValueChange={(v) => setForm({ ...form, sex: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="M">Male</SelectItem>
                    <SelectItem value="F">Female</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <DialogFooter>
              <Button onClick={() => save.mutate()} disabled={save.isPending || !form.last_name || !form.first_name}>
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr className="text-left">
                <th className="px-3 py-2 w-10">#</th>
                <th className="px-3 py-2">LRN</th>
                <th className="px-3 py-2">Last Name</th>
                <th className="px-3 py-2">First Name</th>
                <th className="px-3 py-2">Middle Name</th>
                <th className="px-3 py-2">Sex</th>
                <th className="px-3 py-2 w-20"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s, i) => (
                <tr key={s.id} className={`border-t ${(s.sex ?? "M").toUpperCase() === "F" ? "bg-pink-50/40" : ""}`}>
                  <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                  <td className="px-3 py-2 font-mono text-xs">{s.lrn ?? "—"}</td>
                  <td className="px-3 py-2 font-medium">{s.last_name}</td>
                  <td className="px-3 py-2">{s.first_name}</td>
                  <td className="px-3 py-2">{s.middle_name ?? ""}</td>
                  <td className="px-3 py-2">
                    <Select
                      value={(s.sex ?? "M").toUpperCase()}
                      onValueChange={async (v) => {
                        const { error } = await supabase.from("students").update({ sex: v }).eq("id", s.id);
                        if (error) return toast.error(error.message);
                        qc.invalidateQueries({ queryKey: ["students", sectionId] });
                      }}
                    >
                      <SelectTrigger className="h-8 w-20"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="M">Male</SelectItem>
                        <SelectItem value="F">Female</SelectItem>
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setForm({
                          id: s.id,
                          lrn: s.lrn ?? "",
                          last_name: s.last_name,
                          first_name: s.first_name,
                          middle_name: s.middle_name ?? "",
                          sex: (s.sex ?? "M").toUpperCase(),
                        });
                        setOpen(true);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { if (confirm("Delete student?")) del.mutate(s.id); }}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr><td colSpan={7} className="text-center text-muted-foreground py-8">No students.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* -------------------- Input Data -------------------- */

function InputDataTab({ section }: { section: Record<string, any> }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    region: section.region ?? "",
    division: section.division ?? "",
    school_name: section.school_name ?? "",
    school_id: section.school_id ?? "",
    teacher_name: section.teacher_name ?? "",
    subject_name: section.subject_name ?? "",
    subject_type: section.subject_type,
    grade_level: section.grade_level,
    track: section.track ?? "",
    strand: section.strand ?? "",
    section_name: section.section_name,
    school_year: section.school_year,
    semester: section.semester,
    adviser: section.adviser ?? "",
    prepared_by: (section as any).prepared_by ?? section.teacher_name ?? "",
    prepared_by_position: (section as any).prepared_by_position ?? "Subject Teacher",
    checked_by: (section as any).checked_by ?? section.adviser ?? "",
    checked_by_position: (section as any).checked_by_position ?? "School Head / Principal",
  });

  // keep form in sync when section is refetched (e.g. after save or external update)
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      region: section.region ?? "",
      division: section.division ?? "",
      school_name: section.school_name ?? "",
      school_id: section.school_id ?? "",
      teacher_name: section.teacher_name ?? "",
      subject_name: section.subject_name ?? "",
      subject_type: section.subject_type,
      grade_level: section.grade_level,
      track: section.track ?? "",
      strand: section.strand ?? "",
      section_name: section.section_name,
      school_year: section.school_year,
      semester: section.semester,
      adviser: section.adviser ?? "",
      prepared_by: (section as any).prepared_by ?? section.teacher_name ?? "",
      prepared_by_position: (section as any).prepared_by_position ?? "Subject Teacher",
      checked_by: (section as any).checked_by ?? section.adviser ?? "",
      checked_by_position: (section as any).checked_by_position ?? "School Head / Principal",
    }));
  }, [section.id, (section as any).prepared_by, (section as any).prepared_by_position, (section as any).checked_by, (section as any).checked_by_position, section.teacher_name, section.adviser, section.region, section.division, section.school_name, section.school_id, section.subject_name, section.subject_type, section.grade_level, section.track, section.strand, section.section_name, section.school_year, section.semester]);

  const save = useMutation({
    mutationFn: async () => {
      // Try to save with new signature columns; fallback if columns not yet migrated
      const payload: Record<string, any> = { ...form };
      let { error } = await supabase.from("sections").update(payload).eq("id", section.id);
      if (error && (error.code === "42703" || error.message?.includes("prepared_by") || error.message?.includes("checked_by") || error.message?.includes("prepared_by_position") || error.message?.includes("checked_by_position"))) {
        // columns missing on remote DB (migration not yet applied) -> fallback to teacher_name/adviser
        const fallback: Record<string, any> = { ...form };
        delete fallback.prepared_by;
        delete fallback.prepared_by_position;
        delete fallback.checked_by;
        delete fallback.checked_by_position;
        fallback.teacher_name = form.prepared_by || form.teacher_name;
        fallback.adviser = form.checked_by || form.adviser;
        const { error: fbError } = await supabase.from("sections").update(fallback).eq("id", section.id);
        if (fbError) throw fbError;
        toast.success("Saved (using fallback fields - please apply DB migration for dedicated signature columns)");
        return;
      } else if (error) {
        throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["section", section.id] });
      qc.invalidateQueries({ queryKey: ["sections"] });
      toast.success("Saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const w = getWeights(form.subject_type as SubjectType);

  return (
    <div className="space-y-4 mt-4">
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field label="Region"><Input value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></Field>
          <Field label="Division"><Input value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })} /></Field>
          <Field label="School Name"><Input value={form.school_name} onChange={(e) => setForm({ ...form, school_name: e.target.value })} /></Field>
          <Field label="School ID"><Input value={form.school_id} onChange={(e) => setForm({ ...form, school_id: e.target.value })} /></Field>
          <Field label="Teacher Name"><Input value={form.teacher_name} onChange={(e) => setForm({ ...form, teacher_name: e.target.value })} /></Field>
          <Field label="Adviser"><Input value={form.adviser} onChange={(e) => setForm({ ...form, adviser: e.target.value })} /></Field>
          <Field label="Subject Name"><Input value={form.subject_name} onChange={(e) => setForm({ ...form, subject_name: e.target.value })} /></Field>
          <Field label="Subject Type" className="md:col-span-2">
            <Select value={form.subject_type} onValueChange={(v) => setForm({ ...form, subject_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {SUBJECT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Grade Level">
            <Select value={form.grade_level} onValueChange={(v) => setForm({ ...form, grade_level: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="11">Grade 11</SelectItem>
                <SelectItem value="12">Grade 12</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Track"><Input value={form.track} onChange={(e) => setForm({ ...form, track: e.target.value })} /></Field>
          <Field label="Strand"><Input value={form.strand} onChange={(e) => setForm({ ...form, strand: e.target.value })} /></Field>
          <Field label="Section"><Input value={form.section_name} onChange={(e) => setForm({ ...form, section_name: e.target.value })} /></Field>
          <Field label="School Year"><Input value={form.school_year} onChange={(e) => setForm({ ...form, school_year: e.target.value })} /></Field>
          <Field label="Term">
            <Select value={form.semester} onValueChange={(v) => setForm({ ...form, semester: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Term 1">Term 1</SelectItem>
                <SelectItem value="Term 2">Term 2</SelectItem>
                <SelectItem value="Term 3">Term 3</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Prepared by (name)" >
            <Input
              value={form.prepared_by}
              onChange={(e) => setForm({ ...form, prepared_by: e.target.value })}
              placeholder="e.g. Juan Dela Cruz"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Bottom-left name. Blank = Teacher Name.</p>
          </Field>
          <Field label="Prepared by - Position" >
            <Input
              value={form.prepared_by_position}
              onChange={(e) => setForm({ ...form, prepared_by_position: e.target.value })}
              placeholder="e.g. Subject Teacher, Master Teacher I"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Title under signature. Editable.</p>
          </Field>
          <Field label="Checked by (name)" >
            <Input
              value={form.checked_by}
              onChange={(e) => setForm({ ...form, checked_by: e.target.value })}
              placeholder="e.g. Maria Santos"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Bottom-right name. Blank = Adviser.</p>
          </Field>
          <Field label="Checked by - Position" >
            <Input
              value={form.checked_by_position}
              onChange={(e) => setForm({ ...form, checked_by_position: e.target.value })}
              placeholder="e.g. Department Head, Principal II"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Title under signature. Editable (not fixed to Principal).</p>
          </Field>
        </div>
        <div className="flex justify-end mt-4">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            <Save className="h-4 w-4 mr-2" /> Save Input Data
          </Button>
        </div>
      </Card>

      <Card className="p-4 bg-primary/5">
        <div className="text-sm font-medium mb-2">Grading Weights for this subject type</div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <WeightBox label="Written / Oral Works" value={`${w.ww * 100}%`} />
          <WeightBox label="Performance / Product Tasks" value={`${w.pt * 100}%`} />
          <WeightBox label="Summative + Term Exam" value={w.st === 0 ? "N/A" : `${w.st * 100}%`} />
        </div>
      </Card>
    </div>
  );
}

function WeightBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold text-primary mt-1">{value}</div>
    </div>
  );
}

/* -------------------- Term Grid -------------------- */

const CAT_LABEL: Record<Category, string> = {
  WW: "Written / Oral",
  PT: "Performance Task",
  ST: "Summative / Term Exam",
};

function TermGrid({
  section,
  term,
  subjectType,
}: {
  section: Record<string, any>;
  term: number;
  subjectType: SubjectType;
}) {
  const sectionId = section.id as string;
  const qc = useQueryClient();
  const weights = getWeights(subjectType);

  const { data: students = [] } = useQuery({
    queryKey: ["students", sectionId],
    queryFn: async () => {
      return fetchAllRows("students", "*", (q) => q.eq("section_id", sectionId).order("last_name"));
    },
  });

  const { data: assessments = [] } = useQuery({
    queryKey: ["assessments", sectionId, term],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessments")
        .select("*")
        .eq("section_id", sectionId)
        .eq("term", term)
        .order("category")
        .order("position");
      if (error) throw error;
      return data as Assessment[] & Record<string, any>[];
    },
  });

  const { data: scoresRaw = [] } = useQuery({
    queryKey: ["scores", sectionId, term],
    queryFn: async () => {
      const aids = (assessments as any[]).map((a) => a.id);
      return fetchScoresByAssessmentIds(aids, "*");
    },
    enabled: assessments.length > 0,
  });

  const { data: trans = [] } = useQuery({
    queryKey: ["transmutation"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transmutation_table")
        .select("min_initial, max_initial, transmuted")
        .order("max_initial", { ascending: false });
      if (error) throw error;
      return data as TransmutationRow[];
    },
  });

  const scoreMap = useMemo(() => {
    const m: Record<string, Record<string, Record<number, number | null>>> = {};
    for (const r of scoresRaw as any[]) {
      if (!m[r.student_id]) m[r.student_id] = {};
      if (!m[r.student_id][r.assessment_id]) m[r.student_id][r.assessment_id] = {};
      m[r.student_id][r.assessment_id][Number(r.part) || 1] = r.score;
    }
    return m;
  }, [scoresRaw]);

  const byCat = useMemo(() => {
    const a = assessments as Assessment[];
    return {
      WW: a.filter((x) => x.category === "WW"),
      PT: a.filter((x) => x.category === "PT"),
      ST: a.filter((x) => x.category === "ST"),
    };
  }, [assessments]);

  const CAT_CAP: Partial<Record<Category, number>> = { WW: 5, PT: 3 };

  const addAssessment = useMutation({
    mutationFn: async ({ category, name, hps, notes }: { category: Category; name: string; hps: number; notes: string }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const existing = (assessments as Assessment[]).filter((a) => a.category === category);
      const cap = CAT_CAP[category];
      if (cap && existing.length >= cap) {
        throw new Error(`Maximum of ${cap} ${category === "WW" ? "quizzes" : "performance tasks"} per term.`);
      }
      const { error } = await supabase.from("assessments").insert({
        teacher_id: u.user.id,
        section_id: sectionId,
        term,
        category,
        name,
        highest_score: hps,
        position: existing.length,
        notes: notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments", sectionId, term] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const editAssessment = useMutation({
    mutationFn: async ({
      id,
      name,
      notes,
      highest_score,
      extra_max_scores,
    }: {
      id: string;
      name: string;
      notes: string;
      highest_score: number;
      extra_max_scores: number[];
    }) => {
      const additional_max_score = extra_max_scores.length
        ? extra_max_scores.reduce((s, n) => s + n, 0)
        : null;
      const { error } = await supabase
        .from("assessments")
        .update({
          name,
          notes: notes || null,
          highest_score,
          extra_max_scores,
          additional_max_score,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments", sectionId, term] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const delAssessment = useMutation({
    mutationFn: async (aid: string) => {
      const { error } = await supabase.from("assessments").delete().eq("id", aid);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assessments", sectionId, term] });
      qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
    },
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const editingAssessment = (assessments as Assessment[]).find((a) => a.id === editingId) ?? null;
  const detailsAssessment = (assessments as Assessment[]).find((a) => a.id === detailsId) ?? null;

  const saveScore = useCallback(
    async (studentId: string, assessmentId: string, score: number | null, part: number) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { error } = await supabase
        .from("student_scores")
        .upsert(
          {
            teacher_id: u.user.id,
            student_id: studentId,
            assessment_id: assessmentId,
            part,
            score,
          },
          { onConflict: "student_id,assessment_id,part" },
        );
      if (error) toast.error(error.message);
      else {
        toast.success("Saved", { duration: 1000 });
        qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
      }
    },
    [qc, sectionId, term],
  );

  // Fullscreen + fit-to-width state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fitToWidth, setFitToWidth] = useState(true);
  const [zoom, setZoom] = useState(100);
  const containerRef = useRef<HTMLDivElement>(null);
  const sheetMeasureRef = useRef<HTMLDivElement>(null);
  const [autoScale, setAutoScale] = useState(1);

  const calcAutoScale = useCallback(() => {
    if (!isFullscreen || !fitToWidth || !containerRef.current || !sheetMeasureRef.current) return;
    const containerW = containerRef.current.clientWidth - 24;
    const sheetW = sheetMeasureRef.current.scrollWidth;
    if (sheetW > 0 && containerW > 0) {
      const s = Math.min(1, containerW / sheetW);
      setAutoScale(s);
    }
  }, [isFullscreen, fitToWidth]);

  useEffect(() => {
    if (!isFullscreen) return;
    calcAutoScale();
    const onResize = () => calcAutoScale();
    window.addEventListener("resize", onResize);
    // delay for content render
    const t = setTimeout(calcAutoScale, 100);
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(t);
    };
  }, [isFullscreen, fitToWidth, calcAutoScale, students.length, assessments.length]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  // Try native fullscreen API when toggled
  const toggleFullscreen = useCallback(async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      // optional native fullscreen for extra immersion (best-effort)
      try {
        if (containerRef.current && document.fullscreenEnabled) {
          // defer so container is in DOM as fixed overlay first
          setTimeout(() => containerRef.current?.requestFullscreen?.().catch(() => {}), 50);
        }
      } catch {}
    } else {
      setIsFullscreen(false);
      try {
        if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      } catch {}
    }
  }, [isFullscreen]);

  // listen for native fullscreen exit (Esc in native mode)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // if native fullscreen exited but overlay still open, keep overlay until user clicks exit
        // no auto-close to avoid jarring
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [isFullscreen]);

  const effectiveScale = fitToWidth ? autoScale : zoom / 100;

  return (
    <div className="mt-4 space-y-4">
      <div className="flex items-center gap-2 flex-wrap print:hidden">
        <AddAssessmentButton
          category="WW"
          disabled={byCat.WW.length >= 5}
          onAdd={(name, hps, notes) => addAssessment.mutate({ category: "WW", name, hps, notes })}
        />
        <AddAssessmentButton
          category="PT"
          disabled={byCat.PT.length >= 3}
          onAdd={(name, hps, notes) => addAssessment.mutate({ category: "PT", name, hps, notes })}
        />
        {weights.st > 0 && (
          <AddAssessmentButton
            category="ST"
            onAdd={(name, hps, notes) => addAssessment.mutate({ category: "ST", name, hps, notes })}
          />
        )}
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground hidden lg:inline">
            Max 5 quizzes • Max 3 performance • Weights: WW {weights.ww * 100}% • PT {weights.pt * 100}% • ST {weights.st === 0 ? "N/A" : `${weights.st * 100}%`}
          </span>
          <Button size="sm" variant="outline" onClick={toggleFullscreen} title={isFullscreen ? "Exit full screen (Esc)" : "View full screen — fits to width so no left/right scroll"}>
            {isFullscreen ? <Minimize2 className="h-4 w-4 mr-1" /> : <Maximize2 className="h-4 w-4 mr-1" />}
            {isFullscreen ? "Exit Full Screen" : "Full Screen"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1" /> Print Class Record
          </Button>
        </div>
      </div>

      {/* Normal inline card */}
      {!isFullscreen && (
        <Card className="overflow-hidden p-3 md:p-4 print:border-0 print:shadow-none print:p-0">
          <ClassRecordSheet
            section={section}
            term={term}
            subjectType={subjectType}
            students={students as any[]}
            byCat={byCat}
            scoreMap={scoreMap}
            weights={weights}
            trans={trans}
            onSaveScore={saveScore}
            onDeleteAssessment={(aid) => delAssessment.mutate(aid)}
            onEditAssessment={(aid) => setEditingId(aid)}
            onOpenDetails={(aid) => setDetailsId(aid)}
          />
        </Card>
      )}

      {/* Fullscreen overlay */}
      {isFullscreen && (
        <div
          ref={containerRef}
          className="fixed inset-0 z-50 bg-white flex flex-col print:static print:inset-auto print:z-auto"
        >
          <div className="shrink-0 sticky top-0 z-10 bg-white border-b flex flex-wrap items-center gap-2 px-3 py-2 shadow-sm print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <Expand className="h-4 w-4 text-primary shrink-0" />
              <span className="font-semibold text-sm truncate">
                {String(section.grade_level ?? "")} - {String(section.section_name ?? "")} • Term {term} — Full Screen
              </span>
              <span className="hidden sm:inline text-xs text-muted-foreground">editable — no left/right scroll when “Fit to width” is on</span>
            </div>
            <div className="ml-auto flex items-center gap-2 flex-wrap">
              <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none border rounded px-2 py-1 bg-muted/30">
                <input
                  type="checkbox"
                  checked={fitToWidth}
                  onChange={(e) => setFitToWidth(e.target.checked)}
                  className="rounded"
                />
                Fit to width
              </label>
              {!fitToWidth ? (
                <div className="flex items-center gap-1 border rounded px-2 py-1 bg-muted/30">
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setZoom((z) => Math.max(40, z - 10))} title="Zoom out">
                    <ZoomOut className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs font-mono w-10 text-center">{zoom}%</span>
                  <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => setZoom((z) => Math.min(200, z + 10))} title="Zoom in">
                    <ZoomIn className="h-3.5 w-3.5" />
                  </Button>
                  <input
                    type="range"
                    min={40}
                    max={200}
                    step={5}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-20 hidden sm:block"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-1 text-xs text-muted-foreground border rounded px-2 py-1 bg-muted/30">
                  <span className="font-mono">{Math.round(autoScale * 100)}%</span>
                  <span className="hidden sm:inline">auto-fit</span>
                  <Button size="sm" variant="ghost" className="h-6 px-2 ml-1" onClick={calcAutoScale}>
                    Recalc
                  </Button>
                </div>
              )}
              <Button size="sm" onClick={toggleFullscreen} className="gap-1">
                <Minimize2 className="h-4 w-4" /> Exit (Esc)
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-muted/20 p-2 md:p-4">
            <div className="bg-white shadow-sm border mx-auto" style={{ width: fitToWidth ? "100%" : "max-content", minWidth: fitToWidth ? undefined : "100%" }}>
              <div
                ref={sheetMeasureRef}
                style={
                  effectiveScale !== 1
                    ? {
                        transform: `scale(${effectiveScale})`,
                        transformOrigin: "top left",
                        width: `${100 / effectiveScale}%`,
                      }
                    : undefined
                }
                className="p-3 md:p-4"
              >
                <ClassRecordSheet
                  section={section}
                  term={term}
                  subjectType={subjectType}
                  students={students as any[]}
                  byCat={byCat}
                  scoreMap={scoreMap}
                  weights={weights}
                  trans={trans}
                  onSaveScore={saveScore}
                  onDeleteAssessment={(aid) => delAssessment.mutate(aid)}
                  onEditAssessment={(aid) => setEditingId(aid)}
                  onOpenDetails={(aid) => setDetailsId(aid)}
                />
              </div>
            </div>
            <div className="text-center text-[11px] text-muted-foreground mt-3 print:hidden">
              Tip: Press <kbd className="px-1 py-0.5 border rounded bg-white text-[10px]">Esc</kbd> to exit full screen. Scores are still editable here.
            </div>
          </div>
        </div>
      )}

      <EditAssessmentDialog
        assessment={editingAssessment}
        onClose={() => setEditingId(null)}
        onSave={(name, notes, highest_score, extra_max_scores) => {
          if (!editingId) return;
          editAssessment.mutate(
            { id: editingId, name, notes, highest_score, extra_max_scores },
            { onSuccess: () => setEditingId(null) },
          );
        }}
      />

      <DetailsDialog
        assessment={detailsAssessment}
        students={students as any[]}
        scoreMap={scoreMap}
        onClose={() => setDetailsId(null)}
        onSaveScore={saveScore}
      />
    </div>
  );
}

function AddAssessmentButton({
  category,
  onAdd,
  disabled,
}: {
  category: Category;
  onAdd: (name: string, hps: number, notes: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [hps, setHps] = useState("100");
  const [notes, setNotes] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={disabled}>
          <Plus className="h-3 w-3 mr-1" /> Add {CAT_LABEL[category]}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>New {CAT_LABEL[category]} column</DialogTitle></DialogHeader>
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Quiz 1" /></Field>
        <Field label="Highest Possible Score"><Input type="number" value={hps} onChange={(e) => setHps(e.target.value)} /></Field>
        <Field label="Note (shown on hover, not printed)">
          <textarea
            className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Chapter 1 quiz on cell biology"
          />
        </Field>
        <DialogFooter>
          <Button
            onClick={() => {
              const h = Number(hps);
              if (!name || !h || h <= 0) { toast.error("Invalid"); return; }
              onAdd(name, h, notes);
              setName(""); setHps("100"); setNotes(""); setOpen(false);
            }}
          >Add</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditAssessmentDialog({
  assessment,
  onClose,
  onSave,
}: {
  assessment: Assessment | null;
  onClose: () => void;
  onSave: (
    name: string,
    notes: string,
    highest_score: number,
    extra_max_scores: number[],
  ) => void;
}) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [hps, setHps] = useState("100");
  const [extras, setExtras] = useState<string[]>([]);
  const open = !!assessment;

  useEffect(() => {
    if (assessment) {
      setName(assessment.name);
      setNotes(assessment.notes ?? "");
      setHps(String(assessment.highest_score ?? ""));
      const existing =
        assessment.extra_max_scores && assessment.extra_max_scores.length
          ? assessment.extra_max_scores.map((n) => String(n))
          : assessment.additional_max_score
            ? [String(assessment.additional_max_score)]
            : [];
      setExtras(existing);
    }
  }, [assessment]);

  const h = Number(hps);
  const extraNums = extras.map((v) => Number(v) || 0);
  const totalMax = (h || 0) + extraNums.reduce((s, n) => s + n, 0);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit column</DialogTitle></DialogHeader>
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Base Max Score (Part 1)">
          <Input type="number" min={1} value={hps} onChange={(e) => setHps(e.target.value)} />
        </Field>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs">Additional Score Parts</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setExtras([...extras, "10"])}
            >
              <Plus className="h-3 w-3 mr-1" /> Add another part
            </Button>
          </div>
          {!extras.length && (
            <div className="text-xs text-muted-foreground italic">
              No extra parts. Add one to raise the total max score.
            </div>
          )}
          {extras.map((v, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground w-16">Part {i + 2}</span>
              <Input
                type="number"
                min={1}
                value={v}
                onChange={(e) => {
                  const copy = [...extras];
                  copy[i] = e.target.value;
                  setExtras(copy);
                }}
                placeholder="max"
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setExtras(extras.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ))}
        </div>

        <div className="text-xs text-muted-foreground -mt-1">
          Total max: <span className="font-semibold">{totalMax || 0}</span>.
          {extras.length > 0
            ? " The class record shows a single combined score. Use the details button on the column header to enter each part separately."
            : " Only one score box will appear per student."}
        </div>

        <Field label="Note (shown on hover, not printed)">
          <textarea
            className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              if (!name.trim()) { toast.error("Name required"); return; }
              if (!h || h <= 0) { toast.error("Base max must be > 0"); return; }
              for (const n of extraNums) {
                if (!n || n <= 0) { toast.error("All extra parts must be > 0"); return; }
              }
              onSave(name.trim(), notes, h, extraNums);
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailsDialog({
  assessment,
  students,
  scoreMap,
  onClose,
  onSaveScore,
}: {
  assessment: Assessment | null;
  students: Array<{ id: string; last_name: string; first_name: string; sex?: string | null }>;
  scoreMap: Record<string, Record<string, Record<number, number | null>>>;
  onClose: () => void;
  onSaveScore: (studentId: string, assessmentId: string, score: number | null, part: number) => void;
}) {
  const open = !!assessment;
  if (!assessment) return null;
  const extras = assessment.extra_max_scores?.length
    ? assessment.extra_max_scores
    : assessment.additional_max_score
      ? [assessment.additional_max_score]
      : [];
  const partMaxes = [assessment.highest_score, ...extras.map((n) => Number(n))];
  const totalMax = partMaxes.reduce((s, n) => s + n, 0);

  const sorted = [...students].sort((a, b) => {
    const sa = (a.sex ?? "M").toUpperCase() === "F" ? 1 : 0;
    const sb = (b.sex ?? "M").toUpperCase() === "F" ? 1 : 0;
    if (sa !== sb) return sa - sb;
    return a.last_name.localeCompare(b.last_name);
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {assessment.name} — per-part details
          </DialogTitle>
        </DialogHeader>
        <div className="text-xs text-muted-foreground">
          Base max {assessment.highest_score}
          {extras.length > 0 && ` + ${extras.map((n, i) => `Part ${i + 2}: ${n}`).join(", ")}`}
          {" "}· Total {totalMax}. Enter each part separately here. The main class record shows the sum only.
        </div>
        <div className="overflow-x-auto border rounded">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="px-2 py-1 text-left">#</th>
                <th className="px-2 py-1 text-left">Student</th>
                {partMaxes.map((m, i) => (
                  <th key={i} className="px-2 py-1 text-center">
                    Part {i + 1}
                    <div className="text-[10px] font-normal">/{m}</div>
                  </th>
                ))}
                <th className="px-2 py-1 text-center bg-primary/10">Total /{totalMax}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((stu, i) => {
                const rec = scoreMap[stu.id]?.[assessment.id] ?? {};
                const sum = partMaxes.reduce((s, _, idx) => {
                  const v = rec[idx + 1];
                  return s + (v ?? 0);
                }, 0);
                const anyEntered = partMaxes.some((_, idx) => rec[idx + 1] !== null && rec[idx + 1] !== undefined);
                return (
                  <tr key={stu.id} className={`border-t ${(stu.sex ?? "M").toUpperCase() === "F" ? "bg-pink-50/40" : ""}`}>
                    <td className="px-2 py-1 text-muted-foreground">{i + 1}</td>
                    <td className="px-2 py-1 font-medium">{stu.last_name}, {stu.first_name}</td>
                    {partMaxes.map((m, idx) => {
                      const part = idx + 1;
                      const cur = rec[part] ?? null;
                      return (
                        <td key={idx} className="px-1 py-1">
                          <PartInput
                            initial={cur}
                            max={m}
                            onSave={(v) => onSaveScore(stu.id, assessment.id, v, part)}
                          />
                        </td>
                      );
                    })}
                    <td className="px-2 py-1 text-center font-mono font-semibold bg-primary/5">
                      {anyEntered ? Math.round(sum) : ""}
                    </td>
                  </tr>
                );
              })}
              {!sorted.length && (
                <tr><td colSpan={partMaxes.length + 3} className="text-center text-muted-foreground py-6">No students.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PartInput({
  initial,
  max,
  onSave,
}: {
  initial: number | null;
  max: number;
  onSave: (v: number | null) => void;
}) {
  const [val, setVal] = useState(initial?.toString() ?? "");
  const ref = useRef(initial);
  useEffect(() => {
    setVal(initial?.toString() ?? "");
    ref.current = initial;
  }, [initial]);
  return (
    <Input
      type="number"
      inputMode="decimal"
      min={0}
      max={max}
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        const num = val === "" ? null : Number(val);
        if (num === ref.current) return;
        if (num !== null && (Number.isNaN(num) || num < 0 || num > max)) {
          toast.error(`Score must be 0–${max}`);
          setVal(ref.current?.toString() ?? "");
          return;
        }
        if (ref.current !== null && ref.current !== undefined) {
          const ok = confirm(`Replace existing ${ref.current} with ${num === null ? "(blank)" : num}?`);
          if (!ok) { setVal(ref.current?.toString() ?? ""); return; }
        }
        onSave(num);
      }}
      className="w-16 h-8 text-center text-sm font-mono"
      placeholder={`/${max}`}
    />
  );
}


/* -------------------- Summary -------------------- */

function SummaryTab({ sectionId, subjectType }: { sectionId: string; subjectType: SubjectType }) {
  const weights = getWeights(subjectType);
  const { data: students = [] } = useQuery({
    queryKey: ["students", sectionId],
    queryFn: async () => {
      return fetchAllRows("students", "*", (q) => q.eq("section_id", sectionId).order("last_name"));
    },
  });

  const { data: assessments = [] } = useQuery({
    queryKey: ["assessments-all", sectionId],
    queryFn: async () => {
      return fetchAllRows<any>("assessments", "*", (q) => q.eq("section_id", sectionId)) as Promise<Assessment[] & Record<string, any>[]>;
    },
  });

  const { data: scoresRaw = [] } = useQuery({
    queryKey: ["scores-all", sectionId],
    queryFn: async () => {
      const aids = (assessments as any[]).map((a) => a.id);
      return fetchScoresByAssessmentIds(aids, "*");
    },
    enabled: assessments.length > 0,
  });

  const { data: trans = [] } = useQuery({
    queryKey: ["transmutation"],
    queryFn: async () => {
      const { data } = await supabase.from("transmutation_table").select("min_initial,max_initial,transmuted").order("max_initial", { ascending: false });
      return (data ?? []) as TransmutationRow[];
    },
  });

  const scoreMap = useMemo(() => {
    const m: Record<string, Record<string, number | null>> = {};
    for (const r of scoresRaw as any[]) {
      if (!m[r.student_id]) m[r.student_id] = {};
      m[r.student_id][r.assessment_id] = r.score;
    }
    return m;
  }, [scoresRaw]);

  const termAssess = (term: number) => {
    const a = (assessments as Assessment[] & any[]).filter((x: any) => x.term === term);
    return { WW: a.filter((x: any) => x.category === "WW"), PT: a.filter((x: any) => x.category === "PT"), ST: a.filter((x: any) => x.category === "ST") };
  };

  return (
    <div className="mt-4">
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                <th className="px-3 py-2 text-left">#</th>
                <th className="px-3 py-2 text-left">Student</th>
                <th className="px-3 py-2 text-center">Term 1</th>
                <th className="px-3 py-2 text-center">Term 2</th>
                <th className="px-3 py-2 text-center">Term 3</th>
                <th className="px-3 py-2 text-center bg-primary/10">Final Avg</th>
                <th className="px-3 py-2 text-center bg-primary/10">Letter</th>
                <th className="px-3 py-2 text-center bg-primary/10">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s: any, i) => {
                const sScores = scoreMap[s.id] ?? {};
                const t1 = computeTerm(sScores, termAssess(1), weights, trans).transmuted;
                const t2 = computeTerm(sScores, termAssess(2), weights, trans).transmuted;
                const t3 = computeTerm(sScores, termAssess(3), weights, trans).transmuted;
                const final = Math.round((t1 + t2 + t3) / 3);
                const passed = final >= 75;
                const letter =
                  final >= 90 ? "Outstanding" :
                  final >= 85 ? "Very Satisfactory" :
                  final >= 80 ? "Satisfactory" :
                  final >= 75 ? "Fairly Satisfactory" : "Did Not Meet Expectations";
                return (
                  <tr key={s.id} className="border-t">
                    <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2 font-medium">{s.last_name}, {s.first_name}</td>
                    <td className="px-3 py-2 text-center font-mono">{t1}</td>
                    <td className="px-3 py-2 text-center font-mono">{t2}</td>
                    <td className="px-3 py-2 text-center font-mono">{t3}</td>
                    <td className="px-3 py-2 text-center font-bold bg-primary/5">{final}</td>
                    <td className="px-3 py-2 text-center text-xs bg-primary/5">{letter}</td>
                    <td className={`px-3 py-2 text-center bg-primary/5 font-medium ${passed ? "text-emerald-700" : "text-destructive"}`}>
                      {passed ? "Passed" : "Failed"}
                    </td>
                  </tr>
                );
              })}
              {!students.length && (
                <tr><td colSpan={8} className="text-center text-muted-foreground py-8">No students.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={`space-y-1 ${className ?? ""}`}><Label className="text-xs">{label}</Label>{children}</div>;
}

/* -------------------- Score Checker -------------------- */

function ScoreCheckerTab({ sectionId, subjectType }: { sectionId: string; subjectType: SubjectType }) {
  const weights = getWeights(subjectType);
  const [term, setTerm] = useState("1");
  const [studentId, setStudentId] = useState<string>("");
  const [search, setSearch] = useState("");

  const { data: students = [] } = useQuery({
    queryKey: ["students", sectionId],
    queryFn: async () => {
      return fetchAllRows("students", "*", (q) => q.eq("section_id", sectionId).order("last_name"));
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
  });

  const { data: scoresRaw = [] } = useQuery({
    queryKey: ["scores-checker", sectionId, termNum, studentId],
    queryFn: async () => {
      if (!studentId || !assessments.length) return [];
      const aids = (assessments as Assessment[]).map((a) => a.id);
      const { data, error } = await supabase
        .from("student_scores")
        .select("*")
        .eq("student_id", studentId)
        .in("assessment_id", aids);
      if (error) throw error;
      return data;
    },
    enabled: !!studentId && assessments.length > 0,
  });

  const { data: trans = [] } = useQuery({
    queryKey: ["transmutation"],
    queryFn: async () => {
      const { data } = await supabase.from("transmutation_table").select("min_initial,max_initial,transmuted").order("max_initial", { ascending: false });
      return (data ?? []) as TransmutationRow[];
    },
  });

  const scoreMap: Record<string, number | null> = useMemo(() => {
    const m: Record<string, number | null> = {};
    for (const r of scoresRaw as any[]) m[r.assessment_id] = r.score;
    return m;
  }, [scoresRaw]);

  const byCat = useMemo(() => {
    const a = assessments as Assessment[];
    return {
      WW: a.filter((x) => x.category === "WW"),
      PT: a.filter((x) => x.category === "PT"),
      ST: a.filter((x) => x.category === "ST"),
    };
  }, [assessments]);

  const filteredStudents = useMemo(() => {
    const q = search.toLowerCase().trim();
    return (students as any[]).filter((s) =>
      !q ||
      s.last_name.toLowerCase().includes(q) ||
      s.first_name.toLowerCase().includes(q),
    );
  }, [students, search]);

  const selected = (students as any[]).find((s) => s.id === studentId);
  const termComp = selected ? computeTerm(scoreMap, byCat, weights, trans) : null;

  const catLabel: Record<Category, string> = {
    WW: "Written / Oral (Quizzes)",
    PT: "Performance Tasks",
    ST: "Summative Tests & Term Exam",
  };

  return (
    <div className="space-y-4 mt-4">
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field label="Term">
            <Select value={term} onValueChange={(v) => setTerm(v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Term 1</SelectItem>
                <SelectItem value="2">Term 2</SelectItem>
                <SelectItem value="3">Term 3</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Search Student">
            <Input placeholder="Type name..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </Field>
          <Field label="Select Student">
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger><SelectValue placeholder="Choose student" /></SelectTrigger>
              <SelectContent>
                {filteredStudents.map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.last_name}, {s.first_name}
                  </SelectItem>
                ))}
                {!filteredStudents.length && (
                  <div className="px-3 py-2 text-xs text-muted-foreground">No matches</div>
                )}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </Card>

      {!selected && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          Choose a term and student to view their scores.
        </Card>
      )}

      {selected && (
        <Card className="p-4 space-y-4">
          <div>
            <div className="text-lg font-bold">{selected.last_name}, {selected.first_name} {selected.middle_name ?? ""}</div>
            <div className="text-xs text-muted-foreground">Term {termNum}</div>
          </div>

          {(["WW", "PT", "ST"] as Category[]).filter((c) => c !== "ST" || weights.st > 0).map((cat) => {
            const list = byCat[cat];
            const result =
              cat === "WW" ? termComp?.ww : cat === "PT" ? termComp?.pt : termComp?.st;
            return (
              <div key={cat} className="border rounded-md overflow-hidden">
                <div className="bg-muted px-3 py-2 font-semibold text-sm">{catLabel[cat]}</div>
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs">
                    <tr>
                      <th className="text-left px-3 py-1.5">#</th>
                      <th className="text-left px-3 py-1.5">Name</th>
                      <th className="text-left px-3 py-1.5">Note</th>
                      <th className="text-center px-3 py-1.5">Score</th>
                      <th className="text-center px-3 py-1.5">Highest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((a, i) => {
                      const sc = scoreMap[a.id];
                      return (
                        <tr key={a.id} className="border-t">
                          <td className="px-3 py-1.5 text-muted-foreground">{i + 1}</td>
                          <td className="px-3 py-1.5 font-medium">{a.name}</td>
                          <td className="px-3 py-1.5 text-xs text-muted-foreground italic">{a.notes ?? ""}</td>
                          <td className="px-3 py-1.5 text-center font-mono">{sc ?? "—"}</td>
                          <td className="px-3 py-1.5 text-center font-mono">{a.highest_score}</td>
                        </tr>
                      );
                    })}
                    {!list.length && (
                      <tr><td colSpan={5} className="text-center text-muted-foreground py-4 text-xs">No entries.</td></tr>
                    )}
                  </tbody>
                  {result && result.hps > 0 && (
                    <tfoot className="bg-muted/40 text-xs font-semibold">
                      <tr>
                        <td colSpan={3} className="px-3 py-1.5 text-right">Totals</td>
                        <td className="px-3 py-1.5 text-center font-mono">{result.total} / {result.hps}</td>
                        <td className="px-3 py-1.5 text-center font-mono">PS {result.ps.toFixed(2)} · WS {result.ws.toFixed(2)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            );
          })}

          {termComp && (
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="rounded border p-3 text-center">
                <div className="text-xs text-muted-foreground">Initial Grade</div>
                <div className="text-2xl font-bold">{termComp.initial > 0 ? termComp.initial.toFixed(2) : "—"}</div>
              </div>
              <div className="rounded border p-3 text-center bg-primary/5">
                <div className="text-xs text-muted-foreground">Transmuted Grade</div>
                <div className="text-2xl font-bold text-primary">{termComp.transmuted > 0 ? termComp.transmuted : "—"}</div>
              </div>
              <div className="rounded border p-3 text-center">
                <div className="text-xs text-muted-foreground">Remarks</div>
                <div className={`text-lg font-semibold ${termComp.remarks === "Passed" ? "text-emerald-700" : "text-destructive"}`}>
                  {termComp.transmuted > 0 ? termComp.remarks : "—"}
                </div>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
