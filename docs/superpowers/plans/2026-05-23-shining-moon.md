# Shining-moon Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Shining-moon, an AI voice workspace that turns one spoken paragraph into 5 different professional Chinese text formats (meeting minutes / email / weekly / proposal / DingTalk message), with optional RAG context injection from user-uploaded text documents. Ship to Vercel within 72h.

**Architecture:** Next.js 16 App Router single-process full-stack app. Browser captures audio via `AudioContext` + `ScriptProcessorNode` (16k PCM) → POSTs streaming body to `/api/asr/stream` which proxies to 讯飞 streaming WebSocket and returns SSE. User clicks a template Tab → POST to `/api/templates/generate` which retrieves top-k pgvector chunks (RAG), builds the prompt, streams DeepSeek tokens back as SSE. RAG documents are chunked, embedded with Voyage, stored in Neon Postgres with pgvector. All persistence keyed by an anonymous `sessionId` cookie.

**Tech Stack:** Next.js 16.2.6 App Router (Node runtime) · React 19.2 · TypeScript · Prisma 5 · Neon Postgres + pgvector · Voyage AI embeddings · DeepSeek V3 LLM · 讯飞 streaming ASR + Web Speech API fallback · Tailwind CSS 4 (CSS-first `@theme`) · Vitest · pnpm · Vercel.

**Working directory:** All commands run from `Shining-moon/` (the Next.js project root, nested inside the outer git repo `e:\Code\Shining-moon\`). Git operations work transparently — `git` searches up for `.git/`, which lives at the outer root. All file paths in this plan are relative to `Shining-moon/`.

**Spec:** [docs/superpowers/specs/2026-05-23-shining-moon-design.md](../specs/2026-05-23-shining-moon-design.md)

**Starting point:** A `create-next-app` scaffold already exists in `Shining-moon/` with Next 16.2.6, React 19.2.4, Tailwind 4, ESLint flat config, TypeScript strict, and a `pnpm-workspace.yaml` (used only for `ignoredBuiltDependencies`, not a real workspace). Task 1 audits and extends this scaffold rather than creating it from scratch.

---

## File Structure

All paths below are relative to `Shining-moon/` (the Next.js project root). The repo layout the engineer will end up with:

```
Shining-moon/                                   # Next.js project root + working dir
├── app/
│   ├── layout.tsx                              # Root layout (overwritten in Task 1)
│   ├── page.tsx                                # Main workspace (overwritten in Task 1, fleshed out in Task 15)
│   ├── globals.css                             # Tailwind 4 import + @theme tokens
│   ├── favicon.ico                             # (kept from scaffold)
│   └── api/
│       ├── asr/stream/route.ts                 # POST: 讯飞 WS proxy → SSE
│       ├── templates/generate/route.ts         # POST: DeepSeek stream → SSE (with RAG)
│       ├── transcripts/manual/route.ts         # POST: write Web Speech result (Phase 3)
│       ├── documents/route.ts                  # GET (list), POST (create+index)
│       └── documents/[id]/route.ts             # DELETE
├── components/
│   ├── recorder.tsx                            # Push-to-talk recorder UI + state machine
│   ├── transcript-panel.tsx                    # Left panel: live partial / final text
│   ├── template-tabs.tsx                       # Right panel: 5 Tabs with lazy generation
│   ├── document-drawer.tsx                     # Right-side drawer for RAG docs
│   ├── status-bar.tsx                          # Bottom bar: cost / latency / accuracy / engine / RAG
│   └── header.tsx                              # Top bar with logo + drawer trigger
├── lib/
│   ├── asr/xunfei.ts                           # Server-side: 讯飞 WS client
│   ├── asr/webspeech.ts                        # Client-side: Web Speech fallback
│   ├── llm/deepseek.ts                         # DeepSeek streaming chat
│   ├── embedding/voyage.ts                     # Voyage batch embedding
│   ├── rag/chunk.ts                            # Pure: split text into ~512-token chunks
│   ├── rag/retrieve.ts                         # pgvector top-k retrieval (raw SQL)
│   ├── templates/types.ts                      # TemplateDef interface
│   ├── templates/registry.ts                   # 5 templates with prompts
│   ├── session/anonymous.ts                    # Read/write sessionId cookie
│   ├── sse.ts                                  # SSE write helpers
│   ├── cost.ts                                 # Token → ¥ calculator
│   └── db/prisma.ts                            # Prisma client singleton
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│       └── <timestamp>_init/migration.sql
├── tests/
│   ├── sanity.test.ts
│   ├── chunk.test.ts
│   ├── templates.test.ts
│   ├── cost.test.ts
│   └── retrieve.test.ts
├── docs/
│   └── superpowers/
│       ├── plans/2026-05-23-shining-moon.md    # this plan
│       ├── specs/2026-05-23-shining-moon-design.md
│       ├── checkpoints.md                      # decision log (created in Task 18)
│       └── demo-script.md                      # 3-min script (created in Task 33)
├── public/
│   └── moon.svg                                # logo (created in Task 1; other create-next-app SVGs deleted)
├── .env.example                                # (created in Task 1)
├── .env.local                                  # gitignored secrets (created in Task 3)
├── .gitignore                                  # (extended in Task 1)
├── eslint.config.mjs                           # (kept from scaffold)
├── next.config.ts                              # (extended in Task 1)
├── next-env.d.ts                               # (kept from scaffold)
├── package.json                                # (extended in Task 1)
├── pnpm-workspace.yaml                         # (kept — only `ignoredBuiltDependencies`)
├── postcss.config.mjs                          # (kept from scaffold — Tailwind 4 plugin)
├── tsconfig.json                               # (kept from scaffold)
├── vitest.config.ts                            # (created in Task 2)
├── vercel.json                                 # (created in Task 17)
└── README.md                                   # (rewritten in Task 34)
```

Files NOT in this plan (intentionally absent):
- No `tailwind.config.ts` — Tailwind 4 reads tokens from `app/globals.css` `@theme` block, not a JS config.
- No `autoprefixer` — Tailwind 4's `@tailwindcss/postcss` plugin handles vendor prefixes.
- No `next-env.d.ts` edits — Next.js owns this file.

---

## Phase Map

- **Phase 0 — Foundation (T+0 → T+2h)** · Tasks 1–5 · Scaffolding, DB, env, helpers
- **Phase 1 — L1 Core Loop (T+2h → T+24h)** · Tasks 6–18 · Voice → Transcript → 5 Templates → Vercel
- **Phase 2 — L2 RAG (T+24h → T+48h)** · Tasks 19–26 · Documents → Chunk → Embed → Retrieve → Inject
- **Phase 3 — L3 Polish (T+48h → T+72h)** · Tasks 27–35 · Fallback, citations, polish, demo, submit

Each phase ends in a GO/NO-GO checkpoint. Skip the next phase if the gate fails — see spec §5.1.

---

## Phase 0 — Foundation

### Task 1: Audit and extend the existing create-next-app scaffold

The user already ran `npx create-next-app` inside `Shining-moon/`, producing Next 16.2.6 + React 19.2.4 + Tailwind 4 + ESLint flat config + TypeScript strict + a `pnpm-workspace.yaml` (only used for `ignoredBuiltDependencies: [sharp, unrs-resolver]`). This task does NOT recreate from scratch — it extends the scaffold with the deps, scripts, theme tokens, env template, and config flags this project needs.

**Files:**
- Modify: `package.json`, `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `next.config.ts`, `.gitignore`
- Create: `.env.example`
- Delete: `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg` (keep `public/moon.svg` — already on disk)
- Keep as-is: `tsconfig.json`, `postcss.config.mjs`, `eslint.config.mjs`, `pnpm-workspace.yaml`, `next-env.d.ts`

- [ ] **Step 1: Confirm the scaffold is in the expected state**

Run from `Shining-moon/`:
```bash
cat package.json | grep -E '"next"|"react"|"tailwindcss"'
ls public
test -f tsconfig.json && test -f postcss.config.mjs && test -f eslint.config.mjs && echo OK
```
Expected: `next` is `16.2.6`, `react` is `19.2.4`, `tailwindcss` is `^4`. `public/` lists `file.svg globe.svg moon.svg next.svg vercel.svg window.svg`. Last line prints `OK`. If any expectation fails, STOP and reconcile with the user.

- [ ] **Step 2: Replace `package.json` with the extended version**

```json
{
  "name": "shining-moon",
  "version": "0.1.0",
  "private": true,
  "packageManager": "pnpm@9.12.0",
  "scripts": {
    "dev": "next dev",
    "build": "prisma generate && next build",
    "start": "next start",
    "lint": "eslint",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:migrate": "prisma migrate dev",
    "db:generate": "prisma generate",
    "postinstall": "prisma generate"
  },
  "dependencies": {
    "next": "16.2.6",
    "react": "19.2.4",
    "react-dom": "19.2.4",
    "@prisma/client": "5.22.0",
    "ws": "8.18.0",
    "clsx": "2.1.1"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "@types/ws": "8.5.13",
    "eslint": "^9",
    "eslint-config-next": "16.2.6",
    "prisma": "5.22.0",
    "tailwindcss": "^4",
    "tsx": "4.19.2",
    "typescript": "^5",
    "vitest": "2.1.5"
  }
}
```

Notes: `name` changes from create-next-app's `app` to `shining-moon`. `lint` stays as the scaffold's `eslint` (not `next lint` — Next 16 ships flat-config ESLint). `postinstall` runs `prisma generate` so deploys never miss client generation. We keep Tailwind 4 (`^4` + `@tailwindcss/postcss`); no `tailwind.config.ts`, no `autoprefixer`.

- [ ] **Step 3: Install the new dependencies**

```bash
pnpm install
```
Expected: `+ @prisma/client 5.22.0`, `+ prisma 5.22.0`, `+ ws 8.18.0`, `+ clsx 2.1.1`, `+ vitest 2.1.5`, `+ tsx 4.19.2`, `+ @types/ws 8.5.13` in the diff. The `postinstall` script will fail with `Could not find a schema.prisma file` — that's expected; Task 3 creates it.

- [ ] **Step 4: Extend `next.config.ts`**

Replace the file with:
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["ws"],
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
};

export default nextConfig;
```

`serverExternalPackages: ["ws"]` keeps the `ws` native module out of the client bundle. `bodySizeLimit: "8mb"` allows the document upload (Phase 2) up to 8 MB.

- [ ] **Step 5: Add brand tokens to `app/globals.css`**

Replace the file with:
```css
@import "tailwindcss";

:root {
  --background: #ffffff;
  --foreground: #0f172a;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-brand: #6366F1;
  --color-brand-soft: #EEF2FF;
  --font-sans: "Inter", "Source Han Sans CN", system-ui, sans-serif;
}

html, body { height: 100%; }
body {
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}
```

Why: Tailwind 4 reads design tokens from the `@theme` block at build time, not from a JS config. `--color-brand` makes `bg-brand`, `text-brand`, `border-brand` work in JSX (used heavily in Tasks 8/13/14/25/28/29). `--color-brand-soft` enables `bg-brand-soft` for hover states.

- [ ] **Step 6: Replace `app/layout.tsx`**

Replace the file with:
```tsx
import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Shining-moon · 语音工作台",
  description: "说一句话,产出 5 种职场文体",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
```

This drops the create-next-app Geist font imports and `<html lang="en">` for a Chinese-only project.

- [ ] **Step 7: Replace `app/page.tsx`**

Replace the file with:
```tsx
export default function Page() {
  return <main className="grid place-items-center min-h-screen">Shining-moon scaffold OK</main>;
}
```

Phase 1 (Task 15) replaces this with the real workspace UI.

- [ ] **Step 8: Trim `public/`**

```bash
rm public/file.svg public/globe.svg public/next.svg public/vercel.svg public/window.svg
```
Expected: `ls public` now shows only `moon.svg`. (The user's `moon.svg` is already on disk — don't re-create it.)

- [ ] **Step 9: Extend `.gitignore`**

The scaffold's `.gitignore` already covers `/node_modules`, `/.next`, `.env*`. Append our project-specific lines so the file ends with these blocks:

```
# project additions
.vercel
prisma/migrations/dev.db*
*.log
```

- [ ] **Step 10: Create `.env.example`**

```
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require"
XUNFEI_APP_ID=""
XUNFEI_API_KEY=""
XUNFEI_API_SECRET=""
DEEPSEEK_API_KEY=""
VOYAGE_API_KEY=""
```

- [ ] **Step 11: Verify dev server boots**

```bash
pnpm dev
```
Expected: `▲ Next.js 16.2.6 - Local: http://localhost:3000`. Open in browser → see "Shining-moon scaffold OK". Stop server (Ctrl+C).

