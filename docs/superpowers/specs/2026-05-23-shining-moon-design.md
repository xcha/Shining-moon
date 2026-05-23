# Shining-moon 设计文档

> **比赛：72h 限时开发 — 题目「语音输入法」**
> **团队：2 人（A 偏前端全栈 / B 全栈）**
> **起算时间：2026-05-23**
> **截止时间：2026-05-26（T+72h）**

---

## 0. 一句话摘要

Shining-moon 是面向职场知识工作者的 AI 语音工作台：长按空格说话 → 左侧实时转录 → 右侧 5 种职场文体（会议纪要 / 商务邮件 / 周报 / 立项书摘要 / 钉钉同步消息）同屏切换 → 用户可上传项目背景文档（纯文本），通过 RAG 把"AI 同事"驯化成"认识自己项目的同事"。

核心评分维度全占齐：讯飞流式 ASR 保准确度，DeepSeek + Voyage 兜成本，SSE 双流保速度，双面板 + Push-to-Talk 保易用性，5 模板同屏 + RAG 注入保差异化。

---

## 1. 产品定位与核心演示叙事

### 1.1 一句话定位

> 闭嘴打字。一开口就是 5 种职场文体，还能被你的项目背景驯化。

### 1.2 项目名

**Shining-moon**（贯穿仓库、域名、产品名、Demo 视频）。

### 1.3 90 秒 Demo 脚本

**0-15s · 痛点钩子**

> "上午开了一个小时会，现在要做四件事：发会议纪要、给老板写汇报邮件、更新周报、在群里同步进度。每件事都是把同一个会的内容换一种语气重写一遍。"

**15-45s · 核心演示：双面板**

长按空格，说一段会议口述（30 秒）→ 左侧实时转录 → 松开 → 右侧 Tab 区点击【会议纪要】→ DeepSeek 流式打字 → 切【商务邮件】→ 同一段口述变成正式邮件 → 切【钉钉同步】→ 变成 emoji + 短句。

**45-75s · 杀手锏：RAG**

"但每个项目的术语和人名都不一样" → 上传一份 .md 项目背景文档 → 点击同一个【商务邮件】→ 这次邮件里出现了 "@张总"、"上周 Q2 路线图评审" 等具体上下文 → "AI 不再是通用模型，是认识你项目的同事。"

**75-90s · 工程亮点 / 收尾**

底部状态栏：本次调用消耗 ¥0.003、延迟 1.8s、识别准确率 96%。"成本、速度、准确度，72 小时全做到了。"

### 1.4 评分维度对照

| 题目要求 | 我们怎么打分 |
|---|---|
| **准确度** | 讯飞流式中文 95%+ / 状态栏实时显示置信度 / Web Speech 兜底覆盖断网 |
| **易用性** | 长按空格即说 / 双面板同屏对比 / 切模板零等待结构 / Tab 切换不重录 |
| **响应速度** | 流式 ASR < 500ms 首字 / 流式 LLM < 800ms 首 token / 状态栏可视化 |
| **成本** | DeepSeek + Voyage 同时占成本意识两个分 / Demo 中显式展示单次成本 |
| **差异化（加分）** | 5 模板同屏切换 + 完整 RAG = 远超普通竞品的 "AI 含量" |

---

## 2. 整体架构与数据流

### 2.1 架构原则

- **单进程全栈**：所有后端逻辑都在 Next.js Route Handlers 里，不引入额外的服务边界。
- **模块边界按"领域"切分**，不按层切分。每个领域只暴露一个 facade 函数，内部细节不外泄。
- **流式优先**：ASR 和 LLM 两条主路径都走 SSE / WebSocket，UI 永远不等"整段返回"。
- **三条独立数据通路**：ASR、LLM 生成、RAG 入库——任何一条挂掉，其他两条照常工作。

### 2.2 高层架构图

```
┌────────────────────────── Browser (Next.js Client) ──────────────────────────┐
│                                                                              │
│  ┌────────────┐   ┌──────────────┐   ┌──────────────┐   ┌─────────────────┐  │
│  │  Recorder  │   │  Transcript  │   │ TemplateTabs │   │ DocumentManager │  │
│  │  (PTT/Mic) │   │  Panel (左)   │   │  (右·5 Tab)  │   │   (RAG 上传)    │  │
│  └─────┬──────┘   └──────┬───────┘   └──────┬───────┘   └────────┬────────┘  │
│        │ audio            │ text             │ tplId+text          │ text     │
│        ▼                  │                  ▼                     ▼          │
│  ┌──────────┐              │           ┌──────────┐         ┌────────────┐    │
│  │ /api/asr │──text────────┘           │/api/tpl/ │         │/api/docs/  │    │
│  │ /stream  │                          │ generate │         │  upload    │    │
│  │  (SSE)   │                          │  (SSE)   │         │            │    │
│  └────┬─────┘                          └─────┬────┘         └─────┬──────┘    │
│       │                                      │                    │           │
└───────┼──────────────────────────────────────┼────────────────────┼───────────┘
        │                                      │                    │
   ┌────▼─────┐                          ┌─────▼────┐         ┌─────▼──────┐
   │ 讯飞 WS  │                          │ DeepSeek │         │  Voyage    │
   │ 流式 ASR │                          │  V3 API  │         │ Embedding  │
   └──────────┘                          └─────┬────┘         └─────┬──────┘
                                               │                    │
                                               │ + RAG context      │ vectors
                                               ▼                    ▼
                                          ┌──────────────────────────────────┐
                                          │  Neon Postgres + pgvector        │
                                          │  Session / Document / Chunk /    │
                                          │  Transcript / GeneratedOutput    │
                                          └──────────────────────────────────┘
```

