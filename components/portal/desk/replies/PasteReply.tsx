'use client';

// "Paste their message": the owner drops in what the customer actually sent and gets a reply written for it.
// Needs an account with a confirmed email and passes the bot check; every other case (signed out, out of uses,
// keys missing, a failed call) quietly shows the closest card instead. The pasted text stays in memory only,
// never in the saved draft, since it can hold someone else's private details.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, Row } from '@/components/portal/ui';
import { BotCheck, botCheckOn } from '@/components/portal/desk/BotCheck';
import { LimitNote } from '@/components/portal/desk/LimitNote';
import { auth, realSignIn } from '@/lib/portal/auth';
import { useLang } from '@/lib/portal/lang';
import { PASTE_MAX, type PastedReply } from '@/lib/portal/pastedReply';
import { situationTitle, suggestCard, tones, type Context, type Situation, type Tone } from '@/lib/portal/replies';
import s from './Replies.module.css';
import { Segmented } from './Segmented';
import { focusWithoutScroll } from './focusWithoutScroll';

// Same header name the server guard reads (lib/server/guard is server-only, so it can't be imported here).
const BOT_CHECK_HEADER = 'x-bot-check';

/** checking = looking up the session; locked = no confirmed account yet; off = written replies aren't set up here. */
type Access = 'checking' | 'locked' | 'off' | 'ready';
type Status = 'idle' | 'writing' | 'done' | 'fallback' | 'limit';

const firstAccess = (): Access => (!realSignIn ? 'locked' : botCheckOn ? 'checking' : 'off');

