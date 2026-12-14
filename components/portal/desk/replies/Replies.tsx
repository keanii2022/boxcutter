'use client';

// Reply helper: free for every signed-in owner. One question per screen: what's going on, which moment exactly,
// a couple of optional details, then the finished message to copy, text or email. Templates live in lib/portal/replies.ts.
// Where they are and what they typed saves to state.freeTools.replies as they go.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, Chip, haptic, Row, useToast } from '@/components/portal/ui';
import { ANY_KIND, hasOwnKind, isHealthKind, isSoloKind, kindByLabel, kindName, kindNames, kindOf, type Kind } from '@/lib/portal/kinds';
import {
  CATEGORIES, detailProblem, fieldOf, fieldsFor, hintFor, matchSituations, MAX_SAVED, readDraft, situationById, situationsIn, situationTitle, tones, writeReply,
  type Channel, type Context, type Details, type FieldId, type ReplyDraft, type SavedReply, type Situation, type Tone, type WordPair,
} from '@/lib/portal/replies';
import { useLang, type Lang } from '@/lib/portal/lang';
import { cardPreview, SHELF_STAMP, shelfImage } from '@/lib/portal/replyPreviews';
import { usePortal } from '@/lib/portal/store';
import { shortBusiness } from '@/lib/portal/trades';
import { focusWithoutScroll } from './focusWithoutScroll';
import { KindSheet } from './KindSheet';
import { PasteReply } from './PasteReply';
import s from './Replies.module.css';
import { Segmented } from './Segmented';
import { useDeskHref, useDeskLabel, useIsPublicTools } from '@/components/portal/desk/DeskBase';

const STEPS = ['pick', 'category', 'else', 'paste', 'details', 'message', 'saved'] as const;
type Step = (typeof STEPS)[number];

const isStep = (v: string | null): v is Step => STEPS.includes(v as Step);
const stepUrl = (step: Step) => (step === 'pick' ? window.location.pathname : `?step=${step}`);
const urlStep = (): Step => {
  const wanted = new URLSearchParams(window.location.search).get('step');
  return isStep(wanted) ? wanted : 'pick';
};