If the server fails because `postinstall`'s `prisma generate` ran without a schema, run `pnpm dev` directly — the prisma generate failure is harmless until Task 3.

- [ ] **Step 12: Commit**

```bash
git add -A
git commit -m "feat: extend create-next-app scaffold for Shining-moon"
```

---

### Task 2: Wire up Vitest

**Files:**
- Create: `vitest.config.ts`, `tests/sanity.test.ts`

- [ ] **Step 1: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: false,
  },
  resolve: {
    alias: { "@": new URL("./", import.meta.url).pathname },
  },
});
```

- [ ] **Step 2: Write the failing test**

`tests/sanity.test.ts`:
```ts
import { describe, it, expect } from "vitest";

describe("sanity", () => {
  it("runs vitest", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 3: Run tests**

```bash
pnpm test
```
Expected: ` ✓ tests/sanity.test.ts (1)` — 1 passed.

- [ ] **Step 4: Commit**

```bash
git add vitest.config.ts tests/sanity.test.ts
git commit -m "test: wire up vitest"
```

---

### Task 3: Prisma schema + Neon migration

**Files:**
- Create: `prisma/schema.prisma`, `.env.local`
- Modify: `package.json` (already has prisma scripts from Task 1)

- [ ] **Step 1: Provision Neon Postgres**

Sign in to https://console.neon.tech → create project `shining-moon` (region: AWS Singapore for low CN latency) → copy connection string.

In Neon SQL Editor, run once to enable extension:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

- [ ] **Step 2: Write `.env.local`**

```
DATABASE_URL="postgresql://<user>:<pass>@<host>/<db>?sslmode=require"
XUNFEI_APP_ID=""
XUNFEI_API_KEY=""
XUNFEI_API_SECRET=""
DEEPSEEK_API_KEY=""
VOYAGE_API_KEY=""
```

Replace `DATABASE_URL` with the Neon string. Leave API keys empty for now.

- [ ] **Step 3: Create `prisma/schema.prisma`**

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [vector]
}

model Session {
  id        String   @id
  createdAt DateTime @default(now())

  documents   Document[]
  transcripts Transcript[]
}

model Document {
  id        String   @id @default(cuid())
  sessionId String
  title     String
  text      String
  status    String   @default("indexed") // "indexed" | "failed"
  createdAt DateTime @default(now())

  session Session          @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  chunks  DocumentChunk[]

  @@index([sessionId])
}

model DocumentChunk {
  id         String                       @id @default(cuid())
  documentId String
  ordinal    Int
  content    String
  embedding  Unsupported("vector(1024)")?
  createdAt  DateTime                     @default(now())

  document Document @relation(fields: [documentId], references: [id], onDelete: Cascade)

  @@index([documentId])
}

model Transcript {
  id        String   @id @default(cuid())
  sessionId String
  text      String
  engine    String   // "xunfei" | "webspeech"
  createdAt DateTime @default(now())

  session Session            @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  outputs GeneratedOutput[]

  @@index([sessionId])
}

model GeneratedOutput {
  id           String   @id @default(cuid())
  transcriptId String
  templateId   String
  content      String
  promptTokens Int      @default(0)
  outputTokens Int      @default(0)
  ragChunks    Int      @default(0)
  createdAt    DateTime @default(now())

  transcript Transcript @relation(fields: [transcriptId], references: [id], onDelete: Cascade)

  @@unique([transcriptId, templateId])
  @@index([transcriptId])
}
```

- [ ] **Step 4: Generate first migration**

```bash
npx prisma migrate dev --name init
```
Expected: `prisma/migrations/<ts>_init/migration.sql` created; client generated.

- [ ] **Step 5: Add HNSW index migration**

Create `prisma/migrations/<ts>_hnsw_index/migration.sql` (use `npx prisma migrate dev --create-only --name hnsw_index` to scaffold, then replace contents):

```sql
CREATE INDEX IF NOT EXISTS "DocumentChunk_embedding_hnsw_idx"
ON "DocumentChunk"
USING hnsw (embedding vector_cosine_ops);
```

Apply:
```bash
npx prisma migrate dev
```
Expected: migration `hnsw_index` applied.

- [ ] **Step 6: Sanity check schema in DB**

```bash
npx prisma db execute --stdin <<< "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1;"
```
Expected output includes: `Document`, `DocumentChunk`, `GeneratedOutput`, `Session`, `Transcript`.

- [ ] **Step 7: Commit**

```bash
git add prisma/
git commit -m "feat(db): prisma schema + pgvector HNSW index"
```

---

### Task 4: Prisma client singleton + session helper + SSE helper

**Files:**
- Create: `lib/db/prisma.ts`, `lib/session/anonymous.ts`, `lib/sse.ts`

- [ ] **Step 1: Create `lib/db/prisma.ts`**

```ts
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ log: ["warn", "error"] });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

- [ ] **Step 2: Create `lib/session/anonymous.ts`**

```ts
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";

const COOKIE = "sm_sid";
const ONE_YEAR = 60 * 60 * 24 * 365;

export async function getOrCreateSessionId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  if (existing) {
    await prisma.session.upsert({
      where: { id: existing },
      update: {},
      create: { id: existing },
    });
    return existing;
  }
  const id = randomUUID();
  jar.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ONE_YEAR,
  });
  await prisma.session.create({ data: { id } });
  return id;
}
```

- [ ] **Step 3: Create `lib/sse.ts`**

```ts
export type SSEEvent = { event?: string; data: unknown };

export function sseEncoder() {
  const encoder = new TextEncoder();
  return (e: SSEEvent) => {
    const lines: string[] = [];
    if (e.event) lines.push(`event: ${e.event}`);
    const payload = typeof e.data === "string" ? e.data : JSON.stringify(e.data);
    lines.push(`data: ${payload}`);
    lines.push("", "");
    return encoder.encode(lines.join("\n"));
  };
}

export const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
} as const;
```

- [ ] **Step 4: Commit**

```bash
git add lib/
git commit -m "feat(lib): prisma singleton, anonymous session, sse encoder"
```

---

### Task 5: Cost calculator (TDD)

**Files:**
- Create: `lib/cost.ts`, `tests/cost.test.ts`

- [ ] **Step 1: Write failing test**

`tests/cost.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { estimateCost, formatCNY } from "@/lib/cost";

describe("estimateCost", () => {
  it("computes deepseek cost in CNY", () => {
    // deepseek-chat: ¥1/M input, ¥2/M output (rough public list price)
    const c = estimateCost({ promptTokens: 1_000_000, outputTokens: 1_000_000 });
    expect(c).toBeCloseTo(3.0, 4);
  });

  it("scales linearly with tokens", () => {
    const small = estimateCost({ promptTokens: 1_000, outputTokens: 0 });
    const big = estimateCost({ promptTokens: 10_000, outputTokens: 0 });
    expect(big / small).toBeCloseTo(10, 4);
  });

  it("formats CNY with 4 decimals when under 1元", () => {
    expect(formatCNY(0.0123)).toBe("¥0.0123");
  });

  it("formats CNY with 2 decimals when ≥ 1元", () => {
    expect(formatCNY(12.345)).toBe("¥12.35");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm test -- cost
```
Expected: FAIL — `Cannot find module '@/lib/cost'`.

- [ ] **Step 3: Implement `lib/cost.ts`**

```ts
const DEEPSEEK_INPUT_PER_M = 1.0;  // ¥ per 1M input tokens
const DEEPSEEK_OUTPUT_PER_M = 2.0; // ¥ per 1M output tokens

export function estimateCost(args: {
  promptTokens: number;
  outputTokens: number;
}): number {
  return (
    (args.promptTokens / 1_000_000) * DEEPSEEK_INPUT_PER_M +
    (args.outputTokens / 1_000_000) * DEEPSEEK_OUTPUT_PER_M
  );
}

export function formatCNY(value: number): string {
  if (value < 1) return `¥${value.toFixed(4)}`;
  return `¥${value.toFixed(2)}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
pnpm test -- cost
```
Expected: PASS — 4 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/cost.ts tests/cost.test.ts
git commit -m "feat(lib): cost calculator with TDD"
```

---

## Phase 1 — L1 Core Loop

**目标(T+2h → T+24h):** 用户能按住空格说话, 实时看到转写, 点击 5 个模板 Tab 中任意一个, 看到流式生成的文本 — 部署到 Vercel。RAG 和降级留到 Phase 2/3。

---

### Task 6: 讯飞 WebSocket 客户端封装

**Files:**
- Create: `lib/asr/xunfei.ts`

讯飞 RTASR 鉴权: 用 `appId + ts + signa(HMAC-SHA1(appId+ts, apiKey))` 拼接 URL query。我们写一个最小可用的 WS 包装器, 暴露 `connect / sendAudio / close` 和一个 `onResult` 回调。

- [ ] **Step 1: 创建 `lib/asr/xunfei.ts`**

```ts
import crypto from "node:crypto";
import WebSocket from "ws";

const RTASR_HOST = "wss://rtasr.xfyun.cn/v1/ws";

export type XfChunk = { text: string; isFinal: boolean };

function buildUrl(appId: string, apiKey: string): string {
  const ts = Math.floor(Date.now() / 1000).toString();
  const md5 = crypto.createHash("md5").update(appId + ts).digest("hex");
  const signa = crypto
    .createHmac("sha1", apiKey)
    .update(md5)
    .digest("base64");
  const qs = new URLSearchParams({ appid: appId, ts, signa });
  return `${RTASR_HOST}?${qs.toString()}`;
}

// 讯飞 RTASR 返回结构(简化): data.cn.st.rt[].ws[].cw[].w 拼接为文本; data.cn.st.type === "0" 即 final
function parseFrame(raw: string): XfChunk | null {
  try {
    const obj = JSON.parse(raw);
    if (obj.action === "started" || obj.action === "result" === false) return null;
    const dataStr = obj.data;
    if (!dataStr) return null;
    const data = typeof dataStr === "string" ? JSON.parse(dataStr) : dataStr;
    const st = data?.cn?.st;
    if (!st) return null;
    const text = (st.rt ?? [])
      .flatMap((r: any) => r.ws ?? [])
      .flatMap((w: any) => w.cw ?? [])
      .map((c: any) => c.w)
      .join("");
    return { text, isFinal: st.type === "0" };
  } catch {
    return null;
  }
}

export type XfSession = {
  send: (pcm: Buffer) => void;
  end: () => void;
  closed: Promise<void>;
};

export function openXunfei(opts: {
  appId: string;
  apiKey: string;
  onResult: (c: XfChunk) => void;
  onError: (e: Error) => void;
}): Promise<XfSession> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(buildUrl(opts.appId, opts.apiKey));
    let opened = false;

    const closed = new Promise<void>((res) => ws.on("close", () => res()));

    ws.on("open", () => {
      opened = true;
      resolve({
        send: (pcm: Buffer) => {
          if (ws.readyState === ws.OPEN) ws.send(pcm);
        },
        end: () => {
          if (ws.readyState === ws.OPEN) ws.send('{"end": true}');
        },
        closed,
      });
    });

    ws.on("message", (data) => {
      const txt = typeof data === "string" ? data : data.toString("utf8");
      const chunk = parseFrame(txt);
      if (chunk) opts.onResult(chunk);
    });

    ws.on("error", (err) => {
      if (!opened) reject(err);
      opts.onError(err as Error);
    });
  });
}
```

- [ ] **Step 2: 提交**

```bash
git add lib/asr/xunfei.ts
git commit -m "feat(asr): xunfei rtasr ws client"
```

---

### Task 7: `/api/asr/stream` SSE 代理路由

**Files:**
- Create: `app/api/asr/stream/route.ts`

请求体: 浏览器 `fetch` 把 16k/16bit/单声道 PCM 以 chunked body 流式发上来。响应: SSE, 事件 `partial` / `final` / `done` / `error`。

