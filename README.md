# Shining-moon · 月光书库

> 一段口语 → 五种职场中文成稿 · 停麦即落定 · 可挂载私域知识库

把会议里随口讲的一段话，在停麦的瞬间同时落成 **会议纪要 / 商务邮件 / 周报 / 项目方案 / 钉钉消息** 五种文体；启用 RAG 后从你预先入库的内部资料里抓上下文，让产出贴近你团队的语境与术语口径。

为「语音输入法」赛道而做的 72 小时 hackathon 作品。整体视觉是月光下的旧书库 — Roman numerals、Latin folio labels、parchment / ink-teal / bronze 三色，以慢节奏的版面承载高速的语音输入。

## Live

- 部署在 Vercel（地址见仓库 Settings 或赛事提交页）
- 全程匿名 · 无登录 · 无持久化用户数据

## 项目亮点

- **自研讯飞 IAT 实时听写客户端** — 浏览器 AudioContext 采集 → Float32 实时重采样到 16k Int16LE → 1280 字节 / 40ms 切帧 → WebSocket 三段式协议（首帧 `status:0` + 中间帧 `status:1` + 末帧 `status:2`）；启用 `dwa:wpgs` 后按 `pgs:apd / rpl` 在前端做滚动文本拼接，做到字符级跟随的"墨迹未干"
- **五体并行流式生成** — 停麦瞬间并发触发 5 路 DeepSeek 流式调用，自实现 SSE `event:` / `data:` 解析器，逐 token 渲染，端到端落定时间 ≈ max(单路) 而非 sum
- **RAG 检索增强写作** — 文档切分 → Voyage v3 嵌入 1024 维 → Neon Postgres pgvector + HNSW 索引 → 生成时按 cosine top-k 注入 prompt
- **个人术语锁** — 对 ASR 输出强替换公司名 / 人名等专有词，零服务端开销，离线生效，本地存储不上传
- **口述改稿** — 在已生成稿上叠加语音指令做局部 diff 修改，保留未命中段落，支持撤销栈
- **健壮性细节** — 未配讯飞凭证无缝回退浏览器 SpeechRecognition；修复其静默期 auto-stop 导致的录音中断；纯 CSS box-shadow spotlight 实现新手引导；Zustand + 模块级闭包 ref 统一管理麦克风 / ASR 通道 / 五路生成流 / 撤销栈

## Stack

| 层 | 技术 |
| --- | --- |
| 框架 | Next.js 16.2 App Router · React 19.2 · Turbopack |
| 样式 | Tailwind CSS 4（`@theme inline`，无 config 文件） |
| 状态 | Zustand 5（细粒度 selector + module 闭包 ref） |
| 语音 | 讯飞 IAT 语音听写（WebSocket · HMAC-SHA256 签名 · 16k Int16LE PCM · `dwa:wpgs` 动态修正） |
| 降级 | Web Speech API（无 key 或讯飞通道开启失败时自动切换；自重启抵御静默 auto-stop） |
| 生成 | DeepSeek V3（OpenAI 兼容 · `stream_options.include_usage`） |
| RAG | Neon Postgres + pgvector（HNSW · cosine · 1024d） |
| 嵌入 | Voyage v3（1024 维） |
| 传输 | Server-Sent Events（`ReadableStream` · 可 `AbortController` 取消） |

## 架构概览

```
                      ┌─────────────────────────┐
   麦克风 ──PCM──▶   │ AudioContext 采集 / 重采样 │
                      └────────────┬────────────┘
                                   │ 16k Int16LE 帧
                                   ▼
                      ┌─────────────────────────┐
                      │ Xunfei IAT WebSocket    │ ◀── /api/asr/sign
                      │  pgs:apd / rpl 拼接     │     (HMAC-SHA256)
                      └────────────┬────────────┘
                                   │ finalText
                                   ▼
                      ┌─────────────────────────┐    ┌────────────┐
                      │ Zustand workspace store │ ◀──│ 术语锁 / 词库│
                      └────────────┬────────────┘    └────────────┘
                                   │ 停麦触发
                ┌──────┬───────────┼──────────┬──────┐
                ▼      ▼           ▼          ▼      ▼
              纪要   邮件         周报      方案    钉钉   ← 5 路并发
                │      │           │          │      │
                └──────┴───────────┼──────────┴──────┘
                                   │ SSE token stream
                                   ▼
                       DeepSeek V3 ←── RAG 注入（pgvector top-k）
```

