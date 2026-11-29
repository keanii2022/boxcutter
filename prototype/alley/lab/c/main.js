import * as THREE from 'three';
import {
  DRIP_SLOTS, FALL_SLOTS, CROWN_SLOTS, RIPPLE_SLOTS,
  quadVertex, studioEnvFragment, gooFragment, compositeFragment, flecksVertex, flecksFragment,
} from './goo-shaders.js';
import { createSpring, tuneSpring, stepSpring } from './springs.js';
import { createSound } from './sound.js';
import { createJack } from './jack.js';
import { createOutfits } from './outfits.js';
import { createOffice } from './office.js';
import { createChat } from './chat.js';

const CAMERA_FOV = 38;
const CAMERA_HEIGHT = 1.0;
const CAMERA_PITCH = -0.07;
const BOX_DISTANCE = 3.2;
const BOX_SCREEN_Y_FROM_TOP = 0.42;
// Edge length share; the yawed box shows two faces, so its silhouette is ~40% of the screen.
const BOX_SCREEN_WIDTH_SHARE = 0.36;
// Floor sits this many box sizes below the box center.
const FLOOR_DROP = 1.25;
const HINT_DELAY_MS = 4000;
const FLECK_COUNT = { cloud: 150, spatter: 90, splash: 70 };
const BASE_BOUND_RADIUS = 1.4;
const ROPE_SNAP_LENGTH = 1.35;
const KEY_LIGHT_DIRECTION = new THREE.Vector3(-0.75, 0.45, 0.55).normalize();
const BACKLIGHT_DIRECTION = new THREE.Vector3(0.85, 0.15, -0.45).normalize();
const PHYSICS_STEP = 1 / 120;
// Raymarch pixel density in CSS pixels, stepped down when frames run long. The composite stays sharp.
const RAYMARCH_DPR = { start: 1.25, min: 0.75, max: 1.5, step: 0.125 };
const LONG_PRESS_SECONDS = 0.4;
const ANTICIPATION_SECONDS = 0.09;
const SUCK_SECONDS = 0.06;
const JAB_INTERVAL = 0.6;
// A cut is a stroke that starts off the box and either crosses this share of its width within
// CUT_QUICK_SECONDS, or enters and leaves through the far side within CUT_PASS_SECONDS.
// Measured against the box's size on screen, so it is the same on every phone.
const CUT_SPAN = 0.45;
const CUT_QUICK_SECONDS = 0.35;
const CUT_PASS_SECONDS = 1.0;
const JACK_TOP_MODEL = 0.38;
const DOUBLE_TAP_SECONDS = 0.35;
const LONELY_AFTER_SECONDS = 9;

// [response seconds, damping ratio]. Body wobble is underdamped; lean and tilt are near critical.
const SPRINGS = {
  jiggle: [0.5, 0.4],
  lean: [0.6, 0.9],
  tight: [0.35, 0.7],
  shiver: [0.25, 0.6],
  anticipation: [0.09, 1.0],
  engulf: [0.9, 0.8],
  pullRelease: [0.45, 0.4],
  slumpDown: [2.2, 1.0],
  slumpReform: [0.45, 0.4],
  squeeze: [0.18, 0.6],
  squeezeRelease: [0.5, 0.35],
  gather: [0.8, 1.0],
  dripRecoil: [0.38, 0.32],
  ropeMid: [0.22, 0.4],
  ropeDrag: [0.5, 0.7],
  ropeReach: [1.3, 0.75],
  ropeRetract: [0.75, 0.48],
};
// How fast a moved centre, radius or axis catches up while the goo is still deformed there
// (per second). Jumping them mid-deformation is what made the surface twitch.
const GLIDE_RATE = { pullCenter: 22, pullRadius: 14, squeezeAxis: 20, ropeRoot: 20, ropeThickness: 18, dropTail: 30, dropSize: 25, puddle: 10 };
const ENGULF_RADIUS_GROWTH = 0.12;
const glide = (rate, dt) => 1 - Math.exp(-rate * dt);

// Identity below 70% of the limit, then eases into it, so big moves round off instead of
// flattening against a wall and snapping back.
function softLimit(x, low, high) {
  const limit = x >= 0 ? high : -low;
  const magnitude = Math.abs(x);
  const knee = limit * 0.7;
  if (magnitude <= knee) return x;
  return Math.sign(x) * (knee + (limit - knee) * Math.tanh((magnitude - knee) / (limit - knee)));
}
const spring = (name) => createSpring(...SPRINGS[name]);
const retune = (target, name) => tuneSpring(target, ...SPRINGS[name]);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionScale = reducedMotion ? 0.35 : 1;
// A fixed ?dpr= skips adaptive resolution, so slow headless captures stay sharp.
const params = new URLSearchParams(location.search);
const fixedRaymarchDpr = Number(params.get('dpr')) || 0;
// Test jumps: ?office lands straight on Jack settled in the office, ?desk on Jack at work.
let inOffice = false;
const startAt = params.has('desk') ? 'desk' : params.has('office') || params.has('jack') ? 'land' : null;

const canvas = document.getElementById('goo');
const hint = document.getElementById('hint');
const line = document.getElementById('line');
const sound = createSound(document.getElementById('sound'));
const canVibrate = typeof navigator.vibrate === 'function';
const haptic = (ms) => { if (canVibrate) navigator.vibrate(ms); };

const renderer = new THREE.WebGLRenderer({ canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.05, 50);
camera.position.set(0, CAMERA_HEIGHT, 0);
camera.rotation.set(CAMERA_PITCH, 0, 0);
const passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function fullscreenQuad(material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

// --- Studio environment, generated once.
const envTarget = new THREE.WebGLRenderTarget(1024, 512, {
  type: THREE.HalfFloatType,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
  magFilter: THREE.LinearFilter,
  wrapS: THREE.RepeatWrapping,
  depthBuffer: false,
});
{
  const envScene = new THREE.Scene();
  envScene.add(fullscreenQuad(new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader: studioEnvFragment })));
  renderer.setRenderTarget(envTarget);
  renderer.render(envScene, passCamera);
  renderer.setRenderTarget(null);
}
const jack = createJack(renderer, envTarget.texture);
const office = createOffice(renderer);
office.setEnvironment(jack.environment);
jack.setCamera(office.camera);

// --- Goo: raymarched SDF into a low-res target.
const gooTarget = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
const rectGeometry = new THREE.PlaneGeometry(2, 2);
const rectPositions = rectGeometry.attributes.position;
const vec4Array = (count) => Array.from({ length: count }, () => new THREE.Vector4());

const goo = {
  uEnvMap: { value: envTarget.texture },
  uTime: { value: 0 },
  uBacklightDir: { value: BACKLIGHT_DIRECTION },
  uInvViewProj: { value: new THREE.Matrix4() },
  uCamPos: { value: camera.position },
  uRot: { value: new THREE.Matrix3() },
  uCenter: { value: new THREE.Vector3() },
  uScale: { value: 1 },
  uBoundRadius: { value: BASE_BOUND_RADIUS },
  uPixelAngle: { value: 0.002 },
  uBreath: { value: 1 },
  uSlump: { value: 0 },
  uJiggle: { value: 0 },
  uShiver: { value: 0 },
  uTight: { value: 0 },
  uSqueeze: { value: new THREE.Vector4(1, 0, 0, 0) },
  uPull: { value: new THREE.Vector4() },
  uPullRadius: { value: 0.22 },
  uRipple: { value: vec4Array(RIPPLE_SLOTS) },
  uRippleAmp: { value: new Array(RIPPLE_SLOTS).fill(0) },
  uDripRoot: { value: vec4Array(DRIP_SLOTS) },
  uDrip: { value: vec4Array(DRIP_SLOTS) },
  uFall: { value: vec4Array(FALL_SLOTS) },
  uFallTail: { value: vec4Array(FALL_SLOTS) },
  uCrown: { value: vec4Array(CROWN_SLOTS).map((crown) => crown.set(0, 0, 0, -100)) },
  uCrownNormal: { value: vec4Array(CROWN_SLOTS) },
  uRopeA: { value: new THREE.Vector4() },
  uRopeB: { value: new THREE.Vector4() },
  uRopeMid: { value: new THREE.Vector4() },
  uSeam: { value: new THREE.Vector4(1, 0, 0, 9) },
  uSeamGlow: { value: 0 },
  uSplit: { value: 0 },
};
const gooScene = new THREE.Scene();
const gooMesh = new THREE.Mesh(rectGeometry, new THREE.ShaderMaterial({
  uniforms: goo, vertexShader: quadVertex, fragmentShader: gooFragment, depthTest: false, depthWrite: false,
}));
gooMesh.frustumCulled = false;
gooScene.add(gooMesh);

// --- Composite: studio void, floor, contact shadow, reflection, goo and grain in one pass.
const grain = { value: 0.022 };
const composite = {
  uGoo: { value: gooTarget.texture },
  uResolution: { value: new THREE.Vector2(1, 1) },
  uTime: goo.uTime,
  uGrain: grain,
  uInvViewProj: goo.uInvViewProj,
  uCamPos: goo.uCamPos,
  uFloorY: { value: 0 },
  uShadowCenter: { value: new THREE.Vector3() },
  uShadowRadius: { value: 0.5 },
  uShadowStrength: { value: 0.6 },
  uMirrorY: { value: 0.3 },
  uGlowCenter: { value: new THREE.Vector2(0.5, 0.6) },
  uSeamA: { value: new THREE.Vector2() },
  uSeamB: { value: new THREE.Vector2() },
  uSeamLight: { value: 0 },
};
const overlayScene = new THREE.Scene();
overlayScene.add(fullscreenQuad(new THREE.ShaderMaterial({
  uniforms: composite, vertexShader: quadVertex, fragmentShader: compositeFragment, depthTest: false, depthWrite: false,
})));

