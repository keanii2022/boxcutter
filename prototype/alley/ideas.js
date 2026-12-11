// The area under the chat: the points worth knowing, as jelly cards drifting around the two that stay
// put in the middle. They bounce off the edges, the middle cards and each other (squishing when they
// hit hard), never overlapping.
// - Tap: opens big in the middle. Fling it (or tap outside) and it drops back into the drift.
// - Press and hold: it swells and wobbles under your thumb; let go and it pops open.
// - Pinch with two fingers: stretch it wide or tall, or squeeze it small; it springs back.
// - Throw it hard: it flies off the screen for good. Clear them all and Jack peeks in.

// Pixels per second.
const DRIFT_SPEED = 22;
const MAX_FLING_SPEED = 2200;
// Let go faster than this and the card leaves through the wall instead of bouncing.
const EXIT_SPEED = 2600;
// How quickly a flung card slows back down to a drift (per second).
const FLING_DRAG = 1.6;
const WALL_BOUNCE = 0.85;
// Space kept between cards and around the middle ones.
const GAP = 6;
const TAP_PX = 8;
const OPEN_SECONDS = 0.35;
// Holding still this long starts the swell.
const HOLD_MS = 280;
const SWELL_MAX = 1.28;
const SWELL_SECONDS = 0.6;
// The jelly: a stiff, lightly damped spring on each axis's scale.
const JELLY_STIFFNESS = 280;
const JELLY_DAMPING = 9;
// Impact speed (px/s) that squashes a card by its full amount, and the most it squashes.
const SQUISH_SPEED = 1800;
const SQUISH_MAX = 0.32;
// Below this impact speed a bump is silent (the drift itself never makes a sound).
const BUMP_SOUND_SPEED = 260;
const PINCH_MIN = 0.55;
const PINCH_MAX = 2.2;
const REMEASURE_SECONDS = 0.3;
// A short phone can't hold every card above and below the middle ones without them piling up and
// shoving each other forever. Each strip is filled to this share of its area; the cards that don't
// fit rest offstage and take turns, one swap every ROTATE_SECONDS, so every point still shows up.
const MAX_FILL = 0.6;
const REFILL_FILL = 0.55;
const ROTATE_SECONDS = 6;
const WEDGED_SECONDS = 0.9;

