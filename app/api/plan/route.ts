import { jackApi, clientIp, json } from "@/lib/jack";

export async function POST(request: Request) {
  try {
    const [status, payload] = await jackApi.plan(await request.json(), clientIp(request));
    return json(status, payload);
  } catch (error) {
    console.error("[plan]", error);
    return json(500, { error: "not saved" });
  }
}