### 2.3 模块清单

| 模块路径 | 单一职责 | 对外暴露 |
|---|---|---|
| `lib/asr/xunfei.ts` | 讯飞流式 WS 客户端 | `streamRecognize(audio$): text$` |
| `lib/asr/webspeech.ts` | 浏览器原生兜底 | `webSpeechRecognize(): text$` (client-only) |
| `lib/llm/deepseek.ts` | DeepSeek 流式调用 | `streamGenerate(prompt, ctx): token$` |
| `lib/embedding/voyage.ts` | Voyage 批量 embed | `embed(texts[]): number[][]` |
| `lib/rag/chunk.ts` | 文本分块（512 token） | `chunk(text): string[]` |
| `lib/rag/retrieve.ts` | pgvector top-k 检索 | `retrieve(query, sessionId, k=4): Chunk[]` |
| `lib/templates/registry.ts` | 5 模板注册表 | `getTemplate(id): TemplateDef` |
| `lib/session/anonymous.ts` | 匿名 session cookie | `ensureSession(req): sessionId` |
| `lib/db/prisma.ts` | Prisma client 单例 | `prisma` |
| `app/api/asr/stream/route.ts` | ASR SSE 端点 | POST audio → text events |
| `app/api/templates/generate/route.ts` | LLM SSE 端点 | POST {tplId, text} → token events |
| `app/api/documents/route.ts` | RAG 文档列表 + 新增 | GET / POST |
| `app/api/documents/[id]/route.ts` | RAG 文档删除 | DELETE |
| `app/(workspace)/page.tsx` | 主工作台页面 | 拼装四个 client 组件 |

### 2.4 三条核心数据流

**Flow A · 语音识别（按住空格说话）**

```
user 按下空格 → Recorder.start()
  → MediaRecorder 切片 (250ms/chunk, opus)
  → fetch('/api/asr/stream', body=ReadableStream)
  → server 转给讯飞 WS
  → 讯飞 partial → server SSE → client TranscriptPanel 边收边显示
user 松开空格 → Recorder.stop()
  → 收到 final text → 写入 Transcript 表 → state.currentTranscript
```

**Flow B · 模板生成（点击 Tab 触发）**

```
user 点击 [商务邮件] Tab
  → POST /api/templates/generate { tplId, text, sessionId }
  → server: retrieve(text, sessionId, k=4) ← pgvector 取出相关 chunk
  → server: getTemplate('email').buildPrompt(text, ragChunks)
  → DeepSeek streaming → SSE → client TemplateTab 流式渲染
  → 完成后写入 GeneratedOutput 表
```

懒生成原则：5 个 Tab 各自独立请求；切到没生成过的 Tab 才触发；切回已生成 Tab 走缓存（GeneratedOutput 表 unique constraint 保证）。

**Flow C · RAG 文档入库**

```
user 在 DocumentManager 粘贴 / 上传 .txt
  → POST /api/documents { title, text }
  → server: chunk(text) → 多段 ~512 token
  → server: voyage.embed([chunks])  ← 一次批量调用
  → server: prisma.documentChunk.createMany({ vector, text, docId, sessionId })
  → 返回成功，DocumentManager 刷新列表
```

### 2.5 错误处理

| 失败点 | 降级策略 |
|---|---|
| 讯飞 WS 连不上 / 鉴权失败 | 自动切 Web Speech API，UI 角标显示"已切换到浏览器识别" |
| DeepSeek 限流 / 网络超时 | 重试 1 次 → 失败则在 Tab 显示"生成失败，点击重试"按钮 |
| Voyage 失败（上传时） | 文档保存为"未索引"状态，不阻塞产品其他流程；用户可重试 |
| pgvector 检索为空 | 直接走"无 RAG"prompt 路径，不报错（透明降级） |
| 麦克风权限拒绝 | UI 引导用户去设置打开，不让产品空白 |

