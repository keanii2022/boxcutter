import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { chatReplyLine } from './chatReply.ts';

describe('the line a real owner sees for a chat answer', () => {
  test('the server\'s own reply shows, whatever the status', () => {
    assert.equal(chatReplyLine(200, { reply: 'Here is your inbox.' }, 'en'), 'Here is your inbox.');
    assert.equal(chatReplyLine(429, { reply: 'That is all for today.' }, 'en'), 'That is all for today.');
    assert.equal(chatReplyLine(503, { reply: 'Sign in to Gmail again.' }, 'es'), 'Sign in to Gmail again.');
  });

  test('signed out and too long get their own honest line in each language', () => {
    assert.match(chatReplyLine(401, { error: 'signin' }, 'en'), /signed out/);
    assert.match(chatReplyLine(401, { error: 'signin' }, 'es'), /sesión/);
    assert.match(chatReplyLine(413, { error: 'too large' }, 'en'), /too long/);
  });

  test('offline, an empty reply or a body that isn\'t an object falls back to the could-not-reach line', () => {
    for (const [status, body] of [[null, null], [500, { reply: '  ' }], [502, 'oops'], [200, {}]] as const) {
      assert.match(chatReplyLine(status, body, 'en'), /couldn't reach your account/);
    }
  });
});
