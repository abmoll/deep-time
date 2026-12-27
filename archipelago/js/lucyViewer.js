/* Interactive viewer for the articulated Lucy (A.L. 288-1) skeleton.
   The GLB is fetched only when the viewer opens, or reused from the Hominid Era
   island cache if that island already loaded it. */
import * as THREE from "three";
import { IslandModels } from "./modelLoader.js";

const MODEL_URL = new URL("../models/lucy_al288.glb", import.meta.url).href;

const root = document.getElementById("lucy-viewer");
const canvas = document.getElementById("lucy-viewer-canvas");
const closeBtn = document.getElementById("lucy-viewer-close");
const backdrop = document.getElementById("lucy-viewer-backdrop");

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let pivot = null;
let frame = 0;
let opened = false;
let loadPromise = null;
let resizeObs = null;
let onOpen = null;
let onClose = null;

function isOpen() {
  return !!(root && !root.hidden);
}

function fitCamera() {
  if (!renderer || !camera || !canvas) return;
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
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

async function ensureModel() {
  if (pivot && pivot.children.length) return;
  if (!loadPromise) loadPromise = IslandModels.loadGltf(MODEL_URL);
  const gltf = await loadPromise;
  const fit = IslandModels.fitModel(gltf, 2.35);
  fit.rotation.y = -Math.PI / 2;
  pivot.add(fit);
}

async function open() {
  if (!root || opened) return;
  opened = true;
  root.hidden = false;
  document.body.classList.add("lucy-viewer-open");
  if (onOpen) onOpen();
  try {
    await ensureScene();
    fitCamera();
    await ensureModel();
    if (!opened) return;
    controls.reset();
    camera.position.set(0.15, 1.35, 3.4);
    controls.target.set(0, 1.15, 0);
    controls.update();
    if (!resizeObs) {
      resizeObs = new ResizeObserver(fitCamera);
      resizeObs.observe(canvas);
    }
    cancelAnimationFrame(frame);
    tick();
    if (closeBtn) closeBtn.focus();
  } catch (err) {
    console.warn("Lucy skeleton viewer did not open", err);
    close();
  }
}

function close() {
  if (!root || root.hidden) return;
  opened = false;
  root.hidden = true;
  document.body.classList.remove("lucy-viewer-open");
  cancelAnimationFrame(frame);
  if (onClose) onClose();
}

function setHooks(hooks) {
  onOpen = hooks && hooks.onOpen;
  onClose = hooks && hooks.onClose;
}

if (closeBtn) closeBtn.addEventListener("click", close);
if (backdrop) backdrop.addEventListener("click", close);
if (root) {
  root.addEventListener("pointerdown", (event) => event.stopPropagation());
}

const LucyViewer = { open, close, isOpen, setHooks, modelUrl: MODEL_URL };
if (typeof window !== "undefined") window.LucyViewer = LucyViewer;
export { LucyViewer };
