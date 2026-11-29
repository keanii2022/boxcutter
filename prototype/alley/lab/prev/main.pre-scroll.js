import * as THREE from 'three';
import {
  RIPPLE_SLOTS,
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
const GRAB_SNAP_DISTANCE = 1.6;
const KEY_LIGHT_DIRECTION = new THREE.Vector3(-0.75, 0.45, 0.55).normalize();
const BACKLIGHT_DIRECTION = new THREE.Vector3(0.85, 0.15, -0.45).normalize();
const PHYSICS_STEP = 1 / 120;
// Raymarch pixel density in CSS pixels, stepped down when frames run long. The composite stays sharp.
const RAYMARCH_DPR = { start: 1.25, min: 0.75, max: 1.5, step: 0.125 };
const LONG_PRESS_SECONDS = 0.4;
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

// [response seconds, damping ratio]. Body wobble is underdamped so touches ring through it;
// lean and tilt are near critical.
const SPRINGS = {
  squash: [0.62, 0.22],
  shear: [0.85, 0.25],
  twist: [1.0, 0.3],
  bulge: [0.45, 0.24],
  lean: [0.6, 0.9],
  tight: [0.35, 0.7],
  shiver: [0.25, 0.6],
  press: [0.1, 1.0],
  pullRelease: [0.42, 0.25],
  slumpDown: [2.2, 1.0],
  slumpReform: [0.5, 0.3],
  squeeze: [0.22, 0.45],
  squeezeRelease: [0.55, 0.2],
  gather: [0.8, 1.0],
  grabDrag: [0.26, 0.55],
  grabWrap: [1.1, 0.85],
  grabReach: [2.2, 0.95],
  grabRelease: [0.42, 0.42],
  grabSettle: [0.6, 0.38],
};
// How fast a moved centre, radius, axis or root catches up while the goo is still deformed there
// (per second). Jumping them mid-deformation is what made the surface twitch.
const GLIDE_RATE = { pullCenter: 22, pullRadius: 14, squeezeAxis: 20, grabRoot: 20, grabWidth: 10 };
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
  uSquash: { value: 0 },
  uShear: { value: new THREE.Vector2() },
  uTwist: { value: 0 },
  uBulgePos: { value: new THREE.Vector3() },
  uBulgeNeg: { value: new THREE.Vector3() },
  uShiver: { value: 0 },
  uTight: { value: 0 },
  uSqueeze: { value: new THREE.Vector4(1, 0, 0, 0) },
  uPull: { value: new THREE.Vector4() },
  uPullRadius: { value: 0.2 },
  uGrabA: { value: new THREE.Vector4(0, 0, 0, 0.28) },
  uGrabB: { value: new THREE.Vector4(0, 0, 0, 0.24) },
  uRipple: { value: vec4Array(RIPPLE_SLOTS) },
  uRippleAmp: { value: new Array(RIPPLE_SLOTS).fill(0) },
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

// Whole-body wobble modes. Idle drift slowly moves their targets; touches kick their velocity,
// so every reaction rings through the body and dies out on its own.
const BULGE_FACES = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1),
];
// Faces rest slightly domed: a flat face mirrors the studio like a hard plastic cube.
const PILLOW = 0.035;
const jelly = {
  squash: spring('squash'),
  shearX: spring('shear'),
  shearZ: spring('shear'),
  twist: spring('twist'),
  bulge: BULGE_FACES.map(() => spring('bulge')),
  squashTarget: 0,
  shearTarget: new THREE.Vector2(),
  twistTarget: 0,
  bulgeTargets: new Array(BULGE_FACES.length).fill(0),
  nextWobbleAt: randomBetween(2, 4),
};

// Pressing a face sinks it and pushes the others out, as if the volume had to go somewhere.
function kickFaces(localNormal, amount) {
  for (let i = 0; i < BULGE_FACES.length; i++) {
    const facing = Math.max(0, BULGE_FACES[i].dot(localNormal));
    jelly.bulge[i].v += amount * (0.45 - 1.45 * facing);
  }
}