- [ ] **Step 1: 创建路由**

```ts
import { NextRequest } from "next/server";
import { openXunfei } from "@/lib/asr/xunfei";
import { sseEncoder, SSE_HEADERS } from "@/lib/sse";
import { getOrCreateSessionId } from "@/lib/session/anonymous";
import { prisma } from "@/lib/db/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const sessionId = await getOrCreateSessionId();
  const enc = sseEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: Parameters<typeof enc>[0]) => controller.enqueue(enc(e));

      let finalText = "";
      try {
        const xf = await openXunfei({
          appId: process.env.XUNFEI_APP_ID!,
          apiKey: process.env.XUNFEI_API_KEY!,
          onResult: (c) => {
            if (c.isFinal) finalText += c.text;
            send({ event: c.isFinal ? "final" : "partial", data: { text: c.text } });
          },
          onError: (err) => send({ event: "error", data: { message: err.message } }),
        });

        const reader = req.body!.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) xf.send(Buffer.from(value));
        }
        xf.end();
        await xf.closed;

        const t = await prisma.transcript.create({
          data: { sessionId, text: finalText, engine: "xunfei" },
        });
        send({ event: "done", data: { transcriptId: t.id, text: finalText } });
      } catch (err: any) {
        send({ event: "error", data: { message: err?.message ?? "asr failed" } });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/asr/stream/route.ts
git commit -m "feat(api): /api/asr/stream sse proxy to xunfei"
```

---

### Task 8: 录音器 UI + 状态机 (`recorder.tsx`)

**Files:**
- Create: `components/recorder.tsx`

状态机: `idle → recording → uploading → done | error`。空格按住触发, 松开结束。MediaRecorder 用浏览器原生 Opus, 服务端目前先按 PCM 协议处理(讯飞需要 16k pcm); 这里做最小可用版: 用 `AudioContext` + `ScriptProcessorNode` 直接拿 PCM。

- [ ] **Step 1: 创建 `components/recorder.tsx`**

```tsx
"use client";
import { useEffect, useRef, useState } from "react";

type State = "idle" | "recording" | "uploading" | "done" | "error";

export type RecorderEvents = {
  onPartial: (text: string) => void;
  onFinal: (transcriptId: string, text: string) => void;
  onError: (msg: string) => void;
};

function downsample(buf: Float32Array, srcRate: number, dstRate: number): Int16Array {
  if (srcRate === dstRate) return floatToPcm16(buf);
  const ratio = srcRate / dstRate;
  const outLen = Math.floor(buf.length / ratio);
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const v = buf[Math.floor(i * ratio)];
    out[i] = Math.max(-1, Math.min(1, v)) * 0x7fff;
  }
  return out;
}

function floatToPcm16(buf: Float32Array): Int16Array {
  const out = new Int16Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const v = Math.max(-1, Math.min(1, buf[i]));
    out[i] = v * 0x7fff;
  }
  return out;
}

export function Recorder({ onPartial, onFinal, onError }: RecorderEvents) {
  const [state, setState] = useState<State>("idle");
  const ctxRef = useRef<AudioContext | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const writerRef = useRef<WritableStreamDefaultWriter | null>(null);

  async function start() {
    if (state !== "idle") return;
    setState("recording");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      procRef.current = proc;

      const ts = new TransformStream();
      writerRef.current = ts.writable.getWriter();

      proc.onaudioprocess = (e) => {
        const f = e.inputBuffer.getChannelData(0);
        const pcm = downsample(f, ctx.sampleRate, 16000);
        writerRef.current?.write(new Uint8Array(pcm.buffer)).catch(() => {});
      };
      src.connect(proc);
      proc.connect(ctx.destination);

      const resp = await fetch("/api/asr/stream", {
        method: "POST",
        body: ts.readable as any,
        // @ts-expect-error: required by Chrome for streaming bodies
        duplex: "half",
        headers: { "Content-Type": "application/octet-stream" },
      });
      if (!resp.body) throw new Error("no response body");
      readSse(resp.body, { onPartial, onFinal, onError });
    } catch (err: any) {
      setState("error");
      onError(err?.message ?? "recording failed");
    }
  }

  async function stop() {
    if (state !== "recording") return;
    setState("uploading");
    procRef.current?.disconnect();
    await ctxRef.current?.close();
    await writerRef.current?.close().catch(() => {});
    setState("done");
    setTimeout(() => setState("idle"), 800);
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && state === "idle") {
        e.preventDefault();
        start();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && state === "recording") {
        e.preventDefault();
        stop();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [state]);

  const label = {
    idle: "按住空格说话",
    recording: "正在录音…松开结束",
    uploading: "识别中…",
    done: "完成",
    error: "出错了",
  }[state];

  return (
    <button
      onMouseDown={start}
      onMouseUp={stop}
      onMouseLeave={() => state === "recording" && stop()}
      className={`px-6 py-4 rounded-2xl text-white font-medium select-none ${
        state === "recording" ? "bg-red-500" : "bg-brand"
      }`}
    >
      {label}
    </button>
  );
}

async function readSse(
  body: ReadableStream<Uint8Array>,
  evts: RecorderEvents,
) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const raw = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const lines = raw.split("\n");
      let event = "message";
      let data = "";
      for (const l of lines) {
        if (l.startsWith("event: ")) event = l.slice(7);
        else if (l.startsWith("data: ")) data += l.slice(6);
      }
      try {
        const obj = JSON.parse(data);
        if (event === "partial") evts.onPartial(obj.text);
        else if (event === "final") evts.onPartial(obj.text);
        else if (event === "done") evts.onFinal(obj.transcriptId, obj.text);
        else if (event === "error") evts.onError(obj.message);
      } catch {}
    }
  }
}
```

- [ ] **Step 2: 提交**

```bash
git add components/recorder.tsx
git commit -m "feat(ui): push-to-talk recorder with sse stream"
```

---

### Task 9: 转写左面板 (`transcript-panel.tsx`)

**Files:**
- Create: `components/transcript-panel.tsx`

- [ ] **Step 1: 创建组件**

```tsx
"use client";

export function TranscriptPanel({
  partial,
  finalText,
}: {
  partial: string;
  finalText: string;
}) {
  return (
    <div className="h-full overflow-auto p-4 border rounded-2xl bg-white">
      <div className="text-xs text-slate-500 mb-2">实时转写</div>
      <div className="whitespace-pre-wrap leading-7">
        <span>{finalText}</span>
        <span className="text-slate-400">{partial}</span>
      </div>
      {!finalText && !partial && (
        <div className="text-slate-400">按住空格,或长按右下按钮说话…</div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: 提交**

```bash
git add components/transcript-panel.tsx
git commit -m "feat(ui): transcript panel"
```

---

### Task 10: 模板类型 + 注册表 (TDD)

**Files:**
- Create: `lib/templates/types.ts`, `lib/templates/registry.ts`, `tests/templates.test.ts`

5 个模板: `meeting / email / weekly / proposal / dingtalk`。每个有 `id / label / icon / temperature / systemPrompt(text, ragContext) → string`。

- [ ] **Step 1: 写失败测试**

`tests/templates.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { templates, getTemplate } from "@/lib/templates/registry";

describe("template registry", () => {
  it("exposes 5 templates", () => {
    expect(templates).toHaveLength(5);
    expect(templates.map((t) => t.id).sort()).toEqual(
      ["dingtalk", "email", "meeting", "proposal", "weekly"].sort(),
    );
  });

  it("getTemplate returns by id", () => {
    expect(getTemplate("email")?.label).toBe("商务邮件");
  });

  it("system prompt embeds transcript and context", () => {
    const t = getTemplate("meeting")!;
    const out = t.systemPrompt("会议要点", "<chunk>客户优先级</chunk>");
    expect(out).toContain("会议要点");
    expect(out).toContain("客户优先级");
  });

  it("system prompt still works with empty context", () => {
    const t = getTemplate("email")!;
    const out = t.systemPrompt("催进度", "");
    expect(out).toContain("催进度");
    expect(out).toContain("<context></context>");
  });
});
```

- [ ] **Step 2: 运行测试,确认失败**

```bash
pnpm test -- templates
```
Expected: FAIL — `Cannot find module '@/lib/templates/registry'`.

- [ ] **Step 3: 实现 `lib/templates/types.ts`**

```ts
export type TemplateId =
  | "meeting"
  | "email"
  | "weekly"
  | "proposal"
  | "dingtalk";

export type TemplateDef = {
  id: TemplateId;
  label: string;
  icon: string;
  temperature: number;
  systemPrompt: (transcript: string, ragContext: string) => string;
};
```

- [ ] **Step 4: 实现 `lib/templates/registry.ts`**

```ts
import type { TemplateDef, TemplateId } from "./types";

const wrap = (transcript: string, ragContext: string, instruction: string) =>
  `${instruction}\n\n<context>${ragContext}</context>\n\n<transcript>${transcript}</transcript>\n\n严格按上面的转写内容生成,不要编造未提及的事实。如 <context> 非空,可引用其中的项目术语/人名/数字。`;

export const templates: TemplateDef[] = [
  {
    id: "meeting",
    label: "会议纪要",
    icon: "📝",
    temperature: 0.3,
    systemPrompt: (t, r) =>
      wrap(t, r, "你是一名资深项目经理。请把转写整理为标准会议纪要,包含: 会议主题、参会人(若有)、讨论要点(列表)、结论与待办(责任人 + 截止日期,若未提及标 TBD)。"),
  },
  {
    id: "email",
    label: "商务邮件",
    icon: "✉️",
    temperature: 0.4,
    systemPrompt: (t, r) =>
      wrap(t, r, "你是一名职场写作专家。请把转写改写成一封简体中文商务邮件,包含: 称呼、背景、核心诉求、行动项、署名占位。语气专业克制,避免口语化。"),
  },
  {
    id: "weekly",
    label: "周报",
    icon: "📊",
    temperature: 0.3,
    systemPrompt: (t, r) =>
      wrap(t, r, "你是一名互联网公司员工。请把转写整理为本周周报,结构: 1. 本周完成 2. 关键产出/数据 3. 下周计划 4. 风险与求助。每条不超过 2 行。"),
  },
  {
    id: "proposal",
    label: "项目提案",
    icon: "🎯",
    temperature: 0.5,
    systemPrompt: (t, r) =>
      wrap(t, r, "你是一名产品经理。请把转写扩展为项目提案,结构: 背景与问题、目标、方案概述、关键里程碑、所需资源、预期收益。允许在不偏离原意前提下补充行业常识。"),
  },
  {
    id: "dingtalk",
    label: "钉钉消息",
    icon: "💬",
    temperature: 0.3,
    systemPrompt: (t, r) =>
      wrap(t, r, "你是一名职场即时通讯写作助手。请把转写改写成一条钉钉群消息,要求: 一段话讲清事 + 一句明确的 ask + @ 占位。不超过 120 字,不用 markdown 标题。"),
  },
];

const map = new Map<TemplateId, TemplateDef>(templates.map((t) => [t.id, t]));

export function getTemplate(id: string): TemplateDef | undefined {
  return map.get(id as TemplateId);
}
```

- [ ] **Step 5: 运行测试,确认通过**

```bash
pnpm test -- templates
```
Expected: PASS — 4 tests.

- [ ] **Step 6: 提交**

```bash
git add lib/templates/ tests/templates.test.ts
git commit -m "feat(templates): 5 prompt templates with TDD"
```

---

### Task 11: DeepSeek 流式客户端

**Files:**
- Create: `lib/llm/deepseek.ts`

- [ ] **Step 1: 创建客户端**

```ts
const DS_URL = "https://api.deepseek.com/v1/chat/completions";

export type DSMessage = { role: "system" | "user" | "assistant"; content: string };

export type DSStreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; promptTokens: number; outputTokens: number };

