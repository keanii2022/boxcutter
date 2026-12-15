'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, useToast } from '@/components/portal/ui';
import { money } from '@/lib/portal/pricing';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { wordsFor } from '@/lib/portal/trades';
import type { PortalState } from '@/lib/portal/types';
import { firstName, preparedText, rhythms, statusLine, textIdPrefix, waitingThisMonth, type Rhythm } from './regularsLogic';
import { CountUp } from './CountUp';
import { Ring } from './Ring';
import { RegularSheet } from './RegularSheet';
import { RealRegulars } from './RealRegulars';
import { both, useLang } from '@/lib/portal/lang';
import s from './regulars.module.css';

const CASCADE_STEP_MS = 340;
const POP_MS = 700;
const wholeDollars = (n: number) => money(Math.round(n));

interface Sent { draftId: string; activityId: string }

/** The sample business keeps its scripted Regulars; a real owner sees the people their Gmail sweep kept. */
export function Regulars() {
  const { state } = usePortal();
  return state.demo ? <SampleRegulars /> : <RealRegulars />;
}

function SampleRegulars() {
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx } = useLang();
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [popping, setPopping] = useState<string[]>([]);
  const [cascading, setCascading] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const { due, soon, quiet } = rhythms(state);
  const all = [...due, ...soon, ...quiet];
  const sender = state.user?.firstName || 'Sam';
  const business = state.user?.business || 'Bright Paws';
  const job = wordsFor(state.user).job;
  const textFor = (r: Rhythm) => edits[r.customer.id] ?? preparedText(r, sender, business, job);
  const dueLeft = due.filter((r) => !r.textedAt);
  const canText = state.connections.some((c) => c.account === 'iphone-texts' && c.status === 'connected');
  const toConnect = () => { haptic(); router.push('/portal/connect'); };
  const opened = all.find((r) => r.customer.id === openId) ?? null;

  if (state.desk.sweep.status === 'never' || all.length === 0) return <EmptyRegulars sweep={state.desk.sweep.status} />;

  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };

  const send = (r: Rhythm, body: string): Sent => {
    const sent = { draftId: textIdPrefix(r.customer) + newId(), activityId: newId() };
    const at = nowIso();
    const winBack = r.group === 'quiet';
    update((st) => ({
      ...st,
      drafts: [{
        id: sent.draftId, kind: 'text', to: r.customer.name, channel: 'iphone-texts', body, createdAt: at, status: 'approved',
        why: winBack ? tx('They went quiet, so a gentle hello.', 'Se alejó, así que un saludo amable.') : tx('They’re due for their usual visit.', 'Ya le toca su visita de siempre.'),
      }, ...st.drafts],
      activity: [{
        id: sent.activityId, at, kind: 'sent',
        text: winBack
          ? both(`Win-back text sent to ${r.customer.name}.`, `Mensaje para recuperar a ${r.customer.name} enviado.`)
          : both(`Rebook text sent to ${r.customer.name}.`, `Mensaje para volver a reservar enviado a ${r.customer.name}.`),
      }, ...st.activity],
    }));
    setPopping((ids) => [...ids, r.customer.id]);
    later(() => setPopping((ids) => ids.filter((id) => id !== r.customer.id)), POP_MS);
    return sent;
  };

  const unsend = (sent: Sent[]) => {
    const drafts = new Set(sent.map((x) => x.draftId));
    const acts = new Set(sent.map((x) => x.activityId));
    update((st: PortalState) => ({ ...st, drafts: st.drafts.filter((d) => !drafts.has(d.id)), activity: st.activity.filter((a) => !acts.has(a.id)) }));
  };

  const sendOpened = () => {
    if (!opened) return;
    const body = textFor(opened);
    setSheetOpen(false);
    // Let the sheet slide away first so the ring's pop is what they see.
    later(() => {
      const sent = send(opened, body);
      haptic(14);
      toast(tx(`Text sent to ${firstName(opened.customer.name)}.`, `Mensaje enviado a ${firstName(opened.customer.name)}.`), { label: tx('Undo', 'Deshacer'), run: () => unsend([sent]) });
    }, 320);
  };

  const textEveryone = () => {
    const queue = dueLeft;
    if (!queue.length) return;
    setCascading(true);
    const sent: Sent[] = [];
    queue.forEach((r, i) => later(() => {
      sent.push(send(r, textFor(r)));
      haptic(10);
      if (i === queue.length - 1) {
        setCascading(false);
        toast(tx(`Texted ${queue.length} regular${queue.length === 1 ? '' : 's'}.`, queue.length === 1 ? 'Mensaje enviado a 1 cliente fijo.' : `Mensaje enviado a ${queue.length} clientes fijos.`), { label: tx('Undo', 'Deshacer'), run: () => unsend(sent) });
      }
    }, 120 + i * CASCADE_STEP_MS));
  };

  const open = (r: Rhythm) => { haptic(); setOpenId(r.customer.id); setSheetOpen(true); };
  const waiting = waitingThisMonth(all);
  let index = 0;

  const group = (title: string, list: Rhythm[], hint: string) => list.length > 0 && (
    <section className={s.group} aria-label={title}>
      <div className={s.groupHead}>
        <h2 className={s.groupTitle}>{title}</h2>
        <span className={s.groupHint}>{hint}</span>
      </div>
      <ul className={s.grid}>
        {list.map((r) => (
          <li key={r.customer.id}>
            <button type="button" className={s.tile} onClick={() => open(r)} data-pop={popping.includes(r.customer.id)} aria-label={`${r.customer.name}, ${statusLine(r)}`}>
              <Ring rhythm={r} index={index++} />
              <span className={s.plane} aria-hidden="true"><Icon name="send" size={16} /></span>
              <span className={s.tileName}>{firstName(r.customer.name)}</span>
              <span className={s.tileStatus} data-late={(r.daysLeft ?? 1) <= 0 && r.group === 'due' && !r.textedAt} data-texted={!!r.textedAt}>{statusLine(r)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />{tx('Desk', 'Escritorio')}
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Regulars', 'Clientes fijos')}</span>
        <h1 className="p-title">{tx('Who’s due back', 'A quién le toca volver')}</h1>
      </header>

      <div className={s.total}>
        <CountUp className={s.totalNum} value={waiting} format={wholeDollars} />
        <span className={s.totalLine}>{waiting > 0
          ? tx('from regulars due this month, once they rebook', 'de clientes fijos a los que les toca este mes, cuando vuelvan a reservar')
          : tx('Everyone due this month has been texted', 'Ya les escribiste a todos los que les toca este mes')}</span>
      </div>

      {dueLeft.length > 0 ? (
        <Button block icon={canText ? 'send' : 'plug'} className={s.everyone} disabled={cascading} onClick={canText ? textEveryone : toConnect}>
          {!canText ? tx('Connect your texts to send these', 'Conecta tus mensajes para enviarlos')
            : cascading ? tx('Sending…', 'Enviando…')
            : dueLeft.length === 1 ? tx(`Text ${firstName(dueLeft[0].customer.name)}, who’s due`, `Escribirle a ${firstName(dueLeft[0].customer.name)}, que ya le toca`)
            : tx(`Text all ${dueLeft.length} who are due`, `Escribirles a los ${dueLeft.length} que les toca`)}
        </Button>
      ) : due.length > 0 && <p className={s.calmLine}>{tx('I’ll tell you as replies come in.', 'Te aviso cuando vayan respondiendo.')}</p>}

      {group(tx('Due now', 'Les toca ya'), due, dueLeft.length ? tx(`${dueLeft.length} to text`, `${dueLeft.length} por escribir`) : tx('All texted. Waiting on replies', 'Todos con mensaje. Esperando respuestas'))}
      {group(tx('Coming up', 'Próximos'), soon, tx('Not due yet', 'Todavía no les toca'))}
      {group(tx('Gone quiet', 'Se alejaron'), quiet, tx('Tap one to send a hello', 'Toca uno para mandar un saludo'))}

      <RegularSheet
        rhythm={opened}
        open={sheetOpen}
        text={opened ? textFor(opened) : ''}
        onText={(text) => opened && setEdits((e) => ({ ...e, [opened.customer.id]: text }))}
        onSend={canText ? sendOpened : toConnect}
        canText={canText}
        onClose={() => setSheetOpen(false)}
      />
    </main>
  );
}

function EmptyRegulars({ sweep }: { sweep: PortalState['desk']['sweep']['status'] }) {
  const { tx } = useLang();
  const reviewing = sweep === 'review' || sweep === 'running';
  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />{tx('Desk', 'Escritorio')}
      </Link>
      <header className="p-page-header">
        <span className="p-eyebrow">{tx('Regulars', 'Clientes fijos')}</span>
        <h1 className="p-title">{tx('Who’s due back', 'A quién le toca volver')}</h1>
      </header>
      <div className={s.empty}>
        <div className={s.orbit} aria-hidden="true">
          <span /><span /><span />
          <i />
        </div>
        <p className={s.emptyTitle}>{tx('Your regulars live here', 'Aquí viven tus clientes fijos')}</p>
        <p className={s.emptyLine}>
          {tx(
            'I’ll read your inbox and calendar to find who books on a rhythm, who’s due, and who went quiet.',
            'Leo tu bandeja de entrada y tu calendario para ver quién reserva seguido, a quién le toca y quién se alejó.',
          )}
        </p>
        <Link href="/portal/sweep" className={`p-btn p-btn--primary p-btn--block ${s.emptyBtn}`} onClick={() => haptic()}>
          <Icon name="inbox" size={19} />{reviewing ? tx('Finish looking over your list', 'Termina de revisar tu lista') : tx('Have Jack look now', 'Que Jack revise ahora')}
        </Link>
        <p className={s.emptyFine}>{tx('Read-only. I can’t send or change anything there.', 'Solo lectura. No puedo enviar ni cambiar nada ahí.')}</p>
      </div>
    </main>
  );
}