## 本地开发

```bash
pnpm install
cp .env.example .env.local   # 按需填 key，留空也能跑
pnpm dev                     # http://localhost:3000
```

四组 key 互相独立，任意子集都能跑：

| 变量 | 不配的行为 |
| --- | --- |
| `DEEPSEEK_API_KEY` | `/api/generate` 走本地模板拼接；不消耗 token |
| `XUNFEI_APP_ID` / `XUNFEI_API_KEY` / `XUNFEI_API_SECRET` | 录音直接走浏览器 Web Speech |
| `DATABASE_URL` | RAG 入档 / 检索全部停用，生成不带上下文 |
| `VOYAGE_API_KEY` | 同上 |

启用 RAG 前需在 Neon 控制台执行一次：

```sql
CREATE EXTENSION IF NOT EXISTS vector;
-- 然后跑 lib/rag/schema.sql
```

## 命令

```bash
pnpm dev      # Turbopack 开发服
pnpm build    # 生产构建
pnpm start    # 跑生产构建
pnpm lint     # ESLint（eslint-config-next）
```

## 关键路径速览

| 入口 | 责任 |
| --- | --- |
| [app/page.tsx](app/page.tsx) | 单页主入口，串起转录区 / 生成区 / 候选 / 改稿 |
| [lib/workspace-store.ts](lib/workspace-store.ts) | Zustand 中央状态，麦克风、ASR、五路生成、撤销栈 |
| [lib/asr/xunfei-client.ts](lib/asr/xunfei-client.ts) | 讯飞 IAT WebSocket 客户端 + PCM 重采样 + pgs 滚动拼接 |
| [app/api/asr/sign/route.ts](app/api/asr/sign/route.ts) | IAT 鉴权签名（HMAC-SHA256 + base64 authorization） |
| [app/api/generate/route.ts](app/api/generate/route.ts) | DeepSeek 流式生成 + RAG 注入 + SSE 转发 |
| [lib/rag/](lib/rag/) | 切分 / 嵌入 / 入库 / 检索 |
| [lib/templates.ts](lib/templates.ts) | 五种文体的 prompt 模板 |
| [components/folio/onboarding-tour.tsx](components/folio/onboarding-tour.tsx) | 首次访问引导（box-shadow spotlight） |

## 文档

- 设计稿：[docs/superpowers/specs/2026-05-23-shining-moon-design.md](docs/superpowers/specs/2026-05-23-shining-moon-design.md)
- 实施计划：[docs/superpowers/plans/2026-05-23-shining-moon.md](docs/superpowers/plans/2026-05-23-shining-moon.md)
- 三分钟 demo 脚本：[docs/superpowers/demo-script.md](docs/superpowers/demo-script.md)

## 已知限制

- 单租户匿名会话，刷新页面状态丢失；不存任何 PII
- 无自动化测试套件 — 验证靠 `pnpm build` + 浏览器手测
- RAG 相似度阈值固定 0.2，跨领域语料下可能漏检；调阈值需改 `lib/rag/retrieve.ts`
- ScriptProcessorNode 已被浏览器标记 deprecated，仍可用；后续可迁移 AudioWorklet
- 成本计量按 DeepSeek V3 当前公开价（¥1 / ¥2 每百万 token，输入 / 输出），换模型需改 `lib/cost.ts`

## License

MIT — hackathon 作品，代码随便看随便用。
