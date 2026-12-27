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
  // If the island was already entered (late registration), load right away.
  if (started.has(islandId)) loadEntry(islandId, spec);
}

function loadEntry(islandId, spec) {
  if (spec.state) return;
  spec.state = "loading";
  loadGltf(spec.url).then((gltf) => {
    spec.mount(gltf, spec.marker, spec);
    spec.state = "mounted";
    mounted.push(spec.name || spec.url);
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
  loadGltf,
  mountCreatureOnPedestal,
  fitModel,
  status,
  startedIslands: () => [...started],
};
if (typeof window !== "undefined") window.IslandModels = IslandModels;
export { IslandModels };
