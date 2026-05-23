"use client";

import { useEffect, useState } from "react";
import { X, Upload, FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/lib/workspace-store";

export function ArchivePanel() {
  const open = useWorkspace((s) => s.archiveOpen);
  const setOpen = useWorkspace((s) => s.setArchiveOpen);
  const enabled = useWorkspace((s) => s.archiveEnabled);
  const docs = useWorkspace((s) => s.archiveDocs);
  const loading = useWorkspace((s) => s.archiveLoading);
  const errorMsg = useWorkspace((s) => s.archiveError);
  const loadArchive = useWorkspace((s) => s.loadArchive);
  const uploadArchive = useWorkspace((s) => s.uploadArchive);
  const deleteArchive = useWorkspace((s) => s.deleteArchive);

  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) void loadArchive();
  }, [open, loadArchive]);

  if (!open) return null;

  const onUploadText = async () => {
    if (!text.trim()) return;
    setBusy(true);
    await uploadArchive({ title: title.trim() || "未命名片段", text });
    setBusy(false);
    setTitle("");
    setText("");
  };

  const onUploadFile = async (f: File) => {
    setBusy(true);
    await uploadArchive({ file: f });
    setBusy(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-ink-deep/80 backdrop-blur-sm flex items-start justify-center pt-24 px-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-3xl border border-rule bg-ink relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute -top-2.5 left-6 px-2 bg-ink font-mono text-[12px] uppercase tracking-[0.32em] text-bronze">
          Archivum · 文档库
        </div>
        <button
          aria-label="关闭"
          onClick={() => setOpen(false)}
          className="absolute top-3 right-3 text-parchment-faint hover:text-bronze"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-8 pt-8 pb-6 border-b border-rule">
          <h2 className="font-display text-2xl text-parchment italic font-light">
            存入参考资料
          </h2>
          <p className="mt-1 font-serif text-sm text-parchment-faint">
            上传的文档将被切分、向量化,生成时自动检索相关片段注入上下文。
          </p>

          {!enabled && (
            <p className="mt-3 font-mono text-[12px] uppercase tracking-[0.28em] text-destructive">
              RAG 未配置 · 请在 .env.local 设置 DATABASE_URL 与 VOYAGE_API_KEY
            </p>
          )}

          <div className="mt-5 grid gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="文档标题(可留空)"
              disabled={!enabled || busy}
              className="border border-rule bg-transparent px-3 py-2 font-serif text-base text-parchment placeholder:text-parchment-faint focus:outline-none focus:border-bronze"
            />
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="粘贴一段参考文本…"
              disabled={!enabled || busy}
              rows={6}
            />
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                onClick={onUploadText}
                disabled={!enabled || busy || !text.trim()}
              >
                <Upload className="w-4 h-4" /> 入库
              </Button>
              <label
                className={
                  "inline-flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.22em] text-parchment-muted " +
                  (enabled && !busy
                    ? "cursor-pointer hover:text-bronze"
                    : "opacity-40 cursor-not-allowed")
                }
              >
                <FileText className="w-4 h-4" /> 或上传 .txt / .md
                <input
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  className="hidden"
                  disabled={!enabled || busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onUploadFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {errorMsg && (
              <p className="font-mono text-[12px] uppercase tracking-[0.22em] text-destructive">
                {errorMsg}
              </p>
            )}
          </div>
        </div>

        <div className="px-8 py-6 max-h-[40vh] overflow-y-auto">
          <div className="font-mono text-[12px] uppercase tracking-[0.32em] text-parchment-faint mb-3">
            已收 · {docs.length} 卷
          </div>
          {loading ? (
            <p className="font-serif text-sm text-parchment-faint italic">载入中…</p>
          ) : docs.length === 0 ? (
            <p className="font-serif text-sm text-parchment-faint italic">
              {enabled ? "尚无入库文档。" : "RAG 未启用。"}
            </p>
          ) : (
            <ul className="grid gap-2">
              {docs.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between gap-4 border border-rule/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-serif text-sm text-parchment truncate">
                      {d.title}
                    </div>
                    <div className="font-mono text-[11px] uppercase tracking-[0.28em] text-parchment-faint mt-0.5">
                      {d.chunks} 段 · {new Date(d.createdAt).toLocaleString("zh-CN")}
                    </div>
                  </div>
                  <button
                    onClick={() => void deleteArchive(d.id)}
                    aria-label="删除"
                    className="text-parchment-faint hover:text-destructive"
                  >
                    <Trash2 className="w-4.5 h-4.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
