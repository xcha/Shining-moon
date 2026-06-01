"use client";

import { create } from "zustand";
import { type TemplateId } from "../templates";
import { startXunfeiAsr, type AsrHandle } from "../asr/xunfei-client";
import { estimateCost } from "../cost";

type RecState = "idle" | "recording" | "error";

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

// 封装 ref 在 store 内部
let editRecRef: SR | null = null;
let editAsrRef: AsrHandle | null = null;
let editAbort: AbortController | null = null;

interface EditingState {
  // 状态
  editingFor: TemplateId | null;
  editDraft: string;
  editInterim: string;
  editRecState: RecState;
  editError: string;
  outputHistory: Partial<Record<TemplateId, string[]>>;

  // 方法
  setEditDraft: (v: string) => void;
  runEdit: (id: TemplateId, current: string, instruction: string) => Promise<void>;
  cancelEdit: () => void;
  undoEdit: (id: TemplateId) => void;
  startEditDictation: () => Promise<void>;
  stopEditDictation: () => void;
  resetEditing: () => void;
}

export const useEditingStore = create<EditingState>((set, get) => ({
  editingFor: null,
  editDraft: "",
  editInterim: "",
  editRecState: "idle",
  editError: "",
  outputHistory: {},

  setEditDraft: (v) => set({ editDraft: v }),

  runEdit: async (id, current, instruction) => {
    if (editAbort) editAbort.abort();
    const ac = new AbortController();
    editAbort = ac;
    const history = get().outputHistory[id] || [];
    
    set((s) => ({
      editingFor: id,
      outputHistory: { ...s.outputHistory, [id]: [...history, current] },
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
              // 注意：这里需要外部传入回调来更新 outputs
              // 为了保持解耦，我们只管理编辑状态
            } else if (event === "usage") {
              const inc = estimateCost({
                promptTokens: Number(json.promptTokens) || 0,
                outputTokens: Number(json.outputTokens) || 0,
              });
              // 同样需要外部处理成本累加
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
  },

  cancelEdit: () => {
    editAbort?.abort();
  },

  undoEdit: (id) => {
    const stack = get().outputHistory[id] || [];
    if (!stack.length) return;
    const prev = stack[stack.length - 1];
    set((s) => ({
      outputHistory: {
        ...s.outputHistory,
        [id]: stack.slice(0, -1),
      },
    }));
    // 返回前一个版本供外部使用
    return prev;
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
          editRecState: s.editRecState === "recording" ? "idle" : s.editRecState,
        })),
    });
    
    if (handle) {
      editAsrRef = handle;
      return;
    }
    
    // 降级到浏览器 API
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
        editRecState: s.editRecState === "recording" ? "idle" : s.editRecState,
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

  resetEditing: () => {
    editAbort?.abort();
    editAsrRef?.abort();
    editAsrRef = null;
    editRecRef?.abort();
    editRecRef = null;
    set({
      editingFor: null,
      editDraft: "",
      editInterim: "",
      editRecState: "idle",
      editError: "",
      outputHistory: {},
    });
  },
}));
