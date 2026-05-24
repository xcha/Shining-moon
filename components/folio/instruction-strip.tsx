"use client";

import { Wand2, X } from "lucide-react";
import { useWorkspace } from "@/lib/workspace-store";
import { Button } from "@/components/ui/button";

export function InstructionStrip() {
  const detected = useWorkspace((s) => s.detectedInstruction);
  const dismiss = useWorkspace((s) => s.dismissDetectedInstruction);
  const apply = useWorkspace((s) => s.applyDetectedInstruction);
  const activeTab = useWorkspace((s) => s.activeTab);
  const hasOutput = useWorkspace((s) => Boolean(s.outputs[activeTab]));

  if (!detected) return null;

  return (
    <div className="mt-3 border border-bronze/50 bg-bronze/10 px-4 py-3 flex items-start gap-3">
      <div className="font-mono text-[10px] uppercase tracking-[0.32em] text-bronze pt-1 shrink-0">
        指令 · Imperat
      </div>
      <div className="flex-1 font-serif text-sm text-parchment italic leading-relaxed">
        “{detected}”
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          size="sm"
          variant="ghost"
          onClick={apply}
          disabled={!hasOutput}
          title={hasOutput ? "把这条指令套用到当前文稿" : "需先生成文稿"}
        >
          <Wand2 className="w-3 h-3" /> 套用至文稿
        </Button>
        <button
          onClick={dismiss}
          aria-label="忽略指令"
          className="h-7 w-7 inline-flex items-center justify-center text-parchment-faint hover:text-bronze"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
