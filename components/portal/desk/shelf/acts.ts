// Each desk object acts out its job. Poses are pure functions of time so idle (small) and tap (full)
// share one script, and everything is set relative to the model's rest pose.
import * as THREE from 'three';
import type { ToolId } from './tools';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ramp = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const back = (x: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
/** 0 → 1 → 0 across [a, b]. */
const bump = (t: number, a: number, b: number) => Math.sin(Math.PI * ramp(t, a, b));
/** Rise over [a, b], hold, fall over [c, d]. */
const hold = (t: number, a: number, b: number, c: number, d: number, rise = back) => (t < c ? rise(ramp(t, a, b)) : 1 - easeInOut(ramp(t, c, d)));

interface Rest {
  node: THREE.Object3D;
  p: THREE.Vector3;
  r: THREE.Euler;
  s: THREE.Vector3;
}

export interface Rig {
  id: ToolId;
  parts: Record<string, Rest>;
  glow: THREE.MeshStandardMaterial[];
  light?: THREE.PointLight;
}

export const DURATION: Record<ToolId, { full: number; idle: number }> = {
  brain: { full: 1.6, idle: 1.6 },
  leads: { full: 1.5, idle: 1.6 },
  boomerang: { full: 1.15, idle: 1.2 },
  reviews: { full: 1.6, idle: 1.3 },
  quotes: { full: 1.6, idle: 1.5 },
  posts: { full: 1.3, idle: 1.2 },
  money: { full: 1.5, idle: 1.2 },
};

const PART_NAMES: Record<ToolId, string[]> = {
  brain: ['brain_folds', 'brain_core'],
  leads: ['magnifier', 'shop_1_window', 'shop_2_window', 'shop_3_window'],
  boomerang: ['boomerang_body'],
  reviews: ['star', 'star_bubble', 'star_sparkle'],
  quotes: ['printer_paper', 'printer_button', 'printer_body'],
  posts: ['camera_lens', 'camera_flash', 'camera_button', 'camera_body'],
  money: ['jar_fill', 'jar_coin_1', 'jar_coin_2', 'jar_coin_3'],
};

const WARM = new THREE.Color('#ffb866');
const THOUGHT = new THREE.Color('#ff6f96');

/** Finds the moving parts, remembers their rest pose, and gives glowing parts their own material. */
export function makeRig(id: ToolId, root: THREE.Object3D): Rig {
  const parts: Record<string, Rest> = {};
  for (const name of PART_NAMES[id]) {
    const node = root.getObjectByName(name);
    if (node) parts[name] = { node, p: node.position.clone(), r: node.rotation.clone(), s: node.scale.clone() };
  }
  const glow: THREE.MeshStandardMaterial[] = [];
  const glowNames = id === 'leads' ? ['shop_1_window', 'shop_2_window', 'shop_3_window'] : id === 'posts' ? ['camera_flash'] : id === 'brain' ? ['brain_folds'] : [];
  for (const name of glowNames) {
    const node = root.getObjectByName(name);
    node?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.emissive = (id === 'brain' ? THOUGHT : WARM).clone();
      m.emissiveIntensity = 0;
      mesh.material = m;
      glow.push(m);
    });
  }
  const rig: Rig = { id, parts, glow };
  if (id === 'posts') {
    const light = new THREE.PointLight('#fff4e0', 0, 2.2, 2);
    const flash = parts.camera_flash?.node;
    if (flash) {
      light.position.set(0, 0.05, 0.25);
      flash.add(light);
      rig.light = light;
    }
  }
  if (id === 'money') for (const n of ['jar_coin_1', 'jar_coin_2', 'jar_coin_3']) if (parts[n]) parts[n].node.visible = false;
  if (id === 'reviews') for (const n of ['star_bubble', 'star_sparkle']) if (parts[n]) parts[n].node.scale.setScalar(0.0001);
  return rig;
}

export function disposeRig(rig: Rig) {
  rig.glow.forEach((m) => m.dispose());
  rig.light?.removeFromParent();
  rig.light?.dispose();
}

function reset(rig: Rig) {
  for (const k in rig.parts) {
    const { node, p, r, s } = rig.parts[k];
    node.position.copy(p);
    node.rotation.copy(r);
    node.scale.copy(s);
  }
}

