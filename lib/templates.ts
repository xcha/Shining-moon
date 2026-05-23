export type TemplateId = "meeting" | "email" | "weekly" | "proposal" | "dingtalk";

export interface Template {
  id: TemplateId;
  label: string;
  emoji: string;
  hint: string;
}

export const TEMPLATES: Template[] = [
  { id: "meeting", label: "会议纪要", emoji: "📝", hint: "结构化的议题/结论/行动项" },
  { id: "email", label: "商务邮件", emoji: "✉️", hint: "得体的称呼/正文/署名" },
  { id: "weekly", label: "周报", emoji: "📊", hint: "本周进展 / 下周计划 / 风险" },
  { id: "proposal", label: "项目方案", emoji: "🎯", hint: "背景/目标/方案/里程碑" },
  { id: "dingtalk", label: "钉钉消息", emoji: "💬", hint: "简短直接,带@和待办" },
];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const sentences = (text: string): string[] =>
  text
    .replace(/\s+/g, " ")
    .split(/[。!?;.!?;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const bullets = (items: string[]) => items.map((s) => `- ${s}`).join("\n");

export function generateTemplate(id: TemplateId, transcript: string): string {
  const text = transcript.trim();
  if (!text) return "(请先录音或输入内容)";

  const ss = sentences(text);
  const lead = ss[0] ?? text;
  const rest = ss.slice(1);

  switch (id) {
    case "meeting":
      return [
        `# 会议纪要 · ${today()}`,
        "",
        "**议题**",
        `- ${lead}`,
        "",
        "**讨论要点**",
        rest.length ? bullets(rest) : "- (无补充讨论)",
        "",
        "**结论**",
        `- ${ss[ss.length - 1] ?? lead}`,
        "",
        "**行动项**",
        "- [ ] 待指派 — 跟进上述结论 — 截止: 本周内",
      ].join("\n");

    case "email":
      return [
        "尊敬的 XX:",
        "",
        `您好,关于"${lead}",现就相关事宜与您同步如下:`,
        "",
        rest.length ? bullets(rest) : `- ${lead}`,
        "",
        "如有任何疑问或建议,期待您的回复。",
        "",
        "顺祝商祺,",
        "XX",
        today(),
      ].join("\n");

    case "weekly":
      const half = Math.ceil(ss.length / 2) || 1;
      const done = ss.slice(0, half);
      const next = ss.slice(half);
      return [
        `# 周报 · ${today()}`,
        "",
        "## 本周进展",
        done.length ? bullets(done) : `- ${lead}`,
        "",
        "## 下周计划",
        next.length ? bullets(next) : "- 持续推进现有事项",
        "",
        "## 风险与求助",
        "- 暂无",
      ].join("\n");

    case "proposal":
      return [
        `# 项目方案 · ${today()}`,
        "",
        "## 一、背景",
        `${lead}。`,
        "",
        "## 二、目标",
        rest.length ? bullets(rest.slice(0, 3)) : `- ${lead}`,
        "",
        "## 三、方案概述",
        rest.length > 3 ? bullets(rest.slice(3)) : "- 待详细展开",
        "",
        "## 四、里程碑",
        "- M1 启动 — 本周",
        "- M2 中期 — 两周后",
        "- M3 交付 — 一个月内",
      ].join("\n");

    case "dingtalk":
      return [
        `@相关同学`,
        "",
        `${lead}`,
        "",
        rest.length ? bullets(rest.slice(0, 3)) : "",
        "",
        "📌 待办: 看到请回复 收到 🙏",
      ]
        .filter(Boolean)
        .join("\n");
  }
}
