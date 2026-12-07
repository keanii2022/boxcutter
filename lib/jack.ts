import { createJackApi } from "../prototype/jack-api.mjs";

type Answer = Promise<[status: number, payload: unknown]>;

// One per server instance, so its in-memory usage limits are shared by the requests it serves.
const api = createJackApi({});
export const jackApi = {
  jack: (body: unknown, ip: string) => api.jack(body, ip) as Answer,
  plan: (body: unknown, ip: string) => api.plan(body, ip) as Answer,
};

export function clientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function json(status: number, payload: unknown) {
  return Response.json(payload, { status, headers: { "Cache-Control": "no-store" } });
}

// Bad or empty JSON is the caller's mistake, not a server error.
export async function bodyOf(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
