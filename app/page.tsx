"use client";

import { useRef, useState } from "react";
import { TEMPLATES, TemplateId, generateTemplate } from "@/lib/templates";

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

export default function Workspace() {
  const [state, setState] = useState<RecState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [activeTab, setActiveTab] = useState<TemplateId>("meeting");
  const [outputs, setOutputs] = useState<Partial<Record<TemplateId, string>>>({});
  const [supported] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null;
    const w = window as WindowWithSR;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  });
  const recRef = useRef<SR | null>(null);

  const startRecording = () => {
    const w = window as WindowWithSR;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setErrorMsg("当前浏览器不支持 Web Speech API,请用 Chrome/Edge");
      setState("error");
      return;
    }
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "zh-CN";
    let finalAcc = finalText;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const t = r[0].transcript;
        if (r.isFinal) finalAcc += t;
        else interim += t;
      }
      setFinalText(finalAcc);
      setInterimText(interim);
    };
    rec.onerror = (e) => {
      setErrorMsg(`识别错误: ${e.error}`);
      setState("error");
    };
    rec.onend = () => {
      setInterimText("");
      setState((s) => (s === "recording" ? "idle" : s));
    };
    recRef.current = rec;
    setErrorMsg("");
    setOutputs({});
    setState("recording");
    rec.start();
  };

  const stopRecording = () => {
    recRef.current?.stop();
    setState("idle");
  };

  const fullTranscript = (finalText + " " + interimText).trim();

  const generate = (id: TemplateId) => {
    setActiveTab(id);
    if (outputs[id]) return;
    const out = generateTemplate(id, finalText.trim() || fullTranscript);
    setOutputs((o) => ({ ...o, [id]: out }));
  };

  const reset = () => {
    setFinalText("");
    setInterimText("");
    setOutputs({});
    setErrorMsg("");
    setState("idle");
  };

  const copyOutput = async () => {
    const text = outputs[activeTab];
    if (!text) return;
    await navigator.clipboard.writeText(text);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand grid place-items-center text-white text-lg font-bold">
              月
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight">Shining-moon</h1>
              <p className="text-xs text-slate-500">说一句话,产出 5 种职场文体</p>
            </div>
          </div>
          <div className="text-xs text-slate-500">
            {supported === false && "⚠️ 浏览器不支持识别"}
            {supported && state === "recording" && (
              <span className="text-rose-500 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> 录音中
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 grid lg:grid-cols-2 gap-6">
        <section className="flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">语音输入</h2>
              <button onClick={reset} className="text-xs text-slate-500 hover:text-slate-900">
                清空
              </button>
            </div>

            {state !== "recording" ? (
              <button
                onClick={startRecording}
                disabled={supported === false}
                className="h-12 rounded-xl bg-brand text-white font-medium hover:bg-brand-strong transition disabled:bg-slate-300 disabled:cursor-not-allowed"
              >
                🎙️ 开始录音
              </button>
            ) : (
              <button
                onClick={stopRecording}
                className="h-12 rounded-xl bg-rose-500 text-white font-medium hover:bg-rose-600 transition"
              >
                ⏸️ 停止录音
              </button>
            )}

            {errorMsg && (
              <div className="text-sm text-rose-600 bg-rose-50 rounded-lg px-3 py-2">
                {errorMsg}
              </div>
            )}

            <div className="min-h-[200px] rounded-xl bg-slate-50 p-4 text-[15px] leading-7">
              {finalText && <span>{finalText}</span>}
              {interimText && <span className="text-slate-400">{interimText}</span>}
              {!finalText && !interimText && (
                <span className="text-slate-400">
                  按下&ldquo;开始录音&rdquo;用中文说话,识别结果会实时显示。也可以直接编辑下方文本框。
                </span>
              )}
            </div>

            <textarea
              value={finalText}
              onChange={(e) => setFinalText(e.target.value)}
              placeholder="或在这里直接粘贴/编辑文字..."
              className="w-full min-h-[100px] rounded-xl border border-slate-200 p-3 text-sm resize-y focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"
            />

            <p className="text-xs text-slate-400">
              当前使用浏览器原生 Web Speech API · 后续接入讯飞实时识别
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="flex border-b border-slate-200 overflow-x-auto">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => generate(t.id)}
                  className={`flex-1 min-w-[100px] px-3 py-3 text-sm font-medium transition border-b-2 ${
                    activeTab === t.id
                      ? "border-brand text-brand-strong bg-brand-soft"
                      : "border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <div className="text-base">{t.emoji}</div>
                  <div className="mt-0.5 whitespace-nowrap">{t.label}</div>
                </button>
              ))}
            </div>

            <div className="p-6 flex flex-col gap-3 min-h-[400px]">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  {TEMPLATES.find((t) => t.id === activeTab)?.hint}
                </p>
                {outputs[activeTab] && (
                  <button
                    onClick={copyOutput}
                    className="text-xs px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 transition"
                  >
                    复制
                  </button>
                )}
              </div>

              <pre className="flex-1 whitespace-pre-wrap font-sans text-[15px] leading-7 text-slate-800">
                {outputs[activeTab] ??
                  (fullTranscript
                    ? `点击上方任一格式生成「${TEMPLATES.find((t) => t.id === activeTab)?.label}」`
                    : "录音或输入内容后,点击上方任一格式即可生成")}
              </pre>
            </div>
          </div>

          <p className="text-xs text-slate-400 px-2">
            当前为本地模板拼接(无 LLM 调用)· 后续接入 DeepSeek 流式生成
          </p>
        </section>
      </main>

      <footer className="text-center text-xs text-slate-400 py-6">
        Shining-moon · 72h hackathon · 语音输入法赛道
      </footer>
    </div>
  );
}
