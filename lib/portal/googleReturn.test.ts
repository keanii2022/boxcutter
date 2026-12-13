import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { GOOGLE_RETURN_TIMEOUT_MS, watchGoogleReturn } from './googleReturn.ts';

type Session = { user?: { email: string } };
type Listener = (event: string, session: Session | null) => void;

function fakeAuth() {
  let listener: Listener | undefined;
  let unsubscribed = 0;
  return {
    subscribe: (l: Listener) => {
      listener = l;
      return () => { unsubscribed += 1; };
    },
    emit: (event: string, session: Session | null) => listener?.(event, session),
    get unsubscribed() { return unsubscribed; },
  };
}

function watch(auth = fakeAuth()) {
  const onSession = mock.fn<(s: Session) => void>();
  const onFail = mock.fn();
  const cancel = watchGoogleReturn({ subscribe: auth.subscribe, onSession, onFail });
  return { auth, onSession, onFail, cancel };
}

describe('watchGoogleReturn', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  test('a session coming back signs them in once', () => {
    const { auth, onSession, onFail } = watch();
    auth.emit('INITIAL_SESSION', { user: { email: 'maria@example.com' } });
    auth.emit('SIGNED_IN', { user: { email: 'maria@example.com' } });
    assert.equal(onSession.mock.callCount(), 1);
    assert.equal(onFail.mock.callCount(), 0);
    assert.equal(auth.unsubscribed, 1);
  });

  test('SIGNED_IN after an empty start still counts', () => {
    const { auth, onSession } = watch();
    auth.emit('SIGNED_IN', { user: { email: 'maria@example.com' } });
    assert.equal(onSession.mock.callCount(), 1);
  });

  test('a code that could not be traded fails right away, not after the timeout', () => {
    const { auth, onSession, onFail } = watch();
    auth.emit('INITIAL_SESSION', null);
    assert.equal(onFail.mock.callCount(), 1);
    assert.equal(auth.unsubscribed, 1);
    mock.timers.tick(GOOGLE_RETURN_TIMEOUT_MS);
    auth.emit('SIGNED_IN', { user: { email: 'late@example.com' } });
    assert.equal(onFail.mock.callCount(), 1);
    assert.equal(onSession.mock.callCount(), 0);
  });

  test('no word from Supabase gives up after the timeout', () => {
    const { auth, onFail } = watch();
    mock.timers.tick(GOOGLE_RETURN_TIMEOUT_MS - 1);
    assert.equal(onFail.mock.callCount(), 0);
    mock.timers.tick(1);
    assert.equal(onFail.mock.callCount(), 1);
    assert.equal(auth.unsubscribed, 1);
  });

  test('other events without a session are ignored', () => {
    const { auth, onSession, onFail } = watch();
    auth.emit('TOKEN_REFRESHED', null);
    auth.emit('SIGNED_OUT', null);
    assert.equal(onFail.mock.callCount(), 0);
    assert.equal(onSession.mock.callCount(), 0);
  });

  test('leaving the page stops the timer and the listener', () => {
    const { auth, onFail, cancel } = watch();
    cancel();
    mock.timers.tick(GOOGLE_RETURN_TIMEOUT_MS);
    assert.equal(onFail.mock.callCount(), 0);
    assert.equal(auth.unsubscribed, 1);
    cancel();
    assert.equal(auth.unsubscribed, 1);
  });

  test('an answer that arrives during subscribe still unsubscribes', () => {
    let unsubscribed = 0;
    const onSession = mock.fn();
    watchGoogleReturn<Session>({
      subscribe: (l) => {
        l('INITIAL_SESSION', { user: { email: 'fast@example.com' } });
        return () => { unsubscribed += 1; };
      },
      onSession,
      onFail: () => assert.fail('should not fail'),
    });
    assert.equal(onSession.mock.callCount(), 1);
    assert.equal(unsubscribed, 1);
  });
});
