import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createSpring, stepSpring } from './springs.js';

// Jack's own product-shot studio, authored in camera space (+Z points back at the viewer) and
// turned to face the camera via scene.environmentRotation. Everything behind the camera stays
// black so the face mirrors darkness, not a grey wash; the light lives in a few crisp strips.

export const jackStudioFragment = /* glsl */ `
varying vec2 vNdc;
float softbox(vec3 dir, vec3 center, vec2 halfSize, float softness) {
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), center));
  vec3 up = cross(center, right);
  float facing = dot(dir, center);
  if (facing <= 0.0) return 0.0;
  vec2 q = vec2(dot(dir, right), dot(dir, up)) / facing;
  vec2 edge = smoothstep(halfSize + softness, halfSize - softness, abs(q));
  return edge.x * edge.y;
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float phi = (uv.x - 0.5) * 6.2831853;
  float theta = (uv.y - 0.5) * 3.1415927;
  vec3 dir = vec3(cos(theta) * cos(phi), sin(theta), cos(theta) * sin(phi));
  vec3 col = vec3(0.0);
  // Tall key strip, front-left: one long highlight down the side of the body.
  col += vec3(1.0, 0.93, 0.85) * 4.0 * softbox(dir, normalize(vec3(-0.88, 0.1, 0.48)), vec2(0.09, 1.1), 0.05);
  // Soft overhead box, tipped back so it lands on the crown and shoulders, not the muzzle.
  col += vec3(1.0, 0.97, 0.94) * 1.8 * softbox(dir, normalize(vec3(0.05, 0.92, -0.25)), vec2(0.5, 0.25), 0.18);
  // Rim strips behind him on both sides trace the silhouette against the void.
  col += vec3(0.86, 0.92, 1.0) * 3.0 * softbox(dir, normalize(vec3(0.9, 0.15, -0.45)), vec2(0.14, 1.2), 0.08);
  col += vec3(1.0, 0.9, 0.8) * 1.8 * softbox(dir, normalize(vec3(-0.9, 0.2, -0.4)), vec2(0.1, 1.2), 0.08);
  // A small pin light up-right of the camera: the catchlight in each eye.
  col += vec3(1.0) * 10.0 * softbox(dir, normalize(vec3(0.25, 0.3, 0.92)), vec2(0.05, 0.04), 0.02);
  // Faint top dome so the back of the head and ears never vanish.
  col += vec3(0.9, 0.93, 1.0) * 0.25 * smoothstep(0.55, 1.0, dir.y);
  gl_FragColor = vec4(col, 1.0);
}
`;

const DRACO_PATH = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
// Model-space point between the eyes; surface motion fades out around it so the face stays calm.
const FACE_CENTER = '-0.033, 0.255, 0.05';
const LOOPING_CLIPS = new Set(['idle', 'typing', 'phone']);
const IDLE_SHOTS = ['earTwitch', 'lookLeft', 'lookRight', 'tailFlick', 'wiggle'];
// Jelly body, like the box: a volume-keeping squash plus a lean, both underdamped so they wobble.
const BREATH_SECONDS = 3.4;
const BREATH_SQUASH = 0.018;
const POKE_SQUASH_KICK = 2.6;
const POKE_LEAN_KICK = 3.2;
// A tap: a dent and ripple in the skin plus a fast, many-wobble jiggle of his top over his feet.
const TAP_RIPPLE = 0.016;
const TAP_JIGGLE_KICK = 1.1;
// Pulling him with a finger draws him out like goo: everything near the grabbed spot slides toward
// the finger, fading with distance, so a long drag pulls him into a strand. Applied in world space to
// every part (body, eyes, whiskers) so nothing is left behind. Model units (he's ~0.38 tall), easing
// off toward PULL_MAX so a long drag can't tear him.
const PULL_MAX = 0.24;
const PULL_MAX_DOWN = 0.1;
const PULL_MAX_LEFT = 0.12;
const PULL_MAX_RIGHT = 0.07;
const PULL_RADIUS_MIN = 0.075;
// The falloff has to stay longer than the pull itself, or the stretched skin folds over.
const PULL_RADIUS_PER_LENGTH = 0.95;
const PULL_LEAN_SHARE = 0.15;
// Held still, he purrs: eyes squint shut-ish and his body swells softly with each purr breath. (A
// real purr's ~25 Hz buzz beats against the screen's 60 fps and reads as jitter, so it's slowed.)
const PURR_SQUINT = 0.6;
const PURR_HUM = 0.012;
const PURR_HZ = 1.7;
const HEAD_LAG_LEAN = 1.2;
// Popping up out of the blob: he starts squashed to this share of his height and springs up past
// full height before settling. The ear twitch and tail flick come once he's up.
const POP_START = 0.35;
const POP_KICK = 0;
const POP_FOLLOW_UP_SECONDS = 0.55;
// The eyes' usual warmth, and how bright they flare when the ember lights them, fading back.
const EYE_GLOW = 0.6;
const EYE_IGNITE_PEAK = 4;
const EYE_IGNITE_FADE = 2.2;
// In conversation: how long he holds your eye before an occasional glance away, the thinking pose
// (eyes up and aside, head tilted), the glow the eyes breathe up to while he thinks, and the nod.
const PRESENT_HOLD_SECONDS = [2.5, 6];
const PRESENT_GLANCE_CHANCE = 0.3;
const THINK_YAW = 0.22;
const THINK_PITCH = -0.16;
const THINK_TILT = 0.12;
const THINK_GLOW = 0.45;
const NOD_KICK = 1.4;
const TAIL_BONES = ['tail_02', 'tail_03', 'tail_04', 'tail_05'];
const PROP_NAMES = ['hardhat', 'scrubscap', 'headset', 'whiteboard'];
const HEADSET_SHELL = 0x4a4e57;
const PROP_BONES = { hardhat: 'head', scrubscap: 'head', headset: 'head', whiteboard: 'spine_03' };
// Look-at, in model units and radians. The finger is aimed at as if it were LOOK_DISTANCE in
// front of his face, which keeps the turn modest even for a tap at the screen edge.
const LOOK_DISTANCE = 0.35;
const LOOK_MAX_YAW = THREE.MathUtils.degToRad(40);
const LOOK_MAX_PITCH_DOWN = THREE.MathUtils.degToRad(25);
const LOOK_MAX_PITCH_UP = THREE.MathUtils.degToRad(15);
const EYE_MAX = THREE.MathUtils.degToRad(10);
const HEAD_DELAY = 0.15;
const HOP_REACH = 0.25;
// Model units of puddle rim that fade into the contact shadow.
const PUDDLE_EDGE_FADE = 0.05;
const UP_AXIS = new THREE.Vector3(0, 1, 0);
// Fast springs blow up with one big explicit step at 30fps, so they're stepped in slices.
const SPRING_SLICE = 1 / 120;

