import * as THREE from 'three';
import { createShatter, PIECE_COUNT, CUT_OPEN_MAX, SHATTER_POUR_SECONDS } from './shatter.js';
import {
  RIPPLE_SLOTS,
  quadVertex, studioEnvFragment, gooFragment, compositeFragment, flecksVertex, flecksFragment,
} from './goo-shaders.js';
import { createSpring, tuneSpring, stepSpring } from './springs.js';
import { createSound } from './sound.js';
import { createTaskPops } from './pops.js';
import { createJack, jackStudioFragment } from './jack.js';
import { createChat, readSavedChat } from './chat.js';
import { createIdeas } from './ideas.js';
import { createCorner } from './corner.js';
import { createEntry } from './entry.js';
import { startLanguage, onLangChange, t, retext, currentLang } from './i18n.js';

// Before anything writes text, so a returning Spanish visitor never sees English flash first.
startLanguage();

const CAMERA_FOV = 38;
const CAMERA_HEIGHT = 1.0;
const CAMERA_PITCH = -0.07;
const BOX_DISTANCE = 3.2;
const BOX_SCREEN_Y_FROM_TOP = 0.42;
// Edge length share; the yawed box shows two faces, so its silhouette is ~47% of the screen.
const BOX_SCREEN_WIDTH_SHARE = 0.42;
// Smaller on any portrait screen, so the back wall's screen still reads around it.
const BOX_SCREEN_WIDTH_SHARE_PORTRAIT = 0.3;
// On tall screens the box opens this share of the screen lower, nearer the middle; the camera
// eases it back up during the pour so Jack and his card fit under the layout above.
const OPENING_DROP = 0.08;
// Narrower than this is a tall phone, which gets its own booth and a smaller box. Tablets stay wide.
const PHONE_MAX_ASPECT = 0.7;
// Floor sits this many box sizes below the box center.
const FLOOR_DROP = 1.25;
const HINT_DELAY_MS = 4000;
const FLECK_COUNT = { cloud: 50, spatter: 40, splash: 70 };
const BASE_BOUND_RADIUS = 1.4;
const GRAB_SNAP_DISTANCE = 1.6;
const KEY_LIGHT_DIRECTION = new THREE.Vector3(-0.75, 0.45, 0.55).normalize();
const BACKLIGHT_DIRECTION = new THREE.Vector3(0.85, 0.15, -0.45).normalize();
const PHYSICS_STEP = 1 / 120;
// Raymarch pixel density in CSS pixels, stepped down when frames run long. The composite stays sharp.
const RAYMARCH_DPR = { start: 1.5, min: 1, max: 2, step: 0.125 };
const LONG_PRESS_SECONDS = 0.4;
const JAB_INTERVAL = 0.6;
const JACK_TOP_MODEL = 0.38;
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
  burstSize: [0.45, 0.28],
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
// Test jump: ?jack starts with the pour finished, Jack out and his chat card up.
// A reload mid-chat (often the phone reloading a heavy page) goes the same way, back to the talk.
const startWithJack = params.has('jack') || (!params.has('sheet') && Boolean(readSavedChat()));
// The box is cut apart and its pieces form Jack; ?melt brings back the old melt into a puddle.
const SHATTER = !params.has('melt');
// The chat keeps Jack in the scene, lifted into the top half, with the conversation floating
// under him; ?sheet brings back the meet card and the dark chat sheet over everything.
const CHAT_ROOM = !params.has('sheet');
if (CHAT_ROOM) document.body.classList.add('chat-room');
// Play page: ?box keeps the landing box on screen and ignores the scroll down to Jack.
const boxOnly = params.has('box') && !startWithJack;

const canvas = document.getElementById('goo');
// Faint fingertips that act out a stretch and a hold on the box until the first touch.
const ghost = document.getElementById('ghost');
const sound = createSound(document.getElementById('sound'));
// The way in. Deep links (the chat, the corner, the plain page) and the play page skip it.
const entry = createEntry({
  canvas,
  reducedMotion,
  skip: startWithJack || boxOnly || ['#corner', '#point'].includes(location.hash),
  onEnter: () => {
    sound.unlock();
    // Audio starts a beat after the tap that unlocked it; the swell lands with the dive.
    setTimeout(() => sound.roomEnter(), 120);
  },
});
const entryBoxSpot = new THREE.Vector3();
const { pop: popTask, spill: spillTasks } = createTaskPops();
const canVibrate = typeof navigator.vibrate === 'function';
// iPhones have no navigator.vibrate. Since iOS 18, toggling a hidden switch checkbox plays the
// system's tap haptic, and only inside a touch event, so callers outside one queue it instead.
const hapticSwitch = (() => {
  if (canVibrate) return null;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.append(input);
  document.body.append(label);
  return label;
})();
const haptic = (ms) => {
  if (canVibrate) navigator.vibrate(ms);
  else hapticSwitch.click();
};
let hapticQueued = false;
const queueHaptic = () => { hapticQueued = true; };
function flushHaptic() {
  if (!hapticQueued) return;
  hapticQueued = false;
  haptic(20);
}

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
// Jack gets his own studio so his lighting can change without touching the box's reflections.
const jackEnvTarget = envTarget.clone();
{
  const envScene = new THREE.Scene();
  envScene.add(fullscreenQuad(new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader: jackStudioFragment })));
  renderer.setRenderTarget(jackEnvTarget);
  renderer.render(envScene, passCamera);
  renderer.setRenderTarget(null);
}
const jack = createJack(renderer, jackEnvTarget.texture);
jack.setCamera(camera);
// Jack draws over the composite with the same camera, so he stands on the void's floor.
const jackScene = new THREE.Scene();
jackScene.environment = jack.environment;
const JACK_KEY = { color: new THREE.Color(0xfff0de), intensity: 0.6, roomColor: new THREE.Color(0xffd29a), roomIntensity: 0.95 };
const jackKey = new THREE.DirectionalLight(JACK_KEY.color, JACK_KEY.intensity);
// The room's cool rim from behind him; always in the scene (dark until the room opens) so turning it
// up doesn't recompile his materials.
const JACK_RIM_INTENSITY = 3;
const jackRim = new THREE.DirectionalLight(0xb4c8ff, 0);
jackScene.add(jackKey, jackKey.target, jackRim, jackRim.target, jack.root, jack.pool);

// --- Goo: raymarched SDF into a low-res target.
const gooTarget = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
const rectGeometry = new THREE.PlaneGeometry(2, 2);
const rectPositions = rectGeometry.attributes.position;
const vec4Array = (count) => Array.from({ length: count }, () => new THREE.Vector4());

// --- The box stands in a room whose walls play the promo, so the first screen says what this is.
const promo = document.createElement('video');
promo.className = 'promo-source';
// The three moments of the week, each its own 9s loop, side by side (one decoder, always in step).
// Each language has its own cut, since the captions are burned into the picture.
const promoFile = () => `media/promo/jack-promo-walls${currentLang() === 'es' ? '-es' : ''}.mp4`;
promo.src = promoFile();
promo.muted = true;
promo.loop = true;
promo.playsInline = true;
promo.preload = 'auto';
// iOS only autoplays inline when these are attributes, not just properties.
promo.setAttribute('muted', '');
promo.setAttribute('playsinline', '');
promo.setAttribute('aria-hidden', 'true');
document.body.appendChild(promo);
// Reduced motion: hold a frame where all three walls show a caption instead of playing.
const PROMO_STILL_AT = 2.0;
const promoTexture = new THREE.VideoTexture(promo);
// Mipmaps and anisotropy keep the side walls' text from shimmering where they run off at a slant.
promoTexture.generateMipmaps = true;
promoTexture.minFilter = THREE.LinearMipmapLinearFilter;
promoTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
const promoUniforms = {
  uVideo: { value: promoTexture },
  uVideoOn: { value: 0 },
  uRoom: { value: new THREE.Vector4(0, -6, 0.5, 0) },
  uWallPanel: { value: new THREE.Vector4(0, 1, 1, 0) },
  uWallHold: { value: new THREE.Vector2(-1, 0) },
  uSideScreen: { value: new THREE.Vector4(1, 0.5, 0, 0) },
  uSideView: { value: new THREE.Vector4(0, 0, 0, 0) },
  uGlowStrength: { value: 0.4 },
};
let promoReady = false;
let promoWanted = true;
const playPromo = () => {
  if (!reducedMotion && promoWanted && promo.paused) promo.play().catch(() => {});
};
if (reducedMotion) {
  promo.addEventListener('loadedmetadata', () => { promo.currentTime = PROMO_STILL_AT; }, { once: true });
  promo.addEventListener('seeked', () => { promoReady = true; }, { once: true });
} else {
  promo.addEventListener('playing', () => { promoReady = true; });
  playPromo();
  // Low Power Mode blocks muted autoplay on iPhone; the first tap (the way in) starts it instead.
  window.addEventListener('pointerdown', playPromo, { capture: true });
  window.addEventListener('keydown', playPromo, { capture: true });
}
// Switching language swaps the walls to the other cut at the same moment; the texture keeps the last
// frame until the new file has one, so the walls never go dark in between.
onLangChange(() => {
  const at = promo.currentTime;
  const wasPlaying = !promo.paused;
  promo.src = promoFile();
  promo.addEventListener('loadedmetadata', () => {
    promo.currentTime = reducedMotion ? PROMO_STILL_AT : at;
    if (wasPlaying) promo.play().catch(() => {});
  }, { once: true });
});

// --- Pressing and holding a booth wall opens that moment's full video, with sound.
// Tiles run left to right: Monday's calls, Wednesday's leads, the month's money.
const WALL_FILMS = ['monday', 'wednesday', 'month'];
const wallFilmFile = (tile) => `media/promo/jack-${WALL_FILMS[tile]}${currentLang() === 'es' ? '-es' : ''}.mp4`;
const WALL_HOLD_MS = 550;
const WALL_HOLD_SLOP_PX = 12;
const wallFilm = document.getElementById('wall-film');
const wallFilmVideo = wallFilm.querySelector('video');
const wallFilmBar = wallFilm.querySelector('.bar span');
const wallRay = new THREE.Raycaster();
const wallNdc = new THREE.Vector2();
const wallHold = { tile: -1, start: 0, frame: 0, opened: false };

// Mirrors roomWall() in goo-shaders.js: which wall screen (with a little margin) is under a point, or -1.
function wallScreenAt(clientX, clientY) {
  if (promoUniforms.uVideoOn.value < 0.5) return -1;
  wallNdc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
  wallRay.setFromCamera(wallNdc, camera);
  const { origin: ro, direction: rd } = wallRay.ray;
  const room = promoUniforms.uRoom.value;
  const panel = promoUniforms.uWallPanel.value;
  const c = Math.cos(panel.w);
  const s = Math.sin(panel.w);
  const leftX = room.x - room.z;
  const rightX = room.x + room.z;
  let t = Infinity;
  let tile = -1;
  if (rd.z < 0) { t = (room.y - ro.z) / rd.z; tile = 1; }
  const dl = rd.x * c + rd.z * s;
  if (dl < 0) { const h = ((leftX - ro.x) * c + (room.y - ro.z) * s) / dl; if (h < t) { t = h; tile = 0; } }
  const dr = -rd.x * c + rd.z * s;
  if (dr < 0) { const h = (-(rightX - ro.x) * c + (room.y - ro.z) * s) / dr; if (h < t) { t = h; tile = 2; } }
  if (tile < 0 || t < 0) return -1;
  // A press on the floor's reflection of a wall doesn't count.
  if (rd.y < 0 && (room.w - ro.y) / rd.y < t) return -1;
  const px = ro.x + rd.x * t;
  const py = ro.y + rd.y * t;
  const pz = ro.z + rd.z * t;
  const w = panel.z;
  // Mirrors roomWall in goo-shaders.js.
  const side = promoUniforms.uSideScreen.value;
  if (rd.y > 0 && (side.w - ro.y) / rd.y < t) return -1;
  const sideW = w * side.x;
  const view = promoUniforms.uSideView.value;
  const backH = Math.max(panel.y, (side.w - panel.x) / 0.97);
  let along = tile === 1 ? (px - room.x) / (w * backH / panel.y) + 0.5
    : tile === 0 ? 1 - ((-(px - leftX) * s + (pz - room.y) * c) / sideW - side.y)
    : ((px - rightX) * s + (pz - room.y) * c) / sideW - side.y;
  if (tile !== 1 && view.w > 0) {
    const fromCorner = tile === 0 ? -(px - leftX) * s + (pz - room.y) * c : (px - rightX) * s + (pz - room.y) * c;
    along = (fromCorner - view.x) / (view.y - view.x);
    if (tile === 0) along = 1 - along;
  }
  const v = tile === 1 ? (py - panel.x) / backH : (py - side.z) / (panel.y * side.x) + 0.5;
  const margin = 0.12;
  return along > -margin && along < 1 + margin && v > -margin && v < 1 + margin ? tile : -1;
}

function startWallHold(tile) {
  wallHold.tile = tile;
  wallHold.start = performance.now();
  wallHold.opened = false;
  const fill = () => {
    const held = Math.min(1, (performance.now() - wallHold.start) / WALL_HOLD_MS);
    promoUniforms.uWallHold.value.set(tile, held);
    if (held < 1) { wallHold.frame = requestAnimationFrame(fill); return; }
    wallHold.opened = true;
    endWallHold();
    openWallFilm(tile);
  };
  wallHold.frame = requestAnimationFrame(fill);
}

function endWallHold() {
  cancelAnimationFrame(wallHold.frame);
  wallHold.tile = -1;
  promoUniforms.uWallHold.value.set(-1, 0);
}

// One timer for the close fade and the close after a film ends, so opening another film right after
// can cancel it instead of being shut by it.
let wallFilmTimer = 0;
function openWallFilm(tile) {
  clearTimeout(wallFilmTimer);
  // The film covers the canvas, so iOS hands the finger's let-go to the film, not the canvas. That left
  // the finger counted as still down, and every later touch read as a second finger. Let go of it here.
  for (const touch of touches) touch.id = -1;
  wallHold.opened = false;
  pointer.gesture = GESTURE_NONE;
  pointer.present = false;
  haptic(18);
  window.bcTrack('wall_film_opened', { wall: WALL_FILMS[tile] });
  wallFilmVideo.src = wallFilmFile(tile);
  wallFilmVideo.muted = false;
  wallFilmBar.style.transform = 'scaleX(0)';
  wallFilm.hidden = false;
  requestAnimationFrame(() => wallFilm.classList.add('open'));
  promo.pause();
  wallFilmVideo.play().catch(() => {
    // Some browsers refuse sound without a fresh tap; play muted rather than not at all.
    wallFilmVideo.muted = true;
    wallFilmVideo.play().catch(() => {});
  });
  wallFilm.querySelector('.close').focus({ preventScroll: true });
}

