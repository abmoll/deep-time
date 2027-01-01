/* Per-island GLB lazy-loader.
   Island-scoped .glb files are registered here but never fetched at page load, on the
   overview, or while visiting other islands. An island's models load only once the
   traveler is on that island (or on a bridge leading into it). Requests are deduplicated
   per URL and loaded scenes are cached, so re-entering an island costs nothing.
   Until a model resolves, the station keeps its lightweight procedural placeholder. */
import * as THREE from "three";

const registry = new Map(); // islandId -> [entry]
const cache = new Map(); // url -> Promise<gltf>
const started = new Set(); // islandIds whose load has begun
const mounted = []; // debug / audit

let loaderPromise = null;
function getLoader() {
  if (!loaderPromise) {
    loaderPromise = Promise.all([
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
    ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      return loader;
    });
  }
  return loaderPromise;
}

function loadGltf(url) {
  if (!cache.has(url)) {
    cache.set(url, getLoader().then((loader) => loader.loadAsync(url)));
  }
  return cache.get(url);
}

/* spec: { url, marker, mount(gltf, marker, spec), ...anything mount needs } */
function registerIslandModel(islandId, spec) {
  if (!registry.has(islandId)) registry.set(islandId, []);
  registry.get(islandId).push(spec);
  spec.islandId = islandId;
  if (spec.marker && spec.marker.userData && spec.marker.userData.stop) {
    spec.marker.userData.stop.modelSpec = spec;
  }
  // If the island was already entered (late registration), load right away.
  if (started.has(islandId)) loadEntry(islandId, spec);
  return spec;
}

function loadStationModel(spec) {
  if (!spec) return;
  loadEntry(spec.islandId || "LongWalk", spec);
}

function unloadStationModel(spec) {
  if (!spec || !spec.marker) return;
  const marker = spec.marker;
  const doomed = [];
  marker.traverse((obj) => {
    if (obj.name && (obj.name.indexOf("creature-model:") === 0 || obj.name === "tiktaalik-model")) doomed.push(obj);
  });
  for (const obj of doomed) {
    if (obj.parent) obj.parent.remove(obj);
  }
  const visual = marker.children.find((c) => c.userData && c.userData.placeholderVisual);
  if (visual) visual.visible = true;
  spec.state = null;
}

function loadEntry(islandId, spec) {
  if (spec.state) return;
  spec.state = "loading";
  loadGltf(spec.url).then((gltf) => {
    spec.mount(gltf, spec.marker, spec);
    spec.state = "mounted";
    mounted.push(spec.name || spec.url);
    if (IslandModels.afterMount) IslandModels.afterMount(spec);
  }).catch((err) => {
    spec.state = "failed";
    console.warn("Island model did not load; keeping the placeholder:", spec.url, err);
  });
}

function loadIslandModels(islandId) {
  if (started.has(islandId)) return;
  const list = registry.get(islandId);
  if (!list) return;
  started.add(islandId);
  for (const spec of list) loadEntry(islandId, spec);
}

function isolateMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map((mat) => mat.clone()) : o.material.clone();
  });
}

/* Fit a cloned object: centre on its footprint, lowest point at y = 0, then scale so
   its largest dimension equals targetSize. Returns a holder group. */
function fitObject(source, targetSize) {
  const model = source.clone(true);
  isolateMaterials(model);
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.isSkinnedMesh) o.frustumCulled = false;
    }
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  const fit = new THREE.Group();
  fit.add(model);
  const longest = Math.max(size.x, size.y, size.z, 0.001);
  fit.scale.setScalar(targetSize / longest);
  return fit;
}

/* Fit a cloned glTF scene: centre on its footprint, lowest point at y = 0, then scale so
   its largest dimension equals targetSize. Returns a holder group in marker-local space. */
function fitModel(gltf, targetSize) {
  const model = gltf.scene.clone(true);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.isSkinnedMesh) o.frustumCulled = false;
    }
  });
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);
  const fit = new THREE.Group();
  fit.add(model);
  fit.scale.setScalar(targetSize / Math.max(size.x, size.y, size.z));
  return fit;
}

/* first_life.glb and eukaryote.glb use transmission. That extra pass fights
   other renders, so keep the glassy look with standard alpha instead. */
