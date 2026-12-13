export const RIPPLE_SLOTS = 6;

const shared = /* glsl */ `
uniform sampler2D uEnvMap;
uniform float uTime;
uniform vec3 uBacklightDir;

const vec3 OIL_DEEP = vec3(0.22, 0.045, 0.02);

vec3 sampleEnv(vec3 dir, float lod) {
  vec2 uv = vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  return textureLod(uEnvMap, uv, lod).rgb;
}

vec3 acesFilm(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;

// The box stands in a room whose walls are the promo: three portrait screens (left, back, right),
// one moment of the week each, tiled side by side in uVideo. uRoom = (centre x, back wall z, half
// width, floor y); uWallPanel = (screen bottom y, height, width, splay). The back wall can be wider
// than its screen, which hangs in the middle; the side walls hinge off its corners and open toward the
// camera by the splay angle (0 = square), each with its screen starting at the back corner.
// Outside the screens the walls are near black, lit only by a soft spill from the nearest screen.
const promoRoom = /* glsl */ `
uniform sampler2D uVideo;
uniform float uVideoOn;
uniform vec4 uRoom;
uniform vec4 uWallPanel;
// (tile, 0..1): the wall being pressed and held brightens as the hold fills.
uniform vec2 uWallHold;
vec3 wallScreen(float tile, vec2 v, float bias) {
  vec2 e = smoothstep(vec2(0.0), vec2(0.004, 0.0025), v) * smoothstep(vec2(0.0), vec2(0.004, 0.0025), 1.0 - v);
  vec2 vc = clamp(v, vec2(0.004, 0.002), vec2(0.996, 0.998));
  vec2 atlas = vec2((tile + vc.x) / 3.0, vc.y);
  // Only the very darkest grey is pulled down, so the app's grey cards still read like a lit phone.
  vec3 screen = max(texture2D(uVideo, atlas, bias).rgb - 0.02, 0.0) * 1.3 * e.x * e.y;
  // The app screens sit back a little so the page's own words over them stay easy to read.
  screen *= mix(0.9, 1.0, smoothstep(0.78, 0.81, v.y));
  // Distance from the phone itself (not the whole tile), so the glow hugs the phone instead of lighting a flat panel.
  vec2 outside = max(max(vec2(0.07, 0.03) - v, v - vec2(0.93, 0.77)), 0.0) * vec2(1.0, 0.5625);
  vec3 blur = texture2D(uVideo, atlas, bias + 7.0).rgb;
  vec3 spill = blur * exp(-length(outside) * 11.0) * 0.22;
  // The films carry a warm halo baked in around each phone; in the room it lit the walls brown. It fades out
  // smoothly away from the phone (a colour test picked up the video's banding as rings), and the bright
  // caption words above it keep their light.
  vec2 offPhone = max(max(vec2(0.19, 0.045) - v, v - vec2(0.81, 0.785)), 0.0) * vec2(1.0, 0.5625);
  float lum = dot(screen, vec3(0.333));
  float keep = max(exp(-length(offPhone) * 60.0), smoothstep(0.18, 0.4, lum));
  screen *= mix(0.12, 1.0, keep);
  // A real panel: a thin dark frame with a lit lip where it meets the glass, and a faint diagonal
  // reflection across the face.
  float inside = e.x * e.y;
  vec2 out2 = max(max(-v, v - 1.0), 0.0) / vec2(0.014, 0.008);
  float bezel = max(out2.x, out2.y);
  float frame = (1.0 - smoothstep(0.85, 1.0, bezel)) * (1.0 - inside);
  float lip = exp(-bezel * 6.0) * (1.0 - inside);
  float sheen = exp(-pow((v.x * 0.55 + v.y - 1.0) / 0.16, 2.0)) * inside;
  vec3 glass = vec3(1.0, 0.94, 0.86) * (sheen * 0.03 + lip * 0.07);
  return mix(screen + spill, vec3(0.012), frame * 0.85) + glass;
}
// What a ray from inside the room sees on the walls; t is the hit distance (1e9 for none).
// The room is closed: a ceiling sits just above the screens, so every way you look there's a lit
// surface, not black void. Walls and ceiling take a warm glow from the screens' average colour, strongest
// near the back where the screens are.
// uSideScreen = (side screens' size next to the back screen's, how far along the wall they start in
// their own widths, the height of their middle, the ceiling's height): the side screens sit nearer you, so
// they read bigger, like a booth.
uniform vec4 uSideScreen;
// On a tall phone the walls run back like a hallway, too steep for a normal screen to read. There the side
// screens are long and wide, spanning the wall the way real screens would, so true perspective still
// leaves them readable: (start and end of the screen as distance from the back corner, unused, 1 = on).
// Zero = a normal screen.
uniform vec4 uSideView;
vec3 roomAmbient(vec3 p, float w) {
  vec3 average = texture2D(uVideo, vec2(0.5, 0.5), 11.0).rgb;
  // A touch warm, like lamplight, but not tinted: the screens should be the only colour in the room.
  vec3 warm = dot(average, vec3(0.333)) * vec3(1.0, 0.86, 0.7);
  float nearBack = exp(-(p.z - uRoom.y) / (2.2 * w));
  return vec3(0.004, 0.0032, 0.0026) + warm * (0.012 + 0.09 * nearBack);
}
// Each screen's own light thrown onto the ceiling and floor, coloured by what it's showing right now and
// falling off quickly away from it, like a real screen in a dark room.
uniform float uGlowStrength;
vec3 castGlow(vec3 p, float w) {
  float c = cos(uWallPanel.w);
  float s = sin(uWallPanel.w);
  float toLeft = max(dot(p - vec3(uRoom.x - uRoom.z, 0.0, uRoom.y), vec3(c, 0.0, s)), 0.0);
  float toRight = max(dot(p - vec3(uRoom.x + uRoom.z, 0.0, uRoom.y), vec3(-c, 0.0, s)), 0.0);
  float toBack = max(p.z - uRoom.y, 0.0);
  vec3 left = texture2D(uVideo, vec2(1.0 / 6.0, 0.45), 9.0).rgb;
  vec3 back = texture2D(uVideo, vec2(0.5, 0.45), 9.0).rgb;
  vec3 right = texture2D(uVideo, vec2(5.0 / 6.0, 0.45), 9.0).rgb;
  vec3 light = left * exp(-toLeft / (0.5 * w)) + right * exp(-toRight / (0.5 * w)) + back * exp(-toBack / (0.6 * w));
  // A little warmer than the screens themselves, the way warm walls bounce it.
  return light * vec3(1.0, 0.82, 0.62) * uGlowStrength * exp(-toBack / (6.0 * w));
}
vec3 roomWall(vec3 ro, vec3 rd, float bias, out float t) {
  vec3 leftCorner = vec3(uRoom.x - uRoom.z, 0.0, uRoom.y);
  vec3 rightCorner = vec3(uRoom.x + uRoom.z, 0.0, uRoom.y);
  float c = cos(uWallPanel.w);
  float s = sin(uWallPanel.w);
  float ceilingY = uSideScreen.w;
  // Inward normals; the room is convex, so the wall a ray leaves through is the nearest hit.
  vec3 leftNormal = vec3(c, 0.0, s);
  vec3 rightNormal = vec3(-c, 0.0, s);
  t = 1e9;
  float tile = -1.0;
  if (rd.z < 0.0) { t = (uRoom.y - ro.z) / rd.z; tile = 1.0; }
  float dl = dot(rd, leftNormal);
  if (dl < 0.0) { float h = dot(leftCorner - ro, leftNormal) / dl; if (h < t) { t = h; tile = 0.0; } }
  float dr = dot(rd, rightNormal);
  if (dr < 0.0) { float h = dot(rightCorner - ro, rightNormal) / dr; if (h < t) { t = h; tile = 2.0; } }
  if (rd.y > 0.0) { float h = (ceilingY - ro.y) / rd.y; if (h < t) { t = h; tile = 3.0; } }
  if (tile < 0.0 || t < 0.0) { t = 1e9; return vec3(0.0); }
  vec3 p = ro + rd * t;
  float w = uWallPanel.z;
  vec3 ambient = roomAmbient(p, w);
  if (tile == 3.0) {
    // Dark panel with the screens' warm light bleeding in along the seams, so the room reads as a lit box.
    float leftEdge = dot(p - leftCorner, leftNormal);
    float rightEdge = dot(p - rightCorner, rightNormal);
    float edge = min(min(leftEdge, rightEdge), p.z - uRoom.y);
    return ambient * (0.18 + 1.0 * exp(-edge / (0.12 * w))) + castGlow(p, w);
  }
  // Distance from the back corner, along the wall.
  float fromCorner = tile == 0.0 ? dot(p - leftCorner, vec3(-s, 0.0, c))
                   : tile == 2.0 ? dot(p - rightCorner, vec3(s, 0.0, c))
                   : min(p.x - leftCorner.x, rightCorner.x - p.x);
  float sideW = w * uSideScreen.x;
  // On a phone the hallway ceiling sits above the back screen's top, which left a dark band over the film.
  // The back film grows to reach it (its top few percent are empty, so they tuck past the seam), and its
  // dark sides crop off evenly instead.
  float backH = max(uWallPanel.y, (ceilingY - uWallPanel.x) / 0.97);
  float along = tile == 1.0 ? (p.x - uRoom.x) / (w * backH / uWallPanel.y) + 0.5
              : tile == 0.0 ? 1.0 - (fromCorner / sideW - uSideScreen.y)
              : fromCorner / sideW - uSideScreen.y;
  if (tile != 1.0 && uSideView.w > 0.0) {
    along = (fromCorner - uSideView.x) / (uSideView.y - uSideView.x);
    if (tile == 0.0) along = 1.0 - along;
  }
  float up = tile == 1.0 ? (p.y - uWallPanel.x) / backH
           : (p.y - uSideScreen.z) / (uWallPanel.y * uSideScreen.x) + 0.5;
  vec3 col = wallScreen(tile, vec2(along, up), bias);
  if (tile == uWallHold.x) col *= 1.0 + uWallHold.y * 1.4;
  // Corners, the foot of each wall and its top seam sit a little darker, so the room reads as a room.
  float ao = smoothstep(0.0, 0.35 * w, fromCorner) * 0.35 + 0.65;
  ao *= smoothstep(0.0, 0.4 * w, p.y - uRoom.w) * 0.4 + 0.6;
  ao *= smoothstep(0.0, 0.25 * w, ceilingY - p.y) * 0.35 + 0.65;
  // Warm rim light where walls meet each other and the ceiling: near-black walls, lit edges.
  float rim = exp(-fromCorner / (0.06 * w)) + exp(-(ceilingY - p.y) / (0.08 * w)) * 0.8;
  rim *= smoothstep(0.0, 0.3 * w, p.y - uRoom.w);
  return ambient * ao + col + ambient * rim * 1.2;
}
`;

export const quadVertex = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Procedural studio. Strips sit where the box's near-vertical faces reflect, so their highlights
// sweep across the faces as the surface rolls instead of the faces reading flat black.
export const studioEnvFragment = /* glsl */ `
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

  vec3 col = mix(vec3(0.004), vec3(0.012, 0.012, 0.014), smoothstep(-0.3, 0.6, dir.y));
  // A narrow, fairly crisp key reads as one clean streak of shine; a wide soft one smeared into a beige blur.
  col += vec3(1.0, 0.95, 0.9) * 7.0 * softbox(dir, normalize(vec3(-0.75, 0.45, 0.55)), vec2(0.4, 0.14), 0.14);
  col += vec3(1.0, 0.95, 0.9) * 2.2 * softbox(dir, normalize(vec3(0.0, 0.85, 0.5)), vec2(1.0, 0.16), 0.2);
  // Nothing bright sits on the horizon: a vertical corner mirrors exactly that band, squeezed
  // into a thin line that reads as a seam. Side panels and the front wash hang higher, so they
  // land on the faces and slide over them as the skin moves.
  col += vec3(0.62, 0.78, 1.0) * 2.2 * softbox(dir, normalize(vec3(0.8, 0.6, -0.4)), vec2(0.32, 0.3), 0.28);
  col += vec3(1.0, 0.9, 0.8) * 0.8 * softbox(dir, normalize(vec3(-0.9, 0.55, 0.25)), vec2(0.3, 0.28), 0.26);
  col += vec3(0.85, 0.85, 0.88) * 0.18 * softbox(dir, normalize(vec3(0.3, 0.6, 0.9)), vec2(0.7, 0.4), 0.4);
  // Broad, so the top face never shows a small round hotspot that reads as a knob.
  col += vec3(0.9, 0.92, 1.0) * 0.3 * smoothstep(0.3, 1.0, dir.y);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const gooFragment = /* glsl */ `
#define RIPPLE_SLOTS ${RIPPLE_SLOTS}
#define MAX_STEPS 72
#define PIECE_COUNT 8
${shared}
${promoRoom}
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform mat3 uRot;
uniform vec3 uCenter;
uniform float uScale;
uniform float uBoundRadius;
uniform float uPixelAngle;
uniform float uBreath;
uniform float uSlump;
uniform float uSquash;
uniform vec2 uShear;
uniform float uTwist;
uniform vec3 uBulgePos;
uniform vec3 uBulgeNeg;
uniform float uShiver;
uniform float uTight;
uniform vec4 uSqueeze;
// Earlier pinches the box was left holding, newest first (axis, amount), like play-doh keeping its shape.
uniform vec4 uHeld[8];
uniform vec4 uPull;
uniform float uPullRadius;
uniform vec4 uGrabA;
uniform vec4 uGrabB;
uniform vec4 uRipple[RIPPLE_SLOTS];
uniform float uRippleAmp[RIPPLE_SLOTS];
uniform vec4 uSeam;
uniform float uSeamGlow;
uniform float uSplit;
// The break on the way to Jack (shatter.js): glowing cuts on the box's three middle planes, then
// eight chunks in their place. xyz = centre in box units, w = half size.
uniform float uCutGlow;
uniform float uCutOpen;
uniform float uShatter;
uniform vec4 uPiece[PIECE_COUNT];
// x = rounding share (1 = sphere), y = height share (squashed flat on the floor).
uniform vec2 uPieceShape[PIECE_COUNT];
uniform float uPieceMerge;
uniform float uPieceGlow;
// Each chunk's tumble, box space to the chunk's own.
uniform mat3 uPieceRot[PIECE_COUNT];
// The cut's heat, kept as a faint glow inside the blobs; it pools as they merge and ends up in Jack's eyes.
uniform float uEmber;
varying vec2 vNdc;

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float rippleField(vec3 p) {
  float d = 0.0;
  for (int i = 0; i < RIPPLE_SLOTS; i++) {
    float amp = uRippleAmp[i];
    if (amp <= 0.0) continue;
    float age = uTime - uRipple[i].w;
    float dist = length(p - uRipple[i].xyz);
    float front = smoothstep(0.0, 0.2, age * 1.6 - dist);
    d += amp * sin(dist * 10.0 - age * 11.0) * exp(-age * 1.6) * exp(-dist * 0.9) * front;
  }
  return d;
}

// Taffy grab: an inverse warp that maps the space between the anchor and the finger back onto
// the anchor, so the skin itself stretches out instead of a separate rope growing from it.
// Falloff along the pull is kept wider than the pull length, which keeps the warp from folding.
// stretch reports how much the warp locally expands space, to keep the march from overshooting.
vec3 grabWarp(vec3 p, out float stretch) {
  stretch = 1.0;
  float len = length(uGrabB.xyz);
  if (len < 1e-4) return p;
  vec3 u = uGrabB.xyz / len;
  vec3 c = uGrabA.xyz + uGrabB.xyz;
  vec3 rel = p - c;
  float h = dot(rel, u);
  vec3 side = rel - u * h;
  float rho2 = dot(side, side);
  float along = uGrabA.w;
  float across = uGrabB.w;
  float g = exp(-h * h / (along * along) - rho2 / (across * across));
  float dAlong = 1.0 + len * 2.0 * h * g / (along * along);
  float dAcross = len * 2.0 * sqrt(rho2) * g / (across * across);
  stretch = max(1.0, length(vec2(dAlong, dAcross)));
  return p - uGrabB.xyz * g;
}

// Pinch squeeze: shrink along the pinch axis and bulge the other two so volume holds.
void squeezeWarp(inout vec3 p, inout float warpFix, vec4 sq) {
  if (sq.w == 0.0) return;
  float along = 1.0 - sq.w;
  float across = inversesqrt(along);
  float a = dot(p, sq.xyz);
  // Pulled apart, the middle thins into a neck like taffy; squeezed, it balloons out between the fingers.
  float middle = exp(-a * a / (along * along) * 3.0);
  float neck = 1.0 - 0.38 * clamp(-sq.w, 0.0, 1.0) * middle + 0.3 * clamp(sq.w, 0.0, 1.0) * middle;
  p = sq.xyz * (a / along) + (p - sq.xyz * a) / (across * neck);
  warpFix *= min(along, across * neck);
}

float boxShape(vec3 p) {
  float stretch;
  p = grabWarp(p, stretch);

  // Whole-body jelly modes, all inverse warps: twist about the vertical, lean of the top over
  // the bottom, then a volume-keeping vertical squash.
  float twist = uTwist * p.y;
  float cs = cos(twist);
  float sn = sin(twist);
  p.xz = mat2(cs, sn, -sn, cs) * p.xz;
  p.xz -= uShear * (p.y + 0.6 * p.y * p.y);
  float squashY = 1.0 - uSquash;
  float squashXZ = inversesqrt(squashY);
  p.y /= squashY;
  p.xz /= squashXZ;
  float warpFix = min(squashY, squashXZ) / (stretch * (1.0 + length(uShear) * 1.6 + abs(uTwist) * 0.5));

  // The live pinch is undone first, then the held ones newest to oldest, so each lands on the shape before it.
  squeezeWarp(p, warpFix, uSqueeze);
  for (int i = 0; i < 8; i++) squeezeWarp(p, warpFix, uHeld[i]);

  float tight = uTight;
  vec3 b = vec3(0.42 + 0.08 * uSlump, 0.42 - 0.19 * uSlump, 0.42 + 0.08 * uSlump) * uBreath * (1.0 - 0.07 * tight);
  vec3 q = p;
  q.y += 0.19 * uSlump;
  float d = sdRoundBox(q, b, 0.23 - 0.05 * tight + 0.1 * uSlump);

  // Each face swells and sinks on its own spring; the weight fades toward the edges so a
  // bulging face rounds into its neighbours instead of lifting off as a plate.
  vec3 p2 = p * p;
  vec3 acrossFace = exp(-vec3(p2.y + p2.z, p2.x + p2.z, p2.x + p2.y) * 4.5);
  // Gaussian toward each face, not max(p, 0): that has a curvature kink across the middle of
  // the neighbouring faces, which the reflections draw as a seam.
  vec3 towardPos = p - 0.42;
  vec3 towardNeg = p + 0.42;
  vec3 onPos = exp(-towardPos * towardPos * 11.0) * acrossFace;
  vec3 onNeg = exp(-towardNeg * towardNeg * 11.0) * acrossFace;
  d -= dot(uBulgePos, onPos) + dot(uBulgeNeg, onNeg);

  vec3 toPull = p - uPull.xyz;
  d -= uPull.w * exp(-dot(toPull, toPull) / (uPullRadius * uPullRadius));
  d *= warpFix;

  if (d > 0.12) return d;
  // Slow, broad swells only: fine lumps read as a dented hard shell rather than soft jelly.
  float t = uTime;
  vec3 w = p + 0.15 * sin(p.yzx * 1.7 + t * vec3(0.31, 0.27, 0.23));
  float roll = sin(w.x * 2.6 + t * 0.5) * sin(w.y * 2.3 - t * 0.41) * sin(w.z * 2.4 + t * 0.35);
  d += (0.03 + 0.03 * uSlump) * roll * (1.0 - 0.6 * tight);
  d += uShiver * 0.014 * sin(p.y * 5.0 + t * 17.0) * sin(p.x * 4.5 - t * 14.0 + p.z * 3.5);
  return d + rippleField(p);
}

float body(vec3 p) {
  float crack = uSplit > 0.0 ? -(abs(dot(uSeam.xyz, p) - uSeam.w) - uSplit) : -1e3;
  float d = max(boxShape(p), crack);
  if (uCutOpen > 0.0) d = max(d, -(min(abs(p.x), min(abs(p.y), abs(p.z))) - uCutOpen));
  return d;
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float piece(vec3 p, int i) {
  vec4 c = uPiece[i];
  if (c.w <= 0.001) return 1e3;
  float flat_ = uPieceShape[i].y;
  // Squashed flat with its volume kept: lower and wider.
  // Squashed in box space (the floor's up), then turned by its tumble.
  vec3 q = p - c.xyz;
  q.y /= flat_;
  q.xz *= sqrt(flat_);
  q = uPieceRot[i] * q;
  float r = c.w * uPieceShape[i].x;
  return sdRoundBox(q, vec3(c.w), r) * min(flat_, 1.0);
}

float pieces(vec3 p) {
  float d = 1e3;
  for (int i = 0; i < PIECE_COUNT; i++) d = smin(d, piece(p, i), uPieceMerge);
  return d;
}

float map(vec3 p) {
  if (uShatter > 0.5) return pieces(p);
  return body(p);
}

vec3 pieceSign(int i) {
  float f = float(i);
  return vec3(mod(f, 2.0), mod(floor(f / 2.0), 2.0), mod(floor(f / 4.0), 2.0)) * 2.0 - 1.0;
}

vec3 calcNormal(vec3 p, float e) {
  const vec2 k = vec2(1.0, -1.0);
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) +
                   k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}

void main() {
  vec4 far = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 rdWorld = normalize(far.xyz / far.w - uCamPos);
  mat3 toLocal = transpose(uRot);
  vec3 ro = toLocal * (uCamPos - uCenter) / uScale;
  vec3 rd = toLocal * rdWorld;

  float b = dot(ro, rd);
  float h = b * b - (dot(ro, ro) - uBoundRadius * uBoundRadius);
  if (h < 0.0) discard;
  h = sqrt(h);
  float t = max(-b - h, 0.0);
  float tEnd = -b + h;

  // Coverage from the closest near-miss lets sub-pixel strands fade instead of flickering.
  float bestRatio = 1e3;
  float bestT = t;
  for (int i = 0; i < MAX_STEPS; i++) {
    float d = map(ro + rd * t);
    float ratio = d / (t * uPixelAngle);
    if (ratio < bestRatio) { bestRatio = ratio; bestT = t; }
    if (ratio < 0.35) break;
    t += d * 0.8;
    if (t > tEnd) break;
  }
  float alpha = 1.0 - smoothstep(0.35, 1.6, bestRatio);
  if (alpha < 0.01) discard;

  vec3 p = ro + rd * bestT;
  vec3 n = calcNormal(p, max(0.0015, bestT * uPixelAngle * 0.5));
  vec3 nWorld = normalize(uRot * n);
  float ndv = clamp(dot(nWorld, -rdWorld), 0.0, 1.0);
  float grazing = 1.0 - ndv;
  float fresnel = (0.04 + 1.2 * pow(grazing, 6.0)) * mix(0.55, 1.0, smoothstep(0.0, 0.2, ndv)) * (1.0 + 0.3 * uTight);

  // Two lobes: a sharp mirror lobe for the softbox shapes and a broad one so the black keeps its form.
  vec3 reflDir = reflect(rdWorld, nWorld);
  vec3 col = sampleEnv(reflDir, 0.25) * fresnel
           + sampleEnv(reflDir, 3.5) * (0.01 + fresnel * 0.15);
  col += vec3(0.003) * (0.5 + 0.5 * nWorld.y);
  // The glossy black mirrors the video walls around it, so the box sits in the room.
  if (uVideoOn > 0.0) {
    float wallT;
    vec3 seen = roomWall(uCenter + uRot * p * uScale, reflDir, 2.5, wallT);
    col += pow(seen, vec3(2.2)) * (fresnel * 2.6 + 0.06) * uVideoOn;
  }

  float film = dot(n, vec3(0.3, 0.5, 0.2)) * 2.5 + uTime * 0.03;
  col += (0.5 + 0.5 * cos(6.2831853 * (film + vec3(0.0, 0.33, 0.67)))) * pow(grazing, 5.0) * 0.03 * (1.0 - 0.8 * smoothstep(0.6, 0.95, nWorld.y));

  // The cut: a hot amber seam along the plane of the swipe, glowing inside the crack as it splits.
  float seamDist = abs(dot(uSeam.xyz, p) - uSeam.w);
  col += vec3(1.0, 0.55, 0.16) * (uSeamGlow * 3.5 * exp(-seamDist * seamDist / 0.00035)
                                + uSplit * 30.0 * exp(-seamDist * seamDist / 0.006));

  // The boxcutter's cuts: hot amber lines on the three middle planes, glowing inside as they open.
  float cutDist = min(abs(p.x), min(abs(p.y), abs(p.z)));
  if (uShatter < 0.5) {
    col += vec3(1.0, 0.55, 0.16) * (uCutGlow * 2.5 * exp(-cutDist * cutDist / 0.0003)
                                  + uCutOpen * 45.0 * exp(-cutDist * cutDist / 0.004));
  } else if (uPieceGlow > 0.0) {
    // Just broken: each chunk's freshly cut faces (the ones that faced the middle) still glow.
    float nearest = 1e3;
    int at = 0;
    for (int i = 0; i < PIECE_COUNT; i++) {
      float d = piece(p, i);
      if (d < nearest) { nearest = d; at = i; }
    }
    vec3 s = pieceSign(at);
    vec3 pieceNormal = uPieceRot[at] * n;
    float inner = max(-pieceNormal.x * s.x, max(-pieceNormal.y * s.y, -pieceNormal.z * s.z));
    col += vec3(1.0, 0.45, 0.1) * uPieceGlow * 0.45 * smoothstep(0.55, 0.95, inner);
  }
  if (uShatter > 0.5 && uEmber > 0.0) {
    // Seen through the glossy black: strongest where the skin faces you, like a coal under glass.
    col += vec3(1.0, 0.4, 0.06) * uEmber * 0.035 * pow(ndv, 4.0);
  }

  // Thin goo lit from behind passes a faint deep oily glow. Thickness: probe inward along the
  // normal; in thin strands the probe pokes out the far side and the SDF turns positive.
  float inside = -map(p - n * 0.05) - map(p - n * 0.12);
  float thinness = 1.0 - smoothstep(0.0, 0.14, inside);
  float backlit = smoothstep(0.2, -0.3, dot(nWorld, uBacklightDir)) * pow(clamp(dot(rdWorld, uBacklightDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  col += OIL_DEEP * thinness * thinness * thinness * backlit * grazing * grazing * 0.25;

  // Near-miss edge pixels are shaded at a point just off the surface; capping them stops grazing
  // reflections from sparkling along thin rims.
  col = min(col, vec3(mix(0.3, 6.0, alpha * alpha)));
  col = pow(acesFilm(col), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

// Studio void, floor with contact shadow and a soft reflection of the goo, the goo itself, then grain.
export const compositeFragment = /* glsl */ `
${promoRoom}
uniform sampler2D uGoo;
uniform vec2 uResolution;
uniform float uTime;
uniform float uGrain;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform float uFloorY;
uniform vec3 uShadowCenter;
uniform float uShadowRadius;
uniform float uShadowStrength;
uniform float uMirrorY;
uniform vec2 uGlowCenter;
uniform vec2 uSeamA;
uniform vec2 uSeamB;
uniform float uSeamLight;
varying vec2 vNdc;
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  vec2 glowOffset = vec2((uv.x - uGlowCenter.x) * aspect, uv.y - uGlowCenter.y);
  float glow = exp(-dot(glowOffset, glowOffset) * 3.2);
  vec3 col = mix(vec3(0.012, 0.012, 0.014), vec3(0.13, 0.13, 0.138), glow);

  vec4 far = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(far.xyz / far.w - uCamPos);
  float floorT = rd.y < 0.0 ? (uFloorY - uCamPos.y) / rd.y : 1e9;
  float wallT = 1e9;
  if (uVideoOn > 0.0) {
    vec3 wall = roomWall(uCamPos, rd, 0.0, wallT);
    if (wallT < floorT) col = mix(col, wall, uVideoOn);
  }
  if (floorT < wallT) {
    float t = floorT;
    vec3 floorPoint = uCamPos + rd * t;
    vec2 fromShadow = (floorPoint.xz - uShadowCenter.xz) / uShadowRadius;
    float r2 = dot(fromShadow, fromShadow);
    // The floor fades into the backdrop with distance, so there is no hard horizon line.
    // In the room the floor runs solid all the way to the walls.
    float floorFade = mix(smoothstep(1.0, 0.0, (t - 2.0) / 9.0), 1.0, uVideoOn);
    vec3 floorCol = col * (0.75 + 0.6 * exp(-r2 * 0.12));
    if (uVideoOn > 0.0) {
      float seenT;
      vec3 seen = roomWall(floorPoint, vec3(rd.x, -rd.y, rd.z), 3.5, seenT);
      // Glossy black: little base colour, the screens' reflection does the work and grows at grazing angles.
      float grazing = pow(1.0 - abs(rd.y), 3.0);
      // Warm light pools where the floor meets the screen walls, the same glow the ceiling seams get.
      float seamGlow = 0.15 + 1.2 * exp(-seenT * length(rd.xz) / (0.12 * uWallPanel.z));
      vec3 gloss = roomAmbient(floorPoint, uWallPanel.z) * seamGlow + castGlow(floorPoint, uWallPanel.z) * 0.8 + seen * (0.22 + 0.45 * grazing);
      // The near floor sinks into the dark at the bottom of the screen.
      gloss *= smoothstep(0.0, 0.3, uv.y) * 0.7 + 0.3;
      floorCol = mix(floorCol, gloss, uVideoOn);
    }

    vec2 mirrorUv = vec2(uv.x, 2.0 * uMirrorY - uv.y);
    float below = uMirrorY - uv.y;
    vec2 blur = vec2(0.004, 0.006) * (0.4 + below * 12.0);
    vec4 refl = texture2D(uGoo, mirrorUv) * 0.4
              + texture2D(uGoo, mirrorUv + vec2(blur.x, blur.y)) * 0.15
              + texture2D(uGoo, mirrorUv + vec2(-blur.x, blur.y)) * 0.15
              + texture2D(uGoo, mirrorUv + vec2(blur.x, -blur.y)) * 0.15
              + texture2D(uGoo, mirrorUv + vec2(-blur.x, -blur.y)) * 0.15;
    float reflFade = below > 0.0 ? 0.35 * exp(-below * 7.0) : 0.0;
    floorCol = floorCol * (1.0 - refl.a * reflFade) + refl.rgb * reflFade * 1.6;

    float shadow = exp(-r2 * 1.6) * 0.75 + exp(-r2 * 7.0) * 0.25;
    floorCol *= 1.0 - shadow * uShadowStrength;
    col = mix(col, floorCol, floorFade);
  }

  vec4 goo = texture2D(uGoo, uv);
  col = col * (1.0 - goo.a) + goo.rgb;

  // Light leaking out of the cut, a soft amber haze along the swipe.
  if (uSeamLight > 0.0) {
    vec2 a = vec2(uSeamA.x * aspect, uSeamA.y);
    vec2 ab = vec2(uSeamB.x * aspect, uSeamB.y) - a;
    vec2 ap = vec2(uv.x * aspect, uv.y) - a;
    float along = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    vec2 off = ap - ab * along;
    float r2 = dot(off, off);
    col += vec3(1.0, 0.58, 0.2) * uSeamLight * (exp(-r2 / 0.0006) * 0.25 + exp(-r2 / 0.012) * 0.07);
  }

  if (uVideoOn > 0.0) {
    vec2 fromCenter = (uv - 0.5) * vec2(aspect, 1.0) / max(aspect, 1.0);
    col *= mix(1.0, smoothstep(0.95, 0.3, length(fromCenter)) * 0.45 + 0.55, uVideoOn);
  }

  vec2 seed = gl_FragCoord.xy + fract(uTime * 7.31) * 413.0;
  col += (hash12(seed) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const flecksVertex = /* glsl */ `
attribute vec4 aSeed;
attribute float aKind;
uniform float uTime;
uniform mat3 uRot;
uniform vec3 uCenter;
uniform float uScale;
uniform float uPointScale;
uniform float uFocusDistance;
uniform float uScatter;
uniform vec4 uSplashA[2];
uniform vec4 uSplashB[2];
uniform vec4 uGather;
uniform float uFleckFade;
varying float vAlpha;
varying float vBlur;

vec3 seedDirection(vec4 s) {
  float a = s.x * 6.2831853;
  float z = s.y * 2.0 - 1.0;
  float r = sqrt(1.0 - z * z);
  return vec3(cos(a) * r, z, sin(a) * r);
}

void main() {
  vec3 dir = seedDirection(aSeed);
  float t = uTime;
  vec3 local;
  float alpha = 1.0;

  if (aKind < 0.5) {
    // Cloud: shed from the skin, drift out on a slow orbit, fade, re-gather.
    float phase = fract(t * 0.045 * (0.5 + aSeed.z) + aSeed.w);
    float orbit = t * (0.05 + aSeed.w * 0.14) * (aSeed.z > 0.5 ? 1.0 : -1.0);
    float c = cos(orbit);
    float s = sin(orbit);
    vec3 orbitDir = dir;
    orbitDir.xz = mat2(c, -s, s, c) * dir.xz;
    float radius = (0.62 + aSeed.z * 0.7) * (1.0 + 0.3 * uScatter * sin(t * 0.37 + aSeed.w * 6.2831853));
    radius = mix(0.48, radius, smoothstep(0.0, 0.35, phase));
    local = orbitDir * radius + vec3(0.0, sin(t * 0.5 + aSeed.x * 9.0) * 0.04, 0.0);
    alpha = smoothstep(0.0, 0.12, phase) * smoothstep(1.0, 0.8, phase);
    // During a long-press some of the cloud swarms in under the finger.
    if (aSeed.w < 0.45 && uGather.w > 0.0) {
      vec3 swarm = uGather.xyz + dir * (0.05 + 0.1 * aSeed.z) + vec3(0.0, sin(t * 2.0 + aSeed.x * 7.0) * 0.02, 0.0);
      local = mix(local, swarm, uGather.w);
      alpha = mix(alpha, 1.0, uGather.w);
    }
  } else if (aKind < 1.5) {
    // Droplets beading off the edges and corners, drifting out and dropping back.
    vec3 cube = dir / max(abs(dir.x), max(abs(dir.y), abs(dir.z)));
    cube = sign(cube) * pow(abs(cube), vec3(0.3));
    float drift = fract(t * 0.16 * (aSeed.w + 0.4) + aSeed.z);
    local = cube * 0.46 + normalize(cube) * (0.05 + 0.12 * drift);
    alpha = smoothstep(1.0, 0.6, drift) * smoothstep(0.0, 0.15, drift);
  } else {
    // Splatter flung by a tap, snap or release: out fast, hangs, reeled back in.
    int slot = aSeed.w < 0.5 ? 0 : 1;
    vec4 a = uSplashA[slot];
    vec4 b = uSplashB[slot];
    float age = t - a.w;
    vec3 fling = normalize(b.xyz + dir * 0.95);
    float reach = b.w * (0.3 + 0.7 * aSeed.z);
    float out_ = (1.0 - exp(-age * 9.0)) * (1.0 - smoothstep(0.9 + aSeed.x * 0.7, 2.4 + aSeed.x * 0.7, age));
    local = a.xyz + fling * reach * out_ + vec3(0.0, sin(age * 1.7 + aSeed.y * 6.0) * 0.03, 0.0);
    alpha = b.w > 0.0 && age < 3.4 ? smoothstep(3.4, 2.6, age) : 0.0;
  }

  if (aKind < 1.5) alpha *= uFleckFade;
  vec3 world = uCenter + uRot * (local * uScale);
  vec4 viewPos = modelViewMatrix * vec4(world, 1.0);
  vec4 centerView = viewMatrix * vec4(uCenter, 1.0);

  // The body has no depth buffer, so flecks behind it are hidden by a cheap angular test.
  float angular = length(viewPos.xy / -viewPos.z - centerView.xy / -centerView.z);
  float bodyAngular = 0.55 * uScale / -centerView.z;
  if (viewPos.z < centerView.z) alpha *= smoothstep(bodyAngular * 0.8, bodyAngular * 1.05, angular);

  float size = aSeed.y > 0.95 ? mix(0.016, 0.026, aSeed.z) : mix(0.004, 0.01, aSeed.z * aSeed.z);
  float depth = -viewPos.z;
  float sizePx = size * uScale * uPointScale / depth;
  float blurPx = abs(depth - uFocusDistance) / uFocusDistance * 20.0;
  float drawPx = max(sizePx + blurPx, 2.0);
  alpha *= clamp(sizePx * sizePx / (drawPx * drawPx) * 4.0, 0.1, 1.0);

  vAlpha = alpha;
  vBlur = blurPx / drawPx;
  gl_PointSize = alpha > 0.0 ? drawPx : 0.0;
  gl_Position = projectionMatrix * viewPos;
}
`;

export const flecksFragment = /* glsl */ `
${shared}
uniform mat3 uViewToWorld;
uniform float uGrain;
varying float vAlpha;
varying float vBlur;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  c.y = -c.y;
  float r2 = dot(c, c);
  if (r2 > 1.0 || vAlpha < 0.005) discard;
  vec3 nView = vec3(c, sqrt(1.0 - r2));
  vec3 n = normalize(uViewToWorld * nView);
  vec3 view = normalize(uViewToWorld * vec3(0.0, 0.0, 1.0));
  float fresnel = 0.04 + 0.96 * pow(1.0 - nView.z, 5.0);
  vec3 col = sampleEnv(reflect(-view, n), 0.0) * max(fresnel, 0.08) * 1.4;
  col = pow(acesFilm(col), vec3(1.0 / 2.2));
  col += (hash12(gl_FragCoord.xy + fract(uTime * 7.31) * 413.0) - 0.5) * uGrain;
  float edge = 1.0 - smoothstep(1.0 - max(vBlur, 0.3), 1.0, r2);
  gl_FragColor = vec4(col, vAlpha * edge);
}
`;
