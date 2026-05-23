const ENDPOINT = "https://api.voyageai.com/v1/embeddings";

type Voyage = {
  data: Array<{ embedding: number[] }>;
};

export async function embed(
  texts: string[],
  inputType: "document" | "query"
): Promise<number[][]> {
  const key = process.env.VOYAGE_API_KEY;
  if (!key) throw new Error("VOYAGE_API_KEY not set");
  const model = process.env.VOYAGE_MODEL || "voyage-3";
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ input: texts, model, input_type: inputType }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`Voyage ${r.status}: ${t.slice(0, 200)}`);
  }
  const j = (await r.json()) as Voyage;
  return j.data.map((d) => d.embedding);
}
