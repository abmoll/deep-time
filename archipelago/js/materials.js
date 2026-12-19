/* CC0 Poly Haven surfaces. Realistic-foundation pass: new 1K->WebP PBR sets in ../textures/
   (diffuse + normal + roughness), with the older ../assets/textures/ maps kept as a fallback. */
import * as THREE from "three";

const BASE = new URL("../assets/textures/", import.meta.url);
const NEW = new URL("../textures/", import.meta.url);
const registry = {
  rock: null,
  sand: null,
  terrains: [],
  moons: [],
  bridges: [],
  waters: [],
  ready: false,
  env: null,
};

function repeat(tex, x, y) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(x, y);
  return tex;
}

export function createRockMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.04,
    vertexColors: true,
  });
  registry.rock = mat;
  return mat;
}

export function createTerrainMaterial(era, hex) {
  const base = new THREE.Color(hex);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: era === "Cosmos" ? 0.28 : 0.86,
    metalness: era === "Cosmos" ? 0.62 : 0.02,
    emissive: base,
    emissiveIntensity: era === "Cosmos" ? 0.55 : era === "Earth" ? 0.22 : era === "Modern" ? 0.12 : 0.08,
    vertexColors: true,
  });
  mat.userData.era = era;
  registry.terrains.push(mat);
  return mat;
}

export function createSandMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xd8c49a,
    roughness: 0.95,
    metalness: 0,
  });
  registry.sand = mat;
  return mat;
}

export function rememberMoon(mesh) {
  registry.moons.push(mesh);
}

export function rememberBridgeMaterial(mat) {
  registry.bridges.push(mat);
}

export function rememberWater(ocean) {
  registry.waters.push(ocean);
}

export function surfaceRegistry() {
  return registry;
}

