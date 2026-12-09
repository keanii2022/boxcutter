'use client';

// Posts: pick a photo, watch Jack write the caption, drag the card onto a day. Scheduling is the owner's OK.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/portal/Icon';
import { Button, haptic, Sheet, useToast } from '@/components/portal/ui';
import { newId, nowIso, usePortal } from '@/lib/portal/store';
import { tradeOf } from '@/lib/portal/trades';
import type { Activity, PortalState, Post } from '@/lib/portal/types';
import { captionFor, CHANNELS, TONES, type Channel, type Tone } from './captions';
import { DEMO_PHOTOS, PostPhoto } from './DemoPhotos';
import { dayNumber, dayWord, groupPosts, postsForGroup, reducedMotion, shrinkPhoto, stripDays, todayKey, weekdayShort, type PostGroup } from './postLogic';
import { useDragToDay } from './useDragToDay';
import s from './posts.module.css';

interface Composer {
  /** Group id: fresh for a new post, the existing one when editing. */
  id: string;
  photo?: string;
  tone: Tone;
  caption: string;
  channels: Channel[];
}

const THINK_MS = 520;
const CHARS_PER_TICK = 2;
const TICK_MS = 16;
const SWAP_MS = 150;
const DEFAULT_CHANNELS: Channel[] = ['instagram', 'facebook'];