export async function* deepseekStream(args: {
  apiKey: string;
  messages: DSMessage[];
  temperature: number;
  model?: string;
}): AsyncGenerator<DSStreamEvent> {
  const res = await fetch(DS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${args.apiKey}`,
    },
    body: JSON.stringify({
      model: args.model ?? "deepseek-chat",
      messages: args.messages,
      temperature: args.temperature,
      stream: true,
      stream_options: { include_usage: true },
    }),
  });

  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    throw new Error(`deepseek http ${res.status} ${t}`);
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let prompt = 0;
  let output = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith("data: ")) continue;
      const payload = line.slice(6);
      if (payload === "[DONE]") continue;
      try {
        const obj = JSON.parse(payload);
        const delta = obj?.choices?.[0]?.delta?.content;
        if (delta) yield { type: "delta", text: delta };
        if (obj?.usage) {
          prompt = obj.usage.prompt_tokens ?? prompt;
          output = obj.usage.completion_tokens ?? output;
        }
      } catch {}
    }
  }

  yield { type: "done", promptTokens: prompt, outputTokens: output };
}
```

- [ ] **Step 2: 提交**

- [ ] **Step 2: 提交**

```bash
git add lib/llm/deepseek.ts
git commit -m "feat(llm): deepseek streaming client"
```

---

### Task 12: `/api/templates/generate` 路由 (无 RAG 版)

**Files:**
- Create: `app/api/templates/generate/route.ts`

请求 body: `{ transcriptId, templateId }`。流程: 取出 Transcript → 命中 GeneratedOutput 缓存则直接 replay → 否则调 DeepSeek 流式生成 → upsert 缓存。这一版 RAG context 留空(`""`),Phase 2 注入。

- [ ] **Step 1: 创建路由**

```ts
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { sseEncoder, SSE_HEADERS } from "@/lib/sse";
import { getOrCreateSessionId } from "@/lib/session/anonymous";
import { getTemplate } from "@/lib/templates/registry";
import { deepseekStream } from "@/lib/llm/deepseek";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const sessionId = await getOrCreateSessionId();
  const { transcriptId, templateId } = await req.json();

  const tpl = getTemplate(templateId);
  if (!tpl) return new Response("unknown template", { status: 400 });

  const transcript = await prisma.transcript.findFirst({
    where: { id: transcriptId, sessionId },
  });
  if (!transcript) return new Response("transcript not found", { status: 404 });

  const cached = await prisma.generatedOutput.findUnique({
    where: { transcriptId_templateId: { transcriptId, templateId } },
  });

  const enc = sseEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: Parameters<typeof enc>[0]) => controller.enqueue(enc(e));

      try {
        if (cached) {
          send({ event: "delta", data: { text: cached.content } });
          send({
            event: "done",
            data: {
              outputId: cached.id,
              promptTokens: cached.promptTokens,
              outputTokens: cached.outputTokens,
              ragChunks: cached.ragChunks,
              cached: true,
            },
          });
          controller.close();
          return;
        }

        const ragContext = "";
        const ragChunks = 0;
        const sys = tpl.systemPrompt(transcript.text, ragContext);

        let full = "";
        let prompt = 0;
        let output = 0;
        for await (const ev of deepseekStream({
          apiKey: process.env.DEEPSEEK_API_KEY!,
          messages: [{ role: "system", content: sys }, { role: "user", content: transcript.text }],
          temperature: tpl.temperature,
        })) {
          if (ev.type === "delta") {
            full += ev.text;
            send({ event: "delta", data: { text: ev.text } });
          } else {
            prompt = ev.promptTokens;
            output = ev.outputTokens;
          }
        }

        const saved = await prisma.generatedOutput.upsert({
          where: { transcriptId_templateId: { transcriptId, templateId } },
          update: { content: full, promptTokens: prompt, outputTokens: output, ragChunks },
          create: {
            transcriptId,
            templateId,
            content: full,
            promptTokens: prompt,
            outputTokens: output,
            ragChunks,
          },
        });

        send({
          event: "done",
          data: {
            outputId: saved.id,
            promptTokens: prompt,
            outputTokens: output,
            ragChunks,
            cached: false,
          },
        });
      } catch (err: any) {
        send({ event: "error", data: { message: err?.message ?? "generate failed" } });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: SSE_HEADERS });
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/templates/generate/route.ts
git commit -m "feat(api): /api/templates/generate sse with cache"
```

---

### Task 13: 模板 Tab 右面板 (`template-tabs.tsx`)

**Files:**
- Create: `components/template-tabs.tsx`

懒生成: 切到某 Tab 且当前内容为空时, 才发起 `/api/templates/generate`。已生成的内容缓存在组件内 state, 切回不重发。

- [ ] **Step 1: 创建组件**

```tsx
"use client";
import { useState, useCallback } from "react";
import { templates } from "@/lib/templates/registry";
import type { TemplateId } from "@/lib/templates/types";

type GenMeta = { promptTokens: number; outputTokens: number; ragChunks: number };

export function TemplateTabs({
  transcriptId,
  onMeta,
}: {
  transcriptId: string | null;
  onMeta: (m: GenMeta & { templateId: TemplateId; latencyMs: number }) => void;
}) {
  const [active, setActive] = useState<TemplateId>("meeting");
  const [content, setContent] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});

  const generate = useCallback(
    async (id: TemplateId) => {
      if (!transcriptId || content[id] || loading[id]) return;
      setLoading((s) => ({ ...s, [id]: true }));
      const started = performance.now();
      try {
        const resp = await fetch("/api/templates/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcriptId, templateId: id }),
        });
        if (!resp.body) throw new Error("no body");
        const reader = resp.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let acc = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf("\n\n")) !== -1) {
            const raw = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const lines = raw.split("\n");
            let event = "message";
            let data = "";
            for (const l of lines) {
              if (l.startsWith("event: ")) event = l.slice(7);
              else if (l.startsWith("data: ")) data += l.slice(6);
            }
            try {
              const obj = JSON.parse(data);
              if (event === "delta") {
                acc += obj.text;
                setContent((s) => ({ ...s, [id]: acc }));
              } else if (event === "done") {
                onMeta({
                  templateId: id,
                  promptTokens: obj.promptTokens,
                  outputTokens: obj.outputTokens,
                  ragChunks: obj.ragChunks,
                  latencyMs: Math.round(performance.now() - started),
                });
              }
            } catch {}
          }
        }
      } finally {
        setLoading((s) => ({ ...s, [id]: false }));
      }
    },
    [transcriptId, content, loading, onMeta],
  );

  function pick(id: TemplateId) {
    setActive(id);
    generate(id);
  }

  return (
    <div className="h-full flex flex-col border rounded-2xl bg-white overflow-hidden">
      <div className="flex border-b">
        {templates.map((t) => (
          <button
            key={t.id}
            onClick={() => pick(t.id)}
            className={`px-4 py-2 text-sm ${
              active === t.id ? "border-b-2 border-brand text-brand" : "text-slate-600"
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-auto p-4 whitespace-pre-wrap leading-7">
        {!transcriptId && (
          <div className="text-slate-400">先说点什么,再切到某个模板看效果。</div>
        )}
        {transcriptId && !content[active] && loading[active] && (
          <div className="text-slate-400">生成中…</div>
        )}
        {content[active]}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 提交**

```bash
git add components/template-tabs.tsx
git commit -m "feat(ui): 5-tab template panel with lazy generation"
```

---

### Task 14: 顶栏 + 状态栏

**Files:**
- Create: `components/header.tsx`, `components/status-bar.tsx`

- [ ] **Step 1: 创建 `components/header.tsx`**

```tsx
"use client";

export function Header({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  return (
    <header className="flex items-center justify-between px-6 py-3 border-b bg-white">
      <div className="flex items-center gap-2">
        <img src="/moon.svg" width={24} height={24} alt="" />
        <div className="font-semibold">Shining-moon</div>
        <div className="text-xs text-slate-500 hidden md:block">说一句话,产出 5 种职场文体</div>
      </div>
      <button
        onClick={onOpenDrawer}
        className="text-sm px-3 py-1.5 rounded-lg border hover:bg-slate-50"
      >
        📄 知识库
      </button>
    </header>
  );
}
```

- [ ] **Step 2: 创建 `components/status-bar.tsx`**

```tsx
"use client";
import { formatCNY } from "@/lib/cost";

export type StatusBarMetrics = {
  costCNY: number;
  latencyMs: number | null;
  accuracy: string;   // "—" 或 "估算 92%" 字样, Phase 3 接入
  engine: "xunfei" | "webspeech" | "—";
  ragChunks: number;
};

export function StatusBar({ m }: { m: StatusBarMetrics }) {
  return (
    <footer className="flex items-center gap-6 px-6 py-2 text-xs text-slate-600 border-t bg-slate-50">
      <span>💴 成本 {formatCNY(m.costCNY)}</span>
      <span>⚡ 延迟 {m.latencyMs == null ? "—" : `${m.latencyMs} ms`}</span>
      <span>🎯 准确度 {m.accuracy}</span>
      <span>🎙 引擎 {m.engine}</span>
      <span>📚 RAG 片段 {m.ragChunks}</span>
    </footer>
  );
}
```

- [ ] **Step 3: 提交**

```bash
git add components/header.tsx components/status-bar.tsx
git commit -m "feat(ui): header and 5-metric status bar"
```

---

### Task 15: 主页装配 (`app/page.tsx`)

**Files:**
- Modify: `app/page.tsx` (替换 Task 1 的占位)

把 4 个组件拼起来: Header / 左转写 / 右模板 / 状态栏。drawer 暂时占位, Phase 2 实现。

- [ ] **Step 1: 重写 `app/page.tsx`**

```tsx
"use client";
import { useState } from "react";
import { Header } from "@/components/header";
import { TranscriptPanel } from "@/components/transcript-panel";
import { TemplateTabs } from "@/components/template-tabs";
import { StatusBar, type StatusBarMetrics } from "@/components/status-bar";
import { Recorder } from "@/components/recorder";
import { estimateCost } from "@/lib/cost";

export default function Page() {
  const [partial, setPartial] = useState("");
  const [finalText, setFinalText] = useState("");
  const [transcriptId, setTranscriptId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<StatusBarMetrics>({
    costCNY: 0,
    latencyMs: null,
    accuracy: "—",
    engine: "—",
    ragChunks: 0,
  });

  return (
    <div className="h-screen flex flex-col">
      <Header onOpenDrawer={() => alert("知识库抽屉将在 Phase 2 启用")} />
      <main className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 p-4 overflow-hidden">
        <section className="overflow-hidden">
          <TranscriptPanel partial={partial} finalText={finalText} />
        </section>
        <section className="overflow-hidden">
          <TemplateTabs
            transcriptId={transcriptId}
            onMeta={(m) =>
              setMetrics((s) => ({
                ...s,
                latencyMs: m.latencyMs,
                ragChunks: m.ragChunks,
                costCNY:
                  s.costCNY +
                  estimateCost({
                    promptTokens: m.promptTokens,
                    outputTokens: m.outputTokens,
                  }),
              }))
            }
          />
        </section>
      </main>
      <div className="flex justify-center pb-4">
        <Recorder
          onPartial={(t) => setPartial(t)}
          onFinal={(id, text) => {
            setTranscriptId(id);
            setFinalText(text);
            setPartial("");
            setMetrics((s) => ({ ...s, engine: "xunfei" }));
          }}
          onError={(msg) => console.error("recorder error", msg)}
        />
      </div>
      <StatusBar m={metrics} />
    </div>
  );
}
```

- [ ] **Step 2: 提交**

```bash
git add app/page.tsx
git commit -m "feat(ui): assemble main workspace page"
```

---

### Task 16: 本地端到端冒烟测试

**Files:**
- (无文件改动)

- [ ] **Step 1: 填好 API 密钥**

把以下值写入 `.env.local`(不要提交):
```
XUNFEI_APP_ID=<开发者控制台 RTASR 的 appid>
XUNFEI_API_KEY=<对应 apiKey>
XUNFEI_API_SECRET=<对应 apiSecret>(本期未使用,可空)
DEEPSEEK_API_KEY=<DeepSeek 平台密钥>
```

- [ ] **Step 2: 启动开发服务器**

```bash
pnpm dev
```
Expected: `Local: http://localhost:3000`。

- [ ] **Step 3: 浏览器手动测试黄金路径**

1. 打开 http://localhost:3000, 同意麦克风授权
2. 按住空格说一段话: "明天上午 10 点开周会, 张三同步设计进展, 李四负责数据准备"
3. 松开空格 → 左侧出现完整转写
4. 点击 "📝 会议纪要" Tab → 看到流式输出
5. 点击 "✉️ 商务邮件" → 看到流式输出
6. 切回 "📝 会议纪要" → 内容秒出(走缓存,不消耗 token)
7. 状态栏: 成本递增, 延迟有数, 引擎显示 xunfei

如果其中任一步骤失败, 去 Network 面板看 SSE 流, 去服务端控制台看 Prisma/Xunfei 日志。**修复后再继续 Task 17。**

- [ ] **Step 4: 提交(若途中改了任何东西)**

```bash
git status
# 若有改动:
git add -A
git commit -m "fix: smoke test patches"
```

---

### Task 17: 部署到 Vercel

**Files:**
- (无文件改动, 仅命令)

- [ ] **Step 1: 安装 Vercel CLI(若未装)**

```bash
pnpm add -g vercel
```

- [ ] **Step 2: 登录并 link 项目**

```bash
vercel login
vercel link
```
按提示选择: 创建新项目 → 名称 `shining-moon` → 默认 root。

- [ ] **Step 3: 配置环境变量**

```bash
vercel env add DATABASE_URL production
vercel env add XUNFEI_APP_ID production
vercel env add XUNFEI_API_KEY production
vercel env add DEEPSEEK_API_KEY production
```
逐个粘贴值。`VOYAGE_API_KEY` Phase 2 再加。

- [ ] **Step 4: 设置路由超时(Pro plan 才能 ≥10s, 免费版 60s 通常够)**

`vercel.json`:
```json
{
  "functions": {
    "app/api/asr/stream/route.ts": { "maxDuration": 60 },
    "app/api/templates/generate/route.ts": { "maxDuration": 60 }
  }
}
```

- [ ] **Step 5: 部署**

```bash
vercel --prod
```
Expected: 给出 `https://shining-moon-<hash>.vercel.app` URL。打开, 重复 Task 16 的黄金路径。

- [ ] **Step 6: 提交 vercel.json**

```bash
git add vercel.json
git commit -m "chore: vercel function timeout config"
git push
```

---

### Task 18: GO/NO-GO 检查点 #1 (T+24h)

**这是一个决策步骤,不是代码步骤。**

- [ ] **Step 1: 在 Vercel 部署上验证以下 6 项**

1. ✅ 录音权限弹窗正常出现
2. ✅ 实时转写文字显示(延迟 < 2s)
3. ✅ 5 个 Tab 都能流式生成中文
4. ✅ 切换 Tab 不重复生成(缓存命中)
5. ✅ 状态栏 5 个指标都有更新
6. ✅ 移动端打开页面不崩(布局可凑合)

- [ ] **Step 2: 决策**

- 6/6 通过 → 进入 Phase 2 (RAG)
- ≤4/6 通过 → 暂停 Phase 2, 先把 L1 修稳;若到 T+30h 还没修好, 直接跳 Phase 3 收尾交付
- 仅录音/转写/生成任一关键链路坏 → **立即回滚到上一次可用的 Vercel deployment**(`vercel rollback`),保住可演示底线

记录决策到 `docs/superpowers/checkpoints.md`(若没有就创建):

```markdown
# 决策日志

## T+24h Checkpoint (Phase 1 → Phase 2)
- 时间: <实际时间>
- 通过项: x/6
- 决策: GO / HOLD / FALLBACK
- 备注: <任何风险>
```

- [ ] **Step 3: 提交**

```bash
git add docs/superpowers/checkpoints.md
git commit -m "docs: phase1 checkpoint decision"
```

---

## Phase 2 — L2 RAG

**目标(T+24h → T+48h):** 用户能在右抽屉里粘贴/上传文本文档, 系统自动切片+向量化, 之后生成模板时把 top-4 相关片段注入提示词。

---

### Task 19: 切片纯函数 (TDD)

**Files:**
- Create: `lib/rag/chunk.ts`, `tests/chunk.test.ts`

策略: 按段落和长度切, 目标 ~512 token (用 char ≈ 1.5 估算, 约 768 字符), 每片重叠 80 字符以保留上下文边界。

- [ ] **Step 1: 写失败测试**

`tests/chunk.test.ts`:
```ts
import { describe, it, expect } from "vitest";
import { chunkText } from "@/lib/rag/chunk";

describe("chunkText", () => {
  it("returns one chunk for short input", () => {
    const r = chunkText("一段很短的文字。", { size: 100, overlap: 20 });
    expect(r).toHaveLength(1);
    expect(r[0]).toBe("一段很短的文字。");
  });

  it("splits on paragraph boundaries when possible", () => {
    const text = ["第一段。".repeat(20), "第二段。".repeat(20)].join("\n\n");
    const r = chunkText(text, { size: 100, overlap: 10 });
    expect(r.length).toBeGreaterThanOrEqual(2);
    expect(r[0]).toContain("第一段");
  });

  it("creates overlap between adjacent chunks", () => {
    const text = "abcdefghijklmnopqrstuvwxyz".repeat(10);
    const r = chunkText(text, { size: 50, overlap: 10 });
    expect(r.length).toBeGreaterThan(2);
    const tail = r[0].slice(-10);
    expect(r[1].startsWith(tail)).toBe(true);
  });

  it("trims and drops empty chunks", () => {
    const r = chunkText("\n\n\n   \n\n", { size: 100, overlap: 10 });
    expect(r).toEqual([]);
  });
});
```

- [ ] **Step 2: 运行测试,确认失败**

```bash
pnpm test -- chunk
```
Expected: FAIL — module not found.

- [ ] **Step 3: 实现 `lib/rag/chunk.ts`**

```ts
export type ChunkOptions = { size: number; overlap: number };

export function chunkText(input: string, opts: ChunkOptions): string[] {
  const text = input.trim();
  if (!text) return [];
  if (text.length <= opts.size) return [text];

  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const out: string[] = [];
  let buf = "";

  const flush = () => {
    if (buf.trim()) out.push(buf.trim());
    buf = "";
  };

  for (const p of paragraphs) {
    if (p.length > opts.size) {
      flush();
      let start = 0;
      while (start < p.length) {
        const end = Math.min(start + opts.size, p.length);
        out.push(p.slice(start, end));
        if (end === p.length) break;
        start = end - opts.overlap;
      }
      continue;
    }
    if (buf.length + p.length + 2 > opts.size) flush();
    buf = buf ? `${buf}\n\n${p}` : p;
  }
  flush();

  if (out.length > 1) {
    for (let i = 1; i < out.length; i++) {
      const prevTail = out[i - 1].slice(-opts.overlap);
      if (!out[i].startsWith(prevTail)) {
        out[i] = prevTail + out[i];
      }
    }
  }
  return out;
}
```

- [ ] **Step 4: 运行测试,确认通过**

```bash
pnpm test -- chunk
```
Expected: PASS — 4 tests.

- [ ] **Step 5: 提交**

```bash
git add lib/rag/chunk.ts tests/chunk.test.ts
git commit -m "feat(rag): text chunker with TDD"
```

---

### Task 20: Voyage 嵌入客户端

**Files:**
- Create: `lib/embedding/voyage.ts`

Voyage `voyage-3` 输出 1024 维向量, 单次最多 128 段文本。我们封装一个 batch 函数, 支持 `input_type: "document" | "query"`(检索时 query 端要不同 instruction)。

- [ ] **Step 1: 创建 `lib/embedding/voyage.ts`**

```ts
const VOYAGE_URL = "https://api.voyageai.com/v1/embeddings";
const MODEL = "voyage-3";
const MAX_BATCH = 128;

export async function embed(args: {
  apiKey: string;
  texts: string[];
  inputType: "document" | "query";
}): Promise<number[][]> {
  if (args.texts.length === 0) return [];
  const out: number[][] = [];

  for (let i = 0; i < args.texts.length; i += MAX_BATCH) {
    const batch = args.texts.slice(i, i + MAX_BATCH);
    const res = await fetch(VOYAGE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${args.apiKey}`,
      },
      body: JSON.stringify({
        input: batch,
        model: MODEL,
        input_type: args.inputType,
      }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`voyage http ${res.status} ${t}`);
    }
    const json = (await res.json()) as { data: { embedding: number[] }[] };
    for (const item of json.data) out.push(item.embedding);
  }
  return out;
}
```

- [ ] **Step 2: 提交**

```bash
git add lib/embedding/voyage.ts
git commit -m "feat(embedding): voyage-3 batch embed client"
```

---

### Task 21: 文档创建路由 (`POST /api/documents`)

**Files:**
- Create: `app/api/documents/route.ts`

请求 body: `{ title, text }`。流程: 创建 Document(status=indexed) → chunkText → 批量 embed → 写入 DocumentChunk(用 raw SQL 才能写 vector 列) → 返回 `{ id, chunks }`。失败则把 status 置为 `failed` 并返回错误 message。

- [ ] **Step 1: 创建路由(包含 GET 列表)**

```ts
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getOrCreateSessionId } from "@/lib/session/anonymous";
import { chunkText } from "@/lib/rag/chunk";
import { embed } from "@/lib/embedding/voyage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sessionId = await getOrCreateSessionId();
  const docs = await prisma.document.findMany({
    where: { sessionId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { chunks: true } } },
  });
  return Response.json(
    docs.map((d) => ({
      id: d.id,
      title: d.title,
      status: d.status,
      chunks: d._count.chunks,
      createdAt: d.createdAt,
    })),
  );
}