### 2.6 测试边界

- **单元测试**（Vitest）：`chunk.ts` / `retrieve.ts` / 模板 prompt 构造函数。无副作用纯函数，必须有测试。
- **集成测试**：1 个 happy path——上传文档 → 录一段语音 → 生成邮件 → 输出包含文档关键字。
- **手测覆盖**：5 个模板各跑 1 次、Web Speech 兜底切换、麦克风拒绝场景。

---

## 3. 数据库 Schema 与模板 Prompt

### 3.1 Prisma Schema

5 张表，全部围绕 `sessionId` 隔离用户数据。Day 1 一次迁移到位（避免 Day 2 加表带来的 DB 冲突风险）。

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [pgvector(map: "vector", schema: "public")]
}

model Session {
  id        String   @id @default(cuid())
  createdAt DateTime @default(now())

  documents   Document[]
  transcripts Transcript[]
  outputs     GeneratedOutput[]
}

model Document {
  id        String   @id @default(cuid())
  sessionId String
  title     String
  source    String   // "upload" | "paste"
  rawText   String   @db.Text
  status    String   @default("indexed") // "pending" | "indexed" | "failed"
  createdAt DateTime @default(now())

  session Session         @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  chunks  DocumentChunk[]

  @@index([sessionId])
}

model DocumentChunk {
  id         String   @id @default(cuid())
  documentId String
  sessionId  String   // 冗余,加速 retrieve 过滤
  text       String   @db.Text
  ordinal    Int
  embedding  Unsupported("vector(1024)")?
  createdAt  DateTime @default(now())

  document Document @relation(fields: [documentId], references: [id], onDelete: Cascade)

  @@index([sessionId])
  @@index([documentId])
}

model Transcript {
  id         String   @id @default(cuid())
  sessionId  String
  text       String   @db.Text
  asrEngine  String   // "xunfei" | "webspeech"
  durationMs Int
  createdAt  DateTime @default(now())

  session Session           @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  outputs GeneratedOutput[]

  @@index([sessionId])
}

model GeneratedOutput {
  id           String   @id @default(cuid())
  sessionId    String
  transcriptId String
  templateId   String   // "minutes" | "email" | "weekly" | "proposal" | "dingtalk"
  outputText   String   @db.Text
  ragChunkIds  String[] // 演示时高亮溯源
  promptTokens Int
  outputTokens Int
  costYuan     Decimal  @db.Decimal(10, 6)
  latencyMs    Int
  createdAt    DateTime @default(now())

  session    Session    @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  transcript Transcript @relation(fields: [transcriptId], references: [id], onDelete: Cascade)

  @@unique([transcriptId, templateId]) // 同一段录音 × 同一模板只存一份
  @@index([sessionId])
}
```

**关键点：**

- pgvector 用 `Unsupported("vector(1024)")`：Prisma 不原生支持 vector，所有向量查询走 `prisma.$queryRaw` 写裸 SQL，是已知约束。
- `embedding` 维度 1024：对齐 Voyage-3 默认输出。
- `@@unique([transcriptId, templateId])`：保证"同一段语音切回已生成的 Tab 不会重复跑 LLM"——upsert 即可。
- `ragChunkIds` 数组：演示时高亮"这句话来自上传文档第 X 段"，RAG 溯源是评委爱看的细节。
- `costYuan` / `latencyMs`：状态栏数据来源，每次生成完写入。

### 3.2 向量索引

```sql
-- Prisma migrate 之后手动追加一次
CREATE INDEX document_chunk_embedding_idx
  ON "DocumentChunk"
  USING hnsw (embedding vector_cosine_ops);
```

- HNSW（不是 IVFFlat）：72h 内数据量小（< 几千 chunk），HNSW 召回率高且不需预训练。
- 余弦相似度（`vector_cosine_ops`）：Voyage 文档建议。

### 3.3 模板定义结构

```typescript
type TemplateDef = {
  id: string;
  label: string;
  emoji: string;
  systemPrompt: string;
  buildUserPrompt: (transcript: string, ragContext: string) => string;
  temperature: number;
  maxTokens: number;
};
```

**统一的 RAG 注入规则**（所有模板共用）：

```
{{ragContext}} 占位符 = 检索到的 top-4 chunk 拼成的字符串,格式:
---
[来源: 文档标题]
chunk 文本
---
[来源: 另一个文档]
chunk 文本
---
```

如果检索为空，整段 `<context>` 块连同标签一起省略，prompt 不出现孤零零的标题。

### 3.4 五个模板的 system prompt

**模板 1 · 会议纪要 (minutes)** 📋 — `temperature: 0.2 / maxTokens: 800`

```
[system]
你是经验丰富的项目协调员,擅长把口语化的会议讨论整理成结构清晰的纪要。
风格要求:客观、简洁、信息密度高。不添加未提及的内容。
若听到模糊表述(比如"这个事情""那个人"),保留原话不要臆断。

