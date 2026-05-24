"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "shining-moon.onboarding-done";

interface StepDef {
  selector: string | null;
  title: string;
  body: string;
}

const STEPS: StepDef[] = [
  {
    selector: null,
    title: "欢迎来到月光书库",
    body: "这里是一个语音工作台。按住麦克风说一段话,就能同时生成会议纪要、商务邮件、周报、项目方案和钉钉消息五种正式文体。点击「下一步」浏览全线功能。",
  },
  {
    selector: 'button[aria-label="开始录音"]',
    title: "录音 · Phonograph",
    body: "点击圆形麦克风按钮开始录音。讯飞流式 ASR 优先,Web Speech API 兜底。声音实时转写为文字。",
  },
  {
    selector: 'textarea[placeholder="在这里输入文字"]',
    title: "转录编辑 · Scriptorium",
    body: "语音转写的文字会出现在上方,你也可以在这里手动键入或粘贴文字。支持二次修改。",
  },
  {
    selector: 'button[aria-label="打开词库"]',
    title: "个人词库 · Term Lock",
    body: "公司名、人名等专有词可在词库中登记。转写时自动强替换,避免 ASR 听错。本地存储,不上传服务器。",
  },
  {
    selector: 'button[aria-label="打开档案库"]',
    title: "文档库 · Archivum",
    body: "上传项目背景资料,自动切分并向量化存入 pgvector 数据库。后续生成时 RAG 自动检回相关片段,辅助输出。",
  },
  {
    selector: "[data-onboarding='toc']",
    title: "五体同屏 · Quinque Formae",
    body: "停麦后五路并行流式生成——会议纪要 / 商务邮件 / 周报 / 项目方案 / 钉钉消息。候选条中选定一版,其余自动中止。数字键 1-5 免鼠标切换。",
  },
  {
    selector: 'button[aria-label="口述改稿指令"]',
    title: "改稿 · Emendatio",
    body: "对已生成的结果做局部修改。口述指令如「第三段改得温和点」或「语气正式一些」,支持正则优先匹配 + DeepSeek 兜底。也支持撤回上一次操作。",
  },
];

export function OnboardingTour() {
  const [mounted, setMounted] = useState(false);
  const [done, setDone] = useState(true);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [tooltipDir, setTooltipDir] = useState<"bottom" | "right">("bottom");
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    const isDone = localStorage.getItem(STORAGE_KEY) === "1";
    setDone(isDone);
  }, []);

  const finish = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, "1");
    setDone(true);
    const ev = new CustomEvent("onboarding-finish");
    window.dispatchEvent(ev);
  }, []);

  const def = STEPS[step];
  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  /* ── 选择器 → DOMRect ── */
  const currentRect = isFirst || !def.selector ? null : rect;

  useEffect(() => {
    if (done || isFirst || !def.selector) return;
    const update = () => {
      const el = document.querySelector(def.selector!);
      if (el) {
        setRect(el.getBoundingClientRect());
        setTooltipDir(
          el.getBoundingClientRect().left > window.innerWidth / 3
            ? "bottom"
            : "right",
        );
      }
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [done, step, def.selector, isFirst]);

  /* ── 键盘 ── */
  useEffect(() => {
    if (done) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finish();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (isLast) finish();
        else setStep((s) => s + 1);
      }
      if (e.key === "ArrowLeft" && !isFirst) {
        e.preventDefault();
        setStep((s) => s - 1);
      }
      if (e.key === "ArrowRight" && !isLast) {
        e.preventDefault();
        setStep((s) => s + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done, step, isLast, isFirst, finish]);

  if (!mounted || done) return null;
  /* ── Tooltip 坐标 ── */
  const getTipStyle = (): React.CSSProperties => {
    if (!currentRect) return {};

    const gap = 12;
    const tipW = 340;

    if (tooltipDir === "right") {
      let top = currentRect.top + currentRect.height / 2 - 80;
      top = Math.max(24, Math.min(top, window.innerHeight - 200));
      return { left: currentRect.right + gap, top };
    }

    // bottom
    let left = currentRect.left + currentRect.width / 2 - tipW / 2;
    left = Math.max(16, Math.min(left, window.innerWidth - tipW - 16));
    const bottom = currentRect.bottom + gap;
    if (bottom + 200 > window.innerHeight) {
      // flip above
      return { left, bottom: window.innerHeight - currentRect.top + gap };
    }
    return { left, top: bottom };
  };

  return (
    <>
      {/* Overlay backdrop + spotlight */}
      {!isFirst && (
        <div className="fixed inset-0 z-999" style={{ pointerEvents: "none" }}>
          {currentRect && (
            <div
              className="absolute rounded-sm border-2 border-bronze"
              style={{
                left: currentRect.left - 4,
                top: currentRect.top - 4,
                width: currentRect.width + 8,
                height: currentRect.height + 8,
                boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
                pointerEvents: "none",
              }}
            />
          )}
        </div>
      )}

      {/* Tooltip card */}
      <div
        ref={tooltipRef}
        className={cn(
          "fixed z-1000 w-[340px] pointer-events-auto",
          isFirst && "inset-0 flex items-center justify-center",
        )}
        style={isFirst ? undefined : getTipStyle()}
      >
        <div
          className={cn(
            "bg-ink border border-rule shadow-2xl",
            isFirst ? "max-w-[400px]" : "",
          )}
        >
          {/* Body */}
          <div className="px-6 py-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.32em] text-bronze mb-2">
              {isFirst
                ? "§ Intro"
                : `§ Step ${step} · ${step}/${STEPS.length - 1}`}
            </div>
            <h3 className="font-display text-lg tracking-tight text-parchment">
              {def.title}
            </h3>
            <p className="mt-2 font-serif text-sm text-parchment-muted leading-relaxed">
              {def.body}
            </p>
          </div>

          {/* Footer */}
          <div className="border-t border-rule px-6 py-3 flex items-center justify-between gap-3">
            {/* Dots */}
            <div className="flex items-center gap-1.5">
              {STEPS.map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "w-1.5 h-1.5 rounded-full transition-colors",
                    i === step ? "bg-bronze" : "bg-rule/60",
                  )}
                />
              ))}
            </div>

            {/* Buttons */}
            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setStep((s) => s - 1)}
                >
                  上一步
                </Button>
              )}
              {isLast ? (
                <Button size="sm" onClick={finish}>
                  完成
                </Button>
              ) : (
                <Button size="sm" onClick={() => setStep((s) => s + 1)}>
                  下一步
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={finish}>
                跳过
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
