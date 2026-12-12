'use client';

// Press and hold to talk: live transcript from the browser's speech recognition, and a volume level from
// the mic (Web Audio) written straight onto the ring element as --level, so no React render per frame.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { localeOf, tr } from '@/lib/portal/lang';
import { markSfxStale } from '../shelf/sfx';

interface SpeechResultList { length: number; [i: number]: { 0: { transcript: string } } }
interface Recognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: SpeechResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognizerClass = new () => Recognizer;

const recognizerClass = (): RecognizerClass | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognizerClass; webkitSpeechRecognition?: RecognizerClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Shorter than this with nothing heard counts as a tap, not a hold. */
const TAP_MS = 350;

export type TalkStatus = 'idle' | 'listening' | 'unsupported' | 'denied';

export function useHoldToTalk(ringRef: RefObject<HTMLElement | null>, onDone: (text: string) => void) {
  const [status, setStatus] = useState<TalkStatus>(() => (recognizerClass() ? 'idle' : 'unsupported'));
  const [transcript, setTranscript] = useState('');
  const [hint, setHint] = useState('');

  const rec = useRef<Recognizer | null>(null);
  const text = useRef('');
  const startedAt = useRef(0);
  const failed = useRef(false);
  const audio = useRef<{ stream?: MediaStream; ctx?: AudioContext; raf?: number; stopped: boolean } | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  const stopMeter = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    a.stopped = true;
    if (a.raf) cancelAnimationFrame(a.raf);
    a.stream?.getTracks().forEach((t) => t.stop());
    a.ctx?.close().catch(() => {});
    audio.current = null;
    // On iPhone the mic switches the audio session to record mode and can leave sound on the earpiece or muted.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'auto';
    markSfxStale();
    ringRef.current?.style.setProperty('--level', '0');
  }, [ringRef]);

  const startMeter = useCallback(() => {
    // Made here, inside the press, because Safari starts an AudioContext made later as suspended.
    const ctx = new AudioContext();
    ctx.resume().catch(() => {});
    const a: NonNullable<typeof audio.current> = { stopped: false, ctx };
    audio.current = a;
    navigator.mediaDevices?.getUserMedia({ audio: true }).then((stream) => {
      if (a.stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      let level = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const s of samples) sum += ((s - 128) / 128) ** 2;
        // RMS of normal speech sits around 0.02-0.2; scale it into 0-1 and ease so the ring breathes, not flickers.
        level += (Math.min(1, Math.sqrt(sum / samples.length) * 6) - level) * 0.25;
        ringRef.current?.style.setProperty('--level', level.toFixed(3));
        a.raf = requestAnimationFrame(tick);
      };
      a.stream = stream;
      tick();
    }).catch(() => {
      // No meter (mic busy or blocked here); the ring falls back to a steady CSS pulse.
    });
  }, [ringRef]);

  const start = useCallback(() => {
    const Rec = recognizerClass();
    if (!Rec || rec.current) return;
    failed.current = false;
    text.current = '';
    startedAt.current = Date.now();
    setTranscript('');
    setHint('');

    const r = new Rec();
    r.lang = localeOf();
    r.interimResults = true;
    r.continuous = true;
    r.onresult = (e) => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      text.current = said.trim();
      setTranscript(text.current);
    };
    r.onerror = (e) => {
      if (e.error === 'aborted') return;
      failed.current = true;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setStatus('denied');
      } else if (e.error === 'no-speech') {
        setHint(tr('I didn’t catch anything. Hold and try again.', 'No escuché nada. Mantén presionado y prueba otra vez.'));
      } else {
        setHint(tr('Voice isn’t working here right now. Type it below.', 'La voz no funciona aquí ahora. Escríbelo abajo.'));
      }
    };
    r.onend = () => {
      rec.current = null;
      stopMeter();
      setStatus((s) => (s === 'listening' ? 'idle' : s));
      if (failed.current) return;
      if (text.current) onDoneRef.current(text.current);
      else setHint(tr('I didn’t catch anything. Hold and try again.', 'No escuché nada. Mantén presionado y prueba otra vez.'));
    };
    rec.current = r;
    setStatus('listening');
    try {
      r.start();
    } catch {
      rec.current = null;
      setStatus('idle');
      setHint(tr('Voice isn’t working here right now. Type it below.', 'La voz no funciona aquí ahora. Escríbelo abajo.'));
      return;
    }
    startMeter();
  }, [startMeter, stopMeter]);

  const stop = useCallback(() => {
    const r = rec.current;
    if (!r) return;
    if (Date.now() - startedAt.current < TAP_MS && !text.current) {
      failed.current = true;
      r.abort();
      setHint(tr('Hold the button while you talk.', 'Mantén presionado el botón mientras hablas.'));
      return;
    }
    // stop() (not abort) lets the last words come in before onend.
    r.stop();
  }, []);

  useEffect(() => () => { rec.current?.abort(); stopMeter(); }, [stopMeter]);

  return { status, transcript, setTranscript, hint, start, stop };
}
