import { jackApi, clientIp, json } from "@/lib/jack";

// Jack can take a few model rounds (tools) before he answers.
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const [status, payload] = await jackApi.jack(await request.json(), clientIp(request));
    return json(status, payload);
  } catch (error) {
    console.error("[jack]", error);
    return json(503, { fallback: true });
  }
}
