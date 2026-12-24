/* Realistic foliage & rocks for the 3D walk.
   - Trees: bark-textured tapered trunks with a few branches, crowned by clusters of the real
     CC0 fern_02 model tilted outward, all instanced.
   - Ground ferns and boulders: compressed CC0 Poly Haven glTF models, drawn as InstancedMesh. */
import * as THREE from "three";

const TEX = new URL("../../archipelago/textures/", import.meta.url);
const MODELS = new URL("../../archipelago/models/", import.meta.url);

let gltfPromise = null;
function loadGltf(file) {
  if (!gltfPromise) {
    gltfPromise = Promise.all([
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
    ]);
  }
  return gltfPromise.then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    return loader.loadAsync(new URL(file, MODELS).href);
  });
}

/* Pull every mesh out of a glTF scene, bake node transforms, recentre on the footprint and
   put the lowest point at y = 0, then normalise so the largest horizontal size is 1. */
function extractParts(root, opts = {}) {
  root.updateMatrixWorld(true);
  const parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    parts.push({ geo, mat: o.material });
  });
  const box = new THREE.Box3();
  for (const p of parts) {
    p.geo.computeBoundingBox();
    box.union(p.geo.boundingBox);
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const k = 1 / (opts.byHeight ? size.y : Math.max(size.x, size.z));
  for (const p of parts) {
    p.geo.translate(-center.x, -box.min.y, -center.z);
    p.geo.scale(k, k, k);
    if (!p.geo.attributes.normal) p.geo.computeVertexNormals();
  }
  return { parts, height: size.y * k };
}

function tuneMaterial(mat, env = 0.5) {
  const m = mat.clone();
  m.envMapIntensity = env;
  if (m.alphaTest > 0 || m.transparent) {
    m.alphaTest = Math.max(m.alphaTest, 0.45);
    m.transparent = false;
    m.side = THREE.DoubleSide;
  }
  m.needsUpdate = true;
  return m;
}

function makeInstances(parts, matrices, name) {
  const group = new THREE.Group();
  group.name = name;
  for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geo, p.mat, Math.max(1, matrices.length));
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.count = matrices.length;
    im.instanceMatrix.needsUpdate = true;
    im.userData.scenery = true;
    im.frustumCulled = false;
    group.add(im);
  }
  return group;
}

const dummy = new THREE.Object3D();
function matrixAt(x, y, z, ry, s, sx = 1, sy = 1, tilt = 0, rz = 0) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(tilt, ry, rz);
  dummy.scale.set(s * sx, s * sy, s * sx);
  dummy.updateMatrix();
  return dummy.matrix.clone();
}

function taperedTrunk(rTop, rBottom, h, seed) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, 9, 5, false);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + h / 2) / h;
    const bend = 0.06 * h * t * t;
    const a = Math.atan2(z, x);
    const bump = 1 + 0.06 * Math.sin(a * 3 + seed) + 0.04 * Math.sin(y * 5 + seed * 2);
    pos.setXYZ(i, x * bump + bend, y, z * bump);
  }
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.6);
  g.computeVertexNormals();
  g.translate(0, h / 2, 0);
  return g;
}