function closeWallFilm() {
  if (wallFilm.hidden) return;
  wallFilm.classList.remove('open');
  wallFilmVideo.pause();
  clearTimeout(wallFilmTimer);
  wallFilmTimer = setTimeout(() => {
    wallFilm.hidden = true;
    wallFilmVideo.removeAttribute('src');
    wallFilmVideo.load();
  }, 260);
  playPromo();
}

wallFilm.querySelector('.close').addEventListener('click', closeWallFilm);
wallFilm.addEventListener('click', (event) => {
  if (event.target === wallFilm) closeWallFilm();
  else if (event.target === wallFilmVideo) wallFilmVideo.paused ? wallFilmVideo.play() : wallFilmVideo.pause();
});
window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  endWallHold();
  closeWallFilm();
});
wallFilmVideo.addEventListener('timeupdate', () => {
  wallFilmBar.style.transform = `scaleX(${wallFilmVideo.currentTime / (wallFilmVideo.duration || 1)})`;
});
wallFilmVideo.addEventListener('ended', () => { wallFilmTimer = setTimeout(closeWallFilm, 900); });
// A film that can't load would leave an empty black panel, so close back to the room instead.
wallFilmVideo.addEventListener('error', () => { if (wallFilmVideo.getAttribute('src')) closeWallFilm(); });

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
  uHeld: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
  uPull: { value: new THREE.Vector4() },
  uPullRadius: { value: 0.2 },
  uGrabA: { value: new THREE.Vector4(0, 0, 0, 0.28) },
  uGrabB: { value: new THREE.Vector4(0, 0, 0, 0.24) },
  uRipple: { value: vec4Array(RIPPLE_SLOTS) },
  uRippleAmp: { value: new Array(RIPPLE_SLOTS).fill(0) },
  uSeam: { value: new THREE.Vector4(1, 0, 0, 9) },
  uSeamGlow: { value: 0 },
  uSplit: { value: 0 },
  uCutGlow: { value: 0 },
  uCutOpen: { value: 0 },
  uShatter: { value: 0 },
  uPiece: { value: vec4Array(PIECE_COUNT) },
  uPieceShape: { value: Array.from({ length: PIECE_COUNT }, () => new THREE.Vector2(1, 1)) },
  uPieceMerge: { value: 0.04 },
  uPieceGlow: { value: 0 },
  uPieceRot: { value: Array.from({ length: PIECE_COUNT }, () => new THREE.Matrix3()) },
  uEmber: { value: 0 },
  ...promoUniforms,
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
  ...promoUniforms,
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
const backdropGlowHome = new THREE.Vector2(0.5, 0.6);
const HOME_CAMERA = new THREE.Vector3(0, CAMERA_HEIGHT, 0);
let homeFov = CAMERA_FOV;
const scratch = new THREE.Vector3();
const cameraRight = new THREE.Vector3();
const cameraUp = new THREE.Vector3();
const canvasSize = new THREE.Vector2();
let boxSize = 0.5;
let openingLift = 0;
let halfFovTan = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
let raymarchDpr = fixedRaymarchDpr || RAYMARCH_DPR.start;

function sizeGooTarget() {
  gooTarget.setSize(Math.max(1, Math.round(window.innerWidth * raymarchDpr)), Math.max(1, Math.round(window.innerHeight * raymarchDpr)));
  goo.uPixelAngle.value = (2 * halfFovTan) / gooTarget.height;
}

// Everything the raymarch and flecks derive from the camera; the dive moves it every frame.
function syncCamera() {
  halfFovTan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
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

  camera.aspect = width / height;
  // Keep the box's width share on wide screens without letting it fill the height.
  homeFov = camera.aspect > 0.75 ? CAMERA_FOV * 0.8 : CAMERA_FOV;
  camera.fov = homeFov;
  camera.position.copy(HOME_CAMERA);
  // The chat's lift is put back on the next frame; the layout is measured without it.
  camera.clearViewOffset();
  camera.zoom = 1;
  syncCamera();

  scratch.set(0, 1 - 2 * BOX_SCREEN_Y_FROM_TOP, 0.5).unproject(camera).sub(camera.position).normalize();
  anchor.copy(camera.position).addScaledVector(scratch, BOX_DISTANCE);

  const viewWidth = 2 * BOX_DISTANCE * halfFovTan * camera.aspect;
  const viewHeight = 2 * BOX_DISTANCE * halfFovTan;
  boxSize = Math.min(viewWidth * (camera.aspect < 1 ? BOX_SCREEN_WIDTH_SHARE_PORTRAIT : BOX_SCREEN_WIDTH_SHARE), viewHeight * 0.26);
  goo.uScale.value = boxSize;
  composite.uFloorY.value = anchor.y - boxSize * FLOOR_DROP;
  openingLift = (camera.aspect < 0.75 ? OPENING_DROP : 0) * 2 * BOX_DISTANCE * halfFovTan;
  scratch.copy(anchor).project(camera);
  backdropGlowHome.set(scratch.x * 0.5 + 0.5, scratch.y * 0.5 + 0.5 + 0.05);
  composite.uGlowCenter.value.copy(backdropGlowHome);

  composite.uResolution.value.copy(canvasSize);
  sizeGooTarget();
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
const shiver = { spring: spring('shiver'), target: 0, nextAt: randomBetween(14, 24), releaseAt: 0 };
// Each time the line under the box changes, it tries on a different shape for a moment, then
// settles back: it can become anything. Offsets ride on top of the idle drift targets.
const TRY_ON_SHAPES = [
  { squash: -0.3 },
  { squash: 0.28 },
  { shearX: 0.4, shearZ: -0.1 },
  { shearX: -0.14, shearZ: 0.38 },
  { twist: 0.7 },
  { bulge: 0.45, squash: 0.08 },
  { squash: -0.18, twist: -0.5 },
];
const TRY_ON_HOLD_SECONDS = 1.4;
const fingerOnBox = () => touches[0].id !== -1 && pointer.gesture !== GESTURE_OFF_BOX;
const tryOn = { shape: null, until: 0, last: -1 };

function tryOnShape() {
  // Not while someone's finger is on it: it's theirs to shape then.
  if (reducedMotion || mood.excitement > 0.35 || fingerOnBox()) return;
  let index = Math.floor(Math.random() * TRY_ON_SHAPES.length);
  if (index === tryOn.last) index = (index + 1) % TRY_ON_SHAPES.length;
  tryOn.last = index;
  const shape = TRY_ON_SHAPES[index];
  tryOn.shape = shape.bulge ? { ...shape, bulgeFace: Math.floor(Math.random() * BULGE_FACES.length) } : shape;
  tryOn.until = goo.uTime.value + TRY_ON_HOLD_SECONDS;
  // A gulp first, so the change reads as it reshaping itself rather than drifting.
  jelly.squash.v += 0.9;
  sound.morph();
}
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

  if (tryOn.shape && now < tryOn.until) {
    const { squash = 0, shearX = 0, shearZ = 0, twist = 0, bulge = 0, bulgeFace } = tryOn.shape;
    jelly.squashTarget += squash * motionScale;
    jelly.shearTarget.x += shearX * motionScale;
    jelly.shearTarget.y += shearZ * motionScale;
    jelly.twistTarget += twist * motionScale;
    if (bulge) jelly.bulgeTargets[bulgeFace] += bulge * motionScale;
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

  // Now and then it shakes itself off, like something wet. Rare and slow on purpose: a frequent,
  // fast buzz read as a rendering glitch.
  if (!reducedMotion && !shy && now >= shiver.nextAt) {
    shiver.target = 1;
    shiver.releaseAt = now + randomBetween(0.6, 0.9);
    shiver.nextAt = now + randomBetween(20, 40);
    if (boxTouchable()) sound.shake();
  }
  if (now >= shiver.releaseAt) shiver.target = 0;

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
  stepSpring(burstSize, burst.sizeTarget, dt);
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

  updateHeldSqueezes(dt);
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
// A finger on Jack in the chat room: dragging stretches him instead of moving the page.
const GESTURE_JACK = 6;
// A finger on a box that's holding a pinched shape: dragging turns it, a flick spins it, a tap lets go.
const GESTURE_TURN = 7;
const TURN_RADIANS_PER_PX = 0.012;
const makeTouch = () => ({ id: -1, x: 0, y: 0, startX: 0, startY: 0, startTime: 0, lastStamp: 0, speed: 0, vx: 0, vy: 0 });
const touches = [makeTouch(), makeTouch()];
const pointer = { gesture: GESTURE_NONE, present: false, snapped: false, pinchStartDistance: 1, pinchStartAngle: 0, pinchBase: 0, squirted: false, boxWidthPx: 170 };
let interacted = false;

function setPointerNdc(x, y) {
  pointerNdc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  pointer.present = true;
}

function markInteracted() {
  if (interacted) return;
  interacted = true;
  ghost.classList.add('gone');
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

function boxWidthOnScreen() {
  scratch.copy(goo.uCenter.value).project(camera);
  const centerX = scratch.x;
  scratch.copy(goo.uCenter.value).addScaledVector(cameraRight, boxSize).project(camera);
  // NDC spans 2 across the screen, so this is the box's visible width in pixels.
  return Math.max(60, (Math.abs(scratch.x - centerX) * window.innerWidth) / 2);
}

function pinchAngle() {
  return Math.atan2(touches[1].y - touches[0].y, touches[1].x - touches[0].x);
}

// Two fingers: pinch in squeezes (all the way squirts a task out), spread stretches, turn twists.
const SQUEEZE_MAX = 0.62;
// Spreading counts each pixel of opening this many times, so a short thumb-and-finger spread
// still pulls it out long; it also reaches further than it used to before it snaps.
const SPREAD_GAIN = 1.5;
const SPREAD_MAX = 2;
const SQUIRT_AT = 0.58;
// Spread this far and it snaps back like taffy breaking, with a task.
const SPREAD_SNAP_AT = 1.95;
const PINCH_TWIST_PER_RADIAN = 1.3;
const PINCH_TWIST_MAX = 1.3;
let pinchTwist = 0;

function squirtTask(now) {
  pointer.squirted = true;
  jelly.squash.v -= 1.6;
  ripple(PINCH_RIPPLE_POINT, 0.03, now);
  sound.squish(1.3);
  sound.done();
  haptic(20);
  const x = (touches[0].x + touches[1].x) / 2;
  const y = (touches[0].y + touches[1].y) / 2;
  snapFlash(x, y);
  popTask(x, y);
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
  flushHaptic();
  sound.unlock();
  if (holdingShape() && !boxTouchable()) letGoOfHeldShape();
  if (!interacted) window.bcTrack('box_touched');
  markInteracted();
  loadJack();
  const now = goo.uTime.value;
  const slot = touches[0].id === -1 ? 0 : touches[1].id === -1 ? 1 : -1;
  if (slot === -1) return;
  const touch = touches[slot];
  touch.id = event.pointerId;
  touch.x = touch.startX = event.clientX;
  touch.y = touch.startY = event.clientY;
  touch.startTime = now;
  touch.lastStamp = event.timeStamp / 1000;
  touch.speed = 0;
  touch.vx = 0;
  touch.vy = 0;
  canvas.setPointerCapture(event.pointerId);

  if (slot === 1) {
    if (!boxTouchable()) {
      touch.id = -1;
      return;
    }
    endPrimaryGesture(now);
    pointer.gesture = GESTURE_PINCH;
    // Whatever shape it holds stays put, and this pinch works on top of it like play-doh.
    if (shapeHeld) bakeLiveSqueeze();
    heldReleasing = false;
    pointer.pinchBase = 0;
    shapeHeld = false;
    pointer.pinchStartDistance = pinchDistance();
    pointer.pinchStartAngle = pinchAngle();
    pointer.boxWidthPx = boxWidthOnScreen();
    pointer.squirted = false;
    retune(squeeze.spring, 'squeeze');
    updateSqueezeAxis();
    return;
  }

  setPointerNdc(event.clientX, event.clientY);
  pointer.snapped = false;
  startGesture();
  // Only touches on the box count toward its mood; a tap beside it used to make it flinch.
  if (!boxTouchable() || !hitTestBox()) {
    const jackPoint = roomChatOpen && jackAlive ? grabPointOnJack(event.clientX, event.clientY) : null;
    pointer.gesture = jackPoint ? GESTURE_JACK : GESTURE_OFF_BOX;
    if (!jackPoint && slot === 0) {
      const wall = wallScreenAt(event.clientX, event.clientY);
      if (wall !== -1) startWallHold(wall);
    }
    if (jackPoint) {
      jack.grab(jackPoint);
      pointer.jackModelPerPx = JACK_TOP_MODEL / Math.max(1, roomFeet.y - roomHead.y);
      pointer.jackDownAt = now;
      pointer.purring = false;
      pointer.jackPulling = false;
    }
    return;
  }
  noteTouch(now);
  if (holdingShape()) {
    // Catching it stops any spin it had, so the finger turns it from where it is.
    tossSpin.set(0, 0, 0);
    spinFlung = false;
    pointer.gesture = GESTURE_TURN;
    return;
  }
  pointer.gesture = GESTURE_PRESS;
  tryOn.until = 0;
  if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
  touchPoint.copy(hitPoint);
  boxSurfaceNormal(hitPoint, grabNormal);
  // The finger sinks into the skin the moment it lands.
  pull.radiusTarget = 0.2;
  holdPull(touchPoint, mood.excitement > 0.35 ? -0.05 : -0.08, Infinity, now, 'press');
  haptic(6);
}, { passive: true });

canvas.addEventListener('pointermove', (event) => {
  flushHaptic();
  // Purring he keeps his head still, eyes half shut; following the stroking finger jerked it around.
  if (jackAlive && !pointer.purring && (event.pointerType === 'mouse' || event.buttons)) {
    setPointerNdc(event.clientX, event.clientY);
    jack.lookAtScreen(pointerNdc.x, pointerNdc.y);
  }
  const slot = touches[0].id === event.pointerId ? 0 : touches[1].id === event.pointerId ? 1 : -1;
  if (slot === -1) {
    if (event.pointerType === 'mouse' && touches[0].id === -1) setPointerNdc(event.clientX, event.clientY);
    return;
  }
  const now = goo.uTime.value;
  const touch = touches[slot];
  if (slot === 0 && pointer.gesture === GESTURE_JACK) {
    // Petting: once he's purring the finger strokes him wherever it slides and never pulls, and the
    // purr holds until the finger lifts (switching it at his edges made his eyes flicker).
    if (pointer.purring) {
      touch.x = event.clientX;
      touch.y = event.clientY;
      return;
    }
    if (Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) > JACK_STILL_PX) pointer.jackPulling = true;
    jack.pullTo((event.clientX - touch.startX) * pointer.jackModelPerPx, (touch.startY - event.clientY) * pointer.jackModelPerPx);
    setPointerNdc(event.clientX, event.clientY);
    jack.lookAtScreen(pointerNdc.x, pointerNdc.y);
    touch.x = event.clientX;
    touch.y = event.clientY;
    return;
  }
  if (slot === 0 && pointer.gesture === GESTURE_OFF_BOX) {
    if (wallHold.tile !== -1 && Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) > WALL_HOLD_SLOP_PX) endWallHold();
    if (wallHold.opened) return;
    if (event.pointerType !== 'mouse') dragScroll(event.clientY - touch.y, event.timeStamp / 1000 - touch.lastStamp);
    touch.x = event.clientX;
    touch.y = event.clientY;
    touch.lastStamp = event.timeStamp / 1000;
    return;
  }
  const stepX = event.clientX - touch.x;
  const stepY = event.clientY - touch.y;
  // Event timestamps, not frame time: several moves can land in one frame and would divide by ~0.
  const moved = Math.hypot(event.clientX - touch.x, event.clientY - touch.y);
  const stamp = event.timeStamp / 1000;
  const elapsedSince = Math.max(stamp - touch.lastStamp, 1 / 250);
  const smoothing = 1 - Math.exp(-elapsedSince / 0.05);
  touch.speed += (moved / elapsedSince - touch.speed) * smoothing;
  touch.vx += ((event.clientX - touch.x) / elapsedSince - touch.vx) * smoothing;
  touch.vy += ((event.clientY - touch.y) / elapsedSince - touch.vy) * smoothing;
  touch.x = event.clientX;
  touch.y = event.clientY;
  touch.lastStamp = stamp;

  if (pointer.gesture === GESTURE_PINCH) {
    // Squeezing goes by how far the fingers closed relative to where they started; spreading goes by
    // how many box-widths they opened, so fingers that start wide apart can still stretch it all the way.
    const distance = pinchDistance();
    const pinched = distance < pointer.pinchStartDistance
      ? 1 - distance / pointer.pinchStartDistance
      : -(distance - pointer.pinchStartDistance) * SPREAD_GAIN / pointer.boxWidthPx;
    squeeze.target = THREE.MathUtils.clamp(pointer.pinchBase + pinched, -liveStretchMax(), SQUEEZE_MAX);
    if (squeeze.target >= SQUIRT_AT && !pointer.squirted) squirtTask(now);
    // At the end of one pinch's range, what it has so far is kept and the fingers keep stretching from there.
    else if (squeeze.target <= -SPREAD_MAX * 0.95 && squeeze.spring.x < -1) pointer.pinchBase -= bakeLiveSqueeze();
    // Wrapped so turning past straight up doesn't jump a full circle.
    const turned = Math.atan2(Math.sin(pinchAngle() - pointer.pinchStartAngle), Math.cos(pinchAngle() - pointer.pinchStartAngle));
    pinchTwist = THREE.MathUtils.clamp(-turned * PINCH_TWIST_PER_RADIAN, -PINCH_TWIST_MAX, PINCH_TWIST_MAX);
    updateSqueezeAxis();
    return;
  }
  if (slot !== 0) return;
  if (pointer.gesture === GESTURE_TURN) {
    if (reducedMotion) return;
    swipeEuler.set(stepY * TURN_RADIANS_PER_PX, stepX * TURN_RADIANS_PER_PX, 0);
    tossQuat.premultiply(swipeTurn.setFromEuler(swipeEuler)).normalize();
    swipeSpinSpeed = Math.max(swipeSpinSpeed, Math.hypot(stepX, stepY) * TURN_RADIANS_PER_PX * 60);
    return;
  }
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
  flushHaptic();
  const slot = touches[0].id === event.pointerId ? 0 : touches[1].id === event.pointerId ? 1 : -1;
  if (slot === -1) return;
  const now = goo.uTime.value;
  const touch = touches[slot];

  if (slot === 0) endWallHold();
  // The hold already opened a video, so this let-go isn't also a tap.
  if (slot === 0 && wallHold.opened) {
    wallHold.opened = false;
    pointer.gesture = GESTURE_NONE;
  }
  if (pointer.gesture === GESTURE_PINCH) {
    const tossed = tossFromPinch(event.timeStamp / 1000);
    // It keeps the shape it was pinched to, however far, flicked or not, until a tap lets it go.
    if (!pointer.squirted) {
      shapeHeld = true;
    } else {
      squeeze.target = 0;
      retune(squeeze.spring, 'squeezeRelease');
      jelly.squash.v -= squeeze.spring.x * 1.5;
      ripple(PINCH_RIPPLE_POINT, 0.018, now);
    }
    pinchTwist = 0;
    pointer.gesture = GESTURE_NONE;
  } else if (slot === 0 && pointer.gesture === GESTURE_TURN) {
    if (Math.hypot(touch.x - touch.startX, touch.y - touch.startY) < 8) letGoOfHeldShape();
    else flickHeldShape(touch, event.timeStamp / 1000);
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
  } else if (slot === 0 && pointer.gesture === GESTURE_JACK) {
    const strain = jack.pullStrain;
    jack.letGo(now);
    const pulled = Math.hypot(touch.x - touch.startX, touch.y - touch.startY);
    if (pointer.purring) stopPurr();
    else if (pulled < JACK_STILL_PX) tapJack(event.clientX, event.clientY, now);
    else if (strain > JACK_PLUCK_AT && pulled > JACK_PLUCK_MIN_PX) pluckJack(event.clientX, event.clientY, now);
    else sound.squish(0.4 + Math.min(0.5, pulled / window.innerHeight));
    pointer.gesture = GESTURE_NONE;
  } else if (slot === 0 && pointer.gesture === GESTURE_OFF_BOX) {
    const isTap = Math.hypot(touch.x - touch.startX, touch.y - touch.startY) < 8;
    if (isTap) tapJack(event.clientX, event.clientY, now);
    else if (event.pointerType !== 'mouse') flingScroll();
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
// On the window: a finger can lift over something that covered the canvas mid-touch, and that let-go
// still has to free its slot.
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'mouse' && touches[0].id === -1) pointer.present = false;
});
// Safari would otherwise zoom, scroll, select or pop the callout menu during gestures. touchstart is
// left alone (the CSS on #goo covers zoom, selection and the callout): cancelling it made iOS stop
// counting a tap on the box as a tap, so the first tap on the box never started the sound.
canvas.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
for (const type of ['gesturestart', 'gesturechange', 'contextmenu']) document.addEventListener(type, (event) => event.preventDefault());