// --- Flecks: one draw call of points; positions are computed on the GPU from per-point seeds.
const fleckTotal = FLECK_COUNT.cloud + FLECK_COUNT.spatter + FLECK_COUNT.splash;
const fleckSeeds = new Float32Array(fleckTotal * 4);
const fleckKinds = new Float32Array(fleckTotal);
for (let i = 0; i < fleckTotal; i++) {
  for (let j = 0; j < 4; j++) fleckSeeds[i * 4 + j] = Math.random();
  fleckKinds[i] = i < FLECK_COUNT.cloud ? 0 : i < FLECK_COUNT.cloud + FLECK_COUNT.spatter ? 1 : 2;
}
const fleckGeometry = new THREE.BufferGeometry();
fleckGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fleckTotal * 3), 3));
fleckGeometry.setAttribute('aSeed', new THREE.BufferAttribute(fleckSeeds, 4));
fleckGeometry.setAttribute('aKind', new THREE.BufferAttribute(fleckKinds, 1));
const fleckUniforms = {
  uEnvMap: goo.uEnvMap,
  uTime: goo.uTime,
  uRot: goo.uRot,
  uCenter: goo.uCenter,
  uScale: goo.uScale,
  uPointScale: { value: 500 },
  uFocusDistance: { value: BOX_DISTANCE },
  uScatter: { value: 1 },
  uSplashA: { value: vec4Array(2) },
  uSplashB: { value: vec4Array(2) },
  uGather: { value: new THREE.Vector4() },
  uFleckFade: { value: 1 },
  uViewToWorld: { value: new THREE.Matrix3() },
  uGrain: grain,
};
const flecks = new THREE.Points(fleckGeometry, new THREE.ShaderMaterial({
  uniforms: fleckUniforms,
  vertexShader: flecksVertex,
  fragmentShader: flecksFragment,
  transparent: true,
  depthTest: false,
  depthWrite: false,
}));
flecks.frustumCulled = false;
flecks.renderOrder = 1;
overlayScene.add(flecks);

// --- Layout.
const anchor = new THREE.Vector3();
const HOME_CAMERA = new THREE.Vector3(0, CAMERA_HEIGHT, 0);
let homeFov = CAMERA_FOV;
const scratch = new THREE.Vector3();
const cameraRight = new THREE.Vector3();
const cameraUp = new THREE.Vector3();
const canvasSize = new THREE.Vector2();
let boxSize = 0.5;
let halfFovTan = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
let raymarchDpr = fixedRaymarchDpr || RAYMARCH_DPR.start;

function sizeGooTarget() {
  gooTarget.setSize(Math.max(1, Math.round(window.innerWidth * raymarchDpr)), Math.max(1, Math.round(window.innerHeight * raymarchDpr)));
  goo.uPixelAngle.value = (2 * halfFovTan) / gooTarget.height;
}

// Everything the raymarch and flecks derive from the camera; the dive moves it every frame.
function syncCamera() {
  halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  goo.uInvViewProj.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  fleckUniforms.uViewToWorld.value.setFromMatrix4(camera.matrixWorld);
  cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
  cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);
  goo.uPixelAngle.value = (2 * halfFovTan) / gooTarget.height;
  fleckUniforms.uPointScale.value = canvasSize.y / (2 * halfFovTan);
}

function layout() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.getDrawingBufferSize(canvasSize);
  office.resize(width, height);

  camera.aspect = width / height;
  // Keep the box's width share on wide screens without letting it fill the height.
  homeFov = camera.aspect > 0.75 ? CAMERA_FOV * 0.8 : CAMERA_FOV;
  camera.fov = homeFov;
  camera.position.copy(HOME_CAMERA);
  syncCamera();

  scratch.set(0, 1 - 2 * BOX_SCREEN_Y_FROM_TOP, 0.5).unproject(camera).sub(camera.position).normalize();
  anchor.copy(camera.position).addScaledVector(scratch, BOX_DISTANCE);

  const viewWidth = 2 * BOX_DISTANCE * halfFovTan * camera.aspect;
  const viewHeight = 2 * BOX_DISTANCE * halfFovTan;
  boxSize = Math.min(viewWidth * BOX_SCREEN_WIDTH_SHARE, viewHeight * 0.26);
  goo.uScale.value = boxSize;
  composite.uFloorY.value = anchor.y - boxSize * FLOOR_DROP;
  scratch.copy(anchor).project(camera);
  composite.uGlowCenter.value.set(scratch.x * 0.5 + 0.5, scratch.y * 0.5 + 0.5 + 0.05);

  composite.uResolution.value.copy(canvasSize);
  if (!inOffice) sizeGooTarget();
}
layout();
window.addEventListener('resize', layout);

// --- Living state. Everything is mutated in place; nothing is allocated per frame.
const randomBetween = (min, max) => min + Math.random() * (max - min);

// Drips gather on the bottom edges, stretch on a thinning neck, pinch off and fall as loose drops.
const DRIP_IDLE = 0;
const DRIP_GROW = 1;
const DRIP_RECOIL = 2;
const drips = Array.from({ length: DRIP_SLOTS }, () => ({
  stage: DRIP_IDLE,
  root: new THREE.Vector3(),
  bead: new THREE.Vector3(),
  radius: 0,
  peakRadius: 0,
  weight: 0,
  length: spring('dripRecoil'),
  maxLength: 0,
  startAt: 0,
  growSeconds: 1,
  nextAt: randomBetween(0.5, 4),
}));

// Loose drops in body space: pinched-off drips, splash droplets, broken rope ends.
const FALL_OFF = 0;
const FALL_FLY = 1;
const FALL_ABSORB = 2;
const FALL_PUDDLE = 3;
const GRAVITY = 3.2;
const falls = Array.from({ length: FALL_SLOTS }, () => ({
  state: FALL_OFF, position: new THREE.Vector3(), velocity: new THREE.Vector3(), tail: new THREE.Vector3(),
  radius: 0, size: 0, flatten: 0, age: 0,
}));
let floorLocalY = -FLOOR_DROP;

function spawnFall(position, velocity, size, radius = size) {
  // No free slot means no drop: stealing a live one would make it vanish mid-air.
  const fall = falls.find((candidate) => candidate.state === FALL_OFF);
  if (!fall) return;
  fall.state = FALL_FLY;
  fall.position.copy(position);
  fall.velocity.copy(velocity);
  fall.tail.set(0, 0, 0);
  fall.size = size;
  fall.radius = radius;
  fall.flatten = 0;
  fall.age = 0;
}

function startDrip(drip, now) {
  // Corners hold the most liquid, so roots lean toward the ends of each bottom edge.
  const along = randomBetween(-1, 1);
  const edge = Math.sign(along) * Math.pow(Math.abs(along), 0.55) * 0.36;
  const side = Math.random() < 0.5 ? -1 : 1;
  if (Math.random() < 0.5) drip.root.set(side * 0.38, -0.37, edge);
  else drip.root.set(edge, -0.37, side * 0.38);
  drip.bead.copy(drip.root);
  drip.stage = DRIP_GROW;
  drip.startAt = now;
  drip.growSeconds = randomBetween(2.2, 4) / motionScale;
  drip.maxLength = randomBetween(0.14, 0.22);
  drip.peakRadius = randomBetween(0.035, 0.05);
}

function settleDrips() {
  for (const drip of drips) {
    if (drip.stage === DRIP_GROW) {
      drip.stage = DRIP_RECOIL;
      drip.length.x = drip.root.distanceTo(drip.bead);
      drip.length.v = 0;
    }
    drip.nextAt = Infinity;
  }
}

const breath = { phase: 0, period: 5, amplitude: 0.016 };
const shiver = { spring: spring('shiver'), target: 0, nextAt: randomBetween(7, 14), releaseAt: 0 };
const idleLean = { target: new THREE.Vector3(), nextAt: randomBetween(4, 8), releaseAt: 0 };
const slump = { spring: spring('slumpDown'), target: 0, nextAt: randomBetween(18, 30), releaseAt: 0 };
const jiggle = spring('jiggle');
const tight = spring('tight');
const bloom = { pendingAt: Infinity, pendingStrength: 1, point: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1) };
let crownSlot = 0;
const leanSprings = [spring('lean'), spring('lean'), spring('lean')];
const leanTarget = new THREE.Vector3();
const pull = {
  spring: spring('anticipation'), target: 0, hold: 0, holdUntil: 0, engulfTarget: 0,
  center: new THREE.Vector3(), centerTarget: new THREE.Vector3(), radius: 0.22, radiusTarget: 0.22,
};
const squeeze = { spring: spring('squeeze'), target: 0, axis: new THREE.Vector3(1, 0, 0), axisTarget: new THREE.Vector3(1, 0, 0) };
const gather = { spring: spring('gather'), target: 0 };

// Personality: excitement rises with jabbing (shy, tight), curiosity with gentle touches (leans in).
const mood = { excitement: 0, curiosity: 0, lastTouchAt: -Infinity, hasTouched: false };
const lastTouchWorld = new THREE.Vector3();

const ROPE_OFF = 0;
const ROPE_DRAG = 1;
const ROPE_REACH = 2;
const ROPE_RETRACT = 3;
const rope = {
  mode: ROPE_OFF,
  anchor: new THREE.Vector3(),
  end: new THREE.Vector3(),
  endVelocity: new THREE.Vector3(),
  target: new THREE.Vector3(),
  spring: spring('ropeDrag'),
  reachScale: 1,
  // What's drawn: the root and thickness glide, so the rope never jumps or vanishes in a frame.
  root: new THREE.Vector3(),
  thick: 0,
  tipThick: 0,
  // A reaching feeler stays thin while it retracts instead of fattening into a dragged rope.
  thin: false,
  // The middle lags behind on its own spring and sags under its weight, so the strand swings.
  mid: new THREE.Vector3(),
  midVelocity: new THREE.Vector3(),
  neck: 0,
};
function setRopeMode(mode) {
  rope.mode = mode;
  if (mode === ROPE_DRAG) {
    retune(rope.spring, 'ropeDrag');
    rope.thin = false;
  }
  if (mode === ROPE_REACH) {
    retune(rope.spring, 'ropeReach');
    rope.thin = true;
  }
  if (mode === ROPE_RETRACT) retune(rope.spring, 'ropeRetract');
}

let splashSlot = 0;
function splash(localPoint, localDirection, strength, now) {
  fleckUniforms.uSplashA.value[splashSlot].set(localPoint.x, localPoint.y, localPoint.z, now);
  fleckUniforms.uSplashB.value[splashSlot].set(localDirection.x, localDirection.y, localDirection.z, strength);
  splashSlot = 1 - splashSlot;
}

function ripple(localPoint, amplitude, now) {
  // Reuse the slot whose wave has the least left, so fast taps never cut off a live ripple.
  let slot = 0;
  let weakest = Infinity;
  for (let i = 0; i < RIPPLE_SLOTS; i++) {
    const left = goo.uRippleAmp.value[i] * Math.exp(-(now - goo.uRipple.value[i].w) * 1.7);
    if (left < weakest) {
      weakest = left;
      slot = i;
    }
  }
  goo.uRipple.value[slot].set(localPoint.x, localPoint.y, localPoint.z, now);
  goo.uRippleAmp.value[slot] = amplitude;
}

