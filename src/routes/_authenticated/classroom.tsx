import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/supabase-pagination";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShoutoutCard, type ShoutoutData } from "@/components/ShoutoutCard";
import { ShoutoutComposer } from "@/components/ShoutoutComposer";
import { MessageSquare, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/classroom")({
  component: ClassroomPage,
});

function ClassroomPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedSectionId, setSelectedSectionId] = useState<string>("");

  const { data: sections = [] } = useQuery({
    queryKey: ["sections"],
    queryFn: async () => {
      return fetchAllRows<any>("sections", "id, grade_level, section_name, subject_name, subject_type, school_year, semester", (q) => q.order("section_name"));
    },
  });

  const sectionOptions = useMemo(() => {
    return (sections as any[]).map((s) => ({
      id: s.id as string,
      label: `Grade ${s.grade_level} - ${s.section_name} · ${s.school_year} ${s.semester}`,
      subject_name: (s.subject_name as string) ?? null,
      raw: s,
    }));
  }, [sections]);

  // auto-select first section when loaded
  const effectiveSectionId = selectedSectionId || sectionOptions[0]?.id || "";
  const effectiveSection = sectionOptions.find((o) => o.id === effectiveSectionId);

  const { data: students = [] } = useQuery({
    queryKey: ["students", effectiveSectionId],
    queryFn: async () => {
      if (!effectiveSectionId) return [];
      return fetchAllRows<any>("students", "id, last_name, first_name", (q) => q.eq("section_id", effectiveSectionId).order("last_name"));
    },
    enabled: !!effectiveSectionId,
  });

  const { data: shoutouts = [], isLoading } = useQuery({
    queryKey: ["shoutouts", effectiveSectionId],
    queryFn: async () => {
      if (!effectiveSectionId) return [];
      const { data, error } = await supabase
        .from("classroom_shoutouts")
        .select("*")
        .eq("section_id", effectiveSectionId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!effectiveSectionId,
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return shoutouts as any[];
    return (shoutouts as any[]).filter((m) => {
      return (
        (m.title ?? "").toLowerCase().includes(q) ||
        (m.subject_name ?? "").toLowerCase().includes(q) ||
        (m.intro_text ?? "").toLowerCase().includes(q) ||
        ((m.retakers ?? []) as string[]).join(" ").toLowerCase().includes(q) ||
        ((m.no_quiz_names ?? []) as string[]).join(" ").toLowerCase().includes(q)
      );
    });
  }, [shoutouts, search]);

  const sendMutation = useMutation({
    mutationFn: async (payload: { section_id: string; title: string; intro_text: string | null; retakers: string[]; no_quiz_names: string[]; footer_note: string | null }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Not signed in");
      const sec = (sections as any[]).find((s) => s.id === payload.section_id);
      const { error } = await supabase.from("classroom_shoutouts").insert({
        teacher_id: u.user.id,
        section_id: payload.section_id,
        subject_name: sec?.subject_name ?? null,
        title: payload.title,
        intro_text: payload.intro_text,
        retakers: payload.retakers,
        no_quiz_names: payload.no_quiz_names,
        footer_note: payload.footer_note,
      });
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["shoutouts", vars.section_id] });
      toast.success("Shoutout sent to classroom!");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("classroom_shoutouts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["shoutouts", effectiveSectionId] });
      toast.success("Deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <MessageSquare className="h-7 w-7 text-primary" /> Classroom Chat
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Subject-dependent shoutouts — pick a subject/section, then broadcast an organized message with highlighted name lists. No boring paragraphs.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Subject / Section</label>
            {sectionOptions.length ? (
              <Select value={effectiveSectionId} onValueChange={setSelectedSectionId}>
                <SelectTrigger><SelectValue placeholder="Select subject / section" /></SelectTrigger>
                <SelectContent>
                  {sectionOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.label} {o.subject_name ? `• ${o.subject_name} (${o.raw.subject_type})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="text-sm text-muted-foreground border rounded px-3 py-2">No sections yet — create one in Sections first.</div>
            )}
            {effectiveSection && (
              <div className="text-xs text-muted-foreground">
                Chatting in: <span className="font-semibold text-foreground">{effectiveSection.subject_name ?? "(no subject)"}</span> — {effectiveSection.label}
              </div>
            )}
          </div>
          <div className="flex gap-2 justify-end">
            {sectionOptions.length > 0 && (
              <ShoutoutComposer
                sections={sectionOptions}
                defaultSectionId={effectiveSectionId}
                studentsForSection={students as any[]}
                onSend={async (payload) => {
                  await sendMutation.mutateAsync(payload);
                  // if composer sent to a different section than currently viewed, switch view
                  if (payload.section_id !== effectiveSectionId) setSelectedSectionId(payload.section_id);
                }}
              />
            )}
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search shoutouts, names, subjects..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
        <div className="text-xs text-muted-foreground ml-auto">
          {filtered.length} message(s) in this subject
        </div>
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground p-6 text-center">Loading messages…</div>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <div className="text-4xl mb-2">📣</div>
          <div className="font-semibold">No shoutouts yet for this subject</div>
          <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
            Create your first organized shoutout — lists of retakers (amber) and no-quiz students (rose) will be highlighted with a clean card layout, never a wall of text.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((m: any) => {
            const sec = sectionOptions.find((o) => o.id === m.section_id);
            const data: ShoutoutData = {
              id: m.id,
              title: m.title,
              intro_text: m.intro_text,
              retakers: m.retakers ?? [],
              no_quiz_names: m.no_quiz_names ?? [],
              footer_note: m.footer_note,
              subject_name: m.subject_name,
              section_label: sec?.label ?? null,
              created_at: m.created_at,
            };
            return (
              <ShoutoutCard
                key={m.id}
                data={data}
                onDelete={() => {
                  if (confirm("Delete this shoutout?")) deleteMutation.mutate(m.id);
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
