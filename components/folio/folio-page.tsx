"use client";

import { Copy, Check, RotateCcw, Square, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditBar } from "@/components/folio/edit-bar";
import { FolioMarkdown } from "@/components/folio/folio-markdown";
import type { Template, TemplateId } from "@/lib/templates";
import { useWorkspace } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

const MARKDOWN_TEMPLATES: ReadonlySet<TemplateId> = new Set([
  "meeting",
  "weekly",
  "proposal",
]);

export function FolioPage({
  label,
  tpl,
  output,
  hasInput,
}: {
  label: string;
  tpl: Template;
  output?: string;
  hasInput: boolean;
}) {
  const copied = useWorkspace((s) => s.copied);
  const copyOutput = useWorkspace((s) => s.copyOutput);
  const regenerate = useWorkspace((s) => s.regenerate);
  const cancelGenerate = useWorkspace((s) => s.cancelGenerate);
  const cancelEditAction = useWorkspace((s) => s.cancelEdit);
  const generating = useWorkspace((s) => s.generating);
  const editingFor = useWorkspace((s) => s.editingFor);
  const undoEdit = useWorkspace((s) => s.undoEdit);
  const historyDepth = useWorkspace(
    (s) => (s.outputHistory[tpl.id] || []).length
  );
  const source = useWorkspace((s) => s.source);
  const cited = useWorkspace((s) => s.cited[tpl.id]);
  const isGenerating = generating.includes(tpl.id);
  const isEditing = editingFor === tpl.id;
  const busy = isGenerating || isEditing;

  return (
    <article className="border border-rule bg-ink-soft/40 relative">
      <div className="absolute -top-2.5 left-6 px-2 bg-ink font-mono text-[10px] uppercase tracking-[0.32em] text-bronze">
        {label}
      </div>

      <header className="px-8 pt-7 pb-5 border-b border-rule flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl tracking-tight text-parchment">
            <span className="italic font-light">{tpl.label}</span>
          </h2>
          <p className="mt-1.5 font-serif text-sm text-parchment-faint">
            {tpl.hint}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isGenerating || isEditing ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={isEditing ? cancelEditAction : cancelGenerate}
            >
              <Square className="w-3 h-3 fill-current" /> {isEditing ? "中止改稿" : "终止"}
            </Button>
          ) : (
            output && (
              <>
                {historyDepth > 0 && (
                  <Button variant="ghost" size="sm" onClick={undoEdit}>
                    <Undo2 className="w-3 h-3" /> 撤回 · {historyDepth}
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={regenerate}>
                  <RotateCcw className="w-3 h-3" /> 重拟
                </Button>
                <Button variant="default" size="sm" onClick={copyOutput}>
                  {copied ? (
                    <>
                      <Check className="w-3 h-3" /> 已抄
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> 抄录
                    </>
                  )}
                </Button>
              </>
            )
          )}
        </div>
      </header>

      <div className="px-8 py-8 min-h-[460px] relative">
        {output ? (
          MARKDOWN_TEMPLATES.has(tpl.id) ? (
            <div className="relative">
              <FolioMarkdown text={output} />
              {busy && (
                <span className="inline-block w-[8px] h-[18px] mb-[-3px] ml-[2px] bg-bronze ink-blink align-baseline" />
              )}
            </div>
          ) : (
            <pre className="whitespace-pre-wrap font-serif text-[16px] leading-loose text-parchment">
              {output}
              {busy && (
                <span className="inline-block w-[8px] h-[18px] mb-[-3px] ml-[2px] bg-bronze ink-blink align-baseline" />
              )}
            </pre>
          )
        ) : isGenerating ? (
          <div className="flex flex-col items-center justify-center min-h-[400px] text-center gap-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-bronze">
              墨迹未干 · drafting
            </div>
            <span className="inline-block w-2 h-2 bg-bronze ink-blink" />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center min-h-[400px] text-center gap-4">
            <div className="font-display text-7xl text-rule-soft italic">
              {tpl.label.slice(0, 1)}
            </div>
            <p className="font-serif text-parchment-faint italic max-w-sm">
              {hasInput
                ? `于目次点选「${tpl.label}」,本页自当显现。`
                : "页面尚虚。先以声落墨,文章方成。"}
            </p>
          </div>
        )}

        {output && source && (
          <div
            className={cn(
              "absolute bottom-3 right-4 font-mono text-[9px] uppercase tracking-[0.28em]",
              source === "deepseek" ? "text-bronze" : "text-parchment-faint"
            )}
          >
            {source === "deepseek" ? "✶ deepseek v3" : "✶ local mock"}
          </div>
        )}
      </div>

      {cited && cited.length > 0 && (
        <div className="px-8 py-4 border-t border-rule/60 bg-ink-deep/30">
          <div className="font-mono text-[9px] uppercase tracking-[0.32em] text-parchment-faint mb-2">
            参考自档案库 · {cited.length} 卷
          </div>
          <ul className="grid gap-1">
            {cited.map((c, i) => (
              <li
                key={i}
                className="font-serif text-xs text-parchment-muted flex items-center justify-between gap-3"
              >
                <span className="truncate">— {c.title}</span>
                <span className="font-mono text-[9px] text-bronze tabular-nums">
                  {(c.score * 100).toFixed(0)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <EditBar disabled={!output || isGenerating} />
    </article>
  );
}

export type { TemplateId };
