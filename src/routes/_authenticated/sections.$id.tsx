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
  ClipboardPaste,
  Gift,
  CheckSquare,
  ArrowRightLeft,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows, fetchScoresByAssessmentIds } from "@/lib/supabase-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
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
  assessmentMax,
  computeAssessmentMps,
  computeTerm,
  extraMaxes,
  getTermExamAssessment,
  getWeights,
  partScoreSum,
  selectEffectiveTransmutationTable,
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

  // Robust portrait/landscape for print — also handles Ctrl+P.
  // Summary (folio 8.5×13 portrait) vs Term sheets (landscape).
  // Also hides Chrome's default header/footer text ("9/8/26, 2:21 PM SSHS E-Class Record System")
  // by temporarily clearing document.title and using margin:0 + inner padding.
  useEffect(() => {
    let originalTitle = document.title;
    const applyPrintClass = () => {
      originalTitle = document.title;
      // Clear title so Chrome header shows blank instead of "SSHS E-Class Record System"
      // The date part is hidden via @page margin:0 + padding fallback.
      document.title = "";
      const summary = document.getElementById("summary-of-grades");
      const termSheet = document.getElementById("class-record-sheet");
      const isSummaryVisible =
        !!summary &&
        !!(summary.offsetParent !== null) &&
        summary.getBoundingClientRect().height > 4 &&
        getComputedStyle(summary).display !== "none";
      const isTermVisible =
        !!termSheet &&
        !!(termSheet.offsetParent !== null) &&
        termSheet.getBoundingClientRect().height > 4 &&
        getComputedStyle(termSheet).display !== "none";
      const html = document.documentElement;
      html.classList.remove("print-summary", "print-term");
      if (isSummaryVisible && !isTermVisible) html.classList.add("print-summary");
      else if (isTermVisible && !isSummaryVisible) html.classList.add("print-term");
      else if (isSummaryVisible) html.classList.add("print-summary");
      else html.classList.add("print-term");
    };
    const clearPrintClass = () => {
      document.title = originalTitle;
      document.documentElement.classList.remove("print-summary", "print-term");
    };
    window.addEventListener("beforeprint", applyPrintClass);
    window.addEventListener("afterprint", clearPrintClass);
    // Also handle Chrome's print preview via media query change
    const mql = window.matchMedia("print");
    const onMql = (e: MediaQueryListEvent) => {
      if (e.matches) applyPrintClass();
      else clearPrintClass();
    };
    if (mql.addEventListener) mql.addEventListener("change", onMql);
    return () => {
      window.removeEventListener("beforeprint", applyPrintClass);
      window.removeEventListener("afterprint", clearPrintClass);
      if (mql.removeEventListener) mql.removeEventListener("change", onMql);
    };
  }, []);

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
        <TabsContent value="summary"><SummaryTab section={section} subjectType={section.subject_type as SubjectType} /></TabsContent>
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

