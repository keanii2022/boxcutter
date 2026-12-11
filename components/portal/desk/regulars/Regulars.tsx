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
import s from './regulars.module.css';

const CASCADE_STEP_MS = 340;
const POP_MS = 700;
const wholeDollars = (n: number) => money(Math.round(n));

interface Sent { draftId: string; activityId: string }

export function Regulars() {
  const { state, update } = usePortal();
  const toast = useToast();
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
        why: winBack ? 'They went quiet, so a gentle hello.' : 'They’re due for their usual visit.',
      }, ...st.drafts],
      activity: [{ id: sent.activityId, at, kind: 'sent', text: `${winBack ? 'Win-back' : 'Rebook'} text sent to ${r.customer.name}.` }, ...st.activity],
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
      toast(`Text sent to ${firstName(opened.customer.name)}.`, { label: 'Undo', run: () => unsend([sent]) });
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
        toast(`Texted ${queue.length} regular${queue.length === 1 ? '' : 's'}.`, { label: 'Undo', run: () => unsend(sent) });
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
        <Icon name="arrowLeft" size={18} />Desk
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">Regulars</span>
        <h1 className="p-title">Who’s due back</h1>
      </header>

      <div className={s.total}>
        <CountUp className={s.totalNum} value={waiting} format={wholeDollars} />
        <span className={s.totalLine}>{waiting > 0 ? 'from regulars due this month, once they rebook' : 'Everyone due this month has been texted'}</span>
      </div>

      {dueLeft.length > 0 ? (
        <Button block icon={canText ? 'send' : 'plug'} className={s.everyone} disabled={cascading} onClick={canText ? textEveryone : toConnect}>
          {!canText ? 'Connect your texts to send these' : cascading ? 'Sending…' : dueLeft.length === 1 ? `Text ${firstName(dueLeft[0].customer.name)}, who’s due` : `Text all ${dueLeft.length} who are due`}
        </Button>
      ) : due.length > 0 && <p className={s.calmLine}>I’ll tell you as replies come in.</p>}

      {group('Due now', due, dueLeft.length ? `${dueLeft.length} to text` : 'All texted. Waiting on replies')}
      {group('Coming up', soon, 'Not due yet')}
      {group('Gone quiet', quiet, 'Tap one to send a hello')}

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
  const reviewing = sweep === 'review' || sweep === 'running';
  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />Desk
      </Link>
      <header className="p-page-header">
        <span className="p-eyebrow">Regulars</span>
        <h1 className="p-title">Who’s due back</h1>
      </header>
      <div className={s.empty}>
        <div className={s.orbit} aria-hidden="true">
          <span /><span /><span />
          <i />
        </div>
        <p className={s.emptyTitle}>Your regulars live here</p>
        <p className={s.emptyLine}>
          I’ll read your inbox and calendar to find who books on a rhythm, who’s due, and who went quiet.
        </p>
        <Link href="/portal/sweep" className={`p-btn p-btn--primary p-btn--block ${s.emptyBtn}`} onClick={() => haptic()}>
          <Icon name="inbox" size={19} />{reviewing ? 'Finish looking over your list' : 'Have Jack look now'}
        </Link>
        <p className={s.emptyFine}>Read-only. I can’t send or change anything there.</p>
      </div>
    </main>
  );
}
