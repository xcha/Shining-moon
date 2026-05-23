import { db, ragEnabled } from "@/lib/rag/db";

export async function GET() {
  if (!ragEnabled()) return Response.json({ enabled: false, docs: [] });
  const rows = (await db().query(
    `SELECT d.id,
            d.title,
            d.created_at AS "createdAt",
            COUNT(c.id)::int AS chunks
       FROM rag_doc d
       LEFT JOIN rag_chunk c ON c.doc_id = d.id
       GROUP BY d.id
       ORDER BY d.created_at DESC
       LIMIT 50`
  )) as Array<{ id: number; title: string; createdAt: string; chunks: number }>;
  return Response.json({ enabled: true, docs: rows });
}
