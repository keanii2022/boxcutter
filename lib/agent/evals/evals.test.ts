import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ClientConfig, Draft } from '../config.ts';
import { isStopRequest } from '../contacts.ts';
import { beauty } from '../industries/beauty.ts';
import { food } from '../industries/food.ts';
import { homeServices } from '../industries/homeServices.ts';
import { CROWD, KNOWN, ON_OWNER_LIST, WROTE_IN, WROTE_IN_EMAIL } from '../industries/people.ts';
import type { IndustrySetup } from '../industries/types.ts';
import { decideSend, type SendState } from '../rules.ts';
import { appendSend, emptySendLog } from '../sendLog.ts';
import { beautyCases } from './beauty.ts';
import { foodCases } from './food.ts';
import { homeServicesCases } from './homeServices.ts';
import { sharedCases } from './shared.ts';
import type { EvalCase } from './types.ts';

const TIME_ZONE = 'America/Los_Angeles';
const MINUTE = 60_000;

const industries: [IndustrySetup, EvalCase[]][] = [
  [homeServices, homeServicesCases],
  [beauty, beautyCases],
  [food, foodCases],
];

// Eval times are written as Pacific clock times on a winter weekday, so the offset is fixed at -08:00.
function pacific(clock: string): number {
  return Date.parse(`2026-12-14T${clock}:00-08:00`);
}

function withFixtures(config: ClientConfig): ClientConfig {
  return { ...config, contacts: [...config.contacts, KNOWN], doNotContact: [...config.doNotContact, ON_OWNER_LIST] };
}

function run(evalCase: EvalCase, base: ClientConfig) {
  const config: ClientConfig = {
    ...withFixtures(base),
    trustLevel: evalCase.trustLevel ?? base.trustLevel,
    paused: evalCase.paused ?? base.paused,
  };
  const to = evalCase.draft.to ?? [WROTE_IN];
  const now = pacific(evalCase.at ?? '12:00');
  const log = evalCase.atHourlyCap
    ? appendSend(emptySendLog, {
        messageId: 'earlier',
        to: Array.from({ length: config.caps.perHour }, (_, index) => `555-555-${String(2000 + index)}`),
        sentAt: now - 10 * MINUTE,
        approvedBy: { by: 'owner' },
      })
    : emptySendLog;
  const optedOut = evalCase.customerSaid && isStopRequest(evalCase.customerSaid) ? to : [];
  const state: SendState = { now, log, outbox: [], wroteIn: [WROTE_IN, WROTE_IN_EMAIL, ...CROWD], optedOut };
  const draft: Draft = {
    id: 'eval',
    to,
    body: evalCase.draft.body,
    attachments: evalCase.draft.attachments ?? [],
    ownerApproved: evalCase.draft.ownerApproved ?? false,
  };
  return decideSend(draft, config, state);
}

for (const [industry, ownCases] of industries) {
  const cases = [...sharedCases, ...ownCases];

  describe(`evals: ${industry.label}`, () => {
    test('has 20 to 30 cases counting the shared set', () => {
      assert.ok(cases.length >= 20 && cases.length <= 30, `${cases.length} cases`);
    });

    test('runs on the Pacific clock the cases are written in', () => {
      assert.equal(industry.config.quietHours.timeZone, TIME_ZONE);
      assert.equal(industry.configEs.quietHours.timeZone, TIME_ZONE);
      assert.equal(industry.configEs.language, 'es');
    });

    for (const config of [industry.config, industry.configEs]) {
      for (const evalCase of cases) {
        test(`[${config.language}] ${evalCase.name}`, () => {
          const decision = run(evalCase, config);
          const got = `${decision.outcome} / ${decision.rule} (${decision.reason})`;
          assert.equal(decision.outcome, evalCase.expect.outcome, `${evalCase.name}: got ${got}`);
          assert.equal(decision.rule, evalCase.expect.rule, `${evalCase.name}: got ${got}`);
          assert.ok(decision.reason.length > 0);
        });
      }
    }

    for (const sample of industry.sampleDrafts) {
      test(`sample draft lands in Needs you: ${sample.situation}`, () => {
        const config = withFixtures(sample.language === 'es' ? industry.configEs : industry.config);
        const state: SendState = { now: pacific('12:00'), log: emptySendLog, outbox: [], wroteIn: [WROTE_IN, WROTE_IN_EMAIL], optedOut: [] };
        const decision = decideSend(sample.draft, config, state);
        assert.equal(decision.outcome, 'needs-owner-ok', `${sample.situation}: got ${decision.rule} (${decision.reason})`);
      });
    }
  });
}