[user]
请把以下会议口述整理成会议纪要。

<context>
{{ragContext}}
</context>

<transcript>
{{transcript}}
</transcript>

输出格式:
## 会议主题
## 参会人(从转录中提取,无则写"未提及")
## 关键讨论
- 用 1-2 句概括每个议题
## 决议事项
- 明确做出的结论
## 待办与负责人
- [ ] 任务 — @负责人 — 截止日期
```

**模板 2 · 商务邮件 (email)** ✉️ — `temperature: 0.3 / maxTokens: 800`

```
[system]
你是专业的中文商务沟通顾问。把口语化的内容转成得体的商务邮件。
风格:语气尊重、措辞专业但不生硬、段落分明、避免"亲""哈"等口语词。
默认正式语气,除非转录中明确表示"随便点"。

[user]
请基于以下口述写一封商务邮件。

<context>
{{ragContext}}
</context>

<transcript>
{{transcript}}
</transcript>

输出格式:
主题:[一句话概括]

[称呼]:

[正文,2-4 段,每段一个目的]

此致,
敬礼

[署名占位]
```

**模板 3 · 周报 (weekly)** 📊 — `temperature: 0.6 / maxTokens: 800`

```
[system]
你是注重交付和影响力的资深员工。把口述内容转成结构化周报。
风格:动词开头、结果导向、量化指标优先于过程描述。删除"我觉得""可能"等弱化语。
若上下文(<context>)有项目背景,周报里要体现"对该项目的推进"。

[user]
请把以下口述写成本周周报。

<context>
{{ragContext}}
</context>

<transcript>
{{transcript}}
</transcript>

输出格式:
## 本周完成
- [项目/模块] 具体动作 → 结果
## 进行中
- 当前进度 + 阻塞点(如有)
## 下周计划
- 优先级排序
## 需要支持
- 明确写出需要谁/什么资源
```

**模板 4 · 立项书摘要 (proposal)** 📝 — `temperature: 0.3 / maxTokens: 800`

```
[system]
你是产品/项目经理,擅长把零散讨论凝练成结构化立项摘要。
风格:问题 → 价值 → 方案 → 资源,逻辑清晰可被高层 30 秒读完。

[user]
请把以下口述整理成立项书摘要。

<context>
{{ragContext}}
</context>

<transcript>
{{transcript}}
</transcript>

输出格式:
## 项目名称
## 背景与问题
[2-3 句]
## 目标与价值
- 业务价值
- 用户价值
## 解决方案概述
[3-5 句,不展开技术细节]
## 资源需求
- 人力 / 时间 / 预算
## 关键风险
- 1-2 条
```

**模板 5 · 钉钉同步消息 (dingtalk)** 💬 — `temperature: 0.6 / maxTokens: 400`

```
[system]
你是快节奏的项目同步小能手,把内容浓缩成钉钉/企业微信群里的同步消息。
风格:emoji 开头分类、单条不超过 80 字、能用一行不分两行、口语自然但专业。
绝不超过 4 条 bullet。

[user]
请把以下口述转成群同步消息。

<context>
{{ragContext}}
</context>

<transcript>
{{transcript}}
</transcript>

输出格式:
📌 主题: [一句话]

