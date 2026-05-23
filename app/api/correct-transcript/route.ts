const ENDPOINT = "https://api.deepseek.com/v1/chat/completions";
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-chat";

interface Body {
  transcript: string;
  instruction: string;
}

const REPLACE_PATTERNS: RegExp[] = [
  /(?:把|将)\s*([^改换为]{1,40}?)\s*(?:改|换)\s*(?:成|为)\s*([^,，。;；!?！？]{1,40})/,
  /([^改为]{1,40}?)\s*改\s*为\s*([^,，。;；!?！？]{1,40})/,
];

function tryRegex(transcript: string, instruction: string): string | null {
  for (const re of REPLACE_PATTERNS) {
    const m = instruction.match(re);
    if (!m) continue;
    const from = m[1].trim();
    const to = m[2].trim();
    if (!from || !to || !transcript.includes(from)) continue;
    return transcript.split(from).join(to);
  }
  return null;
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const { transcript, instruction } = body;
  if (!transcript?.trim() || !instruction?.trim()) {
    return Response.json(
      { error: "transcript & instruction required" },
      { status: 400 }
    );
  }

  const local = tryRegex(transcript.trim(), instruction.trim());
  if (local !== null) {
    return Response.json({ transcript: local, mode: "regex" });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return Response.json(
      {
        error:
          "未识别为简单替换;且未配置 DEEPSEEK_API_KEY,无法走模型改正",
      },
      { status: 422 }
    );
  }

  const sys =
    "你是一个语音转写校正器。用户会给你一段语音转写文本和一条改正指令。" +
    "你只输出改正后的纯文本,不加引号,不加任何解释,不加换行包裹。" +
    "尽量做最小改动,只动指令明确指向的内容,严禁改写其他部分。";
  const user =
    `[原转写]\n${transcript.trim()}\n\n[改正指令]\n${instruction.trim()}\n\n` +
    `请输出改正后的全文。`;

  let upstream: Response;
  try {
    upstream = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        stream: false,
        temperature: 0.1,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
      }),
      signal: req.signal,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return Response.json({ error: `DeepSeek 调用失败 — ${msg}` }, { status: 502 });
  }

  if (!upstream.ok) {
    const t = await upstream.text().catch(() => "");
    return Response.json(
      { error: `DeepSeek ${upstream.status}: ${t.slice(0, 200)}` },
      { status: 502 }
    );
  }

  const json = (await upstream.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const out = json.choices?.[0]?.message?.content?.trim();
  if (!out) {
    return Response.json({ error: "模型返回为空" }, { status: 502 });
  }

  return Response.json({
    transcript: out,
    mode: "deepseek",
    usage: {
      promptTokens: json.usage?.prompt_tokens ?? 0,
      outputTokens: json.usage?.completion_tokens ?? 0,
    },
  });
}