export function loadSurfaces(tier) {
  const loader = new THREE.TextureLoader();
  const anisotropy = tier === "ultra" ? 8 : tier === "high" ? 4 : 2;
  const wantNormal = tier !== "phone";
  const jobs = [];
  function load(file, colorSpace, rx, ry, base) {
    const url = new URL(file, base || BASE).href;
    const task = loader.loadAsync(url).then((tex) => {
      tex.colorSpace = colorSpace;
      tex.anisotropy = anisotropy;
      return repeat(tex, rx, ry);
    });
    jobs.push(task);
    task.catch(() => {});
    return task;
  }
  const S = THREE.SRGBColorSpace;
  const L = THREE.LinearSRGBColorSpace;
  // New PBR sets (each map gets its own repeat so tiling matches across maps).
  const set = (name, rx, ry) => ({
    diff: load(name + "_diff.webp", S, rx, ry, NEW),
    nor: wantNormal ? load(name + "_nor.webp", L, rx, ry, NEW) : null,
    rough: load(name + "_rough.webp", L, rx, ry, NEW),
  });
  const grass = set("grass", 9, 9);
  const basalt = set("basalt", 6, 6);
  // Earth only: cooling lava crust (diffuse + glowing-crack emissive + normal + roughness).
  const lava = set("lava", 5, 5);
  const lavaEmis = load("lava_emissive.webp", S, 5, 5, NEW);
  const dry = set("dry", 7, 7);
  // Life only: unique non-repeating forest-floor map, clamped and mapped once (0..1 UVs).
  const once = (file, cs) => {
    const task = loader.loadAsync(new URL(file, NEW).href).then((tex) => {
      tex.colorSpace = cs;
      tex.anisotropy = 4;
      tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(1, 1);
      return tex;
    });
    jobs.push(task);
    task.catch(() => {});
    return task;
  };
  const lifeGround = {
    diff: once("life_ground_diff.webp", S),
    nor: wantNormal ? once("life_ground_nor.webp", L) : null,
    rough: once("life_ground_rough.webp", L),
  };
  const planks = set("planks", 1, 1);
  const sky = loader.loadAsync(new URL("sky_env.webp", NEW).href).then((tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = S;
    return tex;
  });
  sky.catch(() => {});
  jobs.push(sky);
  const waterNor = wantNormal || true ? load("water_nor.webp", L, 1, 1, NEW) : null;

  // Legacy fallbacks.
  const oldRockDiff = load("rock_diff.webp", S, 3.5, 2.2);
  const oldRockNorP = wantNormal ? load("rock_nor.webp", L, 3.5, 2.2) : null;
  const sandDiff = load("sand_diff.webp", S, 6, 6);
  const earthDiff = load("earth_diff.webp", S, 5, 5);
  const volcanicDiff = load("volcanic_diff.webp", S, 4, 4);
  const moonDiff = load("moon.webp", S, 1, 1);
  const sandNor = wantNormal ? load("sand_nor.webp", L, 6, 6) : null;
  const earthNor = wantNormal ? load("earth_nor.webp", L, 5, 5) : null;

  const ok = (p) => (p ? p.catch(() => null) : Promise.resolve(null));

  return Promise.all(jobs.map(ok)).then(async () => {
    const apply = async (mat, s, opts = {}) => {
      const d = await ok(s.diff);
      if (!d) return false;
      mat.map = d;
      const n = await ok(s.nor);
      if (n) {
        mat.normalMap = n;
        mat.normalScale = new THREE.Vector2(opts.normal ?? 1, opts.normal ?? 1);
      }
      const r = await ok(s.rough);
      if (r) {
        mat.roughnessMap = r;
        mat.roughness = 1;
      }
      if (opts.color) mat.color = new THREE.Color(opts.color);
      mat.envMapIntensity = opts.env ?? 0.55;
      mat.needsUpdate = true;
      return true;
    };

    const rock = registry.rock;
    if (rock) {
      // Cliff sides: unchanged from the live build (legacy rock texture + vertex colors).
      rock.map = await ok(oldRockDiff);
      const oldRockNor = await ok(oldRockNorP);
      if (oldRockNor) rock.normalMap = oldRockNor;
      rock.needsUpdate = true;
    }
    if (registry.sand) {
      registry.sand.map = await ok(sandDiff);
      if (sandNor) registry.sand.normalMap = await ok(sandNor);
      registry.sand.envMapIntensity = 0.4;
      registry.sand.needsUpdate = true;
    }
    for (const mat of registry.terrains) {
      const era = mat.userData.era;
      if (era === "Earth") {
        // Cooling volcanic crust: dark basalt plates with glowing magma fissures.
        const done = await apply(mat, lava, { normal: 1.1, color: 0xffffff, env: 0.35 });
        const em = done ? await ok(lavaEmis) : null;
        if (em) {
          mat.emissiveMap = em;
          mat.emissive = new THREE.Color(0xff5518);
          mat.emissiveIntensity = 1.15;
          // Vertex colors tint the top brown/orange; keep the lava photo's own colors.
          mat.vertexColors = false;
        } else {
          const fallback = await apply(mat, basalt, { normal: 1.2, color: 0xd8a088, env: 0.4 });
          if (!fallback) {
            mat.map = await ok(earthDiff);
            if (earthNor) mat.normalMap = await ok(earthNor);
          }
          mat.emissive = new THREE.Color("#ff5a22");
          mat.emissiveIntensity = 0.2;
        }
      } else if (era === "Cosmos") {
        await apply(mat, basalt, { normal: 1.0, color: 0x6a62b8, env: 0.9 });
        mat.emissive = new THREE.Color("#6a5cff");
        mat.emissiveIntensity = 0.35;
        mat.metalness = 0.35;
      } else if (era === "Modern") {
        const done = await apply(mat, basalt, { normal: 0.9, color: 0xa8aeba, env: 0.6 });
        if (!done) mat.map = await ok(volcanicDiff);
        mat.emissiveIntensity = 0.03;
        mat.metalness = 0.08;
      } else if (era === "Hominid Era") {
        // Warm dry sandy earth.
        const done = await apply(mat, dry, { normal: 1.0, color: 0xf0dcc0, env: 0.4 });
        if (!done) mat.map = await ok(grass.diff);
        mat.emissiveIntensity = 0.03;
      } else if (era === "Life") {
        // Life: unique organic forest-floor ground (prototype), photo colors untouched.
        const done = await apply(mat, lifeGround, { normal: 0.85, color: 0xffffff, env: 0.35 });
        if (!done) mat.map = await ok(grass.diff);
        mat.vertexColors = false;
        mat.metalness = 0.0;
        mat.roughness = 0.94;
        mat.normalScale = new THREE.Vector2(0.85, 0.85);
        mat.emissiveIntensity = 0.0;
      } else {
        // Early Civilizations: lush leafy grass.
        const done = await apply(mat, grass, { normal: 0.9, color: era === "Life" ? 0xe6f2dc : 0xf0f4dc, env: 0.35 });
        if (!done) mat.map = await ok(grass.diff);
        mat.emissiveIntensity = 0.02;
      }
      mat.needsUpdate = true;
    }
    for (const mat of registry.bridges) {
      await apply(mat, planks, { normal: 0.8, color: 0xd9cfc2, env: 0.45 });
    }
    const wn = await ok(waterNor);
    if (wn) {
      wn.wrapS = wn.wrapT = THREE.RepeatWrapping;
      for (const ocean of registry.waters) ocean.setNormalMap(wn);
    }
    const envTex = await ok(sky);
    if (envTex) registry.env = envTex;
    const moonTex = await ok(moonDiff);
    for (const moon of registry.moons) {
      if (!moonTex) break;
      moon.material = new THREE.MeshStandardMaterial({
        map: moonTex,
        roughness: 0.92,
        metalness: 0.04,
        emissive: new THREE.Color("#445"),
        emissiveIntensity: 0.15,
      });
    }
    registry.ready = true;
    return registry;
  }).catch((err) => {
    console.warn("Surface textures did not load", err);
    return registry;
  });
}
