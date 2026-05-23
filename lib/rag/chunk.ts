// 中文友好分段:按段落聚合到目标长度,过长再按句号切
const TARGET = 480;
const HARD_MAX = 720;

function splitSentences(s: string): string[] {
  return s
    .split(/(?<=[。!?\n])/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function chunk(text: string): string[] {
  const paras = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  let buf = "";
  const flush = () => {
    if (buf) {
      out.push(buf);
      buf = "";
    }
  };
  for (const p of paras) {
    if (p.length > HARD_MAX) {
      flush();
      let cur = "";
      for (const sent of splitSentences(p)) {
        if (cur.length + sent.length > TARGET) {
          if (cur) out.push(cur);
          cur = sent;
        } else {
          cur += sent;
        }
      }
      if (cur) out.push(cur);
      continue;
    }
    if (buf.length + p.length + 1 > TARGET) flush();
    buf = buf ? buf + "\n" + p : p;
  }
  flush();
  return out.length ? out : [text.slice(0, HARD_MAX)];
}
