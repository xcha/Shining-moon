import { db, ragEnabled } from "@/lib/rag/db";

export async function POST(req: Request) {
  if (!ragEnabled()) {
    return Response.json({ error: "RAG not configured" }, { status: 503 });
  }
  const body = (await req.json().catch(() => null)) as { id?: number } | null;
  const id = Number(body?.id);
  if (!Number.isFinite(id) || id <= 0) {
    return Response.json({ error: "id required" }, { status: 400 });
  }
  await db().query(`DELETE FROM rag_doc WHERE id = $1`, [id]);
  return Response.json({ ok: true });
}