function holdPull(localPoint, amount, seconds, now, springName) {
  pull.centerTarget.copy(localPoint);
  pull.hold = amount;
  pull.holdUntil = now + seconds;
  retune(pull.spring, springName);
}

function updateIdleLife(now, dt) {
  const shy = mood.excitement > 0.35;

  breath.phase += (dt * 2 * Math.PI) / breath.period;
  if (breath.phase > 2 * Math.PI) {
    breath.phase -= 2 * Math.PI;
    breath.period = randomBetween(4, 6);
    breath.amplitude = randomBetween(0.01, 0.022);
  }

  for (const drip of drips) {
    if (drip.stage === DRIP_IDLE && now >= drip.nextAt && !shy) startDrip(drip, now);
    if (drip.stage !== DRIP_GROW) continue;
    const grown = (now - drip.startAt) / drip.growSeconds;
    if (grown >= 1) {
      // Pinch-off: the bead leaves as a loose drop of the same size, the neck snaps back up.
      scratch.set(0, -0.35, 0);
      spawnFall(drip.bead, scratch, drip.radius);
      drip.stage = DRIP_RECOIL;
      drip.length.x = drip.root.distanceTo(drip.bead);
      drip.length.v = 0;
      drip.radius = 0;
      drip.nextAt = now + randomBetween(1.5, 5) / motionScale;
      continue;
    }
    // Slow at first, then the neck gives and it stretches faster, as a real drip does.
    const length = 0.012 + drip.maxLength * Math.pow(grown, 2.2);
    const sway = Math.sin(now * 1.3 + drip.startAt) * 0.012 * grown;
    drip.bead.set(drip.root.x * (1 + 0.08 * grown) + sway, drip.root.y - length, drip.root.z * (1 + 0.08 * grown) - sway);
    drip.radius = drip.peakRadius * THREE.MathUtils.smoothstep(grown, 0, 0.5);
    drip.weight = THREE.MathUtils.smoothstep(grown, 0, 0.18);
  }

  if (!reducedMotion && now >= shiver.nextAt) {
    shiver.target = 1;
    shiver.releaseAt = now + randomBetween(0.5, 0.9);
    shiver.nextAt = now + randomBetween(7, 16);
  }
  if (now >= shiver.releaseAt) shiver.target = shy ? 0.35 : 0;

  if (now >= idleLean.nextAt) {
    const angle = Math.random() * Math.PI * 2;
    idleLean.target.set(Math.cos(angle), randomBetween(-0.3, 0.3), Math.sin(angle) * 0.5).multiplyScalar(0.06 * boxSize * motionScale);
    idleLean.releaseAt = now + randomBetween(2.5, 5);
    idleLean.nextAt = idleLean.releaseAt + randomBetween(3, 8);
  }
  if (now >= idleLean.releaseAt) idleLean.target.set(0, 0, 0);

  if (!reducedMotion && now >= slump.nextAt && !shy) {
    slump.target = 1;
    retune(slump.spring, 'slumpDown');
    slump.releaseAt = now + randomBetween(1.2, 1.8);
    slump.nextAt = now + randomBetween(18, 35);
  }
  if (slump.target > 0 && now >= slump.releaseAt) {
    slump.target = 0;
    retune(slump.spring, 'slumpReform');
  }

  mood.excitement *= Math.exp(-dt / 3.5);
  mood.curiosity *= Math.exp(-dt / 7);
  for (let i = 0; i < RIPPLE_SLOTS; i++) {
    if (goo.uRippleAmp.value[i] > 0 && now - goo.uRipple.value[i].w > 3) goo.uRippleAmp.value[i] = 0;
  }
}

function stepPhysics(dt) {
  stepDrips(dt);
  stepFalls(dt);
  stepSpring(slump.spring, slump.target, dt);
  stepSpring(shiver.spring, shiver.target, dt);
  stepSpring(jiggle, 0, dt);
  stepSpring(tight, Math.min(1, mood.excitement * 1.4), dt);
  stepSpring(leanSprings[0], leanTarget.x, dt);
  stepSpring(leanSprings[1], leanTarget.y, dt);
  stepSpring(leanSprings[2], leanTarget.z, dt);
  stepSpring(pull.spring, pull.target, dt);
  stepSpring(squeeze.spring, squeeze.target, dt);
  stepSpring(gather.spring, gather.target, dt);

  if (rope.mode !== ROPE_OFF) {
    const { stiffness, damping } = rope.spring;
    const target = rope.mode === ROPE_RETRACT ? rope.anchor : rope.target;
    rope.endVelocity.x += ((target.x - rope.end.x) * stiffness - rope.endVelocity.x * damping) * dt;
    rope.endVelocity.y += ((target.y - rope.end.y) * stiffness - rope.endVelocity.y * damping) * dt;
    rope.endVelocity.z += ((target.z - rope.end.z) * stiffness - rope.endVelocity.z * damping) * dt;
    rope.end.addScaledVector(rope.endVelocity, dt);
  }
  stepRopeMid(dt);
  glideDeformers(dt);
}

function stepDrips(dt) {
  for (const drip of drips) {
    if (drip.stage !== DRIP_RECOIL) continue;
    stepSpring(drip.length, 0, dt);
    const length = Math.max(0, drip.length.x);
    drip.bead.copy(drip.root).y -= length;
    drip.weight = Math.min(drip.weight, THREE.MathUtils.smoothstep(length, 0, 0.06));
    if (length < 0.002 && Math.abs(drip.length.v) < 0.05) {
      drip.stage = DRIP_IDLE;
      drip.weight = 0;
    }
  }
}

function stepFalls(dt) {
  for (const fall of falls) {
    if (fall.state === FALL_OFF) continue;
    fall.age += dt;
    if (fall.state === FALL_FLY) {
      fall.velocity.y -= GRAVITY * dt;
      fall.velocity.multiplyScalar(Math.exp(-0.3 * dt));
      fall.position.addScaledVector(fall.velocity, dt);
      fall.radius += (fall.size - fall.radius) * glide(GLIDE_RATE.dropSize, dt);
      const { x, y, z } = fall.position;
      if (fall.age > 0.12 && fall.velocity.y < 0 && Math.abs(x) < 0.44 && Math.abs(z) < 0.44 && y < 0.5 && y > -0.4) {
        fall.state = FALL_ABSORB;
      } else if (y - fall.radius * 0.6 < floorLocalY) {
        fall.state = FALL_PUDDLE;
        fall.position.y = floorLocalY + fall.radius * 0.15;
        fall.velocity.set(0, 0, 0);
      }
    } else if (fall.state === FALL_ABSORB) {
      fall.velocity.multiplyScalar(Math.exp(-8 * dt));
      fall.position.addScaledVector(fall.velocity, dt);
      fall.radius *= Math.exp(-7 * dt);
    } else {
      fall.position.y = floorLocalY + fall.radius * 0.15;
      fall.flatten += (1 - fall.flatten) * glide(GLIDE_RATE.puddle, dt);
      fall.radius *= Math.exp(-2 * dt);
    }
    // The tail trails the motion, so a falling drop stretches into a teardrop and rounds off on landing.
    scratch.copy(fall.velocity).multiplyScalar(-0.03).clampLength(0, 0.07);
    fall.tail.lerp(scratch, glide(GLIDE_RATE.dropTail, dt));
    if (fall.radius < 0.004 && fall.state !== FALL_FLY) {
      fall.state = FALL_OFF;
      fall.radius = 0;
    }
  }
}

function ropePointAt(s, out) {
  // Quadratic through root, mid and end; the control point is solved so the curve passes through mid.
  const a = rope.root;
  const e = rope.end;
  const u = 1 - s;
  out.set(0, 0, 0)
    .addScaledVector(a, u * u - u * s)
    .addScaledVector(rope.mid, 4 * u * s)
    .addScaledVector(e, s * s - u * s);
  return out;
}

const ropeMidSpring = spring('ropeMid');
const ropeMidTarget = new THREE.Vector3();
function stepRopeMid(dt) {
  if (rope.mode === ROPE_OFF && rope.thick === 0) {
    rope.mid.copy(rope.anchor);
    rope.midVelocity.set(0, 0, 0);
    return;
  }
  const length = rope.end.distanceTo(rope.root);
  const sag = Math.min(0.3, rope.thin ? length * 0.12 : length * length * 0.2);
  ropeMidTarget.lerpVectors(rope.root, rope.end, 0.5).y -= sag;
  const { stiffness, damping } = ropeMidSpring;
  rope.midVelocity.x += ((ropeMidTarget.x - rope.mid.x) * stiffness - rope.midVelocity.x * damping) * dt;
  rope.midVelocity.y += ((ropeMidTarget.y - rope.mid.y) * stiffness - rope.midVelocity.y * damping) * dt;
  rope.midVelocity.z += ((ropeMidTarget.z - rope.mid.z) * stiffness - rope.midVelocity.z * damping) * dt;
  rope.mid.addScaledVector(rope.midVelocity, dt);
}

// Pinch-off: the end bead and a bead from the thinned middle fly free; what's left is the first
// half of the old curve (exactly, since a halved quadratic is still a quadratic), which retracts.
const breakBead = new THREE.Vector3();
const breakEnd = new THREE.Vector3();
const breakMid = new THREE.Vector3();
const breakVelocity = new THREE.Vector3();
function breakRope() {
  const neck = rope.neck;
  spawnFall(rope.end, breakVelocity.copy(rope.endVelocity).multiplyScalar(0.5), Math.max(rope.tipThick * 1.1, 0.03));
  spawnFall(ropePointAt(0.76, breakBead), breakVelocity.copy(rope.midVelocity).multiplyScalar(0.5), neck * 1.4 + 0.012);
  ropePointAt(0.5, breakEnd);
  ropePointAt(0.25, breakMid);
  rope.mid.copy(breakMid);
  rope.end.copy(breakEnd);
  rope.endVelocity.copy(rope.midVelocity);
  rope.tipThick = Math.max(neck, rope.thick * 0.6);
  setRopeMode(ROPE_RETRACT);
}

function ropeThicknessTarget() {
  if (rope.mode === ROPE_OFF) return 0;
  const length = rope.end.distanceTo(rope.anchor);
  // Grows out of the surface and melts back into it, instead of a fat blob at length zero.
  const taper = THREE.MathUtils.smoothstep(length, 0, 0.12);
  if (rope.thin) return 0.11 * taper;
  const speedThinning = 1 - 0.2 * Math.min(1, touches[0].speed / 1500);
  return THREE.MathUtils.clamp(0.2 * Math.sqrt(0.35 / Math.max(length, 0.35)), 0.1, 0.2) * speedThinning * taper;
}

