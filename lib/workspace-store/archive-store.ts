"use client";

import { create } from "zustand";

export type ArchiveDoc = {
  id: number;
  title: string;
  createdAt: string;
  chunks: number;
};

interface ArchiveState {
  // 状态
  archiveEnabled: boolean;
  archiveOpen: boolean;
  archiveDocs: ArchiveDoc[];
  archiveLoading: boolean;
  archiveError: string;

  // 方法
  setArchiveOpen: (v: boolean) => void;
  loadArchive: () => Promise<void>;
  uploadArchive: (
    payload: { title: string; text: string } | { file: File }
  ) => Promise<void>;
  deleteArchive: (id: number) => Promise<void>;
  resetArchive: () => void;
}

export const useArchiveStore = create<ArchiveState>((set, get) => ({
  archiveEnabled: false,
  archiveOpen: false,
  archiveDocs: [],
  archiveLoading: false,
  archiveError: "",

  setArchiveOpen: (v) => set({ archiveOpen: v }),

  loadArchive: async () => {
    set({ archiveLoading: true, archiveError: "" });
    try {
      const r = await fetch("/api/rag/list", { cache: "no-store" });
      const j = (await r.json()) as { enabled: boolean; docs: ArchiveDoc[] };
      set({
        archiveEnabled: j.enabled,
        archiveDocs: j.docs || [],
        archiveLoading: false,
      });
    } catch (err) {
      set({
        archiveLoading: false,
        archiveError: `档案载入失败 — ${(err as Error).message}`,
      });
    }
  },

  uploadArchive: async (payload) => {
    set({ archiveError: "" });
    try {
      let r: Response;
      if ("file" in payload) {
        const fd = new FormData();
        fd.append("file", payload.file);
        r = await fetch("/api/rag/upload", { method: "POST", body: fd });
      } else {
        r = await fetch("/api/rag/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || `上传失败 ${r.status}`);
      }
      await get().loadArchive();
    } catch (err) {
      set({ archiveError: `上传失败 — ${(err as Error).message}` });
    }
  },

  deleteArchive: async (id) => {
    set({ archiveError: "" });
    try {
      const r = await fetch("/api/rag/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!r.ok) throw new Error(`删除失败 ${r.status}`);
      set((s) => ({
        archiveDocs: s.archiveDocs.filter((d) => d.id !== id),
      }));
    } catch (err) {
      set({ archiveError: `删除失败 — ${(err as Error).message}` });
    }
  },

  resetArchive: () => {
    set({
      archiveEnabled: false,
      archiveOpen: false,
      archiveDocs: [],
      archiveLoading: false,
      archiveError: "",
    });
  },
}));
