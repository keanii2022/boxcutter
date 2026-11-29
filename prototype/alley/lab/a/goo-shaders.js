export const TENDRIL_SLOTS = 6;
export const DROP_SLOTS = 3;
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
  // Rounded ends: square-cornered lights mirror on the faces as a flat panel, like a screen.
  float corner = min(halfSize.x, halfSize.y);
  float edge = length(max(abs(q) - halfSize + corner, 0.0)) - corner;
  return smoothstep(softness, -softness, edge);
}

void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float phi = (uv.x - 0.5) * 6.2831853;
  float theta = (uv.y - 0.5) * 3.1415927;
  vec3 dir = vec3(cos(theta) * cos(phi), sin(theta), cos(theta) * sin(phi));

  vec3 col = mix(vec3(0.004), vec3(0.012, 0.012, 0.014), smoothstep(-0.3, 0.6, dir.y));
  col += vec3(1.0, 0.82, 0.64) * 3.6 * softbox(dir, normalize(vec3(-0.75, 0.45, 0.55)), vec2(0.34, 0.26), 0.24);
  col += vec3(1.0, 0.95, 0.9) * 1.5 * softbox(dir, normalize(vec3(0.0, 0.85, 0.5)), vec2(1.6, 0.1), 0.09);
  // Side lights are soft blobs, not tall strips: a tall strip reflected down a rounded vertical
  // edge reads as one bright bar, like a seam or a handle.
  col += vec3(0.62, 0.78, 1.0) * 2.4 * softbox(dir, normalize(vec3(0.85, 0.3, -0.45)), vec2(0.3, 0.34), 0.28);
  col += vec3(1.0, 0.9, 0.8) * 0.8 * softbox(dir, normalize(vec3(-0.95, 0.1, 0.3)), vec2(0.26, 0.3), 0.26);
  col += vec3(0.85, 0.88, 0.95) * 0.9 * softbox(dir, normalize(vec3(0.2, 0.05, 0.98)), vec2(1.3, 0.05), 0.05);
  col += vec3(0.85, 0.85, 0.88) * 0.35 * softbox(dir, normalize(vec3(0.35, 0.25, 0.95)), vec2(0.4, 0.3), 0.3);
  col += vec3(0.9, 0.92, 1.0) * 0.7 * smoothstep(0.8, 0.97, dir.y);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const gooFragment = /* glsl */ `
#define TENDRIL_SLOTS ${TENDRIL_SLOTS}
#define DROP_SLOTS ${DROP_SLOTS}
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
uniform vec4 uTendrilA[TENDRIL_SLOTS];
uniform vec4 uTendrilB[TENDRIL_SLOTS];
uniform vec4 uTendrilC[TENDRIL_SLOTS];
uniform vec4 uDrop[DROP_SLOTS];
uniform vec4 uDropNeck[DROP_SLOTS];
uniform vec4 uRopeA;
uniform vec4 uRopeB;
uniform vec4 uRopeMid;
uniform vec4 uBloom;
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
  if (a2 <= 0.0) return length(p - a) - max(r1, r2);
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



float rippleField(vec3 p) {
  float d = 0.0;
  for (int i = 0; i < RIPPLE_SLOTS; i++) {
    float amp = uRippleAmp[i];
    if (amp <= 0.0) continue;
    float age = uTime - uRipple[i].w;
    float dist = length(p - uRipple[i].xyz);
    float front = smoothstep(0.0, 0.25, age * 0.9 - dist);
    d += amp * sin(dist * 10.0 - age * 6.0) * exp(-age * 1.5) * exp(-dist * 1.6) * front;
  }
  return d;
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

  float tight = uTight;
  float t = uTime;
  // Gravity wins a little: the goo spreads into a belly near the base and the top edges round off.
  float low = 1.0 - smoothstep(-0.5, 0.3, p.y);
  float spread = 1.0 + (0.11 + 0.08 * uSlump) * low * low * (1.0 - 0.5 * tight);
  vec3 q = p;
  q.xz /= spread;
  // A slow warp of the space bends every edge, so none of them stays ruler straight.
  q += 0.04 * sin(q.yzx * 2.2 + t * vec3(0.23, 0.19, 0.17)) * (1.0 - 0.5 * tight);
  vec3 b = vec3(0.43 + 0.08 * uSlump, 0.43 - 0.19 * uSlump, 0.43 + 0.08 * uSlump) * uBreath * (1.0 - 0.07 * tight);
  b *= vec3(1.0 + uJiggle * 0.5, 1.0 - uJiggle, 1.0 + uJiggle * 0.5);
  q.y += 0.19 * uSlump;
  float radius = mix(0.15, 0.22, smoothstep(-0.2, 0.4, p.y)) - 0.05 * tight + 0.15 * uSlump;
  // Pulled a little toward a sphere so the faces pillow like a filled bag instead of lying flat.
  float d = mix(sdRoundBox(q, b, radius), length(q * vec3(1.0, 1.1, 1.0)) - 0.6 * b.x / 0.43, 0.2) * stretchFix;

  vec3 toPull = p - uPull.xyz;
  d -= uPull.w * exp(-dot(toPull, toPull) / (uPullRadius * uPullRadius));

  // Tap splash: a soft swell with a low crown around it. The spring swings it negative too,
  // so it wobbles back through a dent.
  vec3 toBloom = p - uBloom.xyz;
  float bloomDist = length(toBloom);
  d -= uBloom.w * (0.055 * exp(-bloomDist * bloomDist / 0.016) + 0.014 * exp(-(bloomDist - 0.22) * (bloomDist - 0.22) / 0.012));

  // Surface detail only matters near the skin; skipping it further out keeps the march cheap.
  // The detail below can pull the surface in by ~0.12, so the cutoff has to sit past that or
  // the march steps through the skin and the edges sparkle.
  if (d > 0.18) return d;
  vec3 w = p + 0.25 * sin(p.yzx * 1.3 + t * vec3(0.17, 0.15, 0.13));
  float roll = sin(w.x * 2.0 + t * 0.34) * sin(w.y * 1.7 - t * 0.27) * sin(w.z * 1.9 + t * 0.23);
  float swell = sin(w.x * 3.4 - t * 0.43 + w.z * 1.3) * sin(w.y * 2.9 + t * 0.37);
  d += ((0.08 + 0.03 * uSlump) * roll + 0.022 * swell) * (1.0 - 0.6 * tight);
  d += uShiver * 0.012 * sin(p.y * 11.0 + t * 38.0) * sin(p.x * 9.0 - t * 31.0 + p.z * 7.0);
  return d + rippleField(p);
}

float body(vec3 p) {
  float crack = uSplit > 0.0 ? -(abs(dot(uSeam.xyz, p) - uSeam.w) - uSplit) : -1e3;
  return max(boxShape(p), crack);
}

vec3 bezier(vec3 a, vec3 c, vec3 b, float s) {
  return mix(mix(a, c, s), mix(c, b, s), s);
}

// A strand along a quadratic curve that leaves the skin fat and thins toward a heavy bead.
// a: root, c: control, b: end. Radii at root, middle and end; bead radius on top of the end.
float strand(vec3 p, vec3 a, vec3 c, vec3 b, float rRoot, float rMid, float rEnd, float bead) {
  vec3 q1 = bezier(a, c, b, 0.3);
  vec3 q2 = bezier(a, c, b, 0.62);
  float r1 = mix(rRoot, rMid, 0.6);
  float r2 = mix(rMid, rEnd, 0.4);
  float d = min(min(sdRoundCone(p, a, q1, rRoot, r1), sdRoundCone(p, q1, q2, r1, r2)), sdRoundCone(p, q2, b, r2, rEnd));
  return smin(d, length(p - b) - bead, max(bead, rEnd) * 1.4 + 1e-4);
}

// The rope bends much further than an arm, so it gets five segments; three show an elbow.
float ropeStrand(vec3 p, vec3 a, vec3 c, vec3 b, float rRoot, float rMid, float rEnd, float bead) {
  float d = 1e3;
  vec3 prev = a;
  float rPrev = rRoot;
  for (int i = 1; i <= 5; i++) {
    float s = float(i) / 5.0;
    vec3 next = bezier(a, c, b, s);
    float rNext = s < 0.5 ? mix(rRoot, rMid, smoothstep(0.0, 0.5, s)) : mix(rMid, rEnd, smoothstep(0.5, 1.0, s));
    d = min(d, sdRoundCone(p, prev, next, rPrev, rNext));
    prev = next;
    rPrev = rNext;
  }
  return smin(d, length(p - b) - bead, bead * 1.2 + 1e-4);
}

// Every extra shape melts in through a weight instead of switching on at a threshold:
// a hard cutoff makes a still-visible bump blink when its spring overshoots across it.
float meltIn(float d, float shape, float k, float weight) {
  return mix(d, smin(d, shape, k * weight + 1e-4), weight);
}

float map(vec3 p) {
  float d = body(p);

  // Appendages are stretched skin: the huge blend radius makes the root a wide smooth swell.
  for (int i = 0; i < TENDRIL_SLOTS; i++) {
    float weight = smoothstep(0.0, 0.06, uTendrilA[i].w);
    if (weight > 0.0) {
      float r = uTendrilB[i].w;
      float arm = strand(p, uTendrilA[i].xyz, uTendrilC[i].xyz, uTendrilB[i].xyz, r, r * 0.6, r * 0.5, uTendrilC[i].w);
      d = meltIn(d, arm, 0.24, weight);
    }
  }

  for (int i = 0; i < DROP_SLOTS; i++) {
    vec4 drop = uDrop[i];
    float weight = smoothstep(0.0, 0.012, drop.w);
    if (weight > 0.0) {
      float shape = length(p - drop.xyz) - drop.w;
      vec4 neck = uDropNeck[i];
      float neckWeight = smoothstep(0.0, 0.01, neck.w);
      if (neckWeight > 0.0) {
        // The neck thins to a thread in its middle as it stretches, then pinches away.
        vec3 mid = mix(neck.xyz, drop.xyz, 0.5);
        float thread = min(sdRoundCone(p, neck.xyz, mid, neck.w, neck.w * 0.35), sdRoundCone(p, mid, drop.xyz, neck.w * 0.35, drop.w * 0.6));
        shape = mix(shape, smin(shape, thread, 0.05), neckWeight);
      }
      d = meltIn(d, shape, 0.14, weight);
    }
  }

  if (uRopeB.w > 0.0) {
    vec3 a = uRopeA.xyz * 0.9;
    vec3 e = uRopeB.xyz;
    // The control point is placed so the curve passes through the simulated, sagging midpoint.
    vec3 c = 2.0 * uRopeMid.xyz - 0.5 * (a + e);
    // The end never gets thinner than the neck: once the tip pinches off, a point would read as a horn.
    float rope = ropeStrand(p, a, c, e, uRopeA.w, uRopeMid.w, max(uRopeB.w * 0.55, uRopeMid.w * 0.9), uRopeB.w);
    d = meltIn(d, rope, 0.22, smoothstep(0.0, 0.024, uRopeA.w));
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

  vec3 fromBloom = p - uBloom.xyz;
  float bloomRim = clamp(uBloom.w, 0.0, 1.2) * exp(-dot(fromBloom, fromBloom) / 0.14);
  // Kept faint: a bright rim on the splat outlines it like glass.
  col += (sampleEnv(reflDir, 1.0) * 0.5 + vec3(0.12, 0.13, 0.15)) * pow(grazing, 3.0) * bloomRim;

  // The cut: a hot amber seam along the plane of the swipe, glowing inside the crack as it splits.
  float seamDist = abs(dot(uSeam.xyz, p) - uSeam.w);
  col += vec3(1.0, 0.55, 0.16) * (uSeamGlow * 3.5 * exp(-seamDist * seamDist / 0.00035)
                                + uSplit * 30.0 * exp(-seamDist * seamDist / 0.006));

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
