import { createHash, createHmac } from "node:crypto";

const RTASR_HOST = "wss://rtasr.xfyun.cn/v1/ws";

export async function GET() {
  const appId = process.env.XUNFEI_APP_ID;
  const apiKey = process.env.XUNFEI_API_KEY;

  if (!appId || !apiKey) {
    return Response.json({ enabled: false }, { status: 200 });
  }

  const ts = Math.floor(Date.now() / 1000).toString();
  const baseString = createHash("md5").update(appId + ts).digest("hex");
  const signa = createHmac("sha1", apiKey).update(baseString).digest("base64");

  const url = `${RTASR_HOST}?appid=${encodeURIComponent(appId)}&ts=${ts}&signa=${encodeURIComponent(signa)}`;

  return Response.json({ enabled: true, url });
}
