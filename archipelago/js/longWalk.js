/* Long Walk: one straight island carrying all 103 stations in date order. */
import * as THREE from "three";
import { ArchipelagoMarkers } from "./markers.js";
import { IslandModels } from "./modelLoader.js";
import { CosmosStations } from "./cosmosStations.js";
import { rebuildEraPath, loadPathSurfaces } from "./path.js";

const ZOOM_YEARS = 10e6;
const MIN_ALONG = 5.6;
const SIDE = 4.55;
const HALF_W = 8.2;
const PAD = 14;

function formatYears(t) {
  const num = (v, d) => v.toLocaleString("en-US", { maximumFractionDigits: d });
  if (t >= 1e9) return num(t / 1e9, 1) + " billion years ago";
  if (t >= 1e6) return num(t / 1e6, 1) + " million years ago";
  if (t >= 1e3) return num(t / 1e3, 0) + " thousand years ago";
  if (t >= 1) return num(t, 0) + " years ago";
  return "Today";
}

function signTexture(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#c4a06a";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#6a4524";
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = "#2a1a0c";
  ctx.font = "bold 32px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 68, 480);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSign(text, arrow) {
  const group = new THREE.Group();
  group.name = "date-sign";
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.86 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.7, 6), wood);
  post.position.y = 0.85;
  group.add(post);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.46, 0.07), wood);
  plank.position.set(arrow * 0.85, 1.48, 0);
  group.add(plank);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 4), wood);
  tip.rotation.z = arrow > 0 ? -Math.PI / 2 : Math.PI / 2;
  tip.position.set(arrow * 2.12, 1.48, 0);
  group.add(tip);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 0.38),
    new THREE.MeshBasicMaterial({ map: signTexture(text), toneMapped: false })
  );
  face.position.set(arrow * 0.78, 1.48, 0.04);
  group.add(face);
  const back = face.clone();
  back.position.z = -0.04;
  back.rotation.y = Math.PI;
  group.add(back);
  return group;
}

function groundMaterial(era, hex) {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0,
    emissive: era === "Cosmos" ? new THREE.Color("#4a44a0") : new THREE.Color(0x000000),
    emissiveIntensity: era === "Cosmos" ? 0.12 : 0,
  });
}

function applyGroundMap(mat, era) {
  const name = era === "Hominid Era" ? "hominids" : era === "Early Civilizations" ? "earlycivs" : era.toLowerCase();
  const file = name + "_ground_diff.webp";
  new THREE.TextureLoader().load(new URL("../textures/" + file, import.meta.url).href, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    tex.anisotropy = 2;
    mat.map = tex;
    mat.needsUpdate = true;
  });
}