// Keep holding the box and pressure builds until it bursts and every task spills out.
const BURST_WAIT_SECONDS = 0.3;
const BURST_BUILD_SECONDS = 2.2;
const BURST_COOLDOWN_SECONDS = 4;
const burst = { wrapStartedAt: 0, pressure: 0, readyAt: 0, sizeTarget: 1 };
// The box's size while it's held: it shrinks in on itself, then blows out past full size.
const burstSize = spring('burstSize');
burstSize.x = 1;
// Past this pressure it takes a last breath in before it goes.
const BURST_INHALE_AT = 0.9;
const boxOnScreen = new THREE.Vector3();

// The pluck breaking: a ring and a few sparks where the strand let go, and a tiny jolt of the scene.
function snapFlash(x, y) {
  if (reducedMotion) return;
  const ring = document.createElement('div');
  ring.className = 'snap-ring';
  ring.style.left = `${x}px`;
  ring.style.top = `${y}px`;
  for (let i = 0; i < 6; i++) {
    const spark = document.createElement('i');
    spark.style.setProperty('--angle', `${i * 60 + randomBetween(-15, 15)}deg`);
    ring.append(spark);
  }
  document.body.append(ring);
  setTimeout(() => ring.remove(), 500);
  canvas.animate([
    { transform: 'translate(0, 0)' }, { transform: 'translate(3px, -2px)' }, { transform: 'translate(-2px, 2px)' }, { transform: 'translate(0, 0)' },
  ], { duration: 160, easing: 'ease-out' });
}

function burstBox(now) {
  pointer.gesture = GESTURE_NONE;
  gather.target = 0;
  setGrabMode(GRAB_RELEASE, 'grabSettle');
  burst.pressure = 0;
  burst.readyAt = now + BURST_COOLDOWN_SECONDS;
  burst.sizeTarget = 1;
  burstSize.v += 9;
  jelly.squash.v += 3.2;
  jelly.twist.v += randomBetween(-2, 2);
  kickBody(grabNormal, 1.6);
  ripple(touchPoint, 0.05, now);
  if (!reducedMotion) {
    canvas.animate([
      { transform: 'translate(0, 0)' }, { transform: 'translate(-7px, 5px)' }, { transform: 'translate(6px, -6px)' },
      { transform: 'translate(-4px, -3px)' }, { transform: 'translate(3px, 2px)' }, { transform: 'translate(0, 0)' },
    ], { duration: 420, easing: 'ease-out' });
  }
  shiver.target = 0;
  sound.pressure(0);
  sound.burst();
  haptic(30);
  boxOnScreen.copy(goo.uCenter.value).project(camera);
  spillTasks((boxOnScreen.x + 1) / 2 * window.innerWidth, (1 - boxOnScreen.y) / 2 * window.innerHeight);
}

function updateBurstPressure(now) {
  const holding = pointer.gesture === GESTURE_WRAP && now >= burst.readyAt;
  burst.pressure = holding ? Math.max(0, (now - burst.wrapStartedAt - BURST_WAIT_SECONDS) / BURST_BUILD_SECONDS) : 0;
  sound.pressure(Math.min(1, burst.pressure));
  if (burst.pressure <= 0) {
    burst.sizeTarget = 1;
    return;
  }
  if (burst.pressure >= 1) {
    burstBox(now);
    return;
  }
  // Swelling and trembling harder the longer it's held.
  // Caving in on itself and shaking harder the longer it's held, then one last breath in.
  const swell = burst.pressure * burst.pressure;
  burst.sizeTarget = burst.pressure > BURST_INHALE_AT ? 0.66 : 1 - 0.2 * swell;
  for (let i = 0; i < BULGE_FACES.length; i++) jelly.bulgeTargets[i] -= 0.1 * swell;
  shiver.target = Math.max(shiver.target, 0.4 + 2 * swell);
  const rattle = boxSize * 4 * swell * (reducedMotion ? 0 : 1);
  leanSprings[0].v += randomBetween(-1, 1) * rattle;
  leanSprings[1].v += randomBetween(-1, 1) * rattle;
  if (Math.random() < 0.05 + 0.3 * swell) haptic(5);
}

