'use client';

// Beat 3's stage: Jack at his little desk, four trays, and one stream of paper per app flying in to be sorted.
// Everything is posed from the shared clock each frame (refs only, no React state), so pause is just "stop the clock".
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { SORT_SECONDS, type PropName, type SweepItem, type SweepScript } from './script';
import s from './sweep.module.css';

export const PROPS_URL = '/portal/models/sweep-props.glb';
export const JACK_URL = '/portal/models/jack-sweep.glb';

/** Warm both models while the owner is still picking apps. */
export function preloadSweepModels() {
  useGLTF.preload(PROPS_URL, false, true);
  useGLTF.preload(JACK_URL, false, true);
}

export interface SweepClock {
  /** Sort time in seconds; only moves while running. */
  t: number;
  paused: boolean;
}

interface Props {
  script: SweepScript;
  clock: React.RefObject<SweepClock>;
  /** 'zoom' eases the camera in toward Jack as the cards take over. */
  phase: 'sort' | 'zoom';
  /** DOM pills at the canvas edges, one per stream slot; the canvas keeps them level with where items appear. */
  slotRefs: React.RefObject<(HTMLElement | null)[]>;
}

const DESK_TOP = 0.151;
const TRAY_X = [-0.165, -0.055, 0.055, 0.165];
const TRAY_Z = 0.088;
const READ_SPOT = new THREE.Vector3(0, DESK_TOP + 0.003, -0.03);
const ROW_Y = [0.5, 0.37, 0.25];
const PILE_STEP = 0.0055;
const PILE_SHOWN = 5;
const UPRIGHT: PropName[] = ['star_small', 'speech_bubble'];
const TARGET = new THREE.Vector3(0, 0.2, -0.03);
const ELEVATION = THREE.MathUtils.degToRad(19);
const FOV = 30;
const FIT = { halfW: 0.285, halfH: 0.24 };

export default function SweepCanvas(props: Props) {
  return (
    <Canvas
      className={s.canvas}
      dpr={[1, 2]}
      camera={{ fov: FOV, near: 0.05, far: 20, position: [0, 0.6, 1.3] }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, powerPreference: 'high-performance' }}
    >
      <Suspense fallback={null}>
        <Studio />
        <Stage {...props} />
        <ContactShadows position={[0, 0.001, 0]} scale={[1.1, 0.7]} blur={2.6} far={0.45} opacity={0.6} resolution={512} frames={1} color="#000000" />
      </Suspense>
    </Canvas>
  );
}

function Studio() {
  return (
    <>
      <ambientLight intensity={0.25} />
      <directionalLight position={[-1.6, 3, 2.2]} intensity={1.6} color="#fff6ec" />
      <directionalLight position={[2, 1.2, -1.8]} intensity={0.9} color="#ffcf9e" />
      <Environment resolution={256} frames={1} environmentIntensity={1.6}>
        <Lightformer form="rect" intensity={2.4} color="#fff6ea" position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={2} color="#ffffff" position={[0, 2, 5]} scale={[5, 2, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#ffd2a6" position={[-4, 2, 2]} rotation-y={Math.PI / 2} scale={[3, 2, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#cfe0ff" position={[4, 1.5, 1]} rotation-y={-Math.PI / 2} scale={[3, 1.5, 1]} />
        <Lightformer form="ring" intensity={1.2} color="#ffb866" position={[0, 2, -4]} scale={2} />
      </Environment>
    </>
  );
}

// Same line icons as the app (24px grid), drawn onto little plates in front of each tray.
const TRAY_ICONS = [
  'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 19.5a6 6 0 0 1 12 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 13.8a6 6 0 0 1 3 5.7',
  'M5 11V9.5A3.5 3.5 0 0 1 8.5 6H19M16 3l3 3-3 3M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5M8 21l-3-3 3-3',
  'M12 3.5v17M16 7.5c-.8-1.2-2.2-2-4-2-2.2 0-4 1.2-4 3s1.8 2.6 4 3.2 4 1.4 4 3.3-1.8 3-4 3c-1.8 0-3.3-.8-4-2',
  'm12 4 2.4 5 5.3.7-3.9 3.7 1 5.3L12 16.2l-4.8 2.5 1-5.3-3.9-3.7 5.3-.7z',
];

function useTrayLabels() {
  const made = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.046, 0.046);
    const textures = TRAY_ICONS.map((d) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d')!;
      g.fillStyle = '#1a1c22';
      g.beginPath();
      g.roundRect(4, 4, 120, 120, 30);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.10)';
      g.lineWidth = 3;
      g.stroke();
      g.translate(26, 26);
      g.scale(76 / 24, 76 / 24);
      g.strokeStyle = '#ffb866';
      g.lineWidth = 1.9;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke(new Path2D(d));
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    });
    const mats = textures.map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }));
    return { geo, textures, mats };
  }, []);
  useEffect(() => () => {
    made.geo.dispose();
    made.textures.forEach((t) => t.dispose());
    made.mats.forEach((m) => m.dispose());
  }, [made]);
  return made;
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function bezier(out: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, u: number) {
  const v = 1 - u;
  return out.set(
    v * v * a.x + 2 * v * u * c.x + u * u * b.x,
    v * v * a.y + 2 * v * u * c.y + u * u * b.y,
    v * v * a.z + 2 * v * u * c.z + u * u * b.z,
  );
}