export function buildLongWalk(world, scene, tier) {
  const DT = window.DeepTime;
  const SURFACE = world.SURFACE;
  const events = DT.ev.slice().sort((a, b) => b.t - a.t);
  const eraByName = new Map(world.islands.map((isl) => [isl.name, isl]));

  const oldest = events[0].t;
  const newest = events[events.length - 1].t;
  const deepSpan = Math.max(1, oldest - ZOOM_YEARS);
  const zoomSpan = Math.max(1, ZOOM_YEARS - Math.min(newest, ZOOM_YEARS));
  const deepLen = 340;
  const zoomLen = 460;

  function rawX(t) {
    if (t >= ZOOM_YEARS) return ((oldest - t) / deepSpan) * deepLen;
    return deepLen + ((ZOOM_YEARS - t) / zoomSpan) * zoomLen;
  }

  const placed = events.map((event, i) => ({ event, x: rawX(event.t), i }));
  for (let i = 1; i < placed.length; i++) {
    if (placed[i].x < placed[i - 1].x + MIN_ALONG) placed[i].x = placed[i - 1].x + MIN_ALONG;
  }
  const x0 = -placed[placed.length - 1].x / 2;
  for (const row of placed) row.x += x0;
  const startX = placed[0].x - PAD;
  const endX = placed[placed.length - 1].x + PAD;
  const length = endX - startX;
  const zoomX = (() => {
    const hit = placed.find((row) => row.event.t <= ZOOM_YEARS);
    return hit ? hit.x : deepLen + x0;
  })();

  const group = new THREE.Group();
  group.name = "long-walk";
  group.visible = false;
  scene.add(group);

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d6258, roughness: 0.95 });
  const cliff = new THREE.Mesh(new THREE.BoxGeometry(length, SURFACE - 0.4, HALF_W * 2 + 1.6), rockMat);
  cliff.position.set((startX + endX) / 2, (SURFACE - 0.4) / 2, 0);
  group.add(cliff);

  // Ground strips follow the era of each stretch, including Earth/Life interleaves.
  const strips = [];
  for (let i = 0; i < placed.length; i++) {
    const era = placed[i].event.era;
    const left = i === 0 ? startX : (placed[i - 1].x + placed[i].x) / 2;
    const right = i === placed.length - 1 ? endX : (placed[i].x + placed[i + 1].x) / 2;
    const last = strips[strips.length - 1];
    if (last && last.era === era) last.right = right;
    else strips.push({ era, left, right });
  }
  for (const strip of strips) {
    const w = Math.max(0.4, strip.right - strip.left);
    const mat = groundMaterial(strip.era);
    applyGroundMap(mat, strip.era);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, HALF_W * 2), mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((strip.left + strip.right) / 2, SURFACE + 0.12, 0);
    ground.userData.longWalkGround = true;
    // Tile the era ground along the strip.
    const mapWait = () => {
      if (mat.map) {
        mat.map = mat.map.clone();
        mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping;
        mat.map.repeat.set(Math.max(1, w / 10), 1.4);
        mat.map.needsUpdate = true;
        mat.needsUpdate = true;
      } else setTimeout(mapWait, 80);
    };
    mapWait();
    group.add(ground);
  }

  const stops = [];
  const railPts = [];
  const addRail = (x, era, stopIndex) => {
    railPts.push({ x, z: 0, y: SURFACE + 0.14, bridge: false, stop: stopIndex == null ? -1 : stopIndex, era });
  };
  addRail(startX + 2, placed[0].event.era, -1);

  placed.forEach((row, i) => {
    const event = row.event;
    const era = eraByName.get(event.era);
    const side = i % 2 === 0 ? 1 : -1;
    const marker = ArchipelagoMarkers.buildMarker(event, era.color, DT.INV.has(event.n), !!DT.VIDEOS[event.n]);
    const sx = row.x;
    const sz = side * SIDE;
    marker.position.set(sx, event.era === "Modern" ? SURFACE + 0.12 : SURFACE + 0.22, sz);
    marker.rotation.y = Math.atan2(sx - sx, 0 - sz);
    group.add(marker);
    const position = new THREE.Vector3(sx, SURFACE, sz);
    const stop = {
      event,
      era,
      position,
      marker,
      index: i,
      eraIndex: era.index,
      localIndex: i,
      longWalk: true,
      walkPos: new THREE.Vector3(sx, SURFACE + 0.14, 0),
      keep: 2.4,
      ringOuter: 1.38,
      footprint: 1.2,
    };
    marker.userData.stop = stop;
    stops.push(stop);
    if (world.attachStationModel) world.attachStationModel(event, marker, "LongWalk");
    if (event.era === "Cosmos") CosmosStations.register(event, marker);
    addRail(sx, event.era, i);
  });
  addRail(endX - 2, placed[placed.length - 1].event.era, -1);

  const rail = { pts: railPts, cum: [0], len: 0, stopS: stops.map(() => 0) };
  for (let j = 1; j < railPts.length; j++) {
    rail.cum.push(rail.cum[j - 1] + Math.hypot(railPts[j].x - railPts[j - 1].x, railPts[j].z - railPts[j - 1].z));
  }
  rail.len = rail.cum[rail.cum.length - 1];
  railPts.forEach((p, j) => { if (p.stop >= 0) rail.stopS[p.stop] = rail.cum[j]; });
  function railIndexAt(s) {
    const cum = rail.cum;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  rail.at = function (s) {
    s = Math.max(0, Math.min(rail.len, s));
    const j = railIndexAt(s);
    const a = rail.pts[j];
    const b = rail.pts[Math.min(j + 1, rail.pts.length - 1)];
    const seg = rail.cum[j + 1] - rail.cum[j] || 1;
    const t = Math.max(0, Math.min(1, (s - rail.cum[j]) / seg));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: SURFACE + 0.14 };
  };
  rail.tangent = function (s) {
    const a = rail.at(s - 0.4);
    const b = rail.at(s + 0.4);
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  };
  rail.nearestS = function (x, z) {
    let bs = 0, bd = Infinity;
    for (let j = 0; j < rail.pts.length - 1; j++) {
      const a = rail.pts[j], b = rail.pts[j + 1];
      const abx = b.x - a.x, abz = b.z - a.z;
      const l2 = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / l2));
      const d = Math.hypot(x - a.x - abx * t, z - a.z - abz * t);
      if (d < bd) { bd = d; bs = rail.cum[j] + (rail.cum[j + 1] - rail.cum[j]) * t; }
    }
    return bs;
  };
  rail.rebuild = function () {};

  const pathGroup = new THREE.Group();
  pathGroup.name = "long-walk-path";
  group.add(pathGroup);
  loadPathSurfaces(tier).then(() => {
    rebuildEraPath(pathGroup, railPts, { tier, groundY: () => SURFACE + 0.12 });
  });
  rebuildEraPath(pathGroup, railPts, { tier, groundY: () => SURFACE + 0.12 });

  // Date signs along the path edge, plus the scale-change sign.
  const signs = new THREE.Group();
  group.add(signs);
  const signEvery = Math.max(48, length / 14);
  for (let x = startX + 18, n = 0; x < endX - 12; x += signEvery, n++) {
    const s = rail.nearestS(x, 0);
    const years = yearsAtX(rail.at(s).x);
    const sign = makeSign(formatYears(years), n % 2 === 0 ? 1 : -1);
    sign.position.set(x, SURFACE + 0.12, (n % 2 === 0 ? 1 : -1) * 2.7);
    sign.rotation.y = n % 2 === 0 ? 0.15 : Math.PI - 0.15;
    signs.add(sign);
  }
  const scaleSign = makeSign("Last 10 million years expanded", 1);
  scaleSign.position.set(zoomX, SURFACE + 0.12, -2.85);
  scaleSign.rotation.y = Math.PI;
  signs.add(scaleSign);

  function yearsAtX(x) {
    if (placed.length === 1) return placed[0].event.t;
    if (x <= placed[0].x) return placed[0].event.t;
    if (x >= placed[placed.length - 1].x) return placed[placed.length - 1].event.t;
    for (let i = 1; i < placed.length; i++) {
      if (x <= placed[i].x) {
        const a = placed[i - 1];
        const b = placed[i];
        const t = (x - a.x) / Math.max(1e-4, b.x - a.x);
        return a.event.t + (b.event.t - a.event.t) * t;
      }
    }
    return placed[placed.length - 1].event.t;
  }

  function yearsPerStep(x) {
    const a = yearsAtX(x);
    const b = yearsAtX(x + 0.8);
    return Math.abs(a - b);
  }

  const island = {
    name: "Long Walk",
    color: "#d7c4a3",
    cx: 0,
    cz: 0,
    walk: HALF_W - 0.4,
    rockR: HALF_W + 0.8,
    index: 6,
    events,
    longWalk: true,
  };

  function eraAt(x) {
    let best = placed[0];
    let bd = Infinity;
    for (const row of placed) {
      const d = Math.abs(row.x - x);
      if (d < bd) { bd = d; best = row; }
    }
    return eraByName.get(best.event.era);
  }

  function contains(x, z) {
    return x >= startX - 1 && x <= endX + 1 && Math.abs(z) <= HALF_W + 0.6;
  }

  const loaded = new Set();
  function syncModels(px, phone) {
    const near = phone ? 42 : 70;
    const far = phone ? 78 : 140;
    for (const stop of stops) {
      const d = Math.abs(stop.position.x - px);
      const spec = stop.modelSpec;
      if (d <= near) {
        if (stop.event.era === "Cosmos") CosmosStations.load();
        if (spec && spec.state !== "mounted" && spec.state !== "loading") IslandModels.loadStationModel(spec);
        loaded.add(stop);
      } else if (phone && d > far && spec && spec.state === "mounted") {
        IslandModels.unloadStationModel(spec);
      }
    }
  }

  return {
    group,
    stops,
    rail,
    island,
    startX,
    endX,
    zoomX,
    length,
    contains,
    eraAt,
    yearsAtX,
    yearsPerStep,
    formatYears,
    syncModels,
    setVisible(on) { group.visible = !!on; },
  };
}
