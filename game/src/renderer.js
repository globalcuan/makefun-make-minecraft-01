// The renderer: one textured, lit, fogged pass for the voxels, a full-screen sky with a
// moving sun and stars, drifting blocky clouds, a translucent water pass, a mining crack
// overlay, targeting outline and block debris. Chunks are meshed once and culled per frame.
import { BLOCKS, CHUNK, T, WORLD } from './config.js';
import { buildBlockMesh, buildChunk, debrisQuad } from './mesher.js';
import {
  cameraBasis, createProgram, frustumPlanes, lookAt, makeBuffer, multiply, perspective, sphereInFrustum,
} from './gl.js';
import { createRandom } from './random.js';
import { tileUv } from './textures.js';

const WORLD_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute vec3 aNormal;
attribute vec3 aShade;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uShift;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vUv;
varying vec3 vTint;
varying float vFog;
void main() {
  vec3 p = aPos + uShift;
  gl_Position = uViewProj * vec4(p, 1.0);
  vUv = aUv;
  vec3 n = normalize(aNormal);
  float diffuse = max(dot(n, uSunDir), 0.0);
  float bounce = max(dot(n, vec3(0.0, -uSunDir.y, 0.0)), 0.0) * 0.10;
  vTint = aShade * (uAmbient + uSunColor * (diffuse * 0.9 + bounce) + vec3(0.03));
  float d = distance(p, uCamPos);
  vFog = clamp((d - uFogNear) / max(uFogFar - uFogNear, 0.001), 0.0, 1.0);
}
`;

const WORLD_FS = `
precision mediump float;
uniform sampler2D uTex;
uniform vec4 uTint;
uniform vec3 uFogColor;
varying vec2 vUv;
varying vec3 vTint;
varying float vFog;
void main() {
  vec4 texel = texture2D(uTex, vUv);
  if (texel.a < 0.02) discard;
  vec3 col = texel.rgb * vTint * uTint.rgb;
  col = mix(col, uFogColor, vFog);
  gl_FragColor = vec4(col, texel.a * uTint.a);
}
`;

const SKY_VS = `
attribute vec2 aClip;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTanHalf;
uniform float uAspect;
varying vec3 vDir;
void main() {
  vDir = normalize(uForward + uRight * aClip.x * uTanHalf * uAspect + uUp * aClip.y * uTanHalf);
  gl_Position = vec4(aClip, 1.0, 1.0);
}
`;

const SKY_FS = `
precision mediump float;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
varying vec3 vDir;
float hash31(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, smoothstep(-0.02, 0.78, up));
  col = mix(uGround, col, smoothstep(-0.5, -0.03, up));
  float sd = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 1100.0) * 2.2 + pow(sd, 26.0) * 0.30 + pow(sd, 5.0) * 0.10);
  float stars = smoothstep(0.9972, 1.0, hash31(floor(d * 260.0))) * uNight * smoothstep(0.02, 0.2, up);
  col += vec3(stars) * 1.4;
  gl_FragColor = vec4(col, 1.0);
}
`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
uniform vec3 uOrigin;
uniform float uScale;
void main() {
  vec3 p = uOrigin + (aPos - 0.5) * uScale + 0.5;
  gl_Position = uViewProj * vec4(p, 1.0);
}
`;