const gooLifeVertexHead = /* glsl */ `
uniform float uTime;
uniform float uSurfaceMotion;
varying vec3 vModelPos;
float faceCalm(vec3 p) { return smoothstep(0.05, 0.11, distance(p, vec3(${FACE_CENTER}))); }
float gooRoll(vec3 p) {
  return sin(p.y * 26.0 - uTime * 1.1 + p.x * 14.0) * sin(p.z * 22.0 + uTime * 0.8) * 0.6
       + sin(p.x * 41.0 + uTime * 1.6) * sin(p.y * 37.0 - uTime * 1.3) * 0.4;
}
`;

const gooLifeFragmentHead = /* glsl */ `
uniform float uTime;
uniform float uNormalMotion;
varying vec3 vModelPos;
`;

// Same idea as the box's rolling skin, but calm: slow normal ripples so highlights drift like liquid.
const gooLifeNormal = /* glsl */ `
#include <normal_fragment_maps>
float calm = smoothstep(0.05, 0.11, distance(vModelPos, vec3(${FACE_CENTER})));
vec3 ripple = vec3(sin(vModelPos.y * 34.0 + uTime * 1.2 + vModelPos.z * 9.0),
                   sin(vModelPos.x * 29.0 - uTime * 0.9),
                   sin(vModelPos.z * 31.0 + uTime * 1.05 + vModelPos.y * 7.0));
normal = normalize(normal + ripple * uNormalMotion * calm);
`;

// Jack, the goo cat, plus the sheath of goo he rises inside. The caller adds `root` to its scene;
// `environment` is the studio reflection map his gloss is tuned for.
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export function createJack(renderer, envTexture) {
  const eyeMaterials = [];
  const pmrem = new THREE.PMREMGenerator(renderer);
  envTexture.mapping = THREE.EquirectangularReflectionMapping;
  const environment = pmrem.fromEquirectangular(envTexture).texture;
  pmrem.dispose();

  let camera = null;
  const root = new THREE.Group();
  const turn = new THREE.Group();
  root.add(turn);

  const time = { value: 0 };
  const sheathUniforms = {
    uTime: time,
    uLevel: { value: 0 },
    uInflate: { value: 0.012 },
    uDripLength: { value: 0 },
    uNormalMotion: { value: 0.22 },
  };

  const sheathMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x020203, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2,
  });
  sheathMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sheathUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
uniform float uLevel;
uniform float uInflate;
uniform float uDripLength;
varying vec3 vModelPos;
float dripBand(float angle, float at, float width) {
  float d = abs(mod(angle - at + 3.14159, 6.28318) - 3.14159);
  return exp(-(d * d) / (width * width));
}`)
      // Inflate the cat's own shape, then fold everything above the goo level into a rolling domed
      // meniscus, so the sheath is always closed and never shows a cut. Drips hang below the level
      // and bead at their tips.
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float angle = atan(position.z, position.x);
float drips = dripBand(angle, 0.6, 0.16) + dripBand(angle, -1.9, 0.13) + dripBand(angle, 2.5, 0.2) + dripBand(angle, -0.4, 0.11);
float wave = (0.012 * sin(angle * 3.0 + uTime * 1.7) + 0.007 * sin(angle * 5.0 - uTime * 2.3)) * smoothstep(0.0, 0.03, uLevel);
// Near the floor the drips and wave fade out, so nothing folds below the pool.
float level = max(uLevel + wave - drips * uDripLength * smoothstep(0.0, 0.08, uLevel), 0.003);
float toTip = position.y - level;
float bead = drips * exp(-(toTip * toTip) / 0.00015) * uDripLength * 0.25;
float wobble = sin(position.y * 38.0 - uTime * 2.6 + position.x * 20.0) * sin(position.z * 31.0 + uTime * 1.9);
vec3 sheathPos = position + objectNormal * (uInflate * (1.0 + 0.35 * wobble) + drips * uDripLength * 0.1 + bead);
const float lidSoftness = 0.02;
float over = sheathPos.y - level;
float lid = clamp(0.5 + 0.5 * over / lidSoftness, 0.0, 1.0);
float mound = smoothstep(0.0, 0.09, over);
float dome = 0.026 * (1.0 + 0.35 * sin(uTime * 3.1 + angle * 2.0)) * smoothstep(0.0, 0.04, uLevel);
sheathPos.y = mix(sheathPos.y, level + dome * mound, lid) - lidSoftness * lid * (1.0 - lid);
// Folded parts that were wider than the body at the level (the head over the neck) are drawn in
// toward the middle, so the meniscus stays inside the body instead of a flat disc sticking out.
vec2 fromAxis = sheathPos.xz - vec2(-0.015, 0.0);
sheathPos.xz = vec2(-0.015, 0.0) + fromAxis * mix(1.0, 0.45, lid * mound);
vec3 radial = normalize(vec3(position.x, 0.0, position.z) + 1e-5);
objectNormal = normalize(mix(objectNormal, normalize(vec3(0.0, 1.0, 0.0) + radial * (1.0 - mound) * 0.9), lid));
vModelPos = position;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = sheathPos;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${gooLifeFragmentHead}`)
      .replace('#include <normal_fragment_maps>', gooLifeNormal);
  };

  // A poke: the skin dents where the finger landed and a ripple runs out across him (uPoke: model
  // point + start time), while the top of him wobbles over his feet like jelly (uJiggle, model units).
  const pullUniforms = { uPullAnchor: { value: new THREE.Vector3() }, uPullVec: { value: new THREE.Vector3() }, uPullRadius: { value: 1 } };
  // After skinning, in world space, so every part of him (each with its own local space) moves alike.
  function addPull(mesh) {
    const material = mesh.material;
    // Both eyes share one material; hooking it twice would declare everything twice and break it.
    if (material.userData.pulled) return;
    material.userData.pulled = true;
    const previous = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, pullUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
uniform vec3 uPullAnchor;
uniform vec3 uPullVec;
uniform float uPullRadius;`)
        .replace('#include <project_vertex>', `vec4 pullWorld = modelMatrix * vec4(transformed, 1.0);
vec3 pullFrom = pullWorld.xyz - uPullAnchor;
pullWorld.xyz += uPullVec * exp(-dot(pullFrom, pullFrom) / (uPullRadius * uPullRadius));
transformed = (inverse(modelMatrix) * pullWorld).xyz;
#include <project_vertex>`);
    };
    // Each part keeps its own program; without this, materials alike in type could share one.
    material.customProgramCacheKey = () => `jack-pull-${material.uuid}-${previousKey()}`;
  }

  const bodyUniforms = {
    uTime: time, uSurfaceMotion: { value: 0.0025 }, uNormalMotion: { value: 0.03 },
    uPoke: { value: new THREE.Vector4(0, 0, 0, -100) }, uPokeAmp: { value: 0 }, uJiggle: { value: new THREE.Vector2() },
  };
  function addBodyLife(material) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, bodyUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${gooLifeVertexHead}
