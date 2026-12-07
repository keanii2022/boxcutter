import { jackApi, clientIp, json, bodyOf } from "@/lib/jack";

export async function POST(request: Request) {
  const body = await bodyOf(request);
  if (body === null) return json(400, { error: "bad json" });
  try {
    const [status, payload] = await jackApi.plan(body, clientIp(request));
    return json(status, payload);
  } catch (error) {
    console.error("[plan]", error);
    return json(500, { error: "not saved" });
  }
}
