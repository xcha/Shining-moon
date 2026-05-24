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

type SignResp = { enabled: boolean; url?: string; appId?: string };

type IatResult = {
  ws?: Array<{ cw?: Array<{ w?: string }> }>;
  ls?: boolean;
  pgs?: "apd" | "rpl";
  rg?: [number, number];
};

type IatResp = {
  code?: number;
  message?: string;
  sid?: string;
  data?: {
    status?: number;
    result?: IatResult;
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

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function extractText(result: IatResp["data"] extends infer D
  ? D extends { result?: infer R }
    ? R
    : never
  : never): string {
  let text = "";
  for (const w of result?.ws ?? []) {
    for (const c of w.cw ?? []) {
      text += c.w ?? "";
    }
  }
  return text;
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
  if (!j.enabled || !j.url || !j.appId) return null;

  const appId = j.appId;
  const ws = new WebSocket(j.url);
  ws.binaryType = "arraybuffer";

  let mic: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let proc: ScriptProcessorNode | null = null;
  let src: MediaStreamAudioSourceNode | null = null;
  let pending = new Uint8Array(0);
  let aborted = false;
  let firstFrameSent = false;
  let finalFrameSent = false;
  // 动态修正(pgs/rpl) 滚动文本所需:
  // - committedText: 已落定的、不会再被替换的文本
  // - lastApdText:   上一次 apd(追加) 的增量,会被下一条 rpl 整体替换
  let committedText = "";
  let lastApdText = "";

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

  const sendIatFrame = (audio: Uint8Array, status: 0 | 1 | 2) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const audioB64 = audio.length > 0 ? bytesToBase64(audio) : "";
    const frame: Record<string, unknown> = {
      data: {
        status,
        format: "audio/L16;rate=16000",
        encoding: "raw",
        audio: audioB64,
      },
    };
    if (status === 0) {
      frame.common = { app_id: appId };
      frame.business = {
        language: "zh_cn",
        domain: "iat",
        accent: "mandarin",
        vad_eos: 5000,
        dwa: "wpgs",
      };
    }
    try {
      ws.send(JSON.stringify(frame));
    } catch {}
  };

  const flushFrames = () => {
    while (pending.length >= FRAME_BYTES) {
      const chunk = pending.slice(0, FRAME_BYTES);
      const status: 0 | 1 = firstFrameSent ? 1 : 0;
      sendIatFrame(chunk, status);
      firstFrameSent = true;
      pending = pending.slice(FRAME_BYTES);
    }
  };

  const sendFinalFrame = () => {
    if (finalFrameSent) return;
    finalFrameSent = true;
    // 把残留不足 1 帧的 PCM 一起带上,status=2
    const tail = pending;
    pending = new Uint8Array(0);
    if (!firstFrameSent) {
      // 兜底:连一帧都还没发就要结束
      sendIatFrame(tail, 0);
    } else {
      sendIatFrame(tail, 2);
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
    let resp: IatResp;
    try {
      resp = JSON.parse(e.data);
    } catch {
      return;
    }
    if (typeof resp.code === "number" && resp.code !== 0) {
      ev.onError(`讯飞错误 — ${resp.message || resp.code}`);
      return;
    }
    const result = resp.data?.result;
    if (result) {
      const chunkText = extractText(result);
      // 启用了 dwa:"wpgs" 时,result.pgs 出现:
      //   "apd" → 追加; "rpl" → 替换上一段 apd 文本
      if (result.pgs === "rpl") {
        // 整体替换上一次未提交的 apd 内容
        lastApdText = chunkText;
      } else if (result.pgs === "apd") {
        // 上一段 apd 已稳定,落定到 committed,然后开新的 apd
        committedText += lastApdText;
        lastApdText = chunkText;
      } else {
        // 没有 pgs(关闭 dwa 的情况) → 直接累加
        committedText += chunkText;
      }
      ev.onInterim(committedText + lastApdText);
    }
    if (resp.data?.status === 2) {
      const finalText = committedText + lastApdText;
      committedText = "";
      lastApdText = "";
      if (finalText) ev.onFinal(finalText);
      ev.onInterim("");
      try {
        ws.close();
      } catch {}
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
    sendFinalFrame();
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
