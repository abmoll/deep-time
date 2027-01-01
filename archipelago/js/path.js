/* Shared era-matched walking path. The rail route stays outside this module;
   only the look of the path is built here, for the islands and the Long Walk. */
import * as THREE from "three";

const TEX = new URL("../textures/", import.meta.url);
const OLD = new URL("../assets/textures/", import.meta.url);

const STYLES = {
  Cosmos: { file: "dark_rock", base: TEX, color: 0xf4f0ea, lift: 0.34, repeat: 0.85, grit: 0xd4cdc4, wear: 0.04, bits: "chips", ground: [0.20, 0.20, 0.26], margin: [0.58, 0.56, 0.52], sheen: 0.12, tone: [0.70, 0.68, 0.64], steady: 0.82 },
  Earth: { file: "basalt", base: TEX, color: 0xc8c2ba, lift: 0.12, repeat: 0.7, grit: 0x8d8680, wear: 0.04, bits: "basalt", ground: [0.34, 0.25, 0.20], margin: [0.48, 0.42, 0.36], tone: [0.40, 0.38, 0.36], steady: 0.86 },
  Life: { file: "sand_diff.webp", base: OLD, color: 0xfff6e8, lift: 0.02, repeat: 0.7, grit: 0xe6d3ae, single: true, wear: 0.06, bits: "sand", ground: [0.42, 0.38, 0.22], margin: [0.78, 0.70, 0.48], tone: [0.84, 0.76, 0.56], steady: 0.84 },
  "Hominid Era": { file: "dry", base: TEX, color: 0xfff1d2, lift: 0.18, repeat: 0.55, grit: 0xe8d2a4, wear: 0.08, bits: "gravel", ground: [0.65, 0.52, 0.31], margin: [0.78, 0.68, 0.48], tone: [0.70, 0.62, 0.46], steady: 0.88 },
  "Early Civilizations": { file: "cobblestone_floor_08", base: TEX, color: 0xffffff, lift: 0.02, repeat: 0.38, grit: 0xc8c2b8, wear: 0.04, bits: "chips", ground: [0.47, 0.43, 0.24], margin: [0.70, 0.64, 0.46], tone: [0.62, 0.58, 0.52], steady: 0.86 },
  Modern: { file: "brick_pavement_02", base: TEX, color: 0xfff4ee, lift: 0.04, repeat: 0.42, grit: 0xb7aea6, wear: 0.03, bits: "brick", ground: [0.42, 0.56, 0.32], margin: [0.58, 0.46, 0.40], tone: [0.46, 0.32, 0.28], steady: 0.86 },
};

const CORE = 0.9;
const SHOULDER = 1.16;
const OUTER = 1.64;

let surfacePromise = null;
const maps = {};

function loadTex(url, colorSpace, anisotropy) {
  return new THREE.TextureLoader().loadAsync(url).then((tex) => {
    tex.colorSpace = colorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    return tex;
  }).catch(() => null);
}

export function loadPathSurfaces(tier) {
  if (surfacePromise) return surfacePromise;
  const anisotropy = tier === "phone" ? 2 : 4;
  const S = THREE.SRGBColorSpace;
  const L = THREE.LinearSRGBColorSpace;
  const jobs = [];
  for (const [era, style] of Object.entries(STYLES)) {
    const pack = { diff: null, nor: null, rough: null };
    maps[era] = pack;
    if (style.single) {
      jobs.push(loadTex(new URL(style.file, style.base).href, S, anisotropy).then((tex) => { pack.diff = tex; }));
    } else {
      jobs.push(loadTex(new URL(style.file + "_diff.webp", style.base).href, S, anisotropy).then((tex) => { pack.diff = tex; }));
      jobs.push(loadTex(new URL(style.file + "_rough.webp", style.base).href, L, anisotropy).then((tex) => { pack.rough = tex; }));
    }
  }
  surfacePromise = Promise.all(jobs).then(() => maps);
  return surfacePromise;
}

