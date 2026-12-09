'use client';

// One WebGL canvas for the brain card and the six tool tiles. drei's View cuts the canvas into a window over each tile, so every
// object gets its own camera and light without seven GPU contexts. The canvas sits fixed over the page
// (under the header and tab bar) and never takes touches: the tiles underneath handle every gesture and
// steer the objects through GridHandle.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera, View, useGLTF } from '@react-three/drei';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { disposeRig, makeRig, pose, type Rig } from './acts';
import { SHELF_TOOLS, type ShelfTool, type ToolId } from './tools';

export const SHELF_MODEL = '/portal/models/desk-shelf.glb';

export interface GridHandle {
  act: (id: ToolId, full?: boolean) => void;
  press: (id: ToolId, down: boolean) => void;
  /** Finger offset across the tile, -1..1 each way. The object leans toward it. */
  lean: (id: ToolId, x: number, y: number) => void;
  flip: (id: ToolId, over: boolean) => void;
  /** Everything but `id` ducks away; used right before opening a tool. */
  leave: (id: ToolId) => void;
  /** Keeps frames coming for a while (CSS motion the canvas has to follow). */
  kick: (ms: number) => void;
}

interface Props {
  tracks: Record<ToolId, RefObject<HTMLElement | null>>;
  handleRef: RefObject<GridHandle | null>;
  onReady: () => void;
}

interface Runtime {
  rig: Rig | null;
  act: { start: number; full: boolean } | null;
  press: number;
  pressV: number;
  pressTarget: number;
  leanX: number;
  leanY: number;
  leanTX: number;
  leanTY: number;
  /** 0 = showing, 1 = gone (flipped over or ducking away). */
  hide: number;
  hideTarget: number;
  bornAt: number;
}

const ELEVATION = THREE.MathUtils.degToRad(17);
const FOV = 28;
const makeRuntime = () =>
  Object.fromEntries(
    SHELF_TOOLS.map((t) => [t.id, { rig: null, act: null, press: 1, pressV: 0, pressTarget: 1, leanX: 0, leanY: 0, leanTX: 0, leanTY: 0, hide: 0, hideTarget: 0, bornAt: 0 }]),
  ) as Record<ToolId, Runtime>;
const back = (x: number) => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);

export default function GridCanvas(props: Props) {
  return createPortal(
    <Canvas
      // Inline because R3F's own inline position would beat a class.
      style={{ position: 'fixed', inset: 0, zIndex: 15, pointerEvents: 'none' }}
      dpr={[1, 2]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true, toneMapping: THREE.NeutralToneMapping, powerPreference: 'high-performance' }}
    >
      <Suspense fallback={null}>
        <Tiles {...props} />
      </Suspense>
    </Canvas>,
    document.body,
  );
}

function Tiles({ tracks, handleRef, onReady }: Props) {
  const { scene: gltf } = useGLTF(SHELF_MODEL, false, true);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);

  // A soft studio reflection made locally, so nothing is fetched from a CDN.
  const env = useMemo(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pm.fromScene(room, 0.04).texture;
    room.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    pm.dispose();
    return tex;
  }, [gl]);
  useEffect(() => () => env.dispose(), [env]);

  const roots = useMemo(() => {
    const copy = gltf.clone(true);
    const out = {} as Record<ToolId, THREE.Object3D>;
    for (const t of SHELF_TOOLS) {
      const r = copy.getObjectByName(t.id);
      if (!r) continue;
      r.removeFromParent();
      r.position.set(0, 0, 0);
      r.rotation.set(0, 0, 0);
      out[t.id] = r;
    }
    copy.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.name === 'glass') {
        m.transparent = true;
        m.depthWrite = false;
        m.opacity = 0.22;
        m.roughness = 0.05;
        (o as THREE.Mesh).renderOrder = 2;
      }
    });
    return out;
  }, [gltf]);

  const runtime = useRef<Record<ToolId, Runtime>>(makeRuntime());

  const until = useRef(0);
  useEffect(() => {
    const rt = runtime.current;
    const kick = (ms: number) => {
      until.current = Math.max(until.current, performance.now() + ms);
      invalidate();
    };
    kick(1600);
    handleRef.current = {
      act: (id, full = true) => {
        rt[id].act = { start: performance.now(), full };
        invalidate();
      },
      press: (id, down) => {
        const r = rt[id];
        if (!down && r.pressTarget === 1) return;
        r.pressTarget = down ? 0.9 : 1;
        if (!down) r.pressV += 1.8;
        invalidate();
      },
      lean: (id, x, y) => {
        rt[id].leanTX = x;
        rt[id].leanTY = y;
        invalidate();
      },
      flip: (id, over) => {
        rt[id].hideTarget = over ? 1 : 0;
        kick(900);
      },
      leave: (id) => {
        for (const t of SHELF_TOOLS) if (t.id !== id) rt[t.id].hideTarget = 1;
        kick(800);
      },
      kick,
    };
    // Tiles move under a fixed canvas when the page scrolls or resizes; follow them.
    const follow = () => kick(160);
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    const ready = window.setTimeout(onReady, 140);
    return () => {
      handleRef.current = null;
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
      window.clearTimeout(ready);
    };
  }, [handleRef, invalidate, onReady]);

  // Idle: every few seconds one object does its small act, never two at once.
  useEffect(() => {
    const rt = runtime.current;
    const order: ToolId[] = ['brain', 'reviews', 'quotes', 'boomerang', 'money', 'leads', 'posts'];
    let i = 0;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const id = order[i++ % order.length];
      const r = rt[id];
      if (r.act || r.hideTarget > 0 || r.pressTarget < 1) return;
      r.act = { start: performance.now(), full: false };
      invalidate();
    }, 3200);
    return () => window.clearInterval(timer);
  }, [invalidate]);

  // Runs before the views draw: wipe last frame (the canvas is see-through) and keep frames coming if asked.
  useFrame(({ gl: renderer }) => {
    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true);
    if (performance.now() < until.current) invalidate();
  }, 1);

  return (
    <>
      {SHELF_TOOLS.map((t, i) =>
        roots[t.id] ? (
          <View key={t.id} track={tracks[t.id] as RefObject<HTMLElement>} index={i + 2}>
            <ToolView tool={t} index={i} root={roots[t.id]} env={env} runtimeRef={runtime} wide={t.id === 'brain'} />
          </View>
        ) : null,
      )}
    </>
  );
}

