"use client";

import { TEMPLATES, type TemplateId } from "@/lib/templates";
import { ROMAN, FOLIO_LABELS } from "./constants";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace-store";

export function TableOfContents({
  activeTab,
  hasInput,
  outputs,
}: {
  activeTab: TemplateId;
  hasInput: boolean;
  outputs: Partial<Record<TemplateId, string>>;
}) {
  const selectTab = useWorkspace((s) => s.selectTab);

  return (
    <aside>
      <div className="font-mono text-[10px] uppercase tracking-[0.32em] text-parchment-faint pb-4 border-b border-rule">
        § Index Formarum · 目次
      </div>
      <ol className="mt-2">
        {TEMPLATES.map((t, idx) => {
          const active = t.id === activeTab;
          const generated = Boolean(outputs[t.id]);
          return (
            <li key={t.id}>
              <button
                onClick={() => selectTab(t.id)}
                disabled={!hasInput}
                className={cn(
                  "group w-full grid grid-cols-[36px_1fr_auto] items-baseline gap-3 py-4 border-b border-dotted border-rule text-left transition-colors",
                  active
                    ? "text-bronze"
                    : "text-parchment-muted hover:text-parchment",
                  !hasInput && "opacity-40 cursor-not-allowed"
                )}
              >
                <span
                  className={cn(
                    "font-display text-2xl italic",
                    active
                      ? "text-bronze"
                      : "text-parchment-faint group-hover:text-parchment"
                  )}
                >
                  {ROMAN[idx]}.
                </span>
                <span className="flex flex-col">
                  <span className="font-display text-[20px] leading-tight tracking-tight">
                    {t.label}
                  </span>
                  <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint">
                    {FOLIO_LABELS[t.id]}
                  </span>
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] uppercase tracking-[0.22em] tabular-nums",
                    active ? "text-bronze" : "text-parchment-faint"
                  )}
                >
                  {generated ? "✓ pg." : "pg."}{" "}
                  {String((idx + 1) * 7).padStart(2, "0")}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
