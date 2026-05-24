import { createHmac } from "node:crypto";

// 注意：必须使用 wss 协议
const IAT_WS_URL = "wss://iat-api.xfyun.cn/v2/iat";

export async function GET() {
  const appId = process.env.XUNFEI_APP_ID;
  const apiKey = process.env.XUNFEI_API_KEY;
  const apiSecret = process.env.XUNFEI_API_SECRET;

  if (!appId || !apiKey || !apiSecret) {
    return Response.json({ enabled: false }, { status: 200 });
  }

  // 1. 准备签名要素
  const host = "iat-api.xfyun.cn";
  const date = new Date().toUTCString(); // RFC1123 格式
  const requestLine = "GET /v2/iat HTTP/1.1";

  // 2. 拼接签名原文（注意每行格式和换行符）
  const signatureOrigin = `host: ${host}\ndate: ${date}\n${requestLine}`;

  // 3. 使用 apiSecret 进行 HMAC-SHA256 签名
  const hmac = createHmac("sha256", apiSecret);
  hmac.update(signatureOrigin);
  const signatureSha = hmac.digest(); // Buffer
  const signature = signatureSha.toString("base64");

  // 4. 组合 authorization 原始字符串
  const authorizationOrigin = `api_key="${apiKey}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`;

  // 5. Base64 编码 authorization
  const authorization = Buffer.from(authorizationOrigin).toString("base64");

  // 6. 构造最终 URL 并返回
  const url = `${IAT_WS_URL}?authorization=${encodeURIComponent(authorization)}&host=${encodeURIComponent(host)}&date=${encodeURIComponent(date)}`;

  return Response.json({ enabled: true, url, appId });
}
