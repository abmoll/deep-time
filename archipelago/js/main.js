/* Archipelago of Eras. Overview, free walk, and guided travel over the shared timeline. */
import * as THREE from "three";
import { ArchipelagoWorld } from "./world.js";
import { ArchipelagoMarkers } from "./markers.js";
import { LucyViewer } from "./lucyViewer.js";
import { drawLongWalkStrip } from "./miniMap.js";
window.THREE = THREE;
(function () {
  const DT = window.DeepTime;
  const canvas = document.getElementById("view");
  const loading = document.getElementById("loading");
  const bootError = document.getElementById("boot-error");
  const card = document.getElementById("card");
  const cardClose = document.getElementById("card-close");
  const cardName = document.getElementById("card-name");
  const cardDate = document.getElementById("card-date");
  const cardText = document.getElementById("card-text");
  const cardPlay = document.getElementById("card-play");
  const cardInspect = document.getElementById("card-inspect");
  const cardEpisode = document.getElementById("card-episode");
  const cardMark = document.getElementById("card-mark");
  const eraTitle = document.getElementById("era-title");
  const backBtn = document.getElementById("back");
  const prevBtn = document.getElementById("prev");
  const nextBtn = document.getElementById("next");
  const bar = document.getElementById("bar");
  const hint = document.getElementById("hint");
  const indyBtn = document.getElementById("indy-btn");
  const videosBtn = document.getElementById("videos-btn");
  const videosPanel = document.getElementById("videos-panel");
  const videosList = document.getElementById("videos-list");
  const videosClose = document.getElementById("videos-close");
  const player = document.getElementById("player");
  const playerBackdrop = document.getElementById("player-backdrop");
  const playerTitle = document.getElementById("player-title");
  const playerClose = document.getElementById("player-close");
  const video = document.getElementById("player-video");
  const pin = document.getElementById("pin");
  const labelLayer = document.getElementById("labels");
  const auditEl = document.getElementById("audit");
  const eraJump = document.getElementById("era-jump");
  const eraJumpRow = document.getElementById("era-jump-row");
  const listBtn = document.getElementById("list-btn");
  const stationDrawer = document.getElementById("station-drawer");
  const stationDrawerBackdrop = document.getElementById("station-drawer-backdrop");
  const stationDrawerClose = document.getElementById("station-drawer-close");
  const stationDrawerTitle = document.getElementById("station-drawer-title");
  const stationList = document.getElementById("station-list");
  const stationSheet = stationDrawer ? stationDrawer.querySelector(".station-sheet") : null;
  const longWalkHud = document.getElementById("long-walk-hud");
  const yearsAgoEl = document.getElementById("years-ago");
  const yearsStepEl = document.getElementById("years-step");
  const walkProgress = document.getElementById("walk-progress");
  const walkProgressFill = document.getElementById("walk-progress-fill");
  let miniMapCanvas = null;

  function fail(message) {
    loading.hidden = true;
    bootError.hidden = false;
    bootError.classList.add("show");
    bootError.textContent = message;
  }
  window.addEventListener("error", (event) => {
    if (!window.ARCH) fail(String(event.message || event.error || "Something went wrong."));
  });
  if (!window.THREE) return fail("Three.js did not load. Check the network and reload.");
  if (!DT || !DT.ev || !DT.eras) return fail("Timeline data did not load.");

  const coarseQuery = matchMedia("(pointer: coarse)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function detectTier() {
    const asked = new URLSearchParams(location.search).get("tier");
    if (asked === "ultra" || asked === "high" || asked === "phone") return asked;
    const mem = navigator.deviceMemory || 8;
    const cores = navigator.hardwareConcurrency || 8;
    if (coarseQuery.matches || innerWidth < 900 || mem <= 4 || cores <= 4) return "phone";
    if (innerWidth >= 1400 && mem >= 8 && cores >= 8) return "ultra";
    return "high";
  }
  const tier = detectTier();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !coarseQuery.matches,
      alpha: false,
      powerPreference: "high-performance",
      stencil: false,
    });
  } catch (err) {
    return fail("This browser could not start WebGL.\n" + err.message);
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x03050d, 1);

  const camera = new THREE.PerspectiveCamera(tier === "phone" ? 60 : 46, 1, 0.12, 4000);
  const scene = new THREE.Scene();
  const world = ArchipelagoWorld.create(scene, renderer, camera, { coarse: tier === "phone", tier });
  let composer = null;
  if (tier !== "phone") {
    Promise.all([
      import("three/addons/postprocessing/EffectComposer.js"),
      import("three/addons/postprocessing/RenderPass.js"),
      import("three/addons/postprocessing/UnrealBloomPass.js"),
      import("three/addons/postprocessing/OutputPass.js"),
    ]).then(([composerMod, renderMod, bloomMod, outputMod]) => {
      composer = new composerMod.EffectComposer(renderer);
      composer.addPass(new renderMod.RenderPass(scene, camera));
      const bloom = new bloomMod.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), tier === "ultra" ? 0.38 : 0.18, 0.4, 0.88);
      composer.addPass(bloom);
      composer.addPass(new outputMod.OutputPass());
      composer.setSize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    }).catch((err) => console.warn("Postprocessing unavailable", err));
  }

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const keys = new Set();
  let mode = "overview";
  let selected = null;
  let currentEra = world.islands[0];
  let here = world.stops[0];
  let yaw = 0.4;
  let pitchAngle = 0.2;
  // Smoothed camera state (eases toward the target yaw/pitch/position every frame).
  let camYaw = 0.4;
  let camPitch = 0.2;
  let camDist = followDistInit();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camReady = false;
  const vel = { x: 0, z: 0 };
  // Tuned for a slower, more precise stroll (previous values: walk 12, look 0.005 / 0.0035 rad per px).
  const WALK_SPEED = 6;
  const LOOK_SENS_MOUSE = 0.0032;
  const LOOK_SENS_TOUCH = 0.0027;
  let lastLookAt = -10;
  let longWalkPanHold = false;
  const LONG_WALK_PAN = 100 * Math.PI / 180;
  let travelYaw = null;
  let railVel = 0;
  let manualRail = false;
  function followDistInit() {
    return tier === "phone" ? 7.6 : 6.1;
  }
  function wrapAngle(a) {
    return Math.atan2(Math.sin(a), Math.cos(a));
  }
  function onLongWalk() {
    return !!(world.longWalkActive && world.longWalkActive());
  }
  function longWalkHeading(dir) {
    const tg = rail.tangent(railS);
    const d = dir < 0 ? -1 : 1;
    return Math.atan2(tg.x * d, tg.z * d);
  }
  function clampLongWalkPan(dir) {
    const base = longWalkHeading(dir);
    let delta = wrapAngle(yaw - base);
    if (delta > LONG_WALK_PAN) delta = LONG_WALK_PAN;
    if (delta < -LONG_WALK_PAN) delta = -LONG_WALK_PAN;
    yaw = base + delta;
  }
  function dampAngle(current, target, lambda, dt) {
    return current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt));
  }
  function snapCamera() {
    camReady = false;
    vel.x = 0;
    vel.z = 0;
  }
  let followDist = tier === "phone" ? 7.6 : 6.1;
  let overviewYaw = 0.18;
  let overviewPitch = 0.5;
  let overviewDist = 220;
  let idle = 0;
  let guide = null;
  let flight = null;
  let running = true;
  let pauses = 0;
  let returnFocus = null;
  const clock = new THREE.Clock();
  let readyResolve;
  const ready = new Promise((resolve) => {
    readyResolve = resolve;
  });
  let booted = false;

  function phoneChrome() {
    return coarseQuery.matches || navigator.maxTouchPoints > 0 && innerWidth <= 900 || innerWidth <= 760;
  }
  function syncChromeClass() {
    document.body.classList.toggle("island", mode === "island" || mode === "fly");
    document.body.classList.toggle("overview", mode === "overview");
    document.body.classList.toggle("long-walk", !!(world.longWalkActive && world.longWalkActive()));
  }

  function eventDate(event) {
    if (event.date) return event.date;
    const t = event.t;
    const num = (v, d) => v.toLocaleString("en-US", { maximumFractionDigits: d });
    if (t >= 1e9) return num(t / 1e9, 2) + " billion years ago";
    if (t >= 1e6) return num(t / 1e6, 1) + " million years ago";
    return num(t, 0) + " years ago";
  }
  function trimNum(n) {
    return String(n).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  }
  function endpoint(t) {
    if (t >= 1e9) return { n: Math.round((t / 1e9) * 100) / 100, unit: "billion" };
    if (t >= 1e6) return { n: Math.round((t / 1e6) * 10) / 10, unit: "million" };
    return { n: Math.round(t).toLocaleString("en-US"), unit: "years" };
  }
  function eraSpan(i) {
    const eras = DT.eras;
    const start = eras[i][1];
    if (i === eras.length - 1) return Math.round(DT.NOW - start) + " CE – today";
    if (eras[i][3] != null) {
      const year = Math.round(DT.NOW - eras[i][3]);
      const a = endpoint(start);
      const left = a.unit === "years" ? a.n : trimNum(a.n) + " " + a.unit;
      return left + " years ago – " + year + " CE";
    }
    const a = endpoint(start);
    const b = endpoint(eras[i + 1][1]);
    if (a.unit === b.unit && a.unit !== "years") return trimNum(a.n) + " – " + trimNum(b.n) + " " + a.unit + " years ago";
    const left = a.unit === "years" ? a.n : trimNum(a.n) + " " + a.unit;
    const right = b.unit === "years" ? b.n : trimNum(b.n) + " " + b.unit;
    return left + " – " + right + " years ago";
  }
  function mediaURL(rel, ext) {
    return new URL("../" + rel + ext, document.baseURI).href;
  }
  function findStop(name) {
    return world.stops.find((stop) => stop.event.n === name) || null;
  }

  function eraLabel(name) {
    if (name === "Hominid Era") return "Hominids";
    if (name === "Early Civilizations") return "Early Civs";
    return name;
  }
  const eraLabels = world.islands.map((isl) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "era-label";
    btn.innerHTML = "<strong></strong><span></span>";
    btn.querySelector("strong").textContent = eraLabel(isl.name).toUpperCase();
    btn.querySelector("span").textContent = eraSpan(isl.index);
    btn.addEventListener("click", () => flyTo(firstStop(isl)));
    btn.island = isl;
    labelLayer.appendChild(btn);
    return btn;
  });

  function firstStop(era) {
    return world.stops.find((stop) => stop.era === era);
  }

  const stopTags = world.stops.map((stop) => {
    return makeStopTag(stop);
  });
  function makeStopTag(stop) {
    if (stop.tag) return stop.tag;
    const el = document.createElement("div");
    el.className = "stop-tag";
    el.innerHTML = "<span></span><b>Next →</b>";
    el.querySelector("span").textContent = stop.event.n;
    el.style.setProperty("--mark", stop.era.color);
    el.hidden = true;
    el.style.pointerEvents = "auto";
    el.style.cursor = "pointer";
    el.addEventListener("click", (event) => {
      event.stopPropagation();
      if (mode === "island") goToStation(stop);
    });
    labelLayer.appendChild(el);
    stop.tag = el;
    return el;
  }
  const gateTags = world.gateways.map((gate) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gate-tag";
    const name = eraLabel(gate.other.name);
    btn.textContent = gate.forward ? "To " + name + " →" : "← To " + name;
    btn.setAttribute("aria-label", "Cross the bridge to " + name);
    btn.hidden = true;
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      crossGateway(gate);
    });
    labelLayer.appendChild(btn);
    gate.tag = btn;
    return btn;
  });
  const _tagV = new THREE.Vector3();
  function placeTag(el, x, y, z) {
    _tagV.set(x, y, z).project(camera);
    if (_tagV.z > 1 || _tagV.z < -1) {
      el.hidden = true;
      return null;
    }
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const sx = (_tagV.x * 0.5 + 0.5) * w;
    const sy = (-_tagV.y * 0.5 + 0.5) * h;
    if (sx < -40 || sx > w + 40 || sy < 20 || sy > h - 20) {
      el.hidden = true;
      return null;
    }
    el.hidden = false;
    const bw = el._bw || (el._bw = el.offsetWidth || 90);
    const bh = el._bh || (el._bh = el.offsetHeight || 24);
    const cx = Math.max(bw * 0.5 + 6, Math.min(w - bw * 0.5 - 6, sx));
    el.style.transform = "translate(-50%, -100%) translate(" + cx.toFixed(1) + "px, " + sy.toFixed(1) + "px)";
    return { x: cx, y: sy, w: bw, h: bh };
  }
  function layoutWalkTags() {
    const active = mode === "island" && !document.body.classList.contains("plate-mode");
    if (!active) {
      stopTags.forEach((el) => { el.hidden = true; });
      gateTags.forEach((el) => { el.hidden = true; });
      return;
    }
    const tx = world.traveler.position.x;
    const tz = world.traveler.position.z;
    const cardRect = !card.hidden ? card.getBoundingClientRect() : null;
    const onLongWalk = !!(world.longWalkActive && world.longWalkActive());
    const onBridge = !onLongWalk && !world.islandAt(tx, tz);
    if (onLongWalk) gateTags.forEach((el) => { el.hidden = true; });
    const ranked = world.stops
      .filter((st) => st.era === currentEra || onBridge)
      .map((st) => ({ st, d: Math.hypot(st.position.x - tx, st.position.z - tz) }))
      .filter((o) => o.d < 34)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    const shown = new Set(ranked.map((o) => o.st));
    const nextStop = selected ? world.stops[selected.index + 1] : null;
    const placed = [];
    for (const stop of world.stops) {
      const el = stop.tag;
      if (!shown.has(stop) || (stop === selected && !card.hidden)) {
        el.hidden = true;
        continue;
      }
      el.classList.toggle("is-next", stop === nextStop);
      const box = placeTag(el, stop.position.x, world.SURFACE + 3.9, stop.position.z);
      if (!box) continue;
      if (cardRect && box.y > cardRect.top - 4 && box.y - box.h < cardRect.bottom && Math.abs(box.x - (cardRect.left + cardRect.right) / 2) < (cardRect.width + box.w) / 2) {
        el.hidden = true;
        continue;
      }
      for (const q of placed) {
        if (Math.abs(box.x - q.x) < (box.w + q.w) * 0.5 && Math.abs(box.y - q.y) < box.h + 4) {
          el.hidden = true;
          break;
        }
      }
      if (!el.hidden) placed.push(box);
    }
    const gateBoxes = [];
    for (const gate of world.gateways) {
      const d = Math.hypot(gate.position.x - tx, gate.position.z - tz);
      if (onLongWalk || (gate.island !== currentEra && !onBridge) || d > 42) {
        gate.tag.hidden = true;
        continue;
      }
      const gb = placeTag(gate.tag, gate.position.x, world.SURFACE + 4.9, gate.position.z);
      if (gb) gateBoxes.push(gb);
    }
    // Keep stop names from colliding with gateway signs.
    for (const stop of world.stops) {
      const el = stop.tag;
      if (el.hidden) continue;
      const r = el.getBoundingClientRect();
      for (const gb of gateBoxes) {
        if (r.left < gb.x + gb.w / 2 + 4 && r.right > gb.x - gb.w / 2 - 4 && r.top < gb.y + 4 && r.bottom > gb.y - gb.h - 4) {
          // Stack the stop name just above the gateway sign instead of hiding it.
          const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform);
          if (m) el.style.transform = "translate(-50%, -100%) translate(" + m[1] + "px, " + (gb.y - gb.h - 8).toFixed(1) + "px)";
          break;
        }
      }
    }
  }
  function hintText() {
    if (mode === "overview") return "Click an island, or choose an era along the bottom.";
    if (phoneChrome()) return "‹ › step · Drag to look · Drag up or down for height";
    return "Drag to look · Drag up or down for height · ‹ › walks time";
  }
  function showChrome() {
    syncChromeClass();
    const onMap = mode === "overview";
    backBtn.hidden = onMap;
    if (indyBtn) indyBtn.hidden = onMap;
    eraTitle.hidden = onMap;
    prevBtn.hidden = onMap;
    nextBtn.hidden = onMap;
    if (!onMap) bar.hidden = false;
    syncNavChrome();
    hint.textContent = hintText();
    if (!onMap && world.longWalkActive && world.longWalkActive()) {
      eraTitle.textContent = "LONG WALK";
      eraTitle.style.color = "#f0d7a2";
    } else if (!onMap && currentEra) {
      eraTitle.textContent = eraLabel(currentEra.name).toUpperCase();
      eraTitle.style.color = currentEra.color;
    }
    if (onMap) {
      card.hidden = true;
      renderEraBar();
    } else renderEventBar();
    updateEnds();
  }
  function updateEnds() {
    const index = selected ? selected.index : here ? here.index : 0;
    const atStart = index <= 0;
    const atEnd = index >= world.stops.length - 1;
    prevBtn.disabled = atStart;
    nextBtn.disabled = atEnd;
  }
  function renderEraBar() {
    bar.className = "bar eras";
    bar.setAttribute("aria-label", "Eras");
    bar.replaceChildren();
    for (const isl of world.islands) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "era-btn";
      btn.innerHTML = "<i></i><span></span>";
      btn.querySelector("i").style.background = isl.color;
      btn.querySelector("span").textContent = eraLabel(isl.name);
      btn.setAttribute("aria-label", "Travel to " + eraLabel(isl.name));
      if (here && here.era === isl) btn.setAttribute("aria-current", "true");
      btn.addEventListener("click", () => flyTo(firstStop(isl)));
      bar.appendChild(btn);
    }
  }
  function renderEventBar() {
    if (!currentEra) return;
    bar.className = "bar events";
    const walkingAll = world.longWalkActive && world.longWalkActive();
    bar.setAttribute("aria-label", walkingAll ? "Long Walk events" : eraLabel(currentEra.name) + " events");
    bar.replaceChildren();
    const mine = walkingAll ? world.stops : world.stops.filter((stop) => stop.era === currentEra);
    for (const stop of mine) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dot";
      if (DT.INV.has(stop.event.n)) btn.classList.add("inv");
      if (DT.VIDEOS[stop.event.n]) btn.classList.add("vid");
      btn.style.background = (stop.era && stop.era.color) || currentEra.color;
      const kind = DT.INV.has(stop.event.n) ? "Invention" : "Event";
      const vid = DT.VIDEOS[stop.event.n] ? ", has video" : "";
      btn.setAttribute("aria-label", kind + ": " + stop.event.n + vid);
      if (selected === stop) btn.setAttribute("aria-current", "true");
      btn.addEventListener("click", () => {
        if (mode !== "island") flyTo(stop);
        else startGuide(stop);
      });
      bar.appendChild(btn);
      stop.dot = btn;
    }
    const current = bar.querySelector('[aria-current="true"]');
    if (current) current.scrollIntoView({ inline: "center", block: "nearest" });
    syncNavChrome();
  }

  let cardClosed = null;
  let drawerSwipe = null;
  function islandChromeOn() {
    return mode !== "overview" && !document.body.classList.contains("plate-mode");
  }
  function renderEraJump() {
    if (!eraJumpRow) return;
    eraJumpRow.replaceChildren();
    for (const isl of world.islands) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "era-chip";
      btn.innerHTML = "<i></i><span></span>";
      btn.querySelector("i").style.background = isl.color;
      btn.querySelector("span").textContent = eraLabel(isl.name);
      btn.setAttribute("aria-label", "Travel to " + eraLabel(isl.name));
      if (currentEra === isl) btn.setAttribute("aria-current", "true");
      btn.addEventListener("click", () => jumpToEra(isl));
      eraJumpRow.appendChild(btn);
    }
    const walkChip = document.createElement("button");
    walkChip.type = "button";
    walkChip.className = "era-chip";
    walkChip.innerHTML = "<i></i><span></span>";
    walkChip.querySelector("i").style.background = "#d7c4a3";
    walkChip.querySelector("span").textContent = "Long Walk";
    walkChip.setAttribute("aria-label", "Open the Long Walk");
    if (world.longWalkActive && world.longWalkActive()) walkChip.setAttribute("aria-current", "true");
    walkChip.addEventListener("click", () => enterLongWalk());
    eraJumpRow.appendChild(walkChip);
    const current = eraJumpRow.querySelector('[aria-current="true"]');
    if (current) current.scrollIntoView({ inline: "center", block: "nearest" });
  }
  function jumpToEra(isl) {
    const stop = firstStop(isl);
    if (!stop) return;
    closeStationDrawer();
    if (world.longWalkActive && world.longWalkActive()) {
      startGuide(stop);
      return;
    }
    if (mode === "island" && currentEra === isl) startGuide(stop);
    else flyTo(stop);
  }
  function fillStationList() {
    if (!stationList || !currentEra) return;
    const walkingAll = world.longWalkActive && world.longWalkActive();
    if (stationDrawerTitle) stationDrawerTitle.textContent = walkingAll ? "Long Walk" : eraLabel(currentEra.name);
    stationList.replaceChildren();
    const mine = walkingAll ? world.stops : world.stops.filter((stop) => stop.era === currentEra);
    for (const stop of mine) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "station-item";
      btn.innerHTML = "<span class=\"station-item-name\"></span><span class=\"station-item-date\"></span>";
      btn.querySelector(".station-item-name").textContent = stop.event.n;
      btn.querySelector(".station-item-date").textContent = eventDate(stop.event);
      btn.setAttribute("aria-label", stop.event.n + ", " + eventDate(stop.event));
      if (selected === stop) btn.setAttribute("aria-current", "true");
      btn.addEventListener("click", () => {
        closeStationDrawer();
        startGuide(stop);
        selectStop(stop);
      });
      li.appendChild(btn);
      stationList.appendChild(li);
    }
  }
  function openStationDrawer() {
    if (!stationDrawer || !islandChromeOn()) return;
    fillStationList();
    stationDrawer.hidden = false;
    if (listBtn) listBtn.setAttribute("aria-expanded", "true");
  }
  function closeStationDrawer() {
    if (!stationDrawer) return;
    stationDrawer.hidden = true;
    if (listBtn) listBtn.setAttribute("aria-expanded", "false");
    if (stationSheet) stationSheet.style.transform = "";
    drawerSwipe = null;
  }
  function syncNavChrome() {
    const on = islandChromeOn();
    if (eraJump) eraJump.hidden = !on;
    if (!on) {
      closeStationDrawer();
      return;
    }
    renderEraJump();
    if (stationDrawer && !stationDrawer.hidden) fillStationList();
  }
  function dismissCard() {
    card.hidden = true;
    cardClosed = selected;
  }
  function updateCard(stop) {
    if (cardClosed === stop) {
      card.hidden = true;
      return;
    }
    const event = stop.event;
    card.hidden = false;
    cardName.textContent = event.n;
    cardDate.textContent = eventDate(event);
    cardText.textContent = event.txt;
    const invention = DT.INV.has(event.n);
    cardMark.classList.toggle("inv", invention);
    cardMark.style.setProperty("--mark", stop.era.color);
    card.style.setProperty("--mark", stop.era.color);
    const rel = DT.VIDEOS[event.n];
    if (rel) {
      const src = mediaURL(rel, ".mp4");
      const vtt = mediaURL(rel, ".vtt");
      cardPlay.hidden = false;
      cardPlay.dataset.src = src;
      cardPlay.dataset.vtt = vtt;
      cardPlay.setAttribute("aria-label", "Play video: " + event.n);
      cardPlay.textContent = "▶ Play episode";
      cardEpisode.hidden = false;
    } else {
      cardPlay.hidden = true;
      cardEpisode.hidden = true;
      delete cardPlay.dataset.src;
      delete cardPlay.dataset.vtt;
    }
    if (cardInspect) {
      const inspectable = LucyViewer.canInspect(event.n);
      cardInspect.hidden = !inspectable;
      if (inspectable) cardInspect.textContent = LucyViewer.inspectLabel(event.n);
    }
  }
  function selectStop(stop, opts) {
    opts = opts || {};
    if (opts.show || stop !== selected) cardClosed = null;
    selected = stop;
    here = stop;
    currentEra = stop.era;
    if (!opts.quiet) updateCard(stop);
    if (mode !== "overview") renderEventBar();
    else renderEraBar();
    updateEnds();
    syncNavChrome();
    for (const s of world.stops) {
      if (s.marker.userData.selectRing) s.marker.userData.selectRing.visible = s === stop;
    }
  }

  function armCaptions() {
    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i++) tracks[i].mode = "showing";
  }
  function openVideo(event) {
    const rel = DT.VIDEOS[event.n];
    if (!rel) return;
    returnFocus = document.activeElement;
    playerTitle.textContent = event.n;
    video.pause();
    video.innerHTML = "";
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    const source = document.createElement("source");
    source.src = mediaURL(rel, ".mp4");
    source.type = "video/mp4";
    const track = document.createElement("track");
    track.kind = "captions";
    track.srclang = "en";
    track.label = "English";
    track.default = true;
    track.src = mediaURL(rel, ".vtt");
    video.append(source, track);
    video.load();
    player.hidden = false;
    pauseRender();
    const playPromise = video.play();
    if (playPromise && playPromise.catch) playPromise.catch(() => {});
    armCaptions();
    video.addEventListener("loadedmetadata", armCaptions, { once: true });
    track.addEventListener("load", armCaptions, { once: true });
    window.setTimeout(armCaptions, 300);
    playerClose.focus();
  }
  function closeVideo() {
    if (player.hidden) return;
    video.pause();
    player.hidden = true;
    video.innerHTML = "";
    resumeRender();
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  }
  function setVideos(open) {
    videosPanel.hidden = !open;
    videosBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      const first = videosList.querySelector("button");
      if (first) first.focus();
    }
  }

  function buildVideoList() {
    const byEra = new Map();
    for (const stop of world.stops) {
      if (!DT.VIDEOS[stop.event.n]) continue;
      if (!byEra.has(stop.era)) byEra.set(stop.era, []);
      byEra.get(stop.era).push(stop);
    }
    videosList.replaceChildren();
    for (const [era, stops] of byEra) {
      for (const stop of stops) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "v-item";
        btn.innerHTML = "<span></span><small></small>";
        btn.querySelector("span").textContent = stop.event.n;
        btn.querySelector("small").textContent = eraLabel(era.name);
        btn.setAttribute("aria-label", "Go to video: " + stop.event.n);
        btn.addEventListener("click", () => {
          setVideos(false);
          if (mode === "island" && currentEra === stop.era) startGuide(stop);
          else flyTo(stop);
        });
        li.appendChild(btn);
        videosList.appendChild(li);
      }
    }
  }

  function lookToward(stop) {
    const dx = stop.position.x - travelerX();
    const dz = stop.position.z - travelerZ();
    yaw = Math.atan2(dx, dz);
  }
  function travelerX() { return world.traveler.position.x; }
  function travelerZ() { return world.traveler.position.z; }

  /* ---------------- Rail-only chronological walking ---------------- */
  const rail = world.rail;
  let railS = 0;
  let railTrip = null; // { target, stop, speed|dur, glide, t, from, thenStop }
  let hominidPhoneStop = null;
  let holdDir = 0; // -1 / +1 while Back / Forward is held
  let railMoving = false;
  const RAIL_SPEED = 6.2;
  function walkPosOf(stop) {
    return stop.walkPos || stop.position;
  }
  function faceStation(stop, instant) {
    const w = world.traveler.position;
    const dx = stop.position.x - w.x;
    const dz = stop.position.z - w.z;
    if (dx * dx + dz * dz < 1e-4) return;
    const want = Math.atan2(dx, dz);
    world.traveler.rotation.y = instant ? want : dampAngle(world.traveler.rotation.y, want, 4.5, faceStation.dt || 0.016);
  }
  function placeTraveler(stop) {
    railS = rail.stopS[stop.index];
    const w = rail.at(railS);
    world.traveler.position.set(w.x, w.y, w.z);
    world.traveler.visible = true;
    railTrip = null;
    holdDir = 0;
    faceStation(stop, true);
    // Frame Indy and the exhibit side by side: look from behind Indy toward the station.
    const dx = stop.position.x - w.x;
    const dz = stop.position.z - w.z;
    const toStation = Math.atan2(dx, dz);
    const t = rail.tangent(railS);
    yaw = toStation + wrapAngle(Math.atan2(t.x, t.z) - toStation) * 0.28;
    // Portrait phones have a narrow horizontal field. These Cosmos exhibits
    // otherwise sit against the left edge, so aim the default look at the station.
    const viewH = canvas.clientHeight || innerHeight;
    const viewW = canvas.clientWidth || innerWidth;
    if (tier === "phone" && viewH > viewW && stop.era && stop.era.name === "Cosmos") {
      const n = stop.event && stop.event.n;
      if (n === "Big Bang" || n === "Peak star formation" || n === "Milky Way forms" || n === "Andromeda forms") yaw = toStation;
    }
    // Portrait phones otherwise park these Life exhibits against the screen edge.
    if (tier === "phone" && viewH > viewW && stop.era && stop.era.name === "Life") {
      const n = stop.event && stop.event.n;
      if (n === "First life" || n === "Stromatolites" || n === "Eukaryotes" || n === "First hominins" || n === "First primates") yaw = toStation;
    }
    // Early Civilizations exhibits are wide landmarks. On a portrait phone, look
    // straight at the station so the model stays centered instead of sliding to the edge.
    if (tier === "phone" && viewH > viewW && stop.era && stop.era.name === "Early Civilizations") {
      yaw = toStation;
      const n = stop.event && stop.event.n;
      // The arch sits slightly right of the walk stop on a portrait phone.
      if (n === "Birth of Jesus") yaw = toStation - 0.28;
    }
    // Hominid Era exhibits face the trail stop. On a portrait phone, look
    // straight at the station so the front of the bust stays centered.
    if (tier === "phone" && viewH > viewW && stop.era && stop.era.name === "Hominid Era") {
      yaw = toStation;
      if (riseLevel <= 0) followDist = 9.6;
      frameHominidPhone(stop);
    }
    // Earth exhibits are globes and compact dioramas. On a portrait phone,
    // look straight at the station so each model stays centered.
    if (tier === "phone" && viewH > viewW && stop.era && stop.era.name === "Earth") {
      yaw = toStation;
    }
    // Modern exhibits are wide landmarks. On a portrait phone, look straight
    // at the station so the model stays centered instead of sliding to the edge.
    if (tier === "phone" && viewH > viewW && stop.era && stop.era.name === "Modern") {
      yaw = toStation;
    }
    if (world.longWalkActive && world.longWalkActive()) {
      const tg = rail.tangent(railS);
      yaw = Math.atan2(tg.x, tg.z);
    }
  }
  function frameHominidPhone(stop, face) {
    if (!(tier === "phone" && (canvas.clientHeight || innerHeight) > (canvas.clientWidth || innerWidth))) return;
    if (!stop || !stop.era || stop.era.name !== "Hominid Era") return;
    if (world.longWalkActive && world.longWalkActive()) {
      if (riseLevel <= 0) followDist = 9.6;
      return;
    }
    if (face) {
      const w = world.traveler.position;
      yaw = Math.atan2(stop.position.x - w.x, stop.position.z - w.z);
    }
    if (riseLevel <= 0) followDist = 9.6;
  }
  function nearestRailStop() {
    let best = 0;
    let bd = Infinity;
    rail.stopS.forEach((s, i) => {
      const d = Math.abs(s - railS);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function railStopAt(x, z) {
    // Station whose walk stop is at (x, z), if any.
    let best = null;
    let bd = 0.6;
    for (const st of world.stops) {
      const w = walkPosOf(st);
      const d = Math.hypot(w.x - x, w.z - z);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  }
  function goToStation(stop, opts) {
    opts = opts || {};
    if (!stop) return;
    if (mode !== "island") {
      flyTo(stop);
      return;
    }
    holdDir = 0;
    const target = rail.stopS[stop.index];
    const fromIdx = nearestRailStop();
    const gap = Math.abs(stop.index - fromIdx);
    const dist = Math.abs(target - railS);
    if (dist < 0.05) {
      railTrip = null;
      selectStop(stop, { show: opts.show !== false });
      return;
    }
    const sameEra = stop.era === world.stops[fromIdx].era;
    const walk = (sameEra || (world.longWalkActive && world.longWalkActive())) && gap <= 3 && !opts.glide;
    if (onLongWalk()) longWalkPanHold = false;
    railTrip = {
      target,
      stop,
      glide: !walk,
      t: 0,
      from: railS,
      dur: reducedMotion ? 0.35 : walk ? Math.max(0.6, dist / RAIL_SPEED) : Math.min(1.4, 0.9 + dist / 900),
      show: opts.show !== false,
    };
    vel.x = 0;
    vel.z = 0;
  }
  function railStep(dir) {
    if (playerOpen() || !videosPanel.hidden || mode !== "island") {
      if (mode === "overview") stepGuidedOverview(dir);
      return;
    }
    let idx;
    if (dir > 0) {
      idx = rail.stopS.findIndex((s) => s > railS + 0.3);
      if (idx < 0) return;
    } else {
      idx = -1;
      for (let i = rail.stopS.length - 1; i >= 0; i--) if (rail.stopS[i] < railS - 0.3) { idx = i; break; }
      if (idx < 0) return;
    }
    goToStation(world.stops[idx]);
  }
  function stepGuidedOverview(dir) {
    const index = selected ? selected.index : here ? here.index : 0;
    const stop = world.stops[index + dir];
    if (stop) flyTo(stop);
  }
  function railReadInput() {
    let d = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp") || keys.has("KeyD")) d += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown") || keys.has("KeyA")) d -= 1;
    d += holdDir;
    return Math.max(-1, Math.min(1, d));
  }

  function framingLift() {
    if (mode !== "island" || card.hidden) return 0;
    const h = canvas.clientHeight || innerHeight;
    const w = canvas.clientWidth || innerWidth;
    const top = card.getBoundingClientRect().top;
    const covered = top > 0 && top < h ? (h - top) / h : 0.3;
    // Portrait phones: the card covers much of the lower half, so lift more.
    return (h > w ? 2.2 : 1.3) + covered * (h > w ? 3.2 : 1.6);
  }
  // Orbit camera: yaw/pitch circle the pivot (Indy, or midway between Indy and the station he
  // is stopped at) so a full 360° turn keeps both in frame from every angle.
  const orbitPivot = new THREE.Vector3();
  let pivotReady = false;
  function riseEase(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  }
  function orbitTargetPivot(out) {
    const t = world.traveler.position;
    // Walk view pivots on the traveler. As rise increases, the pivot blends toward the
    // island center so every height looks over the surface and track, not the cliff.
    out.set(t.x, t.y + 1.25, t.z);
    if (riseLevel > 0 && currentEra && !(world.longWalkActive && world.longWalkActive())) {
      const blend = riseEase(Math.min(1, riseLevel / 0.7));
      out.x += (currentEra.cx - out.x) * blend;
      out.z += (currentEra.cz - out.z) * blend;
      out.y += (world.SURFACE + 1.4 - out.y) * blend;
    }
    return out;
  }
  const _pv = new THREE.Vector3();
  function writeFollow(pos, outPos, outLook, useYaw, usePitch, useDist, pivot) {
    const y = useYaw == null ? yaw : useYaw;
    const p = usePitch == null ? pitchAngle : usePitch;
    const dist = useDist == null ? followDist : useDist;
    const c = pivot || pos;
    const base = pivot ? 0 : 1.25;
    outLook.set(c.x, pivot ? c.y : pos.y + base, c.z);
    outPos.set(c.x - Math.sin(y) * dist * Math.cos(p), outLook.y + Math.sin(p) * dist, c.z - Math.cos(y) * dist * Math.cos(p));
  }
  const PITCH_MIN = 0.06;
  const PITCH_MAX = 1.35;
  const WALK_PITCH = 0.2;
  const RISE_PITCH = 1.42;
  const RISE_PER_PX = 1 / 280;
  const ZOOM_MIN = 3.4;
  const ZOOM_MAX = 18;
  let riseLevel = 0;
  function walkDist() {
    return followDistInit();
  }
  function riseDist() {
    const radius = currentEra && currentEra.rockR ? currentEra.rockR : 32;
    return Math.max(tier === "phone" ? 48 : 42, radius * 2.15);
  }
  function applyRiseCamera() {
    const t = riseEase(riseLevel);
    pitchAngle = WALK_PITCH + (RISE_PITCH - WALK_PITCH) * t;
    followDist = walkDist() + (riseDist() - walkDist()) * t;
  }
  function setRiseLevel(next) {
    riseLevel = Math.max(0, Math.min(1, next));
    applyRiseCamera();
    lastLookAt = performance.now() / 1000;
  }
  function resetLook() {
    setRiseLevel(0);
  }
  function nudgeRise(dy) {
    if (mode !== "island" && mode !== "fly") return;
    if (!dy) return;
    setRiseLevel(riseLevel - dy * RISE_PER_PX);
  }
  const _fp = new THREE.Vector3();
  const _fl = new THREE.Vector3();
  function applyFollow(dt) {
    orbitTargetPivot(_pv);
    if (!pivotReady || !camReady || dt == null) {
      orbitPivot.copy(_pv);
      pivotReady = true;
    } else orbitPivot.lerp(_pv, 1 - Math.exp(-3.5 * dt));
    writeFollow(world.traveler.position, _fp, _fl, camYaw, camPitch, camDist, orbitPivot);
    const floor = world.railGroundY(_fp.x, _fp.z) + 0.45;
    if (_fp.y < floor) _fp.y = floor;
    const lift = 0; // keep Indy vertically centered on screen
    _fl.y -= lift;
    if (!camReady || dt == null) {
      camPos.copy(_fp);
      camLook.copy(_fl);
      camReady = true;
    } else {
      const k = 1 - Math.exp(-(drag ? 16 : 8) * dt);
      camPos.lerp(_fp, k);
      camLook.lerp(_fl, k);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }
  function applyOverview(dt) {
    idle += dt;
    const yawNow = overviewYaw + Math.sin(idle * 0.07) * 0.045;
    const dist = overviewDist;
    const pitch = overviewPitch;
    const c = world.overviewCenter;
    camera.position.set(
      c.x + Math.sin(yawNow) * dist * Math.cos(pitch),
      c.y + Math.sin(pitch) * dist,
      c.z + Math.cos(yawNow) * dist * Math.cos(pitch)
    );
    camera.lookAt(c);
  }
  function approachYaw(stop) {
    const next = world.stops[stop.index + 1];
    const aim = next && next.era === stop.era ? next.position : stop.position;
    const dx = aim.x - stop.position.x || stop.position.x - stop.era.cx;
    const dz = aim.z - stop.position.z || stop.position.z - stop.era.cz;
    return Math.atan2(dx, dz);
  }
  function flyTo(stop, done) {
    if (!stop) return;
    guide = null;
    const fromPos = camera.position.clone();
    const fromLook = mode === "overview" ? world.overviewCenter.clone() : world.traveler.position.clone().setY(world.traveler.position.y + 1.3);
    const endYaw = approachYaw(stop);
    const prevYaw = yaw;
    yaw = endYaw;
    resetLook();
    pitchAngle = WALK_PITCH;
    followDist = walkDist();
    const destPos = new THREE.Vector3();
    const destLook = new THREE.Vector3();
    writeFollow(walkPosOf(stop), destPos, destLook, endYaw, 0.2, followDist, walkPosOf(stop).clone().setY(walkPosOf(stop).y + 1.25));
    yaw = prevYaw;
    world.traveler.visible = true;
    placeTraveler(stop);
    flight = {
      t: 0,
      dur: reducedMotion ? 0.4 : 2.6,
      fromPos,
      fromLook,
      destPos,
      destLook,
      stop,
      endYaw,
      done,
    };
    mode = "fly";
    currentEra = stop.era;
    showChrome();
    selectStop(stop, { quiet: true });
    card.hidden = true;
  }
  function finishFlight() {
    const done = flight.done;
    const stop = flight.stop;
    if (riseLevel <= 0) pitchAngle = WALK_PITCH;
    mode = "island";
    currentEra = stop.era;
    placeTraveler(stop);
    flight = null;
    camYaw = yaw;
    camPitch = pitchAngle;
    camDist = followDist;
    snapCamera();
    showChrome();
    selectStop(stop);
    applyFollow();
    if (done) done();
  }

  function pointOnPath(pts, t) {
    let total = 0;
    const seg = [];
    for (let i = 1; i < pts.length; i++) {
      const d = pts[i].distanceTo(pts[i - 1]);
      seg.push(d);
      total += d;
    }
    if (!total) return pts[0].clone();
    let remain = Math.max(0, Math.min(1, t)) * total;
    for (let i = 0; i < seg.length; i++) {
      if (remain <= seg[i] || i === seg.length - 1) {
        const k = seg[i] ? Math.min(1, remain / seg[i]) : 0;
        return pts[i].clone().lerp(pts[i + 1], k);
      }
      remain -= seg[i];
    }
    return pts[pts.length - 1].clone();
  }
  function startGuide(stop, opts) {
    if (!stop) return;
    if (mode !== "island") {
      flyTo(stop);
      return;
    }
    return goToStation(stop, opts);
    if (stop.position.distanceTo(world.traveler.position) < 0.4) {
      guide = null;
      selectStop(stop, { show: true });
      return;
    }
    const pts = [world.traveler.position.clone()];
    const add = (p) => {
      if (p.distanceTo(pts[pts.length - 1]) > 0.3) pts.push(p.clone());
    };
    const hereBridge = world.islandAt(world.traveler.position.x, world.traveler.position.z) ? null : world.closestOnBridge(world.traveler.position.x, world.traveler.position.z);
    if (stop.era !== currentEra || hereBridge) {
      // Route over the bridges in order: leave through this island's gateway, cross, arrive through the next.
      const fromIdx = currentEra ? currentEra.index : stop.era.index;
      const toIdx = stop.era.index;
      const step = toIdx >= fromIdx ? 1 : -1;
      for (let i = fromIdx; i !== toIdx; i += step) {
        const br = step > 0 ? world.bridges[i] : world.bridges[i - 1];
        if (!br) continue;
        const samples = step > 0 ? br.samples : br.samples.slice().reverse();
        for (let k = 0; k < samples.length; k += 6) add(samples[k]);
        add(samples[samples.length - 1]);
      }
    } else {
      // Same island: follow the chronological trail when the trip spans other stops.
      const route = stop.era.local && stop.era.local.route;
      if (route && selected && selected.era === stop.era && Math.abs(selected.index - stop.index) >= 1) {
        const isl = stop.era;
        const near = (x, z) => {
          let bi = 0;
          let bd = Infinity;
          route.forEach((r, i) => {
            const d = Math.hypot(isl.cx + r.x - x, isl.cz + r.z - z);
            if (d < bd) { bd = d; bi = i; }
          });
          return bi;
        };
        const a = near(world.traveler.position.x, world.traveler.position.z);
        const b = near(stop.position.x, stop.position.z);
        const dir = b >= a ? 1 : -1;
        for (let i = a; i !== b + dir; i += dir) add(new THREE.Vector3(isl.cx + route[i].x, world.SURFACE, isl.cz + route[i].z));
      }
    }
    add(stop.position);
    let curve;
    if (pts.length === 2) {
      const m = pts[0].clone().lerp(pts[1], 0.5);
      curve = new THREE.CatmullRomCurve3([pts[0], m, pts[1]], false, "centripetal");
    } else curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
    const len = curve.getLength();
    guide = { curve, len, stop, u: 0, dur: reducedMotion ? 0.35 : Math.min(13, Math.max(1.8, len / 6.5 + 0.9)) };
    vel.x = 0;
    vel.z = 0;
  }
  function stepGuided(dir) {
    if (playerOpen() || !videosPanel.hidden) return;
    if (mode === "island") {
      railStep(dir);
      return;
    }
    const index = selected ? selected.index : here ? here.index : 0;
    const stop = world.stops[index + dir];
    if (!stop) return;
    if (mode === "overview") flyTo(stop);
    else startGuide(stop);
  }

  function playerOpen() {
    return !player.hidden || LucyViewer.isOpen();
  }
  function nearestStop(x, z, radius) {
    let best = null;
    let bestD = radius;
    for (const stop of world.stops) {
      const d = Math.hypot(stop.position.x - x, stop.position.z - z);
      if (d < bestD) {
        bestD = d;
        best = stop;
      }
    }
    return best;
  }
  function readMove() {
    let x = 0;
    let y = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) y += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) y -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1;
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
    }
    return { x, y, mag: Math.min(1, mag) };
  }

  function eventOf(object) {
    let node = object;
    while (node) {
      if (node.userData && node.userData.event) return node.userData.event;
      node = node.parent;
    }
    return null;
  }
  function islandOf(object) {
    let node = object;
    while (node) {
      if (node.userData && node.userData.island) return node.userData.island;
      node = node.parent;
    }
    return null;
  }
  function inspectExhibitOf(object) {
    let node = object;
    while (node) {
      if (node.userData) {
        if (node.userData.lucyArticulated) return "lucy";
        if (node.userData.inspectExhibit) return node.userData.inspectExhibit;
      }
      node = node.parent;
    }
    return null;
  }
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointerNdc, camera);
    raycaster.layers.set(0);
    if (mode === "island" || mode === "fly") raycaster.layers.enable(2);
    const markerHits = raycaster.intersectObjects(world.stops.map((stop) => stop.marker), true);
    let eventHit = null;
    let sawSolid = false;
    for (const hit of markerHits) {
      const event = eventOf(hit.object);
      if (!event) continue;
      const stop = world.stops.find((item) => item.event === event);
      if (!stop) continue;
      if (hit.object.userData && hit.object.userData.lucyArticulated) {
        return { type: "lucy-skeleton", stop };
      }
      const isPick = !!(hit.object.userData && hit.object.userData.pick);
      if (!isPick && !sawSolid) {
        sawSolid = true;
        const exhibit = inspectExhibitOf(hit.object);
        if (exhibit) return { type: "event", stop, exhibit };
      }
      if (!eventHit) eventHit = { type: "event", stop };
    }
    if (eventHit) return eventHit;
    if (mode === "island") {
      const gateHits = raycaster.intersectObjects(world.gateways.map((g) => g.hit), false);
      for (const hit of gateHits) {
        const gate = hit.object.userData.gateway;
        if (gate && gate.island === currentEra) return { type: "gateway", gate };
      }
    }
    raycaster.layers.set(0);
    const islandHits = raycaster.intersectObjects(world.islands.map((isl) => isl.group), true);
    for (const hit of islandHits) {
      if (eventOf(hit.object)) continue;
      const island = islandOf(hit.object);
      if (island) return { type: "island", island };
    }
    return null;
  }
  function activate(hit) {
    if (!hit || playerOpen()) return;
    if (hit.type === "lucy-skeleton") {
      if (mode === "island") {
        selectStop(hit.stop);
        LucyViewer.open("lucy");
      } else flyTo(hit.stop);
      return;
    }
    if (hit.type === "event") {
      if (mode === "island" && hit.exhibit) {
        selectStop(hit.stop);
        LucyViewer.open(hit.exhibit);
        return;
      }
      if (mode === "island") goToStation(hit.stop);
      else flyTo(hit.stop);
      return;
    }
    if (hit.type === "gateway") {
      crossGateway(hit.gate);
      return;
    }
    if (hit.type === "island") flyTo(firstStop(hit.island));
  }
  function gatewayTarget(gate) {
    const mine = world.stops.filter((st) => st.era === gate.other);
    return gate.forward ? mine[0] : mine[mine.length - 1];
  }
  function crossGateway(gate) {
    if (!gate || mode !== "island") return;
    const target = gatewayTarget(gate);
    if (target) goToStation(target);
  }

  function project(vec, el, extraY) {
    const v = vec.clone().project(camera);
    if (v.z > 1) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    let x = (v.x * 0.5 + 0.5) * canvas.clientWidth;
    let y = (-v.y * 0.5 + 0.5) * canvas.clientHeight + (extraY || 0);
    x = Math.max(64, Math.min(canvas.clientWidth - 64, x));
    y = Math.max(28, Math.min(canvas.clientHeight - 88, y));
    el.style.transform = "translate(-50%, -100%) translate(" + x + "px, " + y + "px)";
  }
  function layoutOverlays() {
    const showLabels = mode === "overview" || mode === "fly";
    if (!showLabels) {
      eraLabels.forEach((lab) => {
        lab.hidden = true;
      });
      pin.hidden = true;
      return;
    }
    const spots = [];
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    for (const lab of eraLabels) {
      const projected = new THREE.Vector3(lab.island.cx, world.SURFACE + lab.island.rockR * 0.08, lab.island.cz).project(camera);
      if (projected.z > 1) {
        lab.hidden = true;
        continue;
      }
      lab.hidden = false;
      const bw = lab._bw || (lab._bw = lab.offsetWidth || 140);
      const bh = lab._bh || (lab._bh = lab.offsetHeight || 34);
      let x = (projected.x * 0.5 + 0.5) * w;
      let y = (-projected.y * 0.5 + 0.5) * h - 6;
      for (let guard = 0; guard < 10; guard++) {
        let hit = false;
        for (const spot of spots) {
          if (Math.abs(x - spot.x) < (bw + spot.w) * 0.48 && Math.abs(y - spot.y) < (bh + spot.h) * 0.55) {
            y = spot.y - bh - 8;
            hit = true;
          }
        }
        if (!hit) break;
      }
      x = Math.max(bw * 0.5 + 6, Math.min(w - bw * 0.5 - 6, x));
      y = Math.max(bh + 36, Math.min(h - 78, y));
      lab.style.transform = "translate(-50%, -100%) translate(" + x + "px, " + y + "px)";
      spots.push({ x, y, w: bw, h: bh });
    }
    if (mode === "overview" && here) {
      pin.hidden = false;
      project(new THREE.Vector3(here.position.x, world.SURFACE + 1.2, here.position.z), pin, 46);
    } else pin.hidden = true;
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth || innerWidth);
    const h = Math.max(1, canvas.clientHeight || innerHeight);
    const cap = tier === "ultra" ? 1.5 : tier === "high" ? 1.25 : 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = tier === "phone" ? 58 : w < h ? 54 : 46;
    camera.updateProjectionMatrix();
    overviewDist = world.frameDistance(camera);
    syncChromeClass();
    if (mode === "island") hint.textContent = hintText();
    stopTags.forEach((el) => { el._bw = 0; el._bh = 0; });
    gateTags.forEach((el) => { el._bw = 0; el._bh = 0; });
    eraLabels.forEach((lab) => { lab._bw = 0; lab._bh = 0; });
  }

  LucyViewer.setHooks({
    onOpen: pauseRender,
    onClose: () => {
      resumeRender();
      if (mode !== "overview" && !document.body.classList.contains("plate-mode")) {
        prevBtn.hidden = false;
        nextBtn.hidden = false;
        bar.hidden = false;
        showChrome();
      }
    },
    getStationMarker(eventName) {
      const stop = findStop(eventName);
      return stop ? stop.marker : null;
    },
  });
  function pauseRender() {
    pauses++;
    running = false;
  }
  function resumeRender() {
    pauses = Math.max(0, pauses - 1);
    if (pauses > 0 || running) return;
    running = true;
    clock.getDelta();
    requestAnimationFrame(frame);
  }

  function tick(dt) {
    const time = clock.elapsedTime;
    if (mode === "overview") applyOverview(dt);
    else if (mode === "fly" && flight) {
      flight.t += dt / flight.dur;
      const t = Math.min(1, flight.t);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      camera.position.lerpVectors(flight.fromPos, flight.destPos, e);
      const look = flight.fromLook.clone().lerp(flight.destLook, e);
      camera.lookAt(look);
      if (t >= 1) finishFlight();
    } else if (mode === "island") {
      // Rail-only walking: Indy always stays on the chronological rail.
      guide = null;
      const input = railReadInput();
      let moving = false;
      let dirSign = 0;
      const sBefore = railS;
      if (Math.abs(input) > 0.04) {
        // Manual forward/back in time overrides any tap trip.
        railTrip = null;
        railVel = THREE.MathUtils.damp(railVel, input * RAIL_SPEED, 5, dt);
        railS += railVel * dt;
        moving = true;
        manualRail = true;
      } else if (railTrip) {
        const trip = railTrip;
        trip.t += dt / trip.dur;
        const t = Math.min(1, trip.t);
        const e = trip.glide ? (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2) : t * t * (3 - 2 * t);
        railS = trip.from + (trip.target - trip.from) * e;
        dirSign = Math.sign(trip.target - trip.from);
        railVel = 0;
        manualRail = false;
        moving = t < 1;
        if (t >= 1) {
          railS = trip.target;
          railTrip = null;
        }
      } else {
        // Coast to a gentle stop where the key was released (never drift into a station).
        railVel = THREE.MathUtils.damp(railVel, 0, 6, dt);
        if (Math.abs(railVel) < 0.05) railVel = 0;
        if (railVel) {
          railS += railVel * dt;
          moving = true;
        } else manualRail = false;
      }
      railS = Math.max(0, Math.min(rail.len, railS));
      const ds = railS - sBefore;
      if (Math.abs(ds) > 1e-5) {
        dirSign = Math.sign(ds);
        const p = rail.at(railS);
        world.traveler.position.set(p.x, p.y, p.z);
        const tg = rail.tangent(railS);
        const face = Math.atan2(tg.x * dirSign, tg.z * dirSign);
        world.traveler.rotation.y = dampAngle(world.traveler.rotation.y, face, 6, dt);
        railMoving = true;
        // Update the selected station as Indy passes each walk stop.
        // A station-list trip keeps its destination card open until arrival.
        if (!(railTrip && selected === railTrip.stop)) {
          const near = nearestRailStop();
          const st = world.stops[near];
          if (st !== selected && Math.abs(rail.stopS[near] - railS) < 5.5) selectStop(st, { quiet: !railTrip });
        }
        // Softly ease the camera behind Indy while walking, unless the user looked around recently.
        const nowS = performance.now() / 1000;
        // Camera yaw stays exactly where the user left it (no auto-rotate behind Indy).
      } else {
        railMoving = false;
        const p = rail.at(railS);
        world.traveler.position.set(p.x, p.y, p.z);
        railMoving = false;
        const at = railStopAt(p.x, p.z);
        if (at) {
          if (at !== selected && !(railTrip && selected === railTrip.stop)) selectStop(at);
          faceStation.dt = dt;
          faceStation(at, false);
          if (at !== hominidPhoneStop) {
            hominidPhoneStop = at;
            frameHominidPhone(at, true);
          }
        } else hominidPhoneStop = null;
      }
      const stood = world.islandAt(world.traveler.position.x, world.traveler.position.z);
      if (stood && stood !== currentEra) {
        currentEra = stood;
        showChrome();
        if (selected && selected.era !== stood) selectStop(world.stops[nearestRailStop()], { quiet: true });
      }
      const looking = !!(drag || (performance.now() / 1000 - lastLookAt) < 0.28);
      if (onLongWalk()) {
        const traveling = !!(railMoving || railTrip || holdDir || Math.abs(railVel) > 0.05);
        if (traveling) longWalkPanHold = false;
        if (!longWalkPanHold) yaw = longWalkHeading(traveling && dirSign < 0 ? -1 : 1);
        else if (!drag) clampLongWalkPan(1);
      }
      camYaw = dampAngle(camYaw, yaw, looking || (onLongWalk() && longWalkPanHold) ? 14 : 4.5, dt);
      camPitch = THREE.MathUtils.damp(camPitch, pitchAngle, looking ? 18 : (riseLevel > 0 ? 10 : 5.5), dt);
      camDist = THREE.MathUtils.damp(camDist, followDist, looking ? 16 : (riseLevel > 0 ? 9 : 4), dt);
      applyFollow(dt);
    }

    const now = clock.elapsedTime;
    for (const stop of world.stops) {
      const d = Math.hypot(stop.position.x - world.traveler.position.x, stop.position.z - world.traveler.position.z);
      const proximity = THREE.MathUtils.clamp(1 - d / 22, 0, 1);
      let scale = mode === "overview" ? 0.92 : 1.05 + proximity * 0.28;
      if (stop === selected && mode !== "overview") scale = Math.max(scale, 1.5);
      stop.marker.scale.setScalar(THREE.MathUtils.damp(stop.marker.scale.x, scale, 5, dt));
      const ring = stop.marker.userData.selectRing;
      if (ring) {
        const ms = stop.marker.scale.x || 1;
        const gy = world.railGroundY(stop.position.x, stop.position.z) + 0.015;
        ring.position.y = (gy - stop.marker.position.y) / ms;
      }
      if (ring && ring.visible) {
        const pulse = 1 + Math.sin(now * 3 + stop.index) * 0.06;
        ring.scale.setScalar(pulse);
      }
      // Life creature models load lazily: when a station's footprint grows, widen its keep-out
      // and rebuild the rail (only while Indy is standing still).
      if (mode === "island" && stop.keep != null && !(world.longWalkActive && world.longWalkActive())) {
        refreshTick++;
        if (refreshTick % 60 === stop.index % 60 && !railMoving && !railTrip && Math.abs(railVel) < 0.01) {
          const before = stop.keep;
          world.refreshStationKeep(stop);
          if (world.easeStationFromBridge && world.easeStationFromBridge(stop)) railDirty = true;
          else if (Math.abs(stop.keep - before) > 0.05) railDirty = true;
        }
      }
    }
    if (railDirty && mode === "island" && !railMoving && !railTrip && Math.abs(railVel) < 0.01 && Math.abs(railReadInput()) <= 0.04) {
      railDirty = false;
      rebuildRailKeepingPlace();
    }
    world.update(now, camera, dt);
    updateLongWalkHud();
    layoutOverlays();
    layoutWalkTags();
    updateEarthLayoutToggle();
    renderer.setRenderTarget(null);
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  let fpsFrames = 0;
  let fpsStamp = performance.now();
  let fpsValue = 0;
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    if (document.body.classList.contains("plate-mode")) {
      pauseRender();
      return;
    }
    fpsFrames++;
    const stamp = performance.now();
    if (stamp - fpsStamp >= 1000) {
      fpsValue = Math.round((fpsFrames * 1000) / (stamp - fpsStamp));
      fpsFrames = 0;
      fpsStamp = stamp;
    }
    const dt = Math.min(0.05, clock.getDelta());
    tick(dt);
    if (!booted) {
      booted = true;
      loading.hidden = true;
      readyResolve();
    }
  }

  let drag = null;
  // Two-finger pinch zoom on phones (3D walk only); smoothly damped through camDist.
  const touchPts = new Map();
  let pinch = null;
  function pinchGap() {
    const pts = [...touchPts.values()];
    return pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button != null && event.button !== 0) return;
    if (playerOpen()) return;
    if (event.pointerType === "touch") {
      touchPts.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPts.size >= 2) {
        if (drag && drag.moved >= 8) lastLookAt = performance.now() / 1000;
        drag = null; // the second finger switches from look to pinch; no look jump
        pinch = { gap: pinchGap(), dist: followDist };
        return;
      }
    }
    if (pinch) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lx: event.clientX,
      ly: event.clientY,
      moved: 0,
      t: performance.now(),
      touch: event.pointerType === "touch" || event.pointerType === "pen",
      yaw: yaw,
      pitch: pitchAngle,
      oYaw: overviewYaw,
      oPitch: overviewPitch,
    };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (touchPts.has(event.pointerId)) {
      touchPts.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch) {
        const gap = pinchGap();
        if (mode === "island" && pinch.gap > 0 && gap > 0) {
          followDist = THREE.MathUtils.clamp(pinch.dist * Math.pow(pinch.gap / gap, 0.8), ZOOM_MIN, riseLevel > 0 ? Math.max(ZOOM_MAX, riseDist() * 1.15) : ZOOM_MAX);
        }
        return;
      }
    }
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.lx;
    const dy = event.clientY - drag.ly;
    drag.lx = event.clientX;
    drag.ly = event.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved >= 8) lastLookAt = performance.now() / 1000;
    if (mode === "overview") {
      overviewYaw = drag.oYaw - (event.clientX - drag.x) * 0.004;
      overviewPitch = THREE.MathUtils.clamp(drag.oPitch - (event.clientY - drag.y) * 0.0025, 0.16, 0.62);
    } else if (mode === "island" || mode === "fly") {
      const sens = drag.touch ? LOOK_SENS_TOUCH : LOOK_SENS_MOUSE;
      yaw = drag.yaw - (event.clientX - drag.x) * sens;
      if (onLongWalk()) {
        if (Math.abs(event.clientX - drag.x) > 6) longWalkPanHold = true;
        clampLongWalkPan(1);
      }
      nudgeRise(dy);
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (pinch || !drag || event.pointerId !== drag.id) {
      // Lifting a pinch finger (or a stale pointer) never counts as a tap.
      endTouch(event);
      if (!drag || event.pointerId !== drag.id) return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const dt = performance.now() - drag.t;
    // Dragging always just looks around; events change only via taps, buttons, or keys.
    if (drag.moved < 8) {
      const hit = pick(event.clientX, event.clientY);
      if (window.__TWEAK__ && window.__TWEAK__.onPick) window.__TWEAK__.onPick(hit);
      activate(hit);
    }
    if (drag.moved >= 8) lastLookAt = performance.now() / 1000;
    drag = null;
    endTouch(event);
  });
  function endTouch(event) {
    if (event.pointerType !== "touch") return;
    touchPts.delete(event.pointerId);
    if (pinch && touchPts.size < 2) {
      pinch = null;
      // Re-base the remaining finger so the view continues from where it is, without a jump.
      if (touchPts.size === 1 && mode === "island") {
        const [id, pt] = [...touchPts.entries()][0];
        drag = { id, x: pt.x, y: pt.y, lx: pt.x, ly: pt.y, moved: 8, t: performance.now(), touch: true, yaw, pitch: pitchAngle, oYaw: overviewYaw, oPitch: overviewPitch };
      }
      lastLookAt = performance.now() / 1000;
    }
  }
  canvas.addEventListener("pointercancel", (event) => {
    if (drag && drag.moved >= 8) lastLookAt = performance.now() / 1000;
    drag = null;
    endTouch(event);
  });

  addEventListener("wheel", (event) => {
    if (mode !== "island" || playerOpen() || !videosPanel.hidden) return;
    if (event.target.closest("#card-text, #videos-panel, #tweak-panel, #station-drawer, #era-jump")) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : 1;
    followDist = THREE.MathUtils.clamp(followDist * Math.exp(event.deltaY * unit * 0.0007), ZOOM_MIN, riseLevel > 0 ? Math.max(ZOOM_MAX, riseDist() * 1.15) : ZOOM_MAX);
  }, { passive: false });

  addEventListener("keydown", (event) => {
    if (document.body.classList.contains("plate-mode")) return;
    if (event.target && event.target.closest && event.target.closest("#tweak-panel, #tweak-json")) return;
    if (event.key === "Escape") {
      if (LucyViewer.isOpen()) LucyViewer.close();
      else if (playerOpen()) closeVideo();
      else if (!videosPanel.hidden) setVideos(false);
      else if (stationDrawer && !stationDrawer.hidden) closeStationDrawer();
      else if (!card.hidden && mode !== "overview" && !document.body.classList.contains("plate-mode")) dismissCard();
      else if (mode !== "overview") enterOverview();
      return;
    }
    if (playerOpen() || !videosPanel.hidden) return;
    if (event.key === "PageDown" || event.key === "]" || event.key === "." || event.key === "ArrowRight") {
      stepGuided(1);
      event.preventDefault();
      return;
    } else if (event.key === "PageUp" || event.key === "[" || event.key === "," || event.key === "ArrowLeft") {
      stepGuided(-1);
      event.preventDefault();
      return;
    }
    if (event.key === " " && event.target.closest("button, a")) return;
    if (["ArrowUp", "ArrowDown", " "].includes(event.key)) event.preventDefault();
    keys.add(event.code || event.key);
  });
  addEventListener("keyup", (event) => keys.delete(event.code || event.key));
  addEventListener("blur", () => keys.clear());

  if (!window.__PLATE_UI__) backBtn.addEventListener("click", enterOverview);
  // Tap ‹ / › = walk to the previous / next station. Hold (> 220 ms) = walk continuously
  // backward / forward along the rail until released.
  function bindStepButton(btn, dir) {
    let timer = 0;
    let holding = false;
    let pid = null;
    const release = () => {
      clearTimeout(timer);
      timer = 0;
      if (holding) {
        holding = false;
        if (holdDir === dir) holdDir = 0;
      }
      pid = null;
    };
    btn.addEventListener("pointerdown", (event) => {
      if (document.body.classList.contains("plate-mode") || btn.disabled) return;
      if (event.button != null && event.button !== 0) return;
      event.preventDefault();
      pid = event.pointerId;
      try { btn.setPointerCapture(pid); } catch (err) {}
      holding = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (pid == null) return;
        holding = true;
        if (mode === "island") {
          railTrip = null;
          holdDir = dir;
          if (onLongWalk()) longWalkPanHold = false;
        } else stepGuided(dir);
      }, 220);
    });
    btn.addEventListener("pointerup", (event) => {
      if (pid == null || event.pointerId !== pid) return;
      const wasHold = holding;
      release();
      if (!wasHold) stepGuided(dir);
    });
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("lostpointercapture", () => { if (holding) release(); });
    btn.addEventListener("contextmenu", (event) => event.preventDefault());
    // Keyboard activation (Enter / Space) still steps one station.
    btn.addEventListener("click", (event) => {
      if (event.detail === 0) stepGuided(dir);
    });
  }
  bindStepButton(prevBtn, -1);
  bindStepButton(nextBtn, 1);
  prevBtn.setAttribute("aria-label", "Back in time");
  prevBtn.setAttribute("title", "Back in time");
  nextBtn.setAttribute("aria-label", "Fwd in time");
  nextBtn.setAttribute("title", "Fwd in time");
  cardClose.addEventListener("click", (event) => {
    event.stopPropagation();
    if (document.body.classList.contains("plate-mode")) return;
    dismissCard();
  });
  addEventListener("pointerdown", (event) => {
    if (card.hidden || mode === "overview" || document.body.classList.contains("plate-mode")) return;
    if (event.target.closest("#card, #bottom, #station-drawer")) return;
    dismissCard();
  });
  cardPlay.addEventListener("click", () => {
    if (!selected) return;
    if (document.body.classList.contains("plate-mode")) return;
    if (window.PlateVideo) window.PlateVideo.open(selected.event);
    else openVideo(selected.event);
  });
  if (cardInspect) {
    cardInspect.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!selected || !LucyViewer.canInspect(selected.event.n)) return;
      if (document.body.classList.contains("plate-mode")) return;
      LucyViewer.open(selected.event.n);
    });
  }
  if (!window.__PLATE_UI__) {
    videosBtn.addEventListener("click", () => setVideos(videosPanel.hidden));
    videosClose.addEventListener("click", () => setVideos(false));
    playerClose.addEventListener("click", closeVideo);
    playerBackdrop.addEventListener("click", closeVideo);
  }
  video.addEventListener("click", (event) => event.stopPropagation());

  function enterOverview() {
    leaveLongWalkIfNeeded();
    guide = null;
    flight = null;
    mode = "overview";
    resetLook();
    world.traveler.visible = false;
    if (window.PlateMap && !new URLSearchParams(location.search).has("audit")) {
      pauseRender();
      window.PlateMap.show();
      return;
    }
    card.hidden = true;
    showChrome();
    applyOverview(0);
  }
  function enterIsland(stop, opts) {
    opts = opts || {};
    guide = null;
    flight = null;
    mode = "island";
    document.body.classList.add("view-3d");
    document.body.classList.remove("plate-mode");
    currentEra = stop.era;
    placeTraveler(stop);
    resetLook();
    frameHominidPhone(stop);
    if (opts.yaw != null) yaw = opts.yaw;
    if (opts.pitch != null) pitchAngle = opts.pitch;
    if (opts.dist != null) followDist = opts.dist;
    world.traveler.rotation.y = yaw;
    camYaw = yaw;
    camPitch = pitchAngle;
    camDist = followDist;
    snapCamera();
    showChrome();
    selectStop(stop);
    applyFollow();
  }

  function resizeAndStick() {
    resize();
  }
  addEventListener("resize", resizeAndStick);
  coarseQuery.addEventListener("change", resizeAndStick);
  resize();
  showChrome();
  buildVideoList();
  const bootEra = window.__ARCH_ENTER__;
  if (bootEra) {
    window.__ARCH_ENTER__ = "";
    const bootStop = world.stops.find((s) => s.era.name === bootEra);
    if (bootStop) enterIsland(bootStop, { back: 3.05 });
    else applyOverview(0);
  } else applyOverview(0);
  requestAnimationFrame(frame);

  async function probe(url) {
    try {
      let res = await fetch(url, { method: "HEAD" });
      if (res.ok) return res.status;
      res = await fetch(url, { headers: { Range: "bytes=0-1" } });
      if (res.ok || res.status === 206) return res.status;
      return res.status;
    } catch (err) {
      return String(err.message || err);
    }
  }

  async function runAudit() {
    const errors = [];
    const notes = [];
    pauseRender();
    if (world.stops.length !== DT.ev.length) errors.push("Expected " + DT.ev.length + " landmarks, built " + world.stops.length);
    for (const file of ["plates/overview-16x9.jpg", "plates/overview-9x16.jpg"]) {
      const status = await probe(new URL(file, document.baseURI).href);
      if (status !== 200 && status !== 206) errors.push("Plate " + file + " returned " + status);
    }
    const missingRecipes = DT.ev.map((e) => e.n).filter((name) => !ArchipelagoMarkers.recipeNames().includes(name));
    if (missingRecipes.length) errors.push("Missing marker art: " + missingRecipes.join(", "));
    for (const era of world.islands) {
      const mine = world.stops.filter((stop) => stop.era === era);
      if (mine.length !== era.events.length) errors.push(era.name + " count mismatch");
      for (const stop of mine) {
        const d = Math.hypot(stop.position.x - era.cx, stop.position.z - era.cz);
        if (d > era.walk - 1) errors.push(stop.event.n + " is outside the walkable disc (" + d.toFixed(1) + " > " + (era.walk - 1).toFixed(1) + ")");
        if (!stop.marker.userData.themed) errors.push(stop.event.n + " has no themed marker");
        if (!!stop.marker.userData.invention !== DT.INV.has(stop.event.n)) errors.push(stop.event.n + " invention flag mismatch");
        if (!!stop.marker.userData.hasVideo !== !!DT.VIDEOS[stop.event.n]) errors.push(stop.event.n + " video badge mismatch");
      }
      for (let i = 0; i < mine.length; i++) {
        for (let j = i + 1; j < mine.length; j++) {
          const d = mine[i].position.distanceTo(mine[j].position);
          if (d < 7.2) errors.push(mine[i].event.n + " overlaps " + mine[j].event.n + " (" + d.toFixed(2) + ")");
        }
      }
    }
    for (const name of Object.keys(DT.VIDEOS)) {
      if (!findStop(name)) errors.push("Video without a landmark: " + name);
    }

    const savedMode = mode;
    mode = "island";
    showChrome();
    for (const stop of world.stops) {
      const aim = stop.position.clone();
      aim.y += 1.35;
      camera.position.set(aim.x + 0.35, aim.y + 6.5, aim.z + 0.55);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
      const rect = canvas.getBoundingClientRect();
      const ndc = aim.clone().project(camera);
      const x = rect.left + (ndc.x * 0.5 + 0.5) * rect.width;
      const y = rect.top + (-ndc.y * 0.5 + 0.5) * rect.height;
      const hit = pick(x, y);
      if (!hit || hit.type !== "event" || hit.stop !== stop) {
        errors.push("Click/raycast missed " + stop.event.n + (hit && hit.stop ? " (hit " + hit.stop.event.n + ")" : " (no hit)"));
        continue;
      }
      selectStop(stop);
      if (card.hidden) errors.push("Card hidden for " + stop.event.n);
      if (cardName.textContent !== stop.event.n) errors.push("Card name " + cardName.textContent + " != " + stop.event.n);
      if (cardText.textContent !== stop.event.txt) errors.push("Card text mismatch for " + stop.event.n);
      if (cardDate.textContent !== eventDate(stop.event)) errors.push("Card date [" + cardDate.textContent + "] != [" + eventDate(stop.event) + "]");
      const barBtn = bar.querySelector('[aria-current="true"]');
      if (!barBtn || !barBtn.getAttribute("aria-label").includes(stop.event.n)) errors.push("Progress bar not synced for " + stop.event.n);
      const rel = DT.VIDEOS[stop.event.n];
      if (rel) {
        if (cardPlay.hidden) errors.push("Play button hidden for " + stop.event.n);
        const src = cardPlay.dataset.src;
        const vtt = cardPlay.dataset.vtt;
        if (src !== mediaURL(rel, ".mp4")) errors.push("Play src mismatch for " + stop.event.n);
        openVideo(stop.event);
        const source = video.querySelector("source");
        const track = video.querySelector("track");
        if (!source || source.src !== src) errors.push("Player source mismatch for " + stop.event.n);
        if (!track || !track.src.endsWith(".vtt")) errors.push("Player captions missing for " + stop.event.n);
        if (!video.hasAttribute("playsinline")) errors.push("playsinline missing for " + stop.event.n);
        closeVideo();
        const vs = await probe(src);
        const ts = await probe(vtt);
        if (vs !== 200 && vs !== 206) errors.push("Video " + stop.event.n + " returned " + vs + " for " + src);
        if (ts !== 200 && ts !== 206) errors.push("Captions " + stop.event.n + " returned " + ts + " for " + vtt);
      } else if (!cardPlay.hidden) errors.push("Unexpected play button on " + stop.event.n);

      let dx = stop.position.x - stop.era.cx;
      let dz = stop.position.z - stop.era.cz;
      const len = Math.hypot(dx, dz);
      if (len < 1.2) {
        dx = 1;
        dz = 0;
      } else {
        dx /= len;
        dz /= len;
      }
      let px = stop.position.x - dx * 4.2;
      let pz = stop.position.z - dz * 4.2;
      let minD = Infinity;
      let passed = false;
      let stuck = false;
      for (let s = 0; s < 46; s++) {
        let scale = 1;
        if (Math.hypot(px - stop.position.x, pz - stop.position.z) < 1.45) scale = 0.78;
        const next = world.constrain({ x: px + dx * 0.42 * scale, z: pz + dz * 0.42 * scale });
        if (Math.hypot(next.x - px, next.z - pz) < 0.02) {
          if (!(passed || minD < 1.25)) stuck = true;
          break;
        }
        px = next.x;
        pz = next.z;
        const dist = Math.hypot(px - stop.position.x, pz - stop.position.z);
        minD = Math.min(minD, dist);
        const along = (px - stop.position.x) * dx + (pz - stop.position.z) * dz;
        if (along > 2) passed = true;
      }
      if (stuck) errors.push("Walk got stuck at " + stop.event.n);
      if (minD > 3.45) errors.push("Walk never reached " + stop.event.n + " (closest " + minD.toFixed(2) + ")");
      if (!passed) errors.push("Walk did not pass through " + stop.event.n);
    }
    enterIsland(world.stops[0], { back: 3.05 });
    const chips = eraJumpRow ? [...eraJumpRow.querySelectorAll(".era-chip")] : [];
    if (!eraJump || eraJump.hidden) errors.push("Era jump bar is hidden in island view");
    if (chips.length !== world.islands.length + 1) errors.push("Era jump bar has " + chips.length + " chips");
    if (!chips.some((chip) => (chip.textContent || "").includes("Long Walk"))) errors.push("Era jump bar is missing the Long Walk chip");
    if (!chips.some((chip) => chip.getAttribute("aria-current") === "true")) errors.push("Era jump bar has no current era");
    const chipTops = chips.map((chip) => Math.round(chip.getBoundingClientRect().top));
    if (chipTops.length && chipTops.some((top) => Math.abs(top - chipTops[0]) > 2)) errors.push("Era jump chips are not a single row");
    if (!listBtn || listBtn.hidden) errors.push("Station list button missing");
    openStationDrawer();
    const listed = stationList ? stationList.querySelectorAll(".station-item") : [];
    const earthCount = world.stops.filter((stop) => stop.era === world.stops[0].era).length;
    if (listed.length !== earthCount) errors.push("Station drawer listed " + listed.length + " of " + earthCount);
    if (stationDrawer && stationDrawer.querySelector("#card-play, .play, [data-play]")) errors.push("Station drawer has a play control");
    closeStationDrawer();
    const firstDot = bar.querySelector(".dot");
    if (!firstDot) errors.push("Station dots missing");
    if (document.getElementById("mini-map")) errors.push("Mini map is still mounted in island view");
    if (document.getElementById("dot-tip")) errors.push("Dot tooltip is still mounted");
    if (world.setEarthLayout) {
      switchEarthLayout("line");
      switchEarthLayout("current");
      if (world.earthLayout() !== "current") errors.push("Earth layout did not restore after layout check");
    }
    enterLongWalk();
    if (!world.longWalkActive || !world.longWalkActive()) errors.push("Long Walk did not open");
    if (world.stops.length !== DT.ev.length) errors.push("Long Walk has " + world.stops.length + " stations");
    if (!document.getElementById("mini-map")) errors.push("Long Walk mini map missing");
    if (!yearsAgoEl || !yearsAgoEl.textContent) errors.push("Long Walk years counter missing");
    if (!walkProgress || walkProgress.hidden) errors.push("Long Walk progress bar missing");
    openStationDrawer();
    const walkListed = stationList ? stationList.querySelectorAll(".station-item") : [];
    if (walkListed.length !== DT.ev.length) errors.push("Long Walk station drawer listed " + walkListed.length);
    closeStationDrawer();
    for (const stop of world.stops) {
      selectStop(stop);
      if (card.hidden) errors.push("Long Walk card hidden for " + stop.event.n);
      if (cardName.textContent !== stop.event.n) errors.push("Long Walk card mismatch for " + stop.event.n);
      const rel = DT.VIDEOS[stop.event.n];
      if (rel) {
        if (cardPlay.hidden) errors.push("Long Walk play button hidden for " + stop.event.n);
        openVideo(stop.event);
        const source = video.querySelector("source");
        const track = video.querySelector("track");
        if (!source || !source.src) errors.push("Long Walk player source missing for " + stop.event.n);
        if (!track || !track.src.endsWith(".vtt")) errors.push("Long Walk captions missing for " + stop.event.n);
        closeVideo();
      }
    }
    leaveLongWalkIfNeeded();
    if (world.stops.length !== DT.ev.length) errors.push("Island stations were not restored after Long Walk");
    if (document.getElementById("mini-map")) errors.push("Mini map stayed mounted after leaving Long Walk");
    notes.push("Long Walk: " + DT.ev.length + " stations and " + Object.keys(DT.VIDEOS).length + " videos");
    mode = savedMode;
    if (savedMode === "overview") enterOverview();
    const videoNames = Object.keys(DT.VIDEOS);
    notes.push(world.stops.length + " events reachable");
    notes.push(videoNames.length + " videos checked");
    notes.push("Island nav: era jump and station list");
    try {
      await import("./plates.js");
      const detailErrors = await window.PlateMap.auditDetail();
      for (const err of detailErrors) errors.push(err);
      notes.push("Early Civilizations opens in the 3D walk (" + window.PlateMap.detailCount() + " events)");
    } catch (err) {
      errors.push("Detail view did not open: " + (err && err.message ? err.message : err));
    }
    const report = (errors.length ? "FAIL " + errors.length + "\n" + errors.join("\n") : "PASS") + "\n" + notes.join("\n");
    auditEl.hidden = false;
    auditEl.classList.toggle("fail", errors.length > 0);
    auditEl.textContent = report;
    window.__AUDIT__ = { ok: errors.length === 0, errors, notes, events: world.stops.length, videos: videoNames.length };
    resumeRender();
    return window.__AUDIT__;
  }

  let refreshTick = 0;
  let railDirty = false;
  function rebuildRailKeepingPlace() {
    let hereStop = railStopAt(world.traveler.position.x, world.traveler.position.z);
    if (!hereStop && selected && Math.hypot(selected.position.x - world.traveler.position.x, selected.position.z - world.traveler.position.z) < (selected.keep || 4) + 1.5) hereStop = selected;
    rail.rebuild();
    if (hereStop) {
      railS = rail.stopS[hereStop.index];
      const p = rail.at(railS);
      world.traveler.position.set(p.x, p.y, p.z);
    } else railS = rail.nearestS(world.traveler.position.x, world.traveler.position.z);
  }

  // Earth station layout toggle: "Current layout" (default) or straight chronological "Line".
  const earthLayoutEl = document.getElementById("earth-layout");
  function updateLongWalkHud() {
    const on = !!(world.longWalkActive && world.longWalkActive() && mode === "island");
    if (longWalkHud) longWalkHud.hidden = !on;
    if (walkProgress) walkProgress.hidden = !on;
    if (!on) {
      if (miniMapCanvas) {
        miniMapCanvas.remove();
        miniMapCanvas = null;
      }
      return;
    }
    const walk = world.longWalkState && world.longWalkState();
    if (!walk) return;
    const years = walk.yearsAtS ? walk.yearsAtS(railS) : walk.yearsAtX(world.traveler.position.x);
    if (yearsAgoEl) yearsAgoEl.textContent = walk.formatYears(years);
    if (yearsStepEl) {
      const stepYears = walk.yearsPerStep ? walk.yearsPerStep(railS) : 0;
      yearsStepEl.textContent = "1 step ≈ " + walk.formatYears(stepYears).replace(" ago", "");
    }
    if (walkProgressFill && rail.len) walkProgressFill.style.width = Math.max(0, Math.min(100, (railS / rail.len) * 100)).toFixed(2) + "%";
    if (!miniMapCanvas && longWalkHud) {
      miniMapCanvas = document.createElement("canvas");
      miniMapCanvas.id = "mini-map";
      miniMapCanvas.width = 360;
      miniMapCanvas.height = 36;
      miniMapCanvas.setAttribute("aria-label", "Long Walk timeline");
      longWalkHud.appendChild(miniMapCanvas);
    }
    if (miniMapCanvas) {
      drawLongWalkStrip(miniMapCanvas, { stops: world.stops, stopS: rail.stopS, len: rail.len, s: railS });
    }
  }
  function enterLongWalk() {
    longWalkPanHold = false;
    closeStationDrawer();
    const walk = world.enterLongWalk();
    if (!walk || !walk.stops.length) return;
    for (const stop of walk.stops) makeStopTag(stop);
    labelLayer.querySelectorAll(".stop-tag").forEach((el) => { el.hidden = true; });
    buildVideoList();
    const plateEl = document.getElementById("plate");
    if (plateEl) plateEl.hidden = true;
    document.body.classList.remove("plate-mode");
    document.body.classList.add("view-3d");
    enterIsland(walk.stops[0], { back: 3.05 });
    updateLongWalkHud();
  }
  function leaveLongWalkIfNeeded() {
    if (world.longWalkActive && world.longWalkActive()) {
      world.leaveLongWalk();
      labelLayer.querySelectorAll(".stop-tag").forEach((el) => { el.hidden = true; });
      buildVideoList();
      updateLongWalkHud();
    }
  }
  function updateEarthLayoutToggle() {
    if (!earthLayoutEl) return;
    if (world.longWalkActive && world.longWalkActive()) {
      earthLayoutEl.hidden = true;
      return;
    }
    const show = mode === "island" && currentEra && currentEra.name === "Earth" && !document.body.classList.contains("plate-mode");
    if (earthLayoutEl.hidden === show) earthLayoutEl.hidden = !show;
  }
  function switchEarthLayout(kind) {
    if (!world.setEarthLayout) return;
    const before = world.earthLayout();
    const px = world.traveler.position.x, pz = world.traveler.position.z;
    const onEarth = world.islandAt(px, pz) && world.islandAt(px, pz).name === "Earth";
    const nearIdx = nearestRailStop();
    const nearStop = world.stops[nearIdx];
    const atStop = nearStop && Math.abs(rail.stopS[nearIdx] - railS) < 0.6;
    railTrip = null;
    holdDir = 0;
    world.setEarthLayout(kind);
    if (world.earthLayout() !== before) {
      if (onEarth && atStop && nearStop.era.name === "Earth") {
        railS = rail.stopS[nearStop.index];
      } else if (onEarth && selected && selected.era.name === "Earth") {
        railS = rail.stopS[selected.index];
      } else {
        railS = rail.nearestS(px, pz);
      }
      const p = rail.at(railS);
      world.traveler.position.set(p.x, p.y, p.z);
      if (onEarth) {
        const st = world.stops[nearestRailStop()];
        if (st) { selectStop(st, { quiet: card.hidden }); faceStation(st, true); }
        snapCamera();
      }
    }
    if (earthLayoutEl) {
      for (const b of earthLayoutEl.querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.layout === world.earthLayout() ? "true" : "false");
    }
  }
  if (earthLayoutEl) {
    earthLayoutEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) switchEarthLayout(b.dataset.layout);
    });
    earthLayoutEl.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
  if (listBtn) {
    listBtn.addEventListener("click", () => {
      if (stationDrawer && !stationDrawer.hidden) closeStationDrawer();
      else openStationDrawer();
    });
    listBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
  if (stationDrawerClose) stationDrawerClose.addEventListener("click", closeStationDrawer);
  if (stationDrawerBackdrop) stationDrawerBackdrop.addEventListener("click", closeStationDrawer);
  if (stationSheet) {
    stationSheet.addEventListener("pointerdown", (event) => {
      if (event.target.closest("#station-list, button")) return;
      drawerSwipe = { id: event.pointerId, y: event.clientY };
    });
    stationSheet.addEventListener("pointermove", (event) => {
      if (!drawerSwipe || drawerSwipe.id !== event.pointerId) return;
      const dy = Math.max(0, event.clientY - drawerSwipe.y);
      stationSheet.style.transform = "translateY(" + dy + "px)";
    });
    const endDrawerSwipe = (event) => {
      if (!drawerSwipe || drawerSwipe.id !== event.pointerId) return;
      const dy = event.clientY - drawerSwipe.y;
      drawerSwipe = null;
      if (dy > 48) closeStationDrawer();
      else if (stationSheet) stationSheet.style.transform = "";
    };
    stationSheet.addEventListener("pointerup", endDrawerSwipe);
    stationSheet.addEventListener("pointercancel", endDrawerSwipe);
  }
  window.ARCH = {
    earthLayout: () => (world.earthLayout ? world.earthLayout() : "current"),
    setEarthLayout: (k) => switchEarthLayout(k),
    railState() {
      const p = world.traveler.position;
      const nearS = rail.nearestS(p.x, p.z);
      const near = rail.at(nearS);
      return { s: railS, len: rail.len, mode, moving: railMoving, trip: !!railTrip, selected: selected ? selected.event.n : null, selectedIndex: selected ? selected.index : -1,
        x: p.x, z: p.z, y: p.y, ground: world.railGroundY(p.x, p.z), yaw, pitch: pitchAngle, camYaw, camPitch, dist: followDist,
        nearest: nearestRailStop(), camPos: camera.position.toArray(),
        railDist: Math.hypot(p.x - near.x, p.z - near.z), indy: world.travelerFigure() };
    },
    setIndy(on) { setIndyVisible(on); return world.travelerFigure(); },
    railGo(name) { const st = findStop(name); if (st) goToStation(st); return !!st; },
    railReport() {
      // Clearance of every walk stop and every rail sample from every station.
      for (const st of world.stops) world.refreshStationKeep(st);
      const rows = world.stops.map((st) => {
        const w = st.walkPos;
        let nearestOther = Infinity;
        for (const o of world.stops) if (o !== st) nearestOther = Math.min(nearestOther, Math.hypot(o.position.x - w.x, o.position.z - w.z) - Math.max(o.ringOuter, o.footprint));
        const d = Math.hypot(w.x - st.position.x, w.z - st.position.z);
        const isl = st.era;
        return { n: st.event.n, era: isl.name, d, ringOuter: st.ringOuter, footprint: st.footprint, keep: st.keep,
          ringClear: d - st.ringOuter, footClear: d - st.footprint, rim: isl.walk - 1.2 - Math.hypot(w.x - isl.cx, w.z - isl.cz), nearestOther };
      });
      let minSampleRing = Infinity, minSampleFoot = Infinity, worst = null, offGround = 0;
      rail.pts.forEach((p) => {
        for (const st of world.stops) {
          const d = Math.hypot(p.x - st.position.x, p.z - st.position.z);
          if (d - st.ringOuter < minSampleRing) { minSampleRing = d - st.ringOuter; worst = st.event.n; }
          minSampleFoot = Math.min(minSampleFoot, d - st.footprint);
        }
        if (!world.islandAt(p.x, p.z)) {
          const b = world.closestOnBridge(p.x, p.z);
          if (!b || Math.sqrt(b.d2) > world.bridgeHalf + 0.3) offGround++;
        }
      });
      let mono = true;
      for (let i = 1; i < rail.stopS.length; i++) if (!(rail.stopS[i] > rail.stopS[i - 1])) mono = false;
      return { rows, minSampleRing, minSampleFoot, worstSample: worst, offGround, mono, samples: rail.pts.length, len: rail.len };
    },
    ready,
    world,
    eventDate,
    mediaURL,
    findStop,
    goto(name, opts) {
      const stop = findStop(name);
      if (!stop) return Promise.reject(new Error("Unknown event: " + name));
      opts = opts || {};
      if (opts.instant) {
        enterIsland(stop, opts);
        return Promise.resolve(stop);
      }
      return new Promise((resolve) => flyTo(stop, () => resolve(stop)));
    },
    overview() {
      enterOverview();
    },
    openSelectedVideo() {
      if (selected && DT.VIDEOS[selected.event.n]) openVideo(selected.event);
    },
    closeVideo,
    select(name) {
      const stop = findStop(name);
      if (stop) selectStop(stop);
      return stop;
    },
    mode: () => mode,
    audit: runAudit,
    renderer,
    camera,
    scene,
    tier,
    fps: () => fpsValue,
    pause() { pauseRender(); },
    resume() { if (pauses > 0) resumeRender(); },
    sleep() {
      leaveLongWalkIfNeeded();
      pauseRender();
      mode = "overview";
      world.traveler.visible = false;
    },
    wake() { while (pauses > 0) resumeRender(); },
    enterLongWalk() {
      const plateEl = document.getElementById("plate");
      if (plateEl) plateEl.hidden = true;
      document.body.classList.remove("plate-mode");
      document.body.classList.add("view-3d");
      while (pauses > 0) resumeRender();
      enterLongWalk();
      return world.stops[0] || null;
    },
    enterEra(eraName) {
      leaveLongWalkIfNeeded();
      const stop = world.stops.find((s) => s.era.name === eraName);
      if (!stop) return null;
      const plateEl = document.getElementById("plate");
      if (plateEl) plateEl.hidden = true;
      document.body.classList.remove("plate-mode");
      document.body.classList.add("view-3d");
      while (pauses > 0) resumeRender();
      enterIsland(stop, { back: 3.05 });
      return stop;
    },
    look(dir) {
      if (mode !== "island") return yaw;
      yaw += (dir < 0 ? -1 : 1) * 0.7;
      lastLookAt = performance.now() / 1000;
      return yaw;
    },
    rise(on) {
      if (mode !== "island" && mode !== "fly") return riseLevel;
      if (on == null) setRiseLevel(riseLevel > 0.5 ? 0 : 1);
      else if (typeof on === "number") setRiseLevel(on);
      else setRiseLevel(on ? 1 : 0);
      return riseLevel;
    },
    risen: () => riseLevel > 0.5,
    riseLevel: () => riseLevel,
    yaw: () => yaw,
    pitch: () => pitchAngle,
  };

  const creditsBtn = document.getElementById("credits-btn");
  const credits = document.getElementById("credits");
  const creditsClose = document.getElementById("credits-close");
  function setIndyVisible(on) {
    world.setTravelerFigure(on);
    if (indyBtn) {
      indyBtn.setAttribute("aria-pressed", on ? "true" : "false");
      indyBtn.textContent = on ? "Indy on" : "Indy off";
    }
  }
  if (indyBtn) {
    indyBtn.addEventListener("click", () => setIndyVisible(!world.travelerFigure()));
    indyBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
  if (!window.__PLATE_UI__ && creditsBtn && credits) {
    creditsBtn.addEventListener("click", () => {
      const open = credits.hidden;
      credits.hidden = !open;
      creditsBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  if (creditsClose && credits) creditsClose.addEventListener("click", () => {
    credits.hidden = true;
    if (creditsBtn) creditsBtn.setAttribute("aria-expanded", "false");
  });

  const params = new URLSearchParams(location.search);
  ready.then(() => {
    if (params.has("audit")) runAudit();
    else if (params.has("event")) {
      const stop = findStop(params.get("event"));
      if (stop) enterIsland(stop, { back: 3.05 });
    }
    if (params.get("tweak") === "1") {
      const q = params.get("_r") ? ("?_r=" + encodeURIComponent(params.get("_r"))) : "";
      import("./tweak.js" + q).then((mod) => mod.mountTweakPanel()).catch((err) => console.warn("Tweak panel failed", err));
    }
  });
})();
