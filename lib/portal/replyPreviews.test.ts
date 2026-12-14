import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CARD_PREVIEWS, cardPreview, SHELF_STAMP, shelfImage, type ShelfId } from './replyPreviews.ts';

// replies.ts pulls in '@/' imports node can't resolve, so read its ids from the source instead.
const source = readFileSync(new URL('./replies.ts', import.meta.url), 'utf8');
const situationIds = [...source.matchAll(/\bid: '([a-z-]+)', category: '([a-z]+)'/g)].map((m) => m[1]);
const categoryIds = [...source.matchAll(/^\s+\{ id: '([a-z]+)', label: \(/gm)].map((m) => m[1]);
const publicDir = new URL('../../public', import.meta.url);

describe('card previews', () => {
  test('found the situations and shelves in replies.ts', () => {
    assert.ok(situationIds.length >= 30, `only ${situationIds.length} situations found`);
    assert.deepEqual([...categoryIds].sort(), Object.keys(SHELF_STAMP).sort());
  });

  test('every card has a preview line, and no preview is left over', () => {
    assert.deepEqual([...situationIds].sort(), Object.keys(CARD_PREVIEWS).sort());
  });

  test('previews are short, filled in both languages, and never repeat', () => {
    for (const lang of ['en', 'es'] as const) {
      const lines = situationIds.map((id) => cardPreview(id, lang));
      for (const line of lines) {
        assert.ok(line.trim().length > 0);
        assert.ok(line.length <= 44, `too long for a card: "${line}"`);
        assert.doesNotMatch(line, /\bAI\b|\bIA\b/);
      }
      assert.equal(new Set(lines).size, lines.length, `${lang} has a repeated preview`);
    }
  });

  test('an unknown card has no preview instead of breaking', () => {
    assert.equal(cardPreview('nope', 'en'), '');
  });
});

describe('shelves', () => {
  test('every shelf has a stamp color and its render on disk', () => {
    for (const id of Object.keys(SHELF_STAMP) as ShelfId[]) {
      assert.match(SHELF_STAMP[id], /^#[0-9a-f]{6}$/);
      const file = new URL(`.${shelfImage(id)}`, `${publicDir.href}/`);
      assert.ok(existsSync(file), `missing ${shelfImage(id)}`);
    }
  });
});