export async function POST(req: NextRequest) {
  const sessionId = await getOrCreateSessionId();
  const { title, text } = (await req.json()) as { title?: string; text?: string };
  if (!title || !text) return new Response("title and text required", { status: 400 });
  if (text.length > 200_000) return new Response("text too large (>200k chars)", { status: 413 });

  const doc = await prisma.document.create({
    data: { sessionId, title, text, status: "indexed" },
  });

  try {
    const chunks = chunkText(text, { size: 768, overlap: 80 });
    if (chunks.length === 0) {
      await prisma.document.update({ where: { id: doc.id }, data: { status: "failed" } });
      return Response.json({ id: doc.id, chunks: 0, status: "failed", error: "empty after chunking" });
    }
    const vectors = await embed({
      apiKey: process.env.VOYAGE_API_KEY!,
      texts: chunks,
      inputType: "document",
    });

    for (let i = 0; i < chunks.length; i++) {
      const literal = `[${vectors[i].join(",")}]`;
      await prisma.$executeRawUnsafe(
        `INSERT INTO "DocumentChunk" (id, "documentId", ordinal, content, embedding, "createdAt")
         VALUES (gen_random_uuid()::text, $1, $2, $3, $4::vector, NOW())`,
        doc.id,
        i,
        chunks[i],
        literal,
      );
    }

    return Response.json({ id: doc.id, chunks: chunks.length, status: "indexed" });
  } catch (err: any) {
    await prisma.document.update({ where: { id: doc.id }, data: { status: "failed" } });
    return Response.json(
      { id: doc.id, chunks: 0, status: "failed", error: err?.message ?? "index failed" },
      { status: 500 },
    );
  }
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/documents/route.ts
git commit -m "feat(api): /api/documents POST(index) GET(list)"
```

---

### Task 22: 文档删除路由 (`DELETE /api/documents/[id]`)

**Files:**
- Create: `app/api/documents/[id]/route.ts`

- [ ] **Step 1: 创建路由**

```ts
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getOrCreateSessionId } from "@/lib/session/anonymous";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const sessionId = await getOrCreateSessionId();
  const { id } = await params;

  const result = await prisma.document.deleteMany({
    where: { id, sessionId },
  });

  if (result.count === 0) return new Response("not found", { status: 404 });
  return new Response(null, { status: 204 });
}
```

- [ ] **Step 2: 提交**

```bash
git add app/api/documents/[id]/route.ts
git commit -m "feat(api): DELETE /api/documents/[id]"
```

---

### Task 23: 检索函数 (TDD)

**Files:**
- Create: `lib/rag/retrieve.ts`, `tests/retrieve.test.ts`

测试用 mock 的 prisma + embed, 真实 SQL 留给手动验证。

- [ ] **Step 1: 写失败测试**

`tests/retrieve.test.ts`:
```ts
import { describe, it, expect, vi } from "vitest";
import { retrieveContext } from "@/lib/rag/retrieve";

