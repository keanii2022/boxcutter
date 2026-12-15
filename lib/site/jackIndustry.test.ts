import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { detectTrade, industryReply } from '../../prototype/alley/jack/industry.js';

const PHRASINGS: [string, string | null][] = [
  ['I run a cleaning company', 'homeServices'],
  ["I'm a plumber", 'homeServices'],
  ['HVAC', 'homeServices'],
  ['we do heating and air conditioning', 'homeServices'],
  ['Soy plomero', 'homeServices'],
  ['tengo una compañía de limpieza', 'homeServices'],
  ['instalo aire acondicionado', 'homeServices'],
  ['I own a hair salon', 'beauty'],
  ['barbershop', 'beauty'],
  ['I do nails', 'beauty'],
  ['Tengo un salón', 'beauty'],
  ['tengo un salon de unas', 'beauty'],
  ['soy barbero', 'beauty'],
  ['I run a pizza place', 'food'],
  ["We're a food truck", 'food'],
  ['I have a coffee shop', 'food'],
  ['Tengo una taquería', 'food'],
  ['tengo una panaderia', 'food'],
  ['hacemos catering para fiestas', 'food'],
  ['I run a small photography business', 'other'],
  ['tengo un negocio de fotografía', 'other'],
  ['just looking around', null],
  ['unas pocas llamadas al día', null],
];

// Jack is a hire, not software: no reply may call him that, in either language.
const SOFTWARE_WORDS = /\bAI\b|\bIA\b|artificial|\bbots?\b/i;

describe('industry-aware first replies', () => {
  for (const [message, trade] of PHRASINGS) {
    test(`"${message}" reads as ${trade}`, () => {
      assert.equal(detectTrade(message), trade);
    });
  }

  for (const lang of ['en', 'es']) {
    for (const trade of ['homeServices', 'beauty', 'food', 'other']) {
      test(`${lang} ${trade} reply is short, asks back, never says software`, () => {
        const reply = industryReply(trade, lang);
        assert.ok(reply, 'reply exists');
        assert.doesNotMatch(reply, SOFTWARE_WORDS);
        assert.ok(reply.split(/\s+/).length <= 70, 'under the chat length limit');
        assert.ok(reply.endsWith('?'), 'ends on a question back');
      });
    }
  }
});

describe('mock brain uses the industry reply', async () => {
  // i18n.js reads browser globals at import; these are just enough for an English page.
  Object.assign(globalThis, {
    window: { matchMedia: () => ({ matches: false }) },
    location: { search: '?lang=en' },
  });
  const { createMockBrain } = await import('../../prototype/alley/jack/mock-brain.js');

  test('a trade-only opener gets that trade\'s reply', () => {
    assert.equal(createMockBrain().reply('I own a barbershop').text, industryReply('beauty', 'en'));
    assert.equal(createMockBrain().reply('we have a food truck').text, industryReply('food', 'en'));
    assert.equal(createMockBrain().reply('I run a dental office').text, industryReply('other', 'en'));
  });

  test('a message with no trade keeps the old path', () => {
    const text = createMockBrain().reply('just looking around').text;
    assert.ok(!['homeServices', 'beauty', 'food', 'other'].some((trade) => industryReply(trade, 'en') === text));
  });

  test('a named problem still wins over the trade opener', () => {
    const text = createMockBrain().reply('I run a salon and no-shows are killing me').text;
    assert.notEqual(text, industryReply('beauty', 'en'));
  });

  test('the next message moves on to the pitch', () => {
    const brain = createMockBrain();
    brain.reply('soy plomero');
    assert.match(brain.reply('the quotes, mostly').text, /\?/);
    assert.equal(brain.slots.trade, 'homeServices');
  });
});
