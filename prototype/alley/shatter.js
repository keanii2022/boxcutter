import * as THREE from 'three';

// The box breaking on the way down to Jack: it strains, glowing cuts slice it into eight chunks,
// the chunks fall and round into goo blobs, splat on the floor, then roll together into one round
// blob at Jack's spot, which he pops up out of (jack.pop).
// Every position is a pure function of the pour, so scrolling back plays it in reverse.

export const PIECE_COUNT = 8;
// Local box units: the box's half size is 0.42, so eight chunks of half 0.21 fill it.
const PIECE_HALF = 0.21;
// The cuts open this wide (local units) just before it breaks.
export const CUT_OPEN_MAX = 0.022;
// Rounding as a share of the chunk's half size: 1 is a sphere.
const ROUND_AT_BREAK = 0.6;
// Box sizes per second.
const OUTWARD_SPEED = 0.5;
const POP_UP_SPEED = 1.3;
// Squash on the floor: the chunk's height over its rest height while it splats, then settles.
const SPLAT_SQUASH = 0.32;
const RESTING_FLAT = 0.62;
const CRAWL_FLAT = 0.5;
// Merged, the blob rounds back up before he pops out of it.
const MERGED_FLAT = 0.78;
const GATHER_RING = 0.14;
// Tumbling on the way down, radians per second.
const TUMBLE_SPEED = [2.5, 6];
// Goo strands at the break: the blend between chunks starts wide, so they pull apart like taffy.
const STRAND_MERGE = 0.15;
const STRAND_SECONDS = 0.35;
const MERGE_FALLING = 0.035;
const MERGE_GATHERED = 0.2;
// The ember inside the blobs: a faint glow once the cut faces cool, building as they merge.
const EMBER_COOL = 0.35;
const EMBER_POOLED = 1.4;

export const SHATTER_POUR_SECONDS = 5.6;

const hash = (i, k) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const between = (x, [from, to]) => clamp01((x - from) / (to - from));

// Piece i sits in the octant whose x, y, z signs are bits 0, 1, 2 of i; the shader uses the same order.
const SIGNS = Array.from({ length: PIECE_COUNT }, (_, i) => new THREE.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1));

