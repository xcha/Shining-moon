import type { TemplateId } from "./templates";

/**
 * 把 "我和老张聊了下三季度的安排,改成会议纪要" 这种后缀指令
 * 从内容主体里切出来 — 让 UI 单独高亮,也方便上层把指令路由到模板切换或改稿。
 */
export interface SplitResult {
  body: string;
  instruction: string | null;
  templateHint: TemplateId | null;
}

const VERB_RE =
  /^(?:请|麻烦|帮(?:我|忙)|改(?:成|为|写)?|换(?:成|为)?|写(?:成)?|做(?:成)?|生成|整理(?:成)?|总结(?:成)?|输出(?:成)?|按|用|以|语气|风格|格式|要求|尽量|稍微|更|再)/;

const TEMPLATE_HINTS: { re: RegExp; id: TemplateId }[] = [
  { re: /会议\s*纪要|开会的?纪要/, id: "meeting" },
  { re: /周报/, id: "weekly" },
  { re: /项目方案|策划方案|方案书|方案/, id: "proposal" },
  { re: /钉钉|群消息|工作群|群里/, id: "dingtalk" },
  { re: /商务邮件|邮件|电邮/, id: "email" },
];

function hintFromText(text: string): TemplateId | null {
  for (const h of TEMPLATE_HINTS) if (h.re.test(text)) return h.id;
  return null;
}

const TRIM_PUNCT = /^[,，。;；!?！？\s]+|[,，。;；!?！？\s]+$/g;

export function splitInstruction(text: string): SplitResult {
  if (!text) return { body: "", instruction: null, templateHint: null };
  const trimmed = text.trim();
  const clauses = trimmed.split(/(?<=[,，。;；!?！？])/g);
  if (clauses.length < 2) {
    return {
      body: trimmed,
      instruction: null,
      templateHint: hintFromText(trimmed),
    };
  }

  let i = clauses.length - 1;
  for (; i >= 0; i--) {
    const c = clauses[i].replace(TRIM_PUNCT, "");
    if (!c) continue;
    if (VERB_RE.test(c) || hintFromText(c)) continue;
    break;
  }

  const tailStart = i + 1;
  if (tailStart >= clauses.length) {
    return {
      body: trimmed,
      instruction: null,
      templateHint: hintFromText(trimmed),
    };
  }

  const body = clauses.slice(0, tailStart).join("").replace(TRIM_PUNCT, "");
  const instruction = clauses
    .slice(tailStart)
    .join("")
    .replace(TRIM_PUNCT, "");

  if (!body || !instruction) {
    return {
      body: trimmed,
      instruction: null,
      templateHint: hintFromText(trimmed),
    };
  }

  return {
    body,
    instruction,
    templateHint: hintFromText(instruction),
  };
}
