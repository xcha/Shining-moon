import { db, ragEnabled, toVector } from "@/lib/rag/db";
import { embed } from "@/lib/rag/embed";
import { chunk } from "@/lib/rag/chunk";

const MAX_BYTES = 200_000;

export async function POST(req: Request) {
  if (!ragEnabled()) {
    return Response.json({ error: "RAG not configured" }, { status: 503 });
  }

  const ct = req.headers.get("content-type") || "";
  let title: string;
  let text: string;

  if (ct.includes("multipart/form-data")) {
    const fd = await req.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) {
      return Response.json({ error: "file required" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return Response.json({ error: "文件过大,上限 200KB" }, { status: 413 });
    }
    title = (fd.get("title") as string) || file.name;
    text = await file.text();
  } else {
    const body = (await req.json().catch(() => null)) as
      | { title?: string; text?: string }
      | null;
    if (!body?.text?.trim()) {
      return Response.json({ error: "text required" }, { status: 400 });
    }
    title = body.title?.trim() || "未命名片段";
    text = body.text;
  }

  const pieces = chunk(text);
  if (!pieces.length) {
    return Response.json({ error: "内容为空" }, { status: 400 });
  }

  const sql = db();
  const vectors = await embed(pieces, "document");

  const docRow = (await sql.query(
    `INSERT INTO rag_doc (title) VALUES ($1) RETURNING id, title, created_at`,
    [title]
  )) as Array<{ id: number; title: string; created_at: string }>;
  const doc = docRow[0];

  for (let i = 0; i < pieces.length; i++) {
    await sql.query(
      `INSERT INTO rag_chunk (doc_id, ord, content, embedding)
       VALUES ($1, $2, $3, $4::vector)`,
      [doc.id, i, pieces[i], toVector(vectors[i])]
    );
  }

  return Response.json({
    id: doc.id,
    title: doc.title,
    chunks: pieces.length,
    created_at: doc.created_at,
  });
}