/** Soft dark blob under each object instead of a real shadow pass per tile. */
function useShadowTexture() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.22)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function ToolView({ tool, index, root, env, runtimeRef, wide }: { tool: ShelfTool; index: number; root: THREE.Object3D; env: THREE.Texture; runtimeRef: RefObject<Record<ToolId, Runtime>>; wide: boolean }) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const holder = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const shadowTex = useShadowTexture();

  // Framing box: everything the act can show, minus the coins that drop in from above the jar.
  const fit = useMemo(() => {
    const box = new THREE.Box3();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (let p = o as THREE.Object3D | null; p; p = p.parent) if (p.name.startsWith('jar_coin')) return;
      box.expandByObject(mesh);
    });
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return { size, center, floor: box.min.y };
  }, [root]);

  useLayoutEffect(() => {
    const scene = get().scene;
    scene.environment = env;
    scene.environmentIntensity = 0.9;
    const rt = runtimeRef.current[tool.id];
    rt.rig = makeRig(tool.id, root);
    invalidate();
    return () => {
      if (rt.rig) disposeRig(rt.rig);
      rt.rig = null;
      scene.environment = null;
    };
  }, [get, env, root, runtimeRef, tool.id, invalidate]);

  useFrame((state, dt) => {
    const c = cam.current;
    const h = holder.current;
    if (!c || !h) return;
    const rt = runtimeRef.current[tool.id];
    const now = performance.now();
    const step = Math.min(dt, 1 / 30);
    let moving = false;
    if (!rt.bornAt) rt.bornAt = now + 120 + index * 70;

    if (rt.rig && rt.act) {
      if (pose(rt.rig, (now - rt.act.start) / 1000, rt.act.full)) moving = true;
      else rt.act = null;
    }

    // Press: squish on touch, overshoot on release.
    rt.pressV += ((rt.pressTarget - rt.press) * 520 - rt.pressV * 20) * step;
    rt.press += rt.pressV * step;
    const ease = Math.min(1, step * 14);
    rt.leanX += (rt.leanTX - rt.leanX) * ease;
    rt.leanY += (rt.leanTY - rt.leanY) * ease;
    rt.hide += (rt.hideTarget - rt.hide) * Math.min(1, step * (rt.hideTarget > rt.hide ? 22 : 9));
    if (
      Math.abs(rt.pressTarget - rt.press) > 0.0005 || Math.abs(rt.pressV) > 0.002 ||
      Math.abs(rt.leanTX - rt.leanX) > 0.002 || Math.abs(rt.leanTY - rt.leanY) > 0.002 ||
      Math.abs(rt.hideTarget - rt.hide) > 0.002
    ) moving = true;

    // Pops in on arrival, staggered by tile.
    const born = Math.min(1, Math.max(0, (now - rt.bornAt) / 620));
    if (born < 1) moving = true;
    const grow = born <= 0 ? 0.0001 : back(born);
    const shown = 1 - rt.hide * rt.hide * (3 - 2 * rt.hide);
    const s = Math.max(0.0001, grow * shown);
    const sq = rt.press;
    h.scale.set(s * Math.sqrt(2 - sq), s * sq, s * Math.sqrt(2 - sq));
    h.rotation.set(rt.leanY * 0.22, THREE.MathUtils.degToRad(tool.yawDeg) + rt.leanX * 0.45 + rt.hide * 1.6, 0);
    h.visible = s > 0.002;
    if (shadow.current) {
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = Math.min(1, s) * (0.75 + 0.25 * (2 - sq));
      shadow.current.scale.setScalar(Math.max(fit.size.x, fit.size.z) * 1.25 * Math.max(0.0001, Math.min(1, s)));
    }

    // Fit the object to the tile every frame: the tile's shape changes as it's pressed or flipped.
    const aspect = state.size.width / Math.max(1, state.size.height) || c.aspect;
    const horiz = Math.hypot(fit.size.x, fit.size.z) * 0.86;
    const vert = fit.size.y * Math.cos(ELEVATION) + Math.max(fit.size.x, fit.size.z) * Math.sin(ELEVATION);
    const pad = wide ? 1.42 : 1.34;
    const halfH = Math.max(vert / 2, horiz / 2 / Math.max(0.2, c.aspect || aspect)) * pad;
    const dist = halfH / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const target = fit.center;
    c.position.set(target.x, target.y + Math.sin(ELEVATION) * dist, target.z + Math.cos(ELEVATION) * dist);
    c.lookAt(target.x, target.y - fit.size.y * 0.04, target.z);

    if (moving) invalidate();
  });

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault fov={FOV} near={0.05} far={30} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-1.6, 3.2, 2.4]} intensity={1.7} color="#fff6ec" />
      <directionalLight position={[2.2, 1.2, -1.8]} intensity={0.7} color="#ffd9b0" />
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[fit.center.x, fit.floor + 0.002, fit.center.z]} renderOrder={-1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={holder}>
        <primitive object={root} />
      </group>
    </>
  );
}

useGLTF.preload(SHELF_MODEL, false, true);
