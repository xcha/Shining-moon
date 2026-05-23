import type { TemplateId } from "@/lib/templates";
import { buildPrompt } from "@/lib/prompts";
import { generateTemplate } from "@/lib/templates";
import { retrieve, formatContext } from "@/lib/rag/retrieve";

const ENDPOINT = "https://api.deepseek.com/v1/chat/completions";
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-chat";

interface Body {
  template: TemplateId;
  transcript: string;
}

const enc = new TextEncoder();
const sse = (event: string, data: unknown) =>
  enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return new Response("invalid json", { status: 400 });
  }
  const { template, transcript } = body;
  if (!template || !transcript?.trim()) {
    return new Response("template and transcript required", { status: 400 });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;

  const stream = new ReadableStream({
    async start(ctrl) {
      try {
        if (!apiKey) {
          ctrl.enqueue(sse("source", { source: "local" }));
          const out = generateTemplate(template, transcript);
          for (const ch of segments(out)) {
            ctrl.enqueue(sse("delta", { text: ch }));
            await sleep(14);
          }
          ctrl.enqueue(sse("done", { ok: true }));
          ctrl.close();
          return;
        }

        ctrl.enqueue(sse("source", { source: "deepseek" }));

        let context = "";
        try {
          const hits = await retrieve(transcript);
          if (hits.length) {
            context = formatContext(hits);
            ctrl.enqueue(
              sse("context", {
                docs: hits.map((h) => ({ title: h.title, score: h.score })),
              })
            );
          }
        } catch {
          // RAG 失败不阻塞生成
        }

        const upstream = await fetch(ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: MODEL,
            stream: true,
            stream_options: { include_usage: true },
            temperature: 0.4,
            messages: [
              {
                role: "system",
                content:
                  "你是 Shining-moon 月光书库的写作助手,精通职场中文写作。",
              },
              { role: "user", content: buildPrompt(template, transcript, context) },
            ],
          }),
          signal: req.signal,
        });

        if (!upstream.ok || !upstream.body) {
          const errText = await upstream.text().catch(() => "");
          ctrl.enqueue(
            sse("error", {
              message: `DeepSeek ${upstream.status}: ${errText.slice(0, 200)}`,
            }),
          );
          ctrl.close();
          return;
        }

        const reader = upstream.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let promptTokens = 0;
        let outputTokens = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload);
              const delta: string | undefined =
                json?.choices?.[0]?.delta?.content;
              if (delta) ctrl.enqueue(sse("delta", { text: delta }));
              if (json?.usage) {
                promptTokens = json.usage.prompt_tokens ?? promptTokens;
                outputTokens = json.usage.completion_tokens ?? outputTokens;
              }
            } catch {
              // skip malformed lines
            }
          }
        }
        ctrl.enqueue(
          sse("usage", { promptTokens, outputTokens })
        );
        ctrl.enqueue(sse("done", { ok: true }));
        ctrl.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ctrl.enqueue(sse("error", { message: msg }));
        ctrl.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

function segments(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += 4) out.push(s.slice(i, i + 4));
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