uniform vec4 uPoke;
uniform float uPokeAmp;
uniform vec2 uJiggle;
varying vec3 vPokeBend;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vModelPos = position;
transformed += objectNormal * gooRoll(position) * uSurfaceMotion * faceCalm(position);
float pokeAge = max(uTime - uPoke.w, 0.0);
vec3 pokeOffset = position - uPoke.xyz;
float pokeDist = length(pokeOffset);
float pokeFade = uPokeAmp * exp(-pokeAge * 2.6);
// The ripple front spreads out from the finger; the dent itself springs back faster.
float pokeFront = smoothstep(0.0, 0.03, pokeAge * 0.55 + 0.02 - pokeDist);
float pokePhase = pokeDist * 60.0 - pokeAge * 22.0;
float pokeReach = exp(-pokeDist * 7.0) * pokeFront;
float pokeDent = exp(-pokeDist * pokeDist / 0.0016) * exp(-pokeAge * 5.0);
transformed += objectNormal * pokeFade * (0.4 * sin(pokePhase) * pokeReach - pokeDent);
// Normals bend with the slope so the ripple runs through his reflections, which is what reads on gloss.
float pokeSlope = pokeFade * (24.0 * cos(pokePhase) * pokeReach + pokeDent * 2.0 * pokeDist / 0.0016);
vPokeBend = normalMatrix * (pokeOffset / max(pokeDist, 1e-4) * pokeSlope);
transformed.xz += uJiggle * pow(clamp(position.y / 0.38, 0.0, 1.0), 1.5);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${gooLifeFragmentHead}\nvarying vec3 vPokeBend;`)
        .replace('#include <normal_fragment_maps>', `${gooLifeNormal}\nnormal = normalize(normal + vPokeBend);`);
    };
  }

  // The pool he rises from: a low lens of the same goo that thins to nothing at its edge, so the rim
  // meets the floor softly instead of standing up like a coaster. Scaled per beat by setPuddle.
  const puddleWobble = { value: 1 };
  const puddleEdgeFade = { value: 0.5 };
  const puddleMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x020203, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.2,
  });
  puddleMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uWobble = puddleWobble;
    shader.uniforms.uEdgeFade = puddleEdgeFade;
    shader.uniforms.uNormalMotion = { value: 0.3 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWobble;\nvarying vec3 vModelPos;\nvarying float vFromCentre;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFromCentre = length(position.xz);
float rim = atan(position.z, position.x);
transformed.xz *= 1.0 + uWobble * (0.035 * sin(rim * 3.0 + uTime * 1.3) + 0.02 * sin(rim * 5.0 - uTime * 1.9));
vModelPos = transformed * vec3(0.2, 0.02, 0.2);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uEdgeFade;\nvarying float vFromCentre;\n${gooLifeFragmentHead}`)
      .replace('#include <normal_fragment_maps>', gooLifeNormal)
      // Grazing reflections light up a flat rim like a plate's; fading the edge to black lets it
      // sink into the contact shadow instead.
      .replace('#include <opaque_fragment>', `outgoingLight *= 1.0 - 0.92 * smoothstep(uEdgeFade, 1.0, vFromCentre);
#include <opaque_fragment>`);
  };
  const puddleProfile = [];
  const PUDDLE_STEPS = 24;
  for (let i = 0; i <= PUDDLE_STEPS; i++) {
    const r = 1 - i / PUDDLE_STEPS;
    puddleProfile.push(new THREE.Vector2(r, (1 - r * r) ** 1.2));
  }
  const puddle = new THREE.Mesh(new THREE.LatheGeometry(puddleProfile, 128), puddleMaterial);
  puddle.position.set(-0.005, 0, -0.008);
  puddle.visible = false;
  // Separate from root so the puddle stays put when he hops away.
  const pool = new THREE.Group();
  pool.add(puddle);

  // Contact shadow: a radial-gradient disc on the floor: solid under his base, falling off softly
  // past it. On root so it follows his hops; drawn before him and the puddle.
  const contactShadowMaterial = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float r = length(vUv);
  gl_FragColor = vec4(0.0, 0.0, 0.0, uOpacity * pow(1.0 - smoothstep(0.45, 1.0, r), 1.5));
}`,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), contactShadowMaterial);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(-0.005, 0.0005, -0.008);
  contactShadow.renderOrder = -1;
  contactShadow.visible = false;
  root.add(contactShadow);

  const jackParts = new THREE.Group();
  let sheath = null;
  let skinned = null;
  let model = null;
  let mixer = null;
  const meshes = [];
  const bones = {};
  const restPose = [];
  const rootRest = new THREE.Vector3();
  const actions = {};
  const props = {};
  let boardSurface = null;
  const draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  let readyPromise = null;
  let propsPromise = null;

  function prepare(gltf) {
    model = gltf.scene;
    model.traverse((node) => {
      if (node.isBone) {
        bones[node.name] = node;
        restPose.push({ bone: node, position: node.position.clone(), quaternion: node.quaternion.clone(), scale: node.scale.clone() });
      }
      if (!node.isMesh) return;
      meshes.push(node);
      const material = node.material;
      if (node.name.startsWith('jack_cornea')) {
        // A thin glossy shell instead of real transmission, which would cost an extra scene pass.
        node.material = new THREE.MeshPhysicalMaterial({
          color: 0x000000, roughness: 0.02, envMapIntensity: 1.4, transparent: true, depthWrite: false,
          // Additive: only the reflections land on the eye, so it reads wet without greying the amber.
          blending: THREE.AdditiveBlending,
        });
      } else if (node.name.startsWith('jack_eye')) {
        // A little warmth from within so the amber reads in the dark, without glowing.
        material.emissive.set(0xffffff);
        material.emissiveMap = material.map;
        material.emissiveIntensity = EYE_GLOW;
        material.roughness = 0.5;
        eyeMaterials.push(material);
      } else if (node.isSkinnedMesh) {
        skinned = node;
        // Bounds come from the rest pose; clips stay close to it, but culling would clip the hop.
        node.frustumCulled = false;
        // A slightly soft base under a crisp clearcoat: clean strip highlights with a gentle bloom.
        material.roughness = 0.16;
        material.specularIntensity = 0.35;
        material.clearcoat = 1;
        material.clearcoatRoughness = 0.03;
        material.envMapIntensity = 1;
        addBodyLife(material);
        // An unskinned copy of the body is the sheath: it always shows the rest pose, and the
        // mixer only starts once the sheath has drained away.
        sheath = new THREE.Mesh(node.geometry, sheathMaterial);
        sheath.visible = false;
      }
    });
    for (const mesh of meshes) addPull(mesh);
    rootRest.copy(bones.root.position);
    mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) {
      const action = mixer.clipAction(clip);
      if (!LOOPING_CLIPS.has(clip.name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      actions[clip.name] = action;
    }
    mixer.addEventListener('finished', onClipFinished);
    jackParts.add(model);
    turn.add(jackParts);
    if (sheath) turn.add(sheath);
  }

  // Props are modelled in Jack's space. The bone's inverse bind matrix maps that space into the
  // bone's own, so the prop sits right whatever pose the mixer is in when it arrives.
  function attachProp(name, propScene) {
    const bone = bones[PROP_BONES[name]];
    const inverseBind = skinned.skeleton.boneInverses[skinned.skeleton.bones.indexOf(bone)];
    inverseBind.decompose(propScene.position, propScene.quaternion, propScene.scale);
    propScene.visible = false;
    propScene.traverse((node) => {
      if (!node.isMesh) return;
      if (node.name === 'whiteboard_surface') boardSurface = node;
      // The authored near-black plastic vanishes against a black cat; graphite keeps it readable.
      if (node.material.name === 'jack_headset_plastic') node.material.color.set(HEADSET_SHELL);
      // glTF sheen arrives white and frosts the cap like plastic; cloth wants a matte, same-hue sheen.
      if (node.material.name === 'jack_scrubs_teal') {
        Object.assign(node.material, { roughness: 1, envMapIntensity: 0.35, specularIntensity: 0.15, sheen: 0.5, sheenRoughness: 0.8 });
        node.material.sheenColor?.set(0x2f8080);
      }
    });
    bone.add(propScene);
    props[name] = propScene;
  }

  // --- Life layer: baked clips with crossfades, then procedural bones on top after mixer.update.
  const life = {
    on: false,
    base: 'idle',
    current: null,
    queued: null,
    nextIdleShotAt: Infinity,
    lastIdleShot: '',
    tailStart: -1,
    hop: null,
    settledWaiters: [],
  };
  const blink = { start: -1, nextAt: 3, duration: 0.18, double: false };
  const gaze = {
    yaw: 0, pitch: 0,
    headYaw: 0, headPitch: 0, headChangeAt: -1,
    attentionUntil: -1, nextWanderAt: 0, dartYaw: 0, dartPitch: 0, nextDartAt: 0,
    pendingNdc: new THREE.Vector2(), pending: false, holdSeconds: 0,
  };
  const eyeYawSpring = createSpring(0.12, 1);
  const eyePitchSpring = createSpring(0.12, 1);
  const headYawSpring = createSpring(0.55, 0.85);
  const headPitchSpring = createSpring(0.55, 0.85);
  const lookWeight = createSpring(0.8, 1);
  const tiltSpring = createSpring(0.9, 0.9);
  const nodSpring = createSpring(0.5, 0.45);
  const thinkGlow = createSpring(1.2, 1);
  const turnSpring = createSpring(1.1, 0.9);
  const jellySquash = createSpring(0.42, 0.28);
  const jellyLeanZ = createSpring(0.5, 0.3);
  const jellyLeanX = createSpring(0.5, 0.3);
  let lastHeadYaw = 0;
  let popFollowUpAt = Infinity;
  // Low damping on purpose: jelly keeps wobbling for a while after a poke.
  const tapJiggleX = createSpring(0.2, 0.1);
  const tapJiggleZ = createSpring(0.24, 0.12);
  const pokeLocal = new THREE.Vector3();
  const pull = { active: false, target: new THREE.Vector3(), lean: 0, anchor: new THREE.Vector3(), offset: new THREE.Vector3(), strain: 0 };
  const purr = createSpring(0.35, 1);
  let purrGoal = 0;
  const pullRight = new THREE.Vector3();
  const pullUp = new THREE.Vector3();
  // Underdamped so the stretched spot wobbles home when it's let go.
  const pullSprings = [createSpring(0.3, 0.3), createSpring(0.3, 0.3), createSpring(0.3, 0.3)];
  let eyesLitAt = -1;
  let present = false;
  let thinking = false;
  let tiltGoal = 0;
  // Scrolling back: 0 standing, 1 squashed flat into the blob he came out of.
  let sinkGoal = 0;
  const sinkSpring = createSpring(0.08, 1);
  const lookQuat = new THREE.Quaternion();
  const lookEuler = new THREE.Euler();
  const headWorld = new THREE.Vector3();
  const fingerWorld = new THREE.Vector3();
  let clock = 0;

  function fadeTo(name, seconds) {
    const next = actions[name];
    if (!next) return;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (life.current && life.current !== next) life.current.crossFadeTo(next, seconds, false);
    else if (!life.current) next.fadeIn(seconds);
    life.current = next;
  }

  function onClipFinished(event) {
    if (event.action !== life.current) return;
    if (event.action === actions.hop) finishHop();
    const next = life.queued;
    life.queued = null;
    if (next) {
      fadeTo(next, 0.2);
      return;
    }
    fadeTo(life.base, 0.35);
    for (const resolve of life.settledWaiters.splice(0)) resolve();
  }

  // The hop clip carries him HOP_REACH forward on the root bone. That forward motion is taken off
  // the bone and spent moving the whole group along the real path instead, so the timing of the
  // jump stays the animator's while the destination is the marker's.
  function steerHop() {
    const hop = life.hop;
    const reach = THREE.MathUtils.clamp(bones.root.position.z / HOP_REACH, 0, 1);
    hop.progress = Math.max(hop.progress, reach);
    root.position.lerpVectors(hop.from, hop.to, hop.progress);
    const clipShare = actions.hop.time / actions.hop.getClip().duration;
    const yaw = clipShare < 0.5
      ? lerpAngle(hop.fromYaw, hop.travelYaw, THREE.MathUtils.smoothstep(clipShare, 0, 0.3))
      : lerpAngle(hop.travelYaw, hop.toYaw, THREE.MathUtils.smoothstep(clipShare, 0.65, 1));
    root.rotation.set(0, yaw, 0);
  }

  function finishHop() {
    const hop = life.hop;
    if (!hop) return;
    life.hop = null;
    root.position.copy(hop.to);
    root.rotation.set(0, hop.toYaw, 0);
    hop.resolve();
  }

  function playingOneShot() {
    return life.current !== null && !LOOPING_CLIPS.has(life.current.getClip().name);
  }

  function scheduleIdleShot(now) {
    life.nextIdleShotAt = now + 3.5 + Math.random() * 4;
  }

  function idleShot(now) {
    const choices = IDLE_SHOTS.filter((name) => name !== life.lastIdleShot);
    const name = choices[Math.floor(Math.random() * choices.length)];
    life.lastIdleShot = name;
    if (name === 'tailFlick') life.tailStart = now;
    else if (name === 'wiggle') jiggle(0.35, (Math.random() - 0.5) * 0.6);
    else fadeTo(name, 0.3);
  }

  // Where the finger is, as yaw/pitch from Jack's head, clamped so he never cranks his neck.
  function aimAtFinger(now) {
    gaze.pending = false;
    if (!camera) return;
    bones.head.getWorldPosition(headWorld);
    fingerWorld.copy(headWorld).project(camera);
    fingerWorld.set(gaze.pendingNdc.x, gaze.pendingNdc.y, fingerWorld.z).unproject(camera).sub(headWorld);
    // Into his own facing, so the clamp holds wherever he's turned.
    fingerWorld.applyAxisAngle(UP_AXIS, -root.rotation.y);
    gaze.yaw = THREE.MathUtils.clamp(Math.atan2(fingerWorld.x, LOOK_DISTANCE), -LOOK_MAX_YAW, LOOK_MAX_YAW);
    gaze.pitch = THREE.MathUtils.clamp(-Math.atan2(fingerWorld.y, LOOK_DISTANCE), -LOOK_MAX_PITCH_UP, LOOK_MAX_PITCH_DOWN);
    gaze.attentionUntil = now + (gaze.holdSeconds || 1 + Math.random());
    gaze.holdSeconds = 0;
    gaze.nextWanderAt = gaze.attentionUntil;
  }

  // Eyes on the person chatting: the camera, in his own facing, so the clamp holds wherever he's turned.
  function meetViewer(now) {
    if (!camera) return;
    bones.head.getWorldPosition(headWorld);
    fingerWorld.copy(camera.position).sub(headWorld).applyAxisAngle(UP_AXIS, -root.rotation.y);
    gaze.yaw = THREE.MathUtils.clamp(Math.atan2(fingerWorld.x, fingerWorld.z), -LOOK_MAX_YAW, LOOK_MAX_YAW);
    gaze.pitch = THREE.MathUtils.clamp(-Math.atan2(fingerWorld.y, Math.hypot(fingerWorld.x, fingerWorld.z)), -LOOK_MAX_PITCH_UP, LOOK_MAX_PITCH_DOWN);
    const [shortest, longest] = PRESENT_HOLD_SECONDS;
    gaze.attentionUntil = now + shortest + Math.random() * (longest - shortest);
    gaze.nextWanderAt = gaze.attentionUntil;
  }

  // Off-camera drift: after a look he glances away, then wanders softly, so he never stares.
  // In conversation it's the other way round: he mostly holds your eye, with the odd glance away.
  function wander(now, justLookedAway) {
    if (thinking) return;
    if (present && (justLookedAway || Math.random() > PRESENT_GLANCE_CHANCE)) {
      meetViewer(now);
      return;
    }
    const side = Math.random() < 0.5 ? -1 : 1;
    if (justLookedAway) {
      gaze.yaw = side * (0.18 + Math.random() * 0.14);
      gaze.pitch = 0.06 + Math.random() * 0.08;
    } else {
      gaze.yaw = side * (0.04 + Math.random() * 0.12);
      gaze.pitch = (Math.random() - 0.3) * 0.1;
    }
    gaze.nextWanderAt = now + 1.8 + Math.random() * 2.5;
  }

  // strength 1 is a poke; side tips him away from where he was touched (-1 left, +1 right).
  function jiggle(strength, side) {
    jellySquash.v -= POKE_SQUASH_KICK * strength;
    jellyLeanZ.v += POKE_LEAN_KICK * strength * side;
    jellyLeanX.v -= POKE_LEAN_KICK * 0.4 * strength;
  }

  // The finger's drag runs along the screen, so it's turned into world space with the camera's axes.
  function applyPull() {
    const vector = pullUniforms.uPullVec.value;
    if (!camera) return vector.set(0, 0, 0);
    const toWorld = root.scale.x;
    pullRight.setFromMatrixColumn(camera.matrixWorld, 0);
    pullUp.setFromMatrixColumn(camera.matrixWorld, 1);
    vector.copy(pullRight).multiplyScalar(pull.offset.x * toWorld).addScaledVector(pullUp, pull.offset.y * toWorld);
    pullUniforms.uPullRadius.value = Math.max(PULL_RADIUS_MIN, Math.hypot(pull.offset.x, pull.offset.y) * PULL_RADIUS_PER_LENGTH) * toWorld;
  }

  function updateJelly(now, dt) {
    stepSpringSliced(purr, purrGoal, dt);
    stepSpringSliced(tapJiggleX, pull.active ? pull.lean : 0, dt);
    pullSprings.forEach((spring, axis) => stepSpringSliced(spring, pull.active ? pull.target.getComponent(axis) : 0, dt));
    pull.offset.set(pullSprings[0].x, pullSprings[1].x, pullSprings[2].x);
    applyPull();
    stepSpringSliced(tapJiggleZ, 0, dt);
    bodyUniforms.uJiggle.value.set(tapJiggleX.x, tapJiggleZ.x);
    // The body lags the head: a quick head turn tips him the other way for a beat.
    const headTurnSpeed = dt > 0 ? (headYawSpring.x - lastHeadYaw) / dt : 0;
    lastHeadYaw = headYawSpring.x;
    jellyLeanZ.v -= headTurnSpeed * HEAD_LAG_LEAN * dt;
    const breath = Math.sin((now / BREATH_SECONDS) * Math.PI * 2) * BREATH_SQUASH * (life.on ? 1 : 0);
    stepSpringSliced(jellySquash, 0, dt);
    stepSpringSliced(jellyLeanZ, 0, dt);
    stepSpringSliced(jellyLeanX, 0, dt);
    // Wide limits: the pop starts nearly flat and overshoots tall.
    stepSpringSliced(sinkSpring, sinkGoal, dt);
    const sunk = 1 - (1 - POP_START) * THREE.MathUtils.clamp(sinkSpring.x, 0, 1);
    const hum = PURR_HUM * THREE.MathUtils.clamp(purr.x, 0, 1) * Math.sin(now * Math.PI * 2 * PURR_HZ);
    const stretch = (1 + THREE.MathUtils.clamp(jellySquash.x + breath + hum, -0.8, 0.5)) * sunk;
    const widen = 1 / Math.sqrt(stretch);
    turn.scale.set(widen, stretch, widen);
    turn.rotation.z = THREE.MathUtils.clamp(jellyLeanZ.x, -0.25, 0.25);
    turn.rotation.x = THREE.MathUtils.clamp(jellyLeanX.x, -0.2, 0.2);
  }

  function stepSpringSliced(spring, goal, dt) {
    const slices = Math.ceil(dt / SPRING_SLICE);
    for (let i = 0; i < slices; i++) stepSpring(spring, goal, dt / slices);
  }

  function updateGaze(now, dt, attending) {
    if (gaze.pending && attending) aimAtFinger(now);
    const focused = now < gaze.attentionUntil;
    if (!focused && now >= gaze.nextWanderAt) wander(now, gaze.attentionUntil > 0 && now - gaze.attentionUntil < 0.5);
    if (present && !thinking && gaze.attentionUntil < 0) meetViewer(now);
    if (now >= gaze.nextDartAt) {
      gaze.dartYaw = (Math.random() - 0.5) * 0.06;
      gaze.dartPitch = (Math.random() - 0.5) * 0.04;
      gaze.nextDartAt = now + 0.35 + Math.random() * 0.9;
    }
    // The head only follows once the eyes have been on a new target for a beat.
    const headShare = focused ? 1 : 0.45;
    const headGoalYaw = gaze.yaw * headShare;
    const headGoalPitch = gaze.pitch * headShare;
    if (Math.abs(headGoalYaw - gaze.headYaw) + Math.abs(headGoalPitch - gaze.headPitch) > 0.06) {
      if (gaze.headChangeAt < 0) gaze.headChangeAt = now + HEAD_DELAY;
      if (now >= gaze.headChangeAt) {
        gaze.headYaw = headGoalYaw;
        gaze.headPitch = headGoalPitch;
        gaze.headChangeAt = -1;
      }
    } else {
      gaze.headChangeAt = -1;
    }
    stepSpringSliced(headYawSpring, gaze.headYaw, dt);
    stepSpringSliced(headPitchSpring, gaze.headPitch, dt);
    const eyeGoalYaw = THREE.MathUtils.clamp(gaze.yaw - headYawSpring.x + gaze.dartYaw, -EYE_MAX, EYE_MAX);
    const eyeGoalPitch = THREE.MathUtils.clamp(gaze.pitch - headPitchSpring.x + gaze.dartPitch, -EYE_MAX * 0.6, EYE_MAX * 0.6);
    stepSpringSliced(eyeYawSpring, eyeGoalYaw, dt);
    stepSpringSliced(eyePitchSpring, eyeGoalPitch, dt);
  }

  function applyLook(weight) {
    const yaw = headYawSpring.x * weight;
    const pitch = headPitchSpring.x * weight;
    bones.neck.quaternion.multiply(lookQuat.setFromEuler(lookEuler.set(pitch * 0.35, yaw * 0.35, 0)));
    bones.head.quaternion.multiply(lookQuat.setFromEuler(lookEuler.set(pitch * 0.65 + nodSpring.x, yaw * 0.65, tiltSpring.x * weight)));
    // Eye bones point their Y out of the face and Z up, so yaw turns about Z and pitch about -X.
    lookQuat.setFromEuler(lookEuler.set(-eyePitchSpring.x * weight, 0, eyeYawSpring.x * weight));
    bones.eye_L.quaternion.multiply(lookQuat);
    bones.eye_R.quaternion.multiply(lookQuat);
  }

  function updateBlink(now, idle) {
    if (idle && blink.start < 0 && now >= blink.nextAt) {
      blink.start = now;
      blink.duration = 0.18;
    }
    let lid = 1;
    if (blink.start >= 0) {
      const age = now - blink.start;
      if (age < blink.duration) {
        lid = 1 - Math.sin((Math.max(age, 0) / blink.duration) * Math.PI) * 0.9;
      } else if (blink.double) {
        blink.double = false;
        blink.start = now + 0.08;
      } else {
        blink.start = -1;
        blink.double = Math.random() < 0.2;
        blink.nextAt = now + 2 + Math.random() * 4;
      }
    }
    // Purring, his eyes rest half shut, the content-cat squint.
    lid *= 1 - PURR_SQUINT * THREE.MathUtils.clamp(purr.x, 0, 1);
    // The blink clip closes the lids by scaling the eye bones along Z (up).
    bones.eye_L.scale.z *= lid;
    bones.eye_R.scale.z *= lid;
  }

  function updateTail(now) {
    if (life.tailStart < 0) return;
    const age = now - life.tailStart;
    if (age > 1.4) {
      life.tailStart = -1;
      return;
    }
    const swing = Math.sin(age * 11) * Math.exp(-age * 3.2) * Math.min(1, age * 8);
    TAIL_BONES.forEach((name, i) => {
      bones[name].quaternion.multiply(lookQuat.setFromEuler(lookEuler.set(0, 0, swing * (0.18 + i * 0.1))));
    });
  }

  return {
    root,
    pool,
    environment,
    meshes,
    props,
    setCamera(nextCamera) { camera = nextCamera; },

    // Fetched by the idle preload in main.js once the box is up, not on page load: the box shader alone is enough to start.
    load() {
      if (!readyPromise) readyPromise = loader.loadAsync('media/jack-rigged.glb').then(prepare);
      return readyPromise;
    },
    loadProps() {
      if (!propsPromise) {
        propsPromise = this.load()
          .then(() => Promise.all(PROP_NAMES.map((name) => loader.loadAsync(`media/${name}.glb`).then((gltf) => attachProp(name, gltf.scene)))))
          .then(() => draco.dispose());
      }
      return propsPromise;
    },

    // At a marker: position plus facing, at true size (the office is modelled at Jack's scale).
    placeAt(position, yaw) {
      life.hop = null;
      root.position.copy(position);
      root.rotation.set(0, yaw, 0);
      root.scale.setScalar(1);
    },
    get yaw() { return root.rotation.y; },
    hopTo(position, yaw, then = null) {
      if (!life.on) return Promise.resolve();
      return new Promise((resolve) => {
        const from = root.position.clone();
        life.hop = {
          from, to: position.clone(), progress: 0, resolve,
          fromYaw: root.rotation.y, toYaw: yaw,
          travelYaw: Math.atan2(position.x - from.x, position.z - from.z),
        };
        life.queued = then;
        fadeTo('hop', 0.15);
        scheduleIdleShot(clock);
      });
    },
    // Resolves once he's back on his resting loop.
    whenSettled() {
      if (!life.on || !playingOneShot()) return Promise.resolve();
      return new Promise((resolve) => life.settledWaiters.push(resolve));
    },

    // level/inflate/drip are in model units (Jack is 0.35 tall). level <= 0 hides the sheath.
    setSheath(level, inflate, dripLength) {
      sheathUniforms.uLevel.value = level;
      sheathUniforms.uInflate.value = inflate;
      sheathUniforms.uDripLength.value = dripLength;
      if (sheath) sheath.visible = level > 0;
    },
    setBodyVisible(visible) { jackParts.visible = visible; },
    // Model units; radius <= 0 hides it.
    // wobble scales the rim's breathing: full while it's a pool, near still once he's out.
    setPuddle(radius, height, wobble = 1) {
      puddle.visible = radius > 0;
      puddle.scale.set(radius, height, radius);
      puddleWobble.value = wobble;
      // The fade covers a fixed band at the rim, so the big pool keeps its gloss.
      puddleEdgeFade.value = radius > 0 ? Math.max(0, 1 - PUDDLE_EDGE_FADE / radius) : 0;
    },
    // Model units; opacity <= 0 hides it.
    setContactShadow(radius, opacity) {
      contactShadow.visible = opacity > 0;
      contactShadow.scale.setScalar(radius);
      contactShadowMaterial.uniforms.uOpacity.value = opacity;
    },
    shake(now, side = (Math.random() - 0.5)) { jiggle(1, side); },
    // A finger grabs him at worldPoint.
    grab(worldPoint) {
      pull.anchor.copy(worldPoint);
      pullUniforms.uPullAnchor.value.copy(worldPoint);
      for (const spring of pullSprings) spring.x = spring.v = 0;
    },
    // The finger's drag since the grab, already in his model units (right and up positive).
    pullTo(right, up) {
      pull.active = true;
      // Each direction eases off on its own: he can be drawn up tall, but only a little toward the
      // chat cards on his right, so a stretch never buries him under the conversation.
      const ease = (amount, max) => max * Math.tanh(amount / max);
      const maxX = right > 0 ? PULL_MAX_RIGHT : PULL_MAX_LEFT;
      const maxY = up > 0 ? PULL_MAX : PULL_MAX_DOWN;
      pull.target.set(ease(right, maxX), ease(up, maxY), 0);
      // How close to his limit the pull is, 0 to 1: near 1 a release plucks.
      pull.strain = Math.max(Math.abs(pull.target.x) / maxX, Math.abs(pull.target.y) / maxY);
      pull.lean = pull.target.x * PULL_LEAN_SHARE;
    },
    // Let go: the springs carry the stretched spot back past rest, so it wobbles home.
    letGo(now) {
      pull.active = false;
      if (skinned) {
        skinned.worldToLocal(pokeLocal.copy(pull.anchor));
        bodyUniforms.uPoke.value.set(pokeLocal.x, pokeLocal.y, pokeLocal.z, now);
        bodyUniforms.uPokeAmp.value = TAP_RIPPLE * 0.7;
      }
    },
    // worldPoint: where the finger hit him; side: -1..1, which side of him it was (from his view).
    poke(now, worldPoint, side) {
      if (skinned) {
        skinned.worldToLocal(pokeLocal.copy(worldPoint));
        bodyUniforms.uPoke.value.set(pokeLocal.x, pokeLocal.y, pokeLocal.z, now);
        bodyUniforms.uPokeAmp.value = TAP_RIPPLE;
      }
      tapJiggleX.v -= TAP_JIGGLE_KICK * (side || (Math.random() - 0.5));
      tapJiggleZ.v -= TAP_JIGGLE_KICK * 0.5;
      jiggle(0.08, side * 0.6);
    },
    igniteEyes(now) { eyesLitAt = now; },
    get pullStrain() { return pull.active ? pull.strain : 0; },
    setPurr(on) { purrGoal = on ? 1 : 0; },
    // A hard pull let go: he snaps back further and rings longer, with a big ripple where he was held.
    pluck(now) {
      for (const spring of pullSprings) spring.v -= spring.x * 9;
      tapJiggleX.v -= pull.offset.x * 18;
      jellySquash.v -= 1.4;
      if (skinned) {
        skinned.worldToLocal(pokeLocal.copy(pull.anchor));
        bodyUniforms.uPoke.value.set(pokeLocal.x, pokeLocal.y, pokeLocal.z, now);
        bodyUniforms.uPokeAmp.value = TAP_RIPPLE * 1.6;
      }
    },
    setSink(amount) { sinkGoal = amount; },
    pop(now) {
      sinkSpring.x = 0;
      sinkSpring.v = 0;
      sinkGoal = 0;
      jellySquash.x = POP_START - 1;
      jellySquash.v = POP_KICK;
      jellyLeanZ.v += (Math.random() - 0.5) * 1.5;
      popFollowUpAt = now + POP_FOLLOW_UP_SECONDS;
    },
    blink(now, duration = 0.22) {
      blink.start = now;
      blink.duration = duration;
    },

    // Starts the mixer once the sheath is gone; settle plays the sit-down first.
    startLife(base, settle) {
      if (!mixer) return;
      life.on = true;
      life.base = base;
      life.queued = null;
      if (settle) {
        fadeTo('sitSettle', 0.3);
      } else {
        fadeTo(base, 0.4);
      }
      scheduleIdleShot(clock);
    },
    stopLife() {
      if (!mixer) return;
      popFollowUpAt = Infinity;
      life.on = false;
      life.current = null;
      life.queued = null;
      life.tailStart = -1;
      life.hop = null;
      life.settledWaiters.length = 0;
      mixer.stopAllAction();
      for (const name of PROP_NAMES) this.setPropVisible(name, false);
    },
    setBase(name) {
      life.base = name;
      if (life.on && !playingOneShot()) fadeTo(name, 0.4);
    },
    playOnce(name, then = null) {
      if (!life.on) return;
      life.queued = then;
      fadeTo(name, 0.2);
      scheduleIdleShot(clock);
    },
    setPropVisible(name, visible) {
      if (props[name]) props[name].visible = visible;
    },
    setBoardCanvas(canvas) {
      if (!boardSurface) return;
      const material = boardSurface.material;
      if (material.map) material.map.dispose();
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      // glTF UVs put v = 0 at the top of the image.
      texture.flipY = false;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    },
    // Screen point in NDC; he glances there on the next frame.
    lookAtScreen(x, y) {
      gaze.pendingNdc.set(x, y);
      gaze.pending = true;
    },
    // A look at a screen point (NDC) held for `seconds`; in conversation his eyes come back to you after.
    glanceAtScreen(x, y, seconds) {
      if (thinking) return;
      this.lookAtScreen(x, y);
      gaze.holdSeconds = seconds;
    },
    // In conversation he holds the viewer's eye instead of drifting off-camera.
    setPresent(on) {
      if (present === on) return;
      present = on;
      if (on) meetViewer(clock);
    },
    // Thinking: eyes up and aside, head tilted the same way, and the eyes' glow breathes brighter.
    setThinking(on) {
      if (thinking === on) return;
      thinking = on;
      if (on) {
        const side = Math.random() < 0.5 ? -1 : 1;
        gaze.pending = false;
        gaze.yaw = side * THINK_YAW;
        gaze.pitch = THINK_PITCH;
        gaze.attentionUntil = Infinity;
        tiltGoal = -side * THINK_TILT;
      } else {
        tiltGoal = 0;
        gaze.attentionUntil = clock;
        gaze.nextWanderAt = clock;
      }
    },
    // His reply landed: eyes back on you, a small nod, sometimes an ear twitch.
    acknowledge(now) {
      if (present) meetViewer(now);
      nodSpring.v += NOD_KICK;
      if (life.on && life.current === actions.idle && Math.random() < 0.5) {
        fadeTo('earTwitch', 0.25);
        scheduleIdleShot(now);
      }
    },

    update(now, dt, idle) {
      clock = now;
      time.value = now;
      if (!mixer) return;

      for (const rest of restPose) {
        rest.bone.position.copy(rest.position);
        rest.bone.quaternion.copy(rest.quaternion);
        rest.bone.scale.copy(rest.scale);
      }
      if (life.on) {
        mixer.update(dt);
        if (life.hop && life.current === actions.hop) steerHop();
        bones.root.position.x = rootRest.x;
        bones.root.position.z = rootRest.z;
        if (now >= popFollowUpAt) {
          popFollowUpAt = Infinity;
          life.tailStart = now;
          fadeTo('earTwitch', 0.2);
          this.blink(now + 0.15, 0.3);
          scheduleIdleShot(now);
        }
        // No glances or ear flicks mid-purr: he's settled.
        if (idle && purr.x < 0.1 && life.current === actions.idle && now >= life.nextIdleShotAt) {
          idleShot(now);
          scheduleIdleShot(now);
        }
      }

      stepSpringSliced(lookWeight, idle ? 1 : 0, dt);
      updateGaze(now, dt, idle);
      stepSpringSliced(tiltSpring, tiltGoal, dt);
      stepSpringSliced(nodSpring, 0, dt);
      applyLook(lookWeight.x);
      updateBlink(now, idle);
      updateTail(now);

      updateJelly(now, dt);
      stepSpringSliced(thinkGlow, thinking ? 1 : 0, dt);
      const thoughtGlow = THREE.MathUtils.clamp(thinkGlow.x, 0, 1) * THINK_GLOW * (0.75 + 0.25 * Math.sin(now * 2.6));
      if (eyesLitAt >= 0 || thinkGlow.x > 0.001) {
        let flare = 0;
        if (eyesLitAt >= 0) {
          flare = Math.exp(-(now - eyesLitAt) * EYE_IGNITE_FADE);
          if (flare < 0.01) {
            flare = 0;
            eyesLitAt = -1;
          }
        }
        const glow = EYE_GLOW * (1 + thoughtGlow);
        for (const material of eyeMaterials) material.emissiveIntensity = glow + (EYE_IGNITE_PEAK - glow) * flare;
      }
      // The body follows the head a little, last: eyes, then head, then body.
      stepSpringSliced(turnSpring, headYawSpring.x * 0.2 * lookWeight.x, dt);
      turn.rotation.y = turnSpring.x;
    },
  };
}
