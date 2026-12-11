'use client';

// Reply helper: free for every signed-in owner. One question per screen: what's going on, which moment exactly,
// a couple of optional details, then the finished message to copy, text or email. Templates live in lib/portal/replies.ts.
import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Row, useToast } from '@/components/portal/ui';
import { customKind, kindByLabel, type Kind } from '@/lib/portal/kinds';
import {
  CATEGORIES, FIELDS, matchSituations, situationById, situationsIn, TONES, writeReply,
  type CategoryId, type Channel, type Context, type Details, type FieldId, type Situation, type Tone,
} from '@/lib/portal/replies';
import { usePortal } from '@/lib/portal/store';
import { shortBusiness, tradeOf } from '@/lib/portal/trades';
import type { IconName, PortalUser, Trade } from '@/lib/portal/types';
import { KindSheet } from './KindSheet';
import s from './Replies.module.css';

type Step = 'pick' | 'category' | 'else' | 'details' | 'message';

const CATEGORY_ICONS: Record<CategoryId, IconName> = {
  money: 'dollar', schedule: 'calendar', upset: 'alert', thanks: 'star', no: 'shield', winback: 'repeat',
};

// When they never picked a kind of work, the trade the portal already guessed stands in for it.
const TRADE_KIND: Record<Trade, string> = { groomer: 'Pet grooming', cleaner: 'House cleaning', landscaper: 'Landscaping', handyman: 'Handyman' };