function glideDeformers(dt) {
  if (pointer.gesture === GESTURE_ENGULF) pull.radiusTarget = Math.min(0.5, pull.radiusTarget + ENGULF_RADIUS_GROWTH * dt);
  // Once the surface has settled, a new spot can take over instantly (anticipation needs that).
  if (Math.abs(pull.spring.x) < 0.004 && Math.abs(pull.spring.v) < 0.05) {
    pull.center.copy(pull.centerTarget);
    pull.radius = pull.radiusTarget;
  } else {
    pull.center.lerp(pull.centerTarget, glide(GLIDE_RATE.pullCenter, dt));
    pull.radius += (pull.radiusTarget - pull.radius) * glide(GLIDE_RATE.pullRadius, dt);
  }

  if (Math.abs(squeeze.spring.x) < 0.01 && Math.abs(squeeze.spring.v) < 0.05) squeeze.axis.copy(squeeze.axisTarget);
  else squeeze.axis.lerp(squeeze.axisTarget, glide(GLIDE_RATE.squeezeAxis, dt)).normalize();

  const thickTarget = ropeThicknessTarget();
  const thickBlend = glide(GLIDE_RATE.ropeThickness, dt);
  rope.thick += (thickTarget - rope.thick) * thickBlend;
  rope.tipThick += (thickTarget * (rope.thin ? 0.8 : 0.85) - rope.tipThick) * thickBlend;
  // Stretched liquid thins most in the middle, down to a thread just before it breaks.
  const stretch = THREE.MathUtils.smoothstep(rope.end.distanceTo(rope.root), 0.55, ROPE_SNAP_LENGTH);
  rope.neck += (rope.thick * (0.75 - 0.65 * stretch) - rope.neck) * thickBlend;
  if (rope.thick < 0.0015 && rope.mode === ROPE_OFF) {
    rope.thick = rope.tipThick = rope.neck = 0;
    rope.root.copy(rope.anchor);
  } else {
    rope.root.lerp(rope.anchor, glide(GLIDE_RATE.ropeRoot, dt));
  }
}

// --- Body transform.
const body = { position: new THREE.Vector3(), euler: new THREE.Euler(), matrix: new THREE.Matrix4() };
const toLocalRotation = new THREE.Matrix3();

function worldToLocal(worldPoint, out) {
  return out.copy(worldPoint).sub(goo.uCenter.value).applyMatrix3(toLocalRotation).divideScalar(boxSize);
}

// --- Touch: anticipation on contact, tap blooms, hold engulfs, drag pulls a rope, pinch squeezes.
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const localRay = new THREE.Ray();
const localBox = new THREE.Box3(new THREE.Vector3(-0.48, -0.48, -0.48), new THREE.Vector3(0.48, 0.48, 0.48));
const hitPoint = new THREE.Vector3();
const fingerPlane = new THREE.Plane();
const fingerWorld = new THREE.Vector3();
const fingerLocal = new THREE.Vector3();
const anchorWorld = new THREE.Vector3();
const reachDirection = new THREE.Vector3();
const ropeDirection = new THREE.Vector3();
const grabNormal = new THREE.Vector3();
const pullPoint = new THREE.Vector3();
const squeezeAxis = new THREE.Vector3();
const PINCH_RIPPLE_POINT = new THREE.Vector3(0, 0.3, 0.3);

const GESTURE_NONE = 0;
const GESTURE_PRESS = 1;
const GESTURE_DRAG = 2;
const GESTURE_ENGULF = 3;
const GESTURE_PINCH = 4;
const GESTURE_OFF_BOX = 5;
const makeTouch = () => ({ id: -1, x: 0, y: 0, startX: 0, startY: 0, startTime: 0, lastStamp: 0, speed: 0 });
const touches = [makeTouch(), makeTouch()];
const pointer = { gesture: GESTURE_NONE, present: false, snapped: false, pinchStartDistance: 1 };
let interacted = false;

function setPointerNdc(x, y) {
  pointerNdc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  pointer.present = true;
}

function markInteracted() {
  if (interacted) return;
  interacted = true;
  hint.classList.add('gone');
}

function hitTestBox() {
  raycaster.setFromCamera(pointerNdc, camera);
  worldToLocal(raycaster.ray.origin, localRay.origin);
  localRay.direction.copy(raycaster.ray.direction).applyMatrix3(toLocalRotation);
  return localRay.intersectBox(localBox, hitPoint) !== null;
}

function boxSurfaceNormal(point, out) {
  const ax = Math.abs(point.x);
  const ay = Math.abs(point.y);
  const az = Math.abs(point.z);
  if (ax >= ay && ax >= az) return out.set(Math.sign(point.x), 0, 0);
  if (ay >= az) return out.set(0, Math.sign(point.y), 0);
  return out.set(0, 0, Math.sign(point.z));
}

function fingerToWorld(out, planePoint = goo.uCenter.value) {
  camera.getWorldDirection(scratch);
  fingerPlane.setFromNormalAndCoplanarPoint(scratch, planePoint);
  raycaster.setFromCamera(pointerNdc, camera);
  return raycaster.ray.intersectPlane(fingerPlane, out) !== null;
}

function noteTouch(now) {
  const interval = now - mood.lastTouchAt;
  mood.lastTouchAt = now;
  mood.hasTouched = true;
  if (fingerToWorld(fingerWorld)) lastTouchWorld.copy(fingerWorld);
  if (interval < JAB_INTERVAL) {
    mood.excitement = Math.min(1, mood.excitement + 0.32);
    mood.curiosity *= 0.5;
    // Recoil: flinch away from the finger.
    scratch.subVectors(goo.uCenter.value, lastTouchWorld).normalize();
    leanSprings[0].v += scratch.x * boxSize * 1.4;
    leanSprings[1].v += scratch.y * boxSize * 1.4;
    jiggle.v += 1.2;
    haptic(12);
  } else if (interval > 1) {
    mood.curiosity = Math.min(1, mood.curiosity + 0.4);
    mood.excitement *= 0.7;
  }
}

function pinchDistance() {
  return Math.hypot(touches[0].x - touches[1].x, touches[0].y - touches[1].y) || 1;
}

function updateSqueezeAxis() {
  const dx = touches[1].x - touches[0].x;
  const dy = touches[1].y - touches[0].y;
  squeezeAxis.copy(cameraRight).multiplyScalar(dx).addScaledVector(cameraUp, -dy).applyMatrix3(toLocalRotation).normalize();
  squeeze.axisTarget.copy(squeezeAxis);
}

function endPrimaryGesture(now) {
  if (pointer.gesture === GESTURE_DRAG && rope.mode === ROPE_DRAG) {
    // A long strand let go can't hold together: its end pinches off instead of all snapping home.
    if (rope.end.distanceTo(rope.anchor) > 0.6) breakRope();
    else setRopeMode(ROPE_RETRACT);
    holdPull(rope.anchor, -0.04, SUCK_SECONDS, now, 'pullRelease');
    splash(rope.end, grabNormal, 0.35, now);
    ripple(rope.anchor, 0.016, now);
    jiggle.v -= 1.2;
    sound.snap(0.5);
  } else if (pointer.gesture === GESTURE_ENGULF) {
    pull.engulfTarget = 0;
    gather.target = 0;
    holdPull(pullPoint, -0.05, SUCK_SECONDS * 1.3, now, 'pullRelease');
    ripple(rope.anchor, 0.022, now);
    jiggle.v += 1;
    sound.squish(0.8);
  }
  if (rope.mode === ROPE_REACH) setRopeMode(ROPE_RETRACT);
}

canvas.addEventListener('pointerdown', (event) => {
  sound.unlock();
  if (!interacted) window.bcTrack('box_touched');
  markInteracted();
  loadJack();
  const now = goo.uTime.value;
  if (phase !== PHASE_BOX) {
    storyTap(event, now);
    return;
  }
  const slot = touches[0].id === -1 ? 0 : touches[1].id === -1 ? 1 : -1;
  if (slot === -1) return;
  const touch = touches[slot];
  touch.id = event.pointerId;
  touch.x = touch.startX = event.clientX;
  touch.y = touch.startY = event.clientY;
  touch.startTime = now;
  touch.lastStamp = event.timeStamp / 1000;
  touch.speed = 0;
  canvas.setPointerCapture(event.pointerId);

  if (slot === 1) {
    endPrimaryGesture(now);
    pointer.gesture = GESTURE_PINCH;
    pointer.pinchStartDistance = pinchDistance();
    retune(squeeze.spring, 'squeeze');
    updateSqueezeAxis();
    return;
  }

  setPointerNdc(event.clientX, event.clientY);
  pointer.snapped = false;
  swipe.inside = false;
  noteTouch(now);
  if (!hitTestBox()) {
    pointer.gesture = GESTURE_OFF_BOX;
    return;
  }
  pointer.gesture = GESTURE_PRESS;
  if (rope.mode === ROPE_REACH) setRopeMode(ROPE_RETRACT);
  rope.anchor.copy(hitPoint);
  boxSurfaceNormal(hitPoint, grabNormal);
  // Anticipation: the surface rises toward the finger in the very next frame.
  pullPoint.copy(hitPoint).addScaledVector(grabNormal, 0.05);
  pull.radiusTarget = 0.22;
  holdPull(pullPoint, mood.excitement > 0.35 ? -0.03 : 0.07, ANTICIPATION_SECONDS, now, 'anticipation');
  ripple(hitPoint, 0.012, now);
  haptic(6);
}, { passive: true });

