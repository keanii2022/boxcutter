'use client';

// Reply helper: free for every signed-in owner. One question per screen: what's going on, which moment exactly,
// a couple of optional details, then the finished message to copy, text or email. Templates live in lib/portal/replies.ts.
// Where they are and what they typed saves to state.freeTools.replies as they go.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Row, useToast } from '@/components/portal/ui';
import { isHealthKind, kindOf, type Kind } from '@/lib/portal/kinds';
import {
  CATEGORIES, detailProblem, FIELDS, fieldsFor, matchSituations, readDraft, situationById, situationsIn, TONES, writeReply,
  type CategoryId, type Channel, type Context, type Details, type FieldId, type ReplyDraft, type Situation, type Tone,
} from '@/lib/portal/replies';
import { usePortal } from '@/lib/portal/store';
import { shortBusiness } from '@/lib/portal/trades';
import type { IconName } from '@/lib/portal/types';
import { KindSheet } from './KindSheet';
import s from './Replies.module.css';
import { useDeskHref } from '@/components/portal/desk/DeskBase';

const STEPS = ['pick', 'category', 'else', 'details', 'message'] as const;
type Step = (typeof STEPS)[number];

const isStep = (v: string | null): v is Step => STEPS.includes(v as Step);
const stepUrl = (step: Step) => (step === 'pick' ? window.location.pathname : `?step=${step}`);
const urlStep = (): Step => {
  const wanted = new URLSearchParams(window.location.search).get('step');
  return isStep(wanted) ? wanted : 'pick';
};

const HEALTH_NOTE = 'Health privacy: review replies never confirm someone was seen here or mention their care.';