function pathMaterial(era, tier) {
  const style = STYLES[era] || STYLES.Life;
  const pack = maps[era] || {};
  const mat = new THREE.MeshStandardMaterial({
    color: style.color,
    map: pack.diff || null,
    roughnessMap: pack.rough || null,
    normalMap: null,
    roughness: pack.rough ? 1 : 0.92,
    metalness: 0.02,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lift = style.lift || 0;
  const wear = style.wear || 0;
  const sheen = style.sheen || 0;
  const steady = style.steady || 0;
  const tone = style.tone || [0.6, 0.55, 0.45];
  const ground = style.ground || [0.45, 0.4, 0.3];
  const marginTint = style.margin || ground;
  if (sheen > 0) {
    mat.emissive = new THREE.Color(0xb7b1a8);
    mat.emissiveIntensity = 0.1;
  }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.pathLift = { value: lift };
    shader.uniforms.pathWear = { value: wear };
    shader.uniforms.pathSheen = { value: sheen };
    shader.uniforms.pathSteady = { value: steady };
    shader.uniforms.pathTone = { value: new THREE.Vector3(tone[0], tone[1], tone[2]) };
    shader.uniforms.pathGround = { value: new THREE.Vector3(ground[0], ground[1], ground[2]) };
    shader.uniforms.pathMargin = { value: new THREE.Vector3(marginTint[0], marginTint[1], marginTint[2]) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float pathSide;\nvarying float vPathSide;\nvarying vec2 vPathXZ;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPathSide = pathSide;\nvPathXZ = vec2(position.x, position.z);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vPathSide;
varying vec2 vPathXZ;
uniform float pathLift;
uniform float pathWear;
uniform float pathSheen;
uniform float pathSteady;
uniform vec3 pathTone;
uniform vec3 pathGround;
uniform vec3 pathMargin;
float pathHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pathNoise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = pathHash(i);
  float b = pathHash(i + vec2(1.0, 0.0));
  float c = pathHash(i + vec2(0.0, 1.0));
  float d = pathHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`)
      .replace("#include <dithering_fragment>", `
float side = abs(vPathSide);
float n = pathNoise(vPathXZ * 2.15);
float n2 = pathNoise(vPathXZ * 5.4 + 3.6);
float n3 = pathNoise(vPathXZ * 11.5 + 7.2);
float jag = (n - 0.5) * 0.38 + (n2 - 0.5) * 0.2 + (n3 - 0.5) * 0.08;
float broken = side + jag;
float alpha = 1.0 - smoothstep(0.52, 1.01, broken);
if (alpha < 0.015) discard;
float lum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
gl_FragColor.rgb = mix(gl_FragColor.rgb, pathTone * (0.84 + 0.22 * lum), pathSteady);
float margin = smoothstep(0.46, 0.6, side) * (1.0 - smoothstep(0.74, 0.98, broken));
gl_FragColor.rgb = mix(gl_FragColor.rgb, pathMargin, margin * 0.42);
gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.12 + vec3(0.045, 0.038, 0.024), margin * 0.55);
float rut = exp(-pow((side - 0.2) * 8.4, 2.0));
float center = 1.0 - smoothstep(0.0, 0.3, side);
gl_FragColor.rgb *= 1.0 - pathWear * (rut * 0.95 + center * 0.42);
gl_FragColor.rgb = gl_FragColor.rgb + (vec3(1.0) - gl_FragColor.rgb) * pathLift;
float dust = 0.55 + 0.45 * n2;
gl_FragColor.rgb += vec3(0.16, 0.15, 0.13) * pathSheen * dust * (1.0 - margin * 0.35);
float dissolve = smoothstep(0.5, 0.96, broken);
gl_FragColor.rgb = mix(gl_FragColor.rgb, pathGround, dissolve * 0.78);
gl_FragColor.a *= alpha;
#include <dithering_fragment>`);
  };
  mat.customProgramCacheKey = () => "era-path-worn-v4-" + era + "-" + (tier || "") + "-" + lift + "-" + wear + "-" + sheen + "-" + steady;
  return mat;
}

function sideAt(pts, i) {
  const prev = pts[Math.max(0, i - 1)];
  const next = pts[Math.min(pts.length - 1, i + 1)];
  let tx = next.x - prev.x;
  let tz = next.z - prev.z;
  const len = Math.hypot(tx, tz) || 1;
  tx /= len;
  tz /= len;
  return { sx: -tz, sz: tx, tx, tz };
}

function pointY(p, groundY) {
  if (p.y != null) return p.y;
  return groundY ? groundY(p.x, p.z, p) : 0;
}

function smoothRunPoints(pts, groundY, step) {
  if (!pts || pts.length < 3) return pts;
  const vectors = pts.map((p) => new THREE.Vector3(p.x, pointY(p, groundY), p.z));
  const curve = new THREE.CatmullRomCurve3(vectors, false, "centripetal", 0.35);
  const len = curve.getLength();
  const count = Math.max(pts.length, Math.ceil(len / step));
  const spaced = curve.getSpacedPoints(count);
  return spaced.map((p, i) => {
    const src = pts[Math.min(pts.length - 1, Math.round((i / count) * (pts.length - 1)))];
    return { x: p.x, y: p.y, z: p.z, era: src.era, bridge: false, stop: src.stop };
  });
}

function ribbonGeometry(pts, groundY, repeat) {
  const n = pts.length;
  const cols = 6;
  const pos = new Float32Array(n * cols * 3);
  const uv = new Float32Array(n * cols * 2);
  const sideAttr = new Float32Array(n * cols);
  const idx = [];
  const widths = [-OUTER, -SHOULDER, -CORE, CORE, SHOULDER, OUTER];
  let dist = 0;
  for (let i = 0; i < n; i++) {
    if (i) dist += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const side = sideAt(pts, i);
    const y = pointY(pts[i], groundY) + 0.038;
    const wide = 1 + 0.08 * Math.sin(dist * 0.31) + 0.05 * Math.sin(dist * 0.83 + 1.7);
    const edgeL = 0.1 * Math.sin(dist * 1.15 + 0.4) + 0.06 * Math.sin(dist * 2.4 + 1.1);
    const edgeR = 0.1 * Math.sin(dist * 1.27 + 2.2) + 0.06 * Math.sin(dist * 2.15 + 0.3);
    const outerL = OUTER * wide + edgeL;
    const outerR = OUTER * wide + edgeR;
    for (let c = 0; c < cols; c++) {
      const k = i * cols + c;
      let w = widths[c] * wide;
      if (c === 0) w = -outerL;
      if (c === 5) w = outerR;
      if (c === 1) w = -SHOULDER * wide - edgeL * 0.35;
      if (c === 4) w = SHOULDER * wide + edgeR * 0.35;
      const span = w < 0 ? outerL : outerR;
      pos[k * 3] = pts[i].x + side.sx * w;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = pts[i].z + side.sz * w;
      uv[k * 2] = dist * repeat;
      uv[k * 2 + 1] = (w + OUTER) / (OUTER * 2);
      sideAttr[k] = span > 1e-4 ? w / span : 0;
    }
    if (i < n - 1) {
      for (let c = 0; c < cols - 1; c++) {
        const a = i * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("pathSide", new THREE.BufferAttribute(sideAttr, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
    });
  }
}

function runsFromRail(pts) {
  const runs = [];
  let cur = null;
  for (const p of pts) {
    if (p.bridge || !p.era || !STYLES[p.era]) {
      cur = null;
      continue;
    }
    if (!cur || cur.era !== p.era) {
      cur = { era: p.era, pts: [] };
      runs.push(cur);
    }
    cur.pts.push(p);
  }
  return runs.filter((run) => run.pts.length >= 2);
}

function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function scatterEdges(group, run, groundY, tier) {
  const style = STYLES[run.era];
  const phone = tier === "phone";
  const step = phone ? 1.15 : 0.82;
  const pebbles = [];
  const bits = [];
  let dist = 0;
  let next = 0.35;
  for (let i = 1; i < run.pts.length; i++) {
    const a = run.pts[i - 1];
    const b = run.pts[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    while (next <= dist + seg) {
      const t = seg < 1e-4 ? 0 : (next - dist) / seg;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const side = sideAt(run.pts, i);
      const y = pointY({ x, z, y: a.y != null && b.y != null ? a.y + (b.y - a.y) * t : null }, groundY);
      for (const sgn of [-1, 1]) {
        const jitter = (hash(next * 13.1 + sgn * 3.7) - 0.5) * 0.18;
        const spill = 0.02 + hash(next * 7.3 + sgn) * 0.7;
        const out = CORE + spill;
        pebbles.push({
          x: x + side.sx * sgn * (out + jitter),
          y: y + 0.022,
          z: z + side.sz * sgn * (out + jitter),
          s: 0.05 + hash(next * 4.2 + sgn * 9) * 0.07,
          r: hash(next * 2.2 + sgn) * Math.PI,
        });
        if (hash(next * 9.4 + sgn) > 0.62) {
          pebbles.push({
            x: x + side.sx * sgn * (CORE + 0.18 + hash(next * 2.6) * 0.42) + side.tx * (hash(next) - 0.5) * 0.16,
            y: y + 0.018,
            z: z + side.sz * sgn * (CORE + 0.18 + hash(next * 2.6) * 0.42) + side.tz * (hash(next) - 0.5) * 0.16,
            s: 0.032 + hash(next * 5.1 + sgn) * 0.03,
            r: hash(next * 3.8) * Math.PI,
          });
        }
        if (hash(next * 3.3 + sgn) > 0.34) {
          bits.push({
            x: x + side.sx * sgn * (CORE + 0.08 + hash(next * 6.1 + sgn) * 0.58),
            y: y + 0.018,
            z: z + side.sz * sgn * (CORE + 0.08 + hash(next * 6.1 + sgn) * 0.58),
            s: 0.09 + hash(next * 2.8 + sgn) * 0.08,
            r: hash(next * 1.9 + sgn) * Math.PI,
          });
        }
      }
      next += step;
    }
    dist += seg;
  }
  const dummy = new THREE.Object3D();
  if (pebbles.length) {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: style.grit, roughness: 0.95, metalness: 0.02 });
    const mesh = new THREE.InstancedMesh(geo, mat, pebbles.length);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    pebbles.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.r * 0.3, p.r, p.r * 0.2);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  if (bits.length) {
    const kind = style.bits || "gravel";
    const geo = kind === "brick"
      ? new THREE.BoxGeometry(1.3, 0.28, 0.7)
      : kind === "sand"
        ? new THREE.SphereGeometry(1, 6, 4)
        : new THREE.DodecahedronGeometry(1, 0);
    const color = kind === "brick" ? 0x8d4a38 : kind === "sand" ? 0xe6d3a4 : kind === "basalt" ? 0x6e675f : style.grit;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.02 });
    const mesh = new THREE.InstancedMesh(geo, mat, bits.length);
    bits.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(kind === "sand" ? 0 : p.r * 0.4, p.r, 0);
      dummy.scale.set(p.s * (kind === "sand" ? 1.6 : 1.1), p.s * (kind === "sand" ? 0.28 : 0.45), p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  if (run.era === "Earth") scatterSlabs(group, run, groundY, tier);
}

function scatterSlabs(group, run, groundY, tier) {
  const slabs = [];
  let dist = 0;
  const step = tier === "phone" ? 1.15 : 0.95;
  let next = 0.2;
  const pathLift = 0.038;
  const slabHalf = 0.04;
  const seat = 0.004;
  for (let i = 1; i < run.pts.length; i++) {
    const a = run.pts[i - 1];
    const b = run.pts[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    while (next <= dist + seg) {
      const t = seg < 1e-4 ? 0 : (next - dist) / seg;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const side = sideAt(run.pts, i);
      const y = pointY({ x, z, y: a.y != null && b.y != null ? a.y + (b.y - a.y) * t : a.y }, groundY);
      const wobble = (hash(next * 9.1) - 0.5) * 0.18;
      slabs.push({
        x: x + side.sx * wobble,
        y: y + pathLift + slabHalf + seat,
        z: z + side.sz * wobble,
        r: Math.atan2(side.tx, side.tz),
      });
      next += step;
    }
    dist += seg;
  }
  if (!slabs.length) return;
  const geo = new THREE.CylinderGeometry(0.5, 0.54, 0.08, 7);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xcfc8be,
    roughness: 0.86,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const pack = maps.Earth;
  if (pack && pack.diff) {
    mat.map = pack.diff;
    mat.color = new THREE.Color(0xf0e8de);
    mat.emissive = new THREE.Color(0x3a342e);
    mat.emissiveIntensity = 0.18;
  }
  const mesh = new THREE.InstancedMesh(geo, mat, slabs.length);
  const dummy = new THREE.Object3D();
  slabs.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.r, 0);
    dummy.scale.set(1, 1, 0.82 + hash(i * 3.3) * 0.28);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.renderOrder = 3;
  group.add(mesh);
}

export function rebuildEraPath(group, pts, opts) {
  opts = opts || {};
  clearGroup(group);
  if (!pts || pts.length < 2) return;
  const groundY = opts.groundY;
  const tier = opts.tier || "high";
  const runs = runsFromRail(pts);
  const step = tier === "phone" ? 0.7 : 0.45;
  for (const run of runs) {
    const style = STYLES[run.era];
    run.pts = smoothRunPoints(run.pts, groundY, step);
    const mesh = new THREE.Mesh(ribbonGeometry(run.pts, groundY, style.repeat), pathMaterial(run.era, tier));
    mesh.renderOrder = 2;
    mesh.receiveShadow = true;
    group.add(mesh);
    scatterEdges(group, run, groundY, tier);
  }
}

export function pathEraNames() {
  return Object.keys(STYLES);
}