export function PasteReply({ context, kindLabel, tone, setTone, onPick, onBrowse, onCopy }: {
  context: Context; kindLabel: string; tone: Tone; setTone: (t: Tone) => void;
  onPick: (s: Situation) => void; onBrowse: () => void; onCopy: (text: string) => void;
}) {
  const { tx, lang } = useLang();
  const [message, setMessage] = useState('');
  const [access, setAccess] = useState<Access>(firstAccess);
  const [status, setStatus] = useState<Status>('idle');
  const [written, setWritten] = useState<PastedReply | null>(null);
  const [text, setText] = useState('');
  const [botToken, setBotToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (access !== 'checking') return;
    auth().getSession()
      .then(({ data }) => setAccess(data.session?.user.email_confirmed_at ? 'ready' : 'locked'))
      .catch(() => setAccess('locked'));
  }, [access]);

  const suggestion = suggestCard(message);
  const typed = message.trim().length > 2;

  const write = async () => {
    setStatus('writing');
    try {
      const { data } = await auth().getSession();
      const res = await fetch('/api/reply', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${data.session?.access_token ?? ''}`,
          [BOT_CHECK_HEADER]: botToken ?? '',
        },
        body: JSON.stringify({
          message, tone, lang, owner: context.owner, business: context.business, kind: kindLabel, person: context.person, health: !!context.health,
        }),
      });
      const json = await res.json();
      if (json.ok && typeof json.reply?.reply === 'string') {
        haptic();
        setWritten(json.reply);
        setText(json.reply.reply);
        setStatus('done');
      } else {
        setStatus(json.reason === 'used' || json.reason === 'spent' ? 'limit' : 'fallback');
      }
    } catch {
      setStatus('fallback');
    }
    // A bot-check token works once, so the next call gets a fresh one.
    setBotToken(null);
    setRound((r) => r + 1);
  };

  const pasteAnother = () => {
    setMessage('');
    setWritten(null);
    setText('');
    setStatus('idle');
  };

  const healthNote = context.health && (
    <p className={`p-small ${s.publicNote}`}>
      {tx(
        'Health privacy: replies stay general and never repeat details about someone’s care.',
        'Privacidad de salud: las respuestas son generales y nunca repiten detalles de la atención de alguien.',
      )}
    </p>
  );

  if (status === 'done' && written) {
    const sms = `sms:?&body=${encodeURIComponent(text)}`;
    const mail = `mailto:?subject=${encodeURIComponent(tx('About your message', 'Sobre tu mensaje'))}&body=${encodeURIComponent(text)}`;
    return (
      <>
        <header className="p-page-header">
          <span className="p-eyebrow">{tx('Their message', 'Su mensaje')}</span>
          <h1 className="p-title-m">{tx('Here’s your reply', 'Aquí está tu respuesta')}</h1>
        </header>
        <dl className={s.read}>
          <div><dt>{tx('What they want', 'Lo que quieren')}</dt><dd>{written.wants}</dd></div>
          <div><dt>{tx('How they sound', 'Cómo suenan')}</dt><dd>{written.toneRead}</dd></div>
        </dl>
        <div className={s.card}>
          <textarea
            className={s.message}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={tx('Your reply. Tap to edit.', 'Tu respuesta. Toca para editarla.')}
            rows={Math.max(4, text.split('\n').length + Math.ceil(text.length / 34))}
            spellCheck
          />
          <span className={s.editHint}><Icon name="edit" size={13} />{tx('Written for their message. Tap it to change anything.', 'Escrita para su mensaje. Tócala para cambiar lo que quieras.')}</span>
        </div>
        {healthNote}
        <div className={s.actions}>
          <Button block icon="copy" onClick={() => onCopy(text)}>{tx('Copy', 'Copiar')}</Button>
          <div className={s.sendRow}>
            <a className="p-btn p-btn--secondary" href={sms} onClick={() => haptic()}><Icon name="message" size={19} />{tx('Text it', 'Por mensaje')}</a>
            <a className="p-btn p-btn--secondary" href={mail} onClick={() => haptic()}><Icon name="mail" size={19} />{tx('Email it', 'Por correo')}</a>
          </div>
        </div>
        <div className={s.outs}>
          <Button variant="secondary" small icon="repeat" onClick={pasteAnother}>{tx('Paste another', 'Pegar otro')}</Button>
        </div>
      </>
    );
  }

  return (
    <>
      <header className="p-page-header">
        <h1 className="p-title">{tx('Paste their message', 'Pega su mensaje')}</h1>
        <p className="p-body-2">{tx('Drop in what they sent and get a reply for exactly that.', 'Pega lo que te mandaron y recibe una respuesta justo para eso.')}</p>
      </header>
      <textarea
        className={`p-field ${s.paste}`}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={PASTE_MAX}
        rows={5}
        placeholder={tx('Hi! Any chance you could come Thursday instead? And is it still $80?', '¡Hola! ¿Podrías venir el jueves mejor? ¿Y sigue costando $80?')}
        aria-label={tx('Their message', 'Su mensaje')}
        ref={focusWithoutScroll}
      />
      {healthNote}

      {access === 'ready' && status !== 'limit' && (
        <div className={s.pasteWrite}>
          <Segmented label={tx('Tone', 'Tono')} options={tones()} value={tone} onChange={setTone} />
          <BotCheck onToken={setBotToken} round={round} />
          <Button block icon="pen" disabled={!typed || !botToken || status === 'writing'} onClick={write}>
            {status === 'writing' ? tx('Writing…', 'Escribiendo…') : tx('Write my reply', 'Escribir mi respuesta')}
          </Button>
        </div>
      )}

      {access === 'locked' && (
        <p className={s.unlock}>
          {tx('Want a reply written for their exact message?', '¿Quieres una respuesta escrita para su mensaje exacto?')}{' '}
          <Link href="/portal/sign-in">{tx('Unlock it with your email', 'Desbloquéala con tu correo')}</Link>
        </p>
      )}

      {status === 'limit' && <LimitNote feature="paste" />}

      {typed && (
        <section className="p-section">
          <div className="p-section-head">
            <h2 className="p-section-title">
              {status === 'fallback' ? tx('Couldn’t write this one. Closest card:', 'No se pudo escribir esta. La tarjeta más parecida:') : tx('Closest card', 'La tarjeta más parecida')}
            </h2>
          </div>
          {suggestion ? (
            <div className="p-list">
              <Row title={situationTitle(suggestion, context)} chevron onClick={() => onPick(suggestion)} />
            </div>
          ) : (
            <div className={s.nothing}>
              <p className="p-body-2">{tx('No card lines up with this one yet.', 'Ninguna tarjeta se parece a esta todavía.')}</p>
              <Button variant="secondary" small onClick={onBrowse}>{tx('See the list', 'Ver la lista')}</Button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
