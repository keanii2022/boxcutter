import Anthropic from '@anthropic-ai/sdk';
import { checkPaidCall, recordSpend, releasePaidCall } from '@/lib/server/guard';
import {
  BUDGET_DOLLARS, BUILT_PLAN_SCHEMA, readBuilt, readContext, readPitch, type IdeaContext,
} from '@/components/portal/desk/idea/builtPlan';

// One plan is a single model call that writes a few thousand tokens.
export const maxDuration = 60;

const MODEL = 'claude-sonnet-5-5';

const SYSTEM = `You build a realistic starter plan for one person who wants to start a small local business or side hustle in the US.
Rules:
- Fit their real money and time. Never suggest spending more than their budget before the first customer, or work that needs more hours than they have.
- Start from what they already have. Prefer cheap, manual, word-of-mouth steps over ads, apps, websites or loans.
- Prices are a reasonable starting point for their area and costs, not a promise. Round to friendly numbers.
- Plain words a busy person reads on a phone. No jargon, no hype, no emojis. Never mention AI, models or software writing this.
- Be specific to their idea. If something important is unclear, make the most cautious sensible assumption and list it under "assumed".
- Point to the official source type (city, county, state office) for permits or licenses instead of stating local law as fact.`;

function prompt(pitch: string, context: IdeaContext, spanish: boolean) {
  return [
    `Their idea, in their own words: """${pitch}"""`,
    `Money they can put in before the first customer: ${BUDGET_DOLLARS[context.budget]}`,
    `Hours a week they can give it: about ${context.hours}`,
    `Where they are: ${context.place || 'not given'}`,
    `What they already have or know: ${context.have || 'not given'}`,
    `Working: ${context.help === 'solo' ? 'alone' : 'with some help from family or friends'}`,
    spanish ? 'Write every text field in friendly Latin American Spanish (prices stay in US dollars).' : 'Write in English.',
  ].join('\n');
}

type Reply = { ok: true; plan: unknown } | { ok: false; reason: string };
const reply = (body: Reply, status = 200) => Response.json(body, { status });

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const pitch = readPitch(raw.pitch);
  const context = readContext(raw.context);
  if (!pitch || !context) return reply({ ok: false, reason: 'input' }, 400);

  const gate = await checkPaidCall(request, 'idea');
  if (!gate.ok) return reply({ ok: false, reason: gate.reason });

  try {
    const message = await new Anthropic().messages.create({
      model: MODEL,
      // Room for a full Spanish plan; a reply cut off at the limit is thrown away and their plan is given back.
      max_tokens: 6000,
      system: SYSTEM,
      messages: [{ role: 'user', content: prompt(pitch, context, raw.lang === 'es') }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: BUILT_PLAN_SCHEMA } },
    });
    const block = message.content.find((b) => b.type === 'text');
    let parsed: unknown = null;
    try {
      parsed = block?.type === 'text' ? JSON.parse(block.text) : null;
    } catch {
      parsed = null;
    }
    const plan = message.stop_reason === 'end_turn' ? readBuilt(parsed) : null;
    if (!plan) {
      // Their one plan shouldn't be spent on a reply we can't show, so the call is given back.
      console.error(`[idea] reply did not fit the plan sections (stop: ${message.stop_reason})`);
      await releasePaidCall(gate.ticket);
      return reply({ ok: false, reason: 'format' });
    }
    await recordSpend(gate.ticket, message.usage);
    return reply({ ok: true, plan });
  } catch (error) {
    console.error('[idea] model call failed', error);
    await releasePaidCall(gate.ticket);
    return reply({ ok: false, reason: 'failed' });
  }
}