const channelNames = (channels: Channel[]) => {
  const names = channels.map((c) => CHANNELS.find((x) => x.id === c)?.label ?? c);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '';
};
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function Posts() {
  const { state, update } = usePortal();
  const trade = tradeOf(state.user);
  const toast = useToast();
  const groups = useMemo(() => groupPosts(state.desk.posts), [state.desk.posts]);
  const days = stripDays();
  const today = todayKey();

  const [composer, setComposer] = useState<Composer | null>(null);
  /** Characters of the caption shown while it types itself out; null once it's done. */
  const [typed, setTyped] = useState<number | null>(null);
  const [thinking, setThinking] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [run, setRun] = useState(0);

  const fileRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLElement>(null);
  const slotRefs = useRef(new Map<string, HTMLElement>());
  const captionLength = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { captionLength.current = composer?.caption.length ?? 0; }, [composer?.caption]);

  // Jack "thinks" for a beat, then the caption types itself out.
  useEffect(() => {
    if (!run) return;
    let tick: ReturnType<typeof setInterval> | undefined;
    const wait = setTimeout(() => {
      setThinking(false);
      tick = setInterval(() => setTyped((n) => {
        if (n === null) return null;
        if (n + CHARS_PER_TICK < captionLength.current) return n + CHARS_PER_TICK;
        clearInterval(tick);
        return null;
      }), TICK_MS);
    }, THINK_MS);
    return () => { clearTimeout(wait); clearInterval(tick); };
  }, [run]);
  const typing = !!composer && (thinking || typed !== null);

  const igFbConnected = state.connections.filter((c) => (c.account === 'instagram' || c.account === 'facebook') && c.status === 'connected').length;

  /** Brings the post card and the week strip into one view, so the drag target is on screen. Waits out the rise-in. */
  const focusComposer = () => timers.current.push(setTimeout(() => {
    composerRef.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, 480));

  const start = (photo: string) => {
    haptic(10);
    setComposer({ id: newId(), photo, tone: 'warm', caption: captionFor(photo, 'warm', trade), channels: DEFAULT_CHANNELS });
    focusComposer();
    if (reducedMotion()) { setThinking(false); setTyped(null); return; }
    setTyped(0);
    setThinking(true);
    setRun((n) => n + 1);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      start(await shrinkPhoto(file));
    } catch {
      toast('I couldn’t open that photo. Try another?');
    }
  };

  const setTone = (tone: Tone) => {
    if (!composer || composer.tone === tone || typing) return;
    haptic();
    setSwapping(true);
    timers.current.push(setTimeout(() => {
      setComposer((c) => (c ? { ...c, tone, caption: captionFor(c.photo, tone, trade) } : c));
      setSwapping(false);
    }, reducedMotion() ? 0 : SWAP_MS));
  };

  const toggleChannel = (channel: Channel) => {
    haptic();
    setComposer((c) => {
      if (!c) return c;
      const on = c.channels.includes(channel);
      if (on && c.channels.length === 1) return c;
      return { ...c, channels: CHANNELS.map((x) => x.id).filter((x) => (x === channel ? !on : c.channels.includes(x))) };
    });
  };

  /** Changes posts and logs the line in one go, and hands back an Undo that puts both back exactly. */
  const commitPosts = (change: (posts: Post[]) => Post[], line: string, kind: Activity['kind'] = 'booked') => {
    const before = state.desk.posts;
    const activityId = newId();
    update((st) => ({
      ...st,
      desk: { ...st.desk, posts: change(st.desk.posts) },
      activity: [{ id: activityId, at: nowIso(), kind, text: line }, ...st.activity],
    }));
    return () => update((st: PortalState) => ({ ...st, desk: { ...st.desk, posts: before }, activity: st.activity.filter((a) => a.id !== activityId) }));
  };

  const canDrop = (day: string) => !!composer && !typing && day >= today && composer.caption.trim().length > 0;

  const schedule = (day: string) => {
    if (!composer || !canDrop(day)) return;
    const was = composer;
    const fresh = postsForGroup({ id: was.id, photo: was.photo, caption: was.caption.trim(), day, status: 'scheduled' }, was.channels);
    const undo = commitPosts(
      (posts) => [...posts.filter((p) => !p.id.startsWith(`${was.id}~`)), ...fresh],
      `Scheduled a post for ${dayWord(day)} on ${channelNames(was.channels)}`,
    );
    haptic(24);
    setFreshId(was.id);
    setComposer(null);
    toast(`Scheduled for ${dayWord(day)}`, { label: 'Undo', run: () => { undo(); setComposer(was); setTyped(null); } });
  };

  const { ghost: ghostRef, ...drag } = useDragToDay({ source: cardRef, slots: slotRefs, canDrop, onDrop: schedule });

  const setGroupStatus = (group: PostGroup, status: Post['status'], line: string, done: string) => {
    const undo = commitPosts((posts) => posts.map((p) => (p.id.startsWith(`${group.id}~`) ? { ...p, status } : p)), line);
    haptic(18);
    setFreshId(group.id);
    setOpenId(null);
    toast(done, { label: 'Undo', run: undo });
  };

  const edit = (group: PostGroup) => {
    haptic();
    setOpenId(null);
    setComposer({ id: group.id, photo: group.photo, tone: 'warm', caption: group.caption, channels: group.channels });
    setThinking(false);
    setTyped(null);
    focusComposer();
  };

  const approve = (group: PostGroup) => {
    if (group.day < today) { edit(group); return; }
    setGroupStatus(group, 'scheduled', `Scheduled Jack’s post for ${dayWord(group.day)}`, `Scheduled for ${dayWord(group.day)}`);
  };

  const pullBack = (group: PostGroup) =>
    setGroupStatus(group, 'draft', `Pulled back the ${dayWord(group.day)} post`, 'Pulled back. It’s in drafts.');

  const drafts = groups.filter((g) => g.status === 'draft' && g.id !== composer?.id);
  const open = groups.find((g) => g.id === openId) ?? null;
  const upcoming = groups.filter((g) => g.status === 'scheduled' && g.day >= today).length;
  const armed = !!composer && !typing;

  return (
    <main className={`p-screen ${s.screen}`}>
      <Link href="/portal/desk" className="p-back" onClick={() => haptic()}>
        <Icon name="arrowLeft" size={18} />Desk
      </Link>

      <header className="p-page-header">
        <span className="p-eyebrow">Posts</span>
        <h1 className="p-title">This week</h1>
        <p className={s.sub}>{upcoming ? `${upcoming} scheduled. ` : ''}Pick a photo, I’ll write the words.</p>
      </header>

      {igFbConnected < 2 && (
        <p className={s.connectLine}>
          I’ll hold posts until Instagram and Facebook are connected. <Link href="/portal/connect">Connect</Link>
        </p>
      )}


      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />

      {!composer ? (
        <section className={s.roll} aria-label="Pick a photo">
          <button type="button" className={s.addPhoto} onClick={() => { haptic(); fileRef.current?.click(); }}>
            <span className={s.addIcon}><Icon name="plus" size={26} stroke={2} /></span>
            <span className={s.addText}>
              <span className={s.addTitle}>Add a photo</span>
              <span className={s.addSub}>From your camera roll</span>
            </span>
          </button>
          <p className={s.rollLabel}>Or try one of these</p>
          <div className={s.rollGrid}>
            {DEMO_PHOTOS[trade].map((p, i) => (
              <button key={p.key} type="button" className={s.rollTile} style={{ animationDelay: `${80 + i * 50}ms` }} aria-label={p.label} onClick={() => start(p.key)}>
                <PostPhoto photo={p.key} />
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section ref={composerRef} className={s.composer} key={composer.id} aria-label="New post">
          <div ref={cardRef} className={s.photoWrap} data-lifted={drag.dragging} {...drag.handlers}>
            <PostPhoto photo={composer.photo} alt="Your photo" />
            {armed && <span className={s.grabHint}>Hold and drag to a day</span>}
          </div>
          <button type="button" className={s.clear} aria-label="Start over" onClick={() => { haptic(); setComposer(null); }}>
            <Icon name="x" size={18} />
          </button>

          <div className={s.captionBox} data-swapping={swapping}>
            {thinking ? (
              <p className={s.thinking} aria-live="polite"><span className={s.dots}><i /><i /><i /></span>Writing a caption</p>
            ) : typed !== null ? (
              <p className={s.captionText} aria-hidden="true">{composer.caption.slice(0, typed)}<span className={s.caret} /></p>
            ) : (
              <textarea
                className={s.captionText}
                aria-label="Caption"
                value={composer.caption}
                rows={3}
                ref={(el) => { if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } }}
                onChange={(e) => setComposer((c) => (c ? { ...c, caption: e.target.value } : c))}
              />
            )}
          </div>

          <div className={s.controls} data-ready={!typing}>
            <div className={s.chipRow} role="group" aria-label="Tone">
              {TONES.map((t) => (
                <button key={t.id} type="button" className="p-chip" aria-pressed={composer.tone === t.id} disabled={typing} onClick={() => setTone(t.id)}>{t.label}</button>
              ))}
            </div>
            <div className={s.chipRow} role="group" aria-label="Post to">
              {CHANNELS.map((c) => {
                const on = composer.channels.includes(c.id);
                return (
                  <button key={c.id} type="button" className={s.channel} aria-pressed={on} onClick={() => toggleChannel(c.id)}>
                    <span className={s.channelTick}>{on && <Icon name="check" size={12} stroke={2.6} />}</span>{c.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className={s.week} aria-label="This week">
        <div className={s.weekHead}>
          <h2 className={s.weekTitle}>{armed ? 'Drop it on a day' : 'The week'}</h2>
          {armed && <span className={s.weekHint}>or tap one</span>}
        </div>
        <div className={s.strip} data-armed={armed}>
          {days.map((day) => {
            const dayGroups = groups.filter((g) => g.day === day && g.status !== 'draft' && g.id !== composer?.id);
            const droppable = canDrop(day);
            return (
              <div
                key={day}
                ref={(el) => { if (el) slotRefs.current.set(day, el); else slotRefs.current.delete(day); }}
                className={s.slot}
                data-past={day < today}
                data-today={day === today}
                data-over={drag.over === day}
                data-droppable={droppable}
              >
                {droppable && <button type="button" className={s.slotHit} aria-label={`Schedule for ${dayWord(day)}`} onClick={() => schedule(day)} />}
                <span className={s.slotDay}>{day === today ? 'Today' : weekdayShort(day)}</span>
                <span className={s.slotNum}>{dayNumber(day)}</span>
                <div className={s.thumbs}>
                  {dayGroups.slice(0, 2).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      className={s.thumb}
                      data-status={g.status}
                      data-fresh={g.id === freshId}
                      aria-label={`${g.status === 'posted' ? 'Posted' : 'Scheduled'} ${dayWord(day)}: ${g.caption.slice(0, 40)}`}
                      onClick={() => { haptic(); setOpenId(g.id); }}
                    >
                      <PostPhoto photo={g.photo} />
                      {g.status === 'posted' && <span className={s.thumbTick}><Icon name="check" size={9} stroke={3} /></span>}
                    </button>
                  ))}
                  {dayGroups.length > 2 && <span className={s.more}>+{dayGroups.length - 2}</span>}
                </div>
              </div>
            );
          })}
        </div>
        <p className={s.legend}><i data-k="posted" />Posted<i data-k="scheduled" />Scheduled</p>
      </section>

      {drafts.length > 0 && (
        <section className={s.drafts} aria-label="Waiting for your yes">
          <h2 className={s.weekTitle}>Waiting for your yes</h2>
          {drafts.map((g) => (
            <article key={g.id} className={s.draft}>
              <PostPhoto photo={g.photo} className={s.draftPhoto} />
              <div className={s.draftMain}>
                <span className={s.draftKicker}><Icon name="sparkle" size={14} />I made one for {dayWord(g.day)}</span>
                <p className={s.draftCaption}>{g.caption}</p>
              </div>
              <div className={s.draftActions}>
                <Button small onClick={() => approve(g)}>{g.day < today ? 'Pick a day' : `Schedule for ${weekdayShort(g.day)}`}</Button>
                <Button small variant="ghost" onClick={() => edit(g)}>Change it</Button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* Portaled out of the screen: its entrance transform would otherwise trap position: fixed. */}
      {createPortal(
        <div ref={ghostRef} className={s.ghost} data-on={drag.dragging} aria-hidden="true">
          {composer && (
            <>
              <PostPhoto photo={composer.photo} className={s.ghostPhoto} />
              <p className={s.ghostCaption}>{composer.caption}</p>
            </>
          )}
        </div>,
        document.querySelector('.p-app') ?? document.body,
      )}

      <Sheet open={!!open} onClose={() => setOpenId(null)} label="Post">
        {open && (
          <div className={s.sheetBody}>
            <PostPhoto photo={open.photo} className={s.sheetPhoto} alt="Post photo" />
            <div className={s.sheetMeta}>
              <span className={`p-badge${open.status === 'posted' ? ' p-badge--green' : ''}`}>{open.status === 'posted' ? 'Posted' : open.status === 'scheduled' ? 'Scheduled' : 'Draft'}</span>
              <span className="p-small">{capitalize(dayWord(open.day))} on {channelNames(open.channels)}</span>
            </div>
            <p className={s.sheetCaption}>{open.caption}</p>
            {open.status === 'scheduled' && (
              <div className={s.sheetActions}>
                <Button block variant="secondary" icon="edit" onClick={() => edit(open)}>Edit</Button>
                <Button block variant="ghost" icon="undo" onClick={() => pullBack(open)}>Pull it back</Button>
              </div>
            )}
            {open.status === 'posted' && <p className="p-small">It’s live. I’ll tell you how it does.</p>}
          </div>
        )}
      </Sheet>
    </main>
  );
}