describe("retrieveContext", () => {
  it("returns empty string when sessionId has no documents", async () => {
    const fakePrisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([]),
    } as any;
    const fakeEmbed = vi.fn().mockResolvedValue([[0.1, 0.2]]);
    const ctx = await retrieveContext({
      prisma: fakePrisma,
      embed: fakeEmbed,
      sessionId: "s1",
      query: "什么都没有",
      topK: 4,
    });
    expect(ctx.text).toBe("");
    expect(ctx.chunks).toBe(0);
  });

  it("formats top-k chunks with title prefix", async () => {
    const fakePrisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([
        { content: "项目 A 的结论是 X", title: "项目A纪要", distance: 0.1 },
        { content: "B 模块预算 100w", title: "预算文档", distance: 0.2 },
      ]),
    } as any;
    const fakeEmbed = vi.fn().mockResolvedValue([[0.1, 0.2, 0.3]]);
    const ctx = await retrieveContext({
      prisma: fakePrisma,
      embed: fakeEmbed,
      sessionId: "s1",
      query: "结论",
      topK: 4,
    });
    expect(ctx.chunks).toBe(2);
    expect(ctx.text).toContain("项目A纪要");
    expect(ctx.text).toContain("项目 A 的结论是 X");
    expect(ctx.text).toContain("预算文档");
  });

  it("returns empty when embedding fails", async () => {
    const fakePrisma = { $queryRawUnsafe: vi.fn() } as any;
    const fakeEmbed = vi.fn().mockRejectedValue(new Error("voyage down"));
    const ctx = await retrieveContext({
      prisma: fakePrisma,
      embed: fakeEmbed,
      sessionId: "s1",
      query: "x",
      topK: 4,
    });
    expect(ctx.text).toBe("");
    expect(ctx.chunks).toBe(0);
  });
});
```

- [ ] **Step 2: 运行测试,确认失败**

```bash
pnpm test -- retrieve
```
Expected: FAIL — module not found.

- [ ] **Step 3: 实现 `lib/rag/retrieve.ts`**

```ts
import type { PrismaClient } from "@prisma/client";

type EmbedFn = (args: {
  apiKey: string;
  texts: string[];
  inputType: "document" | "query";
}) => Promise<number[][]>;

export type RetrievedContext = { text: string; chunks: number };

export async function retrieveContext(args: {
  prisma: Pick<PrismaClient, "$queryRawUnsafe">;
  embed: EmbedFn;
  sessionId: string;
  query: string;
  topK: number;
  apiKey?: string;
}): Promise<RetrievedContext> {
  if (!args.query.trim()) return { text: "", chunks: 0 };

  let vec: number[];
  try {
    const [v] = await args.embed({
      apiKey: args.apiKey ?? process.env.VOYAGE_API_KEY ?? "",
      texts: [args.query],
      inputType: "query",
    });
    vec = v;
  } catch {
    return { text: "", chunks: 0 };
  }

  const literal = `[${vec.join(",")}]`;
  const rows = (await args.prisma.$queryRawUnsafe(
    `SELECT c.content, d.title, c.embedding <=> $1::vector AS distance
     FROM "DocumentChunk" c
     JOIN "Document" d ON d.id = c."documentId"
     WHERE d."sessionId" = $2 AND d.status = 'indexed'
     ORDER BY c.embedding <=> $1::vector
     LIMIT $3`,
    literal,
    args.sessionId,
    args.topK,
  )) as { content: string; title: string; distance: number }[];

  if (rows.length === 0) return { text: "", chunks: 0 };

  const text = rows
    .map((r) => `<chunk source="${r.title}">${r.content}</chunk>`)
    .join("\n");
  return { text, chunks: rows.length };
}
```

- [ ] **Step 4: 运行测试,确认通过**

```bash
pnpm test -- retrieve
```
Expected: PASS — 3 tests.

- [ ] **Step 5: 提交**

```bash
git add lib/rag/retrieve.ts tests/retrieve.test.ts
git commit -m "feat(rag): pgvector top-k retrieval with TDD"
```

---

### Task 24: 把 RAG 注入 generate 路由

**Files:**
- Modify: `app/api/templates/generate/route.ts`

把 Task 12 里固定的 `ragContext = ""` 替换为真正调用 `retrieveContext`。`ragChunks` 计入 GeneratedOutput。

- [ ] **Step 1: 修改文件 — 添加 import**

把现有 import 段替换为:
```ts
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { sseEncoder, SSE_HEADERS } from "@/lib/sse";
import { getOrCreateSessionId } from "@/lib/session/anonymous";
import { getTemplate } from "@/lib/templates/registry";
import { deepseekStream } from "@/lib/llm/deepseek";
import { retrieveContext } from "@/lib/rag/retrieve";
import { embed } from "@/lib/embedding/voyage";
```

- [ ] **Step 2: 修改文件 — 替换 ragContext 块**

把:
```ts
        const ragContext = "";
        const ragChunks = 0;
        const sys = tpl.systemPrompt(transcript.text, ragContext);
```
替换为:
```ts
        const retrieved = await retrieveContext({
          prisma,
          embed,
          sessionId,
          query: transcript.text,
          topK: 4,
        });
        const ragContext = retrieved.text;
        const ragChunks = retrieved.chunks;
        const sys = tpl.systemPrompt(transcript.text, ragContext);
```

- [ ] **Step 3: 手动验证(可选,Phase 2 完成后再测)**

留到 Task 26 联调时一起跑。

- [ ] **Step 4: 提交**

```bash
git add app/api/templates/generate/route.ts
git commit -m "feat(rag): inject top-4 chunks into template generation"
```

---

### Task 25: 知识库抽屉 (`document-drawer.tsx`)

**Files:**
- Create: `components/document-drawer.tsx`
- Modify: `app/page.tsx` (替换 Task 15 里的 alert 占位)

抽屉内容: 标题输入 + 大文本区(支持粘贴)+ 列表(显示标题/状态/片段数/删除)。

- [ ] **Step 1: 创建 `components/document-drawer.tsx`**

```tsx
"use client";
import { useEffect, useState, useCallback } from "react";

type Doc = { id: string; title: string; status: string; chunks: number; createdAt: string };

