/**
 * Reads a JSON request body, stopping as soon as it passes `maxBytes` so a huge post is never buffered or parsed.
 * Null when it's too big; `{ json: null }` when it isn't JSON.
 */
export async function readJsonBody(request: Request, maxBytes: number): Promise<{ json: unknown } | null> {
  // Content-Length can be missing or lie, so the stream is counted too.
  if (Number(request.headers.get('content-length')) > maxBytes) return null;
  if (!request.body) return { json: null };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return { json: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
  } catch {
    return { json: null };
  }
}

export const tooLarge = () => Response.json({ error: 'too large' }, { status: 413 });
