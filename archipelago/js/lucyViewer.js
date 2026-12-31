/* Reusable rotatable exhibit viewer.
   Each exhibit is a data row: a GLB url, a procedural station clone, or both.
   GLBs reuse the island cache when that island already loaded them, and
   lazy-load otherwise. Procedural exhibits clone the live station group. */
import * as THREE from "three";
import { IslandModels } from "./modelLoader.js";

const MODEL_DIR = new URL("../models/", import.meta.url);

function glb(file) {
  return new URL(file, MODEL_DIR).href;
}

function exhibit(id, event, file, title, note, inspectLabel, extra) {
  return Object.assign({
    id,
    event,
    url: file ? glb(file) : null,
    title,
    note,
    canvasLabel: "Rotatable 3D exhibit: " + title,
    closeLabel: "Close exhibit viewer",
    inspectLabel,
    targetSize: 2.2,
    rotationY: 0,
  }, extra || {});
}

function clayHead(fit) {
  fit.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((mat) => {
      if (mat.color) mat.color.setRGB(0.6583748172794485, 0.5457244613701866, 0.4072402119017367);
      if (mat.roughness != null) mat.roughness = 0.78;
      mat.needsUpdate = true;
    });
  });
}

const EXHIBITS = {
  lucy: {
    id: "lucy",
    event: "Lucy",
    url: glb("lucy_al288.glb"),
    title: "Lucy (A.L. 288-1)",
    note: "Articulated scientific reconstruction that includes reconstructed parts. Drag to rotate.",
    canvasLabel: "Rotatable 3D skeleton of Lucy",
    closeLabel: "Close skeleton viewer",
    inspectLabel: "Inspect skeleton",
    targetSize: 2.35,
    rotationY: -Math.PI / 2,
    camera: { x: 0.15, y: 1.35, z: 3.4 },
    target: { x: 0, y: 1.15, z: 0 },
    minDistance: 1.6,
    maxDistance: 6.5,
    stationTap: false,
  },
  sapiens: exhibit("sapiens", "Homo sapiens", "sapiens.glb", "Homo sapiens", "Jebel Irhoud head reconstruction. Drag to rotate.", "Inspect head", {
    canvasLabel: "Rotatable 3D head of Homo sapiens",
  }),
  afarensis: exhibit("afarensis", "Australopithecus afarensis", "afarensis.glb", "Australopithecus afarensis", "Facial reconstruction bust. Drag to rotate.", "Inspect head"),
  habilis: exhibit("habilis", "Homo habilis", "habilis.glb", "Homo habilis", "Cranium reconstruction. Drag to rotate.", "Inspect skull"),
  erectus: exhibit("erectus", "Homo erectus", "erectus.glb", "Homo erectus", "Sangiran head and skull reconstruction. Drag to rotate.", "Inspect head"),
  dmanisi: exhibit("dmanisi", "First out of Africa", "dmanisi.glb", "Dmanisi cranium", "Cranium from Dmanisi, Georgia, the earliest well-dated humans outside Africa. Drag to rotate.", "Inspect skull", { hide: ["plinth"] }),
  heidelbergensis: exhibit("heidelbergensis", "Homo heidelbergensis", "heidelbergensis.glb", "Homo heidelbergensis", "Petralona head and skull reconstruction. Drag to rotate.", "Inspect head", { prepare: clayHead }),
  neanderthal: exhibit("neanderthal", "Neanderthal extinction", "neanderthal.glb", "La Ferrasie Neanderthal", "Facial reconstruction bust. Drag to rotate.", "Inspect head"),
  outOfAfrica: exhibit("outOfAfrica", "Out of Africa", "sapiens_cranium.glb", "Homo sapiens cranium", "Modern human skull. Drag to rotate.", "Inspect skull", { hide: ["plinth"], targetSize: 2.15 }),
  wolf: exhibit("wolf", "Dogs domesticated", "dogs.glb", "Gray wolf", "Gray wolf, the wild ancestor of domestic dogs, with a hearthstone and bone. Drag to rotate.", "Inspect creature"),
  firstLife: exhibit("firstLife", "First life", "first_life.glb", "First life", "Hydrothermal vent with early prokaryotic cells. Drag to rotate.", "Inspect exhibit", { prepare: IslandModels.stabilizeCellExhibit }),
  stromatolites: exhibit("stromatolites", "Stromatolites", "stromatolites.glb", "Stromatolites", "Layered microbial mounds from shallow water. Drag to rotate.", "Inspect fossil"),
  eukaryotes: exhibit("eukaryotes", "Eukaryotes", "eukaryote.glb", "Eukaryotes", "Cell cutaway with nucleus and organelles. Drag to rotate.", "Inspect exhibit", { rotationY: -Math.PI / 2, prepare: IslandModels.stabilizeCellExhibit }),
  kelp: exhibit("kelp", "Multicellular life", "kelp.glb", "Multicellular life", "Kelp, an early many-celled organism. Drag to rotate.", "Inspect exhibit", { rotationY: 0.4 }),
  jellyfish: exhibit("jellyfish", "Ediacaran biota", "jellyfish.glb", "Ediacaran biota", "Soft-bodied sea life from the Ediacaran. Drag to rotate.", "Inspect creature", { rotationY: 0.3 }),
  trilobite: exhibit("trilobite", "Cambrian explosion", "trilobite.glb", "Cambrian explosion", "Trilobite fossil from the Cambrian seas. Drag to rotate.", "Inspect fossil", { rotationY: 0.35, tiltX: 0.95 }),
  jawless: exhibit("jawless", "First vertebrates", "jawless_fish.glb", "First vertebrates", "Jawless fish, among the first animals with a backbone. Drag to rotate.", "Inspect creature", { rotationY: 0.35 }),
  fern: exhibit("fern", "First land plants", "fern-plant.glb", "First land plants", "Early fern on damp shore. Drag to rotate.", "Inspect exhibit", { rotationY: 0.5 }),
  deadTree: exhibit("deadTree", "Great Dying", "dead-tree.glb", "Great Dying", "Dead tree from the Permian extinction. Drag to rotate.", "Inspect exhibit", { rotationY: 0.3 }),
  stegosaurus: exhibit("stegosaurus", "First dinosaurs", "stegosaurus.glb", "First dinosaurs", "Stegosaurus from the recovering Triassic world. Drag to rotate.", "Inspect creature", { rotationY: -Math.PI / 2 + 0.5 }),
  poppies: exhibit("poppies", "First flowering plants", "poppy.glb", "First flowering plants", "Poppy cluster, an early flowering plant. Drag to rotate.", "Inspect exhibit", { rotationY: 0.3 }),
  trex: exhibit("trex", "Dinosaur extinction", "trex.glb", "Dinosaur extinction", "Tyrannosaurus rex at the end of the dinosaur age. Drag to rotate.", "Inspect creature", { rotationY: -Math.PI / 2 + 0.5 }),
  sabertooth: exhibit("sabertooth", "First mammals", "sabertooth.glb", "First mammals", "Saber-toothed cat from the age of early mammals. Drag to rotate.", "Inspect creature", { rotationY: -Math.PI / 2 + 0.5 }),
  tarsier: exhibit("tarsier", "First primates", "early_primate.glb", "First primates", "Philippine tarsier, a small tree-dwelling primate. Drag to rotate.", "Inspect creature", { rotationY: 0.28 }),
  bonobo: exhibit("bonobo", "First hominins", "first_hominin.glb", "First hominins", "Bonobo, a living ape close to the first hominin lineage. Drag to rotate.", "Inspect creature", { rotationY: 0.35 }),
};

