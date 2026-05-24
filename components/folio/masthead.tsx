"use client";

import Link from "next/link";
import { BookMarked, Lock } from "lucide-react";
import { useWorkspace } from "@/lib/workspace-store";

export function FolioMasthead({
  dateStamp,
  supported,
  recording,
}: {
  dateStamp: string;
  supported: boolean | null;
  recording: boolean;
}) {
  const setArchiveOpen = useWorkspace((s) => s.setArchiveOpen);
  const setTermLocksOpen = useWorkspace((s) => s.setTermLocksOpen);
  const lockCount = useWorkspace((s) => s.termLocks.length);
  return (
    <header className="border-y border-rule">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 py-4">
        <div className="font-mono text-[12px] uppercase tracking-[0.36em] text-parchment-faint">
          {dateStamp}
        </div>
        <div className="text-center">
          <span className="font-display text-2xl tracking-tight">
            <span className="italic text-parchment">Shining</span>
            <span className="text-bronze">·</span>
            <span className="text-parchment">moon</span>
          </span>
        </div>
        <div className="font-mono text-[12px] uppercase tracking-[0.36em] text-right flex items-center justify-end gap-4">
          {supported === false ? (
            <span className="text-destructive">UNSUPPORTED · USE CHROME</span>
          ) : recording ? (
            <span className="inline-flex items-center gap-2 text-bronze">
              <span className="w-2 h-2 bg-bronze ink-blink" /> ON RECORD
            </span>
          ) : (
            <span className="text-parchment-faint">VOL. 01 · ED. α</span>
          )}
          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 text-parchment-muted hover:text-bronze transition-colors"
          >
            关于
          </Link>
          <button
            onClick={() => setTermLocksOpen(true)}
            className="inline-flex items-center gap-1.5 text-parchment-muted hover:text-bronze transition-colors"
            aria-label="打开词库"
          >
            <Lock className="w-3 h-3" /> 词库 · {lockCount}
          </button>
          <button
            onClick={() => setArchiveOpen(true)}
            className="inline-flex items-center gap-1.5 text-parchment-muted hover:text-bronze transition-colors"
            aria-label="打开档案库"
          >
            <BookMarked className="w-4 h-4" /> 文档库
          </button>
        </div>
      </div>

      <div className="border-t border-rule pt-12 pb-10 text-center">
        <h1
          className="font-display text-parchment leading-[0.95]"
          style={{
            fontSize: "clamp(56px, 9vw, 132px)",
            fontVariationSettings: '"opsz" 144',
          }}
        >
          <span className="italic font-light">Shining</span>
          <span className="text-bronze">·</span>
          <span className="font-medium">moon</span>
        </h1>
        <p className="mt-6 font-serif text-parchment-muted text-base tracking-[0.4em]">
          说 一 句 话 · 落 成 五 体 文 章
        </p>
        <div className="mt-8 mx-auto h-px w-72 rule-center" />
      </div>
    </header>
  );
}
