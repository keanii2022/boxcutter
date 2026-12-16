'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import type { ChatMessage } from '@/lib/portal/types';
import { Button, haptic } from '../ui';
import { Icon } from '../Icon';
import { SupportSheet } from '../support/SupportSheet';
import { Bubble } from './Bubble';
import { Composer } from './Composer';
import { uiSfx } from '../desk/shelf/sfx';
import { DAILY_LIMIT, jackReply, quickReplies, typingMs, type JackReply, type Pending } from './mockJack';
import { askRealJack, realQuickReplies } from './realJack';
import { both, localeOf, tr, useLang } from '@/lib/portal/lang';
import styles from './Chat.module.css';

/** A time line goes in when the chat goes quiet this long. */
const QUIET_GAP_MS = 15 * 60_000;
/** Bubbles this close together from the same sender stack as one group. */
const GROUP_GAP_MS = 3 * 60_000;
const BOTTOM_SLACK_PX = 80;

// Tapping a chip or the pill mid-typing shouldn't drop the keyboard (and shift the layout under the finger).
const keepKeyboard = (e: React.PointerEvent) => e.preventDefault();

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function separatorLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const locale = localeOf();
  const time = d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  if (sameDay(d, now)) return `${tr('Today', 'Hoy')} ${time}`;
  if (sameDay(d, new Date(now.getTime() - 86_400_000))) return `${tr('Yesterday', 'Ayer')} ${time}`;
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return `${d.toLocaleDateString(locale, { weekday: 'long' })} ${time}`;
  return `${d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })} ${time}`;
}

function layout(chat: ChatMessage[]) {
  const t = (m: ChatMessage) => new Date(m.at).getTime();
  const breaks = (a: ChatMessage, b: ChatMessage) => t(b) - t(a) > QUIET_GAP_MS || !sameDay(new Date(a.at), new Date(b.at));
  const joins = (a: ChatMessage, b: ChatMessage) => a.from === b.from && !breaks(a, b) && t(b) - t(a) <= GROUP_GAP_MS;
  return chat.map((m, i) => {
    const prev = chat[i - 1];
    const next = chat[i + 1];
    return {
      message: m,
      separator: !prev || breaks(prev, m) ? separatorLabel(m.at) : null,
      first: !prev || !joins(prev, m),
      last: !next || !joins(m, next),
    };
  });
}

function sentToday(chat: ChatMessage[]) {
  const now = new Date();
  return chat.filter((m) => m.from === 'you' && sameDay(new Date(m.at), now)).length;
}