canvas.addEventListener('pointermove', (event) => {
  if (phase !== PHASE_BOX) {
    setPointerNdc(event.clientX, event.clientY);
    if (event.pointerType === 'mouse' || event.buttons) jack.lookAtScreen(pointerNdc.x, pointerNdc.y);
    return;
  }
  const slot = touches[0].id === event.pointerId ? 0 : touches[1].id === event.pointerId ? 1 : -1;
  if (slot === -1) {
    if (event.pointerType === 'mouse' && touches[0].id === -1) setPointerNdc(event.clientX, event.clientY);
    return;
  }
  const now = goo.uTime.value;
  const touch = touches[slot];
  if (slot === 0 && pointer.gesture === GESTURE_OFF_BOX && trackSwipe(touch.x, touch.y, event.clientX, event.clientY, event.timeStamp / 1000)) {
    touch.id = -1;
    return;
  }
  // Event timestamps, not frame time: several moves can land in one frame and would divide by ~0.
  const moved = Math.hypot(event.clientX - touch.x, event.clientY - touch.y);
  const stamp = event.timeStamp / 1000;
  const elapsedSince = Math.max(stamp - touch.lastStamp, 1 / 250);
  touch.speed += (moved / elapsedSince - touch.speed) * (1 - Math.exp(-elapsedSince / 0.05));
  touch.x = event.clientX;
  touch.y = event.clientY;
  touch.lastStamp = stamp;

  if (pointer.gesture === GESTURE_PINCH) {
    squeeze.target = THREE.MathUtils.clamp(1 - pinchDistance() / pointer.pinchStartDistance, -0.3, 0.42);
    updateSqueezeAxis();
    return;
  }
  if (slot !== 0) return;
  setPointerNdc(event.clientX, event.clientY);
  if (pointer.gesture === GESTURE_PRESS && Math.hypot(touch.x - touch.startX, touch.y - touch.startY) > 8) {
    pointer.gesture = GESTURE_DRAG;
    setRopeMode(ROPE_DRAG);
    rope.end.copy(rope.anchor);
    rope.endVelocity.set(0, 0, 0);
    ripple(rope.anchor, 0.014, now);
    sound.stretch(Math.min(1, touch.speed / 1500));
  }
}, { passive: true });

function releasePointer(event) {
  if (phase !== PHASE_BOX) {
    if (event.pointerType !== 'mouse') pointer.present = false;
    return;
  }
  const slot = touches[0].id === event.pointerId ? 0 : touches[1].id === event.pointerId ? 1 : -1;
  if (slot === -1) return;
  const now = goo.uTime.value;
  const touch = touches[slot];

  if (pointer.gesture === GESTURE_PINCH) {
    squeeze.target = 0;
    retune(squeeze.spring, 'squeezeRelease');
    ripple(PINCH_RIPPLE_POINT, 0.018, now);
    sound.squish(0.6 + Math.abs(squeeze.spring.x));
    pointer.gesture = GESTURE_NONE;
  } else if (slot === 0 && pointer.gesture === GESTURE_PRESS) {
    // Tap: a tiny inward suck, then the bloom. Longer and faster presses bloom bigger.
    const held = now - touch.startTime;
    const strength = THREE.MathUtils.clamp(0.85 + held * 1.1 + touch.speed / 4000, 0.8, 1.35) * (mood.excitement > 0.35 ? 0.75 : 1);
    holdPull(pullPoint, -0.04, SUCK_SECONDS, now, 'pullRelease');
    bloom.pendingAt = now + SUCK_SECONDS;
    bloom.pendingStrength = strength;
    bloom.point.copy(rope.anchor);
    bloom.normal.copy(grabNormal);
    pointer.gesture = GESTURE_NONE;
  } else if (slot === 0) {
    endPrimaryGesture(now);
    pointer.gesture = GESTURE_NONE;
  }

  touch.id = -1;
  if (slot === 0 && touches[1].id !== -1) {
    // Keep the remaining finger as the primary, but don't restart a gesture mid-touch.
    Object.assign(touches[0], touches[1]);
    touches[1].id = -1;
  }
  if (event.pointerType !== 'mouse' && touches[0].id === -1) pointer.present = false;
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && touches[0].id === -1) pointer.present = false;
});
// Safari would otherwise zoom, scroll, select or pop the callout menu during gestures.
for (const type of ['touchstart', 'touchmove']) canvas.addEventListener(type, (event) => event.preventDefault(), { passive: false });
for (const type of ['gesturestart', 'gesturechange', 'contextmenu']) document.addEventListener(type, (event) => event.preventDefault());

const splashSide = new THREE.Vector3();
const splashCore = new THREE.Vector3();
const splashVelocity = new THREE.Vector3();
function triggerBloom(now) {
  const strength = bloom.pendingStrength;
  bloom.pendingAt = Infinity;
  // The hit test uses a sharp box; the real skin is rounded and sits inside it at edges and
  // corners, so snap the splash onto a rounded box or it floats off the surface there.
  splashCore.copy(bloom.point).clampScalar(-0.24, 0.24);
  bloom.normal.subVectors(bloom.point, splashCore).normalize();
  bloom.point.copy(splashCore).addScaledVector(bloom.normal, 0.2);
  // Crowns get their own slots so a fresh tap never cuts off one still falling back in.
  let oldest = Infinity;
  for (let i = 0; i < CROWN_SLOTS; i++) {
    if (goo.uCrown.value[i].w < oldest) {
      oldest = goo.uCrown.value[i].w;
      crownSlot = i;
    }
  }
  goo.uCrown.value[crownSlot].set(bloom.point.x, bloom.point.y, bloom.point.z, now);
  goo.uCrownNormal.value[crownSlot].set(bloom.normal.x, bloom.normal.y, bloom.normal.z, strength);
  for (let i = 0; i < 2; i++) {
    const angle = Math.random() * Math.PI * 2;
    splashSide.set(Math.cos(angle), 0, Math.sin(angle)).projectOnPlane(bloom.normal).normalize();
    splashVelocity.copy(bloom.normal).multiplyScalar(randomBetween(0.7, 1.1) * strength)
      .addScaledVector(splashSide, randomBetween(0.3, 0.6)).y += 0.9;
    scratch.copy(bloom.point).addScaledVector(bloom.normal, 0.06).addScaledVector(splashSide, 0.08);
    spawnFall(scratch, splashVelocity, randomBetween(0.022, 0.034) * strength, 0.005);
  }
  splash(bloom.point, bloom.normal, 0.9 * strength, now);
  ripple(bloom.point, 0.02 * strength, now);
  jiggle.v += 0.8 * strength;
  sound.bloom(strength);
  haptic(8);
}

function updateTouchLife(now) {
  if (bloom.pendingAt <= now) triggerBloom(now);

  if (pointer.gesture === GESTURE_PRESS && now - touches[0].startTime > LONG_PRESS_SECONDS) {
    pointer.gesture = GESTURE_ENGULF;
    pullPoint.copy(rope.anchor).addScaledVector(grabNormal, 0.08);
    pull.radiusTarget = 0.36;
    pull.engulfTarget = 0.3;
    retune(pull.spring, 'engulf');
    gather.target = 1;
    scratch.copy(rope.anchor).addScaledVector(grabNormal, 0.3);
    fleckUniforms.uGather.value.set(scratch.x, scratch.y, scratch.z, 0);
    haptic(10);
    sound.squish(0.5);
  }

  pull.target = now < pull.holdUntil ? pull.hold : pointer.gesture === GESTURE_ENGULF ? pull.engulfTarget : 0;
  if (pointer.gesture === GESTURE_ENGULF) pull.centerTarget.copy(pullPoint);
}

function updateFingerResponse(now) {
  leanTarget.copy(idleLean.target);
  const shy = mood.excitement > 0.35;
  let reachScale = 1;

  if (pointer.gesture === GESTURE_PINCH) {
    if (rope.mode === ROPE_REACH) setRopeMode(ROPE_RETRACT);
    return;
  }
  if (pointer.present) {
    if (!fingerToWorld(fingerWorld)) return;
  } else if (mood.hasTouched && !shy && (mood.curiosity > 0.25 || now - mood.lastTouchAt > LONELY_AFTER_SECONDS)) {
    // No finger: curious or lonely, it goes looking where it was last touched.
    fingerWorld.copy(lastTouchWorld);
    const lonely = now - mood.lastTouchAt > LONELY_AFTER_SECONDS;
    reachScale = lonely ? 0.45 + 0.2 * Math.sin(now * 0.7) : 0.7 * mood.curiosity + 0.2;
    scratch.subVectors(lastTouchWorld, goo.uCenter.value).normalize();
    leanTarget.addScaledVector(scratch, (lonely ? 0.12 : 0.06) * boxSize);
  } else {
    if (rope.mode === ROPE_REACH) setRopeMode(ROPE_RETRACT);
    if (shy && mood.hasTouched) {
      scratch.subVectors(goo.uCenter.value, lastTouchWorld).normalize();
      leanTarget.addScaledVector(scratch, 0.08 * boxSize * mood.excitement);
    }
    return;
  }
  worldToLocal(fingerWorld, fingerLocal);

  if (rope.mode === ROPE_DRAG) {
    // Drag in the plane of the grabbed spot: through the centre, a strand pulled off the front
    // face would aim back through the body and only its far half would show.
    anchorWorld.copy(rope.anchor).multiplyScalar(boxSize).applyMatrix3(goo.uRot.value).add(goo.uCenter.value);
    if (fingerToWorld(fingerWorld, anchorWorld)) worldToLocal(fingerWorld, fingerLocal);
    rope.target.copy(fingerLocal);
    ropeDirection.subVectors(rope.end, rope.anchor);
    scratch.copy(ropeDirection).applyMatrix3(goo.uRot.value);
    leanTarget.addScaledVector(scratch, 0.05 * boxSize);
    if (ropeDirection.length() > ROPE_SNAP_LENGTH) {
      breakRope();
      pointer.snapped = true;
      pointer.gesture = GESTURE_NONE;
      splash(rope.end, ropeDirection.normalize(), 0.7, now);
      leanSprings[0].v += scratch.x * boxSize * 0.6;
      leanSprings[1].v += scratch.y * boxSize * 0.6;
      jiggle.v += 1.6;
      ripple(rope.anchor, 0.024, now);
      sound.snap(1);
      haptic(15);
    }
    return;
  }

  const onBox = pointer.gesture === GESTURE_PRESS || pointer.gesture === GESTURE_ENGULF;
  const distance = fingerLocal.length();
  if (!shy && !onBox && !pointer.snapped && distance > 0.6 && distance < 2.1) {
    reachDirection.copy(fingerLocal).normalize();
    if (rope.mode !== ROPE_REACH) {
      const largest = Math.max(Math.abs(reachDirection.x), Math.abs(reachDirection.y), Math.abs(reachDirection.z));
      rope.anchor.copy(reachDirection).multiplyScalar(0.42 / largest);
      if (rope.mode === ROPE_OFF) rope.end.copy(rope.anchor);
      setRopeMode(ROPE_REACH);
    }
    // Kept short: liquid can only bulge and lean toward a finger; a long reach reads as a spout.
    const reach = Math.min(distance - 0.62, 0.18) * reachScale;
    // The tip droops under its own weight, so it hangs toward the finger instead of pointing.
    rope.target.copy(rope.anchor).addScaledVector(reachDirection, reach).y -= reach * 0.45;
    scratch.copy(reachDirection).applyMatrix3(goo.uRot.value);
    leanTarget.addScaledVector(scratch, 0.07 * boxSize * reachScale);
  } else if (rope.mode === ROPE_REACH) {
    setRopeMode(ROPE_RETRACT);
  }
}