function getLocalCheckedPos(sectionId: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(`eclass_checked_by_position_${sectionId}`);
  } catch { return null; }
}
function getLocalPreparedPos(sectionId: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(`eclass_prepared_by_position_${sectionId}`);
  } catch { return null; }
}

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
    prepared_by_position: (section as any).prepared_by_position ?? getLocalPreparedPos(section.id as string) ?? "Subject Teacher",
    checked_by: (section as any).checked_by ?? section.adviser ?? "",
    checked_by_position: (section as any).checked_by_position ?? getLocalCheckedPos(section.id as string) ?? "Master Teacher II",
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
      prepared_by_position: (section as any).prepared_by_position ?? getLocalPreparedPos(section.id as string) ?? "Subject Teacher",
      checked_by: (section as any).checked_by ?? section.adviser ?? "",
      checked_by_position: (section as any).checked_by_position ?? getLocalCheckedPos(section.id as string) ?? "Master Teacher II",
    }));
  }, [section.id, (section as any).prepared_by, (section as any).prepared_by_position, (section as any).checked_by, (section as any).checked_by_position, section.teacher_name, section.adviser, section.region, section.division, section.school_name, section.school_id, section.subject_name, section.subject_type, section.grade_level, section.track, section.strand, section.section_name, section.school_year, section.semester]);

  const save = useMutation({
    mutationFn: async () => {
      // Persist positions to localStorage as fallback when DB columns missing
      try {
        if (typeof window !== "undefined") {
          localStorage.setItem(`eclass_checked_by_position_${section.id}`, form.checked_by_position);
          localStorage.setItem(`eclass_prepared_by_position_${section.id}`, form.prepared_by_position);
        }
      } catch {}
      // Try to save with new signature columns; fallback if columns not yet migrated
      const payload: Record<string, any> = { ...form };
      let { error } = await supabase.from("sections").update(payload as any).eq("id", section.id);
      if (error && (error.code === "42703" || error.message?.includes("prepared_by") || error.message?.includes("checked_by") || error.message?.includes("prepared_by_position") || error.message?.includes("checked_by_position"))) {
        // columns missing on remote DB (migration not yet applied) -> fallback to teacher_name/adviser
        // but keep positions in localStorage so UI doesn't revert to Master Teacher II
        const fallback: Record<string, any> = { ...form };
        delete fallback.prepared_by;
        delete fallback.prepared_by_position;
        delete fallback.checked_by;
        delete fallback.checked_by_position;
        fallback.teacher_name = form.prepared_by || form.teacher_name;
        fallback.adviser = form.checked_by || form.adviser;
        const { error: fbError } = await supabase.from("sections").update(fallback as any).eq("id", section.id);
        if (fbError) throw fbError;
        // localStorage already holds the selected positions — show hint to apply DB migration for permanent storage
        toast.success("Saved (positions kept locally — please apply DB migration for permanent storage)");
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
            <Select
              value={form.checked_by_position}
              onValueChange={(v) => setForm({ ...form, checked_by_position: v })}
            >
              <SelectTrigger><SelectValue placeholder="Select position" /></SelectTrigger>
              <SelectContent>
                {["Master Teacher I", "Master Teacher II", "Head Teacher", "Principal I", "Principal II"].map((pos) => (
                  <SelectItem key={pos} value={pos}>{pos}</SelectItem>
                ))}
                {form.checked_by_position &&
                  !["Master Teacher I", "Master Teacher II", "Head Teacher", "Principal I", "Principal II"].includes(form.checked_by_position) && (
                    <SelectItem value={form.checked_by_position}>{form.checked_by_position}</SelectItem>
                  )}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">Default is Master Teacher II — choose any of the 5 positions to show as default under Checked by.</p>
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
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("transmutation_table")
        .select("min_initial, max_initial, transmuted, teacher_id")
        .order("max_initial", { ascending: false });
      if (error) throw error;
      // Same effective table the Settings tab shows: own customs win over globals.
      return selectEffectiveTransmutationTable(
        (data ?? []) as TransmutationRow[],
        u.user?.id ?? null,
      );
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

  const termExam = getTermExamAssessment(byCat.ST);
  const teMps = useMemo(
    () =>
      computeAssessmentMps(
        scoreMap as Record<string, Record<string, Record<number, number | null>>>,
        termExam,
        (students as any[]).map((s: any) => s.id),
      ),
    [scoreMap, termExam, students],
  );

  const CAT_CAP: Partial<Record<Category, number>> = { WW: 5, PT: 3, ST: 3 };

  const addAssessment = useMutation({
    mutationFn: async ({ category, name, hps, notes }: { category: Category; name: string; hps: number; notes: string }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const existing = (assessments as Assessment[]).filter((a) => a.category === category);
      const cap = CAT_CAP[category];
      if (cap && existing.length >= cap) {
        const label = category === "WW" ? "quizzes" : category === "PT" ? "performance tasks" : "summative / term exams (ST1, ST2, TE)";
        throw new Error(`Maximum of ${cap} ${label} per term.`);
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assessments", sectionId, term] });
      // Keep Summary (all-terms) in sync — otherwise Term 1-3 grades appear stale there
      qc.invalidateQueries({ queryKey: ["assessments-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
    },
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["assessments", sectionId, term] });
      qc.invalidateQueries({ queryKey: ["assessments-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
    },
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
      qc.invalidateQueries({ queryKey: ["assessments-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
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
        // Summary aggregates all terms → must refresh when any term score changes
        qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
      }
    },
    [qc, sectionId, term],
  );

  // ADDITIVE-ONLY: bulk saver for Excel-style fill-drag. Single upsert for
  // the whole filled range (one toast + one invalidate). Existing
  // saveScore above is untouched.
  const bulkFillScores = useCallback(
    async (
      targets: Array<{ studentId: string; assessmentId: string; score: number | null; part: number }>,
    ) => {
      if (!targets.length) return;
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) {
        toast.error("Not signed in");
        return;
      }
      const rows = targets.map((t) => ({
        teacher_id: u.user!.id,
        student_id: t.studentId,
        assessment_id: t.assessmentId,
        part: t.part,
        score: t.score,
      }));
      const { error } = await supabase
        .from("student_scores")
        .upsert(rows, { onConflict: "student_id,assessment_id,part" });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(`Filled ${rows.length} students`);
      qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
      // Summary aggregates all terms → refresh after a bulk fill too
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
    },
    [qc, sectionId, term],
  );

  // Print helper: force landscape for Term sheets (and let global beforeprint handle Ctrl+P)
  // Also hide browser header/footer text by clearing title temporarily.
  const handlePrintTerm = useCallback(() => {
    const prevTitle = document.title;
    document.title = "";
    document.documentElement.classList.add("print-term");
    document.documentElement.classList.remove("print-summary");
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.documentElement.classList.remove("print-term");
        document.title = prevTitle;
      }, 800);
    }, 60);
  }, []);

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
            disabled={byCat.ST.length >= 3}
            onAdd={(name, hps, notes) => addAssessment.mutate({ category: "ST", name, hps, notes })}
          />
        )}
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground hidden lg:inline">
            Max 5 quizzes • Max 3 performance • Weights: WW {weights.ww * 100}% • PT {weights.pt * 100}% • ST {weights.st === 0 ? "N/A" : `${weights.st * 100}%`} • Tip: drag the small corner box down to fill scores like Excel
          </span>
          <BulkPasteScoresDialog
            students={students as any[]}
            byCat={byCat}
            scoreMap={scoreMap}
            sectionId={sectionId}
            term={term}
            onDone={() => {
              qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
              qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
            }}
          />
          <ConsiderationPointsDialog
            students={students as any[]}
            byCat={byCat}
            scoreMap={scoreMap}
            sectionId={sectionId}
            term={term}
          />
          <TransferTermScoresButton sectionId={sectionId} currentTerm={term} />
          <DeleteScoresButton
            students={students as any[]}
            scoreMap={scoreMap}
            byCat={byCat}
            sectionId={sectionId}
            term={term}
          />
          <Button size="sm" variant="outline" onClick={toggleFullscreen} title={isFullscreen ? "Exit full screen (Esc)" : "View full screen — fits to width so no left/right scroll"}>
            {isFullscreen ? <Minimize2 className="h-4 w-4 mr-1" /> : <Maximize2 className="h-4 w-4 mr-1" />}
            {isFullscreen ? "Exit Full Screen" : "Full Screen"}
          </Button>
          <Button size="sm" variant="outline" onClick={handlePrintTerm}>
            <Printer className="h-4 w-4 mr-1" /> Print Class Record
          </Button>
        </div>
      </div>

      {/* Normal inline card */}
      {!isFullscreen && (
        <>
          <Card className="p-4 print:hidden">
            <div className="text-sm font-medium mb-2">
              Term {term} Exam MPS{" "}
              <span className="text-xs font-normal text-muted-foreground">
                Mean ÷ HPS × 100 · blank/absent excluded
              </span>
            </div>
            {!termExam ? (
              <div className="text-xs text-muted-foreground italic">
                No Summative / Term Exam column yet — add an ST column (TE) to compute MPS.
              </div>
            ) : !teMps.hasData ? (
              <div className="text-xs text-muted-foreground italic">
                {termExam.name} (HPS {teMps.hps}) — no scores entered yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-center">
                <div className="rounded border bg-card p-3">
                  <div className="text-xs text-muted-foreground">Term Exam</div>
                  <div className="text-sm font-bold mt-1 truncate" title={termExam.name}>
                    {termExam.name} / {teMps.hps}
                  </div>
                </div>
                <div className="rounded border bg-card p-3">
                  <div className="text-xs text-muted-foreground">Total Raw ÷ Takers</div>
                  <div className="text-sm font-bold mt-1">
                    {Math.round(teMps.totalRaw)} ÷ {teMps.takers}
                  </div>
                  <div className="text-[11px] text-muted-foreground">enrolled {teMps.enrolled}</div>
                </div>
                <div className="rounded border bg-card p-3">
                  <div className="text-xs text-muted-foreground">Mean Score</div>
                  <div className="text-sm font-bold mt-1">{teMps.mean.toFixed(2)}</div>
                </div>
                <div className="rounded border bg-card p-3 border-primary">
                  <div className="text-xs text-muted-foreground">MPS</div>
                  <div className="text-xl font-bold text-primary mt-1">{teMps.mps.toFixed(2)}%</div>
                </div>
                <div className="rounded border bg-muted/50 p-3 text-left col-span-2 md:col-span-1">
                  <div className="text-[11px] leading-snug text-muted-foreground">
                    {Math.round(teMps.totalRaw)} ÷ {teMps.takers} = {teMps.mean.toFixed(2)} ÷ {teMps.hps} × 100
                  </div>
                </div>
              </div>
            )}
          </Card>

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
              onBulkFill={bulkFillScores}
              onDeleteAssessment={(aid) => delAssessment.mutate(aid)}
              onEditAssessment={(aid) => setEditingId(aid)}
              onOpenDetails={(aid) => setDetailsId(aid)}
            />
          </Card>
        </>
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
                  onBulkFill={bulkFillScores}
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
        sectionId={sectionId}
        term={term}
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

/* -------------------- Transfer / Copy Term Scores (ADDITIVE-ONLY) --------------------
 * Copies assessment columns + student scores from one term to another
 * WITHIN THE SAME SECTION. Never deletes anything:
 * - Source term columns & scores are left untouched.
 * - Destination term columns & scores are never deleted.
 * - Matching columns (same Category + same Name, case-insensitive) are reused.
 * - Mode "add" only fills blank destination scores; "overwrite" replaces
 *   matching destination scores with source values (with confirm).
 * RLS already scopes everything to auth.uid() = teacher_id, so other
 * teachers' data can never be touched. Uses paginated fetches so large
 * classes (>1000 scores) copy completely.
 */

function TransferTermScoresButton({
  sectionId,
  currentTerm,
}: {
  sectionId: string;
  currentTerm: number;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [sourceTerm, setSourceTerm] = useState(String(currentTerm));
  const [destTerm, setDestTerm] = useState(String(currentTerm === 1 ? 2 : 1));
  const [mode, setMode] = useState<"add" | "overwrite">("add");

  useEffect(() => {
    if (open) {
      setSourceTerm(String(currentTerm));
      setDestTerm(String(currentTerm === 1 ? 2 : 1));
      setMode("add");
    }
  }, [open, currentTerm]);

  const srcNum = Number(sourceTerm);
  const dstNum = Number(destTerm);

  const { data: srcAssessments = [] } = useQuery({
    queryKey: ["assessments", sectionId, srcNum],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessments")
        .select("*")
        .eq("section_id", sectionId)
        .eq("term", srcNum)
        .order("category")
        .order("position");
      if (error) throw error;
      return data as any[];
    },
    enabled: open,
  });

  const { data: dstAssessments = [] } = useQuery({
    queryKey: ["assessments", sectionId, dstNum],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assessments")
        .select("*")
        .eq("section_id", sectionId)
        .eq("term", dstNum)
        .order("category")
        .order("position");
      if (error) throw error;
      return data as any[];
    },
    enabled: open,
  });

  const srcIds = (srcAssessments as any[]).map((a) => a.id);
  const dstIds = (dstAssessments as any[]).map((a) => a.id);

  const { data: srcScores = [] } = useQuery({
    queryKey: ["transfer-src-scores", sectionId, srcNum],
    queryFn: async () => fetchScoresByAssessmentIds(srcIds, "student_id, assessment_id, part, score"),
    enabled: open && srcIds.length > 0,
  });

  const { data: dstScores = [] } = useQuery({
    queryKey: ["transfer-dst-scores", sectionId, dstNum],
    queryFn: async () => fetchScoresByAssessmentIds(dstIds, "student_id, assessment_id, part, score"),
    enabled: open && dstIds.length > 0,
  });

  const normKey = (category: string, name: string) =>
    `${String(category).toUpperCase()}::${String(name ?? "").trim().toLowerCase()}`;

  const dstByKey = useMemo(() => {
    const m = new Map<string, any>();
    for (const a of dstAssessments as any[]) m.set(normKey(a.category, a.name), a);
    return m;
  }, [dstAssessments]);

  const preview = useMemo(() => {
    let matched = 0;
    let toCreate = 0;
    for (const a of srcAssessments as any[]) {
      if (dstByKey.has(normKey(a.category, a.name))) matched++;
      else toCreate++;
    }
    return { matched, toCreate, srcCols: srcAssessments.length, dstCols: dstAssessments.length, srcScores: (srcScores as any[]).length, dstScores: (dstScores as any[]).length };
  }, [srcAssessments, dstAssessments, srcScores, dstScores, dstByKey]);

  const transfer = useMutation({
    mutationFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      if (srcNum === dstNum) throw new Error("Source and destination terms must be different.");
      if (!srcAssessments.length) throw new Error(`Term ${srcNum} has no columns to copy.`);

      // Re-fetch destination columns fresh (avoid stale preview race)
      const { data: freshDst, error: dstErr } = await supabase
        .from("assessments")
        .select("*")
        .eq("section_id", sectionId)
        .eq("term", dstNum);
      if (dstErr) throw dstErr;
      const freshByKey = new Map<string, any>();
      for (const a of freshDst ?? []) freshByKey.set(normKey(a.category, a.name), a);

      // 1) Create missing columns in destination (additive — never update/delete existing)
      const srcToDstId = new Map<string, string>();
      let created = 0;
      // Preserve position ordering per category: start after max existing position
      const maxPosByCat: Record<string, number> = {};
      for (const a of (freshDst ?? []) as any[]) {
        maxPosByCat[a.category] = Math.max(maxPosByCat[a.category] ?? -1, Number(a.position) || 0);
      }
      for (const src of srcAssessments as any[]) {
        const key = normKey(src.category, src.name);
        const existing = freshByKey.get(key);
        if (existing) {
          srcToDstId.set(src.id, existing.id);
        } else {
          const nextPos = (maxPosByCat[src.category] ?? -1) + 1;
          maxPosByCat[src.category] = nextPos;
          const { data: inserted, error: insErr } = await supabase
            .from("assessments")
            .insert({
              teacher_id: u.user.id,
              section_id: sectionId,
              term: dstNum,
              category: src.category,
              name: src.name,
              highest_score: src.highest_score,
              extra_max_scores: (src.extra_max_scores ?? []) as any,
              additional_max_score: src.additional_max_score ?? null,
              position: nextPos,
              notes: src.notes ?? null,
            })
            .select("id")
            .single();
          if (insErr) throw insErr;
          srcToDstId.set(src.id, (inserted as any).id);
          created++;
        }
      }

      // 2) Load ALL source scores (paginated — no 1000-row cap) + destination scores for merge decision
      const sIds = (srcAssessments as any[]).map((a) => a.id);
      const sScores = await fetchScoresByAssessmentIds(sIds, "student_id, assessment_id, part, score");
      if (!sScores?.length) return { created, copied: 0, skipped: 0 };

      const dIds = Array.from(srcToDstId.values());
      const dScores = await fetchScoresByAssessmentIds(dIds, "student_id, assessment_id, part, score");
      // Treat NULL/blank destination as fillable even in "add" mode; only skip
      // when destination already holds a non-null value.
      const dstNonNull = new Set(
        (dScores ?? [])
          .filter((r: any) => r.score !== null && r.score !== undefined)
          .map((r: any) => `${r.student_id}::${r.assessment_id}::${Number(r.part) || 1}`),
      );

      const rows: any[] = [];
      let skipped = 0;
      for (const r of sScores as any[]) {
        const destAid = srcToDstId.get(r.assessment_id);
        if (!destAid) continue;
        const part = Number(r.part) || 1;
        const key = `${r.student_id}::${destAid}::${part}`;
        if (mode === "add" && dstNonNull.has(key)) {
          skipped++;
          continue;
        }
        rows.push({
          teacher_id: u.user.id,
          student_id: r.student_id,
          assessment_id: destAid,
          part,
          score: r.score,
        });
      }

      // 3) Upsert in batches (upsert only — never delete)
      const BATCH = 400;
      for (let i = 0; i < rows.length; i += BATCH) {
        const chunk = rows.slice(i, i + BATCH);
        const { error: upErr } = await supabase
          .from("student_scores")
          .upsert(chunk, { onConflict: "student_id,assessment_id,part" });
        if (upErr) throw upErr;
      }
      return { created, copied: rows.length, skipped };
    },
    onSuccess: ({ created, copied, skipped }) => {
      qc.invalidateQueries({ queryKey: ["assessments", sectionId, dstNum] });
      qc.invalidateQueries({ queryKey: ["scores", sectionId, dstNum] });
      qc.invalidateQueries({ queryKey: ["assessments-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["transfer-dst-scores", sectionId, dstNum] });
      setOpen(false);
      toast.success(
        `Term ${srcNum} → Term ${dstNum}: created ${created} new column${created === 1 ? "" : "s"}, copied ${copied} score${copied === 1 ? "" : "s"}` +
          (skipped ? `, skipped ${skipped} existing` : "") +
          `. Source Term ${srcNum} untouched.`,
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const invalid = srcNum === dstNum;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" title="Copy columns + scores from one term to another (additive, never deletes)">
          <ArrowRightLeft className="h-3 w-3 mr-1" /> Transfer Term
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Transfer / Copy Term Scores</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Copy assessment columns <span className="font-semibold">and</span> all encoded
          scores from one term to another within this section. Nothing is deleted:
          the source term is left untouched and existing destination data is preserved
          (choose below whether to fill blanks only or overwrite matches).
          Safest for your case: <span className="font-semibold">Term 1 → Term 2, Add-only</span>.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From (source term)">
            <Select value={sourceTerm} onValueChange={setSourceTerm}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Term 1</SelectItem>
                <SelectItem value="2">Term 2</SelectItem>
                <SelectItem value="3">Term 3</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="To (destination term)">
            <Select value={destTerm} onValueChange={setDestTerm}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Term 1</SelectItem>
                <SelectItem value="2">Term 2</SelectItem>
                <SelectItem value="3">Term 3</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field label="How to handle destination scores that already exist?">
          <Select value={mode} onValueChange={(v) => setMode(v as "add" | "overwrite")}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="add">Add only — fill blanks, keep existing (Recommended)</SelectItem>
              <SelectItem value="overwrite">Overwrite — replace matching scores with source</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <div className="rounded border bg-muted/50 p-3 text-xs leading-relaxed">
          <div className="font-semibold mb-1">Preview</div>
          <div>Source Term {srcNum}: <span className="font-mono font-semibold">{preview.srcCols}</span> columns, <span className="font-mono font-semibold">{preview.srcScores}</span> encoded scores</div>
          <div>Destination Term {dstNum}: <span className="font-mono font-semibold">{preview.dstCols}</span> columns, <span className="font-mono font-semibold">{preview.dstScores}</span> encoded scores</div>
          <div className="mt-1">
            {preview.srcCols === 0
              ? "Source term is empty — nothing to copy."
              : <><span className="font-semibold">{preview.toCreate}</span> new column(s) will be created, <span className="font-semibold">{preview.matched}</span> matched by name and reused.</>}
          </div>
          {invalid && <div className="text-destructive font-medium mt-1">Source and destination must be different.</div>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button
            disabled={transfer.isPending || invalid || preview.srcCols === 0}
            onClick={() => {
              if (mode === "overwrite") {
                const ok = confirm(
                  `Overwrite mode: matching scores in Term ${dstNum} will be REPLACED with Term ${srcNum} values. New columns will be added. Continue?`,
                );
                if (!ok) return;
              } else {
                const ok = confirm(
                  `Copy Term ${srcNum} → Term ${dstNum}? This ADDS ${preview.toCreate} column(s) and fills blank scores only. Nothing will be deleted. Continue?`,
                );
                if (!ok) return;
              }
              transfer.mutate();
            }}
          >
            {transfer.isPending ? "Copying…" : `Copy Term ${srcNum} → Term ${dstNum}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Delete Scores (per-student checklist, ADDITIVE-ONLY) --------------------
 * Lists ONLY students with encoded scores in this term. Checking names +
 * Delete removes ONLY those students' score rows for THIS term's
 * assessments. Assessment columns, unchecked students, and other terms
 * are never touched. The toolbar (and this dialog) is print:hidden, so
 * nothing appears on the printed class record.
 */
function DeleteScoresButton({
  students,
  scoreMap,
  byCat,
  sectionId,
  term,
}: {
  students: Array<{ id: string; last_name: string; first_name: string; middle_name?: string | null; sex?: string | null }>;
  scoreMap: Record<string, Record<string, Record<number, number | null>>>;
  byCat: { WW: Assessment[]; PT: Assessment[]; ST: Assessment[] };
  sectionId: string;
  term: number;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);

  useEffect(() => {
    if (open) setChecked([]);
  }, [open]);

  // Only students WITH encoded scores in this term are listed.
  const withScores = useMemo(() => {
    const cats = [byCat.WW, byCat.PT, byCat.ST];
    const list: Array<{ id: string; name: string; sex: string; count: number }> = [];
    for (const s of students) {
      const sScores = (scoreMap as Record<string, Record<string, Record<number, number | null>>>)[s.id] ?? {};
      let n = 0;
      for (const arr of cats) {
        for (const a of arr) {
          const rec = sScores[a.id];
          if (!rec) continue;
          n += Object.values(rec).filter((v) => v !== null && v !== undefined).length;
        }
      }
      if (n > 0) {
        const mid = s.middle_name ? ` ${s.middle_name}` : "";
        list.push({
          id: s.id,
          name: `${s.last_name}, ${s.first_name}${mid}`.toUpperCase(),
          sex: (s.sex ?? "M").toUpperCase(),
          count: n,
        });
      }
    }
    // Males first, then alphabetical — same order as the class record.
    return list.sort((a, b) => {
      const sa = a.sex === "F" ? 1 : 0;
      const sb = b.sex === "F" ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name);
    });
  }, [students, scoreMap, byCat]);

  const allChecked = withScores.length > 0 && checked.length === withScores.length;

  const toggle = (id: string) =>
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const del = useMutation({
    mutationFn: async (ids: string[]) => {
      const aids = [...byCat.WW, ...byCat.PT, ...byCat.ST].map((a) => a.id);
      if (!aids.length || !ids.length) return 0;
      const { error, count } = await supabase
        .from("student_scores")
        .delete({ count: "exact" })
        .in("student_id", ids)
        .in("assessment_id", aids);
      if (error) throw error;
      return count ?? 0;
    },
    onSuccess: (count, ids) => {
      qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["scores-checker"] });
      setChecked([]);
      toast.success(
        `Deleted ${count} score${count === 1 ? "" : "s"} of ${ids.length} student${ids.length === 1 ? "" : "s"} in Term ${term}`,
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const label = `Term ${term}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" title={`Delete checked students' scores in ${label} only (columns kept)`}>
          <Trash2 className="h-3 w-3 mr-1" /> Delete Scores
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete Scores — {label}</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Only students <span className="font-semibold">with encoded scores</span> in {label} are
          listed below. Check the names, then Delete — only the checked students&apos; scores in
          this term are removed. Columns, unchecked students, and other terms are untouched.
        </p>
        {!withScores.length ? (
          <div className="rounded border bg-muted/50 p-4 text-center text-xs text-muted-foreground">
            No students with encoded scores in {label}.
          </div>
        ) : (
          <>
            <label className="flex items-center gap-2 text-xs font-semibold border-b pb-2 cursor-pointer select-none">
              <Checkbox
                checked={allChecked}
                onCheckedChange={() => setChecked(allChecked ? [] : withScores.map((s) => s.id))}
              />
              Select all ({withScores.length})
            </label>
            <div className="max-h-[320px] overflow-y-auto rounded border divide-y">
              {withScores.map((s, i) => (
                <label
                  key={s.id}
                  className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-muted/50 select-none"
                >
                  <Checkbox
                    checked={checked.includes(s.id)}
                    onCheckedChange={() => toggle(s.id)}
                  />
                  <span className="text-muted-foreground text-xs w-6">{i + 1}.</span>
                  <span className="flex-1 font-medium">{s.name}</span>
                  <span className="text-[11px] font-mono bg-muted rounded px-1.5 py-0.5">
                    {s.count} score{s.count === 1 ? "" : "s"}
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {withScores.length ? "Cancel" : "Close"}
          </Button>
          {!!withScores.length && (
            <Button
              variant="destructive"
              disabled={del.isPending || !checked.length}
              onClick={() => {
                const ok = confirm(
                  `Delete ALL scores of ${checked.length} checked student${checked.length === 1 ? "" : "s"} in ${label}?\n\nThis cannot be undone. Columns and unchecked students are NOT affected.`,
                );
                if (!ok) return;
                del.mutate(checked);
              }}
            >
              {del.isPending ? "Deleting…" : `Delete (${checked.length})`}
            </Button>
          )}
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
  sectionId,
  term,
}: {
  assessment: Assessment | null;
  students: Array<{ id: string; last_name: string; first_name: string; sex?: string | null }>;
  scoreMap: Record<string, Record<string, Record<number, number | null>>>;
  onClose: () => void;
  onSaveScore: (studentId: string, assessmentId: string, score: number | null, part: number) => void;
  sectionId?: string;
  term?: number;
}) {
  const qc = useQueryClient();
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

  // ---- Bulk Paste for multi-part ----
  const [pasteMode, setPasteMode] = useState<"single" | "grid">("single");
  const [bulkPart, setBulkPart] = useState<string>("1");
  const [pasteText, setPasteText] = useState("");
  const [savingBulk, setSavingBulk] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  useEffect(() => { if (!open) { setPasteText(""); setSavingBulk(false); } }, [open, assessment?.id]);
  useEffect(() => {
    if (open && partMaxes.length > 1 && pasteMode === "single") {
      // keep bulkPart within range
      const n = Number(bulkPart);
      if (!n || n < 1 || n > partMaxes.length) setBulkPart("1");
    }
  }, [open, partMaxes.length, pasteMode, bulkPart]);

  const selectedPartNum = Number(bulkPart) || 1;
  const selectedPartMax = partMaxes[selectedPartNum - 1] ?? 0;

  const bulkPreview = useMemo(() => {
    if (!pasteText.trim() || !showBulk) return null;
    let lines = normalizeAndSplitPaste(pasteText).map((l) => l.trimEnd());
    // allow header like "Part 1" or "Score" — strict equality only, never includes() (prevents stealing a numeric score like "15")
    if (lines.length && pasteMode === "single") {
      const first = lines[0].trim().toLowerCase();
      if (headerShouldBeStripped(first, null)) lines = lines.slice(1);
    }
    // If user copied a ROW (49 scores in one line comma/tab/space separated) rather than COLUMN, expand it so 49→49 not 1→48
    if (pasteMode === "single" && lines.length === 1 && sorted.length > 1) {
      const single = lines[0];
      let tentative: string[] | null = null;
      if (single.includes("\t")) tentative = single.split("\t").map((s) => s.trim());
      else if (single.includes(",")) tentative = single.split(",").map((s) => s.trim());
      else if (single.includes(";")) tentative = single.split(";").map((s) => s.trim());
      else {
        const sp = single.trim().split(/\s+/);
        if (sp.length === sorted.length) tentative = sp;
      }
      if (tentative && tentative.length === sorted.length) lines = tentative;
    }
    // Remove single trailing artifact empty only if it exceeds student count (preserves intentional blank last student; fixes 49→48 when Excel adds final \n)
    {
      const norm = pasteText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      if (norm.endsWith("\n") && lines.length > sorted.length && lines[lines.length - 1].trim() === "") {
        lines = lines.slice(0, -1);
      }
    }
    if (pasteMode === "single") {
      const scores = lines.map((line) => extractSingleScoreFromLine(line));
      const pastedCount = scores.length;
      const rows: Array<{ idx: number; stu: any; raw: string; parsed: number | null; error: string; existingDisplay: string | null }> = [];
      for (let i = 0; i < sorted.length; i++) {
        const stu = sorted[i];
        const raw = scores[i] ?? "";
        const trimmed = raw.trim().replace(",", ".");
        let parsed: number | null = null;
        let error = "";
        if (trimmed === "") error = "Missing — put 0 for this student";
        else if (trimmed === "-" || trimmed.toLowerCase() === "absent" || trimmed.toLowerCase() === "n/a") error = "Put 0 (not text)";
        else {
          const num = Number(trimmed);
          if (Number.isNaN(num)) error = "Not a number";
          else if (num < 0 || num > selectedPartMax) error = `${trimmed} exceeds max ${selectedPartMax}`;
          else parsed = num;
        }
        const rec = (scoreMap as any)[stu.id]?.[assessment!.id] as Record<number, number | null> | undefined;
        const existing = rec?.[selectedPartNum];
        rows.push({ idx: i, stu, raw, parsed, error, existingDisplay: existing == null ? null : String(existing) });
      }
      if (scores.length > sorted.length) {
        for (let i = sorted.length; i < scores.length; i++) {
          const raw = scores[i] ?? "";
          const trimmed = raw.trim().replace(",", ".");
          let error = "Extra row — need exactly " + sorted.length;
          if (trimmed !== "") {
            const num = Number(trimmed);
            if (!Number.isNaN(num) && (num < 0 || num > selectedPartMax)) error = `${trimmed} exceeds max ${selectedPartMax}`;
          }
          rows.push({ idx: i, stu: null as any, raw, parsed: null, error, existingDisplay: null });
        }
      }
      const hasCountMismatch = pastedCount !== sorted.length;
      const hasError = rows.some((r) => r.error) || hasCountMismatch;
      return { kind: "single" as const, rows, pastedCount, hasCountMismatch, hasError };
    } else {
      // grid: each line = tab/comma separated parts for one student
      // Example Excel copy of 3 columns → "12\t8\t15"
      const pastedCount = lines.length;
      const rows: Array<{
        idx: number;
        stu: any;
        rawParts: string[];
        parsed: Array<number | null>;
        errors: string[];
        errorSummary: string;
      }> = [];
      for (let i = 0; i < sorted.length; i++) {
        const stu = sorted[i];
        const line = lines[i] ?? "";
        let cols: string[];
        if (line.includes("\t")) cols = line.split("\t").map((s) => s.trim());
        else if (line.includes(",")) cols = line.split(",").map((s) => s.trim());
        else if (line.includes(";")) cols = line.split(";").map((s) => s.trim());
        else if (line.trim() === "") cols = [];
        else {
          const sp = line.trim().split(/\s+/);
          if (sp.length === partMaxes.length) cols = sp;
          else if (sp.length > 1 && sp.length >= partMaxes.length) cols = sp;
          else cols = [line.trim()];
        }
        const parsed: Array<number | null> = [];
        const errors: string[] = [];
        for (let p = 0; p < partMaxes.length; p++) {
          const raw = (cols[p] ?? "").trim().replace(",", ".");
          if (raw === "") {
            // Allow blank → means don't change? But we require explicit 0 to avoid leaving behind.
            // Treat blank as error so user puts 0.
            errors.push(p < cols.length ? `Part ${p + 1} blank — put 0` : `Missing Part ${p + 1} — put 0`);
            parsed.push(null);
            continue;
          }
          if (raw === "-" || raw.toLowerCase() === "absent" || raw.toLowerCase() === "n/a") {
            errors.push(`Part ${p + 1}: put 0 not text`);
            parsed.push(null);
            continue;
          }
          const num = Number(raw);
          const max = partMaxes[p];
          if (Number.isNaN(num)) {
            errors.push(`Part ${p + 1} not a number`);
            parsed.push(null);
          } else if (num < 0 || num > max) {
            errors.push(`Part ${p + 1} ${raw} > max ${max}`);
            parsed.push(null);
          } else {
            parsed.push(num);
          }
        }
        // If user pasted fewer cols than parts but line existed, already errored; if extra cols, warn
        if (cols.length > partMaxes.length) errors.push(`Extra cols (${cols.length} > ${partMaxes.length})`);
        rows.push({ idx: i, stu, rawParts: cols, parsed, errors, errorSummary: errors.join(" • ") });
      }
      if (lines.length > sorted.length) {
        for (let i = sorted.length; i < lines.length; i++) {
          const line = lines[i] ?? "";
          const cols = line.includes("\t") ? line.split("\t") : line.split(",");
          rows.push({ idx: i, stu: null as any, rawParts: cols, parsed: [], errors: ["Extra row"], errorSummary: "Extra Excel row — need exactly " + sorted.length });
        }
      }
      const hasCountMismatch = pastedCount !== sorted.length;
      const hasError = rows.some((r) => r.errors.length) || hasCountMismatch;
      return { kind: "grid" as const, rows, pastedCount, hasCountMismatch, hasError };
    }
  }, [pasteText, showBulk, pasteMode, sorted, selectedPartNum, selectedPartMax, scoreMap, assessment]);

  const handleBulkApply = async () => {
    if (!assessment) return;
    if (!bulkPreview) { toast.error("Paste scores first"); return; }
    if (bulkPreview.hasError || bulkPreview.hasCountMismatch) {
      toast.error("Fix red rows and count mismatch before applying");
      return;
    }
    // Warn if overwriting existing data for those parts
    const existingCount = (() => {
      if (bulkPreview.kind === "single") {
        let c = 0;
        for (const r of bulkPreview.rows) {
          if (!r.stu) continue;
          const rec: any = (scoreMap as any)[r.stu.id]?.[assessment.id];
          if (rec && rec[selectedPartNum] != null) c++;
        }
        return c;
      } else {
        let c = 0;
        for (const s of sorted) {
          const rec: any = (scoreMap as any)[s.id]?.[assessment.id];
          if (!rec) continue;
          const any = Object.values(rec as Record<number, number | null>).some((v) => v != null);
          if (any) c++;
        }
        return c;
      }
    })();
    if (existingCount > 0) {
      const ok = confirm(
        `Warning: ${assessment.name} already has scores for ${existingCount}/${sorted.length} students.\n` +
          (bulkPreview.kind === "single"
            ? `Part ${selectedPartNum} (max ${selectedPartMax}) will be REPLACED.\nContinue?`
            : `All ${partMaxes.length} parts (${partMaxes.join(", ")}) will be REPLACED per student.\nContinue?`),
      );
      if (!ok) return;
    }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Not signed in"); return; }
    setSavingBulk(true);
    try {
      const payloads: any[] = [];
      if (bulkPreview.kind === "single") {
        for (const r of bulkPreview.rows) {
          if (!r.stu || r.parsed == null) continue;
          payloads.push({ teacher_id: u.user.id, student_id: r.stu.id, assessment_id: assessment.id, part: selectedPartNum, score: r.parsed });
        }
      } else {
        for (const r of bulkPreview.rows) {
          if (!r.stu) continue;
          for (let p = 0; p < partMaxes.length; p++) {
            const v = r.parsed[p];
            if (v == null) continue;
            payloads.push({ teacher_id: u.user.id, student_id: r.stu.id, assessment_id: assessment.id, part: p + 1, score: v });
          }
        }
      }
      for (let i = 0; i < payloads.length; i += 50) {
        const { error } = await supabase.from("student_scores").upsert(payloads.slice(i, i + 50), { onConflict: "student_id,assessment_id,part" });
        if (error) throw error;
      }
      toast.success(
        bulkPreview.kind === "single"
          ? `Saved ${payloads.length} scores to ${assessment.name} Part ${selectedPartNum}`
          : `Saved ${payloads.length} part-scores to ${assessment.name} (${partMaxes.length} parts × ${sorted.length} students)`,
      );
      setPasteText("");
      // Keep dialog open so you see updated totals; refresh queries
      if (sectionId && term != null) {
        qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
        qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
      } else {
        // fallback: invalidate broadly
        qc.invalidateQueries({ queryKey: ["scores"] });
        qc.invalidateQueries({ queryKey: ["scores-all"] });
      }
    } catch (e: any) {
      toast.error(e.message ?? String(e));
    } finally {
      setSavingBulk(false);
    }
  };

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

        {/* Bulk Paste for Additional Parts — no data removed, upsert only */}
        <div className="mt-4 border rounded-lg bg-muted/20">
          <button
            type="button"
            onClick={() => setShowBulk((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium hover:bg-muted/40"
          >
            <span className="flex items-center gap-2">
              <ClipboardPaste className="h-4 w-4" />
              Bulk Paste — Additional Parts {partMaxes.length > 1 ? `( ${partMaxes.length} parts)` : ""}
            </span>
            <span className="text-xs text-muted-foreground">{showBulk ? "Hide" : "Show"}</span>
          </button>
          {showBulk && (
            <div className="p-3 space-y-3 border-t bg-white">
              <div className="text-xs bg-amber-50 border border-amber-200 rounded p-2">
                <div className="font-semibold">How to use (no manual typing):</div>
                <div>Copy from Excel/Word and <b>Ctrl+V</b> below. Order is same as table above: Male A-Z then Female A-Z.</div>
                <div className="mt-1"><b>Single-part mode:</b> paste one column → one Part (e.g. Part 2 only).</div>
                <div><b>Grid mode:</b> paste {partMaxes.length} columns (tab-separated) → all Parts at once. Example 49 students × {partMaxes.length} cols → paste 49 rows like <code>12\t8\t15</code>.</div>
                <div className="mt-1 text-amber-800">Put <b>0</b> for absent/no-score so you paste exactly {sorted.length} rows — no student left behind. Existing data is <b>kept except</b> the pasted Part(s) which will be replaced (you confirm first).</div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-xs">
                  <span className="font-medium">Mode:</span>
                  <Button size="sm" variant={pasteMode === "single" ? "default" : "outline"} onClick={() => setPasteMode("single")} className="h-7 px-2 text-xs">Single Part</Button>
                  <Button size="sm" variant={pasteMode === "grid" ? "default" : "outline"} onClick={() => setPasteMode("grid")} className="h-7 px-2 text-xs">Grid ({partMaxes.length} cols)</Button>
                </div>
                {pasteMode === "single" && (
                  <div className="flex items-center gap-2 text-xs ml-2">
                    <span className="font-medium">Part:</span>
                    <Select value={bulkPart} onValueChange={setBulkPart}>
                      <SelectTrigger className="h-7 w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {partMaxes.map((m, i) => (
                          <SelectItem key={i} value={String(i + 1)}>Part {i + 1} /{m}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <span className="text-muted-foreground">max {selectedPartMax}</span>
                  </div>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setPasteText("")}>Clear</Button>
                </div>
              </div>

              <div>
                <Label className="text-xs">
                  {pasteMode === "single"
                    ? `Paste ${sorted.length} scores for Part ${selectedPartNum} (0–${selectedPartMax}) — one per line`
                    : `Paste ${sorted.length} rows × ${partMaxes.length} cols — each row: ${partMaxes.map((m, i) => `P${i + 1}/` + m).join("  ")} (tab-separated)`}
                </Label>
                <textarea
                  className="mt-1 w-full h-28 border rounded p-2 text-sm font-mono focus:ring-1 focus:ring-primary"
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={
                    pasteMode === "single"
                      ? `Paste ${sorted.length} numbers (0–${selectedPartMax}) one per line:\n${sorted.slice(0, Math.min(4, sorted.length)).map(() => String(Math.floor(Math.random() * (selectedPartMax + 1)))).join("\n")}${sorted.length > 4 ? "\n..." : ""}`
                      : `Paste ${sorted.length} rows from Excel (${partMaxes.length} cols each):\n${Array.from({ length: Math.min(3, sorted.length) }, () => partMaxes.map((m) => Math.floor(Math.random() * (m + 1))).join("\t")).join("\n")}${sorted.length > 3 ? "\n..." : ""}`
                  }
                />
                {pasteText && bulkPreview && (
                  <div className="flex justify-between text-xs mt-1">
                    <span className={bulkPreview.hasCountMismatch || bulkPreview.hasError ? "text-red-600 font-semibold" : "text-muted-foreground"}>
                      {bulkPreview.pastedCount} rows pasted — need exactly {sorted.length}
                      {bulkPreview.hasCountMismatch ? ` • count mismatch` : ""}
                      {bulkPreview.hasError ? ` • fix red rows` : " • ready"}
                    </span>
                  </div>
                )}
              </div>

              {bulkPreview && (
                <div className="border rounded overflow-hidden">
                  <div className="max-h-64 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted sticky top-0">
                        <tr>
                          <th className="px-2 py-1">#</th>
                          <th className="px-2 py-1 text-left">Student</th>
                          {bulkPreview.kind === "single" ? (
                            <th className="px-2 py-1 text-center">Pasted Part {selectedPartNum}</th>
                          ) : (
                            partMaxes.map((m, i) => (
                              <th key={i} className="px-2 py-1 text-center">P{i + 1} /{m}</th>
                            ))
                          )}
                          <th className="px-2 py-1">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkPreview.kind === "single"
                          ? (bulkPreview.rows as any[])
                              .filter((r: any) => r.stu)
                              .map((r: any) => (
                                <tr key={r.idx} className={`border-t ${r.error ? "bg-red-100" : ""}`}>
                                  <td className="px-2 py-1 text-center">{r.idx + 1}</td>
                                  <td className="px-2 py-1 font-medium">{r.stu.last_name}, {r.stu.first_name}</td>
                                  <td className={`px-2 py-1 text-center font-mono font-semibold ${r.error ? "bg-red-200 text-red-700 border border-red-300 rounded" : ""}`}>
                                    {r.error ? (r.raw ? <span className="text-red-700">{r.raw}</span> : <span className="text-red-600">— blank</span>) : r.parsed}
                                  </td>
                                  <td className="px-2 py-1">
                                    {r.error ? <span className="text-red-600 font-medium flex items-center gap-1">⚠ {r.error}</span> : <span className="text-emerald-600">✓ Part {selectedPartNum} = {r.parsed}</span>}
                                  </td>
                                </tr>
                              ))
                          : (bulkPreview.rows as any[])
                              .filter((r: any) => r.stu)
                              .map((r: any) => (
                                <tr key={r.idx} className={`border-t ${r.errors.length ? "bg-red-100" : ""}`}>
                                  <td className="px-2 py-1 text-center">{r.idx + 1}</td>
                                  <td className="px-2 py-1 font-medium">{r.stu.last_name}, {r.stu.first_name}</td>
                                  {partMaxes.map((_, pi) => {
                                    const v = r.parsed[pi];
                                    const colHasError = r.errors.some((e: string) => e.includes(`Part ${pi + 1}`));
                                    return (
                                      <td key={pi} className={`px-2 py-1 text-center font-mono ${colHasError ? "bg-red-200 text-red-700 border border-red-300 rounded font-semibold" : r.errors.length ? "" : "font-semibold"}`}>
                                        {colHasError ? (r.rawParts[pi] || "—") : (v ?? "")}
                                      </td>
                                    );
                                  })}
                                  <td className="px-2 py-1">
                                    {r.errors.length ? <span className="text-red-600 font-medium text-[11px]">⚠ {r.errorSummary}</span> : <span className="text-emerald-600">✓ {r.parsed.join(" / ")}</span>}
                                  </td>
                                </tr>
                              ))}
                        {(bulkPreview.rows as any[]).filter((r: any) => !r.stu).map((r: any) => (
                          <tr key={`extra-${r.idx}`} className="border-t bg-red-100">
                            <td className="px-2 py-1 text-center">{r.idx + 1}</td>
                            <td className="px-2 py-1 font-medium text-red-700">No student (extra row)</td>
                            <td colSpan={bulkPreview.kind === "single" ? 1 : partMaxes.length} className="px-2 py-1 text-center font-mono bg-red-200 text-red-700 border border-red-300 rounded">
                              {Array.isArray(r.rawParts) ? r.rawParts.join(" | ") : r.raw}
                            </td>
                            <td className="px-2 py-1 text-red-700 font-medium">⚠ ignore — need {sorted.length}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className={`px-2 py-1.5 text-xs ${bulkPreview.hasError || bulkPreview.hasCountMismatch ? "bg-red-50 text-red-700 border-t border-red-200" : "bg-emerald-50 text-emerald-700"}`}>
                    {bulkPreview.hasError || bulkPreview.hasCountMismatch ? (
                      <span className="font-semibold">⚠ Cannot apply — fix count and red cells (must be 0–max). No data will be deleted except replaced parts after confirm.</span>
                    ) : (
                      <span>✓ Ready to apply — existing other Parts kept, only pasted Part(s) replaced after confirm</span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowBulk(false)}>Close</Button>
                <Button
                  size="sm"
                  onClick={handleBulkApply}
                  disabled={savingBulk || !bulkPreview || bulkPreview.hasError || bulkPreview.hasCountMismatch}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  {savingBulk ? "Saving…" : bulkPreview?.kind === "grid" ? `Apply Grid to ${sorted.length} students` : `Apply Part ${selectedPartNum} to ${sorted.length} students`}
                </Button>
              </div>
            </div>
          )}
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

/* -------------------- Bulk Paste Scores (Excel/Word → App) -------------------- */

function getSortedForBulk(students: any[]): any[] {
  const males = students
    .filter((s: any) => ((s.sex ?? "M") as string).toUpperCase() === "M")
    .sort((a: any, b: any) => a.last_name.localeCompare(b.last_name));
  const females = students
    .filter((s: any) => ((s.sex ?? "") as string).toUpperCase() === "F")
    .sort((a: any, b: any) => a.last_name.localeCompare(b.last_name));
  return [...males, ...females];
}

function getOrderedAssessments(byCat: { WW: Assessment[]; PT: Assessment[]; ST: Assessment[] }): Assessment[] {
  return [...byCat.WW, ...byCat.PT, ...byCat.ST];
}

function assessmentDisplayLabel(a: Assessment, index: number, list: Assessment[]): string {
  const isST = a.category === "ST";
  if (isST) {
    const count = list.filter((x) => x.category === "ST").length;
    // Use same labels as sheet: ST1, ST2, TE
    if (count === 3) return ["ST1", "ST2", "TE"][index] ?? a.name;
    if (count === 2) return ["ST1", "TE"][index] ?? a.name;
    if (count === 1) return "TE";
    return `ST${index + 1}`;
  }
  return `${a.category}${index + 1}`;
}

// --- Robust paste parsing helpers (fixes 49→48 bug: never silently drop rows, preserve every line) ---
function normalizeAndSplitPaste(pasteText: string): string[] {
  // Remove BOM / zero-width, normalize line endings to \n preserving empty lines
  let s = pasteText.replace(/^\uFEFF/, "").replace(/\u200B/g, "");
  s = s.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Keep all lines including intentional blanks (e.g., student with missing 0 at end); artifact handling is done at call-site with expected count
  return s.split("\n");
}
function extractSingleScoreFromLine(line: string): string {
  // If line contains tabs (Excel column copy with extra columns), take the last numeric token; skip empty tokens (fixes \t artifact)
  if (line.includes("\t")) {
    const parts = line.split("\t");
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i].trim();
      if (p === "") continue;
      if (/^-?\d*\.?\d+$/.test(p.replace(",", "."))) return p;
    }
    // fallback: last non-empty token
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i].trim();
      if (p !== "") return p;
    }
    return "";
  }
  return line.trim();
}
function headerShouldBeStripped(firstLower: string, assessmentNameLower: string | null): boolean {
  if (firstLower === "score" || firstLower === "scores" || firstLower === "marks") return true;
  if (firstLower.startsWith("part ")) return true;
  if (assessmentNameLower && firstLower === assessmentNameLower) return true;
  return false;
}

function BulkPasteScoresDialog({
  students,
  byCat,
  scoreMap,
  sectionId,
  term,
  onDone,
}: {
  students: any[];
  byCat: { WW: Assessment[]; PT: Assessment[]; ST: Assessment[] };
  scoreMap: Record<string, Record<string, any>>;
  sectionId: string;
  term: number;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [selectedAid, setSelectedAid] = useState<string>("");
  const [pasteText, setPasteText] = useState("");
  const [saving, setSaving] = useState(false);

  const ordered = getOrderedAssessments(byCat);
  const sorted = getSortedForBulk(students);

  useEffect(() => {
    if (open && !selectedAid && ordered.length) setSelectedAid(ordered[0].id);
  }, [open, ordered, selectedAid]);
  useEffect(() => { if (!open) setPasteText(""); }, [open]);

  const selectedAss = ordered.find((a) => a.id === selectedAid) ?? null;
  const selectedMax = selectedAss
    ? Number(selectedAss.highest_score || 0) + (selectedAss.extra_max_scores?.reduce((s:number,n:number)=>s+Number(n),0) ?? Number(selectedAss.additional_max_score || 0))
    : 0;
  const hasExtras = selectedAss ? ((selectedAss.extra_max_scores?.length ?? 0) > 0 || !!selectedAss.additional_max_score) : false;

  // Single-column preview: one score per Excel row → one student (respect order)
  // One Excel row → one student (respect order). You must paste exactly N scores including 0 for absent/no score.
  const { singlePreview, pastedCount, hasCountMismatch, countMismatchText } = useMemo(() => {
    if (!pasteText.trim()) return { singlePreview: [] as Array<{ idx: number; stu: any; raw: string; trimmed: string; parsed: number | null; error: string; existingDisplay: string; isBlankZero: boolean }>, pastedCount: 0, hasCountMismatch: false, countMismatchText: "" };
    let lines = normalizeAndSplitPaste(pasteText).map((l) => l.trim());
    // allow header row like "Score" or exact assessment name — strict equality only, never includes() (prevents stealing a real score)
    if (lines.length && selectedAss) {
      const first = lines[0].toLowerCase();
      const assLower = selectedAss.name.toLowerCase();
      if (headerShouldBeStripped(first, assLower)) {
        lines = lines.slice(1);
      }
    }
    // Row paste fallback: if user copied 49 scores as "15, 12, 0, ..." single line, expand to 49 lines so count stays accurate
    if (lines.length === 1 && sorted.length > 1) {
      const single = lines[0];
      let tentative: string[] | null = null;
      if (single.includes("\t")) tentative = single.split("\t").map((s) => s.trim());
      else if (single.includes(",")) tentative = single.split(",").map((s) => s.trim());
      else if (single.includes(";")) tentative = single.split(";").map((s) => s.trim());
      else {
        const sp = single.trim().split(/\s+/);
        if (sp.length === sorted.length) tentative = sp;
      }
      if (tentative && tentative.length === sorted.length) lines = tentative;
    }
    // Artifact: Excel adds final \n -> split gives one extra empty; remove only if it exceeds expected count (preserves intentional blank last student; fixes 49→48)
    {
      const norm = pasteText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      if (norm.endsWith("\n") && lines.length > sorted.length && lines[lines.length - 1].trim() === "") {
        lines = lines.slice(0, -1);
      }
    }
    const scores = lines.map((line) => extractSingleScoreFromLine(line));
    const pastedCount = scores.length;
    // Build preview for EVERY student — you must include 0 for absent/no score (not auto-filled)
    const preview: Array<{ idx: number; stu: any; raw: string; trimmed: string; parsed: number | null; error: string; existingDisplay: string; isBlankZero: boolean }> = [];
    for (let i = 0; i < sorted.length; i++) {
      const stu = sorted[i];
      const raw = scores[i] ?? ""; // missing row → you need to add a 0 in Excel for that student
      const trimmedRaw = raw.trim().replace(",", ".");
      let parsed: number | null = null;
      let error = "";
      let isBlankZero = false;
      if (trimmedRaw === "") {
        error = "Missing — put 0 in Excel for this student";
      } else if (trimmedRaw === "-" || trimmedRaw.toLowerCase() === "absent" || trimmedRaw.toLowerCase() === "n/a" || trimmedRaw.toLowerCase() === "excused") {
        error = "Put 0 (not text) for absent/no score";
      } else {
        const num = Number(trimmedRaw);
        if (Number.isNaN(num)) error = "Not a number";
        else if (num < 0 || num > selectedMax) error = `${trimmedRaw} exceeds max ${selectedMax} — must be 0–${selectedMax}`;
        else parsed = num;
      }
      const existingRec = stu ? (scoreMap[stu.id]?.[selectedAid] as any) : null;
      let existingDisplay = "";
      if (existingRec !== null && existingRec !== undefined) {
        if (typeof existingRec === "number") existingDisplay = String(existingRec);
        else if (typeof existingRec === "object") {
          const vals = Object.values(existingRec as Record<number, number | null>).filter((v) => v !== null && v !== undefined) as number[];
          if (vals.length) existingDisplay = String(vals.reduce((s, v) => s + v, 0));
        }
      }
      preview.push({ idx: i, stu, raw, trimmed: trimmedRaw, parsed, error, existingDisplay, isBlankZero });
    }
    // Extra Excel rows beyond student count
    if (scores.length > sorted.length) {
      for (let i = sorted.length; i < scores.length; i++) {
        const raw = scores[i] ?? "";
        const trimmedRaw = raw.trim().replace(",", ".");
        let parsed: number | null = null;
        let error = "";
        if (trimmedRaw !== "" && trimmedRaw !== "-" && trimmedRaw.toLowerCase() !== "absent" && trimmedRaw.toLowerCase() !== "n/a" && trimmedRaw.toLowerCase() !== "excused") {
          const num = Number(trimmedRaw);
          if (Number.isNaN(num)) error = "Not a number";
          else if (num < 0 || num > selectedMax) error = `${trimmedRaw} exceeds max ${selectedMax} — must be 0–${selectedMax}`;
          else parsed = num;
        } else if (trimmedRaw === "") {
          error = "Extra blank row";
        } else {
          error = "Put 0";
        }
        preview.push({ idx: i, stu: null as any, raw, trimmed: trimmedRaw, parsed, error, existingDisplay: "", isBlankZero: trimmedRaw === "" });
      }
    }
    const hasCountMismatch = pastedCount !== sorted.length;
    const countMismatchText = hasCountMismatch
      ? pastedCount > sorted.length
        ? `You pasted ${pastedCount} scores but have ${sorted.length} students — exceeds by ${pastedCount - sorted.length}. Must be exactly ${sorted.length} (49 students = 49 scores). Remove ${pastedCount - sorted.length} row(s) in Excel.`
        : `You pasted ${pastedCount} scores but have ${sorted.length} students — missing ${sorted.length - pastedCount}. Put 0 for those students to reach ${sorted.length}.`
      : "";
    return { singlePreview: preview, pastedCount, hasCountMismatch, countMismatchText };
  }, [pasteText, sorted, selectedAid, selectedMax, scoreMap, selectedAss]);

  const hasError = singlePreview.some((p) => p.error) || hasCountMismatch;

  const handleSave = async () => {
    if (!selectedAid) { toast.error("Select a Written Works / Performance / Summative / Term Exam to paste into"); return; }
    if (hasExtras) { toast.error("This assessment has extra parts — use Details dialog"); return; }
    if (hasCountMismatch) { toast.error(countMismatchText); return; }
    if (hasError) { toast.error("Fix red rows before saving — exceeds max or missing. Put 0 for absent so all scores are 0–max and exactly N."); return; }
    if (!singlePreview.length) { toast.error("Paste scores first — copy a column from Excel/Word (Ctrl+C) then Ctrl+V here"); return; }
    // Warn if selected quiz/performance/ST/TE already populated — may replace existing scores
    {
      let existingCount = 0;
      for (const s of sorted) {
        const rec: any = (scoreMap as any)[s.id]?.[selectedAid];
        if (rec == null) continue;
        if (typeof rec === "number") { existingCount++; continue; }
        if (typeof rec === "object") {
          const vals = Object.values(rec as Record<number, number | null>).filter((v) => v !== null && v !== undefined) as number[];
          if (vals.length) existingCount++;
        }
      }
      if (existingCount > 0) {
        const catName = selectedAss?.category === "WW" ? "Written Works" : selectedAss?.category === "PT" ? "Performance Task" : selectedAss?.category === "ST" ? "Summative Test/Term Exam" : "assessment";
        const ok = confirm(`Warning: The selected ${catName} "${selectedAss?.name}" already has scores for ${existingCount}/${sorted.length} students.\n\nPasting ${pastedCount} new scores will REPLACE the existing scores.\n\nContinue and overwrite?`);
        if (!ok) return;
      }
    }
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Not signed in"); return; }
    setSaving(true);
    try {
      const payloads: any[] = [];
      for (let i = 0; i < sorted.length; i++) {
        const preview = singlePreview[i];
        if (!preview) continue;
        const stu = preview.stu;
        if (!stu) continue;
        const score = preview.parsed!; // 0 is valid explicit value you pasted
        payloads.push({ teacher_id: u.user.id, student_id: stu.id, assessment_id: selectedAid, part: 1, score });
      }
      for (let i = 0; i < payloads.length; i += 50) {
        const { error } = await supabase.from("student_scores").upsert(payloads.slice(i, i + 50), { onConflict: "student_id,assessment_id,part" });
        if (error) throw error;
      }
      const zeros = payloads.filter((p) => p.score === 0).length;
      toast.success(`Saved ${payloads.length} scores to ${selectedAss?.name} — each Excel row → student respectively${zeros ? ` (including ${zeros}× 0 you provided for absent/no score)` : ""}`);
      setOpen(false);
      setPasteText("");
      onDone();
    } catch (e: any) { toast.error(e.message ?? String(e)); } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="default" className="bg-emerald-600 hover:bg-emerald-700" title="Bulk paste a column of scores copied from Excel or Word — select WW/PT/ST/TE">
          <ClipboardPaste className="h-3.5 w-3.5 mr-1" /> Paste Scores
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Bulk Paste Scores — Term {term} (from Excel / Word)</DialogTitle></DialogHeader>

        <div className="text-xs bg-muted/40 border rounded p-2 space-y-1">
          <div className="font-medium">How to use (no manual typing):</div>
          <div>1. In Excel/Word make a <b>single column with {sorted.length} scores</b> — one per student in order below (Male A-Z, then Female A-Z) — and <b>Ctrl+C</b>. Example: 49 students → paste 49 numbers.</div>
          <div>2. Choose which <b>Written Works / Performance / Summative Test (ST) / Term Exam (TE)</b> to fill.</div>
          <div>3. <b>Ctrl+V</b> below — preview confirms row → student — then <b>Apply</b>.</div>
          <div className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1">Instruction: If a student has no score yet or is absent, <b>you put 0 in Excel</b> for that student so you still paste <b>49 scores including the 0</b> — that way no student is left behind. Don’t leave blank; put an explicit 0. Example for 49: paste 49 numbers like `15, 12, 0, 18, …`.</div>
        </div>

        <Field label="Select Written Works / Performance / Summative / Term Exam">
          <Select value={selectedAid} onValueChange={setSelectedAid}>
            <SelectTrigger><SelectValue placeholder="Choose assessment to fill" /></SelectTrigger>
            <SelectContent>
              {(["WW", "PT", "ST"] as const).map((cat) => {
                const list = byCat[cat];
                if (!list.length) return null;
                const label = cat === "WW" ? "Written Works" : cat === "PT" ? "Performance Tasks" : "Summative Tests & Term Exam (ST/TE)";
                return (
                  <div key={cat}>
                    <div className="px-2 py-1 text-xs font-semibold text-muted-foreground bg-muted/50">{label}</div>
                    {list.map((a, idx) => {
                      const max = Number(a.highest_score || 0) + (a.extra_max_scores?.reduce((s:number,n:number)=>s+Number(n),0) ?? Number(a.additional_max_score || 0));
                      const subLabel = assessmentDisplayLabel(a, idx, list);
                      return (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} ({subLabel}) — /{max}
                        </SelectItem>
                      );
                    })}
                  </div>
                );
              })}
              {!ordered.length && <div className="px-3 py-2 text-xs text-muted-foreground">No assessments yet — add a Written Works / Performance / ST first</div>}
            </SelectContent>
          </Select>
          {selectedAss && <div className="text-xs mt-1"><span className="text-muted-foreground">Max {selectedMax}</span>{hasExtras && <span className="text-amber-600 font-medium"> — multi-part, use Details dialog</span>}</div>}
          {(() => {
            if (!selectedAid || !sorted.length) return null;
            let existingCount = 0;
            for (const s of sorted) {
              const rec: any = (scoreMap as any)[s.id]?.[selectedAid];
              if (rec == null) continue;
              if (typeof rec === "number") { if (rec !== null) existingCount++; continue; }
              if (typeof rec === "object") {
                const vals = Object.values(rec as Record<number, number | null>).filter((v) => v !== null && v !== undefined) as number[];
                if (vals.length) existingCount++;
              }
            }
            if (existingCount === 0) return null;
            const catLabel = selectedAss?.category === "WW" ? "Written Works" : selectedAss?.category === "PT" ? "Performance Task" : selectedAss?.category === "ST" ? (ordered.filter((x) => x.category === "ST").indexOf(selectedAss as any) === 2 || ordered.length === 1 ? "Term Exam" : "Summative Test") : "Assessment";
            return (
              <div className="mt-2 text-xs bg-amber-50 border border-amber-300 text-amber-800 rounded px-2 py-1.5 flex items-start gap-2">
                <span className="text-sm">⚠</span>
                <div>
                  <div className="font-semibold">Warning: {selectedAss?.name} ({catLabel}) already has scores for {existingCount}/{sorted.length} students.</div>
                  <div>Pasting {pastedCount || sorted.length} new scores will <b>replace</b> the existing scores for this {selectedAss?.category === "WW" ? "Written Works" : selectedAss?.category === "PT" ? "Performance" : "Summative/Term Exam"}. Users will be aware this action overwrites current data — you can cancel and choose another quiz, or continue to overwrite.</div>
                </div>
              </div>
            );
          })()}
        </Field>

        <Field label={`Paste scores from Excel/Word here (Ctrl+V) — ${sorted.length} rows needed`}>
          <textarea
            className="w-full h-36 border rounded p-2 text-sm font-mono focus:ring-1 focus:ring-primary"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={selectedAss ? `Paste ${sorted.length} numbers for ${selectedAss.name} (/${selectedMax}), one per line:\n${sorted.slice(0, Math.min(5, sorted.length)).map((_:any,i:number)=> String(10+(i%8))).join("\n")}${sorted.length>5?"\n...":""}` : "Choose an assessment above, then copy a column from Excel/Word and paste here..."}
            autoFocus
          />
          <div className="flex justify-between text-xs mt-1">
            <span className={hasCountMismatch ? "text-red-600 font-semibold" : "text-muted-foreground"}>{pasteText ? `${pastedCount} scores pasted` : "0 scores"} — need exactly {sorted.length} {hasCountMismatch && `• ${countMismatchText}`}</span>
            <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setPasteText("")}>Clear</Button>
          </div>
        </Field>

        <details className="text-xs border rounded">
          <summary className="px-2 py-1 cursor-pointer font-medium">Show student order ({sorted.length}) — Excel row 1 → this student 1, etc.</summary>
          <div className="px-2 py-1 max-h-32 overflow-y-auto font-mono bg-muted/30">
            {sorted.map((s:any,i:number)=> <div key={s.id} className="flex gap-2"><span className="w-6 text-muted-foreground">{i+1}.</span><span>{s.last_name}, {s.first_name} {s.middle_name ?? ""}</span><span className="ml-auto text-muted-foreground">{(s.sex??"M").toUpperCase()==="F"?"F":"M"}</span></div>)}
            {!sorted.length && <div className="text-muted-foreground">No students — add students first</div>}
          </div>
        </details>

        {singlePreview.length > 0 && (
          <div className="border rounded overflow-hidden">
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted sticky top-0"><tr><th className="px-2 py-1">#</th><th className="px-2 py-1 text-left">Student (Excel row → student)</th><th className="px-2 py-1 text-center">Pasted Score</th><th className="px-2 py-1">Status</th></tr></thead>
                <tbody>
                  {singlePreview.filter((p)=> p.stu).map((p)=> (
                    <tr key={p.idx} className={`border-t ${p.error?"bg-red-100":""}`}>
                      <td className="px-2 py-1 text-center">{p.idx+1}</td>
                      <td className="px-2 py-1 font-medium">{`${p.stu.last_name}, ${p.stu.first_name}`}</td>
                      <td className={`px-2 py-1 text-center font-mono font-semibold ${p.error?"bg-red-200 text-red-700 border border-red-300 rounded":""}`}>{p.error ? (p.trimmed ? <span className="text-red-700">{p.trimmed}</span> : <span className="text-red-600">— blank</span>) : p.parsed}</td>
                      <td className="px-2 py-1">{p.error ? <span className="text-red-600 font-medium flex items-center gap-1">⚠ {p.error}</span> : <span className="text-emerald-600">✓ row {p.idx+1} → {p.stu.last_name} = {p.parsed}</span>}</td>
                    </tr>
                  ))}
                  {singlePreview.filter((p)=> !p.stu).map((p)=> (
                    <tr key={`extra-${p.idx}`} className="border-t bg-red-100"><td className="px-2 py-1 text-center">{p.idx+1}</td><td className="px-2 py-1 font-medium text-red-700">No student (extra Excel row)</td><td className="px-2 py-1 text-center font-mono bg-red-200 text-red-700 border border-red-300 rounded">{p.trimmed || "—"}</td><td className="px-2 py-1 text-red-700 font-medium">⚠ ignored — you must paste exactly {sorted.length}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={`px-2 py-1.5 text-xs ${hasError?"bg-red-50 text-red-700 border-t border-red-200":"bg-emerald-50 text-emerald-700"}`}>
              {hasError ? (
                <div className="space-y-1">
                  {hasCountMismatch ? (
                    <div className="font-semibold flex items-center gap-1">⚠ Count mismatch — {countMismatchText} Cannot submit.</div>
                  ) : (
                    <div className="font-semibold flex items-center gap-1">⚠ Cannot submit — {singlePreview.filter((p)=> p.error).length} score(s) exceed max {selectedMax} or invalid. The number is red above.</div>
                  )}
                  <div className="text-[11px] leading-tight">
                    {singlePreview.filter((p)=> p.error && p.stu).slice(0,3).map((p)=> `Row ${p.idx+1} (${p.stu.last_name}): "${p.trimmed}" ${p.error.includes("exceeds") ? `exceeds max ${selectedMax}` : p.error}`).join(" • ")}
                    {singlePreview.filter((p)=> p.error).length > 3 && ` +${singlePreview.filter((p)=> p.error).length - 3} more`}
                    {hasCountMismatch && ` • Need exactly ${sorted.length} (49 students = 49 scores)`}
                  </div>
                  <div className="text-[11px]">Fix: Paste exactly {sorted.length} numbers 0–{selectedMax} (put 0 for absent) in Excel, then paste again. Submit is disabled until count and max are correct.</div>
                </div>
              ) : (
                <div className="flex justify-between"><span>{sorted.length} scores ready — you included 0 for absent, so no student left behind</span><span className="font-medium">✓ Ready to submit</span></div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={()=> setOpen(false)}>Cancel</Button>
          <Button onClick={handleSave} disabled={saving || hasExtras || hasError || !singlePreview.length}>
            {saving ? "Saving…" : `Apply to all ${sorted.length} students (including 0s you pasted)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Consideration / Additional Points -------------------- */
function ConsiderationPointsDialog({
  students,
  byCat,
  scoreMap,
  sectionId,
  term,
}: {
  students: any[];
  byCat: { WW: Assessment[]; PT: Assessment[]; ST: Assessment[] };
  scoreMap: Record<string, Record<string, any>>;
  sectionId: string;
  term: number;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [selectedAid, setSelectedAid] = useState<string>("");
  const [addPointsStr, setAddPointsStr] = useState<string>("1");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [bypassTotal, setBypassTotal] = useState(false);
  const [saving, setSaving] = useState(false);

  const ordered = getOrderedAssessments(byCat);
  // Only WW and PT are typical for consideration, but allow ST if teacher wants
  const wwptOrdered = ordered.filter((a) => a.category === "WW" || a.category === "PT");
  const sorted = getSortedForBulk(students);

  useEffect(() => {
    if (open && !selectedAid && wwptOrdered.length) setSelectedAid(wwptOrdered[0].id);
  }, [open, wwptOrdered, selectedAid]);
  useEffect(() => { if (!open) { setSelectedIds(new Set()); setAddPointsStr("1"); setSearch(""); setBypassTotal(false); } }, [open]);

  const selectedAss = wwptOrdered.find((a) => a.id === selectedAid) ?? null;
  const maxForSelected = selectedAss ? assessmentMax(selectedAss) : 0;
  const partMaxesForSelected = selectedAss ? [selectedAss.highest_score, ...extraMaxes(selectedAss).map((n) => Number(n))] : [];
  const isMultiPart = partMaxesForSelected.length > 1;

  const addPoints = Number(addPointsStr.replace(",", "."));
  const addPointsValid = Number.isFinite(addPoints) && addPoints > 0 && addPoints <= 100;

  const filteredSorted = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return sorted;
    return sorted.filter((s: any) => `${s.last_name}, ${s.first_name}`.toLowerCase().includes(q) || (s.lrn ?? "").toLowerCase().includes(q));
  }, [sorted, search]);

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  const toggleAllFiltered = (checked: boolean) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      for (const s of filteredSorted) {
        if (checked) n.add(s.id);
        else n.delete(s.id);
      }
      return n;
    });
  };
  const allFilteredChecked = filteredSorted.length > 0 && filteredSorted.every((s: any) => selectedIds.has(s.id));

  const preview = useMemo(() => {
    if (!selectedAss) return [];
    const rows: Array<{ stu: any; curSum: number | null; curDisplay: string; newSum: number | null; capped: boolean; bypassed: boolean; error: string }> = [];
    for (const stu of sorted) {
      const isSel = selectedIds.has(stu.id);
      if (!isSel) continue;
      const rec = (scoreMap as any)[stu.id]?.[selectedAid] as Record<number, number | null> | number | undefined;
      const curSum = partScoreSum(rec as any);
      const curDisplay = curSum == null ? "—" : String(Math.round(curSum));
      if (!addPointsValid) {
        rows.push({ stu, curSum, curDisplay, newSum: null, capped: false, bypassed: false, error: "Enter valid points >0" });
        continue;
      }
      const cur = curSum ?? 0;
      let newSum = cur + addPoints;
      let capped = false;
      let bypassed = false;
      if (!bypassTotal && newSum > maxForSelected) { newSum = maxForSelected; capped = true; }
      else if (bypassTotal && newSum > maxForSelected) { bypassed = true; }
      if (newSum < 0) newSum = 0;
      rows.push({ stu, curSum, curDisplay, newSum, capped, bypassed, error: "" });
    }
    return rows;
  }, [sorted, selectedIds, scoreMap, selectedAid, selectedAss, maxForSelected, addPoints, addPointsValid, bypassTotal]);

  const hasPreviewError = preview.some((r) => r.error);
  const canApply = selectedAss && selectedIds.size > 0 && addPointsValid && !hasPreviewError;

  const handleApply = async () => {
    if (!selectedAss) { toast.error("Select a Written Works or Performance assessment"); return; }
    if (selectedIds.size === 0) { toast.error("Select at least one student"); return; }
    if (!addPointsValid) { toast.error("Enter valid additional points (e.g. 1, 2, 5)"); return; }
    // Confirm
    const example = preview.slice(0, 2).map((r) => `${r.stu.last_name}: ${r.curDisplay} → ${r.newSum}${r.capped ? " (capped at max)" : r.bypassed ? " (bypass total)" : ""}`).join("\n");
    const ok = confirm(
      `Add ${addPoints} point(s) to ${selectedIds.size} student(s) in "${selectedAss.name}" (${selectedAss.category} /${maxForSelected})${bypassTotal ? " [BYPASS TOTAL]" : ""}?\n` +
        (bypassTotal
          ? `Bypass enabled: scores CAN exceed max ${maxForSelected} (e.g. 10 + 2 → 12). ` 
          : `This will INCREASE current scores by ${addPoints} (capped at max ${maxForSelected}) `) +
        `and updates Term ${term} + Summary instantly.\n` +
        (isMultiPart ? `Multi-part: points distribute across Parts sequentially${bypassTotal ? " (last part may exceed its max to allow bypass)" : " (existing data kept)"}.\n` : ``) +
        `Example:\n${example}\n\nContinue? No data will be deleted, only increased${bypassTotal ? " (beyond max when bypassed)" : " (up to max)"}.`,
    );
    if (!ok) return;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Not signed in"); return; }
    setSaving(true);
    try {
      const payloads: any[] = [];
      for (const stu of sorted) {
        if (!selectedIds.has(stu.id)) continue;
        const rec = (scoreMap as any)[stu.id]?.[selectedAid] as Record<number, number | null> | undefined;
        const curSum = partScoreSum(rec as any);
        const cur = curSum ?? 0;
        let newTotal = cur + addPoints;
        if (!bypassTotal && newTotal > maxForSelected) newTotal = maxForSelected;
        // Distribute newTotal across parts sequentially, preserving existing distribution as much as possible
        // but ensuring sum == newTotal. For single-part it's just newTotal.
        if (!isMultiPart) {
          payloads.push({ teacher_id: u.user.id, student_id: stu.id, assessment_id: selectedAid, part: 1, score: newTotal });
        } else {
          // Fill parts in order up to partMaxes. When bypassTotal is true, overflow is allowed on last part.
          let remaining = newTotal;
          for (let p = 0; p < partMaxesForSelected.length; p++) {
            const part = p + 1;
            const maxP = partMaxesForSelected[p];
            const isLast = p === partMaxesForSelected.length - 1;
            // For already-scored students, we keep existing part values and add remainder greedily.
            // Simpler: distribute remaining greedily up to maxP.
            const newP = bypassTotal && isLast ? remaining : Math.min(maxP, remaining);
            payloads.push({ teacher_id: u.user.id, student_id: stu.id, assessment_id: selectedAid, part, score: newP });
            remaining -= newP;
            if (remaining <= 1e-9) {
              // Ensure remaining parts if previously had values but now not needed, keep them at max already pushed?
              // Actually we already pushed all parts up to p, remaining parts should be 0 if not previously present? Keep consistent: push 0 for remaining parts only if they previously existed? To avoid deleting data, we push remaining parts as 0 only if newTotal requires them? But we already capped total, so if newTotal < sum of earlier maxes, later parts should be 0.
              // Continue pushing 0 for rest to clear stale scores that would otherwise keep sum higher than newTotal.
              for (let pp = p + 1; pp < partMaxesForSelected.length; pp++) {
                // Only upsert 0 if that part previously had a score (to lower it) or we need explicit 0
                const prev = (rec as any)?.[pp + 1];
                if (prev != null) payloads.push({ teacher_id: u.user.id, student_id: stu.id, assessment_id: selectedAid, part: pp + 1, score: 0 });
              }
              break;
            }
          }
        }
      }
      for (let i = 0; i < payloads.length; i += 50) {
        const { error } = await supabase.from("student_scores").upsert(payloads.slice(i, i + 50), { onConflict: "student_id,assessment_id,part" });
        if (error) throw error;
      }
      toast.success(`Added ${addPoints} point(s) to ${selectedIds.size} student(s) in ${selectedAss.name}${bypassTotal ? " (bypass total)" : ""} — Term ${term} & Summary updated`);
      qc.invalidateQueries({ queryKey: ["scores", sectionId, term] });
      qc.invalidateQueries({ queryKey: ["scores-all", sectionId] });
      qc.invalidateQueries({ queryKey: ["transmutation"] });
      setOpen(false);
    } catch (e: any) {
      toast.error(e.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="default" className="bg-amber-600 hover:bg-amber-700 text-white" title="Add consideration points to selected students in WW/PT">
          <Gift className="h-3.5 w-3.5 mr-1" /> Add Points
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Add Consideration Points — Term {term} (WW / PT)</DialogTitle></DialogHeader>

        <div className="text-xs bg-amber-50 border border-amber-200 rounded p-2 space-y-1">
          <div className="font-semibold">For teachers giving consideration:</div>
          <div>Select a <b>Written Works or Performance</b> column, choose students, enter points to <b>add</b> (e.g. 2). Current score + points → new score (capped at max). No data deleted — only increases.</div>
          <div className="text-[11px] text-muted-foreground">Term {term} grades and Summary will recalculate instantly after apply.</div>
        </div>

        <Field label="Select Written Works / Performance (Term {term})">
          <Select value={selectedAid} onValueChange={setSelectedAid}>
            <SelectTrigger><SelectValue placeholder="Choose WW / PT to add points to" /></SelectTrigger>
            <SelectContent>
              {(["WW", "PT"] as const).map((cat) => {
                const list = byCat[cat];
                if (!list.length) return null;
                const label = cat === "WW" ? "Written Works" : "Performance Tasks";
                return (
                  <div key={cat}>
                    <div className="px-2 py-1 text-xs font-semibold text-muted-foreground bg-muted/50">{label}</div>
                    {list.map((a, idx) => {
                      const max = assessmentMax(a);
                      const isMP = extraMaxes(a).length > 0;
                      return (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name} — /{max} {isMP ? `(${partMaxesForSelected.length} parts)` : ""}
                        </SelectItem>
                      );
                    })}
                  </div>
                );
              })}
              {!wwptOrdered.length && <div className="px-3 py-2 text-xs text-muted-foreground">No WW/PT yet — add assessment first</div>}
            </SelectContent>
          </Select>
          {selectedAss && <div className="text-xs mt-1">Max {maxForSelected} {isMultiPart && `· ${partMaxesForSelected.length} parts (${partMaxesForSelected.join(" + ")})`}</div>}
        </Field>

        <Field label="Points to add (consideration)">
          <div className="flex items-center gap-3 flex-wrap">
            <Input type="number" inputMode="decimal" min={0} step="0.5" value={addPointsStr} onChange={(e) => setAddPointsStr(e.target.value)} placeholder="e.g. 2" className="max-w-[140px]" />
            <label className={`flex items-center gap-2 border rounded-md px-3 py-1.5 cursor-pointer select-none text-xs font-medium ${bypassTotal ? "bg-amber-100 border-amber-400 text-amber-900" : "bg-muted/30"}`}>
              <Switch checked={bypassTotal} onCheckedChange={setBypassTotal} />
              <span>Bypass total</span>
            </label>
          </div>
          {!addPointsValid && addPointsStr && <div className="text-xs text-red-600">Enter a number &gt; 0</div>}
          {selectedAss && addPointsValid && (
            <div className="text-xs text-muted-foreground">
              Example: 12 → {bypassTotal ? 12 + addPoints : Math.min(12 + addPoints, maxForSelected)}{!bypassTotal && addPoints + 12 > maxForSelected ? ` (capped at ${maxForSelected})` : bypassTotal && 12 + addPoints > maxForSelected ? ` (bypass: exceeds max ${maxForSelected})` : ""}
              {bypassTotal && <span className="ml-2 text-amber-700 font-semibold">Bypass ON — can exceed {maxForSelected} (e.g. 10 + 2 → 12)</span>}
            </div>
          )}
          {!bypassTotal && <div className="text-[11px] text-muted-foreground">Toggle ON to allow scores beyond max (only via Add Points).</div>}
          {bypassTotal && <div className="text-[11px] text-amber-700 font-medium">Bypass total enabled — other scoring (manual, paste) remains capped. Only Add Points will exceed max.</div>}
        </Field>

        <Field label={`Select students (${selectedIds.size} selected)`}>
          <div className="flex items-center gap-2 mb-2">
            <Input placeholder="Search name or LRN..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 h-8 text-sm" />
            <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none border rounded px-2 py-1.5 bg-muted/30">
              <Checkbox checked={allFilteredChecked} onCheckedChange={(v) => toggleAllFiltered(!!v)} />
              Select all {filteredSorted.length ? `(${filteredSorted.length})` : ""}
            </label>
          </div>
          <div className="border rounded max-h-48 overflow-y-auto divide-y bg-white">
            {filteredSorted.map((s: any) => {
              const rec: any = (scoreMap as any)[s.id]?.[selectedAid];
              const cur = selectedAss ? (partScoreSum(rec as any) ?? null) : null;
              const checked = selectedIds.has(s.id);
              return (
                <label key={s.id} className={`flex items-center gap-2 px-2 py-1.5 text-sm cursor-pointer hover:bg-muted/40 ${checked ? "bg-amber-50" : ""}`}>
                  <Checkbox checked={checked} onCheckedChange={() => toggleOne(s.id)} />
                  <span className="flex-1 font-medium">{s.last_name}, {s.first_name}</span>
                  <span className="text-xs text-muted-foreground hidden sm:inline">{s.sex === "F" ? "F" : "M"}</span>
                  <span className="font-mono text-xs w-16 text-right">{selectedAss ? (cur == null ? "—" : `${Math.round(cur)}/${maxForSelected}`) : ""}</span>
                </label>
              );
            })}
            {!filteredSorted.length && <div className="px-3 py-6 text-center text-xs text-muted-foreground">No students match</div>}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">Tip: Search then “Select all” to quickly pick a group (e.g. all with low scores). You can also select individually.</div>
        </Field>

        {preview.length > 0 && (
          <div className="border rounded overflow-hidden">
            <div className="bg-muted px-2 py-1 text-xs font-semibold">Preview — {preview.length} student(s) will be updated</div>
            <div className="max-h-40 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 sticky top-0"><tr><th className="px-2 py-1">#</th><th className="px-2 py-1 text-left">Student</th><th className="px-2 py-1 text-center">Current</th><th className="px-2 py-1 text-center">+{addPointsValid ? addPoints : "?"}</th><th className="px-2 py-1 text-center">New</th></tr></thead>
                <tbody>
                  {preview.map((r, i) => (
                    <tr key={r.stu.id} className="border-t">
                      <td className="px-2 py-1 text-center text-muted-foreground">{i + 1}</td>
                      <td className="px-2 py-1 font-medium">{r.stu.last_name}, {r.stu.first_name}</td>
                      <td className="px-2 py-1 text-center font-mono">{r.curDisplay}</td>
                      <td className="px-2 py-1 text-center font-mono text-amber-700">+{addPoints}</td>
                      <td className={`px-2 py-1 text-center font-mono font-semibold ${r.capped ? "bg-amber-100 text-amber-800" : r.bypassed ? "bg-orange-100 text-orange-800 border border-orange-300" : "bg-emerald-50 text-emerald-700"}`}>{r.newSum ?? "—"}{r.capped ? " (cap)" : r.bypassed ? " (bypass)" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={`px-2 py-1.5 text-xs border-t ${bypassTotal ? "bg-orange-50 text-orange-800 border-orange-200" : "bg-amber-50 text-amber-800 border-amber-200"}`}>
              {hasPreviewError ? <span className="text-red-600 font-medium">Fix points value</span> : bypassTotal ? <span>✓ Will add {addPoints} to each selected — <b>bypass ON</b>: can exceed max {maxForSelected} (e.g. 10+2→12). Summary & Term {term} will update.</span> : <span>✓ Will add {addPoints} to each selected — capped at max {maxForSelected}. Summary & Term {term} will update.</span>}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={handleApply} disabled={saving || !canApply} className="bg-amber-600 hover:bg-amber-700">
            {saving ? "Applying…" : `Add ${addPointsValid ? addPoints : "?" } to ${selectedIds.size} student(s)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Summary of Grades -------------------- */

const ORDINAL = ["1ST", "2ND", "3RD"] as const;

function SummaryTab({ section, subjectType }: { section: Record<string, any>; subjectType: SubjectType }) {
  const sectionId = section.id as string;
  const weights = getWeights(subjectType);
  const { data: students = [] } = useQuery({
    queryKey: ["students", sectionId],
    queryFn: async () => {
      return fetchAllRows("students", "*", (q) => q.eq("section_id", sectionId).order("last_name"));
    },
  });

  const { data: assessmentsRaw = [] } = useQuery({
    queryKey: ["assessments-all", sectionId],
    queryFn: async () => {
      // Match TermGrid ordering (category, position) so ST subweights 30/30/40 are
      // assigned to the same ST1/ST2/TE in Summary and Term sheets — otherwise
      // 82 vs 83 mismatches appear when ids are out of position order.
      return fetchAllRows<any>(
        "assessments",
        "*",
        (q) => q.eq("section_id", sectionId).order("term").order("category").order("position"),
      ) as Promise<Assessment[] & Record<string, any>[]>;
    },
  });
  // Keep assessments in TermGrid-compatible order for every computation.
  const assessments = useMemo(() => {
    const CATEGORY_ORDER: Record<string, number> = { WW: 0, PT: 1, ST: 2 };
    return [...(assessmentsRaw as any[])].sort(
      (a, b) =>
        (a.term ?? 0) - (b.term ?? 0) ||
        (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9) ||
        (a.position ?? 0) - (b.position ?? 0) ||
        String(a.id).localeCompare(String(b.id)),
    );
  }, [assessmentsRaw]);

  // Make scores key reactive to the assessment list so Term 1-3 grades are always reflected
  // in Summary without manual refresh. Includes ids + term/position so ST reorder also busts cache.
  const assessmentsKey = (assessments as any[])
    .map((a: any) => `${a.id}:${a.term}:${a.category}:${a.position}`)
    .join("|");
  const { data: scoresRaw = [] } = useQuery({
    queryKey: ["scores-all", sectionId, assessmentsKey],
    queryFn: async () => {
      const aids = (assessments as any[]).map((a) => a.id);
      return fetchScoresByAssessmentIds(aids, "*");
    },
    enabled: assessments.length > 0,
  });

  const { data: trans = [] } = useQuery({
    queryKey: ["transmutation"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("transmutation_table").select("min_initial,max_initial,transmuted,teacher_id").order("max_initial", { ascending: false });
      return selectEffectiveTransmutationTable((data ?? []) as TransmutationRow[], u.user?.id ?? null);
    },
  });

  // Same part-aware shape as TermGrid so multi-part assessments total correctly.
  const scoreMap = useMemo(() => {
    const m: Record<string, Record<string, Record<number, number | null>>> = {};
    for (const r of scoresRaw as any[]) {
      if (!m[r.student_id]) m[r.student_id] = {};
      if (!m[r.student_id][r.assessment_id]) m[r.student_id][r.assessment_id] = {};
      m[r.student_id][r.assessment_id][Number(r.part) || 1] = r.score;
    }
    return m;
  }, [scoresRaw]);

  const termAssess = (term: number) => {
    const a = (assessments as Assessment[] & any[]).filter((x: any) => x.term === term);
    // Already sorted by category/position globally, but re-sort per-term to be
    // 100% identical to TermGrid's byCat (which is category,position ordered).
    const byPos = (arr: any[]) => [...arr].sort((x, y) => (x.position ?? 0) - (y.position ?? 0));
    return {
      WW: byPos(a.filter((x: any) => x.category === "WW")),
      PT: byPos(a.filter((x: any) => x.category === "PT")),
      ST: byPos(a.filter((x: any) => x.category === "ST")),
    };
  };

  const termAidSet = (term: number) => {
    const t = termAssess(term);
    return new Set([...t.WW, ...t.PT, ...t.ST].map((a: any) => a.id));
  };

  // A term counts for a student only when at least one score exists in it —
  // otherwise the cell stays blank (never a phantom transmuted 60).
  const hasTermData = (sScores: Record<string, Record<number, number | null>>, term: number) => {
    const aids = termAidSet(term);
    if (!aids.size) return false;
    for (const aid of aids) {
      const rec = sScores[aid];
      if (rec && Object.values(rec).some((v) => v !== null && v !== undefined)) return true;
    }
    return false;
  };

  const termGrade = (sScores: Record<string, Record<number, number | null>>, term: number): number | null => {
    if (!hasTermData(sScores, term)) return null;
    return computeTerm(sScores, termAssess(term), weights, trans).transmuted;
  };

  // Section-level terms that actually have assessments (drives NO. OF TERMS + TERM(S)).
  const termsWithContent = ([1, 2, 3] as const).filter((t) => {
    const a = termAssess(t);
    return a.WW.length + a.PT.length + a.ST.length > 0;
  });

  const males = (students as any[]).filter((s) => ((s.sex ?? "M") as string).toUpperCase() === "M");
  const females = (students as any[]).filter((s) => ((s.sex ?? "") as string).toUpperCase() === "F");

  const sc = "border border-black px-1 py-0.5 print:px-0.5 print:py-0.5";
  const thC = `${sc} font-semibold text-center align-middle print:text-[8px]`;
  const nC = `${sc} text-center font-mono tabular-nums print:text-[8px]`;
  const labelC = "italic text-[10px] whitespace-nowrap print:text-[7px] print:tracking-tight";
  const boxC = "border border-black px-2 py-0.5 font-bold uppercase text-[11px] min-w-[110px] print:min-w-[68px] print:px-1 print:py-0.5 print:text-[8px] print:leading-tight";

  /** New DepEd descriptor set used by the FINAL GRADES summary template. */
  const summaryDescriptor = (final: number): string => {
    if (final >= 90) return "Advancing";
    if (final >= 80) return "Benchmarking";
    if (final >= 75) return "Connecting";
    if (final >= 65) return "Developing";
    return "Emerging";
  };

  const ORDINAL = ["1ST", "2ND", "3RD"] as const;

  // Same signature setup as every term sheet.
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

  const renderSummaryRow = (stu: any, idx: number) => {
    const sScores = scoreMap[stu.id] ?? {};
    const grades = [termGrade(sScores, 1), termGrade(sScores, 2), termGrade(sScores, 3)];
    const present = grades.filter((g): g is number => g !== null);
    // Final = average of terms WITH data only (1 term → that term alone).
    const final = present.length ? Math.round(present.reduce((s, g) => s + g, 0) / present.length) : null;
    const descriptor = final !== null ? summaryDescriptor(final) : "";
    const remark = final !== null ? (final >= 75 ? "PASSED" : "FAILED") : "";
    return (
      <tr key={stu.id}>
        <td className={`${sc} text-center w-8`}>{idx + 1}</td>
        <td className={`${sc} font-mono text-[9px] whitespace-nowrap min-w-[70px]`}>{String(stu.lrn ?? "")}</td>
        <td className={`${sc} text-left font-medium whitespace-nowrap min-w-[160px]`}>
          {`${stu.last_name}, ${stu.first_name}${stu.middle_name ? ` ${stu.middle_name}` : ""}`.toUpperCase()}
        </td>
        {grades.map((g, i) => (
          <td key={i} className={nC}>{g !== null ? g : ""}</td>
        ))}
        <td className={`${nC} font-bold`}>{final !== null ? final : ""}</td>
        <td className={`${sc} text-center text-[9px]`}>{descriptor}</td>
        <td className={`${sc} text-center font-medium`}>{remark}</td>
      </tr>
    );
  };

  const handlePrintSummary = () => {
    const prevTitle = document.title;
    document.title = "";
    document.documentElement.classList.add("print-summary");
    document.documentElement.classList.remove("print-term");
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.documentElement.classList.remove("print-summary");
        document.title = prevTitle;
      }, 800);
    }, 60);
  };

  return (
    <div className="mt-4 print:mt-0">
      <div className="flex justify-end print:hidden">
        <Button size="sm" variant="outline" onClick={handlePrintSummary}>
          <Printer className="h-4 w-4 mr-1" /> Print Summary (8.5&times;13 portrait)
        </Button>
      </div>
      <div id="summary-of-grades" className="bg-white text-black text-[10px] leading-tight print:text-[8px] print:leading-tight mt-2 print:mt-0 print:w-full print:max-w-none print:pt-0">
        {/* Template header: FINAL GRADES — portrait 8.5×13 long, keep headings organized in grid */}
        <div className="flex items-start justify-between gap-3 px-1 py-2 print:gap-2 print:px-0 print:py-0.5 print:pt-0 print:items-center">
          <img src="/images/deped-seal.png" alt="DepEd Seal" className="h-20 w-20 shrink-0 object-contain print:h-12 print:w-12" />
          <div className="flex-1 min-w-0 print:min-w-0">
            <div className="text-center text-xl font-bold uppercase tracking-wide print:text-[15px] print:leading-none print:tracking-wide">Final Grades</div>
            <div className="text-center text-sm font-bold mt-0.5 print:text-[10px] print:mt-0.5 print:leading-none">Strengthened Senior High School Class Record</div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 print:mt-1.5 print:gap-x-2 print:gap-y-1 print:grid print:grid-cols-[auto_1fr_auto_1fr_auto_1fr] print:items-center">
              <span className={labelC}>REGION</span>
              <span className={boxC}>{String(section.region ?? "")}</span>
              <span className={labelC}>DIVISION</span>
              <span className={boxC}>{String(section.division ?? "")}</span>
              <span className={labelC}>SCHOOL ID</span>
              <span className={boxC}>{String(section.school_id ?? "")}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 print:mt-1 print:gap-x-2 print:gap-y-1 print:grid print:grid-cols-[auto_1fr_auto_1fr] print:items-center">
              <span className={labelC}>SCHOOL NAME</span>
              <span className={`${boxC} flex-1 min-w-[180px] print:min-w-0 print:flex-none`}>{String(section.school_name ?? "")}</span>
              <span className={labelC}>SCHOOL YEAR</span>
              <span className={boxC}>{String(section.school_year ?? "")}</span>
            </div>
          </div>
          <img src="/images/deped-logo.png" alt="DepEd" className="h-20 w-auto shrink-0 object-contain print:h-12 print:w-auto" />
        </div>

        {/* Grade / section / teacher • Subject / cluster / terms / units */}
        <div className="mt-1 overflow-x-auto">
          <table className="w-full border-collapse border-2 border-black text-[10px]">
            <tbody>
              <tr>
                <td className={`${sc} italic whitespace-nowrap w-[110px]`}>GRADE LEVEL</td>
                <td className={`${sc} font-bold`}>{String(section.grade_level ?? "")}</td>
                <td className={`${sc} italic whitespace-nowrap w-[90px] text-blue-700`}>SUBJECT</td>
                <td colSpan={4} className={`${sc} font-bold uppercase text-blue-700`}>{String(section.subject_name ?? "")}</td>
              </tr>
              <tr>
                <td className={`${sc} italic whitespace-nowrap`}>SECTION</td>
                <td className={`${sc} font-bold uppercase`}>{String(section.section_name ?? "")}</td>
                <td className={`${sc} italic whitespace-nowrap`}>CLUSTER</td>
                <td colSpan={4} className={`${sc} font-bold uppercase`}>{String((section as any).cluster ?? "")}</td>
              </tr>
              <tr>
                <td rowSpan={2} className={`${sc} italic whitespace-nowrap align-middle`}>TEACHER</td>
                <td rowSpan={2} className={`${sc} font-bold uppercase align-middle`}>{String(section.teacher_name ?? (section as any).prepared_by ?? "")}</td>
                <td className={`${sc} bg-[#d9d9d9] font-bold text-center text-[9px] whitespace-nowrap`}>NO. OF TERMS</td>
                <td className={`${sc} bg-[#d9d9d9] font-bold text-center text-[9px] whitespace-nowrap`}>TERM BLOCKS</td>
                <td className={`${sc} bg-[#d9d9d9] font-bold text-center text-[9px] whitespace-nowrap`}>UNITS PER TERM</td>
                <td className={`${sc} bg-[#d9d9d9] font-bold text-center text-[9px] whitespace-nowrap`}>TOTAL UNITS EARNED</td>
              </tr>
              <tr>
                <td className={`${nC} font-bold`}>{termsWithContent.length}</td>
                <td className={`${nC} font-bold`}>{termsWithContent.map((t) => ORDINAL[t - 1]).join(", ") || "—"}</td>
                <td className={`${nC} font-bold`}>3</td>
                <td className={`${nC} font-bold`}>3</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Grades table */}
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse border-2 border-black">
            <thead>
              <tr>
                <th colSpan={3} rowSpan={2} className={thC}>LEARNERS&apos; NAMES</th>
                <th colSpan={3} className={thC}>TERM GRADES</th>
                <th rowSpan={2} className={`${thC} min-w-[52px]`}>FINAL GRADE</th>
                <th rowSpan={2} className={`${thC} min-w-[90px]`}>DESCRIPTOR</th>
                <th rowSpan={2} className={`${thC} min-w-[64px]`}>REMARK</th>
              </tr>
              <tr>
                <th className={`${thC} min-w-[52px]`}>FIRST TERM</th>
                <th className={`${thC} min-w-[52px]`}>SECOND TERM</th>
                <th className={`${thC} min-w-[52px]`}>THIRD TERM</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={9} className={`${sc} bg-[#404040] text-white font-bold uppercase tracking-wide text-center py-1`}>Male</td>
              </tr>
              {males.map((stu, i) => renderSummaryRow(stu, i))}
              <tr>
                <td colSpan={9} className={`${sc} bg-[#404040] text-white font-bold uppercase tracking-wide text-center py-1`}>Female</td>
              </tr>
              {females.map((stu, i) => renderSummaryRow(stu, i))}
              {!(students as any[]).length && (
                <tr>
                  <td colSpan={9} className={`${sc} text-center text-muted-foreground py-6`}>No students.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Descriptor basis with general descriptions */}
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse border-2 border-black text-[10px]">
            <thead>
              <tr>
                <th className={`${thC} w-[100px]`}>Numerical Grade</th>
                <th className={`${thC} w-[130px]`}>Descriptors</th>
                <th className={thC}>General Description</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["90 - 100", "Advancing", "Consistently demonstrates skills and understanding that meet or exceed standards with independence, flexibility, and depth."],
                ["80 - 89", "Benchmarking", "Demonstrates expected grade-level skills and understanding competently and independently."],
                ["75 - 79", "Connecting", "Demonstrates sufficient understanding and application of grade-level standards with occasional guidance and support"],
                ["65 - 74", "Developing", "Demonstrates partial understanding and inconsistent application of skills, requires targeted support and scaffolding"],
                ["60 - 64", "Emerging", "Does not yet demonstrate foundational skills and understanding; requires intensive support."],
              ].map(([range, desc, general]) => (
                <tr key={desc}>
                  <td className={nC}>{range}</td>
                  <td className={`${sc} italic`}>{desc}</td>
                  <td className={`${sc} italic`}>{general}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Signature footer - Prepared by (left) / Checked by (right), same as every term — utilizes bottom space */}
        <div className="summary-footer mt-10 flex flex-col sm:flex-row justify-between gap-8 px-2 sm:px-6 print:mt-3 print:gap-6 print:flex-row print:justify-between print:px-2 print:pb-0">
          <div className="flex-1 flex flex-col items-center sm:items-start text-center sm:text-left min-w-0 print:items-start">
            <div className="text-[10px] uppercase tracking-wide print:text-[9px]">Prepared by:</div>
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
      const { data: u } = await supabase.auth.getUser();
      const { data } = await supabase.from("transmutation_table").select("min_initial,max_initial,transmuted,teacher_id").order("max_initial", { ascending: false });
      return selectEffectiveTransmutationTable((data ?? []) as TransmutationRow[], u.user?.id ?? null);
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