function stabilizeCellExhibit(fit) {
  const outer = {
    "prokaryote-membrane": 0.4,
    "micro-bubble": 0.38,
    "glass-stand": 0.38,
  };
  const innerGlass = {
    "prokaryote-cytoplasm": 0.42,
  };
  fit.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((mat) => {
      const name = mat.name || "";
      if (name === "eu-membrane" || name === "eu-cytoplasm") {
        mat.transmission = 0;
        mat.thickness = 0;
        mat.transparent = true;
        mat.depthWrite = false;
        mat.depthTest = true;
        mat.side = THREE.DoubleSide;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        mat.metalness = 0;
        if (name === "eu-membrane") {
          mat.opacity = 0.35;
          mat.roughness = 0.1;
          if (mat.color) mat.color.setHex(0x58c4dc);
          mat.clearcoat = 0.55;
          mat.clearcoatRoughness = 0.12;
          if (!mat.emissive) mat.emissive = new THREE.Color(0x1b5e73);
          else mat.emissive.setHex(0x1b5e73);
          mat.emissiveIntensity = 0.18;
          o.renderOrder = 2;
        } else {
          mat.opacity = 0.1;
          mat.roughness = Math.min(mat.roughness == null ? 0.18 : mat.roughness, 0.22);
          if (mat.clearcoat != null) mat.clearcoat = 0.08;
          if (mat.emissive) mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
          o.renderOrder = 1;
        }
        mat.needsUpdate = true;
        return;
      }
      if (mat.transmission > 0 || outer[name] != null || innerGlass[name] != null) {
        mat.transmission = 0;
        mat.thickness = 0;
        mat.transparent = true;
        mat.opacity = outer[name] != null ? outer[name] : (innerGlass[name] != null ? innerGlass[name] : 0.4);
        mat.depthWrite = false;
        mat.depthTest = true;
        mat.side = THREE.FrontSide;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        mat.roughness = Math.min(mat.roughness == null ? 0.18 : mat.roughness, 0.22);
        mat.metalness = 0;
        if (mat.clearcoat == null || mat.clearcoat < 0.35) mat.clearcoat = 0.45;
        if (mat.clearcoatRoughness == null) mat.clearcoatRoughness = 0.18;
        if (!mat.emissive) mat.emissive = new THREE.Color(0x6ec8b0);
        mat.emissiveIntensity = Math.max(mat.emissiveIntensity || 0, 0.18);
        o.renderOrder = outer[name] != null ? 2 : 1;
        mat.needsUpdate = true;
        return;
      }
      if (mat.transparent) {
        mat.depthWrite = false;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        if (name === "flagellum" || name === "eu-er" || name === "eu-nucleus") o.renderOrder = 1;
        mat.needsUpdate = true;
      }
    });
  });
}

/* Mount a creature standing on top of its station pedestal, replacing the procedural
   placeholder figure. opts: targetSize, baseY (pedestal top, marker-local), rotationY,
   tiltX (extra pitch, e.g. to lean a fossil slab up toward the viewer). */
function mountCreatureOnPedestal(gltf, marker, opts) {
  const fit = fitModel(gltf, opts.targetSize);
  fit.rotation.y = opts.rotationY || 0;
  if (opts.tiltX) fit.rotation.x = opts.tiltX;
  fit.updateMatrixWorld(true);
  // After rotation, re-seat the lowest point exactly on the pedestal top.
  const box = new THREE.Box3().setFromObject(fit);
  fit.position.y += opts.baseY - box.min.y;
  fit.name = "creature-model:" + opts.name;
  fit.userData.creature = opts.name;
  const visual = marker.children.find((c) => c.userData && c.userData.placeholderVisual);
  if (visual) visual.visible = false;
  marker.add(fit);
}

function status() {
  const out = {};
  for (const [id, list] of registry) {
    out[id] = { started: started.has(id), models: list.map((s) => ({ name: s.name, state: s.state || "idle" })) };
  }
  return out;
}

const IslandModels = {
  registerIslandModel,
  loadIslandModels,
  loadStationModel,
  unloadStationModel,
  loadGltf,
  mountCreatureOnPedestal,
  fitModel,
  fitObject,
  isolateMaterials,
  stabilizeCellExhibit,
  status,
  startedIslands: () => [...started],
};
if (typeof window !== "undefined") window.IslandModels = IslandModels;
export { IslandModels };