✅ 完成: [...]
🔄 进行中: [...]
⚠️ 风险: [...](无则不写这一行)
👉 求助: [...](无则不写这一行)
```

### 3.5 Prompt 工程硬约束

| 约束 | 落地 |
|---|---|
| 不臆造内容 | 所有 system prompt 都写"不添加未提及的内容" |
| RAG 为空时优雅退化 | `buildUserPrompt` 检测 `ragContext` 为空时整个 `<context>` 块省略 |
| 温度差异化 | 见 3.4 各模板标注 |
| max_tokens 控制 | 4 个长文模板封顶 800,钉钉封顶 400 |
| few-shot 不进生产 prompt | 只在调试时用,生产 prompt 不带（节省 token,Demo 时若发现质量不稳再加）|

---

## 4. UI 布局与关键交互

### 4.1 整体布局（桌面优先 1280×800）

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ 🌙 Shining-moon          [📚 项目文档 2]  [↺ 历史]  [⚙️]    Session #a3f9   │ ← Header (56px)
├───────────────────────────────────────┬──────────────────────────────────────┤
│                                       │ 📋纪要│✉️邮件│📊周报│📝立项│💬钉钉  │ ← Tab Bar
│  ┌── 当前转录 ────────────────────┐   │ ────────────────────────────────────│
│  │                                │   │                                      │
│  │ 上午开了一个会,讨论 Q2 的产品  │   │  尊敬的张总:                          │
│  │ 路线图,主要决定是把搜索功能优  │   │                                      │
│  │ 先级提到第一位,推到 4 月底...  │   │  关于今日 Q2 路线图评审会议,现就    │
│  │                                │   │  关键决议向您汇报...                 │
│  │ ┌──────────────────────────┐   │   │                                      │
│  │ │   🎙  按住 空格 说话      │   │   │  ▌ (DeepSeek 正在流式输出...)        │
│  │ │   [████████░░░░░] 5.2s   │   │   │                                      │
│  │ └──────────────────────────┘   │   │  ──── 引用 ────                      │
│  │                                │   │  • 「Q2 优先搜索」← 项目X #2         │
│  └────────────────────────────────┘   │  • 「截止 4 月底」← 转录             │
│                                       │                                      │
│  ┌── 历史 (本 session) ──────────┐    │                                      │
│  │ 14:32 · Q1 总结      45s      │    │                                      │
│  │ 14:18 · 立项讨论    1m22s     │    │  [📋复制]  [↻重新生成]               │
│  └────────────────────────────────┘   │                                      │
│                                       │                                      │
│      ◀ Left Panel (520px)             │      Right Panel (flex)              │
├───────────────────────────────────────┴──────────────────────────────────────┤
│ 💰 ¥0.003  ⚡ 1.8s  🎯 96%  🟢 讯飞流式  ·  注入 2 段项目文档              │ ← Status Bar
└──────────────────────────────────────────────────────────────────────────────┘
```

**栅格规则：**

- 整页 fixed 高度，禁止页面级滚动；左右两个面板各自内部滚动。Push-to-Talk 时按下空格不会因为页面滚动而错位。
- 左面板固定 520px（容得下 a4 中文宽度），右面板自适应。
- 窄屏（< 1024px）自动堆叠为上下两层；demo 现场默认笔记本宽度。

### 4.2 录音器 — 4 个状态

| 状态 | UI |
|---|---|
| IDLE | `🎙 按住 空格 说话`（灰色边框） |
| RECORDING | `🔴 正在录音...` + 波形动画 + 计时器 |
| FINALIZING | `⏳ 识别中...` |
| PERMISSION_DENIED | `⚠️ 麦克风权限被拒绝 [打开浏览器设置 ↗]` |

**反馈细节（< 100ms 必须响应）：**

| 触发 | 反馈 |
|---|---|
| 按下空格 | 录音器红边框 + 波形动画 + 计时器开始 |
| 边录边出字 | 左面板"当前转录"实时追加 partial 文本（灰色字），final 时变黑 |
| 松开空格 | 录音器立刻进入 ⏳ FINALIZING；UI 不卡 |
| ASR 识别完成 | 灰字变黑，5 个 Tab 全部"可点击 + 闪烁提示" |
| 用户点 Tab | 该 Tab 立即出现 ▌光标 + 流式 token，其他 Tab 不影响 |
| 切回已生成的 Tab | 直接显示缓存内容，无加载，无费用 |

### 4.3 模板 Tab — 4 个状态

| 状态 | 内容 |
|---|---|
| EMPTY | 提示"按住空格录一段话,再点上方 Tab 生成" |
| GENERATING | 流式 token + ▌光标 |
| DONE | 完整内容 + 引用区（如有 RAG 注入） + [复制] [重新生成] |
| ERROR | "生成失败:网络超时" + [重试] 按钮 |

**懒生成行为：** 5 个 Tab 各自独立请求；切到没生成过的 Tab 才触发；切回已生成 Tab 走缓存（GeneratedOutput 表 unique constraint 保证）。

### 4.4 RAG 文档抽屉

点击 Header `[📚 项目文档]` 弹出右侧抽屉：

- 上方：新增文档表单（标题 + 正文文本框，支持粘贴或拖入 .txt/.md）
- 下方：已有文档列表（标题 / 状态徽章 / chunks 数 / 删除按钮）
- 状态徽章：✅ 已索引 / ⚠️ 索引失败（上传走同步路径，正常情况上传完即已索引；失败可重试）

**为什么是抽屉不是侧栏：** RAG 文档管理是低频操作（一个 session 上传 1-2 次），常驻侧栏占视觉资源没意义。抽屉打开时主面板半透明遮罩，专注当前任务。

### 4.5 状态栏 — 评分维度的"打分牌"

```
💰 ¥0.003   ⚡ 1.8s   🎯 96%   🟢 讯飞流式  ·  注入 2 段项目文档
```

