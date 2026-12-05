import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShoutoutCard, type ShoutoutData } from "@/components/ShoutoutCard";
import { Megaphone, Eye } from "lucide-react";

function parseNames(raw: string): string[] {
  // split by newline or comma, trim, remove empties, dedupe case-insensitive keep first casing
  const parts = raw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const key = p.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(p);
    }
  }
  return out;
}

type SectionOpt = { id: string; label: string; subject_name: string | null };

export function ShoutoutComposer({
  sections,
  defaultSectionId,
  onSend,
  studentsForSection,
}: {
  sections: SectionOpt[];
  defaultSectionId?: string;
  onSend: (payload: { section_id: string; title: string; intro_text: string | null; retakers: string[]; no_quiz_names: string[]; footer_note: string | null }) => Promise<void> | void;
  studentsForSection?: Array<{ id: string; last_name: string; first_name: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [sectionId, setSectionId] = useState(defaultSectionId ?? sections[0]?.id ?? "");
  const [title, setTitle] = useState("📢 Quiz Shoutout");
  const [intro, setIntro] = useState("");
  const [retakersRaw, setRetakersRaw] = useState("");
  const [noQuizRaw, setNoQuizRaw] = useState("");
  const [footer, setFooter] = useState("");
  const [sending, setSending] = useState(false);

  const retakers = useMemo(() => parseNames(retakersRaw), [retakersRaw]);
  const noQuiz = useMemo(() => parseNames(noQuizRaw), [noQuizRaw]);

  const selectedSection = sections.find((s) => s.id === sectionId);

  const preview: ShoutoutData = {
    id: "preview",
    title: title || "(no title)",
    intro_text: intro || null,
    retakers,
    no_quiz_names: noQuiz,
    footer_note: footer || null,
    subject_name: selectedSection?.subject_name ?? null,
    section_label: selectedSection?.label ?? null,
    created_at: new Date().toISOString(),
  };

  const canSend = title.trim().length > 0 && sectionId && (retakers.length > 0 || noQuiz.length > 0);

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      await onSend({
        section_id: sectionId,
        title: title.trim(),
        intro_text: intro.trim() || null,
        retakers,
        no_quiz_names: noQuiz,
        footer_note: footer.trim() || null,
      });
      setRetakersRaw("");
      setNoQuizRaw("");
      // keep title/intro/footer for next time
      setOpen(false);
    } finally {
      setSending(false);
    }
  };

  const insertStudent = (name: string, target: "retaker" | "noquiz") => {
    if (target === "retaker") {
      setRetakersRaw((prev) => (prev ? `${prev}\n${name}` : name));
    } else {
      setNoQuizRaw((prev) => (prev ? `${prev}\n${name}` : name));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Megaphone className="h-4 w-4" /> Create Shoutout
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Megaphone className="h-5 w-5 text-primary" /> New Organized Shoutout</DialogTitle>
          <p className="text-xs text-muted-foreground">Subject-dependent • Retakers highlighted in amber, No-Quiz in rose — not a paragraph, fully organized.</p>
        </DialogHeader>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Form */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Subject / Section (chat depends on this)</Label>
              <Select value={sectionId} onValueChange={setSectionId}>
                <SelectTrigger><SelectValue placeholder="Select subject / section" /></SelectTrigger>
                <SelectContent>
                  {sections.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.label} {s.subject_name ? `• ${s.subject_name}` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">Message will appear only in this subject's classroom.</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="📢 Quiz Retake Announcement" />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Intro (optional)</Label>
              <Input value={intro} onChange={(e) => setIntro(e.target.value)} placeholder="e.g. Attention Grade 11 - STEM! Tomorrow's quiz..." />
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center gap-1">Retakers <span className="text-amber-600">● amber highlight</span> — {retakers.length} name(s)</Label>
                <textarea
                  className="w-full min-h-[90px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={retakersRaw}
                  onChange={(e) => setRetakersRaw(e.target.value)}
                  placeholder="One name per line or comma separated&#10;Juan Dela Cruz&#10;Maria Santos"
                />
                {studentsForSection && studentsForSection.length > 0 && (
                  <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto border rounded p-1.5 bg-muted/20">
                    {studentsForSection.slice(0, 30).map((st) => {
                      const name = `${st.last_name}, ${st.first_name}`;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => insertStudent(name, "retaker")}
                          className="text-[11px] bg-amber-100 hover:bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200"
                        >
                          + {name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs flex items-center gap-1">No Quiz / Needs to Take <span className="text-rose-600">● rose highlight</span> — {noQuiz.length} name(s)</Label>
                <textarea
                  className="w-full min-h-[90px] rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={noQuizRaw}
                  onChange={(e) => setNoQuizRaw(e.target.value)}
                  placeholder="One name per line or comma separated&#10;Pedro Reyes&#10;Ana Gomez"
                />
                {studentsForSection && studentsForSection.length > 0 && (
                  <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto border rounded p-1.5 bg-muted/20">
                    {studentsForSection.slice(0, 30).map((st) => {
                      const name = `${st.last_name}, ${st.first_name}`;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => insertStudent(name, "noquiz")}
                          className="text-[11px] bg-rose-100 hover:bg-rose-200 text-rose-900 px-2 py-0.5 rounded-full border border-rose-200"
                        >
                          + {name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Footer note (optional)</Label>
              <Input value={footer} onChange={(e) => setFooter(e.target.value)} placeholder="e.g. Report to Room 201 at 8AM. Bring ID." />
            </div>
          </div>

          {/* Preview */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Eye className="h-3.5 w-3.5" /> Live Preview — organized, not a paragraph</div>
            <Card className="p-2 bg-muted/10">
              <ShoutoutCard data={preview} />
            </Card>
            <div className="text-[11px] text-muted-foreground border rounded p-2 bg-white">
              <span className="font-semibold">How it highlights:</span> Retakers render as <span className="inline-block bg-amber-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">Name</span> on amber header; No-Quiz as <span className="inline-block bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">Name</span> on rose header. Two-column grid on desktop, stacked on mobile.
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={handleSend} disabled={!canSend || sending}>
            {sending ? "Sending…" : "Send Shoutout"}
          </Button>
        </DialogFooter>
        {!canSend && <p className="text-xs text-destructive text-right">Title + section + at least one name in either list required.</p>}
      </DialogContent>
    </Dialog>
  );
}
