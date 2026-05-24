"use client";

import { useState } from "react";
import { Mic, Square, Wand2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace, selectFullTranscript } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

export function CorrectBar() {
  const draft = useWorkspace((s) => s.correctDraft);
  const interim = useWorkspace((s) => s.correctInterim);
  const recState = useWorkspace((s) => s.correctRecState);
  const correcting = useWorkspace((s) => s.correcting);
  const error = useWorkspace((s) => s.correctError);
  const historyDepth = useWorkspace((s) => s.transcriptHistory.length);
  const transcript = useWorkspace(selectFullTranscript);
  const setDraft = useWorkspace((s) => s.setCorrectDraft);
  const startDict = useWorkspace((s) => s.startCorrectDictation);
  const stopDict = useWorkspace((s) => s.stopCorrectDictation);
  const correct = useWorkspace((s) => s.correctTranscript);
  const undo = useWorkspace((s) => s.undoCorrection);

  const [open, setOpen] = useState(false);
  const recording = recState === "recording";
  const disabled = !transcript.trim();

  const submit = async () => {
    const cmd = (draft + " " + interim).trim() || draft.trim();
    if (!cmd || correcting) return;
    if (recording) stopDict();
    await correct(cmd);
    if (!useWorkspace.getState().correctError) setDraft("");
  };

  if (!open) {
    return (
      <div className="mt-3 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint">
        <button
          onClick={() => setOpen(true)}
          disabled={disabled}
          className={cn(
            "inline-flex items-center gap-1.5 hover:text-bronze transition",
            disabled && "opacity-40 cursor-not-allowed"
          )}
        >
          <Wand2 className="w-3 h-3" /> 口头改正
        </button>
        {historyDepth > 0 && (
          <button
            onClick={undo}
            className="inline-flex items-center gap-1.5 hover:text-bronze transition"
          >
            <Undo2 className="w-3 h-3" /> 撤回 · {historyDepth}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 border border-rule bg-ink-deep/40">
      <div className="px-4 py-3 flex items-center gap-3">
        <button
          onClick={recording ? stopDict : startDict}
          disabled={disabled || correcting}
          aria-label={recording ? "停止口述" : "口述改正指令"}
          className={cn(
            "h-8 w-8 shrink-0 rounded-full border flex items-center justify-center transition",
            recording
              ? "bg-bronze border-bronze text-ink-deep"
              : "bg-transparent border-bronze/60 text-bronze hover:bg-bronze hover:text-ink-deep",
            (disabled || correcting) && "opacity-40 cursor-not-allowed"
          )}
        >
          {recording ? (
            <Square className="w-3 h-3 fill-current" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
        </button>

        <div className="flex-1 relative">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
            disabled={correcting}
            placeholder={
              recording
                ? "请说出改正指令…"
                : "口述或键入,如「把月光烤鸡改成月光科技」"
            }
            className="w-full bg-transparent border-0 border-b border-rule/60 px-1 py-1.5 font-serif text-sm text-parchment placeholder:text-parchment-faint focus:outline-none focus:border-bronze disabled:opacity-50"
          />
          {interim && (
            <span className="pointer-events-none absolute left-1 top-1.5 font-serif text-sm text-parchment-faint italic">
              <span className="invisible">{draft}</span>
              {draft && " "}
              {interim}
            </span>
          )}
        </div>

        <Button
          size="sm"
          onClick={() => void submit()}
          disabled={
            correcting || disabled || (!draft.trim() && !interim.trim())
          }
        >
          <Wand2 className="w-3 h-3" /> {correcting ? "改正中…" : "改正"}
        </Button>
        <button
          onClick={() => {
            if (recording) stopDict();
            setOpen(false);
          }}
          aria-label="收起"
          className="h-8 w-8 flex items-center justify-center text-parchment-faint hover:text-bronze"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {error && (
        <div className="px-4 pb-2 font-mono text-[10px] uppercase tracking-[0.22em] text-destructive">
          {error}
        </div>
      )}
      {historyDepth > 0 && (
        <div className="px-4 pb-2 flex items-center justify-end">
          <button
            onClick={undo}
            disabled={correcting}
            className="font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint hover:text-bronze inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Undo2 className="w-3 h-3" /> 撤回上一次改正 · {historyDepth}
          </button>
        </div>
      )}
    </div>
  );
}
