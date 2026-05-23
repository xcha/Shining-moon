"use client";

import { create } from "zustand";
import { type TemplateId, generateTemplate } from "./templates";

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

let recRef: SR | null = null;
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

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

  initSupport: () => void;
  setFinalText: (v: string) => void;
  startRecording: () => void;
  stopRecording: () => void;
  selectTab: (id: TemplateId) => void;
  regenerate: () => void;
  reset: () => void;
  copyOutput: () => Promise<void>;
}

export const useWorkspace = create<WorkspaceState>((set, get) => ({
  recState: "idle",
  errorMsg: "",
  finalText: "",
  interimText: "",
  activeTab: "meeting",
  outputs: {},
  copied: false,
  supported: null,

  initSupport: () => {
    if (get().supported !== null) return;
    set({ supported: detectSupport() });
  },

  setFinalText: (v) => set({ finalText: v }),

  startRecording: () => {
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
    let finalAcc = get().finalText;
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
    set({ errorMsg: "", outputs: {}, recState: "recording" });
    rec.start();
  },

  stopRecording: () => {
    recRef?.stop();
    set({ recState: "idle" });
  },

  selectTab: (id) => {
    const { outputs, finalText, interimText } = get();
    const transcript = finalText.trim() || (finalText + " " + interimText).trim();
    set({ activeTab: id, copied: false });
    if (outputs[id]) return;
    const out = generateTemplate(id, transcript);
    set((s) => ({ outputs: { ...s.outputs, [id]: out } }));
  },

  regenerate: () => {
    const { activeTab, finalText, interimText } = get();
    const transcript = finalText.trim() || (finalText + " " + interimText).trim();
    const out = generateTemplate(activeTab, transcript);
    set((s) => ({ outputs: { ...s.outputs, [activeTab]: out }, copied: false }));
  },

  reset: () => {
    recRef?.abort();
    set({
      recState: "idle",
      errorMsg: "",
      finalText: "",
      interimText: "",
      outputs: {},
      copied: false,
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
}));

export const selectFullTranscript = (s: WorkspaceState) =>
  (s.finalText + " " + s.interimText).trim();
