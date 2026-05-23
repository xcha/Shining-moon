"use client";

import { useEffect } from "react";
import { TEMPLATES } from "@/lib/templates";
import { useWorkspace } from "@/lib/workspace-store";
import { ROMAN, FOLIO_LABELS } from "./constants";
import { cn } from "@/lib/utils";

const PREVIEW_CHARS = 90;

export function CandidateStrip() {
  const open = useWorkspace((s) => s.candidatesOpen);
  const outputs = useWorkspace((s) => s.outputs);
  const generating = useWorkspace((s) => s.generating);
  const pick = useWorkspace((s) => s.pickCandidate);
  const dismiss = useWorkspace((s) => s.dismissCandidates);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismiss();
        return;
      }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= TEMPLATES.length) {
        e.preventDefault();
        pick(TEMPLATES[n - 1].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pick, dismiss]);

  if (!open) return null;

  return (
    <section className="mt-10">
      <header className="flex items-center justify-between border-b border-rule pb-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.32em] text-bronze">
          § Candidatae · 候选 · 按数字键 1-5 或点击落定 · ESC 关闭
        </div>
        <button
          onClick={dismiss}
          className="font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint hover:text-bronze"
        >
          esc · 收起
        </button>
      </header>
      <ol className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
        {TEMPLATES.map((t, idx) => {
          const text = outputs[t.id] || "";
          const isGenerating = generating.includes(t.id);
          const ready = Boolean(text) && !isGenerating;
          const preview =
            text.length > PREVIEW_CHARS
              ? text.slice(0, PREVIEW_CHARS) + "…"
              : text;
          return (
            <li key={t.id}>
              <button
                onClick={() => pick(t.id)}
                disabled={!text && !isGenerating}
                className={cn(
                  "group block w-full text-left h-[180px] border bg-ink-soft/40 hover:bg-ink-soft/70 transition-colors p-4 relative",
                  ready ? "border-bronze/60" : "border-rule",
                  !text && !isGenerating && "opacity-50 cursor-not-allowed"
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint">
                    {ROMAN[idx]} · {FOLIO_LABELS[t.id]}
                  </span>
                  <kbd className="font-mono text-[10px] tabular-nums border border-rule px-1.5 py-0.5 text-bronze">
                    {idx + 1}
                  </kbd>
                </div>
                <div className="mt-2 font-display text-[18px] leading-tight text-parchment">
                  {t.label}
                </div>
                <div className="mt-3 font-serif text-[12px] leading-relaxed text-parchment-muted line-clamp-5 whitespace-pre-wrap">
                  {preview ||
                    (isGenerating ? "墨迹未干…" : "(等待生成)")}
                  {isGenerating && (
                    <span className="inline-block w-[6px] h-[12px] mb-[-2px] ml-[2px] bg-bronze ink-blink align-baseline" />
                  )}
                </div>
                {ready && (
                  <span className="absolute bottom-2 right-3 font-mono text-[9px] uppercase tracking-[0.28em] text-bronze">
                    ✓ ready
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
