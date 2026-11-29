import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createSpring, stepSpring } from './springs.js';

const DRACO_PATH = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
// Tuned by eye on the phone frame: the bake already carries most of the colour.
const LIGHTMAP_INTENSITY = 6.2;
// The bake alone reads as a black screen on a phone. A faint warm floor keeps the far corners
// cardboard, and a soft pool around the lamp makes the desk the warm heart of the room.
const ROOM_FILL = new THREE.Color(0.07, 0.05, 0.035);
const LAMP_POOL = new THREE.Color(1.0, 0.62, 0.3).multiplyScalar(1.7);
const LAMP_POOL_RADIUS = 0.36;
const LAMP_BULB = new THREE.Vector3(-0.2, 0.37, 0.06);
const LOCKER_GLOW = new THREE.Color(1.0, 0.8, 0.6).multiplyScalar(4.5);
const LOCKER_GLOW_RADIUS = 0.2;
// Up and forward of the hooks, like a strip light under the shelf.
const LOCKER_GLOW_OFFSET = new THREE.Vector3(0, 0.12, 0.1);
// Matches the real-time doors to the baked locker body beside them, by eye.
const DOOR_PAINT_MATCH = 0.35;
const DOOR_OPEN = { locker_door_L: -1.7, locker_door_R: 1.7 };
const MARKERS = ['jack_land', 'jack_desk_seat', 'locker_front'];
const HOOKS = { hardhat: 'hook_hardhat', scrubscap: 'hook_scrubscap', headset: 'hook_headset', whiteboard: 'hook_whiteboard' };
const LOCKER_AMBER = new THREE.Color(1, 0.62, 0.3);
const SCREEN_GLOW = new THREE.Color(0.51, 0.67, 0.88);
const SPRING_SLICE = 1 / 120;
// Extra camera beats the Blender file doesn't carry, placed by eye on a 390x844 frame.
const LOCKER_CAM_EYE = new THREE.Vector3(0.25, 0.5, 0.62);
const LOCKER_CAM_AIM = new THREE.Vector3(0.25, 0.2, -0.3);
const DESK_CAM_EYE = new THREE.Vector3(-0.1, 0.44, 0.58);
const DESK_CAM_AIM = new THREE.Vector3(-0.08, 0.22, -0.1);
// Tips the Blender room camera down a touch so Jack and his puddle clear the caption on a phone.
const ROOM_CAM_TILT = -0.1;
// The glTF cameras are framed for a wide view; on a tall phone screen the camera backs up along
// its own view line and widens its lens a little, so Jack and the room both fit.
const PORTRAIT_PULLBACK = 0.3;
const PORTRAIT_WIDEN = 0.2;

// Glow the bake can't carry, added under the lightmap: a warm floor, the lamp's pool, and the open
// locker lit from inside (the bake has it shut). The locker glow only reaches faces looking at it.
function roomLightShader(uniforms) {
  return (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vRoomPos;\nvarying vec3 vRoomNormal;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRoomPos = (modelMatrix * vec4(position, 1.0)).xyz;\nvRoomNormal = normalize(mat3(modelMatrix) * normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform vec3 roomFill;
uniform vec3 lampPool;
uniform vec3 lampBulb;
uniform vec3 lockerGlow;
uniform vec3 lockerGlowAt;
varying vec3 vRoomPos;
varying vec3 vRoomNormal;
float glowPool(vec3 source, float radius, float wrap) {
  vec3 toSource = source - vRoomPos;
  float distance = length(toSource);
  float facing = max(dot(normalize(vRoomNormal), toSource / max(distance, 1e-4)), 0.0);
  float d = distance / radius;
  return (wrap + (1.0 - wrap) * facing) / (1.0 + d * d * d);
}
void main() {`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse += roomFill
  + lampPool * glowPool(lampBulb, ${LAMP_POOL_RADIUS.toFixed(3)}, 0.35)
  + lockerGlow * glowPool(lockerGlowAt, ${LOCKER_GLOW_RADIUS.toFixed(3)}, 0.0);
#include <aomap_fragment>`);
  };
}

// The office inside the box: baked static room, two real-time locker doors, a glowing monitor.
const SHELF_PROPS = new Set(['hardhat', 'scrubscap']);
// A little turn each, so the two hats look set down by hand rather than lined up.
const SHELF_YAW = { hardhat: 0.3, scrubscap: -0.35 };
const PEG_RADIUS = 0.0025;
// Seen front-on the hanging headset is just an outline; side-on its ear cup and light face the door.
const PEG_YAW = { headset: Math.PI / 2 };
const PEG_LENGTH = 0.03;
const pegMaterial = new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 0.35, metalness: 0.9 });

