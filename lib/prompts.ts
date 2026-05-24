import type { TemplateId } from "./templates";

const TODAY = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const COMMON_RULES = `严格要求:
- 只用简体中文输出
- 直接输出正文,不要解释、不要前后包裹 \`\`\`、不要重复用户原话
- 内容要忠于用户口述的关键信息,可以补全合理细节但不可凭空捏造重大事实
- 行文专业、克制、可直接复制使用
- 篇幅控制在 ~250 字以内,除非用户口述本身已很长`;

const PROMPTS: Record<TemplateId, (text: string) => string> = {
  meeting: (text) => `你是资深会议秘书。请把下列口述整理为结构化会议纪要,输出 Markdown,包含「议题 / 讨论要点 / 结论 / 行动项」四节,行动项至少给一条「负责人 — 事项 — 截止」。今天日期:${TODAY()}。

${COMMON_RULES}

【口述原文】
${text}

【输出 Markdown 会议纪要】`,

  email: (text) => `你是干练的职场写手。把下列口述润色为一封得体的中文商务邮件,包含称呼、正文(分段或要点列表)、结尾问候和署名占位。语气专业但不生硬。

${COMMON_RULES}

【口述原文】
${text}

【输出商务邮件】`,

  weekly: (text) => `你是部门主管。把下列口述整理为周报,Markdown 格式,三节:「## 本周进展」「## 下周计划」「## 风险与求助」。本周进展和下周计划各 2-4 条,风险若用户没提则写「暂无明显阻塞」。今天日期:${TODAY()}。

${COMMON_RULES}

【口述原文】
${text}

【输出周报】`,

  proposal: (text) => `你是产品经理。把下列口述展开为一份精炼的项目方案,Markdown,四节:「## 一、背景」「## 二、目标」「## 三、方案概述」「## 四、里程碑」。里程碑给 M1/M2/M3 三个时间点,合理估排期。

${COMMON_RULES}

【口述原文】
${text}

【输出项目方案】`,

  dingtalk: (text) => `你是同事在钉钉群里发消息。把下列口述改写为一条简短直接的钉钉群消息,口语化但不啰嗦,开头 @ 相关同学,3 行以内,结尾带一个明确的待办或回复指令(如「收到回复 1」)。不要使用 Markdown 标题。

${COMMON_RULES}

【口述原文】
${text}

【输出钉钉消息】`,
};

export function buildPrompt(
  id: TemplateId,
  transcript: string,
  context = ""
): string {
  const ctx = context.trim()
    ? `\n\n【参考资料 — 来自我的文档库,可酌情引用,但不得照抄】\n${context.trim()}\n`
    : "";
  return PROMPTS[id](transcript.trim()) + ctx;
}

const EDIT_RULES = `严格要求:
- 只用简体中文输出
- 直接输出改写后的完整正文,不要解释、不要前后包裹 \`\`\`、不要说"好的""以下是"
- 仅依据【修改指令】做局部调整,未提及的段落必须**逐字保留**,严禁重写或润色
- 保持原文整体结构(章节、列表、段落顺序)
- 如指令含糊,作最小改动`;

const TYPE_HINT: Record<TemplateId, string> = {
  meeting: "会议纪要(Markdown,议题/讨论要点/结论/行动项四节)",
  email: "商务邮件",
  weekly: "周报(Markdown,本周进展/下周计划/风险与求助三节)",
  proposal: "项目方案(Markdown,背景/目标/方案概述/里程碑四节)",
  dingtalk: "钉钉群消息(短句、口语化、3 行内)",
};

export function buildEditPrompt(
  id: TemplateId,
  current: string,
  instruction: string
): string {
  return `你是 Shining-moon 月光书库的写作助手。下面是一篇已经成稿的${TYPE_HINT[id]},现在用户口述了一条修改指令。请按指令对原稿做最小化改写,然后**完整重新输出**改写后的成稿。

${EDIT_RULES}

【现有正文】
${current.trim()}

【修改指令】
${instruction.trim()}

【输出改写后的完整正文】`;
}
