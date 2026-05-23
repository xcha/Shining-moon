"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function FolioMarkdown({ text }: { text: string }) {
  return (
    <div className="folio-md font-serif text-[16px] leading-loose text-parchment">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-display text-2xl tracking-tight text-parchment mt-6 mb-3 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-display text-xl tracking-tight text-parchment mt-5 mb-2 first:mt-0 pb-1 border-b border-rule/60">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-display text-lg tracking-tight text-parchment mt-4 mb-2 first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="my-2 text-[16px] leading-loose">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="my-2 ml-1 space-y-1.5 list-none">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 ml-1 space-y-1.5 list-decimal list-inside marker:text-bronze marker:font-mono">
              {children}
            </ol>
          ),
          li: ({ children, ...rest }) => {
            const ordered = "ordered" in rest && rest.ordered;
            return ordered ? (
              <li className="pl-1 leading-relaxed">{children}</li>
            ) : (
              <li className="pl-5 leading-relaxed relative before:content-['§'] before:absolute before:left-0 before:text-bronze before:font-mono before:text-sm">
                {children}
              </li>
            );
          },
          strong: ({ children }) => (
            <strong className="text-parchment font-display font-medium">
              {children}
            </strong>
          ),
          em: ({ children }) => (
            <em className="italic text-bronze">{children}</em>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-3 pl-4 border-l-2 border-bronze/60 text-parchment-muted italic">
              {children}
            </blockquote>
          ),
          code: ({ children }) => (
            <code className="font-mono text-[13px] px-1 py-[1px] bg-ink-deep/60 border border-rule/40 text-bronze">
              {children}
            </code>
          ),
          hr: () => <hr className="my-6 border-rule/60" />,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto">
              <table className="min-w-full border border-rule text-[14px]">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-rule px-3 py-1.5 text-left font-display text-parchment bg-ink-deep/40">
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
        {text}
      </ReactMarkdown>
    </div>
  );
}
