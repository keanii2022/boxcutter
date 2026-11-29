// Not used by the studio-void version. Kept for when the box goes back over real footage:
// it remaps a playing plate video into the same equirect env target the goo samples.
import * as THREE from 'three';
import { quadVertex } from './goo-shaders.js';

export function createPlateEnv(renderer, video, envTarget, horizonFromTop) {
  const videoTexture = new THREE.VideoTexture(video);
  videoTexture.colorSpace = THREE.SRGBColorSpace;
  const posterTexture = new THREE.TextureLoader().load(video.poster, () => refresh());
  posterTexture.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.ShaderMaterial({
    uniforms: { uPlate: { value: posterTexture }, uHorizon: { value: 1 - horizonFromTop } },
    vertexShader: quadVertex,
    // Latitude is split at the plate's horizon; the plate is mirror-tiled four times so the wrap has
    // no seam; near-white pixels are pushed into HDR because the SDR plate clips its lights.
    fragmentShader: /* glsl */ `
      uniform sampler2D uPlate;
      uniform float uHorizon;
      varying vec2 vNdc;
      void main() {
        vec2 uv = vNdc * 0.5 + 0.5;
        float px = 1.0 - abs(mod(uv.x * 4.0, 2.0) - 1.0);
        float py = uv.y > 0.5 ? mix(uHorizon, 1.0, (uv.y - 0.5) * 2.0) : uHorizon * uv.y * 2.0;
        vec3 c = texture2D(uPlate, vec2(px, py)).rgb;
        float pole = smoothstep(0.7, 0.97, abs(uv.y * 2.0 - 1.0));
        if (pole > 0.0) {
          vec3 ring = vec3(0.0);
          for (int i = 0; i < 8; i++) ring += texture2D(uPlate, vec2((float(i) + 0.5) / 8.0, py)).rgb;
          c = mix(c, ring / 8.0, pole);
        }
        float hot = smoothstep(0.78, 1.0, dot(c, vec3(0.2126, 0.7152, 0.0722)));
        gl_FragColor = vec4(c * (1.0 + 40.0 * hot * hot), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  function refresh() {
    renderer.setRenderTarget(envTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
  }

  video.addEventListener('playing', () => { material.uniforms.uPlate.value = videoTexture; });
  return {
    refresh,
    isPlaying: () => video.readyState >= 2 && !video.paused,
  };
}
