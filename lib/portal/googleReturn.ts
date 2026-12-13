// No imports, so `node --test` can run its test without the Next toolchain.

type Session = { user?: unknown };
type Listener<S> = (event: string, session: S | null) => void;

export const GOOGLE_RETURN_TIMEOUT_MS = 8000;

/**
 * Waits on the page Google sends people back to (?code=…) until sign-in either lands or clearly won't.
 * Supabase trades the code before it reports INITIAL_SESSION, so INITIAL_SESSION with no session means
 * the trade failed (say, a link opened in a different browser). The timeout covers it never reporting.
 * Calls exactly one of onSession / onFail, then stops listening. Returns a cancel for unmount.
 */
export function watchGoogleReturn<S extends Session>(opts: {
  subscribe: (listener: Listener<S>) => () => void;
  onSession: (session: S) => void;
  onFail: () => void;
  timeoutMs?: number;
}): () => void {
  let settled = false;
  const listening: { unsubscribe?: () => void } = {};
  let unsubscribeWhenReady = false;

  const stop = () => {
    settled = true;
    clearTimeout(timer);
    // The listener can fire while subscribe() is still running, before it has handed back its unsubscribe.
    if (listening.unsubscribe) listening.unsubscribe();
    else unsubscribeWhenReady = true;
  };
  const finish = (then: () => void) => {
    if (settled) return;
    stop();
    then();
  };

  const timer = setTimeout(() => finish(opts.onFail), opts.timeoutMs ?? GOOGLE_RETURN_TIMEOUT_MS);
  listening.unsubscribe = opts.subscribe((event, session) => {
    if (session?.user && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) finish(() => opts.onSession(session));
    else if (event === 'INITIAL_SESSION') finish(opts.onFail);
  });
  if (unsubscribeWhenReady) listening.unsubscribe();

  return () => {
    if (!settled) stop();
  };
}