const CATEGORY_ICONS: Record<CategoryId, IconName> = {
  money: 'dollar', schedule: 'calendar', upset: 'alert', thanks: 'star', no: 'shield', winback: 'repeat',
};

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function Replies() {
  const deskHref = useDeskHref();
  const { state, update } = usePortal();
  const toast = useToast();
  const { category, situationId, details, tone, channel, edited, query } = readDraft(state.freeTools?.replies);
  // The portal only renders in the browser (the store has nothing on the server), so the URL is readable here.
  const [step, setStep] = useState<Step>(urlStep);
  // Steps this visit came through, so the on-screen back can pop history instead of stacking a new entry.
  const trail = useRef<Step[]>([]);
  const [kindOpen, setKindOpen] = useState(false);
  const [localKind, setLocalKind] = useState<Kind | null>(null);

  // The step lives in the URL so the phone's back gesture steps back inside the tool and a reload keeps your place.
  useEffect(() => {
    const sync = () => {
      setStep(urlStep());
      trail.current.pop();
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const save = (change: Partial<ReplyDraft>) =>
    update((st) => ({ ...st, freeTools: { ...st.freeTools, replies: { ...readDraft(st.freeTools?.replies), ...change } } }));

  // On the sample desk the free tool still writes as them, not as the made-up groomer.
  const me = state.planRequest?.user ?? state.user;
  const kind = localKind ?? kindOf(me);
  const context: Context = {
    visit: kind.visit,
    person: kind.person,
    business: me?.business ? shortBusiness(me.business) : '',
    owner: me?.firstName ?? '',
    health: isHealthKind(kind),
  };
  const situation = situationById(situationId);
  const fields = situation ? fieldsFor(situation, context) : [];
  // A saved step whose moment is gone (cleared storage, old link) starts over instead of showing nothing.
  const shown: Step = (step === 'details' || step === 'message') && !situation ? 'pick' : step;
  const categoryLabel = CATEGORIES.find((c) => c.id === category)!.label(context);
  const back: { to: Step; label: string } =
    shown === 'message' && fields.length > 0 ? { to: 'details', label: 'Details' }
      : shown === 'message' || shown === 'details' ? { to: 'category', label: categoryLabel }
        : { to: 'pick', label: 'What’s going on' };

  const go = (next: Step) => {
    haptic();
    trail.current.push(shown);
    setStep(next);
    window.history.pushState(null, '', stepUrl(next));
    window.scrollTo({ top: 0 });
  };

  // Up to a parent step the way the phone would: pop our own entry when it's the one we came from.
  const goUp = (to: Step) => {
    haptic();
    if (trail.current.at(-1) === to) {
      window.history.back();
      return;
    }
    setStep(to);
    window.history.replaceState(null, '', stepUrl(to));
    window.scrollTo({ top: 0 });
  };

  const openSituation = (sit: Situation) => {
    save({ situationId: sit.id, category: sit.category, details: {}, edited: null });
    go(fieldsFor(sit, context).length ? 'details' : 'message');
  };

  // Saved to their profile too, so the rest of the portal uses the same words.
  const saveProfileKind = (label: string | undefined) =>
    update((st) => {
      const req = st.planRequest;
      if (req?.user) return { ...st, planRequest: { ...req, user: { ...req.user, kind: label } } };
      return st.user ? { ...st, user: { ...st.user, kind: label } } : st;
    });

  const pickKind = (next: Kind) => {
    setKindOpen(false);
    if (next.label === kind.label) return;
    const before = { local: localKind, saved: me?.kind, edited };
    setLocalKind(next);
    saveProfileKind(next.label);
    if (edited === null) return;
    save({ edited: null });
    toast('Rewritten. Your edits are cleared.', {
      label: 'Undo',
      run: () => {
        setLocalKind(before.local);
        saveProfileKind(before.saved);
        save({ edited: before.edited });
      },
    });
  };

  const startOver = () => {
    save({ details: {}, edited: null, query: '' });
    go('pick');
  };

  const writeAnother = () => {
    save({ details: {}, edited: null });
    go(fields.length ? 'details' : 'message');
  };

  const kindLine = (
    <button type="button" className={s.kind} onClick={() => { haptic(); setKindOpen(true); }}>
      For: <strong>{kind.label}</strong> <span aria-hidden="true">·</span> <span className={s.kindChange}>change</span>
    </button>
  );

  return (
    <main className={`p-screen ${s.screen}`}>
      {shown === 'pick' ? (
        <Link href={deskHref()} className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />Desk
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => goUp(back.to)}>
          <Icon name="arrowLeft" size={18} />{back.label}
        </button>
      )}

      {shown === 'pick' && (
        <>
          <header className="p-page-header">
            <span className="p-eyebrow">Reply helper · Free</span>
            <h1 className="p-title">What’s going on?</h1>
            <p className="p-body-2">Pick the moment and you’ll get a message ready to send.</p>
            {kindLine}
          </header>
          <div className={s.tiles}>
            {CATEGORIES.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className={s.tile}
                style={{ '--i': i } as React.CSSProperties}
                onClick={() => { save({ category: c.id }); go('category'); }}
              >
                <span className={s.tileIcon}><Icon name={CATEGORY_ICONS[c.id]} size={24} /></span>
                <span className={s.tileLabel}>{c.label(context)}</span>
                <span className={s.tileLine}>{c.line}</span>
              </button>
            ))}
          </div>
          <button type="button" className={s.else} onClick={() => go('else')}>
            <Icon name="search" size={17} />Something else
          </button>
        </>
      )}

      {shown === 'category' && (
        <>
          <header className="p-page-header">
            <h1 className="p-title">{categoryLabel}</h1>
            <p className="p-body-2">Which one is closest?</p>
          </header>
          <div className="p-list">
            {situationsIn(category).map((sit) => (
              <Row key={sit.id} title={sit.title(context)} chevron onClick={() => openSituation(sit)} />
            ))}
          </div>
        </>
      )}

      {shown === 'else' && (
        <SomethingElse query={query} setQuery={(q) => save({ query: q })} context={context} onPick={openSituation} onBrowse={() => goUp('pick')} />
      )}

      {shown === 'details' && situation && (
        <DetailsStep
          situation={situation}
          fields={fields}
          context={context}
          details={details}
          setDetails={(d) => save({ details: d })}
          onDone={() => { save({ edited: null }); go('message'); }}
        />
      )}

      {shown === 'message' && situation && (
        <MessageStep
          situation={situation}
          context={context}
          details={details}
          tone={tone}
          channel={channel}
          edited={edited}
          onRestyle={(change) => save(change)}
          kindLine={kindLine}
          onCopied={(ok) => toast(ok ? 'Copied' : 'Couldn’t copy. Press and hold the message to copy it.')}
          onRewrite={(undo) => toast('Rewritten. Your edits are cleared.', { label: 'Undo', run: undo })}
          onAnother={writeAnother}
          onStartOver={startOver}
        />
      )}

      <KindSheet open={kindOpen} current={kind.label} onClose={() => setKindOpen(false)} onPick={pickKind} />
    </main>
  );
}

function SomethingElse({ query, setQuery, context, onPick, onBrowse }: {
  query: string; setQuery: (q: string) => void; context: Context; onPick: (s: Situation) => void; onBrowse: () => void;
}) {
  const matches = matchSituations(query);
  const typed = query.trim().length > 2;
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">What happened?</h1>
        <p className="p-body-2">A few words is plenty.</p>
      </header>
      <input
        className="p-field"
        placeholder="They keep asking for a discount"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="What happened"
        autoFocus
      />
      {matches.length > 0 && (
        <section className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">Closest match</h2></div>
          <div className="p-list">
            {matches.map((sit) => (
              <Row key={sit.id} title={sit.title(context)} chevron onClick={() => onPick(sit)} />
            ))}
          </div>
        </section>
      )}
      {typed && matches.length === 0 && (
        <div className={s.nothing}>
          <p className="p-body-2">Nothing close yet. Try other words, or pick from the list.</p>
          <Button variant="secondary" small onClick={onBrowse}>See the list</Button>
        </div>
      )}
    </>
  );
}