/**
 * Poses the rig at time t (seconds) of an act. full = the tap version; otherwise the small idle one.
 * Returns false once the act is over and the rig is back at rest.
 */
export function pose(rig: Rig, t: number | null, full: boolean): boolean {
  reset(rig);
  const P = rig.parts;
  const dur = full ? DURATION[rig.id].full : DURATION[rig.id].idle;
  const live = t !== null && t < dur;
  const k = live ? t : dur + 1;

  switch (rig.id) {
    case 'brain': {
      const halves = [P.brain_folds?.node, P.brain_core?.node];
      let beat: number;
      let glow: number;
      let turn = 0;
      if (full) {
        // Two quick beats as the signals land, a full turn while it thinks, then it settles.
        beat = 0.08 * bump(k, 0.04, 0.28) + 0.05 * bump(k, 0.3, 0.56);
        glow = hold(k, 0, 0.18, 0.95, 1.55, easeOut);
        turn = Math.PI * 2 * easeInOut(ramp(k, 0.2, 1.5));
      } else {
        beat = 0.035 * bump(k, 0, 0.9);
        glow = 0.45 * bump(k, 0, 1.4);
        turn = 0.18 * Math.sin(Math.PI * 2 * ramp(k, 0, 1.6));
      }
      for (const n of halves) {
        if (!n) continue;
        n.scale.multiplyScalar(1 + beat);
        n.rotation.y += turn;
      }
      rig.glow.forEach((m) => (m.emissiveIntensity = 0.55 * glow));
      break;
    }
    case 'leads': {
      const glass = P.magnifier?.node;
      const rest = P.magnifier?.p;
      let gx = rest ? rest.x : 0;
      let on = 0;
      if (glass && rest) {
        if (full) {
          // Hop left, glide across all three shops, settle back.
          const a = easeInOut(ramp(k, 0, 0.3));
          const b = easeInOut(ramp(k, 0.3, 1.15));
          const c = easeInOut(ramp(k, 1.15, 1.5));
          gx = rest.x + (-0.3 - rest.x) * a + 0.6 * b + (rest.x - 0.3) * c;
          glass.position.y += 0.05 * bump(k, 0, 1.5) + 0.012 * Math.sin(k * 14) * bump(k, 0.3, 1.15);
          glass.rotation.z += 0.12 * Math.sin(k * 5) * bump(k, 0, 1.5);
          on = bump(k, 0, 1.5) > 0 ? Math.min(1, bump(k, 0, 1.5) * 2.5) : 0;
        } else {
          gx = rest.x + (0.0 - rest.x) * bump(k, 0, 1.6);
          glass.position.y += 0.03 * bump(k, 0, 1.6);
          on = Math.min(1, bump(k, 0, 1.6) * 2) * 0.8;
        }
        glass.position.x = gx;
      }
      const shopX = [-0.27, 0, 0.27];
      rig.glow.forEach((m, i) => {
        const near = Math.exp(-Math.pow((gx - shopX[i]) / 0.13, 2));
        m.emissiveIntensity = 0.06 + 2.4 * near * on;
      });
      break;
    }
    case 'boomerang': {
      const b = P.boomerang_body;
      if (b) {
        if (full) {
          const p = easeInOut(ramp(k, 0, dur));
          const th = 2 * Math.PI * p;
          // A tight loop out over the open desk to the left and back to the same spot.
          b.node.position.x = b.p.x - 0.36 * Math.sin(th);
          b.node.position.z = b.p.z - 0.3 * (1 - Math.cos(th)) * 0.5;
          b.node.position.y = b.p.y + 0.16 * Math.sin(Math.PI * p);
          b.node.rotation.y = b.r.y + Math.PI * 4 * p;
          b.node.rotation.z = b.r.z + 0.35 * Math.sin(th);
        } else {
          b.node.position.y = b.p.y + 0.05 * bump(k, 0, 1.2);
          b.node.rotation.y = b.r.y + 0.9 * Math.sin(Math.PI * 2 * ramp(k, 0, 1.2)) * bump(k, 0, 1.2);
          b.node.rotation.x = b.r.x + 0.08 * bump(k, 0, 1.2);
        }
      }
      break;
    }
    case 'reviews': {
      const star = P.star;
      if (star) {
        if (full) {
          star.node.rotation.y = star.r.y + Math.PI * 2 * easeOut(ramp(k, 0, 0.75));
          star.node.position.y = star.p.y + 0.06 * bump(k, 0, 0.75);
        } else {
          star.node.rotation.y = star.r.y + Math.PI * 2 * easeInOut(ramp(k, 0, 1.0));
        }
      }
      const sp = P.star_sparkle;
      if (sp) {
        const s = full ? bump(k, 0.35, 1.0) : bump(k, 0.5, 1.1) * 0.7;
        sp.node.scale.copy(sp.s).multiplyScalar(Math.max(0.0001, s));
        sp.node.rotation.y = sp.r.y + k * 3;
      }
      const bb = P.star_bubble;
      if (bb) {
        const s = full ? hold(k, 0.35, 0.6, 1.25, 1.55) : 0;
        bb.node.scale.copy(bb.s).multiplyScalar(Math.max(0.0001, s));
      }
      break;
    }
    case 'quotes': {
      const paper = P.printer_paper;
      const body = P.printer_body;
      const feed = full ? 0.22 : 0.06;
      // Paper comes out in small ticks, like a real thermal printer.
      const f = full ? hold(k, 0.15, 0.95, 1.2, 1.55, (x) => x) : bump(k, 0.1, 1.5);
      const ticks = f + 0.02 * Math.sin(f * 60);
      if (paper) paper.node.position.y = paper.p.y + feed * clamp01(ticks);
      if (body) body.node.position.x = body.p.x + 0.003 * Math.sin(k * 90) * bump(k, 0.15, full ? 0.95 : 1.4);
      P.printer_button?.node.position.setY(P.printer_button.p.y - 0.012 * bump(k, 0, 0.18));
      break;
    }
    case 'posts': {
      const lens = P.camera_lens;
      if (lens) lens.node.rotation.z = lens.r.z + (full ? 1.1 * bump(k, 0, 0.55) : 0.7 * Math.sin(Math.PI * 2 * ramp(k, 0, 1.2)) * bump(k, 0, 1.2));
      const shot = full ? 0.5 : 0.75;
      P.camera_button?.node.position.setY(P.camera_button.p.y - 0.014 * bump(k, shot - 0.08, shot + 0.06));
      const flash = full ? Math.pow(bump(k, shot, shot + 0.28), 2) : 0.35 * Math.pow(bump(k, shot, shot + 0.22), 2);
      rig.glow.forEach((m) => (m.emissiveIntensity = 5 * flash));
      if (rig.light) rig.light.intensity = 9 * flash;
      const body = P.camera_body;
      if (body) body.node.scale.y = body.s.y * (1 - 0.03 * bump(k, shot - 0.05, shot + 0.12));
      break;
    }
    case 'money': {
      const n = full ? 3 : 1;
      for (let i = 0; i < 3; i++) {
        const c = P[`jar_coin_${i + 1}`];
        if (!c) continue;
        const t0 = 0.1 + i * 0.18;
        const ft = k - t0;
        const startY = c.p.y - i * 0.11;
        const y = startY - 0.5 * 9.8 * 0.35 * ft * ft;
        c.node.visible = i < n && ft > 0 && y > 0.33;
        c.node.position.y = Math.max(0.33, y);
        c.node.rotation.y = c.r.y + ft * 6;
      }
      const fill = P.jar_fill;
      if (fill) {
        const rise = full ? 0.22 * hold(k, 0.35, 1.1, 10, 11, easeOut) : 0;
        const kick = 0.04 * bump(k, full ? 0.3 : 0.38, full ? 0.6 : 0.65);
        fill.node.scale.y = fill.s.y * (1 + rise + kick);
      }
      break;
    }
  }
  if (!live) {
    if (rig.id === 'leads') rig.glow.forEach((m) => (m.emissiveIntensity = 0.06));
    if (rig.id === 'posts') {
      rig.glow.forEach((m) => (m.emissiveIntensity = 0));
      if (rig.light) rig.light.intensity = 0;
    }
  }
  return live;
}