const root = document.getElementById("lucy-viewer");
const canvas = document.getElementById("lucy-viewer-canvas");
const closeBtn = document.getElementById("lucy-viewer-close");
const backdrop = document.getElementById("lucy-viewer-backdrop");
const titleEl = document.getElementById("lucy-viewer-title");
const noteEl = root ? root.querySelector(".lucy-viewer-note") : null;

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let pivot = null;
let frame = 0;
let opened = false;
let currentId = null;
let shownFit = null;
const loadPromises = new Map();
let resizeObs = null;
let onOpen = null;
let onClose = null;
let getStationMarker = null;
let framedDistance = 0;
let zoomRatio = 1;
let lastFitDir = new THREE.Vector3();
let lastAppliedDist = 0;
let currentSpec = null;
const fitCoords = [];
const fitPoint = new THREE.Vector3();
const fitRight = new THREE.Vector3();
const fitUp = new THREE.Vector3();
const fitFwd = new THREE.Vector3();
const fitRel = new THREE.Vector3();
const FIT_NDC = 0.9;

function exhibitFor(id) {
  if (!id) return EXHIBITS.lucy;
  if (EXHIBITS[id]) return EXHIBITS[id];
  return Object.values(EXHIBITS).find((item) => item.event === id) || null;
}

function isOpen() {
  return !!(root && !root.hidden);
}

function fitDistance(radius) {
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(camera.aspect, 0.2));
  const fitFov = Math.min(vFov, hFov);
  return (Math.max(radius, 0.2) * 1.12) / Math.sin(fitFov / 2);
}

