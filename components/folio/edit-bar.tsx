"use client";

import { useEffect, useRef } from "react";
import { Mic, Square, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-store";
import { cn } from "@/lib/utils";

export function EditBar({ disabled }: { disabled: boolean }) {
  const editDraft = useWorkspace((s) => s.editDraft);
  const editInterim = useWorkspace((s) => s.editInterim);
  const editRecState = useWorkspace((s) => s.editRecState);
  const editingFor = useWorkspace((s) => s.editingFor);
  const editError = useWorkspace((s) => s.editError);
  const setEditDraft = useWorkspace((s) => s.setEditDraft);
  const runEdit = useWorkspace((s) => s.runEdit);
  const cancelEdit = useWorkspace((s) => s.cancelEdit);
  const startDict = useWorkspace((s) => s.startEditDictation);
  const stopDict = useWorkspace((s) => s.stopEditDictation);

  const inputRef = useRef<HTMLInputElement>(null);
  const recording = editRecState === "recording";
  const editing = editingFor !== null;

  useEffect(() => {
    if (!recording && !editing) inputRef.current?.focus();
  }, [recording, editing]);

  const submit = () => {
    const text = (editDraft + " " + editInterim).trim() || editDraft.trim();
    if (!text || disabled || editing) return;
    if (recording) stopDict();
    void runEdit(text);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="border-t border-rule bg-ink-deep/40">
      <div className="px-6 py-3 flex items-center gap-3">
        <button
          onClick={recording ? stopDict : startDict}
          disabled={disabled}
          aria-label={recording ? "停止口述" : "口述改稿指令"}
          className={cn(
            "h-9 w-9 shrink-0 rounded-full border flex items-center justify-center transition",
            recording
              ? "bg-bronze border-bronze text-ink-deep"
              : "bg-transparent border-bronze/60 text-bronze hover:bg-bronze hover:text-ink-deep",
            disabled && "opacity-40 cursor-not-allowed"
          )}
        >
          {recording ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        <div className="flex-1 relative">
          <input
            ref={inputRef}
            type="text"
            value={editDraft}
            onChange={(e) => setEditDraft(e.target.value)}
            onKeyDown={onKey}
            disabled={disabled || editing}
            placeholder={
              disabled
                ? "先生成正文,再来改稿"
                : recording
                  ? "请说出修改指令…"
                  : "口述或键入改稿指令,如「第三段改得温和点」"
            }
            className="w-full bg-transparent border-0 border-b border-rule/60 px-1 py-2 font-serif text-sm text-parchment placeholder:text-parchment-faint focus:outline-none focus:border-bronze disabled:opacity-50"
          />
          {editInterim && (
            <span className="pointer-events-none absolute left-1 top-2 font-serif text-sm text-parchment-faint italic">
              <span className="invisible">{editDraft}</span>
              {editDraft && " "}
              {editInterim}
            </span>
          )}
        </div>

        {editing ? (
          <Button variant="destructive" size="sm" onClick={cancelEdit}>
            <X className="w-3 h-3" /> 中止改稿
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={submit}
            disabled={disabled || (!editDraft.trim() && !editInterim.trim())}
          >
            <Send className="w-3 h-3" /> 改稿
          </Button>
        )}
      </div>
      {editError && (
        <div className="px-6 pb-2 font-mono text-[10px] uppercase tracking-[0.22em] text-destructive">
          {editError}
        </div>
      )}
    </div>
  );
}
