import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

let cached: NeonQueryFunction<false, false> | null = null;

export function ragEnabled(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.VOYAGE_API_KEY);
}

export function db(): NeonQueryFunction<false, false> {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL not set");
  cached = neon(url);
  return cached;
}

export function toVector(v: number[]): string {
  return `[${v.join(",")}]`;
}
