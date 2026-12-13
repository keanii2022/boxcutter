'use client';

import { haptic } from '@/components/portal/ui';
import { useLang } from '@/lib/portal/lang';

export type LimitedFeature = 'idea' | 'paste';

/**
 * Shown when someone reaches a free limit: a friendly nudge toward Jack, tied to what they were
 * just doing. The free version keeps working underneath, so this never blocks the screen.
 */
export function LimitNote({ feature }: { feature: LimitedFeature }) {
  const { tx } = useLang();
  const lines =
    feature === 'paste'
      ? {
          title: tx("That's today's free replies", 'Esas son las respuestas gratis de hoy'),
          body: tx(
            'Want this done for you? Jack answers your texts every day, so you never have to copy and paste again. The cards below still work.',
            '¿Quieres que lo hagan por ti? Jack contesta tus mensajes todos los días, sin copiar y pegar. Las tarjetas de abajo siguen funcionando.',
          ),
          cta: tx('See how Jack answers for you', 'Mira cómo Jack contesta por ti'),
        }
      : {
          title: tx('Your free plan is ready', 'Tu plan gratis está listo'),
          body: tx(
            'Want help launching it? Jack can take it from here and handle the day-to-day while you get started. The built-in plan still works.',
            '¿Quieres ayuda para lanzarlo? Jack puede seguir desde aquí y encargarse del día a día mientras arrancas. El plan incluido sigue funcionando.',
          ),
          cta: tx('Let Jack help you launch', 'Deja que Jack te ayude a lanzarlo'),
        };

  return (
    <aside className="p-card" style={{ display: 'grid', gap: 10 }} aria-live="polite">
      <span className="p-eyebrow">{tx('Free limit', 'Límite gratis')}</span>
      <p style={{ fontWeight: 650 }}>{lines.title}</p>
      <p className="p-body-2">{lines.body}</p>
      {/* The home page is plain HTML outside the Next app, so a Link would prefetch it and log a 404. */}
      <a href="/" className="p-btn p-btn--primary p-btn--block" onClick={() => haptic()}>
        {lines.cta}
      </a>
    </aside>
  );
}
