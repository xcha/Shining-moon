"use client";

const FRAME_BYTES = 1280;
const TARGET_SR = 16000;

export type AsrEvents = {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (msg: string) => void;
  onEnd: () => void;
};

export type AsrHandle = { stop: () => void; abort: () => void };

type SignResp = { enabled: boolean; url?: string };

type XunfeiResultData = {
  cn?: {
    st?: {
      type?: string;
      rt?: Array<{ ws?: Array<{ cw?: Array<{ w?: string }> }> }>;
    };
  };
};

function resampleToInt16LE(input: Float32Array, srcRate: number): Uint8Array {
  const ratio = srcRate / TARGET_SR;
  const outLen = Math.floor(input.length / ratio);
  const out = new Uint8Array(outLen * 2);
  const view = new DataView(out.buffer);
  for (let i = 0; i < outLen; i++) {
    const idx = i * ratio;
    const i0 = Math.floor(idx);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = idx - i0;
    const s = Math.max(
      -1,
      Math.min(1, input[i0] * (1 - frac) + input[i1] * frac)
    );
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return out;
}

function parseResult(
  raw: string
): { text: string; isFinal: boolean } | null {
  try {
    const j = JSON.parse(raw) as XunfeiResultData;
    const st = j?.cn?.st;
    if (!st) return null;
    // 讯飞 RTASR 约定:type "0" = 最终 / type "1" = 中间
    const isFinal = String(st.type) === "0";
    let text = "";
    for (const r of st.rt ?? []) {
      for (const w of r.ws ?? []) {
        for (const c of w.cw ?? []) {
          text += c.w ?? "";
        }
      }
    }
    return { text, isFinal };
  } catch {
    return null;
  }
}

export async function startXunfeiAsr(
  ev: AsrEvents
): Promise<AsrHandle | null> {
  let r: Response;
  try {
    r = await fetch("/api/asr/sign", { cache: "no-store" });
  } catch {
    return null;
  }
  if (!r.ok) return null;
  const j = (await r.json()) as SignResp;
  if (!j.enabled || !j.url) return null;

  const ws = new WebSocket(j.url);
  ws.binaryType = "arraybuffer";

  let mic: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let proc: ScriptProcessorNode | null = null;
  let src: MediaStreamAudioSourceNode | null = null;
  let pending = new Uint8Array(0);
  let aborted = false;

  const cleanup = () => {
    try {
      proc?.disconnect();
    } catch {}
    try {
      src?.disconnect();
    } catch {}
    ctx?.close().catch(() => {});
    mic?.getTracks().forEach((t) => t.stop());
    mic = null;
    ctx = null;
    proc = null;
    src = null;
  };

  const flushFrames = () => {
    while (pending.length >= FRAME_BYTES) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(pending.slice(0, FRAME_BYTES));
      }
      pending = pending.slice(FRAME_BYTES);
    }
  };

  ws.addEventListener("open", async () => {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      ctx = new AudioContext();
      src = ctx.createMediaStreamSource(mic);
      proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        if (aborted || ws.readyState !== WebSocket.OPEN) return;
        const ch = e.inputBuffer.getChannelData(0);
        const frame = resampleToInt16LE(ch, ctx!.sampleRate);
        const merged = new Uint8Array(pending.length + frame.length);
        merged.set(pending, 0);
        merged.set(frame, pending.length);
        pending = merged;
        flushFrames();
      };
      src.connect(proc);
      proc.connect(ctx.destination);
    } catch (err) {
      ev.onError(`麦克风开启失败 — ${(err as Error).message}`);
      try {
        ws.close();
      } catch {}
    }
  });

  ws.addEventListener("message", (e) => {
    if (typeof e.data !== "string") return;
    let j: { action?: string; code?: string; desc?: string; data?: string };
    try {
      j = JSON.parse(e.data);
    } catch {
      return;
    }
    if (j.action === "started") return;
    if (j.action === "error") {
      ev.onError(`讯飞错误 — ${j.desc || j.code || "未知"}`);
      return;
    }
    if (j.action === "result" && typeof j.data === "string") {
      const p = parseResult(j.data);
      if (!p) return;
      if (p.isFinal) {
        if (p.text) ev.onFinal(p.text);
        ev.onInterim("");
      } else {
        ev.onInterim(p.text);
      }
    }
  });

  ws.addEventListener("error", () => {
    if (!aborted) ev.onError("讯飞连接异常");
  });

  ws.addEventListener("close", () => {
    cleanup();
    ev.onEnd();
  });

  const stop = () => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ end: true }));
      } catch {}
    }
    cleanup();
  };

  const abort = () => {
    aborted = true;
    try {
      ws.close();
    } catch {}
    cleanup();
  };

  return { stop, abort };
}