export function DocumentDrawer({
  open,
  onClose,
  onCountChange,
}: {
  open: boolean;
  onClose: () => void;
  onCountChange: (n: number) => void;
}) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/documents");
    if (!r.ok) return;
    const list = (await r.json()) as Doc[];
    setDocs(list);
    onCountChange(list.filter((d) => d.status === "indexed").length);
  }, [onCountChange]);

  useEffect(() => {
    if (open) refresh();
  }, [open, refresh]);

  async function add() {
    if (!title.trim() || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, text }),
      });
      if (!r.ok) throw new Error(await r.text());
      const j = (await r.json()) as { status: string; error?: string };
      if (j.status === "failed") setError(j.error ?? "indexing failed");
      setTitle("");
      setText("");
      await refresh();
    } catch (e: any) {
      setError(e?.message ?? "add failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await fetch(`/api/documents/${id}`, { method: "DELETE" });
    await refresh();
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/30" onClick={onClose}>
      <div
        className="absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div className="font-semibold">📄 知识库</div>
          <button onClick={onClose} className="text-slate-500">✕</button>
        </div>
        <div className="p-4 space-y-2 border-b">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="文档标题"
            className="w-full px-3 py-2 border rounded-lg text-sm"
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="粘贴纯文本(≤ 200k 字)…"
            className="w-full h-40 px-3 py-2 border rounded-lg text-sm font-mono"
          />
          {error && <div className="text-xs text-red-600">{error}</div>}
          <button
            disabled={busy}
            onClick={add}
            className="w-full py-2 rounded-lg bg-brand text-white text-sm disabled:opacity-50"
          >
            {busy ? "索引中…" : "添加并索引"}
          </button>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-2">
          {docs.length === 0 && <div className="text-sm text-slate-400">还没有文档</div>}
          {docs.map((d) => (
            <div key={d.id} className="flex items-center justify-between border rounded-lg p-2 text-sm">
              <div>
                <div className="font-medium">
                  {d.status === "indexed" ? "✅" : "⚠️"} {d.title}
                </div>
                <div className="text-xs text-slate-500">{d.chunks} 片段</div>
              </div>
              <button onClick={() => remove(d.id)} className="text-red-500 text-xs">删除</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 修改 `app/page.tsx` 接入抽屉**

把 import 段补上:
```ts
import { DocumentDrawer } from "@/components/document-drawer";
```

在 `Page` 组件内部, `useState(...)` 那段后面加一行:
```ts
const [drawerOpen, setDrawerOpen] = useState(false);
```

把 `<Header onOpenDrawer={() => alert("知识库抽屉将在 Phase 2 启用")} />` 替换为:
```tsx
<Header onOpenDrawer={() => setDrawerOpen(true)} />
<DocumentDrawer
  open={drawerOpen}
  onClose={() => setDrawerOpen(false)}
  onCountChange={(n) => setMetrics((s) => ({ ...s, ragChunks: s.ragChunks /* 当前生成的注入数 */ }))}
/>
```

注意: `ragChunks` 状态栏应继续展示**最近一次生成时实际注入的片段数**(由 `onMeta` 写入), 而不是知识库总数。所以 `onCountChange` 这里仅用于将来扩展, 暂不改 metrics。简化为:
```tsx
<DocumentDrawer
  open={drawerOpen}
  onClose={() => setDrawerOpen(false)}
  onCountChange={() => {}}
/>
```

- [ ] **Step 3: 在 Vercel 加 VOYAGE_API_KEY**

```bash
vercel env add VOYAGE_API_KEY production
```

也写入本地 `.env.local`:
```
VOYAGE_API_KEY=<voyage 后台 key>
```

- [ ] **Step 4: 提交**

```bash
git add components/document-drawer.tsx app/page.tsx
git commit -m "feat(ui): document drawer with index/list/delete"
```

---

### Task 26: GO/NO-GO 检查点 #2 (T+48h)

**Files:**
- Modify: `docs/superpowers/checkpoints.md`

- [ ] **Step 1: 重新部署并验证 RAG 链路**

```bash
vercel --prod
```

打开线上 URL, 验证以下 5 项:

1. ✅ 抽屉能粘贴一篇 ~3000 字的文本(例: 用一篇虚构的"项目 X 周会纪要")
2. ✅ 列表里出现 ✅indexed + 片段数 > 0
3. ✅ 录一段引用文档内容的话(例: "把项目 X 上周的结论总结成邮件"), 模板生成时能复用文档里的具体术语/人名/数字
4. ✅ 状态栏 "RAG 片段" 显示 1-4
5. ✅ 删除文档后, 再生成同主题模板, RAG 片段降为 0

- [ ] **Step 2: 决策**

- 5/5 通过 → 进入 Phase 3 (打磨/降级/演示)
- 3-4/5 通过 → 进入 Phase 3 但跳过非关键的视觉打磨, 优先稳 RAG
- ≤2/5 通过 → **关闭 RAG 注入**(把 generate 路由里 retrieveContext 的 try/catch 包一层全局开关或直接还原为空字符串), 回到 L1 状态保住可演示, 直接跳 Phase 3 收尾

- [ ] **Step 3: 追加到决策日志**

`docs/superpowers/checkpoints.md` 追加:
```markdown
## T+48h Checkpoint (Phase 2 → Phase 3)
- 时间: <实际时间>
- 通过项: x/5
- 决策: GO / DEGRADE / FALLBACK
- 备注: <RAG 表现/任何风险>
```

- [ ] **Step 4: 提交**

```bash
git add docs/superpowers/checkpoints.md
git commit -m "docs: phase2 checkpoint decision"
```

---

## Phase 3 — L3 Polish

**目标(T+48h → T+72h):** Web Speech 降级、引用高亮、视觉打磨、键盘快捷键、prompt 微调、bug bash、演示脚本与录屏、提交。

---

### Task 27: Web Speech 客户端降级 (`webspeech.ts` + 自动切换)

**Files:**
- Create: `lib/asr/webspeech.ts`
- Modify: `components/recorder.tsx`

讯飞失败/超时时, 自动切到浏览器 Web Speech API。注意: Web Speech 是**纯客户端**, 不走后端 SSE, 所以最终落库需要 recorder 在拿到结果后调一个新的 `POST /api/transcripts` 写入 — 但为节省 72h 时间, 我们直接在前端把识别结果当 `finalText` 显示, **跳过 Transcript 入库**, 模板生成时改为接受一个临时 `text` 字段。

为避免破坏 generate 路由契约, 简化方案: 当走 Web Speech 时, 前端先调一个新的 `/api/transcripts/manual` 写入一条 engine="webspeech" 的 Transcript, 拿到 transcriptId 再继续既有流程。

- [ ] **Step 1: 创建 `lib/asr/webspeech.ts`**

```ts
export type WebSpeechSession = {
  stop: () => void;
};

export function startWebSpeech(opts: {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (msg: string) => void;
}): WebSpeechSession | null {
  const Ctor =
    (typeof window !== "undefined" &&
      ((window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition)) || null;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = "zh-CN";
  rec.continuous = true;
  rec.interimResults = true;

  let finalAcc = "";
  rec.onresult = (e: any) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalAcc += r[0].transcript;
      else interim += r[0].transcript;
    }
    if (interim) opts.onPartial(interim);
  };
  rec.onerror = (e: any) => opts.onError(e?.error ?? "webspeech error");
  rec.onend = () => opts.onFinal(finalAcc);

  rec.start();
  return { stop: () => rec.stop() };
}
```

- [ ] **Step 2: 创建 `app/api/transcripts/manual/route.ts`**

```ts
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getOrCreateSessionId } from "@/lib/session/anonymous";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const sessionId = await getOrCreateSessionId();
  const { text, engine } = (await req.json()) as { text?: string; engine?: string };
  if (!text) return new Response("text required", { status: 400 });
  const t = await prisma.transcript.create({
    data: { sessionId, text, engine: engine === "webspeech" ? "webspeech" : "xunfei" },
  });
  return Response.json({ transcriptId: t.id });
}
```

- [ ] **Step 3: 修改 `components/recorder.tsx` — 添加降级逻辑**

在 `start()` 里, 把已有的 try 块包一层超时(8s 内拿不到任何 partial/final 视为失败), 触发后切到 Web Speech。

具体改动: 在 `Recorder` 函数顶部加 import:
```tsx
import { startWebSpeech } from "@/lib/asr/webspeech";
```

把整个 `start()` 函数替换为:
```tsx
async function start() {
  if (state !== "idle") return;
  setState("recording");

  let gotAnyResult = false;
  const fallback = () => {
    if (gotAnyResult) return;
    onError("讯飞超时,切换到浏览器识别");
    procRef.current?.disconnect();
    ctxRef.current?.close().catch(() => {});
    writerRef.current?.close().catch(() => {});

    const ws = startWebSpeech({
      onPartial: (t) => {
        gotAnyResult = true;
        onPartial(t);
      },
      onFinal: async (t) => {
        if (!t) return;
        const r = await fetch("/api/transcripts/manual", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: t, engine: "webspeech" }),
        });
        const j = (await r.json()) as { transcriptId: string };
        onFinal(j.transcriptId, t);
      },
      onError: (msg) => onError(msg),
    });
    if (!ws) onError("浏览器不支持语音识别");
    setState("idle");
  };

  const timer = setTimeout(fallback, 8000);

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    procRef.current = proc;

    const ts = new TransformStream();
    writerRef.current = ts.writable.getWriter();

    proc.onaudioprocess = (e) => {
      const f = e.inputBuffer.getChannelData(0);
      const pcm = downsample(f, ctx.sampleRate, 16000);
      writerRef.current?.write(new Uint8Array(pcm.buffer)).catch(() => {});
    };
    src.connect(proc);
    proc.connect(ctx.destination);

    const resp = await fetch("/api/asr/stream", {
      method: "POST",
      body: ts.readable as any,
      // @ts-expect-error
      duplex: "half",
      headers: { "Content-Type": "application/octet-stream" },
    });
    if (!resp.body) throw new Error("no response body");
    readSse(resp.body, {
      onPartial: (t) => {
        gotAnyResult = true;
        clearTimeout(timer);
        onPartial(t);
      },
      onFinal: (id, text) => {
        gotAnyResult = true;
        clearTimeout(timer);
        onFinal(id, text);
      },
      onError: (msg) => {
        clearTimeout(timer);
        onError(msg);
        fallback();
      },
    });
  } catch (err: any) {
    clearTimeout(timer);
    setState("error");
    onError(err?.message ?? "recording failed");
  }
}
```

并修改 page.tsx 的 `onFinal` 回调(已有), 让其同时把 engine 切回真实值。修改 `app/page.tsx` 里 Recorder 的 `onFinal`:

```tsx
onFinal={(id, text) => {
  setTranscriptId(id);
  setFinalText(text);
  setPartial("");
  // 引擎判断: 由 recorder 通过 onError("…切换到浏览器识别…") 提示过, 这里默认 xunfei
  setMetrics((s) => ({ ...s, engine: s.engine === "webspeech" ? "webspeech" : "xunfei" }));
}}
onError={(msg) => {
  if (msg.includes("浏览器识别")) {
    setMetrics((s) => ({ ...s, engine: "webspeech" }));
  }
  console.warn("recorder", msg);
}}
```

- [ ] **Step 4: 手动测试降级**

临时把 `.env.local` 里 `XUNFEI_API_KEY` 改成错误值, 重启 dev, 录音 → 8 秒后应自动切换并完成识别(用 Chrome 浏览器,Safari 也支持)。

- [ ] **Step 5: 把环境恢复并提交**

恢复 `.env.local` 真实 key, 然后:
```bash
git add lib/asr/webspeech.ts app/api/transcripts/manual/route.ts components/recorder.tsx app/page.tsx
git commit -m "feat(asr): web speech fallback with 8s timeout"
```

---

### Task 28: 引用高亮 (RAG 来源标记)

**Files:**
- Modify: `app/api/templates/generate/route.ts`, `lib/templates/registry.ts`, `components/template-tabs.tsx`

让模型在引用知识库内容时, 用 `[[来源:标题]]` 内联标记, 前端再渲染成淡色徽章。

- [ ] **Step 1: 修改 `lib/templates/registry.ts` — 增强 wrap**

把 `wrap` 函数替换为:
```ts
const wrap = (transcript: string, ragContext: string, instruction: string) =>
  `${instruction}\n\n如果 <context> 非空, 当你引用其中事实时, **必须**在该句末尾追加 \`[[来源:文档标题]]\` 标记(标题取自 chunk 的 source 属性)。如果未引用,不要写标记。\n\n<context>${ragContext}</context>\n\n<transcript>${transcript}</transcript>\n\n严格按上面的转写内容生成,不要编造未提及的事实。`;
```

- [ ] **Step 2: 修改 `components/template-tabs.tsx` — 渲染徽章**

替换内容渲染那段:
```tsx
{content[active]}
```
为:
```tsx
<HighlightedContent text={content[active] ?? ""} />
```

并在文件顶部 import 后追加组件:
```tsx
function HighlightedContent({ text }: { text: string }) {
  const parts = text.split(/(\[\[来源:[^\]]+\]\])/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\[\[来源:([^\]]+)\]\]$/);
        if (m) {
          return (
            <span
              key={i}
              className="inline-block ml-1 px-1.5 py-0.5 text-[10px] rounded bg-brand-soft text-brand"
              title="引用自知识库"
            >
              📚 {m[1]}
            </span>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}
```

- [ ] **Step 3: 手动验证**

```bash
pnpm dev
```

加一篇文档(标题 "项目X纪要", 内容里写 "上周结论是预算砍 30%"), 录音说 "把项目X的最新进展整理成邮件", 看模板输出里是否出现 `📚 项目X纪要` 徽章。

- [ ] **Step 4: 提交**

```bash
git add lib/templates/registry.ts components/template-tabs.tsx
git commit -m "feat(rag): inline citation badges"
```

---

### Task 29: 视觉打磨 + 移动端布局

**Files:**
- Modify: `app/page.tsx`, `app/globals.css`

优先保证 1280×800 笔记本与 iPhone 14 (390×844) 都能用, 不追求像素级细节。

- [ ] **Step 1: 修改 `app/globals.css` — 加品牌细节**

把现有内容替换为(保留 Task 1 写入的 `@theme` token 定义,在底部追加视觉细节):
```css
@import "tailwindcss";

:root {
  --background: #f8fafc;
  --foreground: #0f172a;
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-brand: #6366F1;
  --color-brand-soft: #EEF2FF;
  --font-sans: "Inter", "Source Han Sans CN", system-ui, sans-serif;
}

html, body { height: 100%; }
body {
  background: var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}

::selection { background: #EEF2FF; color: #4338CA; }
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
```

注意: Tailwind 4 用 `@import "tailwindcss"` 而不是 `@tailwind base/components/utilities`,品牌色通过 `@theme inline` 块里的 `--color-brand` / `--color-brand-soft` token 暴露给工具类(`bg-brand`、`text-brand`、`bg-brand-soft` 等),而不是 JS `tailwind.config.ts`。`--background` 由 slate-50 改为浅灰底色以提升视觉层次。

- [ ] **Step 2: 修改 `app/page.tsx` — 移动端把双面板改为上下堆叠 + 录音按钮 sticky**

把 `<main>` 区域替换为:
```tsx
<main className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 p-3 md:p-4 overflow-hidden">
  <section className="overflow-hidden min-h-[35vh] md:min-h-0">
    <TranscriptPanel partial={partial} finalText={finalText} />
  </section>
  <section className="overflow-hidden min-h-[35vh] md:min-h-0">
    <TemplateTabs ... />
  </section>
</main>
<div className="sticky bottom-0 flex justify-center pb-3 pt-2 bg-gradient-to-t from-slate-50 to-transparent">
  <Recorder ... />
</div>
```

(注: `...` 处保留 Task 15 已写好的 props, 不要复制示例值。)

- [ ] **Step 3: 浏览器测试**

```bash
pnpm dev
```
在 Chrome DevTools 切到 iPhone 14, 验证:
- 上下堆叠布局可滚动
- 录音按钮仍可见
- 模板 Tab 横向不溢出(必要时给 Tab 容器加 `overflow-x-auto`)

如出现 Tab 横向溢出, 修改 `components/template-tabs.tsx` 里 `<div className="flex border-b">` 加 ` overflow-x-auto`。

- [ ] **Step 4: 提交**

```bash
git add app/page.tsx app/globals.css components/template-tabs.tsx
git commit -m "style: mobile layout + brand polish"
```

---

### Task 30: 键盘快捷键提示 + 复制按钮

**Files:**
- Modify: `components/template-tabs.tsx`, `components/transcript-panel.tsx`

- [ ] **Step 1: 给模板面板加复制按钮**

在 `components/template-tabs.tsx` 内容区域顶部, 加一个右上角复制按钮。把现有 `<div className="flex-1 overflow-auto p-4 ...>` 块替换为:
```tsx
<div className="flex-1 overflow-auto p-4 whitespace-pre-wrap leading-7 relative">
  {transcriptId && content[active] && (
    <button
      onClick={() => navigator.clipboard.writeText(content[active] ?? "").catch(() => {})}
      className="absolute top-2 right-2 px-2 py-1 text-xs rounded border bg-white hover:bg-slate-50"
    >
      📋 复制
    </button>
  )}
  {!transcriptId && (
    <div className="text-slate-400">先说点什么,再切到某个模板看效果。</div>
  )}
  {transcriptId && !content[active] && loading[active] && (
    <div className="text-slate-400">生成中…</div>
  )}
  <HighlightedContent text={content[active] ?? ""} />
</div>
```

- [ ] **Step 2: 给转写面板加快捷键提示**

修改 `components/transcript-panel.tsx`, 把"按住空格…"那行替换为:
```tsx
<div className="text-slate-400">
  按住 <kbd className="px-1.5 py-0.5 border rounded text-xs bg-slate-100">空格</kbd> 或长按右下按钮说话…
</div>
```

- [ ] **Step 3: 提交**

```bash
git add components/template-tabs.tsx components/transcript-panel.tsx
git commit -m "feat(ui): copy button + keyboard hint"
```

---

### Task 31: Prompt 微调(基于真实样例)

**Files:**
- Modify: `lib/templates/registry.ts`

针对手动测试中观察到的失误(常见: 邮件开头啰嗦/周报凑字数/钉钉超长), 微调 5 条 prompt。这不是炫技, 是让"演示样例"看起来稳。

- [ ] **Step 1: 准备 3 条测试转写**

把以下文本各自录一遍, 收集 5 个 Tab 的输出, 标记问题:
1. "明天上午 10 点开周会, 张三同步设计进展, 李四负责数据准备"
2. "上周做了登录页改版, 转化率提了 4%, 下周计划接入 SSO, 风险是 IT 审批可能拖到月底"
3. "客户提了一个新需求, 加批量导出, 我估了 5 人天, 想让产品出 PRD 后再排期"

- [ ] **Step 2: 在 `lib/templates/registry.ts` 中针对性优化**

例如(以邮件为例)若发现开头啰嗦, 在 instruction 里加:
> "邮件开头一句话切入, 不要用'希望您一切顺利'之类的客套话。"

(具体字句根据 Step 1 的真实输出调整, 但每条 prompt 至少应有 1 处具体的 do/don't。)

- [ ] **Step 3: 重跑同样的 3 条转写**, 主观对比, 确认改善。

- [ ] **Step 4: 提交**

```bash
git add lib/templates/registry.ts
git commit -m "tune(templates): tighten prompts based on real samples"
```

---

### Task 32: Bug Bash + 边界

**Files:**
- (可能修任意之前的文件)

这一步是定时打怪: 60 分钟内尽可能跑边界场景, 修明显的 bug, **不要开新功能**。

- [ ] **Step 1: 列清单, 逐项跑**

| 场景 | 期望行为 |
|---|---|
| 录音中刷新页面 | 不报红屏, 状态回 idle |
| 转写为空就切 Tab | 友好占位文案 |
| 同一段转写连点同一 Tab 5 次 | 只生成一次, 后续命中缓存 |
| 知识库塞 200k 字 | 索引成功或友好失败 |
| 同时索引文档时切回主页生成 | 生成正常, 不报错 |
| 删除唯一文档后再生成 | RAG 片段=0, 仍能输出 |
| Vercel cold start 后第一次按空格 | 第一次延迟接受范围内(5s 以内) |
| 关 ASR key 后录音 | 8s 后自动切 Web Speech |
| 关 DeepSeek key 后切 Tab | 看到友好错误, 状态栏不卡死 |
| Safari/Chrome/Edge 三浏览器 | 至少 Chrome + Safari 通过 |

- [ ] **Step 2: 在 `app/page.tsx` 全局加错误兜底**

如果 generate 路由返回 error 事件, 在 Tab 里展示一行红字。修改 `components/template-tabs.tsx` 的 SSE 解析, 在事件 switch 里加:
```ts
else if (event === "error") {
  setContent((s) => ({ ...s, [id]: `生成失败: ${obj.message}` }));
}
```

- [ ] **Step 3: 修每一个清单里**实际**出现的 bug, 单独提交**

```bash
# 每修一个就 commit
git commit -m "fix: <一句话描述>"
```

- [ ] **Step 4: 部署**

```bash
vercel --prod
```

再用线上 URL 跑一遍清单。

---

### Task 33: 演示脚本 + 录屏

**Files:**
- Create: `docs/superpowers/demo-script.md`

72h 比赛评审多半看视频或现场演示。3 分钟的稿子比 30 分钟的代码值钱。

- [ ] **Step 1: 写 `docs/superpowers/demo-script.md`**

```markdown
# Shining-moon 3 分钟演示脚本

## 角色
- 演示者: 一名职场员工, 周一上午要发周报和会议邮件

## 时间轴

**00:00 - 00:15 开场**
> "用一句话讲, Shining-moon 把你说的一段话变成 5 种职场文体。"
- 屏幕: 主页, 指向左面板和右 5 Tab

**00:15 - 00:45 L1 演示**
- 按住空格说: "上周完成登录页改版,转化率提了 4 个点,这周计划接入 SSO"
- 松开 → 看到完整转写
- 切 "周报" → 流式生成
- 切 "钉钉消息" → 流式生成(秒回, 因为复用 transcript)
- 解说: "切 Tab 不需要重说, 5 种文体并行可用, 已生成的会缓存"

**00:45 - 01:45 L2 演示(差异化)**
- 打开知识库抽屉, 粘贴 "项目飞星周会纪要"(预先备好,~2000 字)
- 点 添加, 看到 ✅indexed + n 片段
- 关掉抽屉, 录音说: "把项目飞星上周的结论整理成邮件给客户"
- 切 "商务邮件" → 输出里出现 📚 项目飞星周会纪要 徽章
- 解说: "RAG 让 AI 用上**你自己的资料**, 而不是只懂通用废话"

**01:45 - 02:30 健壮性**
- 状态栏: 指着成本 ¥0.0xxx / 延迟 / RAG 片段
- 解说: "成本可见, 一次生成几厘钱"
- 关掉网络/换无效 key 演示降级到 Web Speech(可选, 风险大可剪掉)

**02:30 - 03:00 收尾**
- 一句话价值主张: "不是又一个语音输入法。这是把你嘴里的话, 变成发得出去的文字。"
- 露出二维码/链接

## 录屏命令(Windows)
- 用 OBS 或 ShareX, 1080p 30fps
- 麦克风用耳机麦, 不要内置麦
- 浏览器用 Chrome 隐身窗 + 关闭通知

## 备份方案
- 录屏 + 备好 Vercel URL
- 准备 3 段示例转写, 现场任选
```

- [ ] **Step 2: 录屏一次, 看回放, 再录一次, 留最好的那条**

不要追求一次过, 准备 30 分钟。

- [ ] **Step 3: 提交脚本**

```bash
git add docs/superpowers/demo-script.md
git commit -m "docs: 3-min demo script"
```

---

### Task 34: README + 提交材料

**Files:**
- Modify: `README.md`(目前几乎为空)

- [ ] **Step 1: 重写 `README.md`**

```markdown
# Shining-moon · 语音工作台

> 说一句话,产出 5 种职场文体 — 会议纪要 / 商务邮件 / 周报 / 项目提案 / 钉钉消息。差异化:可注入用户自有文档的 RAG 上下文。

## 在线 Demo

- 线上地址: https://shining-moon-<hash>.vercel.app
- 演示视频: <放视频链接>
- 演示脚本: [docs/superpowers/demo-script.md](docs/superpowers/demo-script.md)

## 技术栈

| 层 | 选择 | 备注 |
|---|---|---|
| 框架 | Next.js 16 App Router · Node runtime | 单进程全栈 |
| 数据 | Neon Postgres + pgvector(HNSW) · Prisma | 一栈搞定关系 + 向量 |
| ASR | 讯飞 RTASR(WS) + Web Speech API 降级 | 服务端代理转 SSE |
| LLM | DeepSeek V3 · 流式 chat completions | ¥1/M in, ¥2/M out |
| Embedding | Voyage AI voyage-3 · 1024 维 | 中英文表现稳 |
| 样式 | Tailwind CSS 4(CSS-first `@theme`) | 无 JS config |
| 部署 | Vercel · 60s function timeout | |

## 核心交互

- 推按式录音(空格 or 长按按钮)
- 5 个模板 Tab 懒加载 + 缓存(`@@unique([transcriptId, templateId])`)
- 知识库抽屉: 粘贴文本 → 自动 chunk + 向量化 → 生成时 top-4 注入
- 状态栏 5 指标: 成本 / 延迟 / 准确度 / 引擎 / RAG 片段

## 本地开发

```bash
cp .env.example .env.local  # 填入密钥
pnpm install
npx prisma migrate dev
pnpm dev
```

## 设计与计划

- 设计文档: [docs/superpowers/specs/2026-05-23-shining-moon-design.md](docs/superpowers/specs/2026-05-23-shining-moon-design.md)
- 实施计划: [docs/superpowers/plans/2026-05-23-shining-moon.md](docs/superpowers/plans/2026-05-23-shining-moon.md)
- 决策日志: [docs/superpowers/checkpoints.md](docs/superpowers/checkpoints.md)

## 已知限制

- 仅支持中文转写
- 知识库仅接收纯文本(无 PDF/Word 解析)
- 无登录, 数据按浏览器 cookie 隔离
- Vercel free plan 对长流式响应有 60s 上限, 极长文档生成可能截断

## 许可

MIT
```

- [ ] **Step 2: 提交**

```bash
git add README.md
git commit -m "docs: README with demo links and stack overview"
```

---

### Task 35: 最终提交 & 收尾

**Files:**
- (无文件改动)

- [ ] **Step 1: 最后部署**

```bash
git push
vercel --prod
```

- [ ] **Step 2: 跑一次完整冒烟**

按 `docs/superpowers/demo-script.md` 的时间轴, 在线上完整走一遍。任何崩溃 → 立即 `vercel rollback`。

- [ ] **Step 3: 准备提交材料 checklist**

| 项 | 状态 |
|---|---|
| 线上 URL 可访问 | ☐ |
| 演示视频(≤ 3 分钟) | ☐ |
| 源码仓库公开链接 | ☐ |
| README 含演示链接 | ☐ |
| 设计文档 + 实施计划 | ☐ |
| 决策日志(2 个 checkpoint) | ☐ |

- [ ] **Step 4: 比赛平台提交**

按比赛规则填表/上传。

- [ ] **Step 5: 写一段 100 字以内的项目简介(放到提交表单的"项目说明"栏)**

```
Shining-moon 是一个面向职场白领的 AI 语音工作台:
按住空格说一段话, 即可在右侧 5 个 Tab 里得到会议纪要、
商务邮件、周报、项目提案、钉钉消息 5 种文体。
独特之处在于内置 RAG, 可粘贴公司内部文档, 让 AI 直接
引用你团队的术语、人名与数据, 而不是输出通用废话。
讯飞 + Web Speech 双引擎容灾, DeepSeek 流式生成,
Neon pgvector 向量检索, 全部跑在 Vercel 无服务器上。
```

- [ ] **Step 6: 收尾标签**

```bash
git tag v1.0.0-submission
git push --tags
```

完成。下一步在 [docs/superpowers/checkpoints.md](docs/superpowers/checkpoints.md) 写一段 retro: 哪些决定救了项目, 哪些坑下次避开。

---

## 自检 (Self-Review)

写完整张计划后, 按 spec 逐项核对:

**1. Spec 覆盖检查**

| Spec 章节 | 对应任务 |
|---|---|
| §3.1 ASR 流式 | Task 6, 7 |
| §3.2 模板生成 | Task 10, 11, 12, 24 |
| §3.3 RAG 注入 | Task 19, 20, 21, 22, 23, 24, 28 |
| §3.4 Web Speech 降级 | Task 27 |
| §4.1 数据库 schema | Task 3 |
| §4.2 5 模板 prompt | Task 10 |
| §4.3 缓存(transcriptId+templateId) | Task 12 |
| §4.4 文档状态(indexed/failed) | Task 21, 25 |
| §4.5 状态栏 5 指标 | Task 14, 15 |
| §5.1 L1/L2/L3 + GO/NO-GO | Task 18, 26 |
| §6.x API 契约 | Task 7, 12, 21, 22 |
| §7 部署 | Task 17, 25, 35 |
| §8 演示与提交 | Task 33, 34, 35 |

**2. 占位扫描** — 已检查无 "TBD/TODO/implement later" 字样; 所有代码步骤都给了完整代码; "Similar to Task N" 风格已避免。

**3. 类型一致性** — 关键符号:
- `TemplateId` / `TemplateDef` / `getTemplate()` (Task 10) → 在 Task 12, 13, 28, 31 中保持一致
- `sseEncoder()` / `SSE_HEADERS` (Task 4) → Task 7, 12 使用
- `getOrCreateSessionId()` (Task 4) → Task 7, 12, 21, 22, 27 使用
- `prisma.generatedOutput` 复合唯一约束名 `transcriptId_templateId` (Task 3) → Task 12 中 upsert 使用一致
- `RetrievedContext { text, chunks }` (Task 23) → Task 24 解构 `retrieved.text` / `retrieved.chunks` 一致
- `ragChunks` 字段 (Task 3) → Task 12, 24 写入, Task 14, 15 显示, 命名贯穿
- `engine: "xunfei" | "webspeech"` (Task 3 schema) → Task 7, 27 写入, Task 14, 15 显示

无类型漂移。计划完成。







