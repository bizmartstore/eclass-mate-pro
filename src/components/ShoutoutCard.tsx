import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Repeat, ClipboardList, Sparkles, Info } from "lucide-react";

export type ShoutoutData = {
  id: string;
  title: string;
  intro_text?: string | null;
  retakers: string[];
  no_quiz_names: string[];
  footer_note?: string | null;
  subject_name?: string | null;
  section_label?: string | null;
  created_at: string;
};

function NameChip({ name, variant }: { name: string; variant: "retaker" | "noquiz" }) {
  return (
    <span
      className={
        variant === "retaker"
          ? "inline-flex items-center rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white shadow-sm border border-amber-600/20"
          : "inline-flex items-center rounded-full bg-rose-500 px-3 py-1 text-xs font-semibold text-white shadow-sm border border-rose-600/20"
      }
    >
      {name}
    </span>
  );
}

export function ShoutoutCard({ data, onDelete }: { data: ShoutoutData; onDelete?: () => void }) {
  const retakers = (data.retakers ?? []).filter(Boolean);
  const noQuiz = (data.no_quiz_names ?? []).filter(Boolean);
  const dateStr = new Date(data.created_at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <Card className="overflow-hidden border-0 shadow-lg">
      {/* Header */}
      <div className="bg-gradient-to-r from-violet-600 via-indigo-600 to-primary px-4 py-3 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="h-5 w-5 shrink-0 text-white/90" />
              <h3 className="text-base md:text-lg font-bold leading-tight truncate">{data.title}</h3>
            </div>
            {(data.subject_name || data.section_label) && (
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                {data.subject_name && (
                  <Badge variant="secondary" className="bg-white/20 text-white border-white/20 hover:bg-white/20 text-[11px]">
                    {data.subject_name}
                  </Badge>
                )}
                {data.section_label && (
                  <span className="text-xs text-white/80">{data.section_label}</span>
                )}
              </div>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] text-white/80">{dateStr}</div>
            {onDelete && (
              <button onClick={onDelete} className="mt-1 text-[11px] text-white/70 hover:text-white underline">Delete</button>
            )}
          </div>
        </div>
      </div>

      {/* Intro */}
      {data.intro_text && (
        <div className="bg-indigo-50/70 border-b px-4 py-2.5 flex gap-2">
          <Info className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
          <p className="text-sm text-indigo-900 leading-relaxed">{data.intro_text}</p>
        </div>
      )}

      {/* Body - organized 2-column grid */}
      <div className="p-3 md:p-4 bg-muted/20">
        {retakers.length === 0 && noQuiz.length === 0 ? (
          <div className="text-center text-sm text-muted-foreground py-6 border border-dashed rounded-lg bg-white">
            No names listed — add retakers or no-quiz students when you create the shoutout.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            {/* Retakers */}
            <div className="rounded-xl border-2 border-amber-200 bg-amber-50/60 overflow-hidden flex flex-col">
              <div className="bg-amber-500 text-white px-3 py-2 flex items-center gap-2">
                <Repeat className="h-4 w-4" />
                <span className="text-sm font-bold tracking-wide">RETAKERS</span>
                <span className="ml-auto bg-white text-amber-600 text-xs font-bold px-2 py-0.5 rounded-full">{retakers.length}</span>
              </div>
              <div className="px-2 py-1.5 text-[11px] font-medium text-amber-800 bg-amber-100 border-b border-amber-200">
                Will retake the quiz — be ready!
              </div>
              <div className="p-3 flex-1 bg-white/60">
                {retakers.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {retakers.map((n, i) => (
                      <NameChip key={`${n}-${i}`} name={n} variant="retaker" />
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-amber-700/70 italic text-center py-4">— None —</div>
                )}
              </div>
            </div>

            {/* No Quiz / Must Take */}
            <div className="rounded-xl border-2 border-rose-200 bg-rose-50/60 overflow-hidden flex flex-col">
              <div className="bg-rose-500 text-white px-3 py-2 flex items-center gap-2">
                <ClipboardList className="h-4 w-4" />
                <span className="text-sm font-bold tracking-wide">NO QUIZ YET</span>
                <span className="ml-auto bg-white text-rose-600 text-xs font-bold px-2 py-0.5 rounded-full">{noQuiz.length}</span>
              </div>
              <div className="px-2 py-1.5 text-[11px] font-medium text-rose-800 bg-rose-100 border-b border-rose-200">
                Needs to take the quiz
              </div>
              <div className="p-3 flex-1 bg-white/60">
                {noQuiz.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {noQuiz.map((n, i) => (
                      <NameChip key={`${n}-${i}`} name={n} variant="noquiz" />
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-rose-700/70 italic text-center py-4">— None —</div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      {data.footer_note && (
        <div className="border-t bg-white px-4 py-2.5">
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground">Note:</span> {data.footer_note}
          </p>
        </div>
      )}
    </Card>
  );
}
