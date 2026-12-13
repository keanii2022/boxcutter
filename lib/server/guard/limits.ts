import 'server-only';

export type PaidFeature = 'idea' | 'paste' | 'jack';

export type Caps = {
  /** Calls ever, per person. */
  ever: number | null;
  /** Calls per day, per person. */
  day: number | null;
  /** Dollars per day on this feature, per person. */
  dayUsd: number | null;
  /** Dollars per month across every paid feature, per person: the main control. */
  monthUsd: number | null;
  /** Calls to this feature per hour from one IP. */
  ipHour: number | null;
  /** Other accounts using paid features from one IP in a day before that IP is told to wait. */
  ipDayPeople: number | null;
};

// "Per person" means the verified account; for Jack, who has no sign-in, it means the IP.
export const CAPS: Record<PaidFeature, Caps> = {
  idea: { ever: 1, day: null, dayUsd: null, monthUsd: 2, ipHour: 10, ipDayPeople: 3 },
  paste: { ever: null, day: 3, dayUsd: null, monthUsd: 2, ipHour: 10, ipDayPeople: 3 },
  jack: { ever: null, day: 40, dayUsd: 1.5, monthUsd: 10, ipHour: 30, ipDayPeople: null },
};

/**
 * Site-wide spend in a UTC day that sets off the alert. It never switches anything off: one person's
 * use must not block the next. The hard stop is the monthly limit in the Anthropic console.
 */
export const EMERGENCY_DAILY_USD = 40;

// Sonnet 5.5 list prices in dollars per million tokens. PLACEHOLDERS: these must match
// https://www.anthropic.com/pricing before the numbers in paid_usage can be trusted.
export const INPUT_USD_PER_MTOK = 3;
export const OUTPUT_USD_PER_MTOK = 15;
// Prompt caching: writes cost more than plain input, reads far less.
export const CACHE_WRITE_USD_PER_MTOK = INPUT_USD_PER_MTOK * 1.25;
export const CACHE_READ_USD_PER_MTOK = INPUT_USD_PER_MTOK * 0.1;

/** The usage block an Anthropic Messages response returns (summed over rounds when there are several). */
export type ModelUsage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

export function costUsd(usage: ModelUsage) {
  const millions = (tokens: number | null | undefined) => (tokens ?? 0) / 1_000_000;
  return (
    millions(usage.input_tokens) * INPUT_USD_PER_MTOK +
    millions(usage.output_tokens) * OUTPUT_USD_PER_MTOK +
    millions(usage.cache_creation_input_tokens) * CACHE_WRITE_USD_PER_MTOK +
    millions(usage.cache_read_input_tokens) * CACHE_READ_USD_PER_MTOK
  );
}
