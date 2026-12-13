/* CC0 Poly Haven surfaces. Maps are assigned when the files finish loading. */
import * as THREE from "three";

const BASE = new URL("../assets/textures/", import.meta.url);
const registry = {
  rock: null,
  sand: null,
  terrains: [],
  moons: [],
  ready: false,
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

export function loadSurfaces(tier) {
  const loader = new THREE.TextureLoader();
  const anisotropy = tier === "ultra" ? 8 : tier === "high" ? 4 : 2;
  const wantNormal = tier !== "phone";
  const jobs = [];
  function load(file, colorSpace, rx, ry) {
    const url = new URL(file, BASE).href;
    const task = loader.loadAsync(url).then((tex) => {
      tex.colorSpace = colorSpace;
      tex.anisotropy = anisotropy;
      return repeat(tex, rx, ry);
    });
    jobs.push(task);
    return task;
  }
  const rockDiff = load("rock_diff.webp", THREE.SRGBColorSpace, 3.5, 2.2);
  const grassDiff = load("grass_diff.webp", THREE.SRGBColorSpace, 8, 8);
  const sandDiff = load("sand_diff.webp", THREE.SRGBColorSpace, 6, 6);
  const earthDiff = load("earth_diff.webp", THREE.SRGBColorSpace, 5, 5);
  const volcanicDiff = load("volcanic_diff.webp", THREE.SRGBColorSpace, 4, 4);
  const moonDiff = load("moon.webp", THREE.SRGBColorSpace, 1, 1);
  const rockNor = wantNormal ? load("rock_nor.webp", THREE.LinearSRGBColorSpace, 3.5, 2.2) : null;
  const grassNor = wantNormal ? load("grass_nor.webp", THREE.LinearSRGBColorSpace, 8, 8) : null;
  const sandNor = wantNormal ? load("sand_nor.webp", THREE.LinearSRGBColorSpace, 6, 6) : null;
  const earthNor = wantNormal ? load("earth_nor.webp", THREE.LinearSRGBColorSpace, 5, 5) : null;
  return Promise.all(jobs).then(async () => {
    const rock = registry.rock;
    if (rock) {
      rock.map = await rockDiff;
      if (rockNor) rock.normalMap = await rockNor;
      rock.needsUpdate = true;
    }
    if (registry.sand) {
      registry.sand.map = await sandDiff;
      if (sandNor) registry.sand.normalMap = await sandNor;
      registry.sand.needsUpdate = true;
    }
    const grass = await grassDiff;
    const earth = await earthDiff;
    const volcanic = await volcanicDiff;
    const gNor = grassNor ? await grassNor : null;
    const eNor = earthNor ? await earthNor : null;
    for (const mat of registry.terrains) {
      const era = mat.userData.era;
      if (era === "Earth") {
        mat.map = earth;
        if (eNor) mat.normalMap = eNor;
        mat.emissive = new THREE.Color("#ff5a22");
        mat.emissiveIntensity = 0.28;
        mat.roughness = 0.78;
      } else if (era === "Cosmos") {
        mat.map = null;
        mat.color = new THREE.Color("#241848");
        mat.emissive = new THREE.Color("#6a5cff");
        mat.emissiveIntensity = 0.7;
        mat.roughness = 0.22;
        mat.metalness = 0.72;
      } else if (era === "Modern") {
        mat.map = volcanic;
        mat.color = new THREE.Color("#9aa0b0");
        mat.roughness = 0.7;
        mat.emissiveIntensity = 0.05;
      } else {
        mat.map = grass;
        if (gNor) mat.normalMap = gNor;
        mat.emissiveIntensity = era === "Hominid Era" ? 0.06 : 0.04;
      }
      mat.needsUpdate = true;
    }
    const moonTex = await moonDiff;
    for (const moon of registry.moons) {
      moon.material = new THREE.MeshStandardMaterial({
        map: moonTex,
        roughness: 0.92,
        metalness: 0.02,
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
