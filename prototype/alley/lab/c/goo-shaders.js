export const DRIP_SLOTS = 3;
export const FALL_SLOTS = 5;
export const CROWN_SLOTS = 3;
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
  col += vec3(1.0, 0.82, 0.64) * 6.0 * softbox(dir, normalize(vec3(-0.75, 0.45, 0.55)), vec2(0.5, 0.32), 0.1);
  col += vec3(1.0, 0.95, 0.9) * 2.2 * softbox(dir, normalize(vec3(0.0, 0.85, 0.5)), vec2(1.6, 0.06), 0.03);
  // Side lights are broad round pools, not tall strips: a tall strip mirrored down a face reads
  // as a seam or handle, while a pool smears along the flowing rivulets so the motion shows.
  col += vec3(0.62, 0.78, 1.0) * 1.8 * softbox(dir, normalize(vec3(0.85, 0.2, -0.45)), vec2(0.38, 0.4), 0.3);
  col += vec3(1.0, 0.9, 0.8) * 0.7 * softbox(dir, normalize(vec3(-0.95, 0.0, 0.3)), vec2(0.34, 0.38), 0.28);
  col += vec3(0.85, 0.88, 0.95) * 0.9 * softbox(dir, normalize(vec3(0.2, 0.05, 0.98)), vec2(1.3, 0.05), 0.04);
  col += vec3(0.85, 0.85, 0.88) * 0.25 * softbox(dir, normalize(vec3(0.35, 0.15, 0.95)), vec2(0.45, 0.45), 0.35);
  col += vec3(0.9, 0.92, 1.0) * 0.7 * smoothstep(0.8, 0.97, dir.y);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const gooFragment = /* glsl */ `
#define DRIP_SLOTS ${DRIP_SLOTS}
#define FALL_SLOTS ${FALL_SLOTS}
#define CROWN_SLOTS ${CROWN_SLOTS}
#define RIPPLE_SLOTS ${RIPPLE_SLOTS}
#define MAX_STEPS 72
${shared}
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform mat3 uRot;
uniform vec3 uCenter;
uniform float uScale;
uniform float uBoundRadius;
uniform float uPixelAngle;
uniform float uBreath;
uniform float uSlump;
uniform float uJiggle;
uniform float uShiver;
uniform float uTight;
uniform vec4 uSqueeze;
uniform vec4 uPull;
uniform float uPullRadius;
uniform vec4 uRipple[RIPPLE_SLOTS];
uniform float uRippleAmp[RIPPLE_SLOTS];
uniform vec4 uDripRoot[DRIP_SLOTS];
uniform vec4 uDrip[DRIP_SLOTS];
uniform vec4 uFall[FALL_SLOTS];
uniform vec4 uFallTail[FALL_SLOTS];
uniform vec4 uCrown[CROWN_SLOTS];
uniform vec4 uCrownNormal[CROWN_SLOTS];
uniform vec4 uRopeA;
uniform vec4 uRopeB;
uniform vec4 uRopeMid;
uniform vec4 uSeam;
uniform float uSeamGlow;
uniform float uSplit;
varying vec2 vNdc;

float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

// Inigo Quilez's tapered capsule.
float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a;
  float l2 = max(dot(ba, ba), 1e-6);
  float rr = r1 - r2;
  float a2 = l2 - rr * rr;
  if (a2 <= 0.0) return length(p - (r1 > r2 ? a : b)) - max(r1, r2);
  float il2 = 1.0 / l2;
  vec3 pa = p - a;
  float y = dot(pa, ba);
  float z = y - l2;
  vec3 xv = pa * l2 - ba * y;
  float x2 = dot(xv, xv);
  float y2 = y * y * l2;
  float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

vec3 perpendicular(vec3 d) {
  return normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
}

float rippleField(vec3 p) {
  float d = 0.0;
  for (int i = 0; i < RIPPLE_SLOTS; i++) {
    float amp = uRippleAmp[i];
    if (amp <= 0.0) continue;
    float age = uTime - uRipple[i].w;
    float dist = length(p - uRipple[i].xyz);
    float front = smoothstep(0.0, 0.15, age * 1.3 - dist);
    d += amp * sin(dist * 17.0 - age * 10.0) * exp(-age * 1.7) * exp(-dist * 1.4) * front;
  }
  return d;
}

// Sheets of liquid sliding down the faces. The pattern is advected downward in y and warped by
// itself, so the rivulets wander instead of reading as fixed grooves. Integer frequencies around
// atan() keep its wrap seam continuous.
float flowSkin(vec3 p, float t) {
  float around = atan(p.z, p.x);
  float v = p.y + t * 0.19;
  float warp = 0.9 * sin(v * 5.3 + around * 2.0 + t * 0.21) + 0.6 * sin(v * 2.7 - around * 3.0);
  float streams = 0.55 * sin(around * 5.0 + warp) + 0.45 * sin(around * 3.0 - warp * 1.3 + 1.7);
  float rivulet = smoothstep(-0.3, 1.0, streams);
  // Rounded bulges riding down wide runs, pooling into a heavy lip at the bottom edge.
  // Narrow ridges alone read as cloth folds.
  float lumps = smoothstep(0.0, 1.0, sin(v * 5.5 + around * 2.0 + warp * 1.4));
  float sides = 1.0 - smoothstep(0.22, 0.44, p.y);
  float heavy = 0.5 + smoothstep(0.3, -0.42, p.y);
  float lip = smoothstep(-0.15, -0.42, p.y) * rivulet;
  return (0.034 * rivulet * lumps + 0.012 * lumps) * sides * heavy + 0.03 * lip;
}

float boxShape(vec3 p) {
  // Pinch squeeze: shrink along the pinch axis and bulge the other two so volume holds.
  float stretchFix = 1.0;
  if (uSqueeze.w != 0.0) {
    float along = 1.0 - uSqueeze.w;
    float across = inversesqrt(along);
    float a = dot(p, uSqueeze.xyz);
    p = uSqueeze.xyz * (a / along) + (p - uSqueeze.xyz * a) / across;
    stretchFix = min(along, across);
  }

  float t = uTime;
  float tight = uTight;
  float slack = 1.0 - 0.6 * tight;
  float around = atan(p.z, p.x);
  // Weight settles low: the bottom spreads and its edges round off, the top stays tighter.
  float low = smoothstep(0.25, -0.45, p.y);
  float belly = 1.0 + (0.08 + 0.05 * sin(around * 2.0 + t * 0.37) + 0.03 * sin(around * 3.0 - t * 0.29)) * low * slack;
  vec3 q = vec3(p.x / belly, p.y + 0.19 * uSlump, p.z / belly);
  vec3 b = vec3(0.42 + 0.08 * uSlump, 0.41 - 0.19 * uSlump, 0.42 + 0.08 * uSlump) * uBreath * (1.0 - 0.07 * tight);
  b *= vec3(1.0 + uJiggle * 0.5, 1.0 - uJiggle, 1.0 + uJiggle * 0.5);
  float radius = mix(0.24, 0.13, smoothstep(-0.4, 0.35, p.y)) - 0.04 * tight + 0.15 * uSlump;
  // A radius past the half-extent collapses the box into a pancake.
  radius = min(radius, min(b.x, min(b.y, b.z)) * 0.92);
  float d = sdRoundBox(q, b, radius) * stretchFix;
  // A liquid top domes a little under surface tension.
  d -= 0.04 * smoothstep(0.1, 0.42, p.y) * max(0.0, 1.0 - dot(p.xz, p.xz) * 3.2) * slack;

  vec3 toPull = p - uPull.xyz;
  d -= uPull.w * exp(-dot(toPull, toPull) / (uPullRadius * uPullRadius));

  // Surface detail only matters near the skin; skipping it further out keeps the march cheap.
  // The detail below can pull the surface in by ~0.15, so the cutoff has to sit past that or
  // the march steps through the skin and the edges sparkle.
  if (d > 0.18) return d;
  vec3 w = p + 0.16 * sin(p.yzx * 2.1 + t * vec3(0.31, 0.27, 0.23));
  float roll = sin(w.x * 3.0 + t * 0.45) * sin(w.y * 2.6 + t * 0.6) * sin(w.z * 2.8 + t * 0.37);
  d += (0.035 + 0.03 * uSlump) * roll * slack;
  d -= flowSkin(p, t) * slack;
  d += uShiver * 0.012 * sin(p.y * 11.0 + t * 38.0) * sin(p.x * 9.0 - t * 31.0 + p.z * 7.0);
  return d + rippleField(p);
}

float body(vec3 p) {
  float crack = uSplit > 0.0 ? -(abs(dot(uSeam.xyz, p) - uSeam.w) - uSplit) : -1e3;
  return max(boxShape(p), crack);
}

// Every extra shape melts in through a weight instead of switching on at a threshold:
// a hard cutoff makes a still-visible bump blink when its spring overshoots across it.
float meltIn(float d, float shape, float k, float weight) {
  return mix(d, smin(d, shape, k * weight + 1e-4), weight);
}

// A splash: the tapped skin heaves up in a ring that spreads outward and sinks back, with lumps
// along it. It is a swell of the surface itself, never a separate wall, so it can't float free.
float crownSwell(vec3 p, vec4 c, vec4 cn) {
  float age = uTime - c.w;
  float strength = cn.w;
  float rise = smoothstep(0.0, 0.07, age) * (1.0 - smoothstep(0.1, 0.8, age));
  vec3 q = p - c.xyz;
  float dist = length(q);
  vec3 n = cn.xyz;
  vec3 tA = perpendicular(n);
  float angle = atan(dot(q, cross(n, tA)), dot(q, tA));
  float lobes = 0.5 + 0.5 * sin(angle * 5.0 + c.w * 37.0) * sin(angle * 2.0 - c.w * 11.0);
  float spread = 0.04 + 0.2 * strength * (1.0 - exp(-age * 4.0));
  float ringOffset = (dist - spread) / 0.06;
  float ring = exp(-ringOffset * ringOffset) * strength * 0.075 * rise * (0.7 + 0.6 * lobes);
  // As the ring falls in, the liquid it pushed meets in the middle and swells up briefly.
  float rebound = strength * 0.06 * smoothstep(0.3, 0.5, age) * (1.0 - smoothstep(0.5, 1.0, age)) * exp(-dist * dist / 0.014);
  return ring + rebound;
}

float map(vec3 p) {
  float d = body(p);

  for (int i = 0; i < CROWN_SLOTS; i++) {
    if (uTime - uCrown[i].w < 1.0) d -= crownSwell(p, uCrown[i], uCrownNormal[i]);
  }

  // Hanging drips: a fat root on the bottom edge, a neck that thins as it stretches, a bead.
  for (int i = 0; i < DRIP_SLOTS; i++) {
    float weight = uDripRoot[i].w;
    if (weight <= 0.0) continue;
    vec3 root = uDripRoot[i].xyz;
    vec3 bead = uDrip[i].xyz;
    float stretch = length(bead - root);
    float neck = mix(0.038, 0.007, smoothstep(0.04, 0.22, stretch)) * weight;
    vec3 mid = mix(root, bead, 0.55);
    float drip = min(sdRoundCone(p, root, mid, 0.055 * weight, neck),
                     sdRoundCone(p, mid, bead, neck, max(uDrip[i].w, neck)));
    d = meltIn(d, drip, 0.07, weight);
  }

  // Loose drops: teardrops trailing their fall, squashing flat into a puddle on the floor.
  for (int i = 0; i < FALL_SLOTS; i++) {
    float r = uFall[i].w;
    if (r <= 0.0) continue;
    float flatten = uFallTail[i].w;
    vec3 q = p - uFall[i].xyz;
    float squash = 1.0 - 0.7 * flatten;
    float widen = 1.0 + 0.8 * flatten;
    q *= vec3(1.0 / widen, 1.0 / squash, 1.0 / widen);
    float drop = sdRoundCone(q, uFallTail[i].xyz, vec3(0.0), r * 0.6, r) * squash;
    d = smin(d, drop, 0.08);
  }

  if (uRopeB.w > 0.0) {
    // A sagging strand through a lagging middle point: thick root, necked middle, bead at the end.
    vec3 a = uRopeA.xyz * 0.9;
    vec3 e = uRopeB.xyz;
    vec3 m = uRopeMid.xyz;
    vec3 control = 2.0 * m - 0.5 * (a + e);
    vec3 p1 = mix(mix(a, control, 0.28), mix(control, e, 0.28), 0.28);
    vec3 p3 = mix(mix(a, control, 0.74), mix(control, e, 0.74), 0.74);
    float rootR = uRopeA.w;
    float neck = uRopeMid.w;
    float tip = uRopeB.w;
    float rope = min(min(sdRoundCone(p, a, p1, rootR, mix(rootR, neck, 0.65)), sdRoundCone(p, p1, m, mix(rootR, neck, 0.65), neck)),
                     min(sdRoundCone(p, m, p3, neck, mix(neck, tip, 0.55)), sdRoundCone(p, p3, e, mix(neck, tip, 0.55), tip)));
    d = meltIn(d, rope, 0.14, smoothstep(0.0, 0.024, rootR));
  }
  return d;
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
  vec3 col = sampleEnv(reflDir, 0.25) * fresnel + sampleEnv(reflDir, 3.5) * (0.01 + fresnel * 0.15);
  col += vec3(0.003) * (0.5 + 0.5 * nWorld.y);

  float film = dot(n, vec3(0.3, 0.5, 0.2)) * 2.5 + uTime * 0.03;
  col += (0.5 + 0.5 * cos(6.2831853 * (film + vec3(0.0, 0.33, 0.67)))) * pow(grazing, 5.0) * 0.03 * (1.0 - 0.8 * smoothstep(0.6, 0.95, nWorld.y));

  // The cut: a hot amber seam along the plane of the swipe, glowing inside the crack as it splits.
  float seamDist = abs(dot(uSeam.xyz, p) - uSeam.w);
  col += vec3(1.0, 0.55, 0.16) * (uSeamGlow * 3.5 * exp(-seamDist * seamDist / 0.00035)
                                + uSplit * 30.0 * exp(-seamDist * seamDist / 0.006));

  // Thin goo lit from behind passes a faint deep oily glow. Thickness: probe inward along the
  // normal; in thin strands the probe pokes out the far side and the SDF turns positive.
  float inside = -map(p - n * 0.05) - map(p - n * 0.12);
  float thinness = 1.0 - smoothstep(0.0, 0.14, inside);
  float backlit = smoothstep(0.2, -0.3, dot(nWorld, uBacklightDir)) * pow(clamp(dot(rdWorld, uBacklightDir) * 0.5 + 0.5, 0.0, 1.0), 2.0);
  col += OIL_DEEP * thinness * thinness * thinness * backlit * grazing * grazing * 0.12;

  // Near-miss edge pixels are shaded at a point just off the surface; capping them stops grazing
  // reflections from sparkling along thin rims.
  col = min(col, vec3(mix(0.3, 6.0, alpha * alpha)));
  col = pow(acesFilm(col), vec3(1.0 / 2.2));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

// Studio void, floor with contact shadow and a soft reflection of the goo, the goo itself, then grain.
export const compositeFragment = /* glsl */ `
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
  if (rd.y < 0.0) {
    float t = (uFloorY - uCamPos.y) / rd.y;
    vec3 floorPoint = uCamPos + rd * t;
    vec2 fromShadow = (floorPoint.xz - uShadowCenter.xz) / uShadowRadius;
    float r2 = dot(fromShadow, fromShadow);
    // The floor fades into the backdrop with distance, so there is no hard horizon line.
    float floorFade = smoothstep(1.0, 0.0, (t - 2.0) / 9.0);
    vec3 floorCol = col * (0.75 + 0.6 * exp(-r2 * 0.12));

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
    // Liquid doesn't float off: these slip off the skin and fall.
    vec3 cube = dir / max(abs(dir.x), max(abs(dir.y), abs(dir.z)));
    cube = sign(cube) * pow(abs(cube), vec3(0.3));
    float drift = fract(t * 0.16 * (aSeed.w + 0.4) + aSeed.z);
    local = cube * 0.46 + normalize(cube) * (0.03 + 0.05 * drift) - vec3(0.0, 0.6 * drift * drift, 0.0);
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