// --- Uniform upload.
function writeUniforms(t) {
  goo.uTime.value = t;
  goo.uBreath.value = 1 + Math.sin(breath.phase) * breath.amplitude * motionScale;
  goo.uSlump.value = softLimit(slump.spring.x, -0.15, 1.1);
  goo.uJiggle.value = softLimit(jiggle.x * 0.07, -0.1, 0.1);
  goo.uShiver.value = Math.max(0, shiver.spring.x);
  goo.uTight.value = THREE.MathUtils.clamp(tight.x, 0, 1);
  goo.uPull.value.set(pull.center.x, pull.center.y, pull.center.z, softLimit(pull.spring.x, -0.08, 0.3));
  goo.uPullRadius.value = pull.radius;
  goo.uSqueeze.value.set(squeeze.axis.x, squeeze.axis.y, squeeze.axis.z, softLimit(squeeze.spring.x, -0.35, 0.5));
  fleckUniforms.uGather.value.w = THREE.MathUtils.clamp(gather.spring.x, 0, 1);

  let looseExtent = 0;
  for (let i = 0; i < DRIP_SLOTS; i++) {
    const drip = drips[i];
    goo.uDripRoot.value[i].set(drip.root.x, drip.root.y, drip.root.z, drip.weight);
    goo.uDrip.value[i].set(drip.bead.x, drip.bead.y, drip.bead.z, drip.radius);
  }
  for (let i = 0; i < FALL_SLOTS; i++) {
    const fall = falls[i];
    goo.uFall.value[i].set(fall.position.x, fall.position.y, fall.position.z, fall.radius);
    goo.uFallTail.value[i].set(fall.tail.x, fall.tail.y, fall.tail.z, fall.flatten);
    if (fall.radius > 0) looseExtent = Math.max(looseExtent, fall.position.length() + fall.radius * 3 + 0.1);
  }
  for (let i = 0; i < CROWN_SLOTS; i++) {
    const crown = goo.uCrown.value[i];
    if (t - crown.w < 1) looseExtent = Math.max(looseExtent, Math.hypot(crown.x, crown.y, crown.z) + 0.45);
  }

  if (rope.mode === ROPE_RETRACT && rope.end.distanceTo(rope.anchor) < 0.03 && rope.endVelocity.length() < 0.3) {
    rope.mode = ROPE_OFF;
  }
  let ropeExtent = 0;
  if (rope.thick === 0) {
    goo.uRopeA.value.w = 0;
    goo.uRopeB.value.w = 0;
  } else {
    // A slump lowers the top while the bottom stays put; the root rides the skin down with it.
    const rootY = -0.43 + (rope.root.y + 0.43) * (1 - 0.45 * goo.uSlump.value);
    goo.uRopeA.value.set(rope.root.x, rootY, rope.root.z, rope.thick);
    goo.uRopeB.value.set(rope.end.x, rope.end.y, rope.end.z, Math.max(rope.tipThick, 1e-4));
    goo.uRopeMid.value.set(rope.mid.x, rope.mid.y, rope.mid.z, Math.max(rope.neck, 1e-4));
    ropeExtent = Math.max(rope.end.length(), rope.mid.length()) + 0.2;
  }
  goo.uBoundRadius.value = Math.max(BASE_BOUND_RADIUS, ropeExtent, looseExtent);
}

// Fits the raymarch quad to the bounding sphere on screen, so pixels outside it cost nothing.
function fitRaymarchRect() {
  scratch.copy(goo.uCenter.value).project(camera);
  const depth = goo.uCenter.value.distanceTo(camera.position);
  const radiusNdcY = (goo.uBoundRadius.value * boxSize / depth / halfFovTan) * 1.15;
  const radiusNdcX = radiusNdcY / camera.aspect;
  const left = Math.max(-1, scratch.x - radiusNdcX);
  const right = Math.min(1, scratch.x + radiusNdcX);
  const bottom = Math.max(-1, scratch.y - radiusNdcY);
  const top = Math.min(1, scratch.y + radiusNdcY);
  rectPositions.setXY(0, left, top);
  rectPositions.setXY(1, right, top);
  rectPositions.setXY(2, left, bottom);
  rectPositions.setXY(3, right, bottom);
  rectPositions.needsUpdate = true;
}

// Contact shadow and floor mirror line follow the body; the shadow falls away from the key light.
function updateFloor() {
  const floorY = composite.uFloorY.value;
  const lift = Math.max(0.05, body.position.y - floorY - boxSize * 0.5 * (1 - goo.uSlump.value * 0.4));
  composite.uShadowCenter.value.set(
    body.position.x - KEY_LIGHT_DIRECTION.x * lift * 0.35,
    floorY,
    body.position.z - KEY_LIGHT_DIRECTION.z * lift * 0.35,
  );
  composite.uShadowRadius.value = boxSize * 0.62 + lift * 0.45;
  composite.uShadowStrength.value = THREE.MathUtils.clamp(0.42 * boxSize / lift, 0.3, 0.85);
  scratch.set(body.position.x, floorY, body.position.z).project(camera);
  composite.uMirrorY.value = scratch.y * 0.5 + 0.5;
}

// --- Adaptive raymarch density: small steps, so the blur change is hard to notice.
let frameTimeSum = 0;
let frameTimeCount = 0;
let calmWindows = 0;
function adaptResolution(frameSeconds) {
  if (fixedRaymarchDpr) return;
  frameTimeSum += frameSeconds;
  frameTimeCount++;
  if (frameTimeCount < 45) return;
  const average = frameTimeSum / frameTimeCount;
  frameTimeSum = 0;
  frameTimeCount = 0;
  if (average > 0.0185 && raymarchDpr > RAYMARCH_DPR.min) {
    raymarchDpr = Math.max(RAYMARCH_DPR.min, raymarchDpr - RAYMARCH_DPR.step);
    calmWindows = 0;
    sizeGooTarget();
  } else if (average < 0.0172 && raymarchDpr < RAYMARCH_DPR.max && ++calmWindows >= 4) {
    raymarchDpr = Math.min(RAYMARCH_DPR.max, raymarchDpr + RAYMARCH_DPR.step);
    calmWindows = 0;
    sizeGooTarget();
  }
}

// --- The cut: a stroke from off the box that slices across it.
const swipe = { inside: false, entryX: 0, entryY: 0, entryTime: 0, path: 0 };
const swipeSample = new THREE.Vector2();
const boxScreenCenter = new THREE.Vector2();

function exitsFarSide(exitX, exitY) {
  scratch.copy(goo.uCenter.value).project(camera);
  boxScreenCenter.set((scratch.x * 0.5 + 0.5) * window.innerWidth, (0.5 - scratch.y * 0.5) * window.innerHeight);
  const inX = swipe.entryX - boxScreenCenter.x;
  const inY = swipe.entryY - boxScreenCenter.y;
  const outX = exitX - boxScreenCenter.x;
  const outY = exitY - boxScreenCenter.y;
  return (inX * outX + inY * outY) / (Math.hypot(inX, inY) * Math.hypot(outX, outY) || 1) < -0.2;
}

function boxScreenPixels() {
  return (boxSize / (BOX_DISTANCE * 2 * halfFovTan)) * window.innerHeight;
}

// Walks the segment since the last move in small steps, so a fast flick can't skip over the box.
function trackSwipe(fromX, fromY, toX, toY, stamp) {
  const length = Math.hypot(toX - fromX, toY - fromY);
  const steps = Math.max(1, Math.ceil(length / 16));
  for (let i = 1; i <= steps; i++) {
    swipeSample.set(fromX + ((toX - fromX) * i) / steps, fromY + ((toY - fromY) * i) / steps);
    setPointerNdc(swipeSample.x, swipeSample.y);
    const inside = hitTestBox();
    if (inside && !swipe.inside) {
      swipe.inside = true;
      swipe.entryX = swipeSample.x;
      swipe.entryY = swipeSample.y;
      swipe.entryTime = stamp;
      swipe.path = 0;
    } else if (inside) {
      swipe.path += length / steps;
      if (swipe.path >= CUT_SPAN * boxScreenPixels() && stamp - swipe.entryTime <= CUT_QUICK_SECONDS) {
        startCut(swipe.entryX, swipe.entryY, swipeSample.x, swipeSample.y);
        return true;
      }
    } else if (swipe.inside) {
      swipe.inside = false;
      const crossedFar = swipe.path >= CUT_SPAN * boxScreenPixels() && exitsFarSide(swipeSample.x, swipeSample.y);
      if (crossedFar && stamp - swipe.entryTime <= CUT_PASS_SECONDS) {
        startCut(swipe.entryX, swipe.entryY, swipeSample.x, swipeSample.y);
        return true;
      }
    }
  }
  setPointerNdc(toX, toY);
  return false;
}

// --- Story: cut, the box splits and glows, the camera dives in, and inside is the office where
// Jack rises from a puddle. Driven by one clock so every beat can be skipped by jumping it forward.
const PHASE_BOX = 0;
const PHASE_STORY = 1;
const PHASE_OFFICE = 2;
const DIVE_START = 0.45;
const DIVE_SECONDS = reducedMotion ? 0.3 : 1.6;
// Share of the eased dive spent in the void; the rest glides down into the office.
const DIVE_SWITCH = reducedMotion ? 0.5 : 0.42;
const DIVE_END = DIVE_START + DIVE_SECONDS;
const SETTLE_SECONDS = reducedMotion ? 0 : 1.5;
const SETTLE_END = DIVE_END + SETTLE_SECONDS;
const RISE_START = DIVE_END + (reducedMotion ? 0.3 : 0.95);
const DRAIN_START = RISE_START + 0.55;
const DRAIN_END = DRAIN_START + 0.85;
const STORY_END = DRAIN_END + 0.8;
// Eased dive progress where the view cuts from the void to the office.
const SWITCH_AT = DIVE_START + (1 - Math.cbrt(1 - DIVE_SWITCH)) * DIVE_SECONDS;
const PUDDLE = { radius: 0.19, height: 0.016, settledRadius: 0.155, settledHeight: 0.008 };
// Lifted above cam_start: the view comes down through the box opening.
const DIVE_ENTRY_LIFT = new THREE.Vector3(0, 0.42, 0.12);
const DESK_LINE = 'Hire Jack. He works nights.';