function updateTouchLife(now) {
  if (pointer.gesture === GESTURE_PRESS && now - touches[0].startTime > LONG_PRESS_SECONDS) {
    pointer.gesture = GESTURE_WRAP;
    burst.wrapStartedAt = now;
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
  updateBurstPressure(now);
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

  if (pointer.gesture === GESTURE_TURN) {
    if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
    return;
  }
  if (pointer.gesture === GESTURE_PINCH) {
    if (grab.mode === GRAB_REACH) releaseGrab('grabReach');
    jelly.twistTarget += pinchTwist;
    // Squeezed hard, it strains and trembles.
    const strain = Math.max(0, squeeze.spring.x - 0.35) / (SQUEEZE_MAX - 0.35);
    if (strain > 0) shiver.target = Math.max(shiver.target, 1.4 * strain);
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
      snapBack(1.6, now);
      sound.snap(1);
      sound.done();
      snapFlash(touches[0].x, touches[0].y);
      popTask(touches[0].x, touches[0].y);
      // The snap is found in the frame loop, so the haptic waits for the next touch event (a few ms).
      if (canVibrate) haptic(25);
      else queueHaptic();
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
  goo.uSqueeze.value.set(squeeze.axis.x, squeeze.axis.y, squeeze.axis.z, softLimit(squeeze.spring.x, -2.05, 0.66));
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
  // A long two-finger stretch, or a hard squeeze ballooning the sides, reaches past the resting bounds too.
  const squeezed = Math.max(0, Math.min(0.66, squeeze.spring.x));
  const spreadExtent = BASE_BOUND_RADIUS * heldExtent() * Math.max(1, 1 - Math.min(0, squeeze.spring.x) * 0.9, (1 + 0.3 * squeezed) / Math.sqrt(1 - squeezed));
  goo.uBoundRadius.value = Math.max(spreadExtent, grabExtent);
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

// --- The pour: scrolling melts the box down onto the floor and Jack rises out of the puddle it
// leaves. One progress value drives every beat, so scrolling back up plays it in reverse.
const POUR = SHATTER ? {
  // strain: it tightens and trembles with the cuts glowing; cut: they open; fall: eight chunks drop
  // and splat; gather: they roll into one blob at Jack's spot; at alive he pops up out of it while
  // the blob shrinks away (melt).
  strain: [0, 0.3],
  cut: [0.23, 0.32],
  fall: [0.32, 0.53],
  gather: [0.5, 0.72],
  melt: [0.73, 0.77],
  // No melt, puddle or sheath in this mode: soak's end is when the last of the box is gone, puddle's
  // start is when Jack's scene starts drawing, and drain's start is when his body shows.
  sink: [2, 3],
  soak: [0.73, 0.77],
  puddle: [0.7, 0.72],
  rise: [2, 3],
  drain: [0.73, 0.8],
  alive: 0.73,
  card: 0.86,
} : {
  sink: [0, 0.4],
  soak: [0.28, 0.52],
  puddle: [0.26, 0.46],
  rise: [0.42, 0.7],
  drain: [0.7, 0.86],
  alive: 0.86,
  card: 0.93,
};
// Box touches stay live until the melt is well under way; after that a finger on it scrolls.
const BOX_TOUCHABLE_UNTIL = 0.18;
// Small swipes only play with the box: it dips toward the pour and springs back. A swipe past
// COMMIT (in screen heights) or a fast flick starts the pour, which then plays on its own.
const COMMIT = 0.2;
const FLICK_COMMIT = 900;
const PEEK_PER_SCREEN = 0.7;
const PEEK_MAX = 0.14;
const POUR_SECONDS = reducedMotion ? 1.2 : SHATTER ? SHATTER_POUR_SECONDS : 3.4;
// Jack is a stop: a swipe that brought him out never carries on to the site. Only a gesture that
// starts this long after he's out goes on.
const JACK_STOP_MS = 800;
// Wheel events further apart than this start a new burst (trackpad momentum arrives in a stream).
const WHEEL_BURST_GAP_MS = 250;
// Untouched, the scroll cue shows up after this long.
const CUE_AFTER_SECONDS = 2.5;
// When the box first had the screen to itself (the entrance finished), in page seconds.
let landedAt = null;
let ghostDue = false;
const SCROLL_GLIDE = 4.5;
// Until Jack's model is in, the pour waits short of the puddle.
const WAIT_FOR_JACK_AT = SHATTER ? 0.26 : 0.3;
const JACK_HEIGHT_IN_BOXES = 1.55;
// Settled, the pool drains down to a fillet around his base (~0.075 radius in model units): the
// lens's centre hides under him and only its thinning edge shows. A wide flat pool reads as a
// mirror plate at this low camera angle.
const PUDDLE = { radius: 0.19, height: 0.022, settledRadius: 0.09, settledHeight: 0.009, settledWobble: 0.2 };
const CONTACT_SHADOW = { radius: 0.3, opacity: 0.7, settledRadius: 0.21, settledOpacity: 0.95 };
const SOAKED_SCALE = 0.32;
const OPENING_EASE = [0.05, 0.6];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => x * x * (3 - 2 * x);
const between = (x, [from, to]) => clamp01((x - from) / (to - from));

const pour = { target: 0, value: 0, playing: 0 };
const gesture = { amount: 0, startedAt: 0, velocity: 0 };
const wheelBurst = { lastAt: -Infinity, timer: 0 };
let jackArrivedAt = null;
let pourP = 0;
let sink = 0;
let soak = 0;
let jackLoaded = false;
let jackAlive = false;
let landed = false;
const jackSpot = new THREE.Vector3();
const intro = document.getElementById('intro');
const yours = document.getElementById('yours');
const yoursLine = document.getElementById('yours-line');
const boxTop = new THREE.Vector3();
let yoursLineY = null;
window.addEventListener('resize', () => { yoursLineY = null; });
// Follow the box's top edge, smoothed so its idle sway doesn't make the words jiggle.
function placeYoursLine() {
  boxTop.copy(goo.uCenter.value).addScaledVector(cameraUp, boxSize).project(camera);
  // On a tall phone the small box sits low enough that following it would put the line over the back
  // screen, so there it stays up under the header, above the booth.
  const follow = ((1 - boxTop.y) / 2) * window.innerHeight;
  let y = follow;
  if (camera.aspect < PHONE_MAX_ASPECT) y = Math.min(follow, window.innerHeight * YOURS_LINE_PHONE_TOP);
  else if (camera.aspect < 1) {
    // A portrait tablet: keep the line just above the back screen rather than over its words.
    const room = promoUniforms.uRoom.value;
    const panel = promoUniforms.uWallPanel.value;
    boxTop.set(room.x, panel.x + panel.y, room.y).project(camera);
    // Never up into the header, though.
    y = Math.max(Math.min(follow, ((1 - boxTop.y) / 2) * window.innerHeight - YOURS_LINE_GAP), window.innerHeight * 0.11);
  }
  yoursLineY = yoursLineY === null ? y : yoursLineY + (y - yoursLineY) * 0.04;
  yoursLine.style.top = `${yoursLineY.toFixed(1)}px`;
  boxTop.copy(goo.uCenter.value).project(camera);
  ghost.style.left = `${(((boxTop.x + 1) / 2) * window.innerWidth).toFixed(1)}px`;
  ghost.style.top = `${(((1 - boxTop.y) / 2) * window.innerHeight).toFixed(1)}px`;
}
// Under the landing line: quick glimpses of what Jack does for different businesses, so an owner can
// see their own day in it. Everything fades through. With reduced motion the first one stays.
const GLIMPSE_MS = 5600;
const GLIMPSE_FADE_MS = 450;
const YOURS_LINE_MS = 5000;
const YOURS_LINE_PHONE_TOP = 0.15;
const YOURS_LINE_GAP = 56;
// The landing line stays on one message; more entries here would take turns.
const YOURS_LINES = ['yours.price'];
const YOURS_LINE_FADE_MS = 280;
{
  const glimpse = yours.querySelector('.ask');
  const glimpseWho = glimpse.querySelector('.who');
  const glimpseWhat = glimpse.querySelector('.what');
  // Same order in both languages, so switching keeps the same person on screen. The first one
  // matches the HTML; the rest come in a fresh order each visit.
  const shuffled = (length, keepFirst) => {
    const order = Array.from({ length }, (_, index) => index);
    const from = keepFirst ? 1 : 0;
    for (let i = length - 1; i > from; i--) {
      const j = from + Math.floor(Math.random() * (i - from + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  };
  const order = shuffled(t('glimpses').length, true).map((at) => ['glimpses', at]);
  let glimpseIndex = 0;
  const glimpseText = (index) => {
    const [list, at] = order[index];
    const [who, what] = t(list)[at];
    return [t('glimpse.for', { who }), what];
  };
  const showGlimpse = (index, animate = false) => {
    const [who, what] = glimpseText(index);
    if (animate) {
      retext(glimpseWho, who);
      retext(glimpseWhat, what, 80);
    } else {
      glimpseWho.textContent = who;
      glimpseWhat.textContent = what;
    }
  };
  showGlimpse(0);
  onLangChange(() => showGlimpse(glimpseIndex, true));
  if (!reducedMotion) {
    setInterval(() => {
      if (document.hidden || yours.style.opacity === '0.000') return;
      glimpse.classList.add('swap');
      setTimeout(() => {
        glimpseIndex = (glimpseIndex + 1) % order.length;
        showGlimpse(glimpseIndex);
        glimpse.classList.remove('swap');
        tryOnShape();
      }, GLIMPSE_FADE_MS);
    }, GLIMPSE_MS);
    // Swapping the data-t key keeps a language switch mid-turn on whichever line is showing.
    // The first line ("Welcome to…") holds behind the entrance and gets its full turn once you're in.
    let yoursLineHeldUntil = 0;
    setInterval(() => {
      if (YOURS_LINES.length < 2) return;
      if (entry.open) yoursLineHeldUntil = performance.now() + YOURS_LINE_MS * 0.9;
      if (performance.now() < yoursLineHeldUntil) return;
      if (document.hidden || yoursLine.style.opacity === '0.000') return;
      // Quick both ways; the slower default is for the line fading as you scroll away.
      yoursLine.style.transitionDuration = `${YOURS_LINE_FADE_MS}ms`;
      yoursLine.classList.add('swap');
      setTimeout(() => {
        yoursLine.dataset.t = YOURS_LINES[(YOURS_LINES.indexOf(yoursLine.dataset.t) + 1) % YOURS_LINES.length];
        yoursLine.textContent = t(yoursLine.dataset.t);
        yoursLine.classList.remove('swap');
        setTimeout(() => { yoursLine.style.transitionDuration = ''; }, YOURS_LINE_FADE_MS);
      }, YOURS_LINE_FADE_MS);
    }, YOURS_LINE_MS);
  }
}
const cue = document.getElementById('cue');
const meet = document.getElementById('meet');

const boxShown = () => pourP < POUR.soak[1];
const jackShown = () => jackLoaded && pourP > POUR.puddle[0];
function boxTouchable() {
  return !pour.playing && pour.value < BOX_TOUCHABLE_UNTIL && pour.target < BOX_TOUCHABLE_UNTIL;
}

function loadJack() {
  jack.load().then(() => {
    if (jackLoaded) return;
    jackLoaded = true;
    placeJack();
    warmJackShaders();
  });
}

// Compiled now, while nobody's looking: otherwise the first frame he's drawn stalls on it, right
// as he pops up. Compiling only covers visible objects, so everything is shown for the call.
function warmJackShaders() {
  const hidden = [];
  jackScene.traverse((object) => {
    if (object.visible) return;
    hidden.push(object);
    object.visible = true;
  });
  renderer.compileAsync(jackScene, camera).catch(() => {});
  for (const object of hidden) object.visible = false;
}

// Where the pour rests between plays: at the box or at Jack.
const atJack = () => pour.target >= 0.5;

function play(direction) {
  if (direction > 0) {
    loadJack();
    markInteracted();
  }
  // Heading back from Jack, skip straight to where he starts sinking (see backPeekTarget).
  if (SHATTER && direction < 0) pour.value = Math.min(pour.value, POUR.melt[1] + 0.04);
  pour.playing = direction;
  gesture.amount = 0;
}

// Every swipe, wheel burst or key press is one gesture with a running amount (+ is forward).
function startGesture() {
  gesture.amount = 0;
  gesture.velocity = 0;
  gesture.startedAt = performance.now();
}

// Breaking back from Jack: the stretch between him being out and him sinking is dead air, so the
// finger skips it and starts squashing him into the blob straight away. A hair of movement doesn't count.
const BACK_PEEK_DEAD_ZONE = 0.08;
function backPeekTarget(amount) {
  const back = clamp01(amount / COMMIT);
  if (back < BACK_PEEK_DEAD_ZONE) return 1;
  return THREE.MathUtils.lerp(POUR.melt[1] + 0.04, POUR.melt[1], back);
}

function moveGesture(delta) {
  if (pour.playing || boxOnly) return;
  gesture.amount += delta;
  if (!atJack()) {
    if (gesture.amount > 0) {
      loadJack();
      markInteracted();
      // The box leans into the swipe: it dips toward the pour and squishes.
      pour.target = Math.min(PEEK_MAX, gesture.amount * PEEK_PER_SCREEN);
      jelly.squash.v += Math.min(0.6, Math.abs(delta) * 6);
    }
    if (gesture.amount >= COMMIT) play(1);
    return;
  }
  const pastJack = jackArrivedAt !== null && gesture.startedAt > jackArrivedAt + JACK_STOP_MS;
  if (gesture.amount >= COMMIT && pastJack) openPlain();
  else if (gesture.amount < 0) pour.target = SHATTER ? backPeekTarget(-gesture.amount) : Math.max(1 - PEEK_MAX, 1 + gesture.amount * PEEK_PER_SCREEN);
  if (gesture.amount <= -COMMIT) play(-1);
}

// Let go short of a commit: a flick still counts, otherwise it springs back to rest.
function endGesture() {
  if (pour.playing) return;
  const flick = -gesture.velocity;
  if (Math.abs(flick) > FLICK_COMMIT) {
    gesture.velocity = 0;
    moveGesture(Math.sign(flick) * COMMIT * 2);
    if (pour.playing || document.body.classList.contains('plain')) return;
  }
  pour.target = atJack() ? 1 : 0;
  gesture.amount = 0;
}

function dragScroll(dy, seconds) {
  if (seconds > 0) gesture.velocity += (dy / seconds - gesture.velocity) * 0.5;
  moveGesture(-dy / window.innerHeight);
}
function flingScroll() {
  endGesture();
}

window.addEventListener('wheel', (event) => {
  // Over the room's conversation the wheel scrolls the messages, not the page.
  if (entry.open || pausedBy.size > 0 || event.target.closest?.('#chat .log')) return;
  // A sideways two-finger swipe on a touchpad spins the box, the way a two-finger twist does on a
  // phone. preventDefault also keeps the Mac's swipe-to-go-back from firing.
  // A touchpad pinch arrives as a wheel with ctrlKey held: squeeze or stretch the box with it.
  if (event.ctrlKey && boxTouchable()) {
    event.preventDefault();
    squeezeFromPinch(event.deltaY);
    return;
  }
  // While the box is still spinning, every swipe direction keeps spinning it; once it slows, an
  // up/down swipe goes back to moving the page.
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || (boxTouchable() && spinModeOn())) {
    event.preventDefault();
    if (boxTouchable() && !reducedMotion) spinFromSwipe(event.deltaX, event.deltaY);
    return;
  }
  const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
  const at = performance.now();
  if (at - wheelBurst.lastAt > WHEEL_BURST_GAP_MS) startGesture();
  wheelBurst.lastAt = at;
  moveGesture(pixels / window.innerHeight);
  clearTimeout(wheelBurst.timer);
  wheelBurst.timer = setTimeout(endGesture, WHEEL_BURST_GAP_MS);
}, { passive: false });
window.addEventListener('keydown', (event) => {
  if (entry.open || pausedBy.size > 0 || event.target.closest?.('input, textarea, button, a')) return;
  const direction = ['ArrowDown', 'PageDown', ' '].includes(event.key) ? 1 : ['ArrowUp', 'PageUp'].includes(event.key) ? -1 : 0;
  if (!direction) return;
  startGesture();
  moveGesture(direction * COMMIT);
  endGesture();
});

// Jack stands on the floor where the box was, sized off the box so he reads at the same scale.
// In the chat room he stands in the left third, so the talk can run down the right: the box breaks
// from the middle and its pieces roll over to him there.
const JACK_ROOM_SCREEN_X = 0.3;
function placeJack() {
  jackSpot.set(anchor.x, composite.uFloorY.value, anchor.z);
  if (CHAT_ROOM && SHATTER) {
    const depth = HOME_CAMERA.distanceTo(anchor);
    // The un-zoomed field of view: the keyboard's zoom shouldn't move where he stands.
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    jackSpot.addScaledVector(cameraRight, (JACK_ROOM_SCREEN_X * 2 - 1) * depth * tanHalfFov * camera.aspect);
  }
  const yaw = Math.atan2(camera.position.x - jackSpot.x, camera.position.z - jackSpot.z);
  jack.placeAt(jackSpot, yaw);
  // His studio is authored facing the viewer, so it turns with him.
  jackScene.environmentRotation.y = yaw;
  const scale = (boxSize * JACK_HEIGHT_IN_BOXES) / JACK_TOP_MODEL;
  jack.root.scale.setScalar(scale);
  jack.pool.position.copy(jackSpot);
  jack.pool.scale.setScalar(scale);
  // Key light up and to the right of the camera, so the amber eyes and the gloss always read.
  jackKey.position.copy(HOME_CAMERA).addScaledVector(cameraRight, 1.2).addScaledVector(cameraUp, 1.4);
  jackKey.target.position.copy(jackSpot);
  jackRim.position.copy(jackSpot).sub(HOME_CAMERA).normalize().add(jackSpot).addScaledVector(cameraUp, 0.8).addScaledVector(cameraRight, -0.9);
  jackRim.target.position.copy(jackSpot);
  placeMeetCard(scale);
}

// The card sits under Jack's feet on tall screens and beside him on wide ones.
function placeMeetCard(scale) {
  const toScreen = (point) => {
    scratch.copy(point).project(camera);
    return { x: (scratch.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - scratch.y * 0.5) * window.innerHeight };
  };
  const liftedY = camera.position.y;
  camera.position.y = HOME_CAMERA.y;
  camera.updateMatrixWorld();
  const feet = toScreen(jackSpot);
  const head = toScreen(scratch.copy(jackSpot).setY(jackSpot.y + JACK_TOP_MODEL * scale));
  camera.position.y = liftedY;
  camera.updateMatrixWorld();
  const style = document.documentElement.style;
  style.setProperty('--jack-x', `${feet.x}px`);
  style.setProperty('--jack-feet', `${feet.y}px`);
  style.setProperty('--jack-head', `${head.y}px`);
  style.setProperty('--jack-half', `${(feet.y - head.y) * 0.45}px`);
}
window.addEventListener('resize', () => { if (jackLoaded) placeJack(); });

function updatePour(now, dt) {
  if (pour.playing) {
    // Committed: the pour runs on its own clock, whatever the finger does, until it lands.
    const ceiling = pour.playing > 0 && !jackLoaded ? WAIT_FOR_JACK_AT : 1;
    pour.value = Math.min(ceiling, Math.max(0, pour.value + (pour.playing * dt) / POUR_SECONDS));
    pour.target = pour.value;
    if (pour.value === (pour.playing > 0 ? 1 : 0)) pour.playing = 0;
  } else {
    pour.value += (pour.target - pour.value) * glide(SCROLL_GLIDE, dt);
    if (Math.abs(pour.target - pour.value) < 0.0005) pour.value = pour.target;
  }
  if (pour.value >= 0.995 && jackArrivedAt === null) jackArrivedAt = performance.now();
  else if (pour.value < 0.95) jackArrivedAt = null;
  pourP = clamp01(pour.value);
  sink = ease(between(pourP, POUR.sink));
  soak = ease(between(pourP, POUR.soak));

  // The box lands with a splat on the way down.
  if (!landed && sink > 0.92) {
    landed = true;
    jelly.squash.v += 2.2;
    sound.squish(0.9);
    haptic(10);
  } else if (landed && sink < 0.6) {
    landed = false;
  }

  const introShown = (1 - between(pourP, [0.02, 0.14])).toFixed(3);
  intro.style.opacity = introShown;
  yours.style.opacity = introShown;
  yoursLine.style.opacity = introShown;
  if (introShown !== '0.000') placeYoursLine();
  document.body.classList.toggle('poured', pourP > 0.02);
  document.body.classList.toggle('meet', pourP >= POUR.card);
  if (CHAT_ROOM) chatLift.target = pourP >= (SHATTER ? POUR.fall[0] : POUR.card) ? 1 : 0;
  // In the room there's no card: once he's out you're already talking to him.
  if (CHAT_ROOM && roomChatOpen !== pourP >= POUR.card) {
    roomChatOpen = pourP >= POUR.card;
    if (roomChatOpen) chat.open();
    else chat.close();
    jack.setPresent(roomChatOpen);
    if (!roomChatOpen) jack.setThinking(false);
  }
  meet.inert = pourP < POUR.card;
  // The scroll cue and the finger hint count from landing on the box, not from page load, so they
  // don't pop up the moment the entrance dive ends.
  if (landedAt === null && !entry.open) landedAt = now;
  const sinceLanding = landedAt === null ? 0 : now - landedAt;
  const cueReady = interacted || sinceLanding > CUE_AFTER_SECONDS;
  if (!ghostDue && sinceLanding > HINT_DELAY_MS / 1000) {
    ghostDue = true;
    if (!interacted) ghost.classList.add('shown');
  }
  if (pourP > 0.02) ghost.classList.add('gone');
  cue.classList.toggle('shown', cueReady && (pourP < 0.02 || pourP >= POUR.card));
  cue.classList.toggle('more', pourP >= POUR.card);

  if (!jackShown()) return;
  // Rising: a sheath of goo in Jack's shape fills up from the puddle, with Jack hidden inside.
  // Draining: Jack is there; the sheath's level falls down his body, thinning.
  const rising = between(pourP, POUR.rise);
  const draining = ease(between(pourP, POUR.drain));
  const level = pourP < POUR.drain[0] ? JACK_TOP_MODEL * (1 - (1 - rising) ** 2) : JACK_TOP_MODEL * (1 - draining);
  const sheathOn = pourP > POUR.rise[0] && pourP < POUR.drain[1];
  jack.setSheath(sheathOn ? Math.max(level, 0.001) : 0, THREE.MathUtils.lerp(0.012, 0.003, draining), 0);
  jack.setBodyVisible(pourP >= POUR.drain[0]);
  if (SHATTER) {
    // Scrolling back, he squashes down into the blob as it swells back up, the pop in reverse.
    const goingBack = pour.playing < 0 || (!pour.playing && pour.target < pour.value);
    // Over a longer stretch than the blob's melt, so the squash has time to read.
    jack.setSink(goingBack ? 1 - between(pourP, [POUR.melt[0], POUR.melt[1] + 0.04]) : 0);
  }
  // Broken, the pieces are the pool: no lens, and his shadow comes in with him.
  const spread = SHATTER ? 0 : ease(between(pourP, POUR.puddle));
  const settle = ease(between(pourP, [POUR.drain[0], 1]));
  jack.setPuddle(
    THREE.MathUtils.lerp(PUDDLE.radius, PUDDLE.settledRadius, settle) * spread,
    THREE.MathUtils.lerp(PUDDLE.height, PUDDLE.settledHeight, settle) * spread,
    THREE.MathUtils.lerp(1, PUDDLE.settledWobble, settle),
  );
  jack.setContactShadow(
    THREE.MathUtils.lerp(CONTACT_SHADOW.radius, CONTACT_SHADOW.settledRadius, settle),
    THREE.MathUtils.lerp(CONTACT_SHADOW.opacity, CONTACT_SHADOW.settledOpacity, settle) * (SHATTER ? ease(between(pourP, POUR.drain)) : spread),
  );

  if (!jackAlive && pourP >= POUR.alive) {
    jackAlive = true;
    jack.startLife('idle', !SHATTER);
    if (SHATTER) {
      jack.pop(now);
      // The ember pooled in the blob ends up as the light in his eyes.
      jack.igniteEyes(now);
    } else {
      jack.shake(now);
      jack.blink(now + 0.4, 0.55);
    }
    sound.squish(1.1);
  } else if (jackAlive && pourP < POUR.drain[0]) {
    jackAlive = false;
    jack.stopLife();
  }
}

// --- The break (?break): see shatter.js for the pieces themselves.
const shatter = SHATTER ? createShatter(POUR, POUR_SECONDS) : null;
// The pose it squares up to before the cut, and keeps while broken: its usual resting angle.
const SHATTER_REST_EULER = new THREE.Euler(0.1, -0.62, 0);
const shatterFrame = { center: new THREE.Vector3(), rotation: new THREE.Matrix4(), scale: 1, floorY: 0, spot: new THREE.Vector3() };
const identityQuat = new THREE.Quaternion();
let shatterBroken = false;
// Scrolling back, the box heals once its pieces snap together instead of playing the strain in reverse.
let healStartedAt = -1;
const HEAL_RATE = 6;
let lastShatterP = 0;

function applyShatter(t) {
  const strain = ease(between(pourP, POUR.strain));
  const cut = between(pourP, POUR.cut);
  const broken = pourP >= POUR.cut[1];
  const previousP = lastShatterP;
  const forward = pourP > previousP;
  const crossedBack = (at) => previousP >= at && pourP < at;
  lastShatterP = pourP;
  // Scrolling back gets its own sounds: Jack sucked into the blob, the blob tearing apart.
  if (crossedBack(POUR.melt[1] + 0.04)) {
    sound.slurp();
    haptic(8);
  }
  if (crossedBack(THREE.MathUtils.lerp(POUR.gather[0], POUR.gather[1], 0.7))) sound.unstick(1.2);
  if (forward && !broken) healStartedAt = -1;
  // 1 while straining forward; once healing it drops away fast to nothing.
  const heal = healStartedAt >= 0 ? Math.exp(-(t - healStartedAt) * HEAL_RATE) : 1;
  // The whine still winds down with the scroll on the way back, even though the box has already healed.
  sound.charge(broken ? 0 : strain);
  goo.uShatter.value = broken ? 1 : 0;

  if (pourP <= 0) {
    goo.uCutGlow.value = 0;
    goo.uCutOpen.value = 0;
    shatterBroken = false;
    return;
  }
  // Squaring up: whatever spin it had settles back to its resting angle as the strain builds.
  const square = ease(between(pourP, [0, 0.14]));
  tossQuat.slerp(identityQuat, square);
  body.euler.set(
    THREE.MathUtils.lerp(body.euler.x, SHATTER_REST_EULER.x, square),
    THREE.MathUtils.lerp(body.euler.y, SHATTER_REST_EULER.y, square),
    THREE.MathUtils.lerp(body.euler.z, SHATTER_REST_EULER.z, square),
  );
  body.position.lerp(anchor, square);

  if (!broken) {
    // Straining: it pulls in tight, the faces suck inward and it trembles harder and harder.
    if (shatterBroken && !forward) {
      shatterBroken = false;
      healStartedAt = t;
      sound.seal();
      haptic(12);
      // Whole again: a happy jiggle, like it's shaking off the cut.
      jelly.squash.v += 1.3;
      jelly.twist.v += randomBetween(-1, 1);
    }
    const strained = strain * heal;
    const tremble = strained * strained * boxSize * 0.012 * motionScale;
    body.position.x += Math.sin(t * 61) * tremble;
    body.position.y += Math.sin(t * 53 + 1.3) * tremble;
    goo.uShiver.value = Math.max(goo.uShiver.value, strained * 2.2);
    goo.uTight.value = Math.max(goo.uTight.value, strained);
    goo.uBulgePos.value.addScalar(-0.07 * strained);
    goo.uBulgeNeg.value.addScalar(-0.07 * strained);
    goo.uScale.value *= 1 - 0.07 * strained;
    goo.uCutGlow.value = ease(between(pourP, [0.06, POUR.cut[0]])) * (1 - cut * 0.4) * heal;
    goo.uCutOpen.value = ease(cut) * CUT_OPEN_MAX * heal;
    return;
  }

  // Broken: the body stays put at its rest pose and the pieces are drawn in its space.
  tossQuat.copy(identityQuat);
  body.euler.copy(SHATTER_REST_EULER);
  body.position.copy(anchor);
  goo.uScale.value = boxSize;
  goo.uCutGlow.value = 0;
  goo.uCutOpen.value = 0;
  shatterFrame.center.copy(anchor);
  shatterFrame.rotation.makeRotationFromEuler(SHATTER_REST_EULER);
  shatterFrame.scale = boxSize;
  shatterFrame.floorY = composite.uFloorY.value;
  if (jackLoaded) shatterFrame.spot.copy(jackSpot);
  else shatterFrame.spot.set(anchor.x, composite.uFloorY.value, anchor.z);
  const { landings, takeoffs, reach, merge, ember } = shatter.update(pourP, shatterFrame);
  shatter.pieces.forEach((piece, i) => {
    goo.uPiece.value[i].set(piece.local.x, piece.local.y, piece.local.z, piece.half);
    goo.uPieceShape.value[i].set(piece.round, piece.flat);
    goo.uPieceRot.value[i].copy(piece.tumble);
  });
  goo.uEmber.value = ember;
  goo.uPieceMerge.value = merge;
  goo.uPieceGlow.value = 1 - ease(between(pourP, [POUR.fall[0], POUR.fall[0] + 0.12]));
  goo.uBoundRadius.value = Math.max(BASE_BOUND_RADIUS, reach);

  if (!forward) {
    for (const i of takeoffs) sound.unstick(0.6 + 0.3 * Math.random());
    return;
  }
  if (!shatterBroken) {
    shatterBroken = true;
    sound.cut();
    haptic(30);
    if (!reducedMotion) {
      canvas.animate([
        { transform: 'translate(0, 0)' }, { transform: 'translate(-6px, 4px)' }, { transform: 'translate(5px, -5px)' }, { transform: 'translate(0, 0)' },
      ], { duration: 320, easing: 'ease-out' });
    }
  }
  for (const i of landings) {
    sound.squish(0.35 + 0.2 * Math.random());
    if (i % 2 === 0) haptic(6);
  }
}

// The melt rides on top of the box's own life: it sinks to the floor, slumps flat, then soaks
// down into the puddle Jack rises from.
function applyPourToBox() {
  if (sink <= 0) return;
  const scale = boxSize * (1 - (1 - SOAKED_SCALE) * soak);
  goo.uScale.value = scale;
  goo.uSlump.value = Math.max(goo.uSlump.value, 1.1 * sink);
  const restingY = composite.uFloorY.value + scale * 0.23;
  body.position.y = THREE.MathUtils.lerp(body.position.y, restingY, sink);
  body.position.x = THREE.MathUtils.lerp(body.position.x, anchor.x, soak);
  body.position.z = THREE.MathUtils.lerp(body.position.z, anchor.z, soak);
  body.euler.x *= 1 - sink;
  body.euler.z *= 1 - sink;
  fleckUniforms.uFleckFade.value = 1 - between(pourP, [0.05, 0.3]);
}

const tapCenter = new THREE.Vector3();
// Where a finger grabs him: on his body, or anywhere in a generous box around him (a near miss on
// an ear used to scroll the page instead), taken on a plane through him facing the camera.
const JACK_GRAB_MARGIN = 0.22;
const jackGrabPlane = new THREE.Plane();
const jackGrabPoint = new THREE.Vector3();
function grabPointOnJack(x, y) {
  raycaster.setFromCamera(pointerNdc, camera);
  const hit = raycaster.intersectObjects(jack.meshes, false)[0];
  if (hit) return jackGrabPoint.copy(hit.point);
  jackOnScreen(roomFeet, roomHead);
  const tall = roomFeet.y - roomHead.y;
  const margin = tall * JACK_GRAB_MARGIN;
  const nearX = Math.abs(x - roomFeet.x) < tall * 0.42 + margin;
  const nearY = y > roomHead.y - margin && y < roomFeet.y + margin * 0.3;
  if (!nearX || !nearY) return null;
  camera.getWorldDirection(scratch);
  jackGrabPlane.setFromNormalAndCoplanarPoint(scratch, jackSpot);
  return raycaster.ray.intersectPlane(jackGrabPlane, jackGrabPoint);
}

// Playing with Jack, like the box. The first moment of a touch decides: drag straight away and it's
// a pull (to his limit and let go, it plucks out a task); hold still first and it's petting, which
// purrs and never pulls, so the two can't get mixed up.
const JACK_STILL_PX = 8;
const JACK_PURR_AFTER_SECONDS = 0.4;
// A pluck needs a deliberate pull: right at his limit and a good long drag, so a casual tug doesn't fire it.
const JACK_PLUCK_AT = 0.94;
const JACK_PLUCK_MIN_PX = 130;

function updateJackHold(now) {
  if (pointer.gesture !== GESTURE_JACK || pointer.purring || pointer.jackPulling) return;
  if (now - pointer.jackDownAt < JACK_PURR_AFTER_SECONDS) return;
  pointer.purring = true;
  jack.letGo(now);
  jack.setPurr(true);
  sound.purr(true);
  // Android can buzz along with the purr; iPhones only allow a single tap of haptic, from a touch.
  if (canVibrate) navigator.vibrate(Array.from({ length: 60 }, (_, i) => (i % 2 ? 30 : 9)));
  else queueHaptic();
}

function stopPurr() {
  pointer.purring = false;
  jack.setPurr(false);
  sound.purr(false);
  if (canVibrate) navigator.vibrate(0);
}

function pluckJack(x, y, now) {
  jack.pluck(now);
  sound.snap(1);
  sound.done();
  snapFlash(x, y);
  popTask(x, y);
  haptic(25);
}

function tapJack(x, y, now) {
  if (!jackAlive) return;
  setPointerNdc(x, y);
  jack.lookAtScreen(pointerNdc.x, pointerNdc.y);
  raycaster.setFromCamera(pointerNdc, camera);
  const hit = raycaster.intersectObjects(jack.meshes, false)[0];
  if (!hit) return;
  // Tipped away from the finger, in his own space so it holds whichever way he faces.
  const local = hit.object.worldToLocal(tapCenter.copy(hit.point));
  jack.poke(now, hit.point, THREE.MathUtils.clamp(local.x / 0.06, -1, 1));
  jack.blink(now, 0.2);

  sound.squish(0.7);
  haptic(8);
}


// --- Frame loop.
let frameHandle = 0;
let lastTime = 0;
let elapsed = 0;

// The chat lifts Jack by sliding the camera's view window down (setViewOffset), so the floor
// under him is real scene rather than a gap. CHAT_LIFT is a share of the screen height (negative
// lowers him). It eases in while the pieces fall, so the camera follows them down rather than
// sliding once he's out.
const CHAT_LIFT = -0.17;
// With the keyboard up he moves into the top of what's still visible, and shrinks (camera zoom)
// to fit: feet this far down the visible height, at most this share of it tall.
const KEYBOARD_FEET_AT = 0.86;
const KEYBOARD_JACK_HEIGHT = 0.28;
// Less than this is browser chrome (iOS's collapsing URL bar), not a keyboard.
const KEYBOARD_MIN_PIXELS = 120;
const ROOM_FADE_SECONDS = 1.2;
const chatLift = { target: 0, value: 0 };
const keyboard = { value: 0, fullHeight: 0, width: 0 };
const room = { value: 0 };
const roomFeet = new THREE.Vector2();
const roomHead = new THREE.Vector2();

// iOS keeps innerHeight when the keyboard opens and only shrinks the visual viewport; Android
// shrinks both. The tallest innerHeight seen at this width covers both.
function keyboardHeight() {
  if (keyboard.width !== window.innerWidth) {
    keyboard.width = window.innerWidth;
    keyboard.fullHeight = 0;
  }
  keyboard.fullHeight = Math.max(keyboard.fullHeight, window.innerHeight);
  const viewport = window.visualViewport;
  return keyboard.fullHeight - (viewport ? viewport.height * viewport.scale : window.innerHeight);
}

function jackOnScreen(feet, head) {
  const toScreen = (point, out) => {
    scratch.copy(point).project(camera);
    return out.set((scratch.x * 0.5 + 0.5) * window.innerWidth, (0.5 - scratch.y * 0.5) * window.innerHeight);
  };
  toScreen(jackSpot, feet);
  toScreen(scratch.copy(jackSpot).setY(jackSpot.y + JACK_TOP_MODEL * jack.root.scale.y), head);
}

function updateChatLift(dt) {
  const keyboardOpen = chatLift.target > 0 && keyboardHeight() > KEYBOARD_MIN_PIXELS ? 1 : 0;
  if (chatLift.value === 0 && chatLift.target === 0 && keyboard.value === 0) return;
  const step = Math.min(1, dt * 4);
  chatLift.value += (chatLift.target - chatLift.value) * step;
  if (Math.abs(chatLift.target - chatLift.value) < 0.001) chatLift.value = chatLift.target;
  keyboard.value += (keyboardOpen - keyboard.value) * step;
  if (Math.abs(keyboardOpen - keyboard.value) < 0.001) keyboard.value = keyboardOpen;

  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.clearViewOffset();
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  jackOnScreen(roomFeet, roomHead);
  // Zoom scales the picture about the screen's center, then the view offset slides it up.
  const viewport = window.visualViewport;
  const visibleTop = viewport ? viewport.offsetTop : 0;
  const visibleHeight = viewport ? viewport.height : height;
  const keyboardZoom = Math.min(1, (KEYBOARD_JACK_HEIGHT * visibleHeight) / Math.max(1, roomFeet.y - roomHead.y));
  const keyboardShift = height / 2 + (roomFeet.y - height / 2) * keyboardZoom - (visibleTop + KEYBOARD_FEET_AT * visibleHeight);
  const typing = ease(keyboard.value);
  const lifted = ease(chatLift.value);
  const shift = lifted * THREE.MathUtils.lerp(CHAT_LIFT * height, keyboardShift, typing);
  camera.zoom = THREE.MathUtils.lerp(1, keyboardZoom, typing * lifted);
  if (shift !== 0) camera.setViewOffset(width, height, 0, shift, width, height);
  syncCamera();
  document.documentElement.style.setProperty('--chat-lift', `${shift}px`);
}

// While the room chat is open the chat layout follows Jack: head and feet in visual-viewport px.
// --jack-head stays in page px plus the lift, which is what #thought subtracts back off.
function publishRoomJack() {
  jackOnScreen(roomFeet, roomHead);
  const viewport = window.visualViewport;
  const style = document.documentElement.style;
  style.setProperty('--jack-x', `${roomFeet.x - (viewport ? viewport.offsetLeft : 0)}px`);
  style.setProperty('--room-jack-feet', `${roomFeet.y - (viewport ? viewport.offsetTop : 0)}px`);
  style.setProperty('--room-jack-head', `${roomHead.y - (viewport ? viewport.offsetTop : 0)}px`);
  const shift = camera.view && camera.view.enabled ? camera.view.offsetY : 0;
  style.setProperty('--jack-head', `${roomHead.y + shift}px`);
}

// The room as a stage: a warmer key and a cool rim on Jack, and the backdrop's soft light pool
// moved in behind him so the rest of the void falls away.
function updateRoomAtmosphere(dt) {
  const goal = roomChatOpen ? 1 : 0;
  if (room.value === goal && goal === 0) return;
  room.value = clamp01(room.value + (goal ? dt : -dt) / ROOM_FADE_SECONDS);
  const amount = ease(room.value);
  jackKey.intensity = THREE.MathUtils.lerp(JACK_KEY.intensity, JACK_KEY.roomIntensity, amount);
  jackKey.color.lerpColors(JACK_KEY.color, JACK_KEY.roomColor, amount);
  jackRim.intensity = JACK_RIM_INTENSITY * amount;
  jackOnScreen(roomFeet, roomHead);
  // Centred just above his head, not on his chest: pulled down to the floor line, the bright pool
  // met the darker floor in a hard horizontal seam.
  const glowX = roomHead.x / window.innerWidth;
  const glowY = 1 - (roomHead.y - 0.04 * window.innerHeight) / window.innerHeight;
  composite.uGlowCenter.value.set(
    THREE.MathUtils.lerp(backdropGlowHome.x, glowX, amount),
    THREE.MathUtils.lerp(backdropGlowHome.y, Math.max(backdropGlowHome.y, glowY), amount),
  );
}

function frame(now) {
  frameHandle = requestAnimationFrame(frame);
  const realDt = lastTime ? (now - lastTime) / 1000 : 1 / 60;
  lastTime = now;
  const dt = Math.min(realDt, 0.1);
  elapsed += dt;
  const t = elapsed;

  updatePour(t, dt);
  applyOpeningLift();
  updateJackHold(t);
  if (CHAT_ROOM) {
    updateChatLift(dt);
    updateRoomAtmosphere(dt);
    if (roomChatOpen) publishRoomJack();
  }
  updateIdleLife(t, dt);
  updateTouchLife(t);
  updateFingerResponse(t);
  const pinchStretch = pointer.gesture === GESTURE_PINCH || shapeHeld ? Math.max(0, -squeeze.spring.x / SPREAD_SNAP_AT, 0.8 * squeeze.spring.x / SQUIRT_AT, Math.abs(pinchTwist) / PINCH_TWIST_MAX) : 0;
  // Past the box (Jack, the site, the chat) its looping voices stay shut.
  const boxAudible = boxShown() && pausedBy.size === 0;
  sound.drag(!boxAudible ? 0 : grab.mode === GRAB_DRAG ? Math.min(1, grab.offset.length() / GRAB_MAX_LENGTH) : Math.min(1, pinchStretch));

  if (boxShown()) adaptResolution(realDt);
  const steps = Math.ceil(dt / PHYSICS_STEP);
  for (let i = 0; i < steps; i++) stepPhysics(dt / steps);

  updateToss(dt);
  swipeSpinSpeed *= Math.exp(-8 * dt);
  if (swipeSpinSpeed < 0.05) swipeSpinSpeed = 0;
  sound.spin(boxAudible ? Math.max(tossSpin.length(), swipeSpinSpeed) : 0, dt);
  sound.aura(boxShown() ? 1 : AURA_PAST_BOX, Math.min(1, mood.excitement + tossSpin.length() / TOSS_MAX_SPIN));
  updateIdleTurn(dt);
  placeBoxBody(t);
  writeUniforms(t);
  goo.uScale.value = boxSize * burstSize.x;
  applyPourToBox();
  if (SHATTER) applyShatter(t);
  body.matrix.makeRotationFromEuler(body.euler);
  body.matrix.premultiply(tossMatrix.makeRotationFromQuaternion(tossQuat));
  goo.uRot.value.setFromMatrix4(body.matrix);
  toLocalRotation.copy(goo.uRot.value).transpose();
  goo.uCenter.value.copy(body.position);
  if (entry.open) followBoxForEntry();
  fitRaymarchRect();
  updateFloor();
  placePromo(dt);
  if (!boxShown()) {
    composite.uShadowCenter.value.copy(jackSpot);
    composite.uShadowRadius.value = boxSize * 0.55;
    composite.uShadowStrength.value = 0.55 + 0.15 * ease(room.value);
  }

  renderer.setRenderTarget(gooTarget);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  if (boxShown()) renderer.render(gooScene, passCamera);
  renderer.setRenderTarget(null);
  renderer.render(overlayScene, camera);

  if (jackShown()) {
    jack.update(t, dt, jackAlive);
    renderer.clearDepth();
    renderer.render(jackScene, camera);
  }
}

// The video room fades in once frames arrive and out as the box pours away. Each screen is a set
// share of the screen height tall (smaller if its caption wouldn't fit), the back wall sits a few
// box-widths behind the box, and the back screen hangs so its caption lands in the biggest clear gap
// above the box: under the top bar on phones, between the headline and the box on wide screens.
// It's a booth, not a hall: the back wall sits just behind the box and is exactly as wide as its
// screen, so the side walls' screens start right at its edges with no dark gap at the corners. The
// side walls then angle out so that, level with the box, they reach boothWidth of the view's edges.
// On a tall phone the back screen instead stands on the floor, phoneScreenHeight of the view tall, so
// the box overlaps its lower half like a booth.
const PROMO_ROOM = { screenHeight: 0.46, backGap: 2.8, boothWidth: 0.94, backMaxWidth: 0.32, phoneScreenHeight: 0.42, phoneBackGap: 1.6, phoneBoothWidth: 0.8, phoneSideScale: 1.05, phoneSideInset: 0.04, phoneSideEnd: 0.94, phoneCornerReach: 0.92, phoneBackCrop: 0.655 };
// Where the captions sit in the promo, as fractions of its height from the bottom.
const PROMO_CAPTION = { top: 0.955, bottom: 0.815 };
const PROMO_GAP_PX = 10;
const promoGap = { at: -Infinity, top: 0, bottom: 0 };
function measurePromoGap(now, boxTopPx) {
  // The headline is placed by script and fonts swap in late, so re-measure twice a second.
  if (now - promoGap.at < 500) return;
  promoGap.at = now;
  const portal = document.getElementById('portal-link');
  const barBottom = Math.max(document.getElementById('intro').getBoundingClientRect().bottom, portal ? portal.getBoundingClientRect().bottom : 0);
  const headline = yoursLine.getBoundingClientRect();
  const under = headline.top - barBottom;
  const over = boxTopPx - headline.bottom;
  if (under >= over) { promoGap.top = barBottom; promoGap.bottom = headline.top; }
  else { promoGap.top = headline.bottom; promoGap.bottom = boxTopPx; }
}
function placePromo(dt) {
  const shown = boxShown() ? 1 - ease(between(pourP, [0, 0.3])) : 0;
  // Before the tap the booth stays dark: shrunk behind the way-in screen, its back screen read as a lone phone
  // floating behind the box. It comes up with the dive instead.
  const waitingAtDoor = entry.open && !canvas.classList.contains('diving');
  const goal = promoReady && !waitingAtDoor ? shown : 0;
  const on = promoUniforms.uVideoOn;
  on.value += (goal - on.value) * Math.min(1, dt * 2);
  if (goal === 0 && on.value < 0.003) on.value = 0;
  // Keyed on whether it should show, not on frames having arrived, or it would pause itself before playing.
  const want = shown > 0 || on.value > 0;
  if (want !== promoWanted) {
    promoWanted = want;
    if (want) playPromo();
    else promo.pause();
  }
  if (on.value === 0) return;

  const vh = window.innerHeight;
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(homeFov / 2));
  const boxTopPx = vh * BOX_SCREEN_Y_FROM_TOP - (boxSize * 0.5 * vh) / (2 * BOX_DISTANCE * tanHalf);
  measurePromoGap(performance.now(), boxTopPx);
  // Only a tall phone gets the booth layout; on a squarer portrait screen like a tablet its short back
  // screen would hide behind the box.
  const phone = camera.aspect < PHONE_MAX_ASPECT;
  const depth = BOX_DISTANCE + boxSize * (phone ? PROMO_ROOM.phoneBackGap : PROMO_ROOM.backGap);
  const captionSpan = PROMO_CAPTION.top - PROMO_CAPTION.bottom;
  const gapPx = promoGap.bottom - promoGap.top - 2 * PROMO_GAP_PX;
  const share = Math.min(PROMO_ROOM.screenHeight, Math.max(0.2, gapPx / vh / captionSpan));
  // Follow the pitched camera's ray through the middle of the gap out to the back wall.
  const rayY = (1 - (promoGap.top + promoGap.bottom) / vh) * tanHalf;
  const pitchCos = Math.cos(CAMERA_PITCH);
  const pitchSin = Math.sin(CAMERA_PITCH);
  // The camera rises a little once the way in opens, so this uses where it is now, not its home spot.
  const captionY = camera.position.y + (depth * (rayY * pitchCos + pitchSin)) / (pitchCos - rayY * pitchSin);
  // Each screen runs down to the floor, so the walls are all video with no dark band under it.
  const captionMid = (PROMO_CAPTION.top + PROMO_CAPTION.bottom) / 2;
  // On a tall phone that would make the back screen fill the view and hide the side walls, so its
  // width is capped to leave the side walls room to show.
  const maxWidth = 2 * depth * tanHalf * camera.aspect * PROMO_ROOM.backMaxWidth;
  const height = phone ? 2 * depth * tanHalf * PROMO_ROOM.phoneScreenHeight
    : Math.min(Math.max(share * 2 * depth * tanHalf, (captionY - composite.uFloorY.value) / captionMid), (maxWidth * 16) / 9);
  const bottom = phone ? composite.uFloorY.value : captionY - height * captionMid;
  const width = (height * 9) / 16;
  // On a phone the back wall hugs the phone in its film; the film keeps its size and its dark sides fall past the corners.
  const boothHalf = (width / 2) * (phone ? PROMO_ROOM.phoneBackCrop : 1);
  const viewHalfAtBox = BOX_DISTANCE * tanHalf * camera.aspect;
  // A tall phone's view is so narrow that walls reaching its edges would sit almost edge-on, so there
  // they open wider, turning the side screens toward you.
  const boothWidth = phone ? PROMO_ROOM.phoneBoothWidth : PROMO_ROOM.boothWidth;
  let splay = Math.atan2(Math.max(0, viewHalfAtBox * boothWidth - boothHalf), boxSize * (phone ? PROMO_ROOM.phoneBackGap : PROMO_ROOM.backGap));
  const floorY = composite.uFloorY.value;
  const backZ = HOME_CAMERA.z - depth;
  // On a tall phone the side screens come forward and grow, so they frame the box like a booth.
  const boxY = camera.position.y + (BOX_DISTANCE * pitchSin) / pitchCos;
  const sideScale = phone ? PROMO_ROOM.phoneSideScale : 1;
  // Centred on the box, but lifted when that would sink the screen's bottom under the floor.
  const sideMid = phone ? Math.max(boxY, bottom + (height * sideScale) / 2) : bottom + height / 2;
  // Just above the tallest screen; the top few percent of each tile is empty, so it trims that.
  let ceiling = Math.max(bottom + height, sideMid + (height * sideScale) / 2) - height * 0.03;
  if (phone) {
    // Like standing in a hallway: the walls' floor and ceiling edges run from the back corners straight
    // out to the corners of the screen, instead of flattening out partway.
    const camY = camera.position.y;
    const ray = (ndcY) => {
      const y = ndcY * tanHalf;
      return [-tanHalf * camera.aspect, y * pitchCos + pitchSin, y * pitchSin - pitchCos];
    };
    const [fx, fy, fz] = ray(-PROMO_ROOM.phoneCornerReach);
    const toFloor = (floorY - camY) / fy;
    const cornerX = HOME_CAMERA.x - boothHalf;
    splay = Math.max(0, Math.atan2(cornerX - (HOME_CAMERA.x + fx * toFloor), HOME_CAMERA.z + fz * toFloor - backZ));
    const c = Math.cos(splay);
    const s = Math.sin(splay);
    const [cx, cy, cz] = ray(PROMO_ROOM.phoneCornerReach);
    const toWall = ((cornerX - HOME_CAMERA.x) * c + (backZ - HOME_CAMERA.z) * s) / (cx * c + cz * s);
    ceiling = Math.max(ceiling, camY + cy * toWall);
  }
  promoUniforms.uRoom.value.set(HOME_CAMERA.x, backZ, boothHalf, floorY);
  promoUniforms.uWallPanel.value.set(bottom, height, width, splay);
  promoUniforms.uSideScreen.value.set(sideScale, phone ? PROMO_ROOM.phoneSideInset : 0.5, sideMid, ceiling);
  const backSlope = boothHalf / depth;
  const edgeSlope = tanHalf * camera.aspect;
  const span = edgeSlope - backSlope;
  // Where along the wall the screen starts and ends, picked as fractions of the view's width so it fills
  // the wall on screen: a point d out from the back corner sits at (boothHalf + d·sin) / (depth − d·cos).
  const fromCornerAt = (slope) => (slope * depth - boothHalf) / (Math.sin(splay) + slope * Math.cos(splay));
  if (phone) promoUniforms.uSideView.value.set(fromCornerAt(backSlope + span * PROMO_ROOM.phoneSideInset), fromCornerAt(backSlope + span * PROMO_ROOM.phoneSideEnd), 0, 1);
  else promoUniforms.uSideView.value.set(0, 0, 0, 0);
}

// The way in zooms the whole canvas around the box, so it needs to know where the box is on screen.
function followBoxForEntry() {
  entryBoxSpot.copy(body.position).project(camera);
  const origin = `${((entryBoxSpot.x * 0.5 + 0.5) * 100).toFixed(1)}% ${((0.5 - entryBoxSpot.y * 0.5) * 100).toFixed(1)}%`;
  if (origin !== followBoxForEntry.last) document.documentElement.style.setProperty('--box-origin', origin);
  followBoxForEntry.last = origin;
}

function applyOpeningLift() {
  const y = HOME_CAMERA.y + openingLift * (1 - ease(between(pourP, OPENING_EASE)));
  if (camera.position.y === y) return;
  camera.position.y = y;
  syncCamera();
}

// Let go of a two-finger stretch mid-flick and the box is tossed: it spins with the flick (harder
// the more it was stretched, like a slingshot) until friction runs it down, and stays wherever it
// stops. The spin is a quaternion on top of the posed body, so two-way spins don't wobble the way
// stacked euler angles do, and the pour's straightening (which scales the euler) never unwinds it.
const TOSS_SPIN_PER_PX = 0.014;
const TOSS_STRETCH_BONUS = 9;
const TOSS_MIN_SPEED = 250;
const TOSS_FRICTION = 0.9;
const TOSS_STOP_BELOW = 0.06;
const TOSS_MAX_SPIN = 40;
const tossQuat = new THREE.Quaternion();
const tossStep = new THREE.Quaternion();
const tossMatrix = new THREE.Matrix4();
// World-space angular velocity, radians per second.
const tossSpin = new THREE.Vector3();
const tossAxis = new THREE.Vector3();

function tossFromPinch(stamp) {
  // A finger that stopped before lifting isn't flicking.
  const velocity = (touch) => (stamp - touch.lastStamp > 0.08 ? [0, 0] : [touch.vx, touch.vy]);
  const [ax, ay] = velocity(touches[0]);
  const [bx, by] = velocity(touches[1]);
  const vx = (ax + bx) / 2;
  const vy = (ay + by) / 2;
  if (Math.hypot(vx, vy) < TOSS_MIN_SPEED || reducedMotion) return false;
  const stretch = Math.max(0, -squeeze.spring.x);
  const spinFor = (v) => THREE.MathUtils.clamp(v * TOSS_SPIN_PER_PX + Math.sign(v) * stretch * TOSS_STRETCH_BONUS * Math.min(1, Math.abs(v) / 900), -TOSS_MAX_SPIN, TOSS_MAX_SPIN);
  const wasSpinning = tossSpin.length();
  tossSpin.y += spinFor(vx);
  tossSpin.x += spinFor(vy);
  // Tossing again mid-spin adds speed, but never past the cap, so it can't be wound up forever.
  if (tossSpin.length() > TOSS_MAX_SPIN) tossSpin.setLength(TOSS_MAX_SPIN);
  // Already spinning hard: a re-toss is quieter instead of stacking another full whoosh.
  sound.whoosh(Math.min(1, Math.hypot(vx, vy) / 2000 + stretch * 0.3) * (1 - 0.7 * Math.min(1, wasSpinning / TOSS_MAX_SPIN)));
  haptic(12);
  return true;
}

// A one-finger flick off a held shape spins it the way a two-finger toss does, minus the slingshot bonus.
function flickHeldShape(touch, stamp) {
  if (reducedMotion || stamp - touch.lastStamp > 0.08 || Math.hypot(touch.vx, touch.vy) < TOSS_MIN_SPEED) return;
  tossSpin.y += touch.vx * TOSS_SPIN_PER_PX;
  tossSpin.x += touch.vy * TOSS_SPIN_PER_PX;
  if (tossSpin.length() > TOSS_MAX_SPIN) tossSpin.setLength(TOSS_MAX_SPIN);
  sound.whoosh(Math.min(1, Math.hypot(touch.vx, touch.vy) / 2000));
  haptic(12);
}

const PINCH_SQUEEZE_PER_PX = 0.012;

let shapeHeld = false;
// Earlier pinches the box keeps, newest first, each on its own axis in box space, like play-doh.
// The live pinch moves in here when the next one starts, so every pinch builds on the last.
const HELD_SLOTS = 8;
// Past this much lengthening one way it runs off a phone screen, so stretching that way stops there;
// other directions, or squashing it shorter first, still work.
const HELD_MAX_LENGTH = 3.6;
const HELD_RELEASE_RATE = 7;
const heldSqueezes = [];
let heldReleasing = false;
const holdingShape = () => shapeHeld || (heldSqueezes.length > 0 && !heldReleasing);
// How much longer the held layers have made it along one direction.
const heldLengthAlong = (axis) => heldSqueezes.reduce((n, h) => n * Math.max(0.3, 1 - h.w * h.axis.dot(axis) ** 2), 1);
const liveStretchMax = () => THREE.MathUtils.clamp(HELD_MAX_LENGTH / heldLengthAlong(squeeze.axisTarget) - 1, 0, SPREAD_MAX);
// Returns the amount moved over, so a pinch still going can carry on from it without a jump.
function bakeLiveSqueeze() {
  const w = squeeze.spring.x;
  squeeze.target -= w;
  squeeze.spring.x = 0;
  if (Math.abs(w) < 0.01) return w;
  const newest = heldSqueezes[0];
  // The same way again just lengthens (or flattens) that layer.
  if (newest && Math.abs(newest.axis.dot(squeeze.axis)) > 0.97 && Math.sign(newest.w) === Math.sign(w)) {
    newest.w = 1 - (1 - newest.w) * (1 - w);
  } else {
    heldSqueezes.unshift({ axis: squeeze.axis.clone(), w });
    // Out of slots, the oldest two fold into one; it's long settled, so the small change in shape is hard to spot.
    if (heldSqueezes.length > HELD_SLOTS) {
      const oldest = heldSqueezes.pop();
      const next = heldSqueezes[heldSqueezes.length - 1];
      next.w = THREE.MathUtils.clamp(1 - (1 - next.w) * (1 - oldest.w), 1 - HELD_MAX_LENGTH, 0.66);
    }
  }
  return w;
}
function updateHeldSqueezes(dt) {
  if (heldReleasing) {
    const keep = 1 - glide(HELD_RELEASE_RATE, dt);
    for (let i = heldSqueezes.length - 1; i >= 0; i--) {
      heldSqueezes[i].w *= keep;
      if (Math.abs(heldSqueezes[i].w) < 0.004) heldSqueezes.splice(i, 1);
    }
    if (!heldSqueezes.length) heldReleasing = false;
  }
  goo.uHeld.value.forEach((slot, i) => {
    const held = heldSqueezes[i];
    if (held) slot.set(held.axis.x, held.axis.y, held.axis.z, held.w);
    else slot.w = 0;
  });
}
// How far past its resting size the held layers reach.
const heldExtent = () => heldSqueezes.reduce((n, h) => n * (h.w < 0 ? 1 - h.w * 0.9 : (1 + 0.3 * h.w) / Math.sqrt(1 - h.w)), 1);
// The box turns exactly as far as the fingers move on each swipe event, with no momentum of its own:
// the touchpad's own coasting after the fingers lift carries it, so it feels glued to the fingers.
const SWIPE_RADIANS_PER_PX = 0.008;
// Swipes this soon after the last one stay locked to turning the box, in every direction.
const SPIN_MODE_HOLD_MS = 350;
let lastSwipeAt = -Infinity;
const swipeTurn = new THREE.Quaternion();
const swipeEuler = new THREE.Euler();
// How fast swipes are turning it, for the spin sound (radians per second), easing off once they stop.
let swipeSpinSpeed = 0;
// A fling (fingers fast, then easing off) tosses the box at the fling's speed and it coasts down
// like a phone toss; a swipe the other way slows or reverses it sooner.
const FLING_MIN_SPEED = 3;
const COUNTER_SWIPE_GAIN = 0.08;
const FLING_FRICTION = 0.3;
const SPIN_STOP_BELOW = 0.8;
const flingVel = new THREE.Vector3();
const swipeVel = new THREE.Vector3();
let spinFlung = false;
function spinFromSwipe(deltaX, deltaY = 0) {
  const at = performance.now();
  const sinceLast = at - lastSwipeAt;
  if (sinceLast > 1000) sound.whoosh(0.3);
  const dt = THREE.MathUtils.clamp(sinceLast / 1000, 0.008, 0.05);
  swipeVel.set(-deltaY * SWIPE_RADIANS_PER_PX / dt, -deltaX * SWIPE_RADIANS_PER_PX / dt, 0);
  swipeSpinSpeed = Math.max(swipeSpinSpeed, Math.hypot(deltaX, deltaY) * SWIPE_RADIANS_PER_PX * 60);
  lastSwipeAt = at;

  if (spinFlung) {
    const along = swipeVel.dot(tossSpin);
    if (along < 0) {
      tossSpin.addScaledVector(swipeVel, COUNTER_SWIPE_GAIN);
      jelly.squash.v -= Math.min(0.15, swipeVel.length() / 200);
      if (tossSpin.length() < SPIN_STOP_BELOW) stopFling();
    } else if (swipeVel.length() > tossSpin.length()) {
      tossSpin.lerp(swipeVel, 0.5);
    }
    if (tossSpin.length() > TOSS_MAX_SPIN) tossSpin.setLength(TOSS_MAX_SPIN);
    return;
  }

  if (sinceLast > 150) flingVel.set(0, 0, 0);
  swipeEuler.set(-deltaY * SWIPE_RADIANS_PER_PX, -deltaX * SWIPE_RADIANS_PER_PX, 0);
  tossQuat.premultiply(swipeTurn.setFromEuler(swipeEuler)).normalize();
  if (swipeVel.length() >= flingVel.length() * 0.8) flingVel.lerp(swipeVel, 0.6);
  // The fingers easing off after a fast swipe is the fling letting go.
  else if (flingVel.length() > FLING_MIN_SPEED && swipeVel.length() < flingVel.length() * 0.5) {
    tossSpin.copy(flingVel);
    if (tossSpin.length() > TOSS_MAX_SPIN) tossSpin.setLength(TOSS_MAX_SPIN);
    flingVel.set(0, 0, 0);
    spinFlung = true;
    // The body jiggles from the launch, so it reads as squishy rather than rigid.
    jelly.squash.v += Math.min(1, tossSpin.length() / 15) * 0.8;
  }
}
function stopFling() {
  tossSpin.set(0, 0, 0);
  spinFlung = false;
}
const spinModeOn = () => performance.now() - lastSwipeAt < SPIN_MODE_HOLD_MS;

// Pinching in squeezes, spreading stretches; the box springs back once the fingers stop.
// Each touchpad pinch (until the fingers pause) builds on the shape the last one left.
const PINCH_PAUSE_MS = 250;
let lastPinchAt = -Infinity;
function squeezeFromPinch(deltaY) {
  const at = performance.now();
  if (at - lastPinchAt > PINCH_PAUSE_MS && shapeHeld) bakeLiveSqueeze();
  lastPinchAt = at;
  heldReleasing = false;
  squeeze.target = THREE.MathUtils.clamp(squeeze.target + deltaY * PINCH_SQUEEZE_PER_PX, -liveStretchMax(), SQUEEZE_MAX * 0.9);
  if (squeeze.target <= -SPREAD_MAX * 0.95 && squeeze.spring.x < -1) bakeLiveSqueeze();
  updateSqueezeAxis();
  shapeHeld = true;
}

// A pinch (phone or touchpad) leaves the box in whatever shape it was pinched to; dragging or
// flicking it spins it in that shape, and the next tap or click springs it back into a box.
function letGoOfHeldShape() {
  if (!holdingShape()) return;
  shapeHeld = false;
  heldReleasing = true;
  retune(squeeze.spring, 'squeezeRelease');
  // Same as letting go of a phone pinch: the squish as it springs back, bigger the more it was worked.
  sound.squish(Math.min(1.6, 0.6 + Math.abs(squeeze.spring.x) + 0.3 * heldSqueezes.length));
  jelly.squash.v += Math.min(1.2, 0.3 * heldSqueezes.length);
  squeeze.target = 0;
}
let cursorX = window.innerWidth / 2;
let cursorY = window.innerHeight / 2;
window.addEventListener('pointermove', (event) => {
  cursorX = event.clientX;
  cursorY = event.clientY;
});

// Left alone, it tumbles slowly like something floating on display, so it reads as an object you
// can pick up and move. The axis drifts to a new random direction every few seconds, so it turns
// every way, not just round and round. A finger on it, a toss or the pour takes over.
const IDLE_TURN_SPEED = 0.7;
const IDLE_TURN_EASE = 1.2;
const IDLE_AXIS_DRIFT = 0.5;
const idleTurn = { speed: 0, axis: new THREE.Vector3(0, 1, 0), goal: new THREE.Vector3(0, 1, 0), nextGoalAt: 0 };
function updateIdleTurn(dt) {
  const free = !reducedMotion && boxTouchable() && sink <= 0 && pour.value < 0.005 && !fingerOnBox() && tossSpin.lengthSq() === 0 && !spinModeOn();
  // Eases in when left alone, but stops dead under a finger: still coasting, it turned the grabbed
  // spot away from the finger and the stretch snapped far too early.
  if (fingerOnBox()) idleTurn.speed = 0;
  else idleTurn.speed += ((free ? IDLE_TURN_SPEED : 0) - idleTurn.speed) * Math.min(1, dt * IDLE_TURN_EASE);
  if (idleTurn.speed < 1e-4) return;
  const now = goo.uTime.value;
  if (now >= idleTurn.nextGoalAt) {
    idleTurn.goal.randomDirection();
    // Never swing straight through the opposite axis, which would pass through zero on the way.
    if (idleTurn.goal.dot(idleTurn.axis) < 0) idleTurn.goal.negate();
    idleTurn.nextGoalAt = now + randomBetween(3, 6);
  }
  idleTurn.axis.lerp(idleTurn.goal, Math.min(1, dt * IDLE_AXIS_DRIFT)).normalize();
  tossStep.setFromAxisAngle(idleTurn.axis, idleTurn.speed * dt);
  tossQuat.premultiply(tossStep).normalize();
}

function updateToss(dt) {
  const speed = tossSpin.length();
  if (speed === 0) {
    spinFlung = false;
    return;
  }
  tossAxis.copy(tossSpin).divideScalar(speed);
  tossStep.setFromAxisAngle(tossAxis, speed * dt);
  tossQuat.premultiply(tossStep).normalize();
  // A touchpad fling is heavier than a phone toss: it coasts much longer.
  tossSpin.multiplyScalar(Math.exp(-(spinFlung ? FLING_FRICTION : TOSS_FRICTION) * dt));
  if (tossSpin.length() < TOSS_STOP_BELOW) tossSpin.set(0, 0, 0);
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
  promoWanted = false;
  promo.pause();
}
// The hum carries on past the box so the page never goes dead quiet, just a little softer.
const AURA_PAST_BOX = 0.75;
const AURA_UNDER_HTML = 0.55;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sound.aura(0, 0);
    stop();
  } else {
    start();
    if (pausedBy.size > 0) sound.aura(AURA_UNDER_HTML, 0);
  }
});

// --- The rest of the site, the chat, context loss and booking: the message never depends on WebGL.
const plain = document.getElementById('point');
// What's under Jack: the floating points (ideas.js), or the old pamphlet page with ?pamphlet.
const below = params.has('pamphlet') ? plain : document.getElementById('ideas');
let cardStretchHeard = 0;
const ideas = below === plain ? null : createIdeas(below, {
  onTap: (index, popped) => {
    if (popped) sound.squish(0.7);
    sound.cardNote(index);
  },
  onFling: () => sound.whoosh(0.5),
  onBump: (strength, index) => sound.cardBump(strength, index),
  onSwell: () => sound.stretch(0.5),
  // stretch() is a one-shot creak, so it only sounds as the pinch grows another step.
  onStretch: (level) => {
    if (level === 0) cardStretchHeard = 0;
    else if (level - cardStretchHeard > 0.2) {
      cardStretchHeard = level;
      sound.stretch(level);
    }
  },
  onSnap: (strength) => sound.snap(0.35 + 0.4 * strength),
  onCleared: () => sound.messageIn(),
  onReturn: () => sound.squish(0.5),
});
// Full-screen HTML on top (the site, the chat) pauses the 3D, which nobody can see then.
const pausedBy = new Set();
let contextLost = false;

function pause(reason) {
  pausedBy.add(reason);
  // The frame loop stops here, so the looping voices would hold whatever level they had.
  sound.silence();
  sound.aura(AURA_UNDER_HTML, 0);
  stop();
}
function resume(reason) {
  pausedBy.delete(reason);
  start();
}

function openPlain() {
  if (below.classList.contains('open')) return;
  window.bcTrack('site_reached');
  below.scrollTop = 0;
  below.classList.add('open');
  ideas?.start();
  document.body.classList.toggle('below-ideas', Boolean(ideas));
  document.body.classList.add('plain');
  // The room's cards would otherwise float over the site; they come back with Jack when it closes.
  if (CHAT_ROOM && roomChatOpen) {
    chat.close();
    roomChatOpen = false;
  }
  pause('plain');
}
function closePlain() {
  if (contextLost) return;
  below.classList.remove('open');
  ideas?.stop();
  document.body.classList.remove('plain');
  pour.target = 1;
  pour.value = 1;
  resume('plain');
}
for (const button of below.querySelectorAll('[data-back]')) button.addEventListener('click', closePlain);

// Opened from Jack's website button, closing the corner goes back to the chat rather than the site.
let cornerFromChat = false;
// Where the story was when the pinned link opened the corner, so Back returns there (the landing,
// say) instead of jumping ahead to Jack.
let cornerReturnPour = null;

// The corner opens over the floating cards; the cards rest underneath while it's up.
const corner = createCorner(document.getElementById('corner'), {
  onOpen: () => {
    if (!below.classList.contains('open')) openPlain();
    ideas?.stop();
    sound.squish(0.45);
  },
  onClose: () => {
    if (cornerFromChat) {
      cornerFromChat = false;
      closePlain();
      if (cornerReturnPour !== null) {
        pour.target = cornerReturnPour;
        pour.value = cornerReturnPour;
        cornerReturnPour = null;
      }
    } else if (below.classList.contains('open')) ideas?.start();
    sound.whoosh(0.35);
  },
  sounds: {
    block: (index) => sound.cardNote(index),
    jack: () => sound.squish(0.6),
  },
});

document.addEventListener('chat:rest', () => openPlain());
document.addEventListener('chat:back', () => {
  if (atJack() && !pour.playing) play(-1);
});
document.addEventListener('chat:corner', () => {
  cornerFromChat = !below.classList.contains('open');
  corner.open();
});
// The pinned corner link: Back returns to wherever it was tapped, the landing or the chat. Capture
// runs before corner.js opens the corner (which opens the site underneath).
document.addEventListener('click', (event) => {
  if (!event.target.closest('#else-link') || below.classList.contains('open')) return;
  cornerFromChat = true;
  cornerReturnPour = pour.value;
}, true);

// Pulling down at the top of the site goes back to Jack, like scrolling up past the page's start.
const PULL_BACK_PIXELS = 90;
let pullBack = 0;
let pullStartY = null;
below.addEventListener('wheel', (event) => {
  if (below.scrollTop > 0 || event.deltaY >= 0) {
    pullBack = 0;
    return;
  }
  pullBack -= event.deltaY;
  if (pullBack > PULL_BACK_PIXELS * 2) {
    pullBack = 0;
    closePlain();
  }
}, { passive: true });
// On the floating area the whole page follows the finger down a little while pulling, so it's clear
// the pull is doing something (cards cover most of the open space, so the pull is easy to miss).
const PULL_FOLLOW = 0.45;
function setPullOffset(pixels) {
  if (!ideas) return;
  below.style.transition = pixels ? 'none' : '';
  below.style.transform = pixels ? `translateY(${pixels}px)` : '';
}
below.addEventListener('touchstart', (event) => {
  pullStartY = below.scrollTop <= 0 ? event.touches[0].clientY : null;
}, { passive: true });
below.addEventListener('touchmove', (event) => {
  if (pullStartY === null) return;
  const pulled = event.touches[0].clientY - pullStartY;
  setPullOffset(Math.max(0, pulled) * PULL_FOLLOW);
  if (pulled > PULL_BACK_PIXELS) {
    pullStartY = null;
    setPullOffset(0);
    closePlain();
  }
}, { passive: true });
below.addEventListener('touchend', () => {
  pullStartY = null;
  setPullOffset(0);
}, { passive: true });

const chat = createChat({
  onOpen: () => !CHAT_ROOM && pause('chat'),
  onClose: () => !CHAT_ROOM && resume('chat'),
  room: CHAT_ROOM,
  sounds: {
    messageIn: () => sound.messageIn(),
    messageOut: () => sound.messageOut(),
    roomEnter: () => sound.roomEnter(),
    thinking: (on) => sound.thinking(on),
  },
});
let roomChatOpen = false;
// Jack follows the conversation: a glance down at what you sent, a thinking pose while he
// writes back, and his eyes back on you with a nod when his reply lands.
const GLANCE_AT_BUBBLE_SECONDS = 1.1;
document.addEventListener('chat:message', (event) => {
  if (!CHAT_ROOM || !jackAlive) return;
  const { from, element } = event.detail;
  if (from === 'jack') {
    jack.acknowledge(elapsed);
  } else if (element) {
    const box = element.getBoundingClientRect();
    jack.glanceAtScreen(
      ((box.left + box.width / 2) / window.innerWidth) * 2 - 1,
      1 - ((box.top + box.height / 2) / window.innerHeight) * 2,
      GLANCE_AT_BUBBLE_SECONDS,
    );
  }
});
document.addEventListener('chat:thinking', (event) => {
  if (CHAT_ROOM) jack.setThinking(jackAlive && Boolean(event.detail.on));
});
for (const button of meet.querySelectorAll('[data-answer]')) {
  button.addEventListener('click', () => chat.open(button.dataset.answer || null));
}
document.getElementById('talk').addEventListener('click', () => chat.open());
for (const button of plain.querySelectorAll('[data-talk]')) button.addEventListener('click', () => chat.open());

// Jump links scroll inside the site sheet (it's its own scroller) and track the section in view;
// each block also gets "in" the first time it shows, which fills the math bars.
const jumpStrip = plain.querySelector('.jump');
const jumpLinks = [...plain.querySelectorAll('[data-jump]')];
for (const link of jumpLinks) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    plain.querySelector(link.getAttribute('href'))?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  });
}
const currentWatcher = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    for (const link of jumpLinks) {
      const isCurrent = link.getAttribute('href') === `#${entry.target.id}`;
      link.classList.toggle('current', isCurrent);
      // On phones the strip scrolls sideways; keep the current tab in view.
      if (isCurrent && jumpStrip.scrollWidth > jumpStrip.clientWidth) {
        jumpStrip.scrollTo({ left: link.offsetLeft - (jumpStrip.clientWidth - link.offsetWidth) / 2, behavior: reducedMotion ? 'auto' : 'smooth' });
      }
    }
  }
}, { root: plain, rootMargin: '-35% 0px -55% 0px' });
const arrivalWatcher = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) entry.target.classList.add('in');
  }
}, { root: plain, rootMargin: '0px 0px -25% 0px' });
for (const block of plain.querySelectorAll('.block')) {
  currentWatcher.observe(block);
  arrivalWatcher.observe(block);
}

