import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TONE, forPersonIn, hasPriceLine, isTone, toneLabel, toneMessage, TONES, withoutPriceLine, withPriceLine, type MessageLang,
} from './askMessage.ts';

const PRICE_EN = 'My starting price is $130 a job.';
const PRICE_ES = 'Mi precio inicial es $130 por trabajo.';
const base = { what: 'a dog walking business', owner: 'Rio' };

const message = (tone: (typeof TONES)[number], lang: MessageLang, price = true) =>
  toneMessage({ ...base, tone, lang, priceLine: price ? (lang === 'es' ? PRICE_ES : PRICE_EN) : '' });

describe('toneMessage', () => {
  test('friendly matches the message the tool always suggested', () => {
    assert.equal(
      message('friendly', 'en'),
      'Hi! I’m starting a dog walking business and I’m looking for my first few customers. My starting price is $130 a job. '
        + 'If you or someone you know could use it, I’d love the chance. Honest feedback is welcome too.\n\nRio',
    );
  });

  test('every tone reads differently, in both languages', () => {
    for (const lang of ['en', 'es'] as const) {
      const texts = TONES.map((t) => message(t, lang));
      assert.equal(new Set(texts).size, TONES.length);
      for (const text of texts) {
        assert.ok(text.includes(lang === 'es' ? 'un negocio' : 'a dog walking business') || text.includes('dog walking'));
        assert.ok(text.endsWith('\n\nRio'));
        assert.doesNotMatch(text, /\bAI\b/);
      }
    }
  });

  test('the price line sits right after the opening sentence in every tone', () => {
    for (const tone of TONES) {
      for (const lang of ['en', 'es'] as const) {
        const priced = message(tone, lang);
        const plain = message(tone, lang, false);
        assert.ok(hasPriceLine(priced), `${tone}/${lang} has price`);
        assert.ok(!hasPriceLine(plain), `${tone}/${lang} no price`);
        // The price chip turns the line off and back on without moving anything else.
        assert.equal(withoutPriceLine(priced), plain);
        assert.equal(withPriceLine(plain, lang === 'es' ? PRICE_ES : PRICE_EN), priced);
      }
    }
  });

  test('each Text button puts the name into every tone’s greeting', () => {
    for (const tone of TONES) {
      const en = forPersonIn(message(tone, 'en'), 'Sam', 'en');
      assert.match(en, /^(Hi|Hey|Hello) Sam! /, tone);
      assert.equal(en.match(/Sam/g)?.length, 1);
      assert.match(forPersonIn(message(tone, 'es'), 'Sam', 'es'), /^¡Hola, Sam! /, tone);
    }
  });

  test('no idea yet still makes a full sentence', () => {
    for (const tone of TONES) {
      const text = toneMessage({ tone, what: '', owner: '', priceLine: '', lang: 'en' });
      assert.ok(text.includes('something new'), tone);
      assert.ok(!text.includes('  '));
    }
    assert.ok(toneMessage({ tone: 'short', what: '', owner: '', priceLine: '', lang: 'es' }).includes('algo nuevo'));
  });

  test('a saved tone that no longer exists falls back to friendly', () => {
    const odd = toneMessage({ ...base, tone: 'pirate' as never, priceLine: '', lang: 'en' });
    assert.equal(odd, message(DEFAULT_TONE, 'en', false));
  });
});

describe('tone names', () => {
  test('isTone only takes the four tones', () => {
    for (const t of TONES) assert.ok(isTone(t));
    for (const bad of ['', 'loud', null, undefined, 3, {}]) assert.ok(!isTone(bad));
  });

  test('every tone has an English and Spanish label', () => {
    for (const t of TONES) {
      assert.ok(toneLabel(t, 'en'));
      assert.ok(toneLabel(t, 'es'));
    }
    assert.equal(toneLabel('neighbor', 'en'), 'Neighborly');
    assert.equal(toneLabel('pro', 'es'), 'Profesional');
  });
});

describe('forPersonIn', () => {
  test('adds a greeting when an edit removed it', () => {
    assert.equal(forPersonIn('Want a walk this week?', 'Ana', 'en'), 'Hi Ana! Want a walk this week?');
    assert.equal(forPersonIn('¿Quieres un paseo?', 'Ana', 'es'), '¡Hola, Ana! ¿Quieres un paseo?');
  });

  test('a blank name leaves the message alone', () => {
    assert.equal(forPersonIn('Hey! Hi.', '  ', 'en'), 'Hey! Hi.');
  });
});