export function Chat() {
  const { state, update, setPaused } = usePortal();
  const { tx } = useLang();
  const [pending, setPending] = useState<Pending>(null);
  const [typing, setTyping] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [readUpTo, setReadUpTo] = useState(state.chat.length);
  const [focused, setFocused] = useState(false);
  const [keyboard, setKeyboard] = useState(0);
  const [coarse] = useState(() => matchMedia('(pointer: coarse)').matches);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  // Messages already there when the screen opened sit still; only new ones spring in.
  const [initialIds] = useState(() => new Set(state.chat.map((m) => m.id)));

  const scrollerRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const stateRef = useRef(state);
  const pendingRef = useRef<Pending>(null);
  const queue = useRef<string[]>([]);
  const inFlight = useRef<{ reply: JackReply; timer: ReturnType<typeof setTimeout> } | null>(null);
  const asking = useRef(false);
  // The sample business has the scripted Jack; a real owner (only here with a live account, see access.ts) has the real one.
  const real = !state.demo;
  const realRef = useRef(real);
  useEffect(() => { realRef.current = real; }, [real]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { stateRef.current = state; }, [state]);

  const left = Math.max(0, DAILY_LIMIT - sentToday(state.chat));
  // `left` is a render behind a fast double-send; this counts each send the moment it happens.
  const sendsLeft = useRef(left);
  useEffect(() => { sendsLeft.current = left; }, [left]);
  // The composer can unmount while focused (daily limit hit), and unmounting never fires blur.
  const hideTabs = focused && coarse && left > 0;

  const deliver = useCallback((reply: JackReply) => {
    update((s) => ({ ...s, chat: [...s.chat, { id: newId(), from: 'jack', text: reply.text, at: nowIso() }] }));
    if (reply.effect?.kind === 'set-paused') setPaused(reply.effect.paused);
    if (reply.effect?.kind === 'add-draft') {
      const { draft } = reply.effect;
      update((s) => ({
        ...s,
        drafts: [draft, ...s.drafts],
        activity: [{ id: newId(), at: nowIso(), kind: 'drafted', text: both('Drafted a post you asked for in chat', 'Escribió el borrador de una publicación que pediste en el chat') }, ...s.activity],
      }));
    }
    pendingRef.current = reply.pending;
  }, [update, setPaused]);
  // setPaused is a new function on every store change; timers and the unmount flush read the latest one.
  const deliverRef = useRef(deliver);
  useEffect(() => { deliverRef.current = deliver; }, [deliver]);

  // One reply at a time, in order, each after its own typing pause.
  const pump = useCallback(() => {
    const next = () => {
      if (inFlight.current || asking.current || queue.current.length === 0) return;
      const input = queue.current.shift()!;
      if (realRef.current) {
        asking.current = true;
        setTyping(true);
        askRealJack(input, stateRef.current.chat, stateRef.current).then((reply) => {
          asking.current = false;
          uiSfx.received();
          deliverRef.current({ text: reply, pending: null });
          setTyping(queue.current.length > 0);
          if (queue.current.length > 0) setTimeout(next, 250);
        });
        return;
      }
      const reply = jackReply(input, stateRef.current, pendingRef.current);
      setTyping(true);
      const timer = setTimeout(() => {
        inFlight.current = null;
        uiSfx.received();
        deliverRef.current(reply);
        setPending(reply.pending);
        setTyping(queue.current.length > 0);
        // A beat before the next one so the store has re-rendered with this reply's changes.
        if (queue.current.length > 0) setTimeout(next, 250);
      }, typingMs(reply.text));
      inFlight.current = { reply, timer };
    };
    next();
  }, []);

  // Leaving or reloading mid-reply still lands Jack's answer instead of dropping it.
  useEffect(() => {
    const flush = () => {
      if (!inFlight.current) return;
      clearTimeout(inFlight.current.timer);
      deliverRef.current(inFlight.current.reply);
      inFlight.current = null;
    };
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);

  const say = (text: string) => {
    if (sendsLeft.current <= 0) return;
    sendsLeft.current -= 1;
    uiSfx.sent();
    update((s) => ({ ...s, chat: [...s.chat, { id: newId(), from: 'you', text, at: nowIso() }] }));
    queue.current.push(text);
    pump();
  };

  // ---------- Scrolling ----------
  const scrollToEnd = (smooth: boolean) => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !reduced ? 'smooth' : 'auto' });
  };

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_SLACK_PX;
    atBottomRef.current = bottom;
    setAtBottom(bottom);
    if (bottom) setReadUpTo(stateRef.current.chat.length);
  };

  const opened = useRef(false);
  const lastFrom = state.chat[state.chat.length - 1]?.from;
  useLayoutEffect(() => {
    if (!opened.current) {
      opened.current = true;
      scrollToEnd(false);
      return;
    }
    // Follow along unless they scrolled up to read; their own sends always bring them down.
    if (atBottomRef.current || lastFrom === 'you') scrollToEnd(true);
  }, [state.chat.length, typing, lastFrom]);

  // Composer growing or the keyboard opening shrinks the list; stay pinned to the newest if they were.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => { if (atBottomRef.current) el.scrollTop = el.scrollHeight; });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const unread = !atBottom && state.chat.slice(readUpTo).some((m) => m.from === 'jack');

  // ---------- Keyboard + tab bar ----------
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // iOS keeps the layout viewport full height under the keyboard; the visual viewport is what's left.
    const measure = () => setKeyboard(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener('resize', measure);
    vv.addEventListener('scroll', measure);
    return () => { vv.removeEventListener('resize', measure); vv.removeEventListener('scroll', measure); };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add(styles.chatOpen);
    return () => html.classList.remove(styles.chatOpen, styles.tabsAway);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle(styles.tabsAway, hideTabs);
  }, [hideTabs]);

  const onCopied = (ok: boolean) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text: ok ? tr('Copied', 'Copiado') : tr('Couldn’t copy', 'No se pudo copiar') });
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const chips = real ? realQuickReplies(tx) : quickReplies(state, pending);

  return (
    <main
      className={styles.root}
      data-typing={hideTabs || undefined}
      style={{ '--chat-keyboard': `${keyboard}px` } as React.CSSProperties}
    >
      <div className={styles.head}>
        <span className={styles.avatar} aria-hidden="true"><Icon name="box" size={17} stroke={2} /></span>
        <div className={styles.headText}>
          <h1 className={styles.name}>Jack</h1>
          <span className={styles.status} data-paused={state.paused}>
            {state.paused ? tx('Paused', 'En pausa') : tx('Usually replies right away', 'Suele responder al momento')}
          </span>
        </div>
      </div>

      <div ref={scrollerRef} className={styles.scroller} data-chat-scroller onScroll={onScroll} role="log" aria-live="polite" aria-label={tx('Conversation with Jack', 'Conversación con Jack')}>
        <div className={styles.thread}>
          {state.chat.length === 0 && (
            <p className={styles.empty}>{real
              ? tx('Ask me what needs you, who wrote in, or to draft a reply. Nothing goes out without your OK.', 'Pregúntame qué te toca, quién escribió, o pídeme un borrador. No sale nada sin tu OK.')
              : tx(`Ask me anything about ${state.user?.business ?? 'your business'}. I’m here all day.`, `Pregúntame lo que quieras sobre ${state.user?.business ?? 'tu negocio'}. Estoy aquí todo el día.`)}</p>
          )}
          {layout(state.chat).map(({ message, separator, first, last }) => (
            <div key={message.id} className={styles.item} data-first={first || undefined}>
              {separator && <div className={styles.separator}>{separator}</div>}
              <Bubble message={message} last={last} fresh={!initialIds.has(message.id)} onCopied={onCopied} />
            </div>
          ))}
          {typing && (
            <div className={styles.item} data-first>
              <div className={styles.typing} role="status" aria-label={tx('Jack is typing', 'Jack está escribiendo')}>
                <span /><span /><span />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={styles.footer}>
        {unread && (
          <button type="button" className={styles.newPill} onPointerDown={keepKeyboard} onClick={() => { haptic(); scrollToEnd(true); }}>
            <Icon name="chevronDown" size={15} stroke={2.2} />
            {tx('New message', 'Mensaje nuevo')}
          </button>
        )}
        {toast && <div key={toast.id} className={styles.toast} role="status">{toast.text}</div>}

        {left > 0 ? (
          <>
            <div className={styles.chips} role="group" aria-label={tx('Quick replies', 'Respuestas rápidas')}>
              {chips.map((chip) => (
                <button key={chip} type="button" className="p-chip" disabled={typing} onPointerDown={keepKeyboard} onClick={() => { haptic(); say(chip); }}>
                  {chip}
                </button>
              ))}
            </div>
            {left <= 5 && <p className={styles.limit}>{tx(`${left} ${left === 1 ? 'message' : 'messages'} left today`, left === 1 ? 'Te queda 1 mensaje hoy' : `Te quedan ${left} mensajes hoy`)}</p>}
            <Composer onSend={say} onFocusChange={setFocused} />
          </>
        ) : (
          <div className={styles.limitCard}>
            <p><strong>{tx(`That’s today’s ${DAILY_LIMIT} messages.`, `Esos son los ${DAILY_LIMIT} mensajes de hoy.`)}</strong> {tx('We can pick this up tomorrow morning when it resets.', 'Seguimos mañana en la mañana, cuando se reinicie.')}</p>
            <Button variant="secondary" small icon="lifebuoy" onClick={() => setHelpOpen(true)}>{tx('Something urgent? Get help', '¿Algo urgente? Pide ayuda')}</Button>
          </div>
        )}
      </div>

      <SupportSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
    </main>
  );
}
