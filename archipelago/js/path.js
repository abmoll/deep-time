/* Shared era-matched walking path. The rail route stays outside this module;
   only the look of the path is built here, for the islands and the Long Walk. */
import * as THREE from "three";

const TEX = new URL("../textures/", import.meta.url);
const OLD = new URL("../assets/textures/", import.meta.url);

const STYLES = {
  Cosmos: { file: "dark_rock", base: TEX, color: 0xd5cfc6, repeat: 0.42, grit: 0x8d8680, tuft: false },
  Earth: { file: "basalt", base: TEX, color: 0xe4d2c4, repeat: 0.38, grit: 0x6a5348, tuft: false, slabs: true },
  Life: { file: "sand_diff.webp", base: OLD, color: 0xfff6e4, repeat: 0.55, grit: 0xcbb892, tuft: true, single: true },
  "Hominid Era": { file: "dry", base: TEX, color: 0x8d6234, repeat: 0.48, grit: 0x6e4a28, tuft: true },
  "Early Civilizations": { file: "cobblestone_floor_08", base: TEX, color: 0xffffff, repeat: 0.34, grit: 0x9a958c, tuft: true },
  Modern: { file: "brick_pavement_02", base: TEX, color: 0xf2ebe4, repeat: 0.36, grit: 0x6e6762, tuft: false },
};

const INNER = 0.78;
const OUTER = 1.22;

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
  const wantNormal = tier !== "phone";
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
      if (wantNormal) {
        jobs.push(loadTex(new URL(style.file + "_nor.webp", style.base).href, L, anisotropy).then((tex) => { pack.nor = tex; }));
      }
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
    normalMap: pack.nor || null,
    roughness: pack.rough ? 1 : 0.92,
    metalness: 0.02,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  if (pack.nor) mat.normalScale = new THREE.Vector2(0.7, 0.7);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float pathAlpha;\nvarying float vPathAlpha;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPathAlpha = pathAlpha;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vPathAlpha;")
      .replace("#include <dithering_fragment>", "gl_FragColor.a *= vPathAlpha;\n#include <dithering_fragment>");
  };
  mat.customProgramCacheKey = () => "era-path-" + era + "-" + (tier || "");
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

function ribbonGeometry(pts, groundY, repeat) {
  const n = pts.length;
  const cols = 4;
  const pos = new Float32Array(n * cols * 3);
  const uv = new Float32Array(n * cols * 2);
  const alpha = new Float32Array(n * cols);
  const idx = [];
  const widths = [-OUTER, -INNER, INNER, OUTER];
  const alphas = [0, 1, 1, 0];
  let dist = 0;
  for (let i = 0; i < n; i++) {
    if (i) dist += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const side = sideAt(pts, i);
    const y = pointY(pts[i], groundY) + 0.038;
    for (let c = 0; c < cols; c++) {
      const k = i * cols + c;
      pos[k * 3] = pts[i].x + side.sx * widths[c];
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = pts[i].z + side.sz * widths[c];
      uv[k * 2] = dist * repeat;
      uv[k * 2 + 1] = (widths[c] + OUTER) / (OUTER * 2);
      alpha[k] = alphas[c];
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
  geo.setAttribute("pathAlpha", new THREE.BufferAttribute(alpha, 1));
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
  const step = phone ? 1.55 : 1.05;
  const pebbles = [];
  const tufts = [];
  let dist = 0;
  let next = 0.4;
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
        const jitter = (hash(next * 13.1 + sgn * 3.7) - 0.5) * 0.28;
        const out = INNER + 0.18 + hash(next * 7.3 + sgn) * 0.42;
        pebbles.push({
          x: x + side.sx * sgn * (out + jitter),
          y: y + 0.03,
          z: z + side.sz * sgn * (out + jitter),
          s: 0.07 + hash(next * 4.2 + sgn * 9) * 0.08,
          r: hash(next * 2.2 + sgn) * Math.PI,
        });
        if (style.tuft && hash(next * 5.5 + sgn * 1.7) > 0.42) {
          tufts.push({
            x: x + side.sx * sgn * (out + 0.22),
            y,
            z: z + side.sz * sgn * (out + 0.22),
            s: 0.7 + hash(next * 8.8) * 0.5,
            r: hash(next * 1.4 + sgn) * Math.PI,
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
  if (tufts.length) {
    const geo = new THREE.PlaneGeometry(0.16, 0.28);
    geo.translate(0, 0.14, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: run.era === "Hominid Era" ? 0xc6b15a : 0x4f9a45,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, tufts.length * 2);
    tufts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.r, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i * 2, dummy.matrix);
      dummy.rotation.y = p.r + Math.PI / 2;
      dummy.updateMatrix();
      mesh.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  if (style.slabs) scatterSlabs(group, run, groundY, tier);
}

function scatterSlabs(group, run, groundY, tier) {
  const slabs = [];
  let dist = 0;
  const step = tier === "phone" ? 1.15 : 0.95;
  let next = 0.2;
  for (let i = 1; i < run.pts.length; i++) {
    const a = run.pts[i - 1];
    const b = run.pts[i];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    while (next <= dist + seg) {
      const t = seg < 1e-4 ? 0 : (next - dist) / seg;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const side = sideAt(run.pts, i);
      const y = pointY({ x, z, y: a.y }, groundY);
      const wobble = (hash(next * 9.1) - 0.5) * 0.18;
      slabs.push({ x: x + side.sx * wobble, y: y + 0.05, z: z + side.sz * wobble, r: Math.atan2(side.tx, side.tz) });
      next += step;
    }
    dist += seg;
  }
  if (!slabs.length) return;
  const geo = new THREE.CylinderGeometry(0.34, 0.38, 0.06, 7);
  const mat = new THREE.MeshStandardMaterial({ color: 0x5c534c, roughness: 0.88, metalness: 0.04 });
  const pack = maps.Earth;
  if (pack && pack.diff) {
    mat.map = pack.diff;
    mat.color = new THREE.Color(0xf0e2d6);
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
  group.add(mesh);
}

export function rebuildEraPath(group, pts, opts) {
  opts = opts || {};
  clearGroup(group);
  if (!pts || pts.length < 2) return;
  const groundY = opts.groundY;
  const tier = opts.tier || "high";
  const runs = runsFromRail(pts);
  for (const run of runs) {
    const style = STYLES[run.era];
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