let phase = PHASE_BOX;
let stage = 'land';
let storyTime = 0;
let lastStoryTime = 0;
let lastStoryTapAt = -Infinity;
let jackLoaded = false;
let officeLoaded = false;
let puddleFade = 1;
const storyFrom = { position: new THREE.Vector3(), euler: new THREE.Euler() };
const cutRayA = new THREE.Vector3();
const cutRayB = new THREE.Vector3();
const cutNormal = new THREE.Vector3();
const storyPoint = new THREE.Vector3();
const diveTarget = new THREE.Vector3();
const diveEntry = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 60 };
const CAMERA_GLIDE_SECONDS = reducedMotion ? 0.01 : 1.6;
// Off to the locker's left and a little nearer the camera, so he never stands in front of the hooks.
const LOCKER_STAND_SHIFT = new THREE.Vector3(-0.055, 0, 0.1);
// How far he turns from the camera toward the open locker: three-quarters, so his face still reads.
const LOCKER_TURN = 0.4;
const cameraFrom = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 60 };
const cameraNow = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 60 };
let cameraGoal = null;
let cameraGlide = 1;
const TOWARD_CAMERA = new THREE.Vector3(0, 0, 1);
const flash = document.getElementById('flash');
const firstLine = line.textContent;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => x * x * (3 - 2 * x);
const easeOutCubic = (x) => 1 - (1 - x) ** 3;
const progress = (from, to) => clamp01((storyTime - from) / (to - from));
const crossed = (at) => lastStoryTime < at && storyTime >= at;

const outfits = createOutfits(jack, { onChange: onOutfitChange });
const chat = createChat({
  bullets: () => outfits.bullets,
  onOpen: () => pause('chat'),
  onClose: () => resume('chat'),
});

function screenRay(x, y, out) {
  return out.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
}

function quietBoxLife() {
  rope.mode = ROPE_OFF;
  settleDrips();
  bloom.pendingAt = Infinity;
  slump.target = 0;
  shiver.target = 0;
  pull.engulfTarget = 0;
  pull.holdUntil = 0;
  gather.target = 0;
  squeeze.target = 0;
  leanTarget.set(0, 0, 0);
  pointer.gesture = GESTURE_NONE;
  touches[0].id = -1;
  touches[1].id = -1;
}

function loadJack() {
  jack.load().then(() => { jackLoaded = true; });
}
function loadOffice() {
  office.load().then(() => { officeLoaded = true; });
}

function beginStory(at) {
  storyFrom.position.copy(body.position);
  storyFrom.euler.copy(body.euler);
  phase = PHASE_STORY;
  storyTime = at;
  lastStoryTime = at;
  quietBoxLife();
  hint.classList.add('gone');
  document.body.classList.add('cut');
}

function startCut(entryX, entryY, exitX, exitY) {
  // The seam is the plane through the eye that contains the whole stroke.
  screenRay(entryX, entryY, cutRayA);
  screenRay(exitX, exitY, cutRayB);
  cutNormal.crossVectors(cutRayA, cutRayB).normalize();
  const offset = (cutNormal.dot(camera.position) - cutNormal.dot(goo.uCenter.value)) / boxSize;
  storyPoint.copy(cutNormal).applyMatrix3(toLocalRotation);
  goo.uSeam.value.set(storyPoint.x, storyPoint.y, storyPoint.z, offset);
  composite.uSeamA.value.set(entryX / window.innerWidth, 1 - entryY / window.innerHeight);
  composite.uSeamB.value.set(exitX / window.innerWidth, 1 - exitY / window.innerHeight);
  loadJack();
  loadOffice();
  beginStory(0);
  window.bcTrack('box_cut');
  sound.snap(1.2);
  haptic(15);
}

function showLine(text) {
  if (line.textContent === text) {
    line.classList.add('shown');
    return;
  }
  line.classList.remove('shown');
  setTimeout(() => {
    line.textContent = text;
    line.classList.add('shown');
  }, line.classList.contains('shown') ? 700 : 0);
}

// The void's raymarch target is the biggest thing on the GPU; the office doesn't need it.
function enterOffice() {
  if (inOffice) return;
  inOffice = true;
  gooTarget.setSize(1, 1);
  office.scene.add(jack.root, jack.pool);
  const land = office.markers.jack_land;
  jack.placeAt(land.position, 0);
  jack.pool.position.copy(land.position);
  jack.setBodyVisible(false);
  jack.setSheath(0, 0, 0);
  jack.setPuddle(PUDDLE.radius, PUDDLE.height);
  puddleFade = 1;
  stage = 'land';
}

function leaveOffice() {
  inOffice = false;
  office.closeLocker();
  jack.stopLife();
  jack.setBodyVisible(false);
  jack.setSheath(0, 0, 0);
  jack.setPuddle(0, 0);
  for (const name of ['hardhat', 'scrubscap', 'headset', 'whiteboard']) office.setHungVisible(name, true);
  sizeGooTarget();
}

function resetToBox() {
  phase = PHASE_BOX;
  goo.uSeamGlow.value = 0;
  goo.uSplit.value = 0;
  goo.uSeam.value.set(1, 0, 0, 9);
  composite.uSeamLight.value = 0;
  fleckUniforms.uFleckFade.value = 1;
  flash.style.opacity = 0;
  camera.position.copy(HOME_CAMERA);
  camera.fov = homeFov;
  syncCamera();
  leaveOffice();
  line.classList.remove('shown');
  line.textContent = firstLine;
  document.body.classList.remove('cut');
  outfits.hide();
  quietBoxLife();
}

function holdCamera(pose) {
  cameraNow.position.copy(pose.position);
  cameraNow.quaternion.copy(pose.quaternion);
  cameraNow.fov = pose.fov;
  cameraGoal = null;
  office.setCamera(cameraNow);
}

function glideCamera(pose) {
  cameraFrom.position.copy(cameraNow.position);
  cameraFrom.quaternion.copy(cameraNow.quaternion);
  cameraFrom.fov = cameraNow.fov;
  cameraGoal = pose;
  cameraGlide = 0;
}

function updateCameraGlide(dt) {
  if (!cameraGoal) return;
  cameraGlide = Math.min(1, cameraGlide + dt / CAMERA_GLIDE_SECONDS);
  const t = ease(cameraGlide);
  cameraNow.position.lerpVectors(cameraFrom.position, cameraGoal.position, t);
  cameraNow.quaternion.slerpQuaternions(cameraFrom.quaternion, cameraGoal.quaternion, t);
  cameraNow.fov = THREE.MathUtils.lerp(cameraFrom.fov, cameraGoal.fov, t);
  office.setCamera(cameraNow);
  if (cameraGlide === 1) cameraGoal = null;
}

function restingClip() {
  if (outfits.worn.has('headset')) return 'phone';
  return stage === 'desk' ? 'typing' : 'idle';
}

// Test jumps straight to a settled beat.
function jumpTo(target) {
  beginStory(STORY_END);
  enterOffice();
  phase = PHASE_OFFICE;
  holdCamera(target === 'desk' ? office.poses.cam_desk : office.poses.cam_room);
  jack.setBodyVisible(true);
  jack.setPuddle(PUDDLE.settledRadius, PUDDLE.settledHeight);
  stage = target;
  if (target === 'desk') {
    const seat = office.markers.jack_desk_seat;
    jack.placeAt(seat.position, yawOf(seat.quaternion));
    jack.setPuddle(0, 0);
    jack.startLife('typing', false);
    showLine(DESK_LINE);
  } else {
    jack.startLife('idle', false);
    showLine(firstLine);
  }
  jack.blink(goo.uTime.value + 0.6, 0.5);
}
if (startAt) {
  Promise.all([jack.load(), office.load()]).then(() => {
    jackLoaded = true;
    officeLoaded = true;
    jumpTo(startAt);
  });
}

const yawEuler = new THREE.Euler();
function yawOf(quaternion) {
  return yawEuler.setFromQuaternion(quaternion, 'YXZ').y;
}

// The locker is the one obvious next tap: doors open, props on their hooks, Jack hops over.
function openLocker() {
  stage = 'locker';
  office.openLocker();
  jack.loadProps().then(() => {
    office.hangProps(jack.props);
    for (const name of outfits.worn) office.setHungVisible(name, false);
  });
  const stand = office.markers.locker_front.position.clone().add(LOCKER_STAND_SHIFT);
  const towardLocker = Math.atan2(office.lockerInside.x - stand.x, office.lockerInside.z - stand.z);
  const towardCamera = Math.atan2(office.camera.position.x - stand.x, office.camera.position.z - stand.z);
  const yaw = towardCamera + LOCKER_TURN * Math.atan2(Math.sin(towardLocker - towardCamera), Math.cos(towardLocker - towardCamera));
  jack.hopTo(stand, yaw).then(() => outfits.show());
  glideCamera(office.poses.cam_locker);
  haptic(8);
}

function onOutfitChange(name, worn) {
  office.setHungVisible(name, !worn.has(name));
  jack.setBase(restingClip());
  if (worn.has(name) && stage === 'locker') goToDesk();
}

async function goToDesk() {
  stage = 'desk-bound';
  await jack.whenSettled();
  const seat = office.markers.jack_desk_seat;
  stage = 'desk';
  jack.setBase(restingClip());
  glideCamera(office.poses.cam_desk);
  await jack.hopTo(seat.position, yawOf(seat.quaternion), 'sitSettle');
  showLine(DESK_LINE);
}

function storyTap(event, now) {
  setPointerNdc(event.clientX, event.clientY);
  jack.lookAtScreen(pointerNdc.x, pointerNdc.y);
  if (phase === PHASE_STORY) {
    // Tap to skip: the dive lands, then the settle and rise jump to their ends.
    if (!officeLoaded) return;
    const next = [DIVE_END, SETTLE_END, STORY_END].find((beat) => beat > storyTime + 0.01);
    storyTime = next === undefined ? STORY_END : next;
    return;
  }
  const isDoubleTap = now - lastStoryTapAt < DOUBLE_TAP_SECONDS;
  lastStoryTapAt = now;
  const prop = office.propAt(pointerNdc.x, pointerNdc.y);
  if (prop) {
    outfits.pick(prop);
    return;
  }
  if (stage === 'land' && office.isLocker(pointerNdc.x, pointerNdc.y)) {
    openLocker();
    return;
  }
  // A double tap on empty space goes back to the box (for testing).
  if (!isDoubleTap) return;
  raycaster.setFromCamera(pointerNdc, office.camera);
  if (raycaster.intersectObjects(jack.meshes, false).length === 0) resetToBox();
}