| 字段 | 数据源 | 何时更新 |
|---|---|---|
| 💰 成本 | 当前 session 累计 LLM cost（DeepSeek 计费 × 比率）| 每次 LLM 完成后 |
| ⚡ 延迟 | 最近一次 LLM 首 token 延迟 | 每次生成时 |
| 🎯 准确度 | 讯飞 confidence × 100% | 每次 ASR 完成时 |
| 🟢 ASR 引擎 | xunfei / webspeech | 引擎切换时 |
| 注入提示 | 本次 LLM 调用用了几段 chunk | 每次 LLM 完成后 |

这块永远显示，不可隐藏。是评委 demo 时的"四维评分硬证据"。

### 4.6 全局快捷键

| 快捷键 | 行为 |
|---|---|
| `Space` 长按 | 录音 |
| `Esc` | 取消录音、关闭抽屉 |
| `1`-`5` | 切换 5 个模板 Tab |
| `Cmd/Ctrl+C` | 复制当前 Tab 内容 |
| `Cmd/Ctrl+R` | 重新生成当前 Tab |

### 4.7 视觉风格

- **基调：** 浅色为主，深色字（避免投影屏过曝）。点缀色 `#6366F1`（靛紫蓝），区别于一票 ChatGPT 黑。
- **字体：** Inter（英）+ 思源黑体（中）。代码块和转录用等宽。
- **动效：** 只在 3 处加：录音波形、流式打字光标、Tab 切换 fade。
- **不做：** 花哨 hero 区、动画背景、暗色模式（72h 不值得）。

---

## 5. 72h 时间表与里程碑

### 5.1 三层优先级（不可让步的铁律）

| 层级 | 内容 | 完成时刻 | 含义 |
|---|---|---|---|
| **L1** | 录音 + 讯飞 ASR + 5 模板（无 RAG） + 双面板 UI + Vercel 上线 | T+24h | 没有 L1 = 没有产品。Day 1 结束没跑通就熬通宵补，绝不能进 L2。 |
| **L2** | RAG 文档上传 + Voyage embedding + pgvector 检索 + prompt 注入 | T+48h | 差异化主轴。L1 在 T+24h 没好，L2 全部砍掉。RAG 通过功能开关隐形。 |
| **L3** | 状态栏可视化 / Web Speech 兜底 / 引用溯源高亮 / 视觉打磨 / Demo 视频 | T+72h | 加分项。不是"必须做的"，是"还有时间就做的"。 |

**铁律：** T+24h 那个时间点，无论 L1 完不完成，**都不进 L2**。完成了就进，没完成就把 L1 修完为止——RAG 砍掉，演示叙事改成"5 模板同屏切换 + 成本可视化"也是完整产品。

### 5.2 详细时间表（T = 项目启动时刻）

```
═══ Day 1 (T+0 ~ T+24h)  ── 目标:产品最小闭环上线 ══════════════════════════════
T+0   ~ T+2h    🔧 同步开搞
                A: 仓库初始化、Next.js 15 脚手架、Prisma + Neon 接通、.env 配齐
                B: 讯飞账号 + DeepSeek 账号 + Voyage 账号开通、API key 测通

T+2h  ~ T+6h    🎙 ASR + LLM 接通
                A: /api/asr/stream 路由(讯飞 WS 转 SSE)、Recorder 客户端组件
                B: /api/templates/generate 路由(DeepSeek 流式)、5 模板 prompt

T+6h  ~ T+12h   🎨 双面板 UI 拼装
                A: 主页面布局(左转录右 Tab)、Push-to-Talk 交互、状态机
                B: 模板 Tab 渲染、流式打字光标、复制/重试按钮

T+12h ~ T+18h   ✅ L1 端到端联调
                两人合作:Recorder → ASR → 转录显示 → 点 Tab → LLM 流式 → 显示

T+18h ~ T+22h   🚀 部署 + 线上验证
                A: Vercel 部署、环境变量配置、PR Preview 测通
                B: 真手机/不同电脑访问线上,跑一遍 happy path

T+22h ~ T+24h   🚦 GO/NO-GO 检查点 #1
                ❑ 线上链接打开能录音
                ❑ 5 个模板都能流式输出
                ❑ 输出质量主观评估 ≥ 3/5
                ❑ 没有任何 console error 阻断流程
                通过 → 进 Day 2 (L2)
                未过 → Day 2 全员修 L1,L2 砍掉

═══ Day 2 (T+24h ~ T+48h)  ── 目标:RAG 接入 ════════════════════════════════════
T+24h ~ T+30h   📚 RAG 后端
                A: (Day 1 schema 已迁移)调通 pgvector 索引
                B: lib/rag/chunk.ts(分块) + lib/embedding/voyage.ts(embedding)

T+30h ~ T+36h   🔍 检索 + Prompt 注入
                A: lib/rag/retrieve.ts(pgvector)、改造 generate 路由注入 ragContext
                B: 5 模板 buildUserPrompt 加 ragContext 占位、retrieve 集成测试

T+36h ~ T+42h   🗂 文档管理 UI
                A: 抽屉组件、文档列表、上传/删除
                B: 上传后异步索引状态轮询、空状态/错误状态

T+42h ~ T+46h   ✅ L2 端到端联调
                上传项目背景 → 录音 → 切模板 → 输出包含文档关键词
                调 RAG 召回质量(top-k 数量、chunk 大小)

T+46h ~ T+48h   🚦 GO/NO-GO 检查点 #2
                ❑ 上传文档能成功索引
                ❑ 生成的文本"明显"用了文档内容(肉眼可见)
                ❑ 没文档时仍然能正常生成(透明降级)
                通过 → 进 Day 3 (L3)
                未过 → Day 3 全员修 L2

═══ Day 3 (T+48h ~ T+72h)  ── 目标:打磨 + Demo ═════════════════════════════════
T+48h ~ T+54h   ✨ L3 打磨
                A: 状态栏可视化(成本/延迟/准确度/RAG 注入提示)、键盘快捷键
                B: Web Speech 兜底实现 + 自动切换、引用溯源高亮

T+54h ~ T+60h   🎨 视觉打磨
                A: Logo + Header + Color tokens 统一、动效(波形/光标/Tab fade)
                B: 5 模板 prompt 二次调优、加 few-shot 如有必要

T+60h ~ T+66h   🐛 Bug Bash
                两人:3 种浏览器 × 5 种典型录音内容 × 5 个模板,找出所有边角问题
                优先修阻断性 bug、严重 UX 问题
                次要视觉问题列入"已知问题表",不修

T+66h ~ T+70h   🎬 Demo 演练 + 录像
                A: 写 90s 演示脚本、录视频、上传 B 站/YouTube
                B: 准备 demo 数据集(项目背景文档样本、录音文案样本)

T+70h ~ T+72h   📦 提交
                README.md 写完整(架构/技术栈/部署链接/Demo 视频/分工)
                确认线上稳定、提交比赛
```

