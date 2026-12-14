// The way in: a dark opening with finished tasks drifting in it, a welcome line, and the box glowing
// far off. The tap that opens it is also the tap browsers need before they allow sound, so the sound
// comes in with the dive instead of waiting for some later tap. Shows on every load of the landing.
import { t, onLangChange, retext, staggerFor } from './i18n.js';

// Where the tasks drift, as fractions of the screen, kept clear of the welcome line and the box.
const FLOATY_SPOTS = [
  [0.26, 0.33], [0.74, 0.37], [0.2, 0.52], [0.8, 0.5], [0.3, 0.66],
  [0.72, 0.64], [0.5, 0.73], [0.26, 0.8],
];
// Gap kept between a task and the screen's side, with room for its drift, so none gets cut off.
const FLOATY_EDGE_PX = 30;
// Testers waited on a blank screen not knowing to tap, so the hint shows as soon as the line lands.
const HINT_AFTER_MS = 1600;
// Long enough for the language scramble (and its sweep down the screen) to finish.
const LANG_SETTLE_MS = 1700;
const DIVE_MS = 2800;
// The landing's own text comes back once the dive is most of the way in.
const LANDING_BACK_AT = 0.62;
const LANDING = ['#intro', '#yours-line', '#yours', '#else-link', '#cue', '#portal-link', '#sound', '#now-playing'];
const DIVE_EASE = 'cubic-bezier(0.7, 0, 0.12, 1)';

export function createEntry({ canvas, skip, reducedMotion, onEnter }) {
  const veil = document.getElementById('entry');
  const state = { open: !skip };
  if (skip) {
    veil.remove();
    canvas.classList.remove('entry-far');
    return state;
  }
  document.body.classList.add('entering');
  const title = veil.querySelector('.entry-title');
  writeText();
  placeFloaties(veil.querySelector('.entry-floaties'), t('entry.tasks'));
  // Same scramble as the rest of the site: the welcome line, the hint and every task shuffle into
  // the other language, sweeping down the screen.
  onLangChange(() => {
    if (!state.open || veil.classList.contains('diving')) return;
    const hint = veil.querySelector('.entry-hint');
    retext(title, t('entry.title'), staggerFor(title));
    retext(hint, t('entry.hint'), staggerFor(hint));
    veil.setAttribute('aria-label', t('entry.hint'));
    const tasks = t('entry.tasks');
    veil.querySelectorAll('.floaty').forEach((floaty, index) => {
      const label = floaty.querySelector('.floaty-text');
      retext(label, tasks[index % tasks.length], staggerFor(floaty));
    });
    // The tasks change width as they change language; keep them on screen once they've settled.
    setTimeout(() => veil.querySelectorAll('.floaty').forEach(keepOnScreen), LANG_SETTLE_MS);
  });
  const hintTimer = setTimeout(() => veil.classList.add('hinted'), HINT_AFTER_MS);
  veil.focus({ preventScroll: true });

  veil.addEventListener('click', () => enter());
  veil.addEventListener('keydown', (event) => {
    if (['Enter', ' ', 'ArrowDown', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      enter();
    }
  });
  // The wheel can't unlock sound, so entering on it dove in silent and the sound burst in on a later
  // tap. It points at the tap instead.
  veil.addEventListener('wheel', (event) => {
    event.preventDefault();
    veil.classList.add('hinted');
  }, { passive: false });
  // Holding the page still keeps iOS from scrolling it, but it also cancels the click after a finger
  // drifts, so the lift itself enters. Lifting a finger counts as a gesture, so sound still comes in.
  veil.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
  veil.addEventListener('touchend', () => enter());

  function enter() {
    if (!state.open || veil.classList.contains('diving')) return;
    clearTimeout(hintTimer);
    veil.classList.add('diving');
    onEnter?.();
    if (reducedMotion) return fadeIn();

    for (const floaty of veil.querySelectorAll('.floaty')) blowPast(floaty);
    const fromScale = parseFloat(getComputedStyle(canvas).scale) || 0.4;
    canvas.classList.add('diving');
    const dive = canvas.animate(
      // The pool of light stays inside the scene's edges until it nearly fills the screen, or the
      // edges of the shrunken scene would show as a rectangle.
      [
        { scale: fromScale, '--reveal': '26%' },
        { scale: 0.985, '--reveal': '40%', offset: 0.86 },
        { scale: 1, '--reveal': '170%' },
      ],
      { duration: DIVE_MS, easing: DIVE_EASE, fill: 'forwards' },
    );
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: DIVE_MS * 0.7, delay: DIVE_MS * 0.15, easing: 'ease-in-out', fill: 'forwards' });
    setTimeout(bringLandingBack, DIVE_MS * LANDING_BACK_AT);
    dive.finished.then(() => {
      canvas.classList.remove('entry-far', 'diving');
      dive.cancel();
      finish();
    });
  }

  function writeText() {
    // The page already holds the English line, mid-animation; rewriting it would restart the words.
    if (title.textContent !== t('entry.title')) title.innerHTML = wordsOf(t('entry.title'));
    veil.querySelector('.entry-hint').textContent = t('entry.hint');
    veil.setAttribute('aria-label', t('entry.hint'));
  }

  function fadeIn() {
    canvas.classList.remove('entry-far');
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' }).finished.then(finish);
    bringLandingBack();
  }

  function bringLandingBack() {
    document.body.classList.remove('entering');
    LANDING.forEach((selector, index) => {
      document.querySelector(selector)?.animate(
        [{ filter: 'opacity(0) blur(8px)' }, { filter: 'opacity(1) blur(0px)' }],
        { duration: 900, delay: index * 90, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' },
      );
    });
  }

  function finish() {
    state.open = false;
    veil.remove();
  }

  return state;
}

