import { jackApi, clientIp, json, bodyOf } from "@/lib/jack";

// Jack can take a few model rounds (tools) before he answers.
export const maxDuration = 30;

export async function POST(request: Request) {
  const body = await bodyOf(request);
  if (body === null) return json(400, { error: "bad json" });
  try {
    const [status, payload] = await jackApi.jack(body, clientIp(request));
    return json(status, payload);
  } catch (error) {
    console.error("[jack]", error);
    return json(503, { fallback: true });
  }
}
