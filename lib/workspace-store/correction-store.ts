"use client";

import { create } from "zustand";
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
let correctRecRef: SR | null = null;
let correctAsrRef: AsrHandle | null = null;
let correctAbort: AbortController | null = null;

interface CorrectionState {
  // 状态
  correcting: boolean;
  correctError: string;
  correctDraft: string;
  correctInterim: string;
  correctRecState: RecState;
  transcriptHistory: string[];

  // 方法
  setCorrectDraft: (v: string) => void;
  correctTranscript: (
    text: string,
    instruction: string,
    onSuccess: (corrected: string) => void
  ) => Promise<void>;
  undoCorrection: () => string | undefined;
  startCorrectDictation: () => Promise<void>;
  stopCorrectDictation: () => void;
  resetCorrection: () => void;
}

export const useCorrectionStore = create<CorrectionState>((set, get) => ({
  correcting: false,
  correctError: "",
  correctDraft: "",
  correctInterim: "",
  correctRecState: "idle",
  transcriptHistory: [],

  setCorrectDraft: (v) => set({ correctDraft: v }),

  correctTranscript: async (text, instruction, onSuccess) => {
    const cmd = instruction.trim();
    if (!text || !cmd) return;
    
    correctAbort?.abort();
    const ac = new AbortController();
    correctAbort = ac;
    
    set((s) => ({
      correcting: true,
      correctError: "",
      transcriptHistory: [...s.transcriptHistory, text],
    }));
    
    try {
      const r = await fetch("/api/correct-transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: text, instruction: cmd }),
        signal: ac.signal,
      });
      if (!r.ok) throw new Error(`改正失败 ${r.status}`);
      
      const j = (await r.json()) as { 
        transcript: string; 
        usage?: { promptTokens: number; outputTokens: number } 
      };
      
      if (typeof j.transcript !== "string" || !j.transcript.trim()) {
        throw new Error("改正返回为空");
      }
      
      onSuccess(j.transcript);
      
      if (j.usage) {
        const inc = estimateCost({
          promptTokens: Number(j.usage.promptTokens) || 0,
          outputTokens: Number(j.usage.outputTokens) || 0,
        });
        // 成本累交由外部处理
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        set((s) => ({
          transcriptHistory: s.transcriptHistory.slice(0, -1),
        }));
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        set({
          correctError: `改正异常 — ${msg}`,
          transcriptHistory: get().transcriptHistory.slice(0, -1),
        });
      }
    } finally {
      if (correctAbort === ac) correctAbort = null;
      set({ correcting: false });
    }
  },

  undoCorrection: () => {
    const stack = get().transcriptHistory;
    if (!stack.length) return undefined;
    const prev = stack[stack.length - 1];
    set((s) => ({
      transcriptHistory: stack.slice(0, -1),
    }));
    return prev;
  },

  startCorrectDictation: async () => {
    set({ correctError: "", correctRecState: "recording" });
    let acc = get().correctDraft;
    
    const handle = await startXunfeiAsr({
      onInterim: (t) => set({ correctInterim: t }),
      onFinal: (t) => {
        acc += t;
        set({ correctDraft: acc, correctInterim: "" });
      },
      onError: (msg) => set({ correctError: msg, correctRecState: "error" }),
      onEnd: () =>
        set((s) => ({
          correctInterim: "",
          correctRecState: s.correctRecState === "recording" ? "idle" : s.correctRecState,
        })),
    });
    
    if (handle) {
      correctAsrRef = handle;
      return;
    }
    
    // 降级到浏览器 API
    const w = window as WindowWithSR;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      set({
        correctError: "此浏览器不支持 Web Speech API",
        correctRecState: "error",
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
      set({ correctDraft: acc, correctInterim: interim });
    };
    rec.onerror = (e) =>
      set({ correctError: `识别异常 — ${e.error}`, correctRecState: "error" });
    rec.onend = () =>
      set((s) => ({
        correctInterim: "",
        correctRecState: s.correctRecState === "recording" ? "idle" : s.correctRecState,
      }));
    correctRecRef = rec;
    rec.start();
  },

  stopCorrectDictation: () => {
    if (correctAsrRef) {
      correctAsrRef.stop();
      correctAsrRef = null;
    }
    correctRecRef?.stop();
    correctRecRef = null;
    set({ correctRecState: "idle" });
  },

  resetCorrection: () => {
    correctAbort?.abort();
    correctAsrRef?.abort();
    correctAsrRef = null;
    correctRecRef?.abort();
    correctRecRef = null;
    set({
      correcting: false,
      correctError: "",
      correctDraft: "",
      correctInterim: "",
      correctRecState: "idle",
      transcriptHistory: [],
    });
  },
}));
