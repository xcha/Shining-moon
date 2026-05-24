# Shining-moon · 月光书库

> 一段口语 → 五种职场中文成稿 · 可挂载知识库

把会议里随口说的一段话,在 30 秒内变成会议纪要 / 商务邮件 / 周报 / 项目方案 / 钉钉消息;开启 RAG 后会从你预先入库的内部资料里抓上下文,让产出更贴近你公司的语境。

为「语音输入法」赛道而做的 72 小时 hackathon 作品。整体视觉是月光下的旧书库 — Roman numerals、Latin folio labels、parchment / ink-teal / bronze 三色,慢节奏对快节奏的语音输入。

## Live

- 部署在 Vercel(地址见仓库 Settings 或赛事提交页)
- 全程匿名 · 无登录 · 无持久化用户数据

## Stack

| 层 | 技术 |
| --- | --- |
| 框架 | Next.js 16.2 App Router · React 19.2 · Turbopack |
| 样式 | Tailwind CSS 4(`@theme inline`,无 config 文件) |
| 状态 | Zustand 5(细粒度 selector + module 闭包) |
| 语音 | 讯飞 RTASR(WebSocket · HMAC-SHA1 签名 · 16k Int16 PCM) |
| 降级 | Web Speech API(无 key 或讯飞 8s 内无回包时自动切换) |
| 生成 | DeepSeek V3(OpenAI 兼容 · `stream_options.include_usage`) |
| RAG | Neon Postgres + pgvector(HNSW · cosine · 1024d) |
| 嵌入 | Voyage v3(1024 维) |
| 传输 | Server-Sent Events(`ReadableStream` · 可 `AbortController` 取消) |

## 本地开发

```bash
pnpm install
cp .env.example .env.local   # 按需填 key,留空也能跑
pnpm dev                     # http://localhost:3000
```

四组 key 互相独立,任意子集都能跑:

| 变量 | 不配的行为 |
| --- | --- |
| `DEEPSEEK_API_KEY` | `/api/generate` 走本地模板拼接;不消耗 token |
| `XUNFEI_APP_ID` / `XUNFEI_API_KEY` | 录音直接走浏览器 Web Speech |
| `DATABASE_URL` | RAG 入档/检索全部停用,生成不带上下文 |
| `VOYAGE_API_KEY` | 同上 |

启用 RAG 前需在 Neon 控制台执行一次:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
-- 然后跑 lib/rag/schema.sql
```

## 命令

```bash
pnpm dev      # Turbopack 开发服
pnpm build    # 生产构建
pnpm start    # 跑生产构建
pnpm lint     # ESLint(eslint-config-next)
```

## 文档

- 设计稿:[docs/superpowers/specs/2026-05-23-shining-moon-design.md](docs/superpowers/specs/2026-05-23-shining-moon-design.md)
- 实施计划:[docs/superpowers/plans/2026-05-23-shining-moon.md](docs/superpowers/plans/2026-05-23-shining-moon.md)
- 三分钟 demo 脚本:[docs/superpowers/demo-script.md](docs/superpowers/demo-script.md)

## 已知限制

- 单租户匿名会话,刷新页面状态丢失;不存任何 PII
- 无自动化测试套件 — 验证靠 `pnpm build` + 浏览器手测
- RAG 相似度阈值固定 0.2,跨领域语料下可能漏检;调阈值需改 `lib/rag/retrieve.ts`
- 讯飞 fallback 触发时长固定 8s,弱网会先吃满超时再切 Web Speech
- 成本计量按 DeepSeek V3 当前公开价(¥1 / ¥2 每百万 token,输入/输出),换模型需改 `lib/cost.ts`

## License

MIT — hackathon 作品,代码随便看随便用。