### 5.3 双人分工原则

按"前端密度 vs 后端密度"切。A（你，偏前端）拿 UI/交互/部署。B（队友）拿 API/算法/数据。

| 任务类型 | 默认归属 | 备注 |
|---|---|---|
| Next.js Route Handler | B | A 做 client 那一半 |
| Prisma schema / DB / 迁移 | B | A 不碰 schema，避免 race |
| ASR 客户端逻辑（MediaRecorder）| A | 浏览器 API 是前端活 |
| ASR 服务端转发（讯飞 WS） | B | WS 鉴权和签名后端搞 |
| LLM prompt 设计 | B → A 评审 | B 写初版，A 用产品视角挑毛病 |
| UI 布局 / Tab / 抽屉 / 录音器 | A | 100% 前端 |
| 状态栏可视化 | A | 数据契约和 B 对齐 |
| 部署 / Vercel / 环境变量 | A | 链路你最熟 |
| 90s 演示脚本 + 录像 | A | 你定 demo 节奏 |

**协作约束：**

- **API 契约先定**：Day 1 的 T+0~T+2h，把 `/api/asr/stream` 和 `/api/templates/generate` 的请求/响应 SSE event 格式写在 spec 的 contract 区域，A 用 mock 数据先跑通 UI，B 后端落实后无缝切换。
- **Prisma schema 一次到位**：Day 1 开始就把 §3.1 的全部 schema 一次迁移完（包括 RAG 表）。Day 2 才加表会引发 Day 1 已部署 DB 的迁移冲突，72h 内不值得吃这个风险。
- **PR 制 + 互 review**：所有改动走 PR，但只做 5 分钟内的轻 review，重型改动靠口头同步。
- **每 6h 同步进度**：T+6/12/18/24/30/36/42/48 都对一次"我在哪、卡在哪、需要你什么"。

### 5.4 必须砍的功能（YAGNI 红牌区）

72h 内坚决不做的清单——任何时候有人提议都 reject：

- ❌ 用户注册 / OAuth（已选匿名 session）
- ❌ 移动端响应式（demo 用笔记本）
- ❌ 暗色模式
- ❌ i18n（中文优先）
- ❌ 真正的"输入法"形态（系统级、悬浮窗、浏览器插件）
- ❌ 多 session 切换 UI（一个 session 一辈子够用）
- ❌ 转录历史的搜索 / 标签 / 分类
- ❌ PDF / DOCX 解析（已确认纯文本 RAG）
- ❌ 模板的用户自定义编辑（V1 用预置）
- ❌ 单元测试覆盖率指标（只测 §2 列的 3 个纯函数）
- ❌ Lint / Prettier 严格化（ship over polish）
- ❌ Storybook / 设计系统抽象

### 5.5 风险登记

