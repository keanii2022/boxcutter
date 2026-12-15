import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { costUsd } from '@/lib/server/guard/limits';
import { DRAFT_MAX_TOKENS, DRAFT_MODEL, draftSystem, draftUserTurn } from './prompt';
import type { Drafter } from './types';

/** Writes reply drafts with Claude. Null when the server has no API key, so Jack only reads and waits. */
export function claudeDrafter(): Drafter | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic();
  return {
    async draft(request) {
      const response = await client.beta.messages.create({
        model: DRAFT_MODEL,
        max_tokens: DRAFT_MAX_TOKENS,
        // A short reply needs little thinking; low effort keeps each draft cheap.
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: draftSystem(request),
        messages: [{ role: 'user', content: draftUserTurn(request) }],
      });
      const usd = costUsd(response.usage);
      if (response.stop_reason === 'refusal') return { body: '', usd };
      const body = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n').trim();
      return { body, usd };
    },
  };
}
