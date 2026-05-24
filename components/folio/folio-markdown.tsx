"use client";

import type { ComponentProps } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type LiProps = ComponentProps<"li"> & { className?: string };
type UlProps = ComponentProps<"ul"> & { className?: string };
type CodeProps = ComponentProps<"code"> & { className?: string };

function sanitize(text: string): string {
  if (!text) return "";
  let s = text;
  s = s.replace(/^\s*```(?:markdown|md)?\s*\n/i, "");
  s = s.replace(/\n\s*```\s*$/i, "");
  s = s.replace(/[ \t]+\n/g, "\n");
  return s.trim();
}

export function FolioMarkdown({ text }: { text: string }) {
  const cleaned = sanitize(text);
  return (
    <div className="folio-md font-serif text-[16px] leading-loose text-parchment">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-display text-[26px] tracking-tight text-parchment mt-6 mb-4 first:mt-0 pb-2 border-b border-bronze/50">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-display text-[20px] tracking-tight text-parchment mt-6 mb-2.5 first:mt-0 pb-1 border-b border-rule/60">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-display text-[17px] tracking-tight text-parchment mt-4 mb-2 first:mt-0">
              <span className="text-bronze mr-2">§</span>
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="my-3 text-[16px] leading-loose">{children}</p>
          ),
          ul: ({ children, className }: UlProps) => {
            const isTask = className?.includes("contains-task-list");
            return (
              <ul
                className={
                  isTask
                    ? "my-3 ml-1 space-y-1.5 list-none"
                    : "my-3 ml-1 space-y-1.5 list-none"
                }
              >
                {children}
              </ul>
            );
          },
          ol: ({ children }) => (
            <ol className="my-3 ml-6 space-y-1.5 list-decimal list-outside marker:text-bronze marker:font-mono">
              {children}
            </ol>
          ),
          li: ({ children, className }: LiProps) => {
            const isTask = className?.includes("task-list-item");
            if (isTask) {
              return (
                <li className="pl-5 leading-relaxed relative flex items-start gap-2 [&>input]:hidden">
                  <span
                    aria-hidden
                    className="mt-[6px] inline-block h-[12px] w-[12px] border border-bronze/70 bg-transparent shrink-0"
                  />
                  <span>{children}</span>
                </li>
              );
            }
            const ordered = (className ?? "").includes("ordered");
            return ordered ? (
              <li className="pl-1 leading-relaxed">{children}</li>
            ) : (
              <li className="pl-5 leading-relaxed relative before:content-['§'] before:absolute before:left-0 before:top-px before:text-bronze before:font-mono before:text-base">
                {children}
              </li>
            );
          },
          strong: ({ children }) => (
            <strong className="text-parchment font-semibold">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-bronze">{children}</em>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-4 pl-4 border-l-2 border-bronze/60 text-parchment-muted italic">
              {children}
            </blockquote>
          ),
          code: ({ children, className }: CodeProps) => {
            const isBlock = (className ?? "").startsWith("language-");
            if (isBlock) {
              return (
                <code className="block font-mono text-[13px] text-parchment leading-relaxed whitespace-pre">
                  {children}
                </code>
              );
            }
            return (
              <code className="font-mono text-[13px] px-1 py-px bg-ink-deep/60 border border-rule/40 text-bronze">
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="my-3 p-3 overflow-x-auto bg-ink-deep/60 border border-rule/60 font-mono text-[13px] leading-relaxed">
              {children}
            </pre>
          ),
          hr: () => (
            <div
              className="my-6 flex items-center justify-center gap-3 text-bronze/70"
              aria-hidden
            >
              <span className="h-px w-12 bg-rule/60" />
              <span className="font-mono text-xs">❦</span>
              <span className="h-px w-12 bg-rule/60" />
            </div>
          ),
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto">
              <table className="min-w-full border border-rule text-[14px]">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-rule px-3 py-1.5 text-left font-display text-parchment bg-ink-deep/40 font-medium">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-rule px-3 py-1.5 text-parchment-muted">
              {children}
            </td>
          ),
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-bronze underline decoration-bronze/40 underline-offset-2 hover:decoration-bronze"
            >
              {children}
            </a>
          ),
        }}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
}