// Rotators (the jobs A to E, the math comparisons): one slide at a time on a loop while on
// screen. A tap on a tab jumps there and holds a beat longer so it can be read.
const ROTATE_MS = 3600;
const HOLD_AFTER_TAP_MS = 7000;
for (const rotator of reducedMotion ? [] : plain.querySelectorAll('[data-rotator]')) {
  const tabs = [...rotator.querySelectorAll('[role="tab"]')];
  const slides = [...rotator.querySelectorAll('.slide')];
  let shown = 0;
  let timer = 0;
  let onScreen = false;
  let held = false;
  rotator.style.setProperty('--plate-ms', `${ROTATE_MS}ms`);

  const show = (index) => {
    slides[shown].classList.remove('on');
    slides[shown].classList.add('off');
    setTimeout((previous) => slides[previous].classList.remove('off'), 550, shown);
    shown = (index + slides.length) % slides.length;
    slides[shown].classList.add('on');
    tabs.forEach((tab, i) => tab.setAttribute('aria-selected', String(i === shown)));
  };
  const restartProgress = (playing) => {
    rotator.classList.remove('playing');
    void rotator.offsetWidth;
    rotator.classList.toggle('playing', playing);
  };
  const schedule = (delay = ROTATE_MS) => {
    clearTimeout(timer);
    const playing = onScreen && !held;
    restartProgress(playing);
    if (!onScreen) return;
    timer = setTimeout(() => {
      held = false;
      show(shown + 1);
      schedule();
    }, delay);
  };

  tabs.forEach((tab, i) => tab.addEventListener('click', () => {
    show(i);
    held = true;
    schedule(HOLD_AFTER_TAP_MS);
  }));
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    schedule();
  }, { root: plain, threshold: 0.6 }).observe(rotator);
}

