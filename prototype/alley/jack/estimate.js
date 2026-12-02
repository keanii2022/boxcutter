// The pricing and savings math Jack quotes. Jack never makes up a number: the live model calls
// this as a tool and the mock brain calls it directly, then both say the result in plain words.
import { PLANS, SETUP_FROM, PART_TIME_HIRE_MONTHLY, QUARTERLY_DISCOUNT, YEARLY_MONTHS_PAID } from './facts.js';

const DAYS_A_MONTH = 26;
const DEFAULT_CALL_MINUTES = 3;
const WEEKS_A_MONTH = 4.3;
// Share of rescued missed calls that turn into booked work. Kept wide on purpose: it's a guess
// until we know the shop, and Jack says so.
const BOOK_RATE = [0.2, 0.4];
// Pick a plan with room to spare, so a normal busy week doesn't hit the cap.
const HEADROOM = 1.2;

const roundTo = (value, step) => Math.round(value / step) * step;

/**
 * Every input is optional; the estimate gets sharper as the visitor tells Jack more.
 * @param {{callsPerDay?: number|null, avgCallMinutes?: number|null, missedCallsPerWeek?: number|null,
 *   avgJobValue?: number|null, adminHoursPerWeek?: number|null, currentHelpMonthly?: number|null, phone?: boolean|null}} input
 */
export function estimate(input = {}) {
  const phone = input.phone !== false;
  const callsPerDay = positive(input.callsPerDay);
  const callMinutes = positive(input.avgCallMinutes) ?? DEFAULT_CALL_MINUTES;
  const minutesNeeded = callsPerDay ? Math.round(callsPerDay * callMinutes * DAYS_A_MONTH) : null;

  let plan;
  if (!phone) plan = PLANS.find((p) => p.id === 'text');
  else if (minutesNeeded === null) plan = PLANS.find((p) => p.id === 'starter');
  else plan = PLANS.find((p) => p.phone && p.minutes >= minutesNeeded * HEADROOM) ?? PLANS.at(-1);
  // Always the plan's own price (a blended "$300–$500" isn't a price anyone can buy). Close to its
  // cap, the next plan up is named separately.
  const next = PLANS[PLANS.indexOf(plan) + 1];
  const nearCap = minutesNeeded !== null && plan.minutes > 0 && minutesNeeded > plan.minutes * 0.75 && next;
  const monthly = [...plan.monthly];

  const result = {
    plan: plan.name,
    planFits: plan.fits,
    monthly,
    setupFrom: SETUP_FROM,
    minutesNeeded,
    minutesIncluded: plan.minutes || null,
    // Per month when paid ahead.
    quarterlyMonthly: monthly.map((price) => Math.round(price * (1 - QUARTERLY_DISCOUNT))),
    yearlyMonthly: monthly.map((price) => Math.round((price * YEARLY_MONTHS_PAID) / 12)),
    stepUp: nearCap ? { plan: next.name, monthly: [...next.monthly] } : null,
    vsPartTimeHire: {
      hireMonthly: PART_TIME_HIRE_MONTHLY,
      savedMonthly: [Math.max(0, PART_TIME_HIRE_MONTHLY[0] - monthly[1]), PART_TIME_HIRE_MONTHLY[1] - monthly[0]],
    },
    assumptions: [],
  };
  if (callsPerDay) result.assumptions.push(`${callsPerDay} calls a day at about ${callMinutes} minutes each, ${DAYS_A_MONTH} days a month`);
  else if (phone) result.assumptions.push('call volume unknown, so this starts at Starter');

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
