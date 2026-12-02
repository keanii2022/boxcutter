// Goo Jack's life and his touchable shape. He's drawn by the goo shader (catShape in
// goo-shaders.js); this drives his pose uniforms (blinks, looking, tail, ears) and gives touches a
// rough copy of his shape to land on, since the box's hit box doesn't fit a cat.
import * as THREE from 'three';
import { createSpring, stepSpring } from './springs.js';

const randomBetween = (min, max) => min + Math.random() * (max - min);

// Rough cat in cat space, matching catShape's big pieces: haunches, chest, head.
const PARTS = [
  { center: new THREE.Vector3(0, 0.29, -0.06), radii: new THREE.Vector3(0.37, 0.3, 0.33) },
  { center: new THREE.Vector3(0, 0.56, 0.06), radii: new THREE.Vector3(0.23, 0.3, 0.21) },
  { center: new THREE.Vector3(0, 1.08, 0.07), radii: new THREE.Vector3(0.27, 0.23, 0.23) },
];
const scaled = new THREE.Vector3();
const scaledSq = new THREE.Vector3();

function ellipsoid(q, center, radii) {
  scaled.subVectors(q, center).divide(radii);
  const k0 = scaled.length();
  scaledSq.subVectors(q, center).divide(radii).divide(radii);
  return (k0 * (k0 - 1)) / Math.max(scaledSq.length(), 1e-6);
}

const BLINK_SECONDS = 0.14;
// Looking down is limited more than up: tipped forward, his ears point at you and the face hides.
const LOOK_LIMIT = { yaw: 0.6, up: 0.28, down: 0.14 };

export function createGooJack(goo) {
  const head = { yaw: createSpring(0.35, 0.75), pitch: createSpring(0.35, 0.75), tilt: createSpring(0.6, 0.6) };
  const ears = createSpring(0.12, 0.3);
  const tailFlick = createSpring(0.5, 0.35);
  const look = { yaw: 0, pitch: 0, tilt: 0, nextAt: 1 };
  const blink = { startedAt: -1, nextAt: 1.5, double: false };
  let nextEarTwitchAt = 3;
  let nextTailFlickAt = 4;
  const cat = new THREE.Vector3();
  const box = new THREE.Box3();
  const step = new THREE.Vector3();

  // Goo-local to cat space, the same as toCat in the shader.
  function toCat(p, out) {
    out.copy(p);
    out.y -= goo.uCatFloor.value;
    const c = Math.cos(goo.uCatFacing.value);
    const s = Math.sin(goo.uCatFacing.value);
    const x = out.x;
    out.x = c * x + s * out.z;
    out.z = -s * x + c * out.z;
    return out;
  }

  function distance(localPoint) {
    toCat(localPoint, cat);
    let d = Infinity;
    for (const part of PARTS) d = Math.min(d, ellipsoid(cat, part.center, part.radii));
    return Math.max(d, -cat.y);
  }

  return {
    // Ray in goo-local space; writes where it lands on him into out.
    hit(ray, out) {
      const floor = goo.uCatFloor.value;
      box.min.set(-0.5, floor, -0.5);
      box.max.set(0.5, floor + 1.5, 0.5);
      if (!ray.intersectBox(box, out)) return false;
      step.copy(ray.direction).normalize();
      for (let i = 0; i < 48; i++) {
        const d = distance(out);
        if (d < 0.004) return true;
        out.addScaledVector(step, Math.max(d, 0.004));
        if (!box.containsPoint(out)) return false;
      }
      return false;
    },

    normal(localPoint, out) {
      const e = 0.01;
      const at = (dx, dy, dz) => distance(step.set(localPoint.x + dx, localPoint.y + dy, localPoint.z + dz));
      return out.set(at(e, 0, 0) - at(-e, 0, 0), at(0, e, 0) - at(0, -e, 0), at(0, 0, e) - at(0, 0, -e)).normalize();
    },

    // A poke: he blinks and flicks his ears.
    poked(now) {
      blink.startedAt = now;
      blink.nextAt = now + randomBetween(2.5, 5);
      ears.v += 9;
    },

    // pointer: { x, y } in NDC when a finger or cursor is over the page, else null.
    update(now, dt, pointer, shy) {
      // Looking: follow the finger or cursor; otherwise glance around now and then, mostly at you.
      if (pointer) {
        const away = shy ? -0.6 : 1;
        look.yaw = THREE.MathUtils.clamp(pointer.x * 0.7 * away, -LOOK_LIMIT.yaw, LOOK_LIMIT.yaw);
        // Negative pitch tips his chin up.
        look.pitch = THREE.MathUtils.clamp(-(pointer.y + 0.1) * 0.4, -LOOK_LIMIT.up, LOOK_LIMIT.down);
        look.nextAt = now + 1.5;
      } else if (now >= look.nextAt) {
        const atYou = Math.random() < 0.45;
        look.yaw = atYou ? 0 : randomBetween(-0.45, 0.45);
        look.pitch = atYou ? 0 : randomBetween(-0.12, 0.12);
        look.tilt = Math.random() < 0.25 ? randomBetween(-0.22, 0.22) : 0;
        look.nextAt = now + randomBetween(1.8, 4.5);
      }
      stepSpring(head.yaw, look.yaw, dt);
      stepSpring(head.pitch, look.pitch, dt);
      stepSpring(head.tilt, look.tilt, dt);

      // Blinking: quick, irregular, sometimes twice.
      if (now >= blink.nextAt) {
        blink.startedAt = now;
        blink.double = Math.random() < 0.2;
        blink.nextAt = now + (blink.double ? 0.32 : randomBetween(2.5, 6));
      }
      const since = (now - blink.startedAt) / BLINK_SECONDS;
      const closed = since >= 0 && since < 1 ? Math.sin(since * Math.PI) : 0;

      if (now >= nextEarTwitchAt) {
        ears.v += randomBetween(5, 9);
        nextEarTwitchAt = now + randomBetween(3, 8);
      }
      stepSpring(ears, 0, dt);
      if (now >= nextTailFlickAt) {
        tailFlick.v += randomBetween(-6, 6);
        nextTailFlickAt = now + randomBetween(2.5, 6);
      }
      stepSpring(tailFlick, 0, dt);

      goo.uCatHead.value.set(head.yaw.x, head.pitch.x, head.tilt.x);
      goo.uCatBlink.value = closed;
      goo.uCatEars.value = THREE.MathUtils.clamp(ears.x, -1, 1);
      goo.uCatTail.value = THREE.MathUtils.clamp(Math.sin(now * 1.1) * 0.5 + Math.sin(now * 0.37) * 0.3 + tailFlick.x, -1.4, 1.4);
    },
  };
}