function DetailsStep({ situation, fields, context, details, setDetails, onDone }: {
  situation: Situation; fields: FieldId[]; context: Context; details: Details; setDetails: (d: Details) => void; onDone: () => void;
}) {
  const set = (id: FieldId, value: string) => setDetails({ ...details, [id]: value });
  const problems = fields.filter((id) => detailProblem(id, details[id]));
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title-m">{situation.title(context)}</h1>
        <p className="p-body-2">A couple of details make it sound like you. All optional.</p>
      </header>
      <form
        className={s.fields}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (problems.length) {
            haptic();
            e.currentTarget.querySelector<HTMLInputElement>('[aria-invalid]')?.focus();
            return;
          }
          onDone();
        }}
      >
        {fields.map((id) => {
          const field = FIELDS[id];
          const value = details[id] ?? '';
          const problem = detailProblem(id, value);
          return (
            <label key={id} className={s.field}>
              <span className={s.fieldLabel}>{field.label}</span>
              <span className={field.money ? s.money : undefined}>
                <input
                  className="p-field"
                  value={value}
                  placeholder={situation.hints?.[id] ?? field.placeholder}
                  inputMode={field.money ? 'decimal' : undefined}
                  autoCapitalize={id === 'name' || id === 'friend' ? 'words' : 'off'}
                  autoComplete="off"
                  aria-invalid={problem ? true : undefined}
                  onChange={(e) => set(id, e.target.value)}
                />
              </span>
              {problem && <span className={s.problem} role="alert">{problem}</span>}
              {field.chips && (
                <span className={s.chips}>
                  {field.chips.map((chip) => (
                    <Chip key={chip} picked={value === chip} onClick={() => set(id, value === chip ? '' : chip)}>{chip}</Chip>
                  ))}
                </span>
              )}
            </label>
          );
        })}
        <Button type="submit" block icon="pen">Write it</Button>
      </form>
    </>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className={s.segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => { haptic(); onChange(o.id); }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'text', label: 'Text' },
  { id: 'email', label: 'Email' },
];

function MessageStep({
  situation, context, details, tone, channel, edited, onRestyle, kindLine, onCopied, onRewrite, onAnother, onStartOver,
}: {
  situation: Situation; context: Context; details: Details; tone: Tone; channel: Channel; edited: string | null;
  onRestyle: (change: { tone?: Tone; channel?: Channel; edited: string | null }) => void; kindLine: React.ReactNode;
  onCopied: (ok: boolean) => void; onRewrite: (undo: () => void) => void; onAnother: () => void; onStartOver: () => void;
}) {
  const shownTone = situation.tones.includes(tone) ? tone : situation.tones[0];
  const shownChannel: Channel = situation.public ? 'text' : channel;
  const reply = writeReply(situation, details, context, shownTone, shownChannel);
  const text = edited ?? reply.body;
  const isEmail = shownChannel === 'email';

  const restyle = (next: { tone?: Tone; channel?: Channel }) => {
    const before = { tone, channel, edited };
    onRestyle({ ...next, edited: null });
    if (before.edited !== null) onRewrite(() => onRestyle(before));
  };

  const sms = `sms:?&body=${encodeURIComponent(text)}`;
  const mail = `mailto:?subject=${encodeURIComponent(reply.subject)}&body=${encodeURIComponent(text)}`;

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{situation.title(context)}</span>
        <h1 className="p-title-m">Here’s your message</h1>
        {kindLine}
      </header>

      <div className={s.switches}>
        {situation.tones.length > 1 && (
          <Segmented label="Tone" options={TONES.filter((t) => situation.tones.includes(t.id))} value={shownTone} onChange={(t) => restyle({ tone: t })} />
        )}
        {!situation.public && <Segmented label="Send by" options={CHANNELS} value={shownChannel} onChange={(c) => restyle({ channel: c })} />}
      </div>

      <div className={s.card} data-email={isEmail ? '' : undefined}>
        {isEmail && <p className={s.subject}><span>Subject</span> {reply.subject}</p>}
        <textarea
          key={`${situation.id}-${shownTone}-${shownChannel}`}
          className={s.message}
          value={text}
          onChange={(e) => onRestyle({ edited: e.target.value })}
          aria-label="Your message. Tap to edit."
          rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
          spellCheck
        />
        <span className={s.editHint}><Icon name="edit" size={13} />{edited === null ? 'Tap the message to edit it' : 'Edited'}</span>
      </div>

      {situation.public && <p className={`p-small ${s.publicNote}`}>Paste this as your reply under their review.</p>}
      {situation.public && context.health && <p className={`p-small ${s.publicNote}`}>{HEALTH_NOTE}</p>}

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>Copy</Button>
        {!situation.public && (
          <div className={s.sendRow}>
            <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />Text it</a>
            <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />Email it</a>
          </div>
        )}
      </div>

      <p className={s.jackLine}>Jack sends these for you, and follows up if they don’t answer.</p>

      <div className={s.outs}>
        <Button variant="secondary" small icon="repeat" onClick={onAnother}>Write another</Button>
        <Button variant="ghost" small icon="undo" onClick={onStartOver}>Start over</Button>
      </div>
    </>
  );
}