type Clip = 'idle' | 'typing' | 'lookLeft' | 'lookRight' | 'hop' | 'sitSettle' | 'earTwitch';

function Stage({ script, clock, phase, slotRefs }: Props) {
  const props = useGLTF(PROPS_URL, false, true);
  const jackGltf = useGLTF(JACK_URL, false, true);
  const camera = useThree((st) => st.camera as THREE.PerspectiveCamera);
  const size = useThree((st) => st.size);
  const labels = useTrayLabels();

  const desk = useMemo(() => {
    const d = props.nodes.jack_desk.clone(true);
    d.position.set(0, 0, 0);
    return d;
  }, [props]);
  const trays = useMemo(
    () => [1, 2, 3, 4].map((n, i) => {
      const t = props.nodes[`tray_${n}`].clone(true);
      t.position.set(TRAY_X[i], DESK_TOP, TRAY_Z);
      t.rotation.set(0, 0, 0);
      return t;
    }),
    [props],
  );
  const pieces = useMemo(
    () => script.items.map((item) => {
      const o = props.nodes[item.prop].clone(true);
      o.visible = false;
      return o;
    }),
    [props, script],
  );

  const jack = useMemo(() => {
    const j = cloneSkinned(jackGltf.scene);
    // He sits on a hidden stool behind the desk so his chest and paws clear the tabletop.
    j.position.set(0, 0.035, -0.205);
    j.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.frustumCulled = false; });
    return j;
  }, [jackGltf]);
  const mixer = useMemo(() => new THREE.AnimationMixer(jack), [jack]);
  const actions = useMemo(() => {
    const out = {} as Record<Clip, THREE.AnimationAction>;
    for (const clip of jackGltf.animations) out[clip.name as Clip] = mixer.clipAction(clip);
    return out;
  }, [jackGltf, mixer]);
  useEffect(() => () => { mixer.stopAllAction(); mixer.uncacheRoot(jack); }, [mixer, jack]);

  const director = useRef<Director>({ current: null, oneShotUntil: 0, nextLookAt: 0, prevT: -1, cheered: false });
  const zoomStart = useRef<number | null>(null);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), p: new THREE.Vector3(), cam: new THREE.Vector3() }), []);
  const fit = useRef({ dist: 1.3, halfVisW: 0.4 });

  // Frame the desk for whatever shape the canvas is: portrait phones fit the width, wide screens the height.
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const dist = Math.max(FIT.halfW / (tanHalf * aspect), FIT.halfH / tanHalf);
    fit.current = { dist, halfVisW: tanHalf * aspect * dist };
  }, [size]);

  const play = (name: Clip, opts?: PlayOpts) => playClip(director.current, actions, name, opts);

  useEffect(() => {
    play('sitSettle', { once: true, fade: 0.01 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions]);

  useFrame((_, delta) => {
    const { t, paused } = clock.current;
    const now = performance.now();
    const d = director.current;
    const { dist, halfVisW } = fit.current;

    // Camera: a low three-quarter look at the desk, easing in toward Jack when the cards take over.
    let z = 0;
    if (phase === 'zoom') {
      zoomStart.current ??= now;
      z = easeInOut(clamp01((now - zoomStart.current) / 1000));
    }
    const camDist = THREE.MathUtils.lerp(dist, dist * 0.42, z);
    tmp.cam.copy(TARGET).lerp(tmp.a.set(0, 0.33, -0.2), z);
    camera.position.set(tmp.cam.x, tmp.cam.y + Math.sin(ELEVATION) * camDist, tmp.cam.z + Math.cos(ELEVATION) * camDist);
    camera.lookAt(tmp.cam);

    // Edge pills sit level with where their stream appears.
    const pills = slotRefs.current;
    if (pills) {
      for (let slot = 0; slot < pills.length; slot++) {
        const el = pills[slot];
        if (!el) continue;
        tmp.p.set(0, ROW_Y[Math.floor(slot / 2)], 0).project(camera);
        const live = script.items.some((it) => it.row * 2 + (it.side === 1 ? 1 : 0) === slot && t >= it.spawn - 0.15 && t < it.spawn + 0.45);
        placePill(el, ((1 - tmp.p.y) / 2) * size.height, live);
      }
    }

    // Jack: settle in, type while sorting, glance toward each new stream, hop when it's all filed.
    if (now >= d.oneShotUntil) {
      const base: Clip = paused || t <= 0 || t >= SORT_SECONDS ? 'idle' : 'typing';
      if (d.cheered || t < SORT_SECONDS) play(base);
    }
    if (!paused && t >= SORT_SECONDS && !d.cheered) {
      d.cheered = true;
      play('hop', { once: true, fade: 0.2 });
    }
    if (!paused && t > d.prevT && now >= d.nextLookAt && t < SORT_SECONDS - 1) {
      const fresh = script.items.find((it) => it.spawn > d.prevT && it.spawn <= t);
      if (fresh) {
        // His lookLeft turns toward his own left, which is the screen's right.
        play(fresh.side === 1 ? 'lookLeft' : 'lookRight', { once: true, fade: 0.25, speed: 1.5 });
        d.nextLookAt = now + 2600;
      }
    }
    d.prevT = t;
    mixer.update(Math.min(delta, 0.05));

    // Trays give a little squash when something lands in them.
    const doneCount = [0, 0, 0, 0];
    const lastDone = [-9, -9, -9, -9];
    for (const it of script.items) {
      if (it.done <= t) {
        doneCount[it.tray] += 1;
        lastDone[it.tray] = Math.max(lastDone[it.tray], it.done);
      }
    }
    trays.forEach((tray, i) => {
      const k = t - lastDone[i];
      tray.scale.set(1, k < 0.28 ? 1 - 0.22 * Math.sin((k / 0.28) * Math.PI) : 1, 1);
    });

    const bob = paused ? now / 1000 : 0;
    script.items.forEach((it, i) => poseItem(pieces[i], it, t, doneCount[it.tray], halfVisW, bob, tmp));
  });

  return (
    <group>
      <primitive object={desk} />
      {trays.map((tray, i) => <primitive key={i} object={tray} />)}
      {labels.mats.map((mat, i) => (
        <mesh key={i} geometry={labels.geo} material={mat} position={[TRAY_X[i], 0.104, 0.1335]} />
      ))}
      <primitive object={jack} />
      {pieces.map((p, i) => <primitive key={i} object={p} />)}
    </group>
  );
}

interface Director { current: Clip | null; oneShotUntil: number; nextLookAt: number; prevT: number; cheered: boolean }
interface PlayOpts { once?: boolean; fade?: number; speed?: number }

/** Crossfade Jack into a clip. One-shots note when they end so the frame loop can hand back to his base clip. */
function playClip(d: Director, actions: Record<Clip, THREE.AnimationAction>, name: Clip, { once = false, fade = 0.3, speed = 1 }: PlayOpts = {}) {
  const next = actions[name];
  if (!next) return;
  if (d.current === name && !once) return;
  const prev = d.current ? actions[d.current] : null;
  next.reset();
  next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
  next.clampWhenFinished = once;
  next.timeScale = speed;
  next.setEffectiveWeight(1);
  next.play();
  if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
  else next.fadeIn(fade);
  d.current = name;
  d.oneShotUntil = once ? performance.now() + (next.getClip().duration / speed - fade) * 1000 : 0;
}

function placePill(el: HTMLElement, top: number, live: boolean) {
  el.style.top = `${top}px`;
  const flag = live ? '1' : '0';
  if (el.dataset.live !== flag) el.dataset.live = flag;
}

function poseItem(
  o: THREE.Object3D, it: SweepItem, t: number, trayDone: number, halfVisW: number, bob: number,
  tmp: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; p: THREE.Vector3 },
) {
  if (t < it.spawn) { o.visible = false; return; }
  const upright = UPRIGHT.includes(it.prop);
  const seat = tmp.b.set(READ_SPOT.x + it.jitter * 0.07, READ_SPOT.y + (it.id % 2) * 0.004, READ_SPOT.z + it.jitter * 0.012);

  if (t >= it.done) {
    // In the tray: only the top few of each pile show, so a busy tray never towers.
    const level = it.pileIndex - Math.max(0, trayDone - PILE_SHOWN);
    if (level < 0) { o.visible = false; return; }
    o.visible = true;
    o.position.set(TRAY_X[it.tray] + Math.sin(it.id * 7.1) * 0.006, DESK_TOP + 0.006 + level * PILE_STEP, TRAY_Z + Math.cos(it.id * 3.3) * 0.005);
    o.rotation.set(upright ? -Math.PI / 2 : 0, Math.sin(it.id * 5.7) * 0.25, 0);
    o.scale.setScalar(1);
    return;
  }

  o.visible = true;
  const hover = bob ? Math.sin(bob * 3 + it.id) * 0.006 : 0;

  if (t < it.land) {
    // Flying in from its app's edge on a high arc, tumbling a little, slowing as it lands.
    const u = easeOut(clamp01((t - it.spawn) / (it.land - it.spawn)));
    const from = tmp.a.set(it.side * (halfVisW + 0.07), ROW_Y[it.row], 0.02);
    const ctrl = tmp.c.set((from.x + seat.x) * 0.45, Math.max(from.y, seat.y) + 0.2, 0.06);
    bezier(o.position, from, ctrl, seat, u);
    o.position.y += hover;
    const spin = (1 - u) * (1 - u);
    o.rotation.set(upright ? 0 : 0.95 * (1 - u) + 0.2 * Math.sin(u * Math.PI), spin * it.side * -2.2, spin * it.side * 0.6);
    o.scale.setScalar(THREE.MathUtils.lerp(1.55, 1.3, u));
    return;
  }

  if (t < it.lift) {
    // On the desk in front of him while he reads it: a small landing squash.
    const k = t - it.land;
    o.position.copy(seat);
    o.position.y += hover;
    o.rotation.set(0, it.jitter * 0.3, 0);
    const squash = k < 0.16 ? Math.sin((k / 0.16) * Math.PI) * 0.12 : 0;
    o.scale.set(1.3 + squash, 1.3 - squash, 1.3 + squash);
    return;
  }

  // Hopping into its tray.
  const u = easeInOut(clamp01((t - it.lift) / (it.done - it.lift)));
  const level = Math.min(it.pileIndex, PILE_SHOWN - 1);
  const dest = tmp.a.set(TRAY_X[it.tray], DESK_TOP + 0.006 + level * PILE_STEP, TRAY_Z);
  const ctrl = tmp.c.set((seat.x + dest.x) / 2, Math.max(seat.y, dest.y) + 0.11, (seat.z + dest.z) / 2);
  bezier(o.position, seat, ctrl, dest, u);
  o.position.y += hover;
  o.rotation.set(upright ? -Math.PI / 2 * u : 0, it.jitter * 0.3 * (1 - u), 0);
  o.scale.setScalar(THREE.MathUtils.lerp(1.3, 1, u));
}