// A push from outside: sideways it shoves the top over and stands the body up, from above it squashes.
function kickBody(localNormal, amount) {
  const fromAbove = Math.max(0, localNormal.y);
  jelly.squash.v += amount * (1.3 * fromAbove - 0.6 * (1 - Math.abs(localNormal.y)));
  jelly.shearX.v -= localNormal.x * amount * 0.9;
  jelly.shearZ.v -= localNormal.z * amount * 0.9;
  jelly.twist.v += randomBetween(-0.6, 0.6) * amount;
  kickFaces(localNormal, amount);
}

const breath = { phase: 0, period: 5, amplitude: 0.016 };
const shiver = { spring: spring('shiver'), target: 0, nextAt: randomBetween(7, 14), releaseAt: 0 };
const idleLean = { target: new THREE.Vector3(), nextAt: randomBetween(4, 8), releaseAt: 0 };
const slump = { spring: spring('slumpDown'), target: 0, nextAt: randomBetween(18, 30), releaseAt: 0 };
const tight = spring('tight');
const leanSprings = [spring('lean'), spring('lean'), spring('lean')];
const leanTarget = new THREE.Vector3();
const pull = {
  spring: spring('press'), target: 0, hold: 0, holdUntil: 0,
  center: new THREE.Vector3(), centerTarget: new THREE.Vector3(), radius: 0.2, radiusTarget: 0.2,
};
const squeeze = { spring: spring('squeeze'), target: 0, axis: new THREE.Vector3(1, 0, 0), axisTarget: new THREE.Vector3(1, 0, 0) };
const gather = { spring: spring('gather'), target: 0 };

// Personality: excitement rises with jabbing (shy, tight), curiosity with gentle touches (leans in).
const mood = { excitement: 0, curiosity: 0, lastTouchAt: -Infinity, hasTouched: false };
const lastTouchWorld = new THREE.Vector3();