export function buildNature(ctx) {
  const { scene, islands, natureSpots, tier, SURFACE, rand } = ctx;
  const phone = tier === "phone";
  const loader = new THREE.TextureLoader();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0xb8a898, roughness: 0.95, metalness: 0, envMapIntensity: 0.4 });
  const loadTex = (file, cs) =>
    loader.loadAsync(new URL(file, TEX).href).then((t) => {
      t.colorSpace = cs;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = phone ? 2 : 4;
      return t;
    });
  Promise.all([
    loadTex("bark_diff.webp", THREE.SRGBColorSpace),
    phone ? Promise.resolve(null) : loadTex("bark_nor.webp", THREE.LinearSRGBColorSpace),
    loadTex("bark_rough.webp", THREE.LinearSRGBColorSpace),
  ]).then(([d, n, r]) => {
    barkMat.map = d;
    if (n) barkMat.normalMap = n;
    barkMat.roughnessMap = r;
    barkMat.roughness = 1;
    barkMat.needsUpdate = true;
  }).catch((err) => console.warn("Bark textures did not load", err));

  const jobs = Promise.all([
    loadGltf("fern.glb"),
    loadGltf("rock_a.glb"),
    loadGltf("rock_b.glb"),
  ]).then(async ([fernG, rockAG, rockBG]) => {
    const fern = extractParts(fernG.scene);
    const rockA = extractParts(rockAG.scene);
    const rockB = extractParts(rockBG.scene);
    for (const set of [fern]) for (const p of set.parts) p.mat = tuneMaterial(p.mat, 0.45);
    for (const set of [rockA, rockB]) for (const p of set.parts) {
      p.mat = tuneMaterial(p.mat, 0.6);
      if (p.geo.attributes.color) p.geo.deleteAttribute("color");
    }

    // Leaf atlas from the shrub model (colour + alpha), reused for tree canopy cards.
    const trunkParts = [];
    const fernM = [];
    const rockAM = [];
    const rockBM = [];
    const crownM = [];

    const addTree = (isl, group, x, z, s, next) => {
      const h = 2.6 * s;
      const trunk = new THREE.Mesh(taperedTrunk(0.07 * s, 0.17 * s, h, x * 0.7 + z), barkMat);
      trunk.position.set(x, SURFACE, z);
      trunk.rotation.y = next() * Math.PI * 2;
      trunk.userData.scenery = true;
      group.add(trunk);
      trunkParts.push(trunk);
      // A few branches reaching into the crown.
      const nb = 3;
      for (let b = 0; b < nb; b++) {
        const a = (b / nb) * Math.PI * 2 + next();
        const bl = 0.9 * s;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.055 * s, bl, 5, 1), barkMat);
        br.position.set(x + Math.cos(a) * bl * 0.35, SURFACE + h * (0.62 + b * 0.08), z + Math.sin(a) * bl * 0.35);
        br.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
        br.userData.scenery = true;
        group.add(br);
      }
      // Crown: clusters of the real CC0 fern model, tilted outward, packed on a squashed dome,
      // Each crown cluster is a full fern rosette.
      const clusters = phone ? 9 : 14;
      for (let c = 0; c < clusters; c++) {
        const u = c / clusters;
        const a = c * 2.39996 + next() * 0.5;
        const rr = (c === 0 ? 0 : 0.3 + 0.7 * Math.sqrt(u)) * 0.8 * s;
        const yy = SURFACE + h * 0.66 + (c === 0 ? 0.55 : 0.35 - 0.5 * u) * s + (next() - 0.5) * 0.15 * s;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler((c === 0 ? 0 : 0.35 + next() * 0.45), a + Math.PI / 2 + next() * 0.6, 0, "YXZ")
        );
        const k = (1.05 + next() * 0.35) * s;
        m.compose(new THREE.Vector3(isl.cx + x + Math.cos(a) * rr, yy, isl.cz + z + Math.sin(a) * rr), q, new THREE.Vector3(k, k * 1.1, k));
        crownM.push(m);
      }
    };

    for (const isl of islands) {
      const entry = natureSpots[isl.name];
      const group = isl.group;
      const next = rand(isl.index * 31 + 11);
      const R = isl.rockR;
      const local = isl.local;
      if (entry) {
        for (const t of entry.trees) addTree(isl, group, t.x, t.z, t.s * 1.15, next);
        for (const f of entry.ferns) {
          fernM.push({ m: matrixAt(isl.cx + f.x, SURFACE - 0.02, isl.cz + f.z, next() * 6.28, 1.5 * f.s), group: null });
        }
      }
      const green = isl.name === "Life" || isl.name === "Early Civilizations" || isl.name === "Hominid Era";
      // Extra ferns and shrubs fill the green islands; boulders sit on every island's rim.
      if (green) {
        const nf = phone ? 6 : isl.name === "Life" ? 16 : 10;
        for (let i = 0; i < nf; i++) {
          const spot = ctx.clearSpot(local, R * 0.92, next, 2.6);
          if (!spot) continue;
          if (i % 3 === 2) fernM.push({ m: matrixAt(isl.cx + spot.x, SURFACE - 0.02, isl.cz + spot.z, next() * 6.28, 2.2 + next() * 0.8) });
          else fernM.push({ m: matrixAt(isl.cx + spot.x, SURFACE - 0.02, isl.cz + spot.z, next() * 6.28, 1.6 + next() * 1.4) });
        }
      }
      const nr = phone ? 3 : 6;
      for (let i = 0; i < nr; i++) {
        for (let t = 0; t < 30; t++) {
          const a = next() * Math.PI * 2;
          const r = R * (0.66 + next() * 0.14);
          const x = Math.cos(a) * r;
          const z = Math.sin(a) * r;
          if (ctx.inCorridor(local, x, z, 3.2)) continue;
          let ok = true;
          for (const p of local) if (Math.hypot(p.x - x, p.z - z) < 2.6) ok = false;
          if (!ok) continue;
          const s = 1.1 + next() * 1.6;
          const target = i % 2 ? rockBM : rockAM;
          target.push({ m: matrixAt(isl.cx + x, SURFACE - 0.15, isl.cz + z, next() * 6.28, s, 1, 0.8 + next() * 0.4) });
          break;
        }
      }
    }

    // Coastal rocky outcrops half-submerged in the sea along each island's irregular shoreline.
    const coastAM = [];
    const coastBM = [];
    const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    for (const isl of islands) {
      if (!isl.shoreRadiusAt) continue;
      const next = rand(isl.index * 53 + 7);
      const gates = [isl.inGate, isl.outGate].filter(Boolean).map((g) => Math.atan2(g.dir.z, g.dir.x));
      const nc = phone ? 7 : 13;
      for (let i = 0; i < nc; i++) {
        const a = ((i + 0.15 + next() * 0.7) / nc) * Math.PI * 2;
        // Keep bridge approaches and landings clear (about 9 units of clearance).
        const shore = isl.shoreRadiusAt(a, 0);
        if (gates.some((ga) => angDiff(a, ga) < 9 / shore + 0.06)) continue;
        const cluster = 1 + (next() < 0.45 ? 1 : 0);
        for (let c = 0; c < cluster; c++) {
          const aa = a + (c ? (next() - 0.5) * 0.12 : 0);
          const sr = isl.shoreRadiusAt(aa, 0);
          const rr = sr * (c ? 1.04 + next() * 0.08 : 1.0 + next() * 0.05);
          const s = (c ? 3.0 : 4.2) + next() * 3.4;
          const useB = (i + c) % 2 === 1;
          const h = s * (useB ? rockB.height : rockA.height);
          const y = -h * (0.3 + next() * 0.2);
          (useB ? coastBM : coastAM).push(matrixAt(isl.cx + Math.cos(aa) * rr, y, isl.cz + Math.sin(aa) * rr, next() * 6.28, s, 1, 0.85 + next() * 0.4, (next() - 0.5) * 0.2));
        }
      }
    }
    if (coastAM.length) scene.add(makeInstances(rockA.parts, coastAM, "nature-coast-rocks-a"));
    if (coastBM.length) scene.add(makeInstances(rockB.parts, coastBM, "nature-coast-rocks-b"));

    // Instanced ferns / shrubs / rocks live in world space directly under the scene.
    if (fernM.length) scene.add(makeInstances(fern.parts, fernM.map((e) => e.m), "nature-ferns"));
    if (crownM.length) scene.add(makeInstances(fern.parts, crownM, "nature-crowns"));
    if (rockAM.length) scene.add(makeInstances(rockA.parts, rockAM.map((e) => e.m), "nature-rocks-a"));
    if (rockBM.length) scene.add(makeInstances(rockB.parts, rockBM.map((e) => e.m), "nature-rocks-b"));
    scene.userData.nature = { ferns: fernM.length, crowns: crownM.length, rocks: rockAM.length + rockBM.length, fernH: fern.height };
  }).catch((err) => {
    console.warn("Nature models did not load", err);
  });
  return jobs;
}
