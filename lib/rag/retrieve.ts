import { db, ragEnabled, toVector } from "./db";
import { embed } from "./embed";

export type Hit = { docId: number; title: string; content: string; score: number };

export async function retrieve(query: string, k = 4): Promise<Hit[]> {
  if (!ragEnabled() || !query.trim()) return [];
  const [vec] = await embed([query], "query");
  const rows = (await db().query(
    `SELECT c.doc_id   AS "docId",
            d.title    AS title,
            c.content  AS content,
            1 - (c.embedding <=> $1::vector) AS score
       FROM rag_chunk c
       JOIN rag_doc d ON d.id = c.doc_id
   ORDER BY c.embedding <=> $1::vector
      LIMIT $2`,
    [toVector(vec), k]
  )) as Hit[];
  return rows.filter((r) => r.score > 0.2);
}

export function formatContext(hits: Hit[]): string {
  if (!hits.length) return "";
  return hits
    .map((h, i) => `【参考 ${i + 1} · 来源:${h.title}】\n${h.content}`)
    .join("\n\n");
}