export function createIdeas(section, sounds = {}) {
  const field = section.querySelector('.ideas-field');
  const center = section.querySelector('.ideas-center');
  const foot = section.querySelector('.ideas-foot');
  const back = section.querySelector('.ideas-back');
  const peekAgain = section.querySelector('[data-again]');
  const opened = section.querySelector('.idea-open');
  const openedTitle = opened.querySelector('.idea-open-title');
  const openedDetail = opened.querySelector('.idea-open-detail');
  const openedShot = opened.querySelector('.idea-open-shot');
  const openedShotImage = openedShot.querySelector('img');
  const shotSrc = (name) => `media/portal/${name}.jpg`;
  let shotsWarmed = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bodies = [...field.querySelectorAll('.idea')].map((element, index) => ({
    element, index, x: 0, y: 0, vx: 0, vy: 0, w: 0, h: 0,
    // held: a finger is on it. away: it's the open card. leaving: thrown off the board. out: gone.
    held: false, away: false, leaving: false, out: false, resting: false, shownAt: 0, restedAt: 0,
    // The way into the small-business corner never takes a turn offstage.
    keep: element.hasAttribute('data-keep'),
    sx: 1, sy: 1, svx: 0, svy: 0, targetX: 1, targetY: 1, swell: 0, swelling: false, bumpedAt: 0,
  }));
  let frame = 0;
  let lastTime = 0;
  let clock = 0;
  let placed = false;
  let openBody = null;
  let walls = { left: 0, top: 0, right: 0, bottom: 0 };
  let blockers = [];
  let sinceMeasure = 0;
  let sinceRotate = 0;
  let strips = [];

  const boxOf = (element, box) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left - box.left - GAP, top: rect.top - box.top - GAP, right: rect.right - box.left + GAP, bottom: rect.bottom - box.top + GAP };
  };

  function measure() {
    const box = section.getBoundingClientRect();
    walls = { left: 0, top: 0, right: box.width, bottom: box.height };
    // The fixed cards, the back pill and the footer are walls the floaters bounce off.
    // The language pill sits over the board's top corner, so it's a wall too.
    const lang = document.getElementById('lang');
    blockers = [center, back, foot, ...(lang ? [lang] : [])].map((element) => boxOf(element, box));
    const [middle, , footer] = blockers;
    strips = [
      { left: walls.left, right: walls.right, top: walls.top, bottom: middle.top },
      { left: walls.left, right: walls.right, top: middle.bottom, bottom: Math.min(walls.bottom, footer.top) },
    ];
    for (const strip of strips) {
      const height = Math.max(0, strip.bottom - strip.top);
      let area = (strip.right - strip.left) * height;
      for (const block of blockers.slice(1)) {
        const overlapW = Math.min(strip.right, block.right) - Math.max(strip.left, block.left);
        const overlapH = Math.min(strip.bottom, block.bottom) - Math.max(strip.top, block.top);
        if (overlapW > 0 && overlapH > 0) area -= overlapW * overlapH;
      }
      strip.area = Math.max(0, area);
    }
    for (const body of bodies) {
      body.w = body.element.offsetWidth;
      body.h = body.element.offsetHeight;
    }
  }

  // Collisions use the card's current size, so a stretched card shoves the others out of its way.
  const halfW = (body) => (body.w * body.sx) / 2;
  const halfH = (body) => (body.h * body.sy) / 2;
  const inPlay = (body) => !body.away && !body.out && !body.leaving && !body.resting;
  const overlaps = (a, b) => Math.abs(a.x - b.x) < halfW(a) + halfW(b) + GAP && Math.abs(a.y - b.y) < halfH(a) + halfH(b) + GAP;
  const touches = (body, block) => body.x + halfW(body) > block.left && body.x - halfW(body) < block.right && body.y + halfH(body) > block.top && body.y - halfH(body) < block.bottom;
  const hitsBlocker = (body) => blockers.some((block) => touches(body, block));

  function scatter(body, others, strip = walls) {
    for (let attempt = 0; attempt < 300; attempt++) {
      body.x = strip.left + body.w / 2 + Math.random() * Math.max(0, strip.right - strip.left - body.w);
      body.y = strip.top + body.h / 2 + Math.random() * Math.max(0, strip.bottom - strip.top - body.h);
      if (!hitsBlocker(body) && !others.some((other) => overlaps(body, other))) break;
    }
    const angle = Math.random() * Math.PI * 2;
    body.vx = Math.cos(angle) * DRIFT_SPEED;
    body.vy = Math.sin(angle) * DRIFT_SPEED;
  }

  // --- Room on the board: which strip a card is in, and how full each strip is.
  const footprint = (body) => (body.w + GAP * 2) * (body.h + GAP * 2);
  const stripOf = (body) => (body.y < (blockers[0].top + blockers[0].bottom) / 2 ? 0 : 1);
  const onBoard = (body) => !body.out && !body.leaving && !body.resting;
  function fillOf(index, extra = 0) {
    const strip = strips[index];
    if (!strip.area) return Infinity;
    const used = bodies.filter((body) => onBoard(body) && !body.away && stripOf(body) === index).reduce((sum, body) => sum + footprint(body), 0);
    return (used + extra) / strip.area;
  }
  // A kept card always gets a strip: the biggest one, cleared of other cards until it fits.
  function makeRoom(body) {
    const index = strips[0].area >= strips[1].area ? 0 : 1;
    while (fillOf(index, footprint(body)) > MAX_FILL) {
      const leaving = bodies.filter((other) => inPlay(other) && !other.held && !other.keep && stripOf(other) === index).sort((a, b) => a.shownAt - b.shownAt)[0];
      if (!leaving) break;
      rest(leaving);
    }
    return index;
  }
  const roomiest = (body) => [0, 1].filter((index) => fillOf(index, footprint(body)) <= REFILL_FILL).sort((a, b) => fillOf(a) - fillOf(b))[0];

  function rest(body, animate = true) {
    body.resting = true;
    body.restedAt = clock;
    body.element.classList.add('gone');
    if (animate) {
      body.targetX = body.targetY = 0.6;
      setTimeout(() => { if (body.resting) body.targetX = body.targetY = 1; }, 400);
    }
  }

  // Pops a resting card into a strip with room, with the same jelly overshoot as the return.
  function wake(body, index) {
    body.resting = false;
    body.shownAt = clock;
    body.targetX = body.targetY = 1;
    body.sx = body.sy = 0.4;
    body.svx = body.svy = 2 + Math.random() * 3;
    body.element.classList.remove('gone');
    scatter(body, bodies.filter((other) => other !== body && inPlay(other)), strips[index]);
  }

  // Too full: the card that's been up longest steps out. Room again: the longest-resting comes back.
  function balance() {
    for (const index of [0, 1]) {
      while (fillOf(index) > MAX_FILL) {
        const leaving = bodies.filter((body) => inPlay(body) && !body.held && !body.keep && stripOf(body) === index).sort((a, b) => a.shownAt - b.shownAt)[0];
        if (!leaving) break;
        rest(leaving);
      }
    }
    // Two cards can wedge into a corner (under the back pill, against a wall) where every shove
    // just pushes them back into each other. Stuck like that for a second, one steps out and comes
    // back somewhere with room.
    const active = bodies.filter((body) => inPlay(body) && !body.held);
    const wedged = new Set();
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const [a, b] = [active[i], active[j]];
        if (Math.abs(a.x - b.x) < halfW(a) + halfW(b) - 2 && Math.abs(a.y - b.y) < halfH(a) + halfH(b) - 2) {
          wedged.add(a.keep ? b : b.keep ? a : a.shownAt <= b.shownAt ? a : b);
        }
      }
    }
    for (const body of bodies) {
      body.wedgedFor = wedged.has(body) ? (body.wedgedFor || 0) + REMEASURE_SECONDS : 0;
      if (body.wedgedFor >= WEDGED_SECONDS) {
        body.wedgedFor = 0;
        rest(body);
      }
    }
    for (const body of bodies.filter((other) => other.resting && clock - other.restedAt > 0.5).sort((a, b) => b.keep - a.keep || a.restedAt - b.restedAt)) {
      const index = body.keep ? makeRoom(body) : roomiest(body);
      if (index !== undefined) wake(body, index);
    }
  }

  function rotate() {
    const resting = bodies.filter((body) => body.resting).sort((a, b) => a.restedAt - b.restedAt);
    if (!resting.length || openBody) return;
    const oldest = bodies.filter((body) => inPlay(body) && !body.held && !body.keep).sort((a, b) => a.shownAt - b.shownAt)[0];
    if (!oldest) return;
    const index = stripOf(oldest);
    rest(oldest);
    if (fillOf(index, footprint(resting[0])) <= MAX_FILL) wake(resting[0], index);
  }

  // Scattered in the open space, no two touching, as many as fit; a random slow drift each.
  function place() {
    measure();
    const done = [];
    // Kept cards claim their room first.
    for (const body of [...bodies].sort((a, b) => b.keep - a.keep)) {
      body.shownAt = clock;
      // Off the board while placing, so the fill count only sees the cards already placed.
      body.resting = true;
      const index = body.keep ? strips[0].area >= strips[1].area ? 0 : 1 : roomiest(body);
      if (index === undefined) {
        rest(body, false);
        continue;
      }
      body.resting = false;
      scatter(body, done, strips[index]);
      done.push(body);
    }
    placed = true;
  }

  // A hit squashes the card along the hit and bulges it the other way; the spring wobbles it back.
  function squish(body, axis, impact) {
    if (impact < 60) return;
    const amount = Math.min(SQUISH_MAX, (impact / SQUISH_SPEED) * SQUISH_MAX);
    if (axis === 'x') {
      body.svx -= amount * 22;
      body.svy += amount * 14;
    } else {
      body.svy -= amount * 22;
      body.svx += amount * 14;
    }
    if (impact > BUMP_SOUND_SPEED && clock - body.bumpedAt > 0.12) {
      body.bumpedAt = clock;
      sounds.onBump?.(Math.min(1, impact / SQUISH_SPEED), body.index);
    }
  }

  // Pushes two overlapping cards apart along the shallower axis and swaps their speed along it, like
  // two equal cards bumping.
  function separate(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const overlapX = halfW(a) + halfW(b) + GAP - Math.abs(dx);
    const overlapY = halfH(a) + halfH(b) + GAP - Math.abs(dy);
    if (overlapX <= 0 || overlapY <= 0) return;
    const aFixed = a.held;
    const bFixed = b.held;
    if (aFixed && bFixed) return;
    const share = aFixed ? 0 : bFixed ? 1 : 0.5;
    const axis = overlapX < overlapY ? 'x' : 'y';
    const speed = axis === 'x' ? 'vx' : 'vy';
    const sign = Math.sign(axis === 'x' ? dx : dy) || 1;
    const overlap = axis === 'x' ? overlapX : overlapY;
    a[axis] -= sign * overlap * share;
    b[axis] += sign * overlap * (1 - share);
    const closing = (b[speed] - a[speed]) * sign;
    if (closing < 0) {
      // A held card is a wall: the other one bounces straight back off it.
      if (aFixed) b[speed] = Math.abs(b[speed]) * sign * WALL_BOUNCE;
      else if (bFixed) a[speed] = -Math.abs(a[speed]) * sign * WALL_BOUNCE;
      else [a[speed], b[speed]] = [b[speed], a[speed]];
      if (!aFixed) squish(a, axis, -closing);
      if (!bFixed) squish(b, axis, -closing);
    }
  }

  // Bounces a card off a fixed box (a blocker) the same way.
  function bounceOff(body, block) {
    if (!touches(body, block)) return;
    const pushes = [
      [block.left - (body.x + halfW(body)), 'x', -1], [block.right - (body.x - halfW(body)), 'x', 1],
      [block.top - (body.y + halfH(body)), 'y', -1], [block.bottom - (body.y - halfH(body)), 'y', 1],
    ].sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]));
    const [amount, axis, direction] = pushes[0];
    body[axis] += amount;
    const speed = axis === 'x' ? 'vx' : 'vy';
    if (body[speed] * direction < 0) {
      squish(body, axis, Math.abs(body[speed]));
      body[speed] = -body[speed] * WALL_BOUNCE;
    }
  }

  function bounceWalls(body) {
    if (body.x - halfW(body) < walls.left) { body.x = walls.left + halfW(body); if (body.vx < 0) { squish(body, 'x', -body.vx); body.vx = -body.vx * WALL_BOUNCE; } }
    if (body.x + halfW(body) > walls.right) { body.x = walls.right - halfW(body); if (body.vx > 0) { squish(body, 'x', body.vx); body.vx = -body.vx * WALL_BOUNCE; } }
    if (body.y - halfH(body) < walls.top) { body.y = walls.top + halfH(body); if (body.vy < 0) { squish(body, 'y', -body.vy); body.vy = -body.vy * WALL_BOUNCE; } }
    if (body.y + halfH(body) > walls.bottom) { body.y = walls.bottom - halfH(body); if (body.vy > 0) { squish(body, 'y', body.vy); body.vy = -body.vy * WALL_BOUNCE; } }
  }

  function stepJelly(body, dt) {
    if (body.swelling) body.swell = Math.min(1, body.swell + dt / SWELL_SECONDS);
    // Swelling wobbles: the two axes breathe against each other while it grows.
    const swellScale = 1 + (SWELL_MAX - 1) * body.swell;
    const wobble = body.swelling ? 0.035 * body.swell * Math.sin(clock * 19) : 0;
    const goalX = body.targetX * swellScale + wobble;
    const goalY = body.targetY * swellScale - wobble;
    body.svx += ((goalX - body.sx) * JELLY_STIFFNESS - body.svx * JELLY_DAMPING) * dt;
    body.svy += ((goalY - body.sy) * JELLY_STIFFNESS - body.svy * JELLY_DAMPING) * dt;
    body.sx = Math.max(0.4, body.sx + body.svx * dt);
    body.sy = Math.max(0.4, body.sy + body.svy * dt);
  }

  function step(dt) {
    clock += dt;
    for (const body of bodies) {
      if (body.out || body.away) continue;
      stepJelly(body, dt);
      if (body.held || body.resting) continue;
      if (body.leaving) {
        body.x += body.vx * dt;
        body.y += body.vy * dt;
        const margin = Math.max(body.w, body.h);
        if (body.x < walls.left - margin || body.x > walls.right + margin || body.y < walls.top - margin || body.y > walls.bottom + margin) {
          goOut(body);
        }
        continue;
      }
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
      bounceWalls(body);
      for (const block of blockers) bounceOff(body, block);
    }
    // Shoving two cards apart can push one into a wall or under the fixed cards, where it hides, so
    // the walls get the last word on every pass.
    const active = bodies.filter(inPlay);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) separate(active[i], active[j]);
      for (const body of active) {
        if (body.held) continue;
        bounceWalls(body);
        for (const block of blockers) bounceOff(body, block);
      }
    }
  }

  function render() {
    for (const body of bodies) {
      if (body.away || body.out) continue;
      body.element.style.transform = `translate(${(body.x - body.w / 2).toFixed(1)}px, ${(body.y - body.h / 2).toFixed(1)}px) scale(${body.sx.toFixed(3)}, ${body.sy.toFixed(3)})`;
    }
  }

  function loop(now) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 0);
    lastTime = now;
    // iOS moves things without always firing resize (the toolbar sliding, the page settling after
    // the pull back), so the walls are re-read a few times a second rather than trusted.
    sinceMeasure += dt;
    if (sinceMeasure > REMEASURE_SECONDS) { sinceMeasure = 0; measure(); balance(); }
    sinceRotate += dt;
    if (sinceRotate > ROTATE_SECONDS) { sinceRotate = 0; rotate(); }
    if (!reducedMotion) step(dt);
    else clock += dt;
    render();
  }

  // --- Leaving the board, and the empty board.
  const allOut = () => bodies.every((body) => body.out);

  function goOut(body) {
    body.leaving = false;
    body.out = true;
    body.held = false;
    body.element.classList.add('gone');
    if (allOut()) cleared();
  }

  function cleared() {
    section.classList.add('cleared');
    sounds.onCleared?.();
  }

  // Every card pops back in where there's room, with a jelly overshoot.
  function bringBack() {
    section.classList.remove('cleared');
    measure();
    const inside = bodies.filter((body) => !body.out);
    for (const body of bodies) {
      if (!body.out) continue;
      body.out = false;
      body.leaving = false;
      body.targetX = body.targetY = 1;
      body.sx = body.sy = 0.4;
      body.svx = body.svy = 2 + Math.random() * 3;
      body.shownAt = clock;
      body.element.classList.remove('gone');
      body.resting = true;
      const index = roomiest(body);
      if (index === undefined) {
        rest(body, false);
        continue;
      }
      body.resting = false;
      scatter(body, inside, strips[index]);
      inside.push(body);
    }
    sounds.onReturn?.();
  }
  peekAgain?.addEventListener('click', bringBack);

  // --- Touch: drag, fling, tap, hold to swell, two fingers to stretch.
  for (const body of bodies) {
    const { element } = body;
    const fingers = new Map();
    let drag = null;
    let pinch = null;
    let holdTimer = 0;

    const pinchSpread = () => {
      const [a, b] = [...fingers.values()];
      return { dx: Math.abs(a.x - b.x), dy: Math.abs(a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };

    function endSwell() {
      clearTimeout(holdTimer);
      const was = body.swell;
      body.swelling = false;
      body.swell = 0;
      return was;
    }

    element.addEventListener('pointerdown', (event) => {
      if (body.out || body.leaving) return;
      event.stopPropagation();
      element.setPointerCapture(event.pointerId);
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      body.held = true;
      if (fingers.size === 1) {
        drag = { startX: event.clientX, startY: event.clientY, lastT: event.timeStamp, vx: 0, vy: 0, moved: false };
        clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          if (!drag || drag.moved || pinch) return;
          body.swelling = true;
          sounds.onSwell?.(body.index);
        }, HOLD_MS);
      } else if (fingers.size === 2) {
        endSwell();
        if (drag) drag.moved = true;
        pinch = { ...pinchSpread(), fromX: body.targetX, fromY: body.targetY };
      }
    });

    element.addEventListener('pointermove', (event) => {
      const finger = fingers.get(event.pointerId);
      if (!finger) return;
      const lastX = finger.x;
      const lastY = finger.y;
      finger.x = event.clientX;
      finger.y = event.clientY;
      if (pinch && fingers.size >= 2) {
        // Each axis follows how far apart the fingers are along it, padded so a nearly level pinch
        // doesn't blow the other axis up.
        const spread = pinchSpread();
        body.targetX = Math.min(PINCH_MAX, Math.max(PINCH_MIN, (pinch.fromX * (spread.dx + 100)) / (pinch.dx + 100)));
        body.targetY = Math.min(PINCH_MAX, Math.max(PINCH_MIN, (pinch.fromY * (spread.dy + 100)) / (pinch.dy + 100)));
        body.x += spread.mx - pinch.mx;
        body.y += spread.my - pinch.my;
        pinch.mx = spread.mx;
        pinch.my = spread.my;
        sounds.onStretch?.(Math.min(1, Math.abs(body.targetX - 1) + Math.abs(body.targetY - 1)));
        return;
      }
      if (!drag) return;
      const dt = Math.max(1, event.timeStamp - drag.lastT) / 1000;
      drag.vx += ((event.clientX - lastX) / dt - drag.vx) * 0.5;
      drag.vy += ((event.clientY - lastY) / dt - drag.vy) * 0.5;
      body.x += event.clientX - lastX;
      body.y += event.clientY - lastY;
      drag.lastT = event.timeStamp;
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > TAP_PX) {
        drag.moved = true;
        if (body.swelling) endSwell();
      }
    });

    const release = (event) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.delete(event.pointerId);
      if (pinch) {
        if (fingers.size < 2) {
          // Letting go of the stretch: it springs back with a slap.
          const stretched = Math.abs(body.targetX - 1) + Math.abs(body.targetY - 1);
          body.targetX = body.targetY = 1;
          pinch = null;
          sounds.onStretch?.(0);
          if (stretched > 0.15) sounds.onSnap?.(Math.min(1, stretched), body.index);
        }
        if (fingers.size > 0) return;
        body.held = false;
        drag = null;
        return;
      }
      if (fingers.size > 0) return;
      body.held = false;
      const swelled = endSwell();
      if (!drag) return;
      const { vx, vy, moved } = drag;
      drag = null;
      if (swelled > 0) {
        open(body, true);
      } else if (!moved) {
        open(body);
      } else {
        throwBody(body, vx, vy);
        sounds.onFling?.(body.index);
      }
    };
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
    // Section-level touches pull back up to Jack; a card being dragged mustn't count as one.
    element.addEventListener('touchstart', (event) => event.stopPropagation(), { passive: true });
    element.addEventListener('touchmove', (event) => event.stopPropagation(), { passive: true });
  }

  function throwBody(body, vx, vy) {
    const speed = Math.hypot(vx, vy);
    if (speed > EXIT_SPEED) {
      body.leaving = true;
      body.vx = vx;
      body.vy = vy;
      return;
    }
    const scale = speed > MAX_FLING_SPEED ? MAX_FLING_SPEED / speed : 1;
    body.vx = vx * scale;
    body.vy = vy * scale;
  }

  // --- Open: the card's point, big in the middle. Fling it, or tap outside, to send it back.
  function open(body, popped = false) {
    if (openBody) close(0, 0);
    openBody = body;
    body.away = true;
    body.element.classList.add('gone');
    openedTitle.textContent = body.element.textContent;
    openedDetail.textContent = body.element.dataset.detail;
    const shot = body.element.dataset.shot;
    openedShot.hidden = !shot;
    if (shot) {
      openedShotImage.src = shotSrc(shot);
      openedShotImage.alt = body.element.textContent;
    }
    if (body.element.dataset.source) {
      const mark = document.createElement('sup');
      mark.textContent = body.element.dataset.source;
      openedDetail.append(mark);
    }
    // The website card carries a way into the small-business corner.
    opened.classList.toggle('popped', popped);
    opened.hidden = false;
    requestAnimationFrame(() => opened.classList.add('shown'));
    section.classList.add('reading');
    sounds.onTap?.(body.index, popped);
  }

  // The card comes back from where the open one was, carrying the throw (a hard one sends it off).
  function close(vx, vy) {
    if (!openBody) return;
    const body = openBody;
    openBody = null;
    const box = opened.getBoundingClientRect();
    const sectionBox = section.getBoundingClientRect();
    body.x = box.left - sectionBox.left + box.width / 2;
    body.y = box.top - sectionBox.top + box.height / 2;
    body.away = false;
    body.sx = body.sy = 1.4;
    body.svx = body.svy = 0;
    body.element.classList.remove('gone');
    throwBody(body, vx || (Math.random() - 0.5) * 600, vy || (Math.random() - 0.5) * 600);
    opened.classList.remove('shown');
    section.classList.remove('reading');
    setTimeout(() => { if (!openBody) opened.hidden = true; }, OPEN_SECONDS * 1000);
  }

  let openDrag = null;
  opened.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    // Grabbing the card would capture the pointer and swallow the link's click.
    if (event.target.closest('[data-corner]')) return;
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
      const { index } = openBody;
      close(vx, vy);
      sounds.onFling?.(index);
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
      // Fetch the app screens while they read the board, so an opened card never shows a blank frame.
      if (!shotsWarmed) {
        shotsWarmed = true;
        bodies.forEach(({ element }) => { if (element.dataset.shot) new Image().src = shotSrc(element.dataset.shot); });
      }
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
      // An emptied board is full again next visit.
      if (allOut()) setTimeout(bringBack, 600);
    },
  };
}
