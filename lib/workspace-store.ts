"use client";

import { create } from "zustand";
import { type TemplateId, generateTemplate } from "./templates";
import { startXunfeiAsr, type AsrHandle } from "./asr/xunfei-client";
import { estimateCost } from "./cost";

type RecState = "idle" | "recording" | "error";
type AsrEngine = "xunfei" | "browser" | null;

export type CitedDoc = { title: string; score: number };
export type ArchiveDoc = {
  id: number;
  title: string;
  createdAt: string;
  chunks: number;
};

type SR = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SREvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

type WindowWithSR = typeof window & {
  SpeechRecognition?: new () => SR;
  webkitSpeechRecognition?: new () => SR;
};

let recRef: SR | null = null;
let asrRef: AsrHandle | null = null;
let editRecRef: SR | null = null;
let editAsrRef: AsrHandle | null = null;
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;
let genAbort: AbortController | null = null;
let editAbort: AbortController | null = null;

const detectSupport = (): boolean | null => {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSR;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
};

interface WorkspaceState {
  recState: RecState;
  errorMsg: string;
  finalText: string;
  interimText: string;
  activeTab: TemplateId;
  outputs: Partial<Record<TemplateId, string>>;
  copied: boolean;
  supported: boolean | null;
  engine: AsrEngine;
  generating: TemplateId | null;
  source: "local" | "deepseek" | null;
  cited: Partial<Record<TemplateId, CitedDoc[]>>;

  metricsCost: number;
  metricsLatency: number | null;
  metricsRagChunks: number;

  outputHistory: Partial<Record<TemplateId, string[]>>;
  editingFor: TemplateId | null;
  editDraft: string;
  editInterim: string;
  editRecState: RecState;
  editError: string;

  archiveEnabled: boolean;
  archiveOpen: boolean;
  archiveDocs: ArchiveDoc[];
  archiveLoading: boolean;
  archiveError: string;

  initSupport: () => void;
  setFinalText: (v: string) => void;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  selectTab: (id: TemplateId) => void;
  regenerate: () => void;
  cancelGenerate: () => void;
  reset: () => void;
  copyOutput: () => Promise<void>;
  runEdit: (instruction: string) => Promise<void>;
  cancelEdit: () => void;
  undoEdit: () => void;
  setEditDraft: (v: string) => void;
  startEditDictation: () => Promise<void>;
  stopEditDictation: () => void;
  loadArchive: () => Promise<void>;
  uploadArchive: (
    payload: { title: string; text: string } | { file: File }
  ) => Promise<void>;
  deleteArchive: (id: number) => Promise<void>;
  setArchiveOpen: (v: boolean) => void;
}

const TRANSCRIPT = (s: WorkspaceState) =>
  s.finalText.trim() || (s.finalText + " " + s.interimText).trim();