// Each word rises out of a blur in turn.
function wordsOf(text) {
  return text.split(' ').map((word, index) => `<span style="--i:${index}">${escape(word)}</span>`).join(' ');
}

function placeFloaties(layer, tasks) {
  FLOATY_SPOTS.forEach(([x, y], index) => {
    const floaty = document.createElement('span');
    floaty.className = 'floaty';
    const depth = (index * 0.37) % 1;
    floaty.style.cssText = `left:${x * 100}%;top:${y * 100}%;--depth:${depth.toFixed(2)};--i:${index};--drift:${(index % 2 ? 1 : -1) * (6 + depth * 10)}px`;
    const check = document.createElement('span');
    check.className = 'pop-check';
    const label = document.createElement('span');
    label.className = 'floaty-text';
    label.textContent = tasks[index % tasks.length];
    floaty.append(check, label);
    floaty.dataset.x = x;
    layer.append(floaty);
    keepOnScreen(floaty);
  });
}

function keepOnScreen(floaty) {
  const depth = parseFloat(floaty.style.getPropertyValue('--depth')) || 0;
  const half = (floaty.offsetWidth * (0.7 + depth * 0.45)) / 2;
  const want = Number(floaty.dataset.x) * window.innerWidth;
  floaty.style.left = `${Math.min(window.innerWidth - FLOATY_EDGE_PX - half, Math.max(FLOATY_EDGE_PX + half, want))}px`;
}

// Out from the middle, growing and blurring, as if the view rushes past it.
function blowPast(floaty) {
  const box = floaty.getBoundingClientRect();
  const dx = box.left + box.width / 2 - window.innerWidth / 2;
  const dy = box.top + box.height / 2 - window.innerHeight * 0.5;
  const depth = parseFloat(floaty.style.getPropertyValue('--depth')) || 0;
  floaty.animate(
    // One keyframe: it sets off from wherever its drift has it right now.
    [{ translate: `${dx * 1.8}px ${dy * 1.8}px`, scale: 3.2, opacity: 0 }],
    { duration: 1100 + depth * 600, delay: (1 - depth) * 160, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' },
  );
}

const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