export function createShatter(beats, pourSeconds) {
  const fallSeconds = (beats.fall[1] - beats.fall[0]) * pourSeconds;
  const pieces = SIGNS.map((sign, i) => ({
    sign,
    world: new THREE.Vector3(),
    local: new THREE.Vector3(),
    half: PIECE_HALF,
    flat: 1,
    grow: 1,
    round: ROUND_AT_BREAK,
    // Landing time in seconds after the break, staggered so the splats patter rather than thud.
    landAt: fallSeconds * (0.42 + 0.3 * hash(i, 1)),
    landed: false,
    tumbleAxis: new THREE.Vector3(hash(i, 6) - 0.5, hash(i, 7) - 0.5, hash(i, 8) - 0.5).normalize(),
    tumbleSpeed: THREE.MathUtils.lerp(TUMBLE_SPEED[0], TUMBLE_SPEED[1], hash(i, 9)) * (hash(i, 10) < 0.5 ? -1 : 1),
    tumble: new THREE.Matrix3(),
  }));
  const tumble4 = new THREE.Matrix4();
  const start = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const rest = new THREE.Vector3();
  const target = new THREE.Vector3();
  const inverse = new THREE.Matrix3();
  const rotation3 = new THREE.Matrix3();

  // frame: { center, rotation (Matrix4, the box's rest pose), scale (world size of one box unit),
  //          floorY, spot (where Jack stands) }. Returns the pieces that just touched down.
  function update(p, frame) {
    rotation3.setFromMatrix4(frame.rotation);
    inverse.copy(rotation3).transpose();
    const seconds = between(p, beats.fall) * fallSeconds;
    const gather = between(p, beats.gather);
    const melt = smooth(between(p, beats.melt));
    const landings = [];
    // Scrolling back, pieces lift off the floor again.
    const takeoffs = [];
    let reach = 0;
    pieces.forEach((piece, i) => {
      const home = PIECE_HALF + CUT_OPEN_MAX;
      start.copy(piece.sign).multiplyScalar(home).applyMatrix3(rotation3).multiplyScalar(frame.scale).add(frame.center);
      outward.copy(piece.sign).applyMatrix3(rotation3).setY(0).normalize();
      const speed = OUTWARD_SPEED * (0.7 + 0.6 * hash(i, 2)) * frame.scale;
      velocity.copy(outward).multiplyScalar(speed);
      velocity.y = (piece.sign.y > 0 ? POP_UP_SPEED : POP_UP_SPEED * 0.35) * (0.8 + 0.4 * hash(i, 3)) * frame.scale;

      const half = PIECE_HALF * frame.scale;
      const tl = piece.landAt;
      const restY = frame.floorY + half;
      // Gravity per piece, picked so it lands exactly at its landing time.
      const gravity = (2 * (start.y - restY + velocity.y * tl)) / (tl * tl);
      if (seconds < tl) {
        piece.world.copy(start).addScaledVector(velocity, seconds);
        piece.world.y = start.y + velocity.y * seconds - 0.5 * gravity * seconds * seconds;
        piece.flat = 1;
        piece.grow = 1;
        piece.round = ROUND_AT_BREAK + (1 - ROUND_AT_BREAK) * smooth(clamp01(seconds / tl));
        if (piece.landed) {
          piece.landed = false;
          takeoffs.push(i);
        }
      } else {
        const since = seconds - tl;
        // Slides on a little after the splat, slowing to a stop.
        const slide = tl + 0.25 * (1 - Math.exp(-since * 5));
        rest.copy(start).addScaledVector(velocity, slide);
        const splat = RESTING_FLAT - (RESTING_FLAT - SPLAT_SQUASH) * Math.exp(-since * 7) * Math.cos(since * 17);
        // Crawling in: each piece sets off at its own moment, flattens and slides to Jack's spot.
        const go = smooth(clamp01(gather * 1.35 - hash(i, 4) * 0.35));
        const angle = (i / PIECE_COUNT) * Math.PI * 2 + hash(i, 5);
        target.set(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(GATHER_RING * frame.scale * (1 - go)).add(frame.spot);
        const rounding = smooth(between(gather, [0.75, 1]));
        piece.flat = THREE.MathUtils.lerp(THREE.MathUtils.lerp(splat, CRAWL_FLAT, go), MERGED_FLAT, rounding);
        // Eight chunks on one spot make a blob twice their size (the cube root of 8), so each grows as it arrives.
        piece.grow = 1 + go;
        piece.world.lerpVectors(rest, target, go);
        piece.world.y = frame.floorY + half * piece.grow * (1 - melt) * piece.flat;
        piece.round = 1;
        if (!piece.landed) {
          piece.landed = true;
          landings.push(i);
        }
      }
      piece.half = PIECE_HALF * piece.grow * (1 - melt);
      // It spins until it lands; by then it has rounded into a ball, so the stop doesn't show.
      // The shader needs the inverse (box space into the chunk's), hence the minus.
      tumble4.makeRotationAxis(piece.tumbleAxis, -piece.tumbleSpeed * Math.min(seconds, piece.landAt));
      piece.tumble.setFromMatrix4(tumble4);
      piece.local.copy(piece.world).sub(frame.center).divideScalar(frame.scale).applyMatrix3(inverse);
      reach = Math.max(reach, piece.local.length() + piece.half * 1.8);
    });
    const strands = STRAND_MERGE * (1 - smooth(clamp01(seconds / STRAND_SECONDS)));
    const merge = Math.max(strands, THREE.MathUtils.lerp(MERGE_FALLING, MERGE_GATHERED, smooth(gather)));
    const ember = THREE.MathUtils.lerp(EMBER_COOL, EMBER_POOLED, smooth(gather)) * (1 - melt);
    return { landings, takeoffs, reach, merge, ember };
  }

  return { pieces, update };
}
