// The pricing and savings math Jack quotes. Jack never makes up a number: the live model calls
// this as a tool and the mock brain calls it directly, then both say the result in plain words.
import { PLANS, PART_TIME_HIRE_MONTHLY, QUARTERLY_DISCOUNT, YEARLY_MONTHS_PAID, FOUNDING } from './facts.js';

const DAYS_A_MONTH = 26;
const DEFAULT_CALL_MINUTES = 3;
// This close to Jacques's phone cap, Jack mentions what happens if they grow past it.
const NEAR_CAP_SHARE = 0.75;
// Below this, a phone line isn't worth it to them: Jack, the part-timer, is the better start.
const QUIET_CALLS_PER_DAY = 2;
const WEEKS_A_MONTH = 4.3;
// Share of rescued missed calls that turn into booked work. Kept wide on purpose: it's a guess
// until we know the shop, and Jack says so.
const BOOK_RATE = [0.2, 0.4];

const roundTo = (value, step) => Math.round(value / step) * step;

/**
 * Every input is optional; the estimate gets sharper as the visitor tells Jack more.
 * @param {{callsPerDay?: number|null, avgCallMinutes?: number|null, missedCallsPerWeek?: number|null,
 *   avgJobValue?: number|null, adminHoursPerWeek?: number|null, currentHelpMonthly?: number|null, phone?: boolean|null,
 *   runForYou?: boolean|null}} input
 */
export function estimate(input = {}) {
  // Jacques when they want their phone answered or the outreach run for them; Jack otherwise.
  const phone = input.phone === true || (input.phone !== false && positive(input.callsPerDay) !== null);
  const runForYou = input.runForYou === true;
  const callsPerDay = positive(input.callsPerDay);
  const callMinutes = positive(input.avgCallMinutes) ?? DEFAULT_CALL_MINUTES;
  const minutesNeeded = callsPerDay ? Math.round(callsPerDay * callMinutes * DAYS_A_MONTH) : null;

  const quietPhone = Boolean(phone && callsPerDay && callsPerDay < QUIET_CALLS_PER_DAY);
  const plan = PLANS.find((p) => p.phone === ((phone && !quietPhone) || runForYou));
  const other = PLANS.find((p) => p !== plan);
  const cap = plan.maxCallsPerDay;
  // Busier than Jacques's phone covers: Keani prices it, starting from the plan's price.
  const custom = Boolean(cap && callsPerDay && callsPerDay > cap);
  const nearCap = Boolean(cap && callsPerDay && !custom && callsPerDay >= cap * NEAR_CAP_SHARE);
  const monthly = [...plan.monthly];

  const result = {
    plan: plan.name,
    planId: plan.id,
    planFits: plan.fits,
    alternative: { plan: other.name, id: other.id, monthly: [...other.monthly], setup: other.setup },
    custom,
    nearCap,
    quietPhone,
    maxCallsPerDay: cap ?? null,
    monthly,
    setupFrom: plan.setup,
    founding: plan.id === FOUNDING.plan && !custom && FOUNDING.spotsLeft > 0 ? { spotsLeft: FOUNDING.spotsLeft, setup: FOUNDING.setup, monthly: FOUNDING.monthly } : null,
    minutesNeeded,
    // Per month when paid ahead.
    quarterlyMonthly: monthly.map((price) => Math.round(price * (1 - QUARTERLY_DISCOUNT))),
    yearlyMonthly: monthly.map((price) => Math.round((price * YEARLY_MONTHS_PAID) / 12)),
    vsPartTimeHire: {
      hireMonthly: PART_TIME_HIRE_MONTHLY,
      savedMonthly: [Math.max(0, PART_TIME_HIRE_MONTHLY[0] - monthly[1]), PART_TIME_HIRE_MONTHLY[1] - monthly[0]],
    },
    assumptions: [],
  };
  if (callsPerDay) result.assumptions.push(`${callsPerDay} calls a day at about ${callMinutes} minutes each, ${DAYS_A_MONTH} days a month`);
  else if (cap) result.assumptions.push(`call volume unknown; ${plan.name} answers up to about ${cap} calls a day`);
  if (quietPhone) result.assumptions.push(`under ${QUIET_CALLS_PER_DAY} calls a day, so Jack, the part-timer, is the better start; Jacques can take over later`);
  if (custom) result.assumptions.push(`more than ${cap} calls a day, so Keani quotes a custom price starting from the ${plan.name} price`);

  const current = positive(input.currentHelpMonthly);
  if (current) {
    result.vsCurrentHelp = { currentMonthly: current, savedMonthly: [Math.max(0, current - monthly[1]), Math.max(0, current - monthly[0])] };
  }

  const missed = positive(input.missedCallsPerWeek);
  const jobValue = positive(input.avgJobValue);
  if (missed && jobValue) {
    const rescued = missed * WEEKS_A_MONTH;
    result.recoveredMonthly = [roundTo(rescued * BOOK_RATE[0] * jobValue, 50), roundTo(rescued * BOOK_RATE[1] * jobValue, 50)];
    result.assumptions.push(`${missed} missed calls a week, ${Math.round(BOOK_RATE[0] * 100)}–${Math.round(BOOK_RATE[1] * 100)}% of them turning into jobs worth about $${jobValue}`);
  }
  const adminHours = positive(input.adminHoursPerWeek);
  if (adminHours) {
    result.hoursBackMonthly = Math.round(adminHours * WEEKS_A_MONTH);
    result.assumptions.push(`${adminHours} hours a week of paperwork handed to Jack`);
  }
  return result;
}

function positive(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
export const moneyRange = ([low, high]) => (low === high ? money(low) : `${money(low)}–${money(high)}`);