const LINE_FS = `
precision mediump float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }
`;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smoothstep = (e0, e1, v) => {
  const t = clamp01((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const scale3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/**
 * Colours and light for a moment of the day cycle. `t` runs 0 (midnight) to 1 (next midnight).
 * Sun direction rises in the east, arcs overhead and sets in the west, with a little north tilt.
 */
export function skyPalette(t) {
  const a = (t - 0.25) * Math.PI * 2;
  const sunDir = [Math.cos(a), Math.sin(a), 0.3];
  const len = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
  sunDir[0] /= len;
  sunDir[1] /= len;
  sunDir[2] /= len;
  const elevation = sunDir[1];
  const day = smoothstep(-0.09, 0.34, elevation);
  const sunset = Math.max(0, 1 - Math.abs(elevation) / 0.36) * (1 - day * 0.45);
  const night = 1 - smoothstep(-0.28, 0.03, elevation);

  let zenith = mix([0.022, 0.035, 0.105], [0.20, 0.44, 0.78], day);
  let horizon = mix([0.055, 0.075, 0.16], [0.70, 0.84, 0.93], day);
  let ground = mix([0.03, 0.04, 0.09], [0.40, 0.47, 0.53], day);
  zenith = mix(zenith, [0.31, 0.24, 0.42], sunset * 0.7);
  horizon = mix(horizon, [0.98, 0.56, 0.29], sunset * 0.9);
  ground = mix(ground, [0.52, 0.30, 0.20], sunset * 0.8);

  const sunColor = mix([1.0, 0.96, 0.86], [1.0, 0.58, 0.28], sunset);
  const lightStrength = 0.22 + 0.78 * day;
  const lightColor = scale3(sunColor, 0.52 * lightStrength);
  let ambient = mix([0.17, 0.20, 0.30], [0.42, 0.47, 0.55], day);
  ambient = mix(ambient, [0.42, 0.31, 0.28], sunset * 0.55);
  return {
    sunDir,
    zenith,
    horizon,
    ground,
    sunColor,
    lightColor,
    ambient,
    fog: horizon,
    day,
    sunset,
    night,
  };
}

const CUBE_LINES = (() => {
  const p = [
    [0, 0, 0], [1, 0, 0], [1, 0, 0], [1, 0, 1], [1, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 0],
    [0, 1, 0], [1, 1, 0], [1, 1, 0], [1, 1, 1], [1, 1, 1], [0, 1, 1], [0, 1, 1], [0, 1, 0],
    [0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 0], [1, 0, 1], [1, 1, 1], [0, 0, 1], [0, 1, 1],
  ];
  return new Float32Array(p.flat());
})();

const SKY_QUAD = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);

export function createRenderer(canvas, world, atlas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
  if (!gl) throw new Error('This browser did not give us a WebGL context.');

  const worldProgram = createProgram(gl, WORLD_VS, WORLD_FS);
  const skyProgram = createProgram(gl, SKY_VS, SKY_FS);
  const lineProgram = createProgram(gl, LINE_VS, LINE_FS);

  const worldLoc = {
    aPos: gl.getAttribLocation(worldProgram, 'aPos'),
    aUv: gl.getAttribLocation(worldProgram, 'aUv'),
    aNormal: gl.getAttribLocation(worldProgram, 'aNormal'),
    aShade: gl.getAttribLocation(worldProgram, 'aShade'),
    uViewProj: gl.getUniformLocation(worldProgram, 'uViewProj'),
    uCamPos: gl.getUniformLocation(worldProgram, 'uCamPos'),
    uSunDir: gl.getUniformLocation(worldProgram, 'uSunDir'),
    uSunColor: gl.getUniformLocation(worldProgram, 'uSunColor'),
    uAmbient: gl.getUniformLocation(worldProgram, 'uAmbient'),
    uShift: gl.getUniformLocation(worldProgram, 'uShift'),
    uFogNear: gl.getUniformLocation(worldProgram, 'uFogNear'),
    uFogFar: gl.getUniformLocation(worldProgram, 'uFogFar'),
    uTex: gl.getUniformLocation(worldProgram, 'uTex'),
    uTint: gl.getUniformLocation(worldProgram, 'uTint'),
    uFogColor: gl.getUniformLocation(worldProgram, 'uFogColor'),
  };
  const skyLoc = {
    aClip: gl.getAttribLocation(skyProgram, 'aClip'),
    uForward: gl.getUniformLocation(skyProgram, 'uForward'),
    uRight: gl.getUniformLocation(skyProgram, 'uRight'),
    uUp: gl.getUniformLocation(skyProgram, 'uUp'),
    uTanHalf: gl.getUniformLocation(skyProgram, 'uTanHalf'),
    uAspect: gl.getUniformLocation(skyProgram, 'uAspect'),
    uZenith: gl.getUniformLocation(skyProgram, 'uZenith'),
    uHorizon: gl.getUniformLocation(skyProgram, 'uHorizon'),
    uGround: gl.getUniformLocation(skyProgram, 'uGround'),
    uSunDir: gl.getUniformLocation(skyProgram, 'uSunDir'),
    uSunColor: gl.getUniformLocation(skyProgram, 'uSunColor'),
    uNight: gl.getUniformLocation(skyProgram, 'uNight'),
  };
  const lineLoc = {
    aPos: gl.getAttribLocation(lineProgram, 'aPos'),
    uViewProj: gl.getUniformLocation(lineProgram, 'uViewProj'),
    uOrigin: gl.getUniformLocation(lineProgram, 'uOrigin'),
    uScale: gl.getUniformLocation(lineProgram, 'uScale'),
    uColor: gl.getUniformLocation(lineProgram, 'uColor'),
  };

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  const skyBuffer = makeBuffer(gl, SKY_QUAD);
  const lineBuffer = makeBuffer(gl, CUBE_LINES);
  const crackBuffer = gl.createBuffer();
  const cloudBuffer = gl.createBuffer();
  const debrisBuffer = gl.createBuffer();

  const chunks = new Map();
  const clouds = [];
  const cloudRandom = createRandom(5150);
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: -30 + cloudRandom() * 250,
      y: 60 + cloudRandom() * 3.5,
      z: -50 + cloudRandom() * 205,
      w: 7 + cloudRandom() * 17,
      h: 1.8 + cloudRandom() * 2.6,
      d: 5 + cloudRandom() * 13,
    });
  }

  let cloudVerts = new Float32Array(0);
  let debrisVerts = new Float32Array(0);
  let width = 0;
  let height = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const w = Math.max(2, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(2, Math.floor(canvas.clientHeight * dpr));
    if (w === width && h === height) return;
    canvas.width = w;
    canvas.height = h;
    width = w;
    height = h;
    gl.viewport(0, 0, w, h);
  }

  function chunkKey(cx, cy, cz) {
    return `${cx},${cy},${cz}`;
  }

  function uploadChunk(key) {
    const [cx, cy, cz] = key.split(',').map(Number);
    const built = buildChunk(world, cx, cy, cz);
    let entry = chunks.get(key);
    if (!entry) {
      entry = { solid: null, solidCount: 0, liquid: null, liquidCount: 0 };
      chunks.set(key, entry);
    }
    for (const layer of ['solid', 'liquid']) {
      const data = built[layer];
      const bufferKey = `${layer}Buffer`;
      if (entry[bufferKey]) {
        gl.deleteBuffer(entry[bufferKey]);
        entry[bufferKey] = null;
      }
      entry[`${layer}Count`] = data ? data.length / 11 : 0;
      if (data) entry[bufferKey] = makeBuffer(gl, data);
    }
    entry.key = [cx, cy, cz];
    if (!entry.solidCount && !entry.liquidCount) {
      chunks.delete(key);
    }
  }

  function rebuildAll() {
    for (let cy = 0; cy < WORLD.sy / CHUNK; cy += 1) {
      for (let cz = 0; cz < WORLD.sz / CHUNK; cz += 1) {
        for (let cx = 0; cx < WORLD.sx / CHUNK; cx += 1) uploadChunk(chunkKey(cx, cy, cz));
      }
    }
    world.dirty.clear();
  }

  function updateDirty(limit = 6) {
    let done = 0;
    for (const key of world.dirty) {
      world.dirty.delete(key);
      uploadChunk(key);
      done += 1;
      if (done >= limit) break;
    }
    return done;
  }

  function pushBox(verts, cx, cy, cz, w, h, d, tile, shade) {
    const faces = [
      { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.86 },
      { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.7 },
      { n: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], s: 1.0 },
      { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.66 },
      { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.92 },
      { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.78 },
    ];
    const uv = tileUv(tile);
    const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]];
    for (const face of faces) {
      for (let tri = 0; tri < 6; tri += 1) {
        const ci = tri < 3 ? tri : [0, 2, 3][tri - 3];
        const p = face.corners[ci];
        const cuv = uvs[ci];
        verts.push(
          cx + (p[0] - 0.5) * w, cy + (p[1] - 0.5) * h, cz + (p[2] - 0.5) * d,
          cuv[0] === 0 ? uv.u0 : uv.u1,
          cuv[1] === 0 ? uv.v0 : uv.v1,
          face.n[0], face.n[1], face.n[2],
          face.s * shade, face.s * shade, face.s * shade,
        );
      }
    }
  }

  function buildClouds() {
    const verts = [];
    for (const c of clouds) pushBox(verts, c.x, c.y, c.z, c.w, c.h, c.d, T.cloud, 1.12);
    cloudVerts = new Float32Array(verts);
  }

  function driftClouds(dt) {
    for (const c of clouds) {
      c.x += dt * 1.5;
      if (c.x > 220) c.x -= 270;
    }
    buildClouds();
  }

  // Vertex layout: position (3), atlas uv (2), normal (3), baked shade (3) = 11 floats.
  const STRIDE = 11 * 4;
  function drawVerts(buffer, count) {
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(worldLoc.aPos);
    gl.vertexAttribPointer(worldLoc.aPos, 3, gl.FLOAT, false, STRIDE, 0);
    gl.enableVertexAttribArray(worldLoc.aUv);
    gl.vertexAttribPointer(worldLoc.aUv, 2, gl.FLOAT, false, STRIDE, 12);
    gl.enableVertexAttribArray(worldLoc.aNormal);
    gl.vertexAttribPointer(worldLoc.aNormal, 3, gl.FLOAT, false, STRIDE, 20);
    gl.enableVertexAttribArray(worldLoc.aShade);
    gl.vertexAttribPointer(worldLoc.aShade, 3, gl.FLOAT, false, STRIDE, 32);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  function drawSky(basis, palette, aspect) {
    gl.useProgram(skyProgram);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(skyLoc.aClip);
    gl.vertexAttribPointer(skyLoc.aClip, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(skyLoc.uForward, basis.forward);
    gl.uniform3fv(skyLoc.uRight, basis.right);
    gl.uniform3fv(skyLoc.uUp, basis.up);
    gl.uniform1f(skyLoc.uTanHalf, Math.tan(basis.fov / 2));
    gl.uniform1f(skyLoc.uAspect, aspect);
    gl.uniform3fv(skyLoc.uZenith, palette.zenith);
    gl.uniform3fv(skyLoc.uHorizon, palette.horizon);
    gl.uniform3fv(skyLoc.uGround, palette.ground);
    gl.uniform3fv(skyLoc.uSunDir, palette.sunDir);
    gl.uniform3fv(skyLoc.uSunColor, palette.sunColor);
    gl.uniform1f(skyLoc.uNight, palette.night);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function beginWorldPass(viewProj, camPos, palette) {
    gl.useProgram(worldProgram);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(worldLoc.uTex, 0);
    gl.uniformMatrix4fv(worldLoc.uViewProj, false, viewProj);
    gl.uniform3fv(worldLoc.uCamPos, camPos);
    gl.uniform3fv(worldLoc.uSunDir, palette.sunDir);
    gl.uniform3fv(worldLoc.uSunColor, palette.lightColor);
    gl.uniform3fv(worldLoc.uAmbient, palette.ambient);
    gl.uniform3fv(worldLoc.uFogColor, palette.fog);
    gl.uniform1f(worldLoc.uFogNear, 46);
    gl.uniform1f(worldLoc.uFogFar, 172);
    gl.uniform4f(worldLoc.uTint, 1, 1, 1, 1);
    gl.uniform3f(worldLoc.uShift, 0, 0, 0);
  }

  /**
   * Paint a frame. `scene` holds the camera, time of day, the targeted block, the mining
   * stage, and block debris.
   */
  function draw(scene) {
    resize();
    const { camera } = scene;
    const palette = skyPalette(scene.timeOfDay);
    const aspect = width / height;
    const eye = [camera.x, camera.y, camera.z];
    const basis = cameraBasis(camera.yaw, camera.pitch, camera.roll);
    basis.fov = camera.fov;
    camera.basis = basis;
    const view = lookAt(eye, [eye[0] + basis.forward[0], eye[1] + basis.forward[1], eye[2] + basis.forward[2]], basis.up);
    const proj = perspective(camera.fov, aspect, 0.08, 420);
    const viewProj = multiply(proj, view);
    const planes = frustumPlanes(viewProj);

    gl.clearColor(palette.horizon[0], palette.horizon[1], palette.horizon[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawSky(basis, palette, aspect);

    beginWorldPass(viewProj, eye, palette);

    // Drifting clouds first: they sit above the island.
    if (cloudVerts.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, cloudVerts, gl.DYNAMIC_DRAW);
      drawVerts(cloudBuffer, cloudVerts.length / 11);
    }

    // Opaque chunks, nearest and in view only.
    for (const entry of chunks.values()) {
      if (!entry.solidCount) continue;
      const [cx, cy, cz] = entry.key;
      const x = cx * CHUNK + CHUNK / 2;
      const y = cy * CHUNK + CHUNK / 2;
      const z = cz * CHUNK + CHUNK / 2;
      if (!sphereInFrustum(planes, x, y, z, 14)) continue;
      drawVerts(entry.solidBuffer, entry.solidCount);
    }

    // Mining cracks, painted just over the block's own faces.
    if (scene.target && scene.target.stage >= 0) {
      const { x, y, z, id, stage } = scene.target;
      const mesh = buildBlockMesh(id, x, y, z, T.crack0 + Math.min(3, stage));
      gl.bindBuffer(gl.ARRAY_BUFFER, crackBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -1);
      gl.uniform4f(worldLoc.uTint, 1, 1, 1, 1);
      drawVerts(crackBuffer, mesh.length / 11);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // Block debris: camera-facing bits of the block just broken.
    if (scene.debris.length) {
      const verts = [];
      for (const bit of scene.debris) {
        const quads = debrisQuad(bit.tile, bit.x, bit.y, bit.z, bit.size, basis.right, basis.up);
        for (const q of quads) verts.push(q[0], q[1], q[2], q[3], q[4], 0, 0, 1, 1, 1, 1);
      }
      debrisVerts = new Float32Array(verts);
      gl.bindBuffer(gl.ARRAY_BUFFER, debrisBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, debrisVerts, gl.DYNAMIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform4f(worldLoc.uTint, 1, 1, 1, 0.95);
      drawVerts(debrisBuffer, debrisVerts.length / 11);
      gl.disable(gl.BLEND);
    }

    // Translucent pond water.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const entry of chunks.values()) {
      if (!entry.liquidCount) continue;
      const [cx, cy, cz] = entry.key;
      const x = cx * CHUNK + CHUNK / 2;
      const y = cy * CHUNK + CHUNK / 2;
      const z = cz * CHUNK + CHUNK / 2;
      if (!sphereInFrustum(planes, x, y, z, 14)) continue;
      gl.uniform4f(worldLoc.uTint, 1, 1, 1, 0.94);
      drawVerts(entry.liquidBuffer, entry.liquidCount);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform4f(worldLoc.uTint, 1, 1, 1, 1);

    // Targeting outline.
    if (scene.target) {
      gl.useProgram(lineProgram);
      gl.enable(gl.DEPTH_TEST);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
      gl.enableVertexAttribArray(lineLoc.aPos);
      gl.vertexAttribPointer(lineLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(lineLoc.uViewProj, false, viewProj);
      gl.uniform3f(lineLoc.uOrigin, scene.target.x, scene.target.y, scene.target.z);
      gl.uniform1f(lineLoc.uScale, 1.006);
      const pulse = 0.72 + 0.22 * Math.sin(performance.now() / 260);
      gl.uniform4f(lineLoc.uColor, 1.0, 0.95, 0.82, pulse);
      gl.drawArrays(gl.LINES, 0, CUBE_LINES.length / 3);
    }
  }

  rebuildAll();
  buildClouds();

  return {
    draw,
    updateDirty,
    rebuildAll,
    driftClouds,
    debug: { gl, worldProgram, worldLoc, texture, chunks },
    dispose() {
      for (const entry of chunks.values()) {
        if (entry.solidBuffer) gl.deleteBuffer(entry.solidBuffer);
        if (entry.liquidBuffer) gl.deleteBuffer(entry.liquidBuffer);
      }
      chunks.clear();
    },
  };
}
