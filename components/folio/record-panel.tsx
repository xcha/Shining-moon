"use client";

import { Mic, Square, RotateCcw, Save, Info } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace-store";

export function RecordPanel() {
  const recState = useWorkspace((s) => s.recState);
  const supported = useWorkspace((s) => s.supported);
  const finalText = useWorkspace((s) => s.finalText);
  const interimText = useWorkspace((s) => s.interimText);
  const errorMsg = useWorkspace((s) => s.errorMsg);
  const startRecording = useWorkspace((s) => s.startRecording);
  const stopRecording = useWorkspace((s) => s.stopRecording);
  const reset = useWorkspace((s) => s.reset);
  const setFinalText = useWorkspace((s) => s.setFinalText);
  const uploadArchive = useWorkspace((s) => s.uploadArchive);
  const setArchiveOpen = useWorkspace((s) => s.setArchiveOpen);

  const recording = recState === "recording";
  const hasTranscript = finalText.trim().length > 0;

  const saveToArchive = async () => {
    if (!hasTranscript) return;
    const today = new Date();
    const title = `语音转录 - ${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await uploadArchive({ title, text: finalText });
    setArchiveOpen(true);
  };

  return (
    <section className="mt-12 grid lg:grid-cols-[260px_1fr] gap-10 items-start">
      <div className="flex flex-col items-center lg:items-start gap-5">
        <div className="relative">
          {recording && (
            <span className="absolute inset-0 -m-3 rounded-full border border-bronze halo-pulse" />
          )}
          <button
            onClick={recording ? stopRecording : startRecording}
            disabled={supported === false}
            aria-label={recording ? "停止录音" : "开始录音"}
            className={cn(
              "relative h-24 w-24 rounded-full border transition-all flex items-center justify-center",
              recording
                ? "bg-bronze border-bronze text-ink-deep shadow-[0_0_40px_-8px_var(--bronze-glow)]"
                : "bg-transparent border-bronze/70 text-bronze hover:bg-bronze hover:text-ink-deep",
              supported === false && "opacity-40 cursor-not-allowed",
            )}
          >
            {recording ? (
              <Square className="w-6 h-6 fill-current" />
            ) : (
              <Mic className="w-7 h-7" />
            )}
          </button>
        </div>

        {/* 系统音频提示 */}
        <div className="text-[11px] text-parchment-faint leading-relaxed max-w-[220px] text-center lg:text-left border border-parchment-faint/20 rounded p-3">
          <Info className="w-3 h-3 inline mr-1 mb-0.5" /> 
          <span className="font-medium text-bronze/80">录制系统音频：</span>
          <br />
          在 Windows 中启用"立体声混音"，将其设为默认麦克风，然后点击录音
        </div>

        <div className="font-mono text-[12px] uppercase tracking-[0.28em] text-parchment-faint text-center lg:text-left">
          {recording ? "Recording · 中文输入中" : "开始录音"}
        </div>
        <button
          onClick={reset}
          className="font-mono text-[12px] uppercase tracking-[0.28em] text-parchment-faint hover:text-bronze inline-flex items-center gap-2 transition"
        >
          <RotateCcw className="w-4 h-4" /> 清除文档
        </button>
      </div>

      <div className="flex flex-col gap-3">
        <div className="border border-rule bg-ink-soft/30 relative">
          <div className="absolute -top-2.5 left-6 px-2 bg-ink font-mono text-[12px] uppercase tracking-[0.32em] text-parchment-faint">
            转录{" "}
          </div>

          <div className="p-6 min-h-[180px] font-serif text-[17px] leading-[2] text-parchment">
            {finalText && <span>{finalText}</span>}
            {interimText && (
              <span className="text-parchment-faint italic">{interimText}</span>
            )}
            {!finalText && !interimText && (
              <span className="text-parchment-faint italic">
                点击左侧按钮开始录音
              </span>
            )}
          </div>

          {errorMsg && (
            <div className="border-t border-destructive/40 px-6 py-3 font-mono text-sm uppercase tracking-[0.2em] text-destructive">
              ⌘ {errorMsg}
            </div>
          )}

          <div className="border-t border-rule">
            <Textarea
              value={finalText}
              onChange={(e) => setFinalText(e.target.value)}
              placeholder="在这里输入文字"
              className="border-0 bg-transparent min-h-[88px] focus:border-0"
              rows={3}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={saveToArchive}
            disabled={!hasTranscript}
          >
            <Save className="w-4 h-4" /> 保存到文档库
          </Button>
        </div>
      </div>
    </section>
  );
}