// The grab stretches the skin itself toward a point: taffy under a drag, a slow wrap under a
// long press, a gentle swell toward a hovering finger. Its root sits inside the skin so the
// stretched tip stays rounded instead of pinching to a point.
const GRAB_OFF = 0;
const GRAB_DRAG = 1;
const GRAB_WRAP = 2;
const GRAB_REACH = 3;
const GRAB_RELEASE = 4;
const GRAB_ROOT_DEPTH = 0.24;
const GRAB_MAX_LENGTH = 0.6;
const grabDrawn = new THREE.Vector3();
const grab = {
  mode: GRAB_OFF,
  root: new THREE.Vector3(),
  drawnRoot: new THREE.Vector3(),
  normal: new THREE.Vector3(0, 0, 1),
  offset: new THREE.Vector3(),
  velocity: new THREE.Vector3(),
  target: new THREE.Vector3(),
  spring: spring('grabDrag'),
  width: 0.24,
  widthTarget: 0.24,
};
function setGrabMode(mode, springName) {
  grab.mode = mode;
  retune(grab.spring, springName);
}
function placeGrab(surfacePoint, normal) {
  grab.normal.copy(normal);
  grab.root.copy(surfacePoint).addScaledVector(normal, -GRAB_ROOT_DEPTH);
}
// Pulls give less the farther they go, so a long drag feels like stretching something thick.
function resistedOffset(fromRoot, out) {
  const raw = fromRoot.length();
  if (raw < 1e-5) return out.set(0, 0, 0);
  return out.copy(fromRoot).multiplyScalar(GRAB_MAX_LENGTH * Math.tanh(raw / GRAB_MAX_LENGTH) / raw);
}
function releaseGrab(springName) {
  if (grab.mode === GRAB_OFF) return;
  setGrabMode(GRAB_RELEASE, springName);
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
    const left = goo.uRippleAmp.value[i] * Math.exp(-(now - goo.uRipple.value[i].w) * 1.6);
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
function letGoOfPull(now, springName = 'pullRelease') {
  pull.holdUntil = now;
  retune(pull.spring, springName);
}

function updateIdleLife(now, dt) {
  const shy = mood.excitement > 0.35;

  breath.phase += (dt * 2 * Math.PI) / breath.period;
  if (breath.phase > 2 * Math.PI) {
    breath.phase -= 2 * Math.PI;
    breath.period = randomBetween(4, 6);
    breath.amplitude = randomBetween(0.012, 0.024);
  }

  // Slow drift from unrelated rates, so the body never repeats a pose on a loop.
  const calm = motionScale * (shy ? 0.4 : 1);
  jelly.squashTarget = 0.06 * Math.sin(now * 0.83) * Math.sin(now * 0.31 + 1.2) * calm;
  jelly.shearTarget.set(0.1 * Math.sin(now * 0.47 + 0.4), 0.09 * Math.sin(now * 0.39 + 2.1)).multiplyScalar(calm);
  jelly.twistTarget = 0.16 * Math.sin(now * 0.29 + 0.8) * calm;
  for (let i = 0; i < BULGE_FACES.length; i++) {
    jelly.bulgeTargets[i] = PILLOW + 0.05 * Math.sin(now * (0.55 + 0.11 * i) + i * 1.9) * calm;
  }

  // Every few seconds a lazy wobble, as if it shifted its weight.
  if (now >= jelly.nextWobbleAt) {
    const sign = Math.random() < 0.5 ? -1 : 1;
    jelly.squash.v += sign * randomBetween(0.35, 0.6) * calm;
    jelly.shearX.v += randomBetween(-0.5, 0.5) * calm;
    jelly.shearZ.v += randomBetween(-0.5, 0.5) * calm;
    jelly.twist.v += randomBetween(-0.8, 0.8) * calm;
    jelly.bulge[Math.floor(Math.random() * BULGE_FACES.length)].v += sign * randomBetween(0.5, 0.8) * calm;
    jelly.nextWobbleAt = now + randomBetween(3, 6) / motionScale;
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
  stepSpring(jelly.squash, jelly.squashTarget, dt);
  stepSpring(jelly.shearX, jelly.shearTarget.x, dt);
  stepSpring(jelly.shearZ, jelly.shearTarget.y, dt);
  stepSpring(jelly.twist, jelly.twistTarget, dt);
  for (let i = 0; i < BULGE_FACES.length; i++) stepSpring(jelly.bulge[i], jelly.bulgeTargets[i], dt);
  stepSpring(slump.spring, slump.target, dt);
  stepSpring(shiver.spring, shiver.target, dt);
  stepSpring(tight, Math.min(1, mood.excitement * 1.4), dt);
  stepSpring(leanSprings[0], leanTarget.x, dt);
  stepSpring(leanSprings[1], leanTarget.y, dt);
  stepSpring(leanSprings[2], leanTarget.z, dt);
  stepSpring(pull.spring, pull.target, dt);
  stepSpring(squeeze.spring, squeeze.target, dt);
  stepSpring(gather.spring, gather.target, dt);

  if (grab.mode !== GRAB_OFF) {
    const { stiffness, damping } = grab.spring;
    const holding = grab.mode !== GRAB_RELEASE;
    const tx = holding ? grab.target.x : 0;
    const ty = holding ? grab.target.y : 0;
    const tz = holding ? grab.target.z : 0;
    grab.velocity.x += ((tx - grab.offset.x) * stiffness - grab.velocity.x * damping) * dt;
    grab.velocity.y += ((ty - grab.offset.y) * stiffness - grab.velocity.y * damping) * dt;
    grab.velocity.z += ((tz - grab.offset.z) * stiffness - grab.velocity.z * damping) * dt;
    grab.offset.addScaledVector(grab.velocity, dt);
  }
  glideDeformers(dt);
}

function glideDeformers(dt) {
  // Once the surface has settled, a new spot can take over instantly.
  if (Math.abs(pull.spring.x) < 0.004 && Math.abs(pull.spring.v) < 0.05) {
    pull.center.copy(pull.centerTarget);
    pull.radius = pull.radiusTarget;
  } else {
    pull.center.lerp(pull.centerTarget, glide(GLIDE_RATE.pullCenter, dt));
    pull.radius += (pull.radiusTarget - pull.radius) * glide(GLIDE_RATE.pullRadius, dt);
  }

  if (Math.abs(squeeze.spring.x) < 0.01 && Math.abs(squeeze.spring.v) < 0.05) squeeze.axis.copy(squeeze.axisTarget);
  else squeeze.axis.lerp(squeeze.axisTarget, glide(GLIDE_RATE.squeezeAxis, dt)).normalize();

  if (grab.offset.lengthSq() < 1e-5 && grab.velocity.lengthSq() < 0.0025) grab.drawnRoot.copy(grab.root);
  else grab.drawnRoot.lerp(grab.root, glide(GLIDE_RATE.grabRoot, dt));
  grab.width += (grab.widthTarget - grab.width) * glide(GLIDE_RATE.grabWidth, dt);
}

// --- Body transform.
const body = { position: new THREE.Vector3(), euler: new THREE.Euler(), matrix: new THREE.Matrix4() };
const toLocalRotation = new THREE.Matrix3();

function worldToLocal(worldPoint, out) {
  return out.copy(worldPoint).sub(goo.uCenter.value).applyMatrix3(toLocalRotation).divideScalar(boxSize);
}

// --- Touch: a tap dents and jiggles, a drag stretches the skin, a hold wraps toward the finger, pinch squeezes.
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const localRay = new THREE.Ray();
const localBox = new THREE.Box3(new THREE.Vector3(-0.48, -0.48, -0.48), new THREE.Vector3(0.48, 0.48, 0.48));
const hitPoint = new THREE.Vector3();
const fingerPlane = new THREE.Plane();
const fingerWorld = new THREE.Vector3();
const fingerLocal = new THREE.Vector3();
const reachDirection = new THREE.Vector3();
const grabNormal = new THREE.Vector3();
const touchPoint = new THREE.Vector3();
const fromRoot = new THREE.Vector3();
const squeezeAxis = new THREE.Vector3();
const PINCH_RIPPLE_POINT = new THREE.Vector3(0, 0.3, 0.3);

const GESTURE_NONE = 0;
const GESTURE_PRESS = 1;
const GESTURE_DRAG = 2;
const GESTURE_WRAP = 3;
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

function fingerToWorld(out) {
  camera.getWorldDirection(scratch);
  fingerPlane.setFromNormalAndCoplanarPoint(scratch, goo.uCenter.value);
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
    jelly.squash.v += 0.8;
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

// The stretched skin snaps home and the rest of the body is yanked after it.
function snapBack(strength, now) {
  scratch.copy(grab.offset);
  const stretched = Math.min(1, scratch.length() / GRAB_MAX_LENGTH);
  setGrabMode(GRAB_RELEASE, 'grabRelease');
  jelly.shearX.v += scratch.x * 2.2 * strength;
  jelly.shearZ.v += scratch.z * 2.2 * strength;
  jelly.squash.v += (0.5 + scratch.y * 1.5) * strength;
  jelly.twist.v += randomBetween(-1, 1) * strength;
  kickFaces(grab.normal, -0.9 * strength * (0.4 + stretched));
  ripple(touchPoint, 0.02 + 0.012 * strength, now);
}

function endPrimaryGesture(now) {
  if (pointer.gesture === GESTURE_DRAG && grab.mode === GRAB_DRAG) {
    snapBack(0.8, now);
    sound.snap(0.5);
  } else if (pointer.gesture === GESTURE_WRAP) {
    gather.target = 0;
    setGrabMode(GRAB_RELEASE, 'grabSettle');
    kickBody(grab.normal, 0.7);
    ripple(touchPoint, 0.02, now);
    sound.squish(0.8);
  } else if (pointer.gesture === GESTURE_PRESS) {
    letGoOfPull(now);
  }
  if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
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
  if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
  touchPoint.copy(hitPoint);
  boxSurfaceNormal(hitPoint, grabNormal);
  // The finger sinks into the skin the moment it lands.
  pull.radiusTarget = 0.2;
  holdPull(touchPoint, mood.excitement > 0.35 ? -0.05 : -0.08, Infinity, now, 'press');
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
    // The grab takes over from the dent; a bouncing dent under the stretch reads as a hole.
    letGoOfPull(now, 'press');
    if (grab.mode === GRAB_OFF) grab.offset.set(0, 0, 0);
    placeGrab(touchPoint, grabNormal);
    grab.widthTarget = 0.46;
    setGrabMode(GRAB_DRAG, 'grabDrag');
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
    jelly.squash.v -= squeeze.spring.x * 1.5;
    ripple(PINCH_RIPPLE_POINT, 0.018, now);
    sound.squish(0.6 + Math.abs(squeeze.spring.x));
    pointer.gesture = GESTURE_NONE;
  } else if (slot === 0 && pointer.gesture === GESTURE_PRESS) {
    // Tap: the dent springs back past flat and the whole body rings. Longer, faster presses ring harder.
    const held = now - touch.startTime;
    const strength = THREE.MathUtils.clamp(0.85 + held * 1.1 + touch.speed / 4000, 0.8, 1.35) * (mood.excitement > 0.35 ? 0.75 : 1);
    letGoOfPull(now);
    kickBody(grabNormal, strength);
    ripple(touchPoint, 0.024 * strength, now);
    sound.bloom(strength);
    haptic(8);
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

function updateTouchLife(now) {
  if (pointer.gesture === GESTURE_PRESS && now - touches[0].startTime > LONG_PRESS_SECONDS) {
    pointer.gesture = GESTURE_WRAP;
    letGoOfPull(now, 'press');
    if (grab.mode === GRAB_OFF) grab.offset.set(0, 0, 0);
    placeGrab(touchPoint, grabNormal);
    grab.widthTarget = 0.4;
    setGrabMode(GRAB_WRAP, 'grabWrap');
    gather.target = 1;
    scratch.copy(touchPoint).addScaledVector(grabNormal, 0.3);
    fleckUniforms.uGather.value.set(scratch.x, scratch.y, scratch.z, 0);
    haptic(10);
    sound.squish(0.5);
  }
  pull.target = now < pull.holdUntil ? pull.hold : 0;
}

// Lean the top of the body toward a local direction, on top of the idle drift.
function leanBodyToward(localDirection, amount) {
  jelly.shearTarget.x += localDirection.x * amount;
  jelly.shearTarget.y += localDirection.z * amount;
}

function updateFingerResponse(now) {
  leanTarget.copy(idleLean.target);
  const shy = mood.excitement > 0.35;
  let reachScale = 1;

  if (pointer.gesture === GESTURE_PINCH) {
    if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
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
    if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
    if (shy && mood.hasTouched) {
      scratch.subVectors(goo.uCenter.value, lastTouchWorld).normalize();
      leanTarget.addScaledVector(scratch, 0.08 * boxSize * mood.excitement);
    }
    return;
  }
  worldToLocal(fingerWorld, fingerLocal);

  if (grab.mode === GRAB_DRAG) {
    fromRoot.subVectors(fingerLocal, grab.root);
    resistedOffset(fromRoot, grab.target);
    // Lifted off the face a little: a pull straight along the skin just slides it and creases underneath.
    grab.target.addScaledVector(grab.normal, 0.45 * grab.target.length());
    // The longer the pull, the thinner the neck, like taffy.
    grab.widthTarget = 0.46 - 0.1 * Math.min(1, grab.offset.length() / GRAB_MAX_LENGTH);
    scratch.copy(grab.offset).applyMatrix3(goo.uRot.value);
    leanTarget.addScaledVector(scratch, 0.06 * boxSize);
    leanBodyToward(grab.offset, 0.22);
    jelly.squashTarget -= 0.08 * Math.max(0, grab.offset.y) - 0.04 * Math.min(1, grab.offset.length());
    if (fromRoot.length() > GRAB_SNAP_DISTANCE) {
      pointer.snapped = true;
      pointer.gesture = GESTURE_NONE;
      leanSprings[0].v += scratch.x * boxSize * 0.6;
      leanSprings[1].v += scratch.y * boxSize * 0.6;
      snapBack(1.3, now);
      sound.snap(1);
      haptic(15);
    }
    return;
  }

  if (grab.mode === GRAB_WRAP) {
    // A slow lean that curls the body around the finger rather than just reaching for it.
    fromRoot.subVectors(fingerLocal, grab.root);
    resistedOffset(fromRoot, grab.target).multiplyScalar(0.45);
    grab.target.addScaledVector(grab.normal, 0.1);
    reachDirection.copy(fingerLocal).normalize();
    leanBodyToward(reachDirection, 0.2);
    jelly.squashTarget += 0.06 * (1 - Math.abs(grab.normal.y)) - 0.05 * Math.max(0, grab.normal.y);
    jelly.twistTarget += 0.3 * (reachDirection.x * grab.normal.z - reachDirection.z * grab.normal.x);
    scratch.copy(reachDirection).applyMatrix3(goo.uRot.value);
    leanTarget.addScaledVector(scratch, 0.08 * boxSize);
    return;
  }

  const onBox = pointer.gesture === GESTURE_PRESS || pointer.gesture === GESTURE_WRAP;
  const distance = fingerLocal.length();
  const free = grab.mode === GRAB_OFF || grab.mode === GRAB_REACH;
  if (!shy && !onBox && !pointer.snapped && free && distance > 0.6 && distance < 2.1) {
    reachDirection.copy(fingerLocal).normalize();
    // The face toward the finger swells after it; the root follows the finger around the body.
    const largest = Math.max(Math.abs(reachDirection.x), Math.abs(reachDirection.y), Math.abs(reachDirection.z));
    scratch.copy(reachDirection).multiplyScalar(0.42 / largest);
    placeGrab(scratch, reachDirection);
    if (grab.mode === GRAB_OFF) {
      grab.drawnRoot.copy(grab.root);
      grab.offset.set(0, 0, 0);
      grab.velocity.set(0, 0, 0);
      grab.widthTarget = grab.width = 0.32;
      setGrabMode(GRAB_REACH, 'grabReach');
    }
    const eager = Math.min(1, (distance - 0.6) / 0.8) * reachScale;
    grab.target.copy(reachDirection).multiplyScalar(GRAB_ROOT_DEPTH + 0.05 * eager);
    leanBodyToward(reachDirection, 0.05 * reachScale);
    scratch.copy(reachDirection).applyMatrix3(goo.uRot.value);
    leanTarget.addScaledVector(scratch, 0.03 * boxSize * reachScale);
  } else if (grab.mode === GRAB_REACH) {
    releaseGrab('grabReach');
  }
}

// --- Uniform upload.
function writeUniforms(t) {
  goo.uTime.value = t;
  goo.uBreath.value = 1 + Math.sin(breath.phase) * breath.amplitude * motionScale;
  goo.uSlump.value = softLimit(slump.spring.x, -0.15, 1.1);
  goo.uSquash.value = softLimit(jelly.squash.x, -0.25, 0.3);
  goo.uShear.value.set(softLimit(jelly.shearX.x, -0.32, 0.32), softLimit(jelly.shearZ.x, -0.32, 0.32));
  goo.uTwist.value = softLimit(jelly.twist.x, -0.9, 0.9);
  for (let i = 0; i < 3; i++) {
    goo.uBulgePos.value.setComponent(i, softLimit(jelly.bulge[i].x, -0.1, 0.12));
    goo.uBulgeNeg.value.setComponent(i, softLimit(jelly.bulge[i + 3].x, -0.1, 0.12));
  }
  goo.uShiver.value = Math.max(0, shiver.spring.x);
  goo.uTight.value = THREE.MathUtils.clamp(tight.x, 0, 1);
  goo.uPull.value.set(pull.center.x, pull.center.y, pull.center.z, softLimit(pull.spring.x, -0.12, 0.12));
  goo.uPullRadius.value = pull.radius;
  goo.uSqueeze.value.set(squeeze.axis.x, squeeze.axis.y, squeeze.axis.z, softLimit(squeeze.spring.x, -0.35, 0.5));
  fleckUniforms.uGather.value.w = THREE.MathUtils.clamp(gather.spring.x, 0, 1);

  if (grab.mode === GRAB_RELEASE && grab.offset.length() < 0.004 && grab.velocity.length() < 0.05) {
    grab.mode = GRAB_OFF;
    grab.offset.set(0, 0, 0);
    grab.velocity.set(0, 0, 0);
  }
  // The offset counts from a root inside the skin, so a release overshoot past zero would punch
  // a crater; the inward part is eased off so it only dimples.
  const along = grab.offset.dot(grab.normal);
  grabDrawn.copy(grab.offset).addScaledVector(grab.normal, softLimit(along, -0.06, 10) - along);
  const grabLength = grabDrawn.length();
  const root = grab.drawnRoot;
  // The falloff along the pull has to stay longer than the pull itself or the warp folds over.
  goo.uGrabA.value.set(root.x, root.y, root.z, Math.max(0.28, 1.25 * grabLength));
  goo.uGrabB.value.set(grabDrawn.x, grabDrawn.y, grabDrawn.z, grab.width);
  const grabExtent = grabLength > 0 ? root.length() + grabLength + grab.width : 0;
  goo.uBoundRadius.value = Math.max(BASE_BOUND_RADIUS, grabExtent);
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
  grab.mode = GRAB_OFF;
  grab.offset.set(0, 0, 0);
  grab.velocity.set(0, 0, 0);
  slump.target = 0;
  shiver.target = 0;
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