function collectFitPoints() {
  fitCoords.length = 0;
  if (!pivot) return;
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3();
  pivot.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      fitPoint.fromBufferAttribute(pos, i);
      if (o.isSkinnedMesh) o.applyBoneTransform(i, fitPoint);
      o.localToWorld(fitPoint);
      fitCoords.push(fitPoint.x, fitPoint.y, fitPoint.z);
      box.expandByPoint(fitPoint);
    }
  });
  if (!box.isEmpty() && controls) box.getCenter(controls.target);
}

function distanceToFitPoints() {
  if (!fitCoords.length) {
    const box = new THREE.Box3().setFromObject(pivot);
    return fitDistance(Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.2));
  }
  camera.updateMatrixWorld();
  fitRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  fitUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  camera.getWorldDirection(fitFwd);
  const target = controls.target;
  const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * FIT_NDC;
  const tanX = tanY * Math.max(camera.aspect, 0.2);
  let dist = 0.35;
  for (let i = 0; i < fitCoords.length; i += 3) {
    fitRel.set(fitCoords[i] - target.x, fitCoords[i + 1] - target.y, fitCoords[i + 2] - target.z);
    const depth = fitRel.dot(fitFwd);
    dist = Math.max(dist, Math.abs(fitRel.dot(fitRight)) / tanX - depth, Math.abs(fitRel.dot(fitUp)) / tanY - depth);
  }
  return dist * 1.03;
}

function applyFittedDistance(force) {
  if (!opened || !controls || !camera || !currentSpec || currentSpec.camera) return;
  const offset = camera.position.clone().sub(controls.target);
  const current = offset.length();
  if (current < 1e-6) return;
  const dir = offset.clone().normalize();
  const fitted = distanceToFitPoints();
  const rotated = !lastFitDir.lengthSq() || dir.dot(lastFitDir) < 0.99995;
  if (!force && !rotated && lastAppliedDist > 0 && Math.abs(current - lastAppliedDist) > 0.002) {
    zoomRatio = THREE.MathUtils.clamp(current / Math.max(fitted, 0.001), 0.35, 2.4);
  } else {
    offset.setLength(fitted * zoomRatio);
    camera.position.copy(controls.target).add(offset);
  }
  lastFitDir.copy(dir);
  lastAppliedDist = camera.position.distanceTo(controls.target);
  framedDistance = fitted;
  camera.near = Math.max(0.01, fitted / 80);
  camera.far = Math.max(40, fitted * 16);
  camera.updateProjectionMatrix();
  controls.minDistance = fitted * 0.35;
  controls.maxDistance = fitted * 2.4;
}

function fitCamera() {
  if (!renderer || !camera || !canvas) return;
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!opened || !controls) return;
  if (currentSpec && currentSpec.camera) return;
  applyFittedDistance(true);
}

function tick() {
  if (!opened) return;
  frame = requestAnimationFrame(tick);
  if (controls) controls.update();
  applyFittedDistance(false);
  renderer.render(scene, camera);
}

async function ensureScene() {
  if (renderer) return;
  const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x070b16, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
  camera.position.set(0.15, 1.35, 3.4);
  scene.add(new THREE.HemisphereLight(0xdde7ff, 0x3a2a1c, 1.05));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.35);
  key.position.set(2.2, 4.2, 3.1);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9bb6ff, 0.35);
  fill.position.set(-2.4, 1.6, -1.8);
  scene.add(fill);
  pivot = new THREE.Group();
  scene.add(pivot);
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 1.6;
  controls.maxDistance = 6.5;
  controls.target.set(0, 1.15, 0);
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  canvas.style.touchAction = "none";
}

function clearShown() {
  if (!pivot || !shownFit) return;
  pivot.remove(shownFit);
  shownFit = null;
}

function frameLucy(spec) {
  framedDistance = 0;
  lastAppliedDist = 0;
  camera.position.set(spec.camera.x, spec.camera.y, spec.camera.z);
  controls.target.set(spec.target.x, spec.target.y, spec.target.z);
  controls.minDistance = spec.minDistance;
  controls.maxDistance = spec.maxDistance;
}

function frameAuto() {
  collectFitPoints();
  const dist = distanceToFitPoints();
  camera.near = Math.max(0.01, dist / 80);
  camera.far = Math.max(40, dist * 16);
  camera.updateProjectionMatrix();
  camera.position.set(controls.target.x, controls.target.y, controls.target.z + dist);
  zoomRatio = 1;
  lastFitDir.set(0, 0, 0);
  lastAppliedDist = 0;
  applyFittedDistance(true);
}