| 风险 | 可能性 | 影响 | 缓解 |
|---|---|---|---|
| 讯飞流式 WS 在 Vercel Edge Runtime 跑不通 | 中 | 高 | Day 1 用 Node Runtime 跑 Route Handler，不用 Edge |
| pgvector 在 Neon free tier 索引慢 / 限制 | 低 | 中 | 提前测，备用方案是裸 SQL 的 cosine 不带索引（数据小够用）|
| DeepSeek 流式输出 SSE 中文乱码 | 中 | 高 | Day 1 就联调，确保 `Content-Type: text/event-stream; charset=utf-8` 设对 |
| 麦克风权限在 HTTPS 之外不能用 | 低 | 高 | 只走 Vercel 线上 demo，不演示 localhost |
| 两个人改 Prisma schema 冲突 | 中 | 中 | 见 5.3，schema 一次到位 |
| RAG 检索召回质量差，"看不出 RAG 在工作" | 中 | 高 | T+42~46h 留给调 top-k 和 chunk 大小，必要时把"引用溯源"高亮做粗（直接显示用了哪段）|
| Demo 当天网络波动 | 低 | 极高 | 提前录 Demo 视频上传，现场翻车时切视频 |

---

## 6. API 契约（Day 1 T+2h 前必须冻结）

### 6.1 `POST /api/asr/stream`

**Request：**
- `Content-Type: application/octet-stream`
- Body: `ReadableStream<Uint8Array>`（MediaRecorder opus chunks）
- Cookie: `sessionId`（自动）

**Response：** SSE，事件序列：

```
event: partial
data: {"text": "上午开了一个", "confidence": 0.92}

event: partial
data: {"text": "上午开了一个会", "confidence": 0.94}

event: final
data: {"text": "上午开了一个会，讨论 Q2", "confidence": 0.96, "transcriptId": "ckxxx", "asrEngine": "xunfei"}

event: error
data: {"code": "ASR_TIMEOUT", "message": "讯飞超时", "fallback": "webspeech"}
```

### 6.2 `POST /api/templates/generate`

**Request：**
```json
{
  "templateId": "email",
  "transcriptId": "ckxxx",
  "useRag": true
}
```

**Response：** SSE，事件序列：

```
event: meta
data: {"ragChunkIds": ["c1", "c2"], "promptTokens": 412}

event: token
data: {"text": "尊敬"}

event: token
data: {"text": "的张总"}

event: done
data: {"outputId": "ckyyy", "outputTokens": 287, "costYuan": 0.003, "latencyMs": 1820}

event: error
data: {"code": "LLM_TIMEOUT", "message": "DeepSeek 超时"}
```

### 6.3 `POST /api/documents`

**Request：**
```json
{
  "title": "项目 X 路线图",
  "text": "Q2 优先级:..."
}
```

**Response（同步）：**
```json
{
  "documentId": "ckzzz",
  "status": "indexed",
  "chunks": 12
}
```

### 6.4 `GET /api/documents`

**Response：**
```json
{
  "documents": [
    {
      "id": "ckzzz",
      "title": "项目 X 路线图",
      "status": "indexed",
      "chunks": 12,
      "createdAt": "2026-05-23T14:05:00Z"
    }
  ]
}
```

### 6.5 `DELETE /api/documents/:id`

**Response：** `204 No Content`

---

## 7. 部署清单

| 项 | 平台 | 备注 |
|---|---|---|
| 应用 | Vercel | Production + PR Preview |
| 数据库 | Neon Postgres | 免费 tier，开 pgvector 扩展 |
| 域名 | Vercel 默认 `*.vercel.app` 即可 | 不投钱买自定义域名 |
| 环境变量 | Vercel Project Settings | `DATABASE_URL` / `XUNFEI_*` / `DEEPSEEK_API_KEY` / `VOYAGE_API_KEY` |
| Runtime | Node Runtime（不是 Edge） | 讯飞 WS 兼容性 |
| Demo 视频 | B 站 + YouTube | 双备份，提交时两个链接都给 |
| 提交物 | README + 部署链接 + Demo 视频 + 仓库链接 | 评委 30 秒内能上手 |

---

## 8. 完成定义（Definition of Done）

T+72h 提交时必须满足：

- ✅ Vercel 线上链接稳定可访问
- ✅ 5 个模板全部能流式输出
- ✅ 录音 → 转录 → 生成 闭环正常
- ✅ 状态栏 5 个指标实时更新（成本 / 延迟 / 准确度 / ASR 引擎 / RAG 注入提示）
- ✅ RAG 文档上传 + 索引 + 注入 闭环正常（L2 通过的话）
- ✅ Web Speech 兜底切换在讯飞失败时生效（L3 通过的话）
- ✅ README 写完整：架构图 + 技术栈 + 部署链接 + Demo 视频 + 分工
- ✅ Demo 视频 90s 内讲完核心叙事