function updateDive() {
  const eased = easeOutCubic(progress(DIVE_START, DIVE_END));
  if (eased < DIVE_SWITCH) {
    // In the void: straight at the glowing seam, squeezing the field of view for punch.
    const into = eased / DIVE_SWITCH;
    diveTarget.copy(anchor).sub(HOME_CAMERA);
    const travel = reducedMotion ? 0 : Math.max(0, diveTarget.length() - boxSize * 0.9);
    camera.position.copy(HOME_CAMERA).addScaledVector(diveTarget.normalize(), travel * into);
    camera.fov = homeFov * (1 - (reducedMotion ? 0 : 0.22) * into);
    syncCamera();
    flash.style.opacity = THREE.MathUtils.smoothstep(into, 0.5, 1).toFixed(3);
    return;
  }
  enterOffice();
  const down = (eased - DIVE_SWITCH) / (1 - DIVE_SWITCH);
  if (reducedMotion) {
    office.setCamera(office.poses.cam_room);
  } else if (storyTime < DIVE_END) {
    const start = office.poses.cam_start;
    diveEntry.position.copy(start.position).add(DIVE_ENTRY_LIFT);
    diveEntry.quaternion.copy(start.quaternion);
    diveEntry.fov = start.fov;
    office.setCamera(diveEntry, start, down, THREE.MathUtils.lerp(0.85, 1, down));
  } else {
    office.setCamera(office.poses.cam_start, office.poses.cam_room, ease(progress(DIVE_END, SETTLE_END)));
  }
  flash.style.opacity = (1 - THREE.MathUtils.smoothstep(down, 0, 0.35)).toFixed(3);
}

function updateStory(now, dt) {
  storyTime += dt;
  // Hold on the glowing split until the office has arrived, and in the puddle until Jack has.
  if (!officeLoaded && storyTime > SWITCH_AT - 0.02) storyTime = SWITCH_AT - 0.02;
  if (!jackLoaded && storyTime > RISE_START) storyTime = RISE_START;
  const s = storyTime;

  const square = ease(progress(0, 0.7));
  body.position.lerpVectors(storyFrom.position, anchor, square);
  body.euler.set(storyFrom.euler.x * (1 - square), storyFrom.euler.y * (1 - square), storyFrom.euler.z * (1 - square));

  // The seam glows, the box splits along it, and the light inside spills out of the crack.
  goo.uSeamGlow.value = s < 0.3 ? s / 0.3 : 1;
  goo.uSplit.value = ease(progress(0.2, 0.75)) * 0.11;
  composite.uSeamLight.value = (s < 0.3 ? s / 0.3 : 1) * (1 + 1.5 * progress(0.3, SWITCH_AT));
  fleckUniforms.uFleckFade.value = 1 - progress(0.3, 1.2);

  if (crossed(0.32)) {
    storyPoint.set(goo.uSeam.value.x, goo.uSeam.value.y, goo.uSeam.value.z).multiplyScalar(goo.uSeam.value.w);
    splash(storyPoint, TOWARD_CAMERA, 0.5, now);
    sound.stretch(0.6);
  }
  if (s >= DIVE_START) updateDive();

  if (inOffice) {
    // Rising: a sheath of goo in Jack's own shape fills up from the puddle, with Jack hidden inside.
    // Draining: Jack is there; the sheath's level falls down his body, thinning. No drips: on his
    // low-poly sheath they broke into hard faceted shards instead of reading as liquid.
    const rising = progress(RISE_START, DRAIN_START);
    const draining = ease(progress(DRAIN_START, DRAIN_END));
    const level = s < DRAIN_START ? JACK_TOP_MODEL * (1 - (1 - rising) * (1 - rising)) : JACK_TOP_MODEL * (1 - draining);
    const sheathOn = s >= RISE_START && s < DRAIN_END;
    jack.setSheath(
      sheathOn ? Math.max(level, 0.001) : 0,
      s < DRAIN_START ? 0.012 : THREE.MathUtils.lerp(0.012, 0.003, draining),
      0,
    );
    jack.setBodyVisible(s >= DRAIN_START);
    const shrink = ease(progress(DRAIN_START, DRAIN_END + 0.3));
    jack.setPuddle(
      THREE.MathUtils.lerp(PUDDLE.radius, PUDDLE.settledRadius, shrink),
      THREE.MathUtils.lerp(PUDDLE.height, PUDDLE.settledHeight, shrink),
    );
  }
  if (crossed(RISE_START + 0.05)) sound.squish(1.1);
  if (crossed(DRAIN_END - 0.05)) jack.shake(now);
  if (crossed(DRAIN_END)) jack.startLife('idle', true);
  if (crossed(DRAIN_END + 0.3)) showLine(firstLine);
  if (crossed(DRAIN_END + 0.4)) jack.blink(now, 0.55);
  lastStoryTime = s;

  if (s >= STORY_END && phase === PHASE_STORY) {
    phase = PHASE_OFFICE;
    holdCamera(office.poses.cam_room);
    flash.style.opacity = 0;
  }
}

// The puddle he rose from soaks into the floor: slowly once he's settled, fast once he hops off.
const PUDDLE_SOAK_DELAY = 2.5;
let settledFor = 0;
function updateOffice(dt) {
  updateCameraGlide(dt);
  settledFor = phase === PHASE_OFFICE ? settledFor + dt : 0;
  const soakRate = stage !== 'land' ? 1.6 : settledFor > PUDDLE_SOAK_DELAY ? 0.45 : 0;
  if (soakRate > 0 && puddleFade > 0) {
    puddleFade = Math.max(0, puddleFade - dt * soakRate);
    jack.setPuddle(PUDDLE.settledRadius * (0.6 + 0.4 * puddleFade) * Math.sign(puddleFade), PUDDLE.settledHeight * puddleFade);
  }
}

// --- Hint after a quiet start.
setTimeout(() => {
  if (!interacted) hint.classList.add('shown');
}, HINT_DELAY_MS);

// --- Frame loop.
let frameHandle = 0;
let lastTime = 0;
let elapsed = 0;

function frame(now) {
  frameHandle = requestAnimationFrame(frame);
  const realDt = lastTime ? (now - lastTime) / 1000 : 1 / 60;
  lastTime = now;
  const dt = Math.min(realDt, 0.1);
  elapsed += dt;

  const t = elapsed;
  if (phase === PHASE_BOX) {
    updateIdleLife(t, dt);
    updateTouchLife(t);
    updateFingerResponse(t);
  } else if (phase === PHASE_STORY) {
    updateStory(t, dt);
  } else {
    updateOffice(dt);
  }

  if (inOffice) {
    goo.uTime.value = t;
    jack.update(t, dt, phase === PHASE_OFFICE || storyTime > DRAIN_END);
    office.update(t, dt, phase === PHASE_OFFICE && stage === 'land');
    office.render();
    return;
  }

  adaptResolution(realDt);
  const steps = Math.ceil(dt / PHYSICS_STEP);
  for (let i = 0; i < steps; i++) stepPhysics(dt / steps);

  if (phase === PHASE_BOX) placeBoxBody(t);
  body.matrix.makeRotationFromEuler(body.euler);
  goo.uRot.value.setFromMatrix4(body.matrix);
  toLocalRotation.copy(goo.uRot.value).transpose();
  goo.uCenter.value.copy(body.position);
  floorLocalY = (composite.uFloorY.value - body.position.y) / boxSize;
  writeUniforms(t);
  if (phase !== PHASE_BOX) goo.uBoundRadius.value = 1.8;
  fitRaymarchRect();
  if (phase === PHASE_BOX) updateFloor();

  renderer.setRenderTarget(gooTarget);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(gooScene, passCamera);
  renderer.setRenderTarget(null);
  renderer.render(overlayScene, camera);
}

function placeBoxBody(t) {
  body.position.set(
    anchor.x + leanSprings[0].x + Math.sin(t * 0.37) * 0.012 * boxSize * motionScale,
    anchor.y + leanSprings[1].x + Math.sin(t * 0.8) * 0.04 * boxSize * motionScale,
    anchor.z + leanSprings[2].x,
  );
  // Leaning tips the body the way it moves, which reads as intent rather than drift.
  body.euler.set(
    0.1 + Math.sin(t * 0.6 + 1.1) * 0.05 * motionScale - (leanSprings[1].x / boxSize) * 0.8,
    -0.62 + Math.sin(t * 0.19) * 0.14 * motionScale,
    Math.sin(t * 0.73) * 0.05 * motionScale - (leanSprings[0].x / boxSize) * 1.2,
  );
}

function start() {
  if (frameHandle || contextLost || pausedBy.size > 0) return;
  lastTime = 0;
  frameHandle = requestAnimationFrame(frame);
}
function stop() {
  cancelAnimationFrame(frameHandle);
  frameHandle = 0;
}
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

// --- The plain version, context loss and booking: the message never depends on WebGL.
const plain = document.getElementById('point');
// Full-screen HTML on top (the plain page, the chat) pauses the 3D, which nobody can see then.
const pausedBy = new Set();
let contextLost = false;

function pause(reason) {
  pausedBy.add(reason);
  stop();
}
function resume(reason) {
  pausedBy.delete(reason);
  start();
}

function openPlain(event) {
  event?.preventDefault();
  window.bcTrack('skip_used');
  plain.classList.add('open');
  document.body.classList.add('plain');
  pause('plain');
}
function closePlain() {
  plain.classList.remove('open');
  document.body.classList.remove('plain');
  resume('plain');
}
document.getElementById('skip').addEventListener('click', openPlain);
plain.querySelector('[data-back]').addEventListener('click', closePlain);
// Coming back from the corner page lands on the plain page, not the box.
if (location.hash === '#point') openPlain();
document.getElementById('talk').addEventListener('click', () => chat.open());

// iOS can lose the context under memory pressure and may never give it back, so don't wait:
// show the poster and the HTML message instead.
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  stop();
  document.getElementById('poster').hidden = false;
  document.body.classList.add('lost');
  document.body.classList.remove('cut');
});

// Calendly posts this to the parent page when someone books through its JS embed.
window.addEventListener('message', (event) => {
  if (event.origin === 'https://calendly.com' && event.data?.event === 'calendly.event_scheduled') window.bcTrack('call_booked');
});

start();

// Jack and the office load once the box is up and the page is quiet, not on the first tap:
// parsing them mid-touch hitched the goo and knocked the adaptive resolution down a step.
const PRELOAD_DELAY_MS = 1500;
setTimeout(() => {
  const whenIdle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 0));
  whenIdle(() => {
    jack.load().then(() => {
      jackLoaded = true;
      whenIdle(loadOffice);
    });
  });
}, PRELOAD_DELAY_MS);