// The shelf is baked into the room mesh, so find its top by casting down from just above the hook.
function shelfAbove(room, hook) {
  const from = hook.localToWorld(new THREE.Vector3(0, 0.14, 0));
  const ray = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0), 0.005, 0.2);
  const hits = ray.intersectObject(room, true).filter((hit) => !hit.object.name.startsWith('locker_door'));
  if (!hits.length) return null;
  return hook.worldToLocal(hits[0].point.clone()).y;
}

function makePeg() {
  const peg = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(PEG_RADIUS, PEG_RADIUS, PEG_LENGTH, 12), pegMaterial);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -PEG_LENGTH / 2;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(PEG_RADIUS, PEG_RADIUS, 0.008, 12), pegMaterial);
  tip.position.set(0, 0.003, 0);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.002, 16), pegMaterial);
  plate.rotation.x = Math.PI / 2;
  plate.position.z = -PEG_LENGTH;
  peg.add(shaft, tip, plate);
  return peg;
}

export function createOffice(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 20);
  scene.add(camera);

  // Jack's face fill rides with the camera, up and to the right, so the amber eyes always read.
  const faceFill = new THREE.DirectionalLight(0xfff0de, 1.0);
  faceFill.position.set(0.35, 0.5, 0);
  const faceFillTarget = new THREE.Object3D();
  faceFillTarget.position.set(0, 0, -1);
  camera.add(faceFill, faceFillTarget);
  faceFill.target = faceFillTarget;
  const lamp = new THREE.PointLight(0xffb070, 0.35, 1.4, 2);
  const screenLight = new THREE.PointLight(0x9ec4ff, 0.18, 0.9, 2);
  scene.add(lamp, screenLight);

  const poses = {};
  const markers = {};
  const hooks = {};
  const doors = [];
  const doorSprings = {};
  const hungProps = {};
  const lockerInside = new THREE.Vector3();
  const roomLight = {
    roomFill: { value: ROOM_FILL },
    lampPool: { value: LAMP_POOL },
    lampBulb: { value: LAMP_BULB },
    lockerGlow: { value: new THREE.Color(0, 0, 0) },
    lockerGlowAt: { value: new THREE.Vector3() },
  };
  const addRoomLight = roomLightShader(roomLight);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let locker = null;
  let doorMaterial = null;
  let seam = null;
  const seamMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const seamLight = new THREE.PointLight(LOCKER_AMBER, 0, 0.5, 2);
  // The bake has the locker shut and dark inside; this lets the hanging props read once it opens.
  const innerLight = new THREE.PointLight(0xffd8a8, 0, 0.6, 2);
  let screenMaterial = null;
  let lockerOpen = false;
  let pulse = 0;
  let readyPromise = null;

  function poseLookingAt(eye, aim, fov) {
    const look = new THREE.Matrix4().lookAt(eye, aim, THREE.Object3D.DEFAULT_UP);
    return { position: eye.clone(), quaternion: new THREE.Quaternion().setFromRotationMatrix(look), fov };
  }

  function readPose(node) {
    const pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: node.fov ?? 60 };
    node.getWorldPosition(pose.position);
    node.getWorldQuaternion(pose.quaternion);
    return pose;
  }

  function prepare([gltf, lightMap]) {
    lightMap.channel = 1;
    lightMap.colorSpace = THREE.SRGBColorSpace;
    lightMap.flipY = false;
    const room = gltf.scene;
    room.updateMatrixWorld(true);
    for (const name of ['cam_start', 'cam_room']) poses[name] = readPose(room.getObjectByName(name));
    for (const name of MARKERS) markers[name] = readPose(room.getObjectByName(name));
    for (const [prop, name] of Object.entries(HOOKS)) hooks[prop] = room.getObjectByName(name);
    locker = room.getObjectByName('locker');
    poses.cam_room.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), ROOM_CAM_TILT));
    poses.cam_locker = poseLookingAt(LOCKER_CAM_EYE, LOCKER_CAM_AIM, poses.cam_room.fov);
    poses.cam_desk = poseLookingAt(DESK_CAM_EYE, DESK_CAM_AIM, poses.cam_room.fov);
    for (const hook of Object.values(hooks)) lockerInside.add(hook.getWorldPosition(new THREE.Vector3()));
    lockerInside.divideScalar(Object.keys(hooks).length);
    roomLight.lockerGlowAt.value.copy(lockerInside).add(LOCKER_GLOW_OFFSET);
    lamp.position.set(-0.226, 0.396, 0.048);
    screenLight.position.set(-0.22, 0.33, 0.26);

    room.traverse((node) => {
      if (!node.isMesh) return;
      const source = node.material;
      if (node.name.startsWith('locker_door')) {
        // Real-time lights reach the doors more strongly than the bake reached the carcass, so the paint
        // is darkened to match; the studio map stays faint so grazing angles don't turn it white.
        doorMaterial ??= new THREE.MeshStandardMaterial({ color: source.color.clone().multiplyScalar(DOOR_PAINT_MATCH), roughness: 0.7, metalness: 0.2, envMapIntensity: 0.06 });
        node.material = doorMaterial;
        doors.push(node);
        doorSprings[node.name] = createSpring(0.9, 0.78);
      } else if (node.name === 'monitor_screen') {
        screenMaterial = new THREE.MeshBasicMaterial({ color: SCREEN_GLOW.clone().multiplyScalar(0.25) });
        node.material = screenMaterial;
      } else {
        // Static room: unlit, so the bake is the lighting and real-time lights only touch Jack.
        const emissive = source.emissive && source.emissive.getHex() !== 0;
        node.material = new THREE.MeshBasicMaterial({
          color: emissive ? source.emissive.clone().multiplyScalar(source.emissiveIntensity) : source.color,
          lightMap: emissive ? null : lightMap,
          lightMapIntensity: LIGHTMAP_INTENSITY,
        });
        if (!emissive) node.material.onBeforeCompile = addRoomLight;
      }
    });
    // Warm light leaking through the gap between the doors: the invitation to open it.
    seam = new THREE.Mesh(new THREE.PlaneGeometry(0.005, 0.54), seamMaterial);
    seam.position.set(0, 0.325, 0.122);
    seamLight.position.set(0, 0.325, 0.2);
    innerLight.position.set(0, 0.5, 0.06);
    locker.add(seam, seamLight, innerLight);
    scene.add(room);
  }

  function stepSliced(spring, goal, dt) {
    const slices = Math.ceil(dt / SPRING_SLICE);
    for (let i = 0; i < slices; i++) stepSpring(spring, goal, dt / slices);
  }

  function hit(ndcX, ndcY, objects) {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(objects, true)[0] ?? null;
  }

  return {
    scene,
    camera,
    poses,
    markers,
    lockerInside,
    get lockerOpen() { return lockerOpen; },

    load() {
      if (!readyPromise) {
        const draco = new DRACOLoader().setDecoderPath(DRACO_PATH);
        const loader = new GLTFLoader().setDRACOLoader(draco);
        readyPromise = Promise.all([
          loader.loadAsync('media/office.glb'),
          new THREE.TextureLoader().loadAsync('media/office-lightmap.webp'),
        ]).then((loaded) => {
          prepare(loaded);
          draco.dispose();
        });
      }
      return readyPromise;
    },

    setEnvironment(texture) { scene.environment = texture; },

    // Puts a camera pose (or a blend of two) on the office camera.
    setCamera(from, to = from, t = 0, fovScale = 1) {
      camera.position.lerpVectors(from.position, to.position, t);
      camera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, t);
      const portrait = THREE.MathUtils.clamp(1 - camera.aspect, 0, 1);
      camera.fov = THREE.MathUtils.lerp(from.fov, to.fov, t) * fovScale * (1 + PORTRAIT_WIDEN * portrait);
      camera.translateZ(PORTRAIT_PULLBACK * portrait);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
    resize(width, height) {
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },

    // Static copies of the props inside the locker: hats sit upright on the shelf, the headset and
    // the whiteboard hang from metal pegs, so nothing floats.
    hangProps(templates) {
      const room = locker.parent;
      for (const [name, template] of Object.entries(templates)) {
        if (hungProps[name] || !hooks[name]) continue;
        const copy = template.clone(true);
        copy.position.set(0, 0, 0);
        copy.quaternion.identity();
        copy.scale.setScalar(1);
        copy.visible = true;
        copy.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(copy);
        const centreX = (bounds.min.x + bounds.max.x) / 2;
        const centreZ = (bounds.min.z + bounds.max.z) / 2;
        const hook = hooks[name];
        const hanger = new THREE.Group();
        const shelfY = SHELF_PROPS.has(name) ? shelfAbove(room, hook) : null;
        if (shelfY !== null) {
          copy.position.set(-centreX, shelfY - bounds.min.y + 0.001, -centreZ);
          hanger.rotation.y = SHELF_YAW[name];
        } else {
          copy.position.set(-centreX, -bounds.max.y - PEG_RADIUS, -centreZ);
          hanger.rotation.y = PEG_YAW[name] ?? 0;
          hook.add(makePeg());
        }
        hanger.add(copy);
        hanger.userData.prop = name;
        hook.add(hanger);
        hungProps[name] = hanger;
      }
    },
    setHungVisible(name, visible) {
      if (hungProps[name]) hungProps[name].visible = visible;
    },

    openLocker() {
      lockerOpen = true;
    },
    closeLocker() {
      lockerOpen = false;
    },
    isLocker(ndcX, ndcY) {
      return doors.length > 0 && hit(ndcX, ndcY, [locker]) !== null;
    },
    // Which hanging prop is under the finger, if the locker is open.
    propAt(ndcX, ndcY) {
      if (!lockerOpen) return null;
      const visible = Object.values(hungProps).filter((hanger) => hanger.visible);
      let node = hit(ndcX, ndcY, visible)?.object ?? null;
      while (node && !node.userData.prop) node = node.parent;
      return node ? node.userData.prop : null;
    },

    update(now, dt, invite) {
      for (const door of doors) {
        const spring = doorSprings[door.name];
        stepSliced(spring, lockerOpen ? DOOR_OPEN[door.name] : 0, dt);
        door.rotation.y = spring.x;
      }
      // The locker breathes amber while it's the next thing to tap.
      pulse += ((invite ? 1 : 0) - pulse) * Math.min(1, dt * 3);
      const beat = 0.5 + 0.5 * Math.sin(now * 2.4);
      const doorsShut = 1 - Math.min(1, Math.abs(doorSprings.locker_door_R?.x ?? 0) * 4);
      const glow = pulse * doorsShut * (0.45 + 0.55 * beat);
      seamMaterial.color.copy(LOCKER_AMBER).multiplyScalar(glow);
      seamLight.intensity = pulse * doorsShut * (0.02 + 0.05 * beat);
      seam.visible = glow > 0.01;
      innerLight.intensity = (1 - doorsShut) * 0.4;
      roomLight.lockerGlow.value.copy(LOCKER_GLOW).multiplyScalar(1 - doorsShut);
      if (screenMaterial) {
        const flicker = 0.85 + 0.1 * Math.sin(now * 1.3) + 0.05 * Math.sin(now * 5.7 + 1.1);
        screenMaterial.color.copy(SCREEN_GLOW).multiplyScalar(0.55 * flicker);
        screenLight.intensity = 0.18 * flicker;
      }
    },

    render() {
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
    },
  };
}
