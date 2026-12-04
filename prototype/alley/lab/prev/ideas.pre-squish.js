// The area under the chat: the few points worth knowing, as cards drifting around the two that stay
// put in the middle. They bounce off the edges, the middle cards and each other, never overlapping.
// Tap one and it opens big in the middle; fling it (or tap outside it) and it shrinks back into the
// drift with your throw.

// Pixels per second.
const DRIFT_SPEED = 22;
const MAX_FLING_SPEED = 2200;
// How quickly a flung card slows back down to a drift (per second).
const FLING_DRAG = 1.6;
const WALL_BOUNCE = 0.85;
// Space kept between cards and around the middle ones.
const GAP = 8;
const TAP_PX = 8;
const OPEN_SECONDS = 0.35;

export function createIdeas(section, { onTap, onFling } = {}) {
  const field = section.querySelector('.ideas-field');
  const center = section.querySelector('.ideas-center');
  const foot = section.querySelector('.ideas-foot');
  const back = section.querySelector('.ideas-back');
  const opened = section.querySelector('.idea-open');
  const openedTitle = opened.querySelector('.idea-open-title');
  const openedDetail = opened.querySelector('.idea-open-detail');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bodies = [...field.querySelectorAll('.idea')].map((element) => ({ element, x: 0, y: 0, vx: 0, vy: 0, w: 0, h: 0, held: false, away: false }));
  let frame = 0;
  let lastTime = 0;
  let placed = false;
  let openBody = null;
  let walls = { left: 0, top: 0, right: 0, bottom: 0 };
  let blockers = [];

  function measure() {
    const box = section.getBoundingClientRect();
    walls = { left: 0, top: 0, right: box.width, bottom: box.height };
    // The fixed cards, the back pill and the footer are walls the floaters bounce off.
    blockers = [center, back, foot].map((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left - box.left - GAP, top: rect.top - box.top - GAP, right: rect.right - box.left + GAP, bottom: rect.bottom - box.top + GAP };
    });
    for (const body of bodies) {
      body.w = body.element.offsetWidth;
      body.h = body.element.offsetHeight;
    }
  }

  const overlaps = (a, b) => Math.abs(a.x - b.x) * 2 < a.w + b.w + GAP * 2 && Math.abs(a.y - b.y) * 2 < a.h + b.h + GAP * 2;
  const hitsBlocker = (body) => blockers.some((block) => body.x + body.w / 2 > block.left && body.x - body.w / 2 < block.right && body.y + body.h / 2 > block.top && body.y - body.h / 2 < block.bottom);

  // Scattered in the open space, no two touching; a random slow drift each.
  function place() {
    measure();
    const done = [];
    for (const body of bodies) {
      for (let attempt = 0; attempt < 200; attempt++) {
        body.x = walls.left + body.w / 2 + Math.random() * (walls.right - walls.left - body.w);
        body.y = walls.top + body.h / 2 + Math.random() * (walls.bottom - walls.top - body.h);
        if (!hitsBlocker(body) && !done.some((other) => overlaps(body, other))) break;
      }
      const angle = Math.random() * Math.PI * 2;
      body.vx = Math.cos(angle) * DRIFT_SPEED;
      body.vy = Math.sin(angle) * DRIFT_SPEED;
      done.push(body);
    }
    placed = true;
  }

  // Pushes two overlapping boxes apart along the shallower axis and swaps their speed along it, like
  // two equal cards bumping.
  function separate(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const overlapX = (a.w + b.w) / 2 + GAP - Math.abs(dx);
    const overlapY = (a.h + b.h) / 2 + GAP - Math.abs(dy);
    if (overlapX <= 0 || overlapY <= 0) return;
    const aFixed = a.held;
    const bFixed = b.held;
    const share = aFixed ? 0 : bFixed ? 1 : 0.5;
    if (overlapX < overlapY) {
      const sign = Math.sign(dx) || 1;
      a.x -= sign * overlapX * share;
      b.x += sign * overlapX * (1 - share);
      if ((b.vx - a.vx) * sign < 0) [a.vx, b.vx] = [aFixed ? a.vx : b.vx, bFixed ? b.vx : a.vx];
    } else {
      const sign = Math.sign(dy) || 1;
      a.y -= sign * overlapY * share;
      b.y += sign * overlapY * (1 - share);
      if ((b.vy - a.vy) * sign < 0) [a.vy, b.vy] = [aFixed ? a.vy : b.vy, bFixed ? b.vy : a.vy];
    }
  }

  // Bounces a card off a fixed box (a blocker) the same way.
  function bounceOff(body, block) {
    const halfW = body.w / 2;
    const halfH = body.h / 2;
    if (body.x + halfW <= block.left || body.x - halfW >= block.right || body.y + halfH <= block.top || body.y - halfH >= block.bottom) return;
    const pushes = [
      [block.left - (body.x + halfW), 'x', -1], [block.right - (body.x - halfW), 'x', 1],
      [block.top - (body.y + halfH), 'y', -1], [block.bottom - (body.y - halfH), 'y', 1],
    ].sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]));
    const [amount, axis, direction] = pushes[0];
    body[axis] += amount;
    const speed = axis === 'x' ? 'vx' : 'vy';
    if (body[speed] * direction < 0) body[speed] = -body[speed] * WALL_BOUNCE;
  }

  function step(dt) {
    for (const body of bodies) {
      if (body.held || body.away) continue;
      // A flung card eases back down toward a gentle drift, never to a stop.
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > DRIFT_SPEED) {
        const slowed = Math.max(DRIFT_SPEED, speed * Math.exp(-FLING_DRAG * dt));
        body.vx *= slowed / speed;
        body.vy *= slowed / speed;
      } else if (speed < DRIFT_SPEED * 0.6) {
        const angle = speed > 1 ? Math.atan2(body.vy, body.vx) : Math.random() * Math.PI * 2;
        body.vx = Math.cos(angle) * DRIFT_SPEED;
        body.vy = Math.sin(angle) * DRIFT_SPEED;
      }
      body.x += body.vx * dt;
      body.y += body.vy * dt;
      if (body.x - body.w / 2 < walls.left) { body.x = walls.left + body.w / 2; body.vx = Math.abs(body.vx) * WALL_BOUNCE; }
      if (body.x + body.w / 2 > walls.right) { body.x = walls.right - body.w / 2; body.vx = -Math.abs(body.vx) * WALL_BOUNCE; }
      if (body.y - body.h / 2 < walls.top) { body.y = walls.top + body.h / 2; body.vy = Math.abs(body.vy) * WALL_BOUNCE; }
      if (body.y + body.h / 2 > walls.bottom) { body.y = walls.bottom - body.h / 2; body.vy = -Math.abs(body.vy) * WALL_BOUNCE; }
      for (const block of blockers) bounceOff(body, block);
    }
    const active = bodies.filter((body) => !body.away);
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) separate(active[i], active[j]);
  }

  function render() {
    for (const body of bodies) {
      if (body.away) continue;
      body.element.style.transform = `translate(${(body.x - body.w / 2).toFixed(1)}px, ${(body.y - body.h / 2).toFixed(1)}px)`;
    }
  }

  function loop(now) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 0);
    lastTime = now;
    if (!reducedMotion) step(dt);
    render();
  }

  // --- Touch: drag a card around; let go fast and it's flung; barely move and it's a tap.
  for (const body of bodies) {
    const { element } = body;
    let drag = null;
    element.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
      element.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY, lastT: event.timeStamp, vx: 0, vy: 0, moved: false };
      body.held = true;
    });
    element.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dt = Math.max(1, event.timeStamp - drag.lastT) / 1000;
      drag.vx += ((event.clientX - drag.lastX) / dt - drag.vx) * 0.5;
      drag.vy += ((event.clientY - drag.lastY) / dt - drag.vy) * 0.5;
      body.x += event.clientX - drag.lastX;
      body.y += event.clientY - drag.lastY;
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.lastT = event.timeStamp;
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > TAP_PX) drag.moved = true;
    });
    const release = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      body.held = false;
      if (!drag.moved) {
        open(body);
      } else {
        throwBody(body, drag.vx, drag.vy);
        onFling?.();
      }
      drag = null;
    };
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
    // Section-level touches pull back up to Jack; a card being dragged mustn't count as one.
    element.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
    element.addEventListener('touchmove', (event) => event.stopPropagation(), { passive: true });
  }

  function throwBody(body, vx, vy) {
    const speed = Math.hypot(vx, vy);
    const scale = speed > MAX_FLING_SPEED ? MAX_FLING_SPEED / speed : 1;
    body.vx = vx * scale;
    body.vy = vy * scale;
  }

  // --- Open: the card's point, big in the middle. Fling it, or tap outside, to send it back.
  function open(body) {
    if (openBody) close(0, 0);
    openBody = body;
    body.away = true;
    body.element.classList.add('gone');
    openedTitle.textContent = body.element.textContent;
    openedDetail.textContent = body.element.dataset.detail;
    if (body.element.dataset.source) {
      const mark = document.createElement('sup');
      mark.textContent = body.element.dataset.source;
      openedDetail.append(mark);
    }
    opened.hidden = false;
    requestAnimationFrame(() => opened.classList.add('shown'));
    section.classList.add('reading');
    onTap?.();
  }

  // The card comes back from where the open one was, carrying the throw.
  function close(vx, vy) {
    if (!openBody) return;
    const body = openBody;
    openBody = null;
    const box = opened.getBoundingClientRect();
    const sectionBox = section.getBoundingClientRect();
    body.x = box.left - sectionBox.left + box.width / 2;
    body.y = box.top - sectionBox.top + box.height / 2;
    body.away = false;
    body.element.classList.remove('gone');
    throwBody(body, vx || (Math.random() - 0.5) * 600, vy || (Math.random() - 0.5) * 600);
    opened.classList.remove('shown');
    section.classList.remove('reading');
    setTimeout(() => { if (!openBody) opened.hidden = true; }, OPEN_SECONDS * 1000);
  }

  let openDrag = null;
  opened.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    opened.setPointerCapture(event.pointerId);
    openDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp, vx: 0, vy: 0, dx: 0, dy: 0 };
  });
  opened.addEventListener('pointermove', (event) => {
    if (!openDrag || event.pointerId !== openDrag.id) return;
    const dt = Math.max(1, event.timeStamp - openDrag.t) / 1000;
    openDrag.vx += ((event.clientX - openDrag.x) / dt - openDrag.vx) * 0.5;
    openDrag.vy += ((event.clientY - openDrag.y) / dt - openDrag.vy) * 0.5;
    openDrag.dx += event.clientX - openDrag.x;
    openDrag.dy += event.clientY - openDrag.y;
    openDrag.x = event.clientX;
    openDrag.y = event.clientY;
    openDrag.t = event.timeStamp;
    opened.style.translate = `${openDrag.dx}px ${openDrag.dy}px`;
  });
  const releaseOpen = (event) => {
    if (!openDrag || event.pointerId !== openDrag.id) return;
    const flung = Math.hypot(openDrag.dx, openDrag.dy) > 40 || Math.hypot(openDrag.vx, openDrag.vy) > 500;
    const { vx, vy } = openDrag;
    openDrag = null;
    if (flung) {
      close(vx, vy);
      onFling?.();
    }
    opened.style.translate = '';
  };
  opened.addEventListener('pointerup', releaseOpen);
  opened.addEventListener('pointercancel', releaseOpen);
  opened.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
  opened.addEventListener('touchmove', (event) => event.stopPropagation(), { passive: true });
  // Tapping anywhere else puts it back.
  section.addEventListener('pointerdown', (event) => {
    if (openBody && !opened.contains(event.target)) close(0, 0);
  });

  window.addEventListener('resize', () => { if (frame) measure(); });

  return {
    start() {
      if (frame) return;
      requestAnimationFrame(() => {
        if (!placed) place();
        else measure();
        lastTime = 0;
        frame = requestAnimationFrame(loop);
      });
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (openBody) close(0, 0);
    },
  };
}
