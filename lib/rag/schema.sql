-- 在 Neon 控制台执行一次即可
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS rag_doc (
  id          BIGSERIAL PRIMARY KEY,
  title       TEXT NOT NULL,
  source      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rag_chunk (
  id          BIGSERIAL PRIMARY KEY,
  doc_id      BIGINT NOT NULL REFERENCES rag_doc(id) ON DELETE CASCADE,
  ord         INT NOT NULL,
  content     TEXT NOT NULL,
  embedding   vector(1024) NOT NULL
);

CREATE INDEX IF NOT EXISTS rag_chunk_doc_idx ON rag_chunk (doc_id);
CREATE INDEX IF NOT EXISTS rag_chunk_emb_idx
  ON rag_chunk USING hnsw (embedding vector_cosine_ops);