const stamp = () => {
  const at = Date.now();
  return { id: `r${at.toString(36)}`, at };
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
  const deskLabel = useDeskLabel();
  const { state, update } = usePortal();
  const toast = useToast();
  const { tx, lang } = useLang();
  const { category, situationId, details, tone, channel, edited, query, sendIn, saved } = readDraft(state.freeTools?.replies);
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
  const isPublic = useIsPublicTools();
  const kind = localKind ?? (isPublic && !hasOwnKind(me) ? ANY_KIND : kindOf(me));
  // Someone who does several kinds of work can tap which one a price change is for. Only kinds named for
  // the work itself ("Deep cleaning", "Dog walking", "Tutoring") fit "my price for ___"; "Hair salon" or
  // "Handyman" don't, so those owners type the service or leave it blank for their prices in general.
  const serviceKinds = [...new Set([kind, ...(me?.kinds ?? []).map(kindByLabel)])]
    .filter((k): k is Kind => !!k && !isSoloKind(k) && /ing$/i.test(k.label));
  const lowerFirst = (name: string) => name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
  const serviceChips = [...new Set(serviceKinds.map((k) => lowerFirst(kindName(k))))];
  // A tapped kind of work reads right in either language, so "deep cleaning" becomes "limpieza profunda" in Spanish.
  const servicePairs: WordPair[] = serviceKinds.map((k) => kindNames(k).map(lowerFirst) as WordPair);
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
    shown === 'saved' ? { to: 'pick', label: tx('What’s going on', 'Qué está pasando') }
      : shown === 'message' && fields.length > 0 ? { to: 'details', label: tx('Details', 'Detalles') }
      : shown === 'message' || shown === 'details' ? { to: 'category', label: categoryLabel }
        : { to: 'pick', label: tx('What’s going on', 'Qué está pasando') };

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
    toast(tx('Rewritten. Your edits are cleared.', 'Reescrito. Se borraron tus cambios.'), {
      label: tx('Undo', 'Deshacer'),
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

  const keep = (entry: Omit<SavedReply, 'id' | 'at'>) => {
    save({ saved: [{ ...entry, ...stamp() }, ...saved].slice(0, MAX_SAVED) });
    toast(tx('Saved. It’s under Saved messages.', 'Guardado. Está en Mensajes guardados.'));
  };

  const forget = (id: string) => {
    const before = saved;
    save({ saved: saved.filter((r) => r.id !== id) });
    toast(tx('Deleted', 'Borrado'), { label: tx('Undo', 'Deshacer'), run: () => save({ saved: before }) });
  };

  const writeAnother = () => {
    save({ details: {}, edited: null });
    go(fields.length ? 'details' : 'message');
  };

  const kindLine = (
    <button type="button" className={s.kind} onClick={() => { haptic(); setKindOpen(true); }}>
      {tx('For:', 'Para:')} <strong>{kindName(kind)}</strong> <span aria-hidden="true">·</span> <span className={s.kindChange}>{tx('change', 'cambiar')}</span>
    </button>
  );

  return (
    <main className={`p-screen ${s.screen}`}>
      {shown === 'pick' ? (
        <Link href={deskHref()} className="p-back" onClick={() => haptic()}>
          <Icon name="arrowLeft" size={18} />{deskLabel}
        </Link>
      ) : (
        <button type="button" className="p-back" onClick={() => goUp(back.to)}>
          <Icon name="arrowLeft" size={18} />{back.label}
        </button>
      )}

      {shown === 'pick' && (
        <>
          <header className="p-page-header">
            <span className="p-eyebrow">{tx('Reply helper · Free', 'Ayuda para responder · Gratis')}</span>
            <h1 className="p-title">{tx('What’s going on?', '¿Qué está pasando?')}</h1>
            <p className="p-body-2">{tx('Pick the moment and you’ll get a message ready to send.', 'Elige el momento y te queda un mensaje listo para mandar.')}</p>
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
                <span className={s.shelf} aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element -- prerendered square tiles, already sized for 2x phones */}
                  <img src={shelfImage(c.id)} alt="" width={320} height={320} loading={i < 4 ? 'eager' : 'lazy'} decoding="async" />
                </span>
                <span className={s.tileLabel}>{c.label(context)}</span>
                <span className={s.tileLine}>{c.line()}</span>
              </button>
            ))}
          </div>
          <div className={s.pickOuts}>
            <button type="button" className={s.else} onClick={() => go('paste')}>
              <Icon name="message" size={17} />{tx('Paste their message', 'Pega su mensaje')}
            </button>
            <button type="button" className={s.else} onClick={() => go('else')}>
              <Icon name="search" size={17} />{tx('Something else', 'Otra cosa')}
            </button>
            {saved.length > 0 && (
              <button type="button" className={s.else} onClick={() => go('saved')}>
                <Icon name="inbox" size={17} />{tx('Saved messages', 'Mensajes guardados')} <span className={s.count}>{saved.length}</span>
              </button>
            )}
          </div>
        </>
      )}

      {shown === 'saved' && (
        <SavedList
          saved={saved}
          onCopied={(ok) => toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Press and hold the message to copy it.', 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.'))}
          onDelete={forget}
          onBrowse={() => goUp('pick')}
        />
      )}

      {shown === 'category' && (
        <>
          <header className={`p-page-header ${s.shelfHeader}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- same prerendered tile as the shelf they tapped */}
            <img className={s.shelfThumb} src={shelfImage(category)} alt="" width={160} height={160} />
            <div>
              <h1 className="p-title">{categoryLabel}</h1>
              <p className="p-body-2">{tx('Which one is closest?', '¿Cuál se parece más?')}</p>
            </div>
          </header>
          <div className={s.labels} style={{ '--stamp': SHELF_STAMP[category] } as React.CSSProperties}>
            {situationsIn(category).map((sit, i) => (
              <button
                key={sit.id}
                type="button"
                className={s.label}
                style={{ '--i': i } as React.CSSProperties}
                onClick={() => openSituation(sit)}
              >
                <span className={s.cardTop}>
                  <span className={s.cardNo}>{tx('No.', 'Núm.')} {String(i + 1).padStart(2, '0')}</span>
                  <span className={s.stamp} aria-hidden="true" />
                </span>
                <span className={s.cardTitle}>{situationTitle(sit, context)}</span>
                <span className={s.cardPreview}>{cardPreview(sit.id, lang)}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {shown === 'else' && (
        <SomethingElse query={query} setQuery={(q) => save({ query: q })} context={context} onPick={openSituation} onBrowse={() => goUp('pick')} />
      )}

      {shown === 'paste' && (
        <PasteReply
          context={context}
          kindLabel={kindName(kind)}
          tone={tone}
          setTone={(t) => save({ tone: t })}
          onPick={openSituation}
          onBrowse={() => goUp('pick')}
          onCopy={async (text) => toast(await copyText(text) ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Press and hold the message to copy it.', 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.'))}
        />
      )}

      {shown === 'details' && situation && (
        <DetailsStep
          situation={situation}
          fields={fields}
          context={context}
          details={details}
          serviceChips={serviceChips}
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
          sendIn={sendIn ?? lang}
          pairs={servicePairs}
          savedBodies={saved.map((r) => r.body)}
          onSave={keep}
          onRestyle={(change) => save(change)}
          kindLine={kindLine}
          onCopied={(ok) => toast(ok ? tx('Copied', 'Copiado') : tx('Couldn’t copy. Press and hold the message to copy it.', 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.'))}
          onRewrite={(undo) => toast(tx('Rewritten. Your edits are cleared.', 'Reescrito. Se borraron tus cambios.'), { label: tx('Undo', 'Deshacer'), run: undo })}
          onAnother={writeAnother}
          onStartOver={startOver}
        />
      )}

      <KindSheet open={kindOpen} current={kindName(kind)} onClose={() => setKindOpen(false)} onPick={pickKind} />
    </main>
  );
}

function SomethingElse({ query, setQuery, context, onPick, onBrowse }: {
  query: string; setQuery: (q: string) => void; context: Context; onPick: (s: Situation) => void; onBrowse: () => void;
}) {
  const { tx } = useLang();
  const matches = matchSituations(query);
  const typed = query.trim().length > 2;
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">{tx('What happened?', '¿Qué pasó?')}</h1>
        <p className="p-body-2">{tx('A few words is plenty.', 'Con unas palabras basta.')}</p>
      </header>
      <input
        className="p-field"
        placeholder={tx('They keep asking for a discount', 'Me sigue pidiendo descuento')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={tx('What happened', 'Qué pasó')}
        ref={focusWithoutScroll}
      />
      {matches.length > 0 && (
        <section className="p-section">
          <div className="p-section-head"><h2 className="p-section-title">{tx('Closest match', 'Lo más parecido')}</h2></div>
          <div className="p-list">
            {matches.map((sit) => (
              <Row key={sit.id} title={situationTitle(sit, context)} chevron onClick={() => onPick(sit)} />
            ))}
          </div>
        </section>
      )}
      {typed && matches.length === 0 && (
        <div className={s.nothing}>
          <p className="p-body-2">{tx('Nothing close yet. Try other words, or pick from the list.', 'Nada parecido todavía. Prueba otras palabras o elige de la lista.')}</p>
          <Button variant="secondary" small onClick={onBrowse}>{tx('See the list', 'Ver la lista')}</Button>
        </div>
      )}
    </>
  );
}

function DetailsStep({ situation, fields, context, details, serviceChips, setDetails, onDone }: {
  situation: Situation; fields: FieldId[]; context: Context; details: Details; serviceChips: string[]; setDetails: (d: Details) => void; onDone: () => void;
}) {
  const { tx } = useLang();
  const set = (id: FieldId, value: string) => setDetails({ ...details, [id]: value });
  const problems = fields.filter((id) => detailProblem(id, details[id]));
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title-m">{situationTitle(situation, context)}</h1>
        <p className="p-body-2">{tx('A couple of details make it sound like you. All optional.', 'Un par de detalles y suena a ti. Todo es opcional.')}</p>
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
          const field = id === 'service' && serviceChips.length ? { ...fieldOf(id), chips: serviceChips } : fieldOf(id);
          const value = details[id] ?? '';
          const problem = detailProblem(id, value);
          return (
            <label key={id} className={s.field}>
              <span className={s.fieldLabel}>{field.label}</span>
              <span className={field.money ? s.money : undefined}>
                <input
                  className="p-field"
                  value={value}
                  placeholder={hintFor(situation, id)}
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
        <Button type="submit" block icon="pen">{tx('Write it', 'Escribirlo')}</Button>
      </form>
    </>
  );
}

function MessageStep({
  situation, context, details, tone, channel, edited, sendIn, pairs, savedBodies, onSave, onRestyle, kindLine, onCopied, onRewrite, onAnother, onStartOver,
}: {
  situation: Situation; context: Context; details: Details; tone: Tone; channel: Channel; edited: string | null;
  sendIn: Lang; pairs: WordPair[]; savedBodies: string[]; onSave: (entry: Omit<SavedReply, 'id' | 'at'>) => void;
  onRestyle: (change: { tone?: Tone; channel?: Channel; sendIn?: Lang; edited: string | null }) => void; kindLine: React.ReactNode;
  onCopied: (ok: boolean) => void; onRewrite: (undo: () => void) => void; onAnother: () => void; onStartOver: () => void;
}) {
  const { tx } = useLang();
  const channels: { id: Channel; label: string }[] = [
    { id: 'text', label: tx('Text', 'Mensaje') },
    { id: 'email', label: tx('Email', 'Correo') },
  ];
  const shownTone = situation.tones.includes(tone) ? tone : situation.tones[0];
  const shownChannel: Channel = situation.public ? 'text' : channel;
  const reply = writeReply(situation, details, context, shownTone, shownChannel, sendIn, pairs);
  const languages: { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'es', label: 'Español' }];
  const text = edited ?? reply.body;
  const isEmail = shownChannel === 'email';

  const restyle = (next: { tone?: Tone; channel?: Channel; sendIn?: Lang }) => {
    const before = { tone, channel, edited };
    onRestyle({ ...next, edited: null });
    if (before.edited !== null) onRewrite(() => onRestyle(before));
  };

  const sms = `sms:?&body=${encodeURIComponent(text)}`;
  const mail = `mailto:?subject=${encodeURIComponent(reply.subject)}&body=${encodeURIComponent(text)}`;

  return (
    <>
      <header className="p-page-header">
        <span className="p-eyebrow">{situationTitle(situation, context)}</span>
        <h1 className="p-title-m">{tx('Here’s your message', 'Aquí está tu mensaje')}</h1>
        {kindLine}
      </header>

      <div className={s.switches}>
        {situation.tones.length > 1 && (
          <Segmented label={tx('Tone', 'Tono')} options={tones().filter((t) => situation.tones.includes(t.id))} value={shownTone} onChange={(t) => restyle({ tone: t })} />
        )}
        {!situation.public && <Segmented label={tx('Send by', 'Enviar por')} options={channels} value={shownChannel} onChange={(c) => restyle({ channel: c })} />}
        <Segmented label={tx('Write it in', 'Escribirlo en')} options={languages} value={sendIn} onChange={(l) => restyle({ sendIn: l })} />
      </div>

      <div className={s.card} data-email={isEmail ? '' : undefined}>
        {isEmail && <p className={s.subject}><span>{tx('Subject', 'Asunto')}</span> {reply.subject}</p>}
        <textarea
          key={`${situation.id}-${shownTone}-${shownChannel}-${sendIn}`}
          className={s.message}
          value={text}
          onChange={(e) => onRestyle({ edited: e.target.value })}
          aria-label={tx('Your message. Tap to edit.', 'Tu mensaje. Toca para editarlo.')}
          rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
          spellCheck
        />
        <span className={s.editHint}><Icon name="edit" size={13} />{edited === null ? tx('A starting point written to fit most businesses. Tap it to make it sound like you.', 'Un punto de partida que sirve para casi cualquier negocio. Tócalo para que suene a ti.') : tx('Edited', 'Editado')}</span>
      </div>

      {situation.public && <p className={`p-small ${s.publicNote}`}>{tx('Paste this as your reply under their review.', 'Pega esto como tu respuesta debajo de su reseña.')}</p>}
      {situation.public && context.health && (
        <p className={`p-small ${s.publicNote}`}>
          {tx(
            'Health privacy: review replies never confirm someone was seen here or mention their care.',
            'Privacidad de salud: las respuestas a reseñas nunca confirman que alguien vino aquí ni mencionan su atención.',
          )}
        </p>
      )}

      <div className={s.actions}>
        <Button block icon="copy" onClick={async () => onCopied(await copyText(text))}>{tx('Copy', 'Copiar')}</Button>
        {!situation.public && (
          <div className={s.sendRow}>
            <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />{tx('Text it', 'Por mensaje')}</a>
            <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />{tx('Email it', 'Por correo')}</a>
          </div>
        )}
      </div>

      <p className={s.jackLine}>{tx('Jack sends these for you, and follows up if they don’t answer.', 'Jack los manda por ti, y les da seguimiento si no contestan.')}</p>

      <div className={s.outs}>
        <Button
          variant="secondary"
          small
          icon={savedBodies.includes(text) ? 'check' : 'star'}
          disabled={savedBodies.includes(text)}
          onClick={() => onSave({ title: situationTitle(situation, context), lang: sendIn, channel: shownChannel, subject: reply.subject, body: text })}
        >
          {savedBodies.includes(text) ? tx('Saved', 'Guardado') : tx('Save', 'Guardar')}
        </Button>
        <Button variant="secondary" small icon="repeat" onClick={onAnother}>{tx('Write another', 'Escribir otro')}</Button>
        <Button variant="ghost" small icon="undo" onClick={onStartOver}>{tx('Start over', 'Empezar de nuevo')}</Button>
      </div>
    </>
  );
}

function SavedList({ saved, onCopied, onDelete, onBrowse }: {
  saved: SavedReply[]; onCopied: (ok: boolean) => void; onDelete: (id: string) => void; onBrowse: () => void;
}) {
  const { tx } = useLang();
  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">{tx('Saved messages', 'Mensajes guardados')}</h1>
        <p className="p-body-2">{tx('Kept on this phone, ready to copy again.', 'Guardados en este teléfono, listos para copiar otra vez.')}</p>
      </header>
      {saved.length === 0 ? (
        <div className={s.nothing}>
          <p className="p-body-2">{tx('Nothing saved yet. Tap Save under a message to keep it here.', 'Nada guardado todavía. Toca Guardar debajo de un mensaje para tenerlo aquí.')}</p>
          <Button variant="secondary" small onClick={onBrowse}>{tx('Write one', 'Escribir uno')}</Button>
        </div>
      ) : (
        <ul className={s.savedList}>
          {saved.map((r) => (
            <li key={r.id} className={s.savedItem}>
              <p className={s.savedTop}>
                <span>{r.title}</span>
                <span className={s.savedTag}>{r.lang === 'es' ? 'ES' : 'EN'} · {r.channel === 'email' ? tx('Email', 'Correo') : tx('Text', 'Mensaje')}</span>
              </p>
              {r.channel === 'email' && <p className={s.savedSubject}>{r.subject}</p>}
              <p className={s.savedBody}>{r.body}</p>
              <div className={s.savedActions}>
                <Button small icon="copy" onClick={async () => onCopied(await copyText(r.body))}>{tx('Copy', 'Copiar')}</Button>
                <Button variant="ghost" small icon="trash" onClick={() => onDelete(r.id)}>{tx('Delete', 'Borrar')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