function kindOf(user: PortalUser | null): Kind {
  if (user?.kind) return kindByLabel(user.kind) ?? customKind(user.kind);
  return kindByLabel(TRADE_KIND[tradeOf(user)]) ?? customKind('General');
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function Replies() {
  const { state, update } = usePortal();
  const toast = useToast();
  const [step, setStep] = useState<Step>('pick');
  const [category, setCategory] = useState<CategoryId>('money');
  const [situationId, setSituationId] = useState('');
  const [details, setDetails] = useState<Details>({});
  const [tone, setTone] = useState<Tone>('friendly');
  const [channel, setChannel] = useState<Channel>('text');
  const [edited, setEdited] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [kindOpen, setKindOpen] = useState(false);
  const [localKind, setLocalKind] = useState<Kind | null>(null);

  // On the sample desk the free tool still writes as them, not as the made-up groomer.
  const me = state.planRequest?.user ?? state.user;
  const kind = localKind ?? kindOf(me);
  const context: Context = {
    visit: kind.visit,
    person: kind.person,
    business: me?.business ? shortBusiness(me.business) : '',
    owner: me?.firstName ?? '',
  };
  const situation = situationById(situationId);

  const go = (next: Step) => {
    haptic();
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const openSituation = (sit: Situation) => {
    setSituationId(sit.id);
    setCategory(sit.category);
    setDetails({});
    setEdited(null);
    go('details');
  };

  const pickKind = (next: Kind) => {
    setKindOpen(false);
    setLocalKind(next);
    // Saved to their profile too, so the rest of the portal uses the same words.
    update((st) => {
      const req = st.planRequest;
      if (req?.user) return { ...st, planRequest: { ...req, user: { ...req.user, kind: next.label } } };
      return st.user ? { ...st, user: { ...st.user, kind: next.label } } : st;
    });
    setEdited(null);
  };

  const startOver = () => {
    setDetails({});
    setEdited(null);
    setQuery('');
    go('pick');
  };

  const writeAnother = () => {
    setDetails({});
    setEdited(null);
    go('details');
  };

  const kindLine = (
    <button type="button" className={s.kind} onClick={() => { haptic(); setKindOpen(true); }}>
      For: <strong>{kind.label}</strong> <span aria-hidden="true">·</span> <span className={s.kindChange}>change</span>
    </button>
  );

  return (
    <main className={`p-screen ${s.screen}`}>
      {step === 'pick' ? (
        <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />Desk
        </Link>
      ) : (
        <button
          type="button"
          className="p-back"
          onClick={() => go(step === 'message' ? 'details' : step === 'details' ? 'category' : 'pick')}
        >
          <Icon name="arrowLeft" size={18} />
          {step === 'message' ? 'Details' : step === 'details' ? CATEGORIES.find((c) => c.id === category)!.label(context) : 'What’s going on'}
        </button>
      )}

      {step === 'pick' && (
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
                onClick={() => { setCategory(c.id); go('category'); }}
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

      {step === 'category' && (
        <>
          <header className="p-page-header">
            <h1 className="p-title">{CATEGORIES.find((c) => c.id === category)!.label(context)}</h1>
            <p className="p-body-2">Which one is closest?</p>
          </header>
          <div className="p-list">
            {situationsIn(category).map((sit) => (
              <Row key={sit.id} title={sit.title(context)} chevron onClick={() => openSituation(sit)} />
            ))}
          </div>
        </>
      )}

      {step === 'else' && (
        <SomethingElse query={query} setQuery={setQuery} context={context} onPick={openSituation} onBrowse={() => go('pick')} />
      )}

      {step === 'details' && situation && (
        <DetailsStep
          situation={situation}
          context={context}
          details={details}
          setDetails={setDetails}
          onDone={() => { setEdited(null); go('message'); }}
        />
      )}

      {step === 'message' && situation && (
        <MessageStep
          situation={situation}
          context={context}
          details={details}
          tone={tone}
          channel={channel}
          edited={edited}
          setTone={setTone}
          setChannel={setChannel}
          setEdited={setEdited}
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

function DetailsStep({ situation, context, details, setDetails, onDone }: {
  situation: Situation; context: Context; details: Details; setDetails: (d: Details) => void; onDone: () => void;
}) {
  const set = (id: FieldId, value: string) => setDetails({ ...details, [id]: value });
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title-m">{situation.title(context)}</h1>
        <p className="p-body-2">A couple of details make it sound like you. All optional.</p>
      </header>
      <form className={s.fields} onSubmit={(e) => { e.preventDefault(); onDone(); }}>
        {situation.fields.map((id) => {
          const field = FIELDS[id];
          const value = details[id] ?? '';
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
                  onChange={(e) => set(id, e.target.value)}
                />
              </span>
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
  situation, context, details, tone, channel, edited, setTone, setChannel, setEdited, kindLine, onCopied, onRewrite, onAnother, onStartOver,
}: {
  situation: Situation; context: Context; details: Details; tone: Tone; channel: Channel; edited: string | null;
  setTone: (t: Tone) => void; setChannel: (c: Channel) => void; setEdited: (e: string | null) => void; kindLine: React.ReactNode;
  onCopied: (ok: boolean) => void; onRewrite: (undo: () => void) => void; onAnother: () => void; onStartOver: () => void;
}) {
  const shownTone = situation.tones.includes(tone) ? tone : situation.tones[0];
  const shownChannel: Channel = situation.public ? 'text' : channel;
  const reply = writeReply(situation, details, context, shownTone, shownChannel);
  const text = edited ?? reply.body;
  const isEmail = shownChannel === 'email';

  const restyle = (next: { tone?: Tone; channel?: Channel }) => {
    const before = { tone, channel, edited };
    if (next.tone) setTone(next.tone);
    if (next.channel) setChannel(next.channel);
    setEdited(null);
    if (before.edited !== null) {
      onRewrite(() => { setTone(before.tone); setChannel(before.channel); setEdited(before.edited); });
    }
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
          onChange={(e) => setEdited(e.target.value)}
          aria-label="Your message. Tap to edit."
          rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
          spellCheck
        />
        <span className={s.editHint}><Icon name="edit" size={13} />{edited === null ? 'Tap the message to edit it' : 'Edited'}</span>
      </div>

      {situation.public && <p className={`p-small ${s.publicNote}`}>Paste this as your reply under their review.</p>}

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