// The top bar shows the time in SF, so "works nights" is true at a glance after hours.
const sfClock = plain.querySelector('[data-sf-time]');
const sfTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });
const tickSfClock = () => { sfClock.textContent = `SF ${sfTime.format(new Date())}`; };
tickSfClock();
setInterval(tickSfClock, 30000);
// Coming back from the corner page lands on the site, not the box.
if (location.hash === '#point') openPlain();
if (location.hash === '#corner') corner.open();
cue.addEventListener('click', () => (atJack() ? openPlain() : play(1)));

// iOS can lose the context under memory pressure and may never give it back, so don't wait:
// show the poster and the plain site instead.
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  stop();
  document.getElementById('poster').hidden = false;
  document.body.classList.add('lost');
  openPlain();
  contextLost = true;
});

// Calendly posts this to the parent page when someone books through its JS embed.
window.addEventListener('message', (event) => {
  if (event.origin === 'https://calendly.com' && event.data?.event === 'calendly.event_scheduled') window.bcTrack('call_booked');
});

start();

if (startWithJack) {
  jack.load().then(() => {
    loadJack();
    pour.target = 1;
    pour.value = 1;
  });
} else {
  // Jack loads once the box is up and the page is quiet, not on the first touch: parsing him
  // mid-touch hitched the goo and knocked the adaptive resolution down a step.
  const PRELOAD_DELAY_MS = 1500;
  setTimeout(() => {
    const whenIdle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 0));
    whenIdle(loadJack);
  }, PRELOAD_DELAY_MS);
}