export const useWorkspace = create<WorkspaceState>((set, get) => {
  const editStream = async (
    id: TemplateId,
    current: string,
    instruction: string
  ) => {
    if (editAbort) editAbort.abort();
    const ac = new AbortController();
    editAbort = ac;
    const history = get().outputHistory[id] || [];
    set((s) => ({
      editingFor: id,
      outputHistory: { ...s.outputHistory, [id]: [...history, current] },
      outputs: { ...s.outputs, [id]: "" },
      editError: "",
    }));
    try {
      const res = await fetch("/api/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: id, current, instruction }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) throw new Error(`改稿失败 ${res.status}`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let acc = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let bIdx;
        while ((bIdx = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, bIdx);
          buf = buf.slice(bIdx + 2);
          let event = "message";
          let data = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          if (!data) continue;
          try {
            const json = JSON.parse(data);
            if (event === "delta" && typeof json.text === "string") {
              acc += json.text;
              set((s) => ({ outputs: { ...s.outputs, [id]: acc } }));
            } else if (event === "source") {
              set({ source: json.source });
            } else if (event === "usage") {
              const inc = estimateCost({
                promptTokens: Number(json.promptTokens) || 0,
                outputTokens: Number(json.outputTokens) || 0,
              });
              set((s) => ({ metricsCost: s.metricsCost + inc }));
            } else if (event === "error") {
              throw new Error(String(json.message || "改稿异常"));
            }
          } catch (e) {
            if (event === "error") throw e;
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        // user cancelled — restore last snapshot
        const snap = (get().outputHistory[id] || []).slice(-1)[0];
        if (snap !== undefined) {
          set((s) => ({
            outputs: { ...s.outputs, [id]: snap },
            outputHistory: {
              ...s.outputHistory,
              [id]: (s.outputHistory[id] || []).slice(0, -1),
            },
          }));
        }
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        const snap = (get().outputHistory[id] || []).slice(-1)[0];
        set((s) => ({
          editError: `改稿异常 — ${msg}`,
          outputs: snap !== undefined
            ? { ...s.outputs, [id]: snap }
            : s.outputs,
          outputHistory: {
            ...s.outputHistory,
            [id]: (s.outputHistory[id] || []).slice(0, -1),
          },
        }));
      }
    } finally {
      if (editAbort === ac) editAbort = null;
      set((s) => ({
        editingFor: s.editingFor === id ? null : s.editingFor,
        editDraft: "",
        editInterim: "",
      }));
    }
  };

  const stream = async (id: TemplateId, transcript: string) => {
    if (!transcript) return;
    if (genAbort) genAbort.abort();
    const ac = new AbortController();
    genAbort = ac;
    const startedAt = performance.now();
    let firstTokenAt: number | null = null;
    set((s) => ({
      generating: id,
      outputs: { ...s.outputs, [id]: "" },
      cited: { ...s.cited, [id]: [] },
      source: null,
      errorMsg: "",
    }));
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template: id, transcript }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`生成失败 ${res.status}`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let acc = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let bIdx;
        while ((bIdx = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, bIdx);
          buf = buf.slice(bIdx + 2);
          let event = "message";
          let data = "";
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:")) data += line.slice(5).trim();
          }
          if (!data) continue;
          try {
            const json = JSON.parse(data);
            if (event === "delta" && typeof json.text === "string") {
              if (firstTokenAt === null) {
                firstTokenAt = performance.now();
                set({ metricsLatency: Math.round(firstTokenAt - startedAt) });
              }
              acc += json.text;
              set((s) => ({ outputs: { ...s.outputs, [id]: acc } }));
            } else if (event === "source") {
              set({ source: json.source });
            } else if (event === "context" && Array.isArray(json.docs)) {
              set((s) => ({
                cited: { ...s.cited, [id]: json.docs as CitedDoc[] },
                metricsRagChunks: (json.docs as CitedDoc[]).length,
              }));
            } else if (event === "usage") {
              const inc = estimateCost({
                promptTokens: Number(json.promptTokens) || 0,
                outputTokens: Number(json.outputTokens) || 0,
              });
              set((s) => ({ metricsCost: s.metricsCost + inc }));
            } else if (event === "error") {
              throw new Error(String(json.message || "生成异常"));
            }
          } catch (e) {
            if (event === "error") throw e;
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        // user cancelled — keep partial output
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        set((s) => ({
          errorMsg: `生成异常 — ${msg}`,
          outputs: s.outputs[id]?.length
            ? s.outputs
            : { ...s.outputs, [id]: generateTemplate(id, transcript) },
          source: "local",
        }));
      }
    } finally {
      if (genAbort === ac) genAbort = null;
      set((s) => ({ generating: s.generating === id ? null : s.generating }));
    }
  };

  return {
    recState: "idle",
    errorMsg: "",
    finalText: "",
    interimText: "",
    activeTab: "meeting",
    outputs: {},
    copied: false,
    supported: null,
    engine: null,
    generating: null,
    source: null,
    cited: {},
    outputHistory: {},
    editingFor: null,
    editDraft: "",
    editInterim: "",
    editRecState: "idle",
    editError: "",
    archiveEnabled: false,
    archiveOpen: false,
    archiveDocs: [],
    archiveLoading: false,
    archiveError: "",
    metricsCost: 0,
    metricsLatency: null,
    metricsRagChunks: 0,

    initSupport: () => {
      if (get().supported !== null) return;
      const browserOk = detectSupport();
      set({ supported: browserOk });
      void fetch("/api/asr/sign", { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { enabled?: boolean }) => {
          if (j?.enabled) set({ supported: true });
        })
        .catch(() => {});
    },

    setFinalText: (v) => set({ finalText: v }),

    startRecording: async () => {
      set({ errorMsg: "", outputs: {}, recState: "recording" });
      let finalAcc = get().finalText;

      const startBrowserFallback = (note?: string) => {
        const w = window as WindowWithSR;
        const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
        if (!Ctor) {
          set({
            errorMsg: "此浏览器不支持 Web Speech API,请用 Chrome/Edge 打开。",
            recState: "error",
          });
          return;
        }
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "zh-CN";
        rec.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const r = e.results[i];
            const t = r[0].transcript;
            if (r.isFinal) finalAcc += t;
            else interim += t;
          }
          set({ finalText: finalAcc, interimText: interim });
        };
        rec.onerror = (e) => {
          set({ errorMsg: `识别异常 — ${e.error}`, recState: "error" });
        };
        rec.onend = () => {
          set((s) => ({
            interimText: "",
            recState: s.recState === "recording" ? "idle" : s.recState,
          }));
        };
        recRef = rec;
        set({ engine: "browser", errorMsg: note ?? "" });
        rec.start();
      };

      let gotAny = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

      const handle = await startXunfeiAsr({
        onInterim: (t) => {
          gotAny = true;
          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          set({ interimText: t });
        },
        onFinal: (t) => {
          gotAny = true;
          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          finalAcc += t;
          set({ finalText: finalAcc, interimText: "" });
        },
        onError: (msg) => {
          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
          if (!gotAny) {
            asrRef?.abort();
            asrRef = null;
            startBrowserFallback(`讯飞失败 — 已切换浏览器识别 (${msg})`);
            return;
          }
          set({ errorMsg: msg, recState: "error" });
        },
        onEnd: () =>
          set((s) => ({
            interimText: "",
            recState: s.recState === "recording" ? "idle" : s.recState,
          })),
      });
      if (handle) {
        asrRef = handle;
        set({ engine: "xunfei" });
        fallbackTimer = setTimeout(() => {
          if (gotAny) return;
          asrRef?.abort();
          asrRef = null;
          startBrowserFallback("讯飞超时 — 已切换浏览器识别");
        }, 8000);
        return;
      }
      startBrowserFallback();
    },

    stopRecording: () => {
      if (asrRef) {
        asrRef.stop();
        asrRef = null;
      }
      recRef?.stop();
      set({ recState: "idle" });
    },

    selectTab: (id) => {
      const t = TRANSCRIPT(get());
      set({ activeTab: id, copied: false });
      if (get().outputs[id]) return;
      void stream(id, t);
    },

    regenerate: () => {
      const { activeTab } = get();
      const t = TRANSCRIPT(get());
      set({ copied: false });
      void stream(activeTab, t);
    },

    cancelGenerate: () => {
      genAbort?.abort();
    },

    reset: () => {
      genAbort?.abort();
      editAbort?.abort();
      asrRef?.abort();
      asrRef = null;
      editAsrRef?.abort();
      editAsrRef = null;
      recRef?.abort();
      editRecRef?.abort();
      editRecRef = null;
      set({
        recState: "idle",
        errorMsg: "",
        finalText: "",
        interimText: "",
        outputs: {},
        copied: false,
        generating: null,
        source: null,
        cited: {},
        outputHistory: {},
        editingFor: null,
        editDraft: "",
        editInterim: "",
        editRecState: "idle",
        editError: "",
        metricsCost: 0,
        metricsLatency: null,
        metricsRagChunks: 0,
      });
    },

    copyOutput: async () => {
      const { outputs, activeTab } = get();
      const text = outputs[activeTab];
      if (!text) return;
      await navigator.clipboard.writeText(text);
      set({ copied: true });
      if (copyResetTimer) clearTimeout(copyResetTimer);
      copyResetTimer = setTimeout(() => set({ copied: false }), 1600);
    },

    setEditDraft: (v) => set({ editDraft: v }),

    runEdit: async (instruction) => {
      const { activeTab, outputs } = get();
      const current = outputs[activeTab];
      if (!current || !instruction.trim()) return;
      await editStream(activeTab, current, instruction.trim());
    },

    cancelEdit: () => {
      editAbort?.abort();
    },

    undoEdit: () => {
      const { activeTab, outputHistory } = get();
      const stack = outputHistory[activeTab] || [];
      if (!stack.length) return;
      const prev = stack[stack.length - 1];
      set((s) => ({
        outputs: { ...s.outputs, [activeTab]: prev },
        outputHistory: {
          ...s.outputHistory,
          [activeTab]: stack.slice(0, -1),
        },
        copied: false,
      }));
    },

    startEditDictation: async () => {
      set({ editError: "", editRecState: "recording" });
      let acc = get().editDraft;
      const handle = await startXunfeiAsr({
        onInterim: (t) => set({ editInterim: t }),
        onFinal: (t) => {
          acc += t;
          set({ editDraft: acc, editInterim: "" });
        },
        onError: (msg) => set({ editError: msg, editRecState: "error" }),
        onEnd: () =>
          set((s) => ({
            editInterim: "",
            editRecState:
              s.editRecState === "recording" ? "idle" : s.editRecState,
          })),
      });
      if (handle) {
        editAsrRef = handle;
        return;
      }
      const w = window as WindowWithSR;
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Ctor) {
        set({
          editError: "此浏览器不支持 Web Speech API",
          editRecState: "error",
        });
        return;
      }
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "zh-CN";
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          const t = r[0].transcript;
          if (r.isFinal) acc += t;
          else interim += t;
        }
        set({ editDraft: acc, editInterim: interim });
      };
      rec.onerror = (e) =>
        set({ editError: `识别异常 — ${e.error}`, editRecState: "error" });
      rec.onend = () =>
        set((s) => ({
          editInterim: "",
          editRecState:
            s.editRecState === "recording" ? "idle" : s.editRecState,
        }));
      editRecRef = rec;
      rec.start();
    },

    stopEditDictation: () => {
      if (editAsrRef) {
        editAsrRef.stop();
        editAsrRef = null;
      }
      editRecRef?.stop();
      editRecRef = null;
      set({ editRecState: "idle" });
    },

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
  };
});

export const selectFullTranscript = TRANSCRIPT;
