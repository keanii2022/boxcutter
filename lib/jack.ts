import { createJackApi } from "../prototype/jack-api.mjs";
import { jackMeter } from "@/lib/server/guard";

type Answer = Promise<[status: number, payload: unknown]>;

// One per server instance, so its in-memory usage limits are shared by the requests it serves.
// With the Supabase service key set, the per-IP caps and spend also live in the database.
const api = createJackApi({ meter: jackMeter() ?? undefined });
export const jackApi = {
  jack: (body: unknown, ip: string) => api.jack(body, ip) as Answer,
  plan: (body: unknown, ip: string) => api.plan(body, ip) as Answer,
};

export { clientIp } from "@/lib/server/guard";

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
