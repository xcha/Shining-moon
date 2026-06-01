"use client";

import { create } from "zustand";
import { type TemplateId, TEMPLATES, generateTemplate } from "../templates";
import { estimateCost } from "../cost";
import { splitInstruction } from "../instruction-split";

export type CitedDoc = { title: string; score: number };

interface GenerationState {
  // 状态
  activeTab: TemplateId;
  outputs: Partial<Record<TemplateId, string>>;
  generating: TemplateId[];
  source: "local" | "deepseek" | null;
  cited: Partial<Record<TemplateId, CitedDoc[]>>;
  errorMsg: string;
  copied: boolean;
  
  metricsCost: number;
  metricsLatency: number | null;
  metricsRagChunks: number;

  candidatesOpen: boolean;
  candidateGuess: TemplateId | null;
  detectedInstruction: string | null;

  // 方法
  setActiveTab: (id: TemplateId) => void;
  stream: (id: TemplateId, transcript: string) => Promise<void>;
  selectTab: (id: TemplateId, transcript: string) => void;
  pickCandidate: (id: TemplateId) => void;
  dismissCandidates: () => void;
  regenerate: (transcript: string) => void;
  cancelGenerate: () => void;
  copyOutput: () => Promise<void>;
  setOutputs: (outputs: Partial<Record<TemplateId, string>>) => void;
  resetGeneration: () => void;
  setDetectedInstruction: (instruction: string | null) => void;
  dismissDetectedInstruction: () => void;
  applyDetectedInstruction: (onApply: (text: string) => void) => void;
}

const genAborts = new Map<TemplateId, AbortController>();
let copyResetTimer: ReturnType<typeof setTimeout> | null = null;

export const useGenerationStore = create<GenerationState>((set, get) => ({
  activeTab: "meeting",
  outputs: {},
  generating: [],
  source: null,
  cited: {},
  errorMsg: "",
  copied: false,
  metricsCost: 0,
  metricsLatency: null,
  metricsRagChunks: 0,
  candidatesOpen: false,
  candidateGuess: null,
  detectedInstruction: null,

  setActiveTab: (id) => set({ activeTab: id }),

  stream: async (id, transcript) => {
    if (!transcript) return;
    genAborts.get(id)?.abort();
    const ac = new AbortController();
    genAborts.set(id, ac);
    const startedAt = performance.now();
    let firstTokenAt: number | null = null;
    
    set((s) => ({
      generating: s.generating.includes(id) ? s.generating : [...s.generating, id],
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
      genAborts.delete(id);
      set((s) => ({ generating: s.generating.filter((x) => x !== id) }));
    }
  },

  selectTab: (id, transcript) => {
    set({ activeTab: id, copied: false });
    if (get().outputs[id] !== undefined) return;
    void get().stream(id, transcript);
  },

  pickCandidate: (id) => {
    genAborts.forEach((ac, key) => {
      if (key !== id) ac.abort();
    });
    set({ activeTab: id, candidatesOpen: false, copied: false });
  },

  dismissCandidates: () => {
    genAborts.forEach((ac) => ac.abort());
    genAborts.clear();
    set({ candidatesOpen: false });
  },

  regenerate: (transcript) => {
    const { activeTab } = get();
    set({ copied: false });
    void get().stream(activeTab, transcript);
  },

  cancelGenerate: () => {
    genAborts.forEach((ac) => ac.abort());
    genAborts.clear();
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

  setOutputs: (outputs) => set({ outputs }),

  resetGeneration: () => {
    genAborts.forEach((ac) => ac.abort());
    genAborts.clear();
    set({
      outputs: {},
      copied: false,
      generating: [],
      source: null,
      cited: {},
      metricsCost: 0,
      metricsLatency: null,
      metricsRagChunks: 0,
      candidatesOpen: false,
      candidateGuess: null,
      detectedInstruction: null,
    });
  },

  setDetectedInstruction: (instruction) => set({ detectedInstruction: instruction }),

  dismissDetectedInstruction: () => set({ detectedInstruction: null }),

  applyDetectedInstruction: (onApply) => {
    const { detectedInstruction } = get();
    if (detectedInstruction) {
      onApply(detectedInstruction);
      set({ detectedInstruction: null });
    }
  },
}));
