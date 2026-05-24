"use client";

import { useState } from "react";
import { X, Plus, Trash2, RotateCcw, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/lib/workspace-store";

export function TermLockPanel() {
  const open = useWorkspace((s) => s.termLocksOpen);
  const setOpen = useWorkspace((s) => s.setTermLocksOpen);
  const locks = useWorkspace((s) => s.termLocks);
  const add = useWorkspace((s) => s.addTermLock);
  const update = useWorkspace((s) => s.updateTermLock);
  const remove = useWorkspace((s) => s.removeTermLock);
  const reset = useWorkspace((s) => s.resetTermLocks);
  const applyNow = useWorkspace((s) => s.applyTermLocksNow);
  const finalText = useWorkspace((s) => s.finalText);

  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");

  if (!open) return null;

  const onAdd = () => {
    const f = draftFrom.trim();
    const t = draftTo.trim();
    if (!f || !t) return;
    add({ from: f, to: t });
    setDraftFrom("");
    setDraftTo("");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink-deep/80 backdrop-blur-sm flex items-start justify-center pt-24 px-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="relative w-full max-w-[640px] max-h-[80vh] overflow-y-auto bg-ink border border-rule"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 px-6 py-4 bg-ink border-b border-rule flex items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.32em] text-bronze">
              § Lexicon · 个人词库 · 术语锁
            </div>
            <h2 className="mt-1 font-display text-2xl text-parchment">
              <span className="italic font-light">Verba</span> propria
            </h2>
            <p className="mt-1 font-serif text-xs text-parchment-faint">
              讯飞和 Web Speech 都会把公司名、人名听错。这里登记你的专有词,转写时强替换,本地存储不上传。
            </p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="text-parchment-faint hover:text-bronze"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="px-6 py-5 border-b border-rule">
          <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint mb-2">
            添加新词条 · 多个变体用 / 分隔
          </div>
          <div className="flex flex-col md:flex-row items-stretch gap-2">
            <input
              type="text"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
              placeholder="听错的词 · 月光烤鸡/月光烧鸡"
              className="flex-1 bg-transparent border border-rule px-3 py-2 font-serif text-sm text-parchment placeholder:text-parchment-faint focus:outline-none focus:border-bronze"
            />
            <span className="self-center text-bronze font-mono text-sm hidden md:inline">
              →
            </span>
            <input
              type="text"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onAdd();
                }
              }}
              placeholder="正确的词 · 月光科技"
              className="flex-1 bg-transparent border border-rule px-3 py-2 font-serif text-sm text-parchment placeholder:text-parchment-faint focus:outline-none focus:border-bronze"
            />
            <Button
              size="sm"
              onClick={onAdd}
              disabled={!draftFrom.trim() || !draftTo.trim()}
            >
              <Plus className="w-3 h-3" /> 加入
            </Button>
          </div>
        </div>

        <div className="px-6 py-4">
          {locks.length === 0 ? (
            <p className="font-serif text-sm text-parchment-faint italic py-6 text-center">
              空架。先加几条上去。
            </p>
          ) : (
            <ul className="space-y-2">
              {locks.map((lock, idx) => (
                <li
                  key={idx}
                  className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2 border border-rule px-3 py-2"
                >
                  <input
                    type="text"
                    value={lock.from}
                    onChange={(e) =>
                      update(idx, { ...lock, from: e.target.value })
                    }
                    className="bg-transparent border-0 border-b border-rule/40 px-1 py-0.5 font-serif text-sm text-parchment-muted focus:outline-none focus:border-bronze"
                  />
                  <span className="text-bronze font-mono text-xs">→</span>
                  <input
                    type="text"
                    value={lock.to}
                    onChange={(e) =>
                      update(idx, { ...lock, to: e.target.value })
                    }
                    className="bg-transparent border-0 border-b border-rule/40 px-1 py-0.5 font-serif text-sm text-parchment focus:outline-none focus:border-bronze"
                  />
                  <button
                    onClick={() => remove(idx)}
                    aria-label={`删除 ${lock.from}`}
                    className="h-7 w-7 flex items-center justify-center text-parchment-faint hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="sticky bottom-0 px-6 py-3 bg-ink border-t border-rule flex items-center justify-between gap-2">
          <button
            onClick={reset}
            className="font-mono text-[10px] uppercase tracking-[0.28em] text-parchment-faint hover:text-bronze inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3 h-3" /> 恢复默认
          </button>
          <Button
            size="sm"
            onClick={applyNow}
            disabled={!finalText.trim()}
          >
            <Wand2 className="w-3 h-3" /> 立即套用到当前转写
          </Button>
        </footer>
      </div>
    </div>
  );
}
