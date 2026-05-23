import type { TemplateId } from "@/lib/templates";
import { buildEditPrompt } from "@/lib/prompts";

const ENDPOINT = "https://api.deepseek.com/v1/chat/completions";
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-chat";

interface Body {
  template: TemplateId;
  current: string;
  instruction: string;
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
  const { template, current, instruction } = body;
  if (!template || !current?.trim() || !instruction?.trim()) {
    return new Response("template, current, instruction required", {
      status: 400,
    });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;

  const stream = new ReadableStream({
    async start(ctrl) {
      try {
        if (!apiKey) {
          ctrl.enqueue(sse("source", { source: "local" }));
          const note = `\n\n[本地模式 · 已记录改稿指令]\n指令:${instruction.trim()}\n(配置 DEEPSEEK_API_KEY 后此处将由模型按指令重写)`;
          const out = current + note;
          for (const ch of segments(out)) {
            ctrl.enqueue(sse("delta", { text: ch }));
            await sleep(8);
          }
          ctrl.enqueue(sse("done", { ok: true }));
          ctrl.close();
          return;
        }

        ctrl.enqueue(sse("source", { source: "deepseek" }));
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
            temperature: 0.2,
            messages: [
              {
                role: "system",
                content:
                  "你是 Shining-moon 月光书库的写作助手。你的任务是按用户指令对已有文章做最小化改写,绝不重写未被指令涉及的部分。",
              },
              {
                role: "user",
                content: buildEditPrompt(template, current, instruction),
              },
            ],
          }),
          signal: req.signal,
        });

        if (!upstream.ok || !upstream.body) {
          const errText = await upstream.text().catch(() => "");
          ctrl.enqueue(
            sse("error", {
              message: `DeepSeek ${upstream.status}: ${errText.slice(0, 200)}`,
            })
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
        ctrl.enqueue(sse("usage", { promptTokens, outputTokens }));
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
