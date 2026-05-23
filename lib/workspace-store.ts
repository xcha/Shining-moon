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
let genAbort: AbortController | null = null;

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
  generating: TemplateId | null;
  source: "local" | "deepseek" | null;

  initSupport: () => void;
  setFinalText: (v: string) => void;
  startRecording: () => void;
  stopRecording: () => void;
  selectTab: (id: TemplateId) => void;
  regenerate: () => void;
  cancelGenerate: () => void;
  reset: () => void;
  copyOutput: () => Promise<void>;
}

const TRANSCRIPT = (s: WorkspaceState) =>
  s.finalText.trim() || (s.finalText + " " + s.interimText).trim();

export const useWorkspace = create<WorkspaceState>((set, get) => {
  const stream = async (id: TemplateId, transcript: string) => {
    if (!transcript) return;
    if (genAbort) genAbort.abort();
    const ac = new AbortController();
    genAbort = ac;
    set((s) => ({
      generating: id,
      outputs: { ...s.outputs, [id]: "" },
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
              acc += json.text;
              set((s) => ({ outputs: { ...s.outputs, [id]: acc } }));
            } else if (event === "source") {
              set({ source: json.source });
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
    generating: null,
    source: null,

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
      recRef?.abort();
      set({
        recState: "idle",
        errorMsg: "",
        finalText: "",
        interimText: "",
        outputs: {},
        copied: false,
        generating: null,
        source: null,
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
  };
});

export const selectFullTranscript = TRANSCRIPT;
