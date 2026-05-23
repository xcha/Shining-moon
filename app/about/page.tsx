"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function AboutPage() {
    return (
        <div className="relative z-10 flex-1 w-full">
            <div className="mx-auto max-w-[900px] px-8 lg:px-14 py-10">
                <header className="border-y border-rule py-6">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 font-mono text-[12px] uppercase tracking-[0.32em] text-parchment-muted hover:text-bronze transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" /> 返回工作台
                    </Link>
                </header>

                <section className="py-16 border-b border-rule">
                    <h2 className="font-display text-4xl text-parchment mb-8">关于 Shining-moon</h2>
                    <div className="prose prose-invert max-w-none">
                        <p className="font-serif text-parchment text-lg leading-relaxed">
                            Shining-moon（月光书库）是面向职场知识工作者的 AI 语音工作台。
                            只需按住空格说话，就能同时生成 5 种职场文体。
                        </p>
                    </div>
                </section>

                <section className="py-16 border-b border-rule">
                    <h3 className="font-display text-2xl text-parchment mb-8">核心功能</h3>
                    <div className="grid gap-8">
                        {[
                            {
                                title: "语音转录",
                                desc: "基于讯飞流式 ASR，识别准确率 95%+，首字延迟 < 500ms",
                            },
                            {
                                title: "五体同屏",
                                desc: "会议纪要、商务邮件、周报、立项书摘要、钉钉同步消息，一键切换",
                            },
                            {
                                title: "RAG 增强",
                                desc: "上传项目背景文档，把 AI 驯化成认识你项目的同事",
                            },
                            {
                                title: "流式输出",
                                desc: "基于 DeepSeek API，首 token < 800ms，所见即所得",
                            },
                        ].map((item, i) => (
                            <div key={i} className="flex gap-6">
                                <div className="flex-shrink-0 w-10 h-10 rounded-full border border-rule flex items-center justify-center font-mono text-sm text-parchment-faint">
                                    {i + 1}
                                </div>
                                <div>
                                    <h4 className="font-serif text-parchment text-lg mb-2">{item.title}</h4>
                                    <p className="font-serif text-parchment-muted">{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="py-16 border-b border-rule">
                    <h3 className="font-display text-2xl text-parchment mb-8">技术栈</h3>
                    <div className="grid grid-cols-2 gap-6">
                        {[
                            ["Next.js", "React 框架"],
                            ["Tailwind CSS", "样式系统"],
                            ["讯飞 ASR", "语音识别"],
                            ["DeepSeek", "大语言模型"],
                            ["Neon Postgres", "数据库"],
                            ["pgvector", "向量检索"],
                        ].map(([name, desc]) => (
                            <div key={name} className="p-4 border border-rule">
                                <h4 className="font-mono text-base text-parchment mb-1">{name}</h4>
                                <p className="font-serif text-sm text-parchment-muted">{desc}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="py-16">
                    <h3 className="font-display text-2xl text-parchment mb-8">使用提示</h3>
                    <ul className="space-y-4">
                        <li className="flex gap-4">
                            <span className="text-bronze font-mono">→</span>
                            <span className="font-serif text-parchment-muted">按住 <kbd className="font-mono bg-parchment/10 px-2 py-1 rounded text-sm">空格</kbd> 开始录音</span>
                        </li>
                        <li className="flex gap-4">
                            <span className="text-bronze font-mono">→</span>
                            <span className="font-serif text-parchment-muted">松开 <kbd className="font-mono bg-parchment/10 px-2 py-1 rounded text-sm">空格</kbd> 停止录音</span>
                        </li>
                        <li className="flex gap-4">
                            <span className="text-bronze font-mono">→</span>
                            <span className="font-serif text-parchment-muted">点击上方 Tab 切换不同文体</span>
                        </li>
                        <li className="flex gap-4">
                            <span className="text-bronze font-mono">→</span>
                            <span className="font-serif text-parchment-muted">点击「文档库」上传项目背景</span>
                        </li>
                    </ul>
                </section>

                <footer className="mt-20 pt-8 border-t border-rule text-center font-mono text-[12px] uppercase tracking-[0.32em] text-parchment-faint">
                    说 一 句 话 · 落 成 五 体 文 章
                </footer>
            </div>
        </div>
    );
}
