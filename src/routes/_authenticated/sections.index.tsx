import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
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
import { SUBJECT_TYPES } from "@/lib/grading";
import { verifyCurrentUserPin } from "@/lib/auth-pin";
import { PinKeypad } from "@/components/PinKeypad";

export const Route = createFileRoute("/_authenticated/sections/")({
  component: SectionsPage,
});

interface SectionInput {
  id?: string;
  grade_level: string;
  track: string;
  strand: string;
  section_name: string;
  school_year: string;
  semester: string;
  adviser: string;
  subject_name: string;
  subject_type: string;
}

const empty: SectionInput = {
  grade_level: "11",
  track: "Academic",
  strand: "STEM",
  section_name: "",
  school_year: "2025-2026",
  semester: "Term 1",
  adviser: "",
  subject_name: "",
  subject_type: "CORE",
};

function SectionsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<SectionInput>(empty);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [pin, setPin] = useState("");
  const [verifying, setVerifying] = useState(false);

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sections")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const save = useMutation({
    mutationFn: async (v: SectionInput) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      if (v.id) {
        const { error } = await supabase
          .from("sections")
          .update({
            grade_level: v.grade_level,
            track: v.track,
            strand: v.strand,
            section_name: v.section_name,
            school_year: v.school_year,
            semester: v.semester,
            adviser: v.adviser,
            subject_name: v.subject_name,
            subject_type: v.subject_type,
          })
          .eq("id", v.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("sections").insert({
          teacher_id: u.user.id,
          grade_level: v.grade_level,
          track: v.track,
          strand: v.strand,
          section_name: v.section_name,
          school_year: v.school_year,
          semester: v.semester,
          adviser: v.adviser,
          subject_name: v.subject_name,
          subject_type: v.subject_type,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sections"] });
      setOpen(false);
      setForm(empty);
      toast.success("Saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      // Delete dependents explicitly first — CASCADE + RLS can 400 on imported trees.
      const [{ data: assessments, error: aErr }, { data: students, error: sErr }] = await Promise.all([
        supabase.from("assessments").select("id").eq("section_id", id),
        supabase.from("students").select("id").eq("section_id", id),
      ]);
      if (aErr) throw aErr;
      if (sErr) throw sErr;

      const assessmentIds = (assessments ?? []).map((a) => a.id);
      const studentIds = (students ?? []).map((s) => s.id);

      if (assessmentIds.length) {
        const { error } = await supabase.from("student_scores").delete().in("assessment_id", assessmentIds);
        if (error) throw error;
      }
      if (studentIds.length) {
        const { error } = await supabase.from("student_scores").delete().in("student_id", studentIds);
        if (error) throw error;
      }
      {
        const { error } = await supabase.from("assessments").delete().eq("section_id", id);
        if (error) throw error;
      }
      {
        const { error } = await supabase.from("students").delete().eq("section_id", id);
        if (error) throw error;
      }
      {
        const { error } = await supabase.from("sections").delete().eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["sections"] });
      toast.success("Deleted");
      setDeleteTarget(null);
      setPin("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (pin.length !== 6) {
      toast.error("Enter your 6-digit PIN");
      return;
    }
    setVerifying(true);
    const result = await verifyCurrentUserPin(pin);
    setVerifying(false);
    if (!result.ok) {
      toast.error(result.message);
      setPin("");
      return;
    }
    del.mutate(deleteTarget.id);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Sections</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Create and manage your class sections.
          </p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setForm(empty); }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" /> New Section
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{form.id ? "Edit Section" : "New Section"}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Grade Level">
                <Select value={form.grade_level} onValueChange={(v) => setForm({ ...form, grade_level: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="11">Grade 11</SelectItem>
                    <SelectItem value="12">Grade 12</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Section Name">
                <Input value={form.section_name} onChange={(e) => setForm({ ...form, section_name: e.target.value })} />
              </Field>
              <Field label="Track">
                <Input value={form.track} onChange={(e) => setForm({ ...form, track: e.target.value })} />
              </Field>
              <Field label="Strand">
                <Input value={form.strand} onChange={(e) => setForm({ ...form, strand: e.target.value })} />
              </Field>
              <Field label="School Year">
                <Input value={form.school_year} onChange={(e) => setForm({ ...form, school_year: e.target.value })} />
              </Field>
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
              <Field label="Subject Name" className="col-span-2">
                <Input value={form.subject_name} onChange={(e) => setForm({ ...form, subject_name: e.target.value })} />
              </Field>
              <Field label="Subject Type" className="col-span-2">
                <Select value={form.subject_type} onValueChange={(v) => setForm({ ...form, subject_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SUBJECT_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Adviser" className="col-span-2">
                <Input value={form.adviser} onChange={(e) => setForm({ ...form, adviser: e.target.value })} />
              </Field>
            </div>
            <DialogFooter>
              <Button onClick={() => save.mutate(form)} disabled={save.isPending || !form.section_name}>
                {save.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3">
        {sections.length === 0 ? (
          <Card className="p-10 text-center text-muted-foreground">
            No sections yet. Create your first section to get started.
          </Card>
        ) : (
          sections.map((s) => (
            <Card key={s.id} className="p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">
                  Grade {s.grade_level} - {s.section_name}
                  <span className="text-muted-foreground font-normal ml-2 text-sm">
                    ({s.strand})
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {s.subject_name || "—"} • {s.school_year} • {s.semester}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setForm({
                    id: s.id,
                    grade_level: s.grade_level,
                    track: s.track ?? "",
                    strand: s.strand ?? "",
                    section_name: s.section_name,
                    school_year: s.school_year,
                    semester: s.semester,
                    adviser: s.adviser ?? "",
                    subject_name: s.subject_name ?? "",
                    subject_type: s.subject_type,
                  });
                  setOpen(true);
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPin("");
                  setDeleteTarget({ id: s.id, label: `Grade ${s.grade_level} - ${s.section_name}` });
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button size="sm" asChild>
                <Link to="/sections/$id" params={{ id: s.id }}>
                  Open <ChevronRight className="h-4 w-4 ml-1" />
                </Link>
              </Button>
            </Card>
          ))
        )}
      </div>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) { setDeleteTarget(null); setPin(""); } }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Section</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            You are about to permanently delete <strong>{deleteTarget?.label}</strong> and all its students, assessments, and scores. Enter your 6-digit PIN to confirm.
          </p>
          <PinKeypad value={pin} onChange={setPin} />
          <DialogFooter>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={verifying || del.isPending || pin.length !== 6}
            >
              {verifying || del.isPending ? "Deleting..." : "Permanently Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}
