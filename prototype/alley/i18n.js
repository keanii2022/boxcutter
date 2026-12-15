// English or Spanish for the whole page. Tagged elements (data-t, data-t-attr) keep their English in
// the HTML; everything else comes from strings.js. Switching language is a little show: every line
// on screen scrambles, its letters shuffling and settling left to right into the other language,
// then gives a small pop. Off-screen and hidden text just swaps.
import { STRINGS } from './strings.js';

const SCRAMBLE_MS = 620;
const PER_CHAR_MS = 5;
const MAX_SCRAMBLE_MS = 1100;
// Lines further down the screen start a beat later, so the change sweeps down the page.
const MAX_STAGGER_MS = 260;
// Random letters change this often; every frame is a blur, slower reads as letters being swapped.
const SHUFFLE_EVERY_MS = 55;
const ACCENTED = 'áéíóúñ';

const pageEnglish = {};
const listeners = new Set();
const jobs = new Set();
let jobFrame = 0;
// Declared before startingLang() runs: a const read before its line throws, and the try below hid that.
const STORAGE_KEY = 'bc-lang';
let lang = startingLang();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ?lang= wins, then the visitor's own pick from the button, then the phone's first language
// (Keani 2026-12-14: Spanish phones open in Spanish). Shares its key with the portal's switch.
function startingLang() {
  const asked = new URLSearchParams(location.search).get('lang');
  if (asked === 'es' || asked === 'en') return asked;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {}
  return navigator.languages?.[0]?.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export const currentLang = () => lang;

// A line in the current language (or `forLang`); entries that are functions take `vars`. A key with
// no entry comes back as itself, so free text (a live reply's chips) passes straight through.
export function t(key, vars = {}, forLang = lang) {
  const value = STRINGS[forLang]?.[key] ?? STRINGS.en[key] ?? pageEnglish[key] ?? key;
  return typeof value === 'function' ? value(vars) : value;
}

export function onLangChange(listener) {
  listeners.add(listener);
}

// Set an element's text: scrambled into place when it's on screen, swapped when it isn't.
export function retext(element, text, delay = 0) {
  if (!element || element.textContent === text) return;
  if (reducedMotion || !onScreen(element)) {
    cancelJob(element);
    element.textContent = text;
    return;
  }
  scramble(element, text, delay);
}

function onScreen(element) {
  if (!element.isConnected || element.closest('[hidden]')) return false;
  const box = element.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return false;
  if (box.bottom < 0 || box.top > window.innerHeight || box.right < 0 || box.left > window.innerWidth) return false;
  return getComputedStyle(element).visibility !== 'hidden';
}

// How far down the screen an element sits, as a delay for the sweep.
export function staggerFor(element) {
  const top = element.getBoundingClientRect().top;
  return Math.max(0, Math.min(1, top / window.innerHeight)) * MAX_STAGGER_MS;
}

function scramble(element, to, delay) {
  cancelJob(element);
  const from = element.textContent;
  // The shuffled letters come from both lines, so it reads as the same letters rearranging.
  const letters = [...new Set((from + to).replace(/[^\p{L}]/gu, '').toLowerCase())].join('') || 'abcdefghijklmnopqrstuvwxyz';
  const pool = letters + ACCENTED;
  const duration = Math.min(MAX_SCRAMBLE_MS, SCRAMBLE_MS + to.length * PER_CHAR_MS);
  const jitter = Array.from({ length: Math.max(from.length, to.length) }, () => Math.random());
  const job = { element, from, to, pool, jitter, start: performance.now() + delay, duration, shown: '', lastShuffle: 0 };
  jobs.add(job);
  element.classList.add('lang-scrambling');
  if (!jobFrame) jobFrame = requestAnimationFrame(runJobs);
}

function cancelJob(element) {
  for (const job of jobs) {
    if (job.element === element) {
      jobs.delete(job);
      element.classList.remove('lang-scrambling');
    }
  }
}

function runJobs(now) {
  jobFrame = 0;
  for (const job of jobs) {
    const progress = (now - job.start) / job.duration;
    if (progress < 0) continue;
    if (progress >= 1) {
      finish(job);
      continue;
    }
    if (now - job.lastShuffle < SHUFFLE_EVERY_MS) continue;
    job.lastShuffle = now;
    const { from, to } = job;
    // The line grows or shrinks toward its new length in the first part of the run.
    const length = Math.round(from.length + (to.length - from.length) * Math.min(1, progress * 1.6));
    let text = '';
    for (let i = 0; i < length; i++) {
      const settlesAt = 0.3 + 0.6 * (i / Math.max(1, length)) + job.jitter[i % job.jitter.length] * 0.1;
      const target = to[i] ?? '';
      if (progress >= settlesAt) text += target;
      else if (target === ' ' || /[\s\d$.,·—–/:+?¿!¡()]/.test(target)) text += target || ' ';
      else {
        const letter = job.pool[Math.floor(Math.random() * job.pool.length)];
        text += target && target === target.toUpperCase() && target !== target.toLowerCase() ? letter.toUpperCase() : letter;
      }
    }
    job.element.textContent = text;
  }
  if (jobs.size) jobFrame = requestAnimationFrame(runJobs);
}

function finish(job) {
  jobs.delete(job);
  const { element } = job;
  element.textContent = job.to;
  element.classList.remove('lang-scrambling');
  element.classList.remove('lang-pop');
  void element.offsetWidth;
  element.classList.add('lang-pop');
  element.addEventListener('animationend', () => element.classList.remove('lang-pop'), { once: true });
}

// --- The page's own tagged text.
function tagged() {
  return [...document.querySelectorAll('[data-t]')];
}

function attributeTags(element) {
  return element.dataset.tAttr.split(',').map((pair) => pair.split(':').map((part) => part.trim()));
}

function readPageEnglish() {
  for (const element of tagged()) pageEnglish[element.dataset.t] = element.textContent;
  for (const element of document.querySelectorAll('[data-t-attr]')) {
    for (const [attribute, key] of attributeTags(element)) pageEnglish[key] = element.getAttribute(attribute) ?? '';
  }
}

function applyPage(animate) {
  for (const element of tagged()) {
    const text = t(element.dataset.t);
    if (animate) retext(element, text, staggerFor(element));
    else element.textContent = text;
  }
  for (const element of document.querySelectorAll('[data-t-attr]')) {
    for (const [attribute, key] of attributeTags(element)) element.setAttribute(attribute, t(key));
  }
}

// Links into the portal and the free tools carry the language, so the app opens in the one the
// visitor picked here.
function carryLangToApp() {
  for (const link of document.querySelectorAll('a[href^="/portal"], a[href^="/tools"]')) {
    const url = new URL(link.getAttribute('href'), location.origin);
    url.searchParams.set('lang', lang);
    link.setAttribute('href', url.pathname + url.search + url.hash);
  }
}

export function setLang(next) {
  if (next === lang || !STRINGS[next]) return;
  lang = next;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch {}
  document.documentElement.lang = lang;
  applyPage(true);
  carryLangToApp();
  for (const listener of listeners) listener(lang);
  window.bcTrack?.('language', lang);
}

// Reads the English off the page, switches to Spanish right away for ?lang=es, and adds the button
// that flips between them.
export function startLanguage() {
  readPageEnglish();
  document.documentElement.lang = lang;
  if (lang !== 'en') applyPage(false);
  carryLangToApp();
  const button = document.createElement('button');
  button.id = 'lang';
  button.type = 'button';
  const label = () => {
    button.setAttribute('lang', lang === 'en' ? 'es' : 'en');
    button.setAttribute('aria-label', lang === 'en' ? 'Ver en español' : 'View in English');
  };
  button.textContent = t('lang.button');
  label();
  button.addEventListener('click', () => {
    setLang(lang === 'en' ? 'es' : 'en');
    label();
    retext(button, t('lang.button'));
  });
  document.body.append(button);
  // The client login link sits just left of this button, whose width changes with its label.
  new ResizeObserver(() => document.documentElement.style.setProperty('--lang-w', `${button.offsetWidth}px`)).observe(button);
}
