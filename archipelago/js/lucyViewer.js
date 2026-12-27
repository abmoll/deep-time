/* Reusable rotatable exhibit viewer.
   Lucy (A.L. 288-1) and Homo sapiens are enabled now. Other exhibits can be
   added to EXHIBITS later. Each GLB is fetched only when that viewer opens,
   or reused from the island cache if the island already loaded it. */
import * as THREE from "three";
import { IslandModels } from "./modelLoader.js";

const MODEL_DIR = new URL("../models/", import.meta.url);

const EXHIBITS = {
  lucy: {
    id: "lucy",
    event: "Lucy",
    url: new URL("lucy_al288.glb", MODEL_DIR).href,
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
  },
  sapiens: {
    id: "sapiens",
    event: "Homo sapiens",
    url: new URL("sapiens.glb", MODEL_DIR).href,
    title: "Homo sapiens",
    note: "Jebel Irhoud head reconstruction. Drag to rotate.",
    canvasLabel: "Rotatable 3D head of Homo sapiens",
    closeLabel: "Close exhibit viewer",
    inspectLabel: "Inspect head",
    targetSize: 2.2,
    rotationY: 0,
  },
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
let framedDistance = 0;
let framedRadius = 0;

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
  // Bounding sphere plus margin so ears, nose, neck, and the back of the head
  // stay inside the view at every orbit angle, including a narrow phone canvas.
  return (Math.max(radius, 0.2) * 1.22) / Math.sin(fitFov / 2);
}

function fitCamera() {
  if (!renderer || !camera || !canvas) return;
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!opened || !controls || !framedRadius) return;
  const needed = fitDistance(framedRadius);
  const offset = camera.position.clone().sub(controls.target);
  const current = offset.length();
  if (current > 0 && current < needed) {
    offset.setLength(needed);
    camera.position.copy(controls.target).add(offset);
  }
  controls.minDistance = Math.max(framedRadius * 0.32, needed * 0.28);
  controls.maxDistance = Math.max(controls.maxDistance, needed * 2.8);
  framedDistance = needed;
}

function tick() {
  if (!opened) return;
  frame = requestAnimationFrame(tick);
  if (controls) controls.update();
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
  framedRadius = 0;
  camera.position.set(spec.camera.x, spec.camera.y, spec.camera.z);
  controls.target.set(spec.target.x, spec.target.y, spec.target.z);
  controls.minDistance = spec.minDistance;
  controls.maxDistance = spec.maxDistance;
}

function frameAuto() {
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(pivot);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.2);
  const dist = fitDistance(radius);
  camera.near = Math.max(0.01, dist / 80);
  camera.far = Math.max(40, dist * 16);
  camera.updateProjectionMatrix();
  camera.position.set(sphere.center.x, sphere.center.y, sphere.center.z + dist);
  controls.target.copy(sphere.center);
  controls.minDistance = Math.max(radius * 0.32, dist * 0.28);
  controls.maxDistance = dist * 2.8;
  framedRadius = radius;
  framedDistance = dist;
}

function applyChrome(spec) {
  if (titleEl) titleEl.textContent = spec.title;
  if (noteEl) noteEl.textContent = spec.note;
  if (canvas) canvas.setAttribute("aria-label", spec.canvasLabel);
  if (closeBtn) closeBtn.setAttribute("aria-label", spec.closeLabel);
}

async function ensureModel(spec) {
  if (shownFit && currentId === spec.id) return;
  clearShown();
  if (!loadPromises.has(spec.url)) loadPromises.set(spec.url, IslandModels.loadGltf(spec.url));
  const gltf = await loadPromises.get(spec.url);
  const fit = IslandModels.fitModel(gltf, spec.targetSize);
  fit.rotation.y = spec.rotationY || 0;
  if (spec.tiltX) fit.rotation.x = spec.tiltX;
  pivot.add(fit);
  shownFit = fit;
  currentId = spec.id;
}

async function open(id) {
  const spec = exhibitFor(id);
  if (!root || !spec) return;
  if (opened && currentId === spec.id) return;
  const switching = opened;
  opened = true;
  framedDistance = 0;
  framedRadius = 0;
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
}

function inspectLabel(eventName) {
  const spec = exhibitFor(eventName);
  return spec ? spec.inspectLabel : "";
}

function canInspect(eventName) {
  return !!exhibitFor(eventName);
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
  inspectLabel,
  exhibitFor,
  modelUrl: EXHIBITS.lucy.url,
};
if (typeof window !== "undefined") window.LucyViewer = LucyViewer;
export { LucyViewer };
