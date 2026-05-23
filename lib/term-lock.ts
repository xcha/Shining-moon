export type TermLock = {
  /** ASR 容易听错的词 — 一个或多个变体,用 / 分隔 */
  from: string;
  /** 想要替换成的目标 */
  to: string;
};

const STORAGE_KEY = "shining-moon.term-locks";

export function loadTermLocks(): TermLock[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LOCKS;
    const arr = JSON.parse(raw) as TermLock[];
    if (!Array.isArray(arr)) return DEFAULT_LOCKS;
    return arr.filter(
      (x): x is TermLock =>
        x && typeof x.from === "string" && typeof x.to === "string"
    );
  } catch {
    return DEFAULT_LOCKS;
  }
}

export function saveTermLocks(locks: TermLock[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(locks));
}

export const DEFAULT_LOCKS: TermLock[] = [
  { from: "月光烤鸡/月光烧鸡/月光科级", to: "月光科技" },
  { from: "张总/张宗", to: "张总" },
  { from: "海外县/海外现", to: "海外线" },
];

/** 把一条 from 拆为变体集合,小写匹配 */
function variants(from: string): string[] {
  return from
    .split(/[\/、,，\s]+/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 对文本做强替换 — 长 from 优先,避免短串先匹配吞掉长串 */
export function applyTermLocks(text: string, locks: TermLock[]): string {
  if (!text || !locks.length) return text;
  const pairs: { from: string; to: string }[] = [];
  for (const l of locks) {
    const to = l.to.trim();
    if (!to) continue;
    for (const v of variants(l.from)) {
      if (!v || v === to) continue;
      pairs.push({ from: v, to });
    }
  }
  pairs.sort((a, b) => b.from.length - a.from.length);
  let out = text;
  for (const { from, to } of pairs) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}

/** 统计一次替换中实际命中的条数 (供 UI 提示) */
export function countLockHits(text: string, locks: TermLock[]): number {
  if (!text || !locks.length) return 0;
  let hits = 0;
  for (const l of locks) {
    for (const v of variants(l.from)) {
      if (!v) continue;
      const matches = text.split(v).length - 1;
      if (matches > 0) hits += matches;
    }
  }
  return hits;
}
