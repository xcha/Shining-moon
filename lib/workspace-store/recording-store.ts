"use client";

import { create } from "zustand";
import { startXunfeiAsr, type AsrHandle } from "../asr/xunfei-client";
import { applyTermLocks, loadTermLocks, type TermLock } from "../term-lock";

type RecState = "idle" | "recording" | "error";
type AsrEngine = "xunfei" | "browser" | null;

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

const detectSupport = (): boolean | null => {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSR;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
};

// 全局 ref 封装在 store 内部
let recRef: SR | null = null;
let asrRef: AsrHandle | null = null;

interface RecordingState {
  // 状态
  recState: RecState;
  errorMsg: string;
  finalText: string;
  interimText: string;
  supported: boolean | null;
  engine: AsrEngine;
  termLocks: TermLock[];

  // 方法
  initSupport: () => void;
  setFinalText: (v: string) => void;
  startRecording: (onTranscriptChange?: (text: string) => void) => Promise<void>;
  stopRecording: () => { finalText: string; interimText: string };
  resetRecording: () => void;
}

export const useRecordingStore = create<RecordingState>((set, get) => ({
  recState: "idle",
  errorMsg: "",
  finalText: "",
  interimText: "",
  supported: null,
  engine: null,
  termLocks: [],

  initSupport: () => {
    if (get().supported !== null) return;
    const browserOk = detectSupport();
    set({ supported: browserOk, termLocks: loadTermLocks() });
    void fetch("/api/asr/sign", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { enabled?: boolean }) => {
        if (j?.enabled) set({ supported: true });
      })
      .catch(() => {});
  },

  setFinalText: (v) => set({ finalText: v }),

  startRecording: async (onTranscriptChange) => {
    set({ errorMsg: "", recState: "recording" });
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
          if (r.isFinal) finalAcc += applyTermLocks(t, get().termLocks);
          else interim += t;
        }
        set({ finalText: finalAcc, interimText: interim });
        onTranscriptChange?.(finalAcc + interim);
      };
      rec.onerror = (e) => {
        set({ errorMsg: `识别异常 — ${e.error}`, recState: "error" });
      };
      rec.onend = () => {
        if (get().recState === "recording") {
          try { rec.start(); } catch { /* 重启失败则结束 */ }
        } else {
          set({ interimText: "" });
        }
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
        onTranscriptChange?.(finalAcc + t);
      },
      onFinal: (t) => {
        gotAny = true;
        if (fallbackTimer) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        const locked = applyTermLocks(t, get().termLocks);
        finalAcc += locked;
        set({ finalText: finalAcc, interimText: "" });
        onTranscriptChange?.(finalAcc);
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
    const state = get();
    set({ recState: "idle" });
    return { finalText: state.finalText, interimText: state.interimText };
  },

  resetRecording: () => {
    asrRef?.abort();
    asrRef = null;
    recRef?.abort();
    recRef = null;
    set({
      recState: "idle",
      errorMsg: "",
      finalText: "",
      interimText: "",
      engine: null,
    });
  },
}));