function applyChrome(spec) {
  if (titleEl) titleEl.textContent = spec.title;
  if (noteEl) noteEl.textContent = spec.note;
  if (canvas) canvas.setAttribute("aria-label", spec.canvasLabel);
  if (closeBtn) closeBtn.setAttribute("aria-label", spec.closeLabel);
}

function stationSource(spec) {
  const marker = getStationMarker ? getStationMarker(spec.event) : null;
  if (!marker) return null;
  const creature = marker.children.find((child) => child.userData && child.userData.creature && child.visible !== false);
  if (creature) return creature;
  return marker.children.find((child) => child.userData && child.userData.placeholderVisual) || null;
}

async function loadGltfFit(spec) {
  if (!spec.url) return null;
  if (!loadPromises.has(spec.url)) loadPromises.set(spec.url, IslandModels.loadGltf(spec.url));
  const gltf = await loadPromises.get(spec.url);
  const scene = gltf.scene.clone(true);
  if (spec.hide && spec.hide.length) {
    const drop = [];
    scene.traverse((o) => {
      if (spec.hide.includes(o.name)) drop.push(o);
    });
    drop.forEach((o) => {
      if (o.parent) o.parent.remove(o);
    });
  }
  const fit = IslandModels.fitModel({ scene }, spec.targetSize || 2.2);
  IslandModels.isolateMaterials(fit);
  return fit;
}

async function ensureModel(spec) {
  if (shownFit && currentId === spec.id) return;
  clearShown();
  let fit = null;
  if (spec.url) {
    try {
      fit = await loadGltfFit(spec);
    } catch (err) {
      console.warn("Exhibit GLB did not load; using the station model:", spec.url, err);
    }
  }
  if (!fit) {
    const source = stationSource(spec);
    if (!source) throw new Error("Exhibit model missing: " + spec.id);
    fit = IslandModels.fitObject(source, spec.targetSize || 2.2);
  }
  fit.rotation.y = spec.rotationY || 0;
  if (spec.tiltX) fit.rotation.x = spec.tiltX;
  if (spec.prepare) spec.prepare(fit);
  pivot.add(fit);
  shownFit = fit;
  currentId = spec.id;
}

async function open(id) {
  const spec = exhibitFor(id);
  if (!root || !spec) return;
  if (opened && currentId === spec.id) return;
  const switching = opened;
  currentSpec = spec;
  opened = true;
  framedDistance = 0;
  lastAppliedDist = 0;
  root.hidden = false;
  if (canvas) {
    canvas.style.display = "";
    canvas.style.visibility = "";
  }
  document.body.classList.add("lucy-viewer-open");
  if (!switching && onOpen) onOpen();
  applyChrome(spec);
  try {
    await ensureScene();
    fitCamera();
    await ensureModel(spec);
    if (!opened) return;
    controls.reset();
    if (spec.camera) frameLucy(spec);
    else frameAuto();
    controls.update();
    if (!resizeObs) {
      resizeObs = new ResizeObserver(fitCamera);
      resizeObs.observe(canvas);
    }
    cancelAnimationFrame(frame);
    tick();
  } catch (err) {
    console.warn("Exhibit viewer did not open", err);
    close();
  }
}

function close() {
  if (!root || root.hidden) return;
  opened = false;
  currentSpec = null;
  root.hidden = true;
  if (canvas) {
    canvas.style.display = "none";
    canvas.style.visibility = "hidden";
  }
  document.body.classList.remove("lucy-viewer-open");
  cancelAnimationFrame(frame);
  if (onClose) onClose();
  if (window.visualViewport) window.dispatchEvent(new Event("resize"));
}

function setHooks(hooks) {
  onOpen = hooks && hooks.onOpen;
  onClose = hooks && hooks.onClose;
  getStationMarker = hooks && hooks.getStationMarker;
}

function inspectLabel(eventName) {
  const spec = exhibitFor(eventName);
  return spec ? spec.inspectLabel : "";
}

function canInspect(eventName) {
  return !!exhibitFor(eventName);
}

function canTapStation(eventName) {
  const spec = exhibitFor(eventName);
  return !!(spec && spec.stationTap !== false);
}

if (closeBtn) closeBtn.addEventListener("click", close);
if (backdrop) backdrop.addEventListener("click", close);
if (root) {
  root.addEventListener("pointerdown", (event) => event.stopPropagation());
}

const LucyViewer = {
  open,
  close,
  isOpen,
  setHooks,
  canInspect,
  canTapStation,
  inspectLabel,
  exhibitFor,
  modelUrl: EXHIBITS.lucy.url,
};
if (typeof window !== "undefined") window.LucyViewer = LucyViewer;
export { LucyViewer };
