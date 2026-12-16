import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { detectTrade, industryReply } from '../../prototype/alley/jack/industry.js';

describe('red team: trade detection', () => {
  test('words hiding inside other words do not trigger a trade', () => {
    assert.notEqual(detectTrade('we rent office space'), 'beauty');
    assert.notEqual(detectTrade('I build chairs'), 'beauty');
    assert.notEqual(detectTrade('I sell barbells'), 'beauty');
  });

  test('roofing beats the wife\'s salon when it comes first in the list', () => {
    assert.equal(detectTrade('my wife runs a salon but I do roofing'), 'homeServices');
  });

  test('a carpenter who mentions nails is read as a nail salon', () => {
    assert.notEqual(detectTrade("I'm a carpenter, I go through a lot of nails"), 'beauty');
  });

  test('"bar exam" is read as a bar (food)', () => {
    assert.notEqual(detectTrade('I just passed the bar exam and opened a law firm'), 'food');
  });

  test('"I\'m not a salon" is read as a salon', () => {
    assert.notEqual(detectTrade("I'm not a salon, I sell insurance"), 'beauty');
  });

  test('the visitor\'s own trade wins over someone else\'s, in either order and in Spanish', () => {
    assert.equal(detectTrade('I do roofing, my wife runs a salon'), 'homeServices');
    assert.equal(detectTrade('mi esposa tiene un salón pero yo soy plomero'), 'homeServices');
    assert.equal(detectTrade('soy carpintero y compro muchos clavos, mi hermana hace uñas'), 'homeServices');
    assert.equal(detectTrade('my wife and I run a bakery'), 'food');
  });

  test('a carpenter or a negated salon in Spanish', () => {
    assert.equal(detectTrade('soy carpintero'), 'homeServices');
    assert.equal(detectTrade("I'm a carpenter"), 'homeServices');
    assert.notEqual(detectTrade('no soy un salón, vendo seguros'), 'beauty');
  });

  test('a no-show still leaves the salon named', () => {
    assert.equal(detectTrade('no-shows at my salon are killing me'), 'beauty');
  });

  test('two trades of the visitor\'s own is unclear: the other-trade reply', () => {
    assert.equal(detectTrade('I run a salon and a pizza place'), 'other');
    assert.equal(detectTrade('tengo una panadería y un salón'), 'other');
  });

  test('nails or hair alone still read as beauty', () => {
    assert.equal(detectTrade('I do hair'), 'beauty');
    assert.equal(detectTrade('hago uñas'), 'beauty');
  });

  test('empty and junk input name no business', () => {
    assert.equal(detectTrade(''), null);
    assert.equal(detectTrade('   '), null);
    assert.equal(detectTrade('hi'), null);
  });
});

describe('red team: replies never call Jack AI, IA or a bot', () => {
  test('every reply in both languages', () => {
    for (const lang of ['en', 'es', 'fr']) {
      for (const trade of ['homeServices', 'beauty', 'food', 'other']) {
        const reply = industryReply(trade, lang);
        assert.equal(typeof reply, 'string', `${trade}/${lang}`);
        assert.doesNotMatch(reply, /\b(ai|a\.i\.|ia|i\.a\.|bots?|robot|chatbot|artificial)\b/i, `${trade}/${lang}`);
      }
    }
  });
});
