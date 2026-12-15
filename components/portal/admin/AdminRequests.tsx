'use client';

import { Button, Section, useToast } from '../ui';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { localeOf, useLang } from '@/lib/portal/lang';
import { freedomWords } from '@/lib/portal/seed';
import { advanceRequest, pendingRequests } from '@/lib/portal/admin';
import type { FreedomRequest } from '@/lib/portal/types';
import s from './Admin.module.css';

/** Freedom requests the client signed: Keani tests each one before it goes live. */
export function AdminRequests() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const pending = pendingRequests(state);

  const advance = (request: FreedomRequest) => {
    const freedom = state.freedoms.find((f) => f.id === request.freedomId);
    if (!freedom) return;
    const label = { en: freedomWords(freedom, 'en').label, es: freedomWords(freedom, 'es').label };
    update((st) => advanceRequest(st, request.id, label, { id: newId, at: nowIso() }));
    toast(request.status === 'review'
      ? tx('Testing. Run the evals before it goes live.', 'En prueba. Corre las pruebas antes de activarlo.')
      : tx('Live. They’ll see it on their home.', 'Activo. Lo verán en su inicio.'));
  };

  return (
    <Section title={tx('Freedom requests', 'Solicitudes de libertad')}>
      {pending.length === 0 ? (
        <p className={s.quiet}>{tx('No requests waiting.', 'No hay solicitudes pendientes.')}</p>
      ) : (
        <div className="p-list">
          {pending.map((request) => {
            const freedom = state.freedoms.find((f) => f.id === request.freedomId);
            const signedOn = new Date(request.signedAt).toLocaleDateString(localeOf(), { month: 'short', day: 'numeric' });
            return (
              <div key={request.id} className={s.request}>
                <div className={s.requestTop}>
                  <div>
                    <p className={s.requestLabel}>{freedom ? freedomWords(freedom).label : request.freedomId}</p>
                    <p className={s.eventMeta}>{tx(`Signed by ${request.signedName} · ${signedOn}`, `Firmado por ${request.signedName} · ${signedOn}`)}</p>
                  </div>
                  <span className={`p-badge ${request.status === 'testing' ? '' : 'p-badge--quiet'}`}>
                    {request.status === 'review' ? tx('To review', 'Por revisar') : tx('Testing', 'En prueba')}
                  </span>
                </div>
                <Button small variant={request.status === 'review' ? 'secondary' : 'primary'} icon={request.status === 'review' ? 'hourglass' : 'check'} onClick={() => advance(request)}>
                  {request.status === 'review' ? tx('Start testing', 'Empezar a probar') : tx('Mark live', 'Activar')}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
