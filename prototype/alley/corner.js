// The small-business corner: a layer over the floating cards, not its own page, so the hum and the
// card sounds carry on while it's open. It gets a history entry, so the phone's back gesture
// closes it instead of leaving the site.
//
// Inside: the headline drops in word by word, the three services are jelly blocks that tap open
// (one at a time) and can be tugged sideways, and Jack hides behind whichever block is open.
import { t, onLangChange } from './i18n.js';

const CLOSE_MS = 520;
// The same stiff, lightly damped spring the floating cards use.
const STIFFNESS = 280;
const DAMPING = 9;
const FIRST_OPEN_MS = 1500;
const JACK_DUCK_MS = 260;

export function createCorner(section, { onOpen = () => {}, onClose = () => {}, sounds = {} } = {}) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pushedHistory = false;
  let firstOpenTimer = 0;

  // --- Jelly: scale and a sideways tug on a spring, written to CSS variables.
  const live = new Set();
  let frame = 0;
  let then = 0;
  function jelly(element) {
    const j = { element, sx: 1, sy: 1, vx: 0, vy: 0, tx: 1, ty: 1, x: 0, vp: 0, holding: false, tuggedAt: 0 };
    j.to = (tx, ty) => { j.tx = tx; j.ty = ty; wake(j); };
    j.kick = (vx, vy) => { j.vx += vx; j.vy += vy; wake(j); };
    j.drag = (x) => { j.x = x; j.vp = 0; j.holding = true; paint(j); };
    j.drop = () => { j.holding = false; if (reduce) { j.x = 0; paint(j); } wake(j); };
    return j;
  }
  function paint(j) {
    j.element.style.setProperty('--sx', j.sx.toFixed(4));
    j.element.style.setProperty('--sy', j.sy.toFixed(4));
    j.element.style.setProperty('--tx', `${j.x.toFixed(2)}px`);
  }
  function wake(j) {
    if (reduce) return;
    live.add(j);
    if (!frame) {
      then = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    const dt = Math.min(0.033, (now - then) / 1000);
    then = now;
    for (const j of live) {
      j.vx += ((j.tx - j.sx) * STIFFNESS - j.vx * DAMPING) * dt;
      j.vy += ((j.ty - j.sy) * STIFFNESS - j.vy * DAMPING) * dt;
      j.sx += j.vx * dt;
      j.sy += j.vy * dt;
      if (!j.holding) {
        j.vp += (-j.x * STIFFNESS * 0.6 - j.vp * DAMPING * 0.8) * dt;
        j.x += j.vp * dt;
      }
      const settled = Math.abs(j.tx - j.sx) + Math.abs(j.ty - j.sy) < 0.0008 && Math.abs(j.vx) + Math.abs(j.vy) < 0.01
        && (j.holding || (Math.abs(j.x) < 0.1 && Math.abs(j.vp) < 1));
      if (settled) {
        j.sx = j.tx;
        j.sy = j.ty;
        j.vx = j.vy = 0;
        if (!j.holding) j.x = j.vp = 0;
        live.delete(j);
      }
      paint(j);
    }
    frame = live.size ? requestAnimationFrame(tick) : 0;
  }

  // Press squashes, letting go wobbles back. With `tug`, it can be dragged sideways and snaps home.
  function pressable(element, { onTap, tug = false } = {}) {
    const j = jelly(element);
    const k = parseFloat(element.dataset.jelly) || 1;
    let startX = 0;
    let startY = 0;
    let tugging = false;
    element.addEventListener('pointerdown', (event) => {
      const box = element.getBoundingClientRect();
      element.style.setProperty('--px', `${event.clientX - box.left}px`);
      element.style.setProperty('--py', `${event.clientY - box.top}px`);
      startX = event.clientX;
      startY = event.clientY;
      tugging = false;
      element.classList.add('pressed');
      j.to(1 + 0.025 * k, 1 - 0.05 * k);
    });
    element.addEventListener('pointermove', (event) => {
      if (!tug || !element.classList.contains('pressed') || reduce) return;
      const dx = event.clientX - startX;
      if (!tugging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(event.clientY - startY)) {
        tugging = true;
        element.setPointerCapture(event.pointerId);
      }
      if (tugging) j.drag(Math.sign(dx) * 64 * (1 - Math.exp(-Math.abs(dx) / 140)));
    });
    const release = (event) => {
      if (!element.classList.contains('pressed')) return;
      element.classList.remove('pressed');
      j.to(1, 1);
      j.kick(-0.5 * k, 0.9 * k);
      if (tugging) {
        j.drop();
        j.kick(0.8, -0.6);
        j.tuggedAt = performance.now();
      } else if (event.type === 'pointerup') onTap?.(event);
      tugging = false;
    };
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
    element.addEventListener('lostpointercapture', release);
    element.addEventListener('pointerleave', (event) => { if (!tugging) release(event); });
    return j;
  }

  // --- The headline, one span per word so the words can drop in. A language switch re-splits it
  // and the words bounce in again (the page's letter scramble would flatten the spans).
  const headline = section.querySelector('[data-words]');
  function bounceHeadline() {
    if (reduce) return;
    headline.classList.remove('wave');
    void headline.offsetWidth;
    headline.classList.add('wave');
  }
  function splitHeadline(wave) {
    headline.innerHTML = t('corner.h1').trim().split(/\s+/).map((word, i) => `<span class="word" style="--i:${i}">${word}</span>`).join(' ');
    if (wave) bounceHeadline();
  }
  splitHeadline(false);
  onLangChange(() => splitHeadline(true));
  headline.addEventListener('click', bounceHeadline);

  for (const element of section.querySelectorAll('.back, .budget, .cta, .chip')) pressable(element);

  // --- Jack hides behind the open block. Switching blocks, he ducks and pops up at the new one.
  const stack = section.querySelector('.stack');
  const jack = section.querySelector('.jack');
  const jackHead = jack.querySelector('.head');
  const eyes = jack.querySelector('.eyes');
  const drops = [...section.querySelectorAll('.drop')];
  let jackAt = 0;
  let hopTimer = 0;
  const seat = () => {
    jack.style.top = `${drops[jackAt].offsetTop - jack.offsetHeight + 10}px`;
  };
  new ResizeObserver(seat).observe(stack);
  let smileTimer = 0;
  const jackJelly = pressable(jack.querySelector('.jack-body'), {
    onTap: () => {
      jackHead.classList.add('happy');
      clearTimeout(smileTimer);
      smileTimer = setTimeout(() => jackHead.classList.remove('happy'), 900);
      sounds.jack?.();
    },
  });
  function hopTo(index) {
    clearTimeout(hopTimer);
    if (reduce) {
      jackAt = index;
      seat();
      jack.classList.remove('down');
      return;
    }
    jack.classList.add('down');
    hopTimer = setTimeout(() => {
      jackAt = index;
      seat();
      jack.classList.remove('down');
      jackJelly.kick(-1.2, 2.2);
    }, JACK_DUCK_MS);
  }

  // --- Blocks: tap anywhere on one to open its list. One open at a time; Jack follows it.
  const blocks = [...section.querySelectorAll('.block')];
  const jellies = new Map();
  function setOpen(block, open) {
    block.classList.toggle('open', open);
    block.querySelector('.toggle').setAttribute('aria-expanded', String(open));
  }
  function choose(block) {
    const opening = !block.classList.contains('open');
    for (const other of blocks) setOpen(other, other === block && opening);
    const j = jellies.get(block);
    if (opening) {
      j.kick(-0.9, 1.6);
      hopTo(blocks.indexOf(block));
      eyes.style.setProperty('--ex', '-4px');
      eyes.style.setProperty('--ey', '3px');
      sounds.block?.(blocks.indexOf(block));
    } else {
      j.kick(1.2, -1.4);
    }
  }
  blocks.forEach((block, i) => {
    block.querySelectorAll('li').forEach((item, n) => item.style.setProperty('--n', n));
    block.querySelector('.plus').style.setProperty('--i', i);
    block.dataset.jelly = '0.8';
    jellies.set(block, pressable(block, { tug: true }));
    block.addEventListener('click', () => {
      // Touch captures the pointer on its own, so only a real sideways tug blocks the tap.
      if (performance.now() - jellies.get(block).tuggedAt < 250) return;
      choose(block);
    });
  });

  // Jack's eyes follow your finger whenever he's in view.
  if (!reduce) {
    const look = (x, y) => {
      const box = jackHead.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return;
      const dx = x - (box.left + box.width / 2);
      const dy = y - (box.top + box.height / 2);
      const length = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, length / 140);
      eyes.style.setProperty('--ex', `${(dx / length) * 4.5 * reach}px`);
      eyes.style.setProperty('--ey', `${(dy / length) * 2.5 * reach}px`);
    };
    section.addEventListener('pointermove', (event) => look(event.clientX, event.clientY), { passive: true });
    section.addEventListener('pointerdown', (event) => look(event.clientX, event.clientY), { passive: true });
  }

  // --- Opening and closing the layer. Showing it again replays the entrance (CSS animations restart
  // when it leaves display: none); once the blocks land, the first one opens so the pattern is obvious.
  function open() {
    if (section.classList.contains('open')) return;
    for (const block of blocks) setOpen(block, false);
    jackAt = 0;
    jack.classList.add('down');
    section.hidden = false;
    section.scrollTop = 0;
    seat();
    // Read layout once so the slide-up has a start to run from.
    void section.offsetWidth;
    section.classList.add('open');
    clearTimeout(firstOpenTimer);
    firstOpenTimer = setTimeout(() => choose(blocks[0]), reduce ? 0 : FIRST_OPEN_MS);
    if (location.hash !== '#corner') {
      history.pushState({ corner: true }, '', '#corner');
      pushedHistory = true;
    }
    window.bcTrack?.('corner_opened');
    onOpen();
  }

  function close() {
    if (!section.classList.contains('open')) return;
    section.classList.remove('open');
    clearTimeout(firstOpenTimer);
    // A timer rather than transitionend, which never comes when the tab is in the background.
    setTimeout(() => {
      if (!section.classList.contains('open')) section.hidden = true;
    }, CLOSE_MS);
    onClose();
  }

  function leave() {
    if (pushedHistory) {
      pushedHistory = false;
      history.back();
    } else {
      if (location.hash === '#corner') history.replaceState(null, '', location.pathname + location.search);
      close();
    }
  }

  window.addEventListener('popstate', () => {
    if (location.hash === '#corner') open();
    else {
      pushedHistory = false;
      close();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && section.classList.contains('open')) leave();
  });
  for (const button of section.querySelectorAll('[data-corner-back]')) button.addEventListener('click', leave);
  for (const link of document.querySelectorAll('[data-corner]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      open();
    });
  }

  return { open, close: leave, isOpen: () => section.classList.contains('open') };
}
