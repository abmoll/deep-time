/* Living 2.5D map. The overview is a painted plate. Every era, including Early
   Civilizations, opens the existing 3D walk. */
(function () {
  const DT = window.DeepTime;
  const plate = document.getElementById("plate");
  const scene = document.getElementById("plate-scene");
  const img = document.getElementById("plate-img");
  const sky = document.getElementById("plate-sky");
  const back = document.getElementById("plate-back");
  const fx = document.getElementById("plate-fx");
  const lifts = document.getElementById("plate-lifts");
  const svg = document.getElementById("plate-hot");
  const labelLayer = document.getElementById("plate-labels");
  const herePin = document.getElementById("here-pin");
  const teaser = document.getElementById("teaser");
  const loading = document.getElementById("loading");
  const bootError = document.getElementById("boot-error");
  const backBtn = document.getElementById("back");
  const eraTitle = document.getElementById("era-title");
  const prevBtn = document.getElementById("prev");
  const nextBtn = document.getElementById("next");
  const timePrev = document.getElementById("time-prev");
  const timeNext = document.getElementById("time-next");
  const bar = document.getElementById("bar");
  const hint = document.getElementById("hint");
  const card = document.getElementById("card");
  const cardName = document.getElementById("card-name");
  const cardDate = document.getElementById("card-date");
  const cardText = document.getElementById("card-text");
  const cardPlay = document.getElementById("card-play");
  const cardMark = document.getElementById("card-mark");
  const videosBtn = document.getElementById("videos-btn");
  const videosPanel = document.getElementById("videos-panel");
  const videosList = document.getElementById("videos-list");
  const videosClose = document.getElementById("videos-close");
  const player = document.getElementById("player");
  const playerTitle = document.getElementById("player-title");
  const playerClose = document.getElementById("player-close");
  const playerBackdrop = document.getElementById("player-backdrop");
  const video = document.getElementById("player-video");
  const creditsBtn = document.getElementById("credits-btn");
  const credits = document.getElementById("credits");
  const creditsClose = document.getElementById("credits-close");
  let g = fx.getContext("2d", { alpha: true });
  const photo = document.createElement("canvas");
  photo.id = "plate-photo";
  photo.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;visibility:hidden;z-index:1;";
  scene.insertBefore(photo, img);
  img.style.zIndex = "2";
  sky.style.zIndex = "3";
  fx.style.zIndex = "4";
  lifts.style.zIndex = "5";
  svg.style.zIndex = "6";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = matchMedia("(pointer: coarse)").matches || innerWidth < 800;

  if (!DT || !DT.ev) {
    loading.hidden = true;
    bootError.hidden = false;
    bootError.textContent = "Timeline data did not load.";
    return;
  }

  window.__PLATE_UI__ = true;

  const ERAS = DT.eras.map((e) => e[0]);
  const DETAIL_ERA = "Early Civilizations";
  function eraLabel(name) {
    if (name === "Hominid Era") return "Hominids";
    if (name === "Early Civilizations") return "Early Civs";
    return name;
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
  function eraIndex(name) {
    return ERAS.indexOf(name);
  }
  function eraColor(name) {
    const row = DT.eras[eraIndex(name)];
    return row ? row[2] : "#fff";
  }
  function eraEvents(name) {
    return DT.ev.filter((e) => e.era === name);
  }
  function eventDate(event) {
    if (event.date) return event.date;
    const t = event.t;
    const num = (v, d) => v.toLocaleString("en-US", { maximumFractionDigits: d });
    if (t >= 1e9) return num(t / 1e9, 2) + " billion years ago";
    if (t >= 1e6) return num(t / 1e6, 1) + " million years ago";
    return num(t, 0) + " years ago";
  }

  /* Normalized polygons, 0–1 of each plate. Tuned against a 10% grid on the paintings. */
  const WIDE = {
    src: "plates/overview-16x9.jpg",
    hi: "plates/overview-16x9.webp",
    alt: "Sunrise over six islands: grey spires, volcanoes, a jungle, a savanna campfire, a ziggurat, and a learning village with an observatory, one rocket, and a glowing library.",
    islands: {
      Cosmos: [[0.0, 0.42], [0.05, 0.32], [0.16, 0.3], [0.24, 0.36], [0.26, 0.48], [0.18, 0.6], [0.06, 0.64], [0.0, 0.52]],
      Earth: [[0.32, 0.42], [0.36, 0.22], [0.42, 0.18], [0.52, 0.26], [0.56, 0.4], [0.52, 0.54], [0.38, 0.56], [0.32, 0.46]],
      Life: [[0.52, 0.34], [0.58, 0.18], [0.74, 0.16], [0.84, 0.26], [0.82, 0.44], [0.66, 0.5], [0.52, 0.4]],
      "Hominid Era": [[0.78, 0.34], [0.86, 0.26], [0.98, 0.28], [1, 0.44], [0.94, 0.56], [0.82, 0.54], [0.76, 0.44]],
      "Early Civilizations": [[0.5, 0.62], [0.62, 0.52], [0.84, 0.5], [0.98, 0.62], [0.96, 0.82], [0.66, 0.88], [0.5, 0.74]],
      Modern: [[0.22, 0.68], [0.3, 0.64], [0.31, 0.5], [0.41, 0.5], [0.42, 0.655], [0.42, 0.7], [0.45, 0.75], [0.45, 0.83], [0.43, 0.91], [0.34, 0.955], [0.25, 0.92], [0.175, 0.84], [0.155, 0.78], [0.19, 0.71]],
    },
    landmarks: [
      { event: "Galileo's telescope", pts: [[0.248, 0.688], [0.292, 0.688], [0.292, 0.742], [0.248, 0.742]] },
      { event: "Moon landing", pts: [[0.438, 0.742], [0.458, 0.742], [0.458, 0.812], [0.438, 0.812]] },
      { event: "World Wide Web", pts: [[0.392, 0.848], [0.428, 0.848], [0.428, 0.888], [0.392, 0.888]] },
    ],
    fx: {
      mist: [[0.1, 0.46], [0.16, 0.4], [0.18, 0.52]],
      lava: [0.38, 0.3],
      caldera: [0.48, 0.38],
      lavaFlow: [[0.42, 0.38], [0.44, 0.44], [0.42, 0.52]],
      fire: [0.881, 0.490],
      falls: [[0.580, 0.290], [0.630, 0.320]],
      beaches: [[0.22, 0.84], [0.76, 0.8], [0.64, 0.46]],
      clouds: [[0.78, 0.2], [0.9, 0.18]],
      turbines: [[0.12, 0.8], [0.15, 0.91]],
      rocket: [0.432, 0.78],
      flyers: [[0.7, 0.14], [0.82, 0.12], [0.76, 0.18]],
      daylight: true,
      city: "Modern",
    },
  };
  const TALL = {
    src: "plates/overview-9x16.jpg",
    hi: "plates/overview-9x16.webp",
    alt: "Six islands in a tall sunrise ocean: grey spires, a volcano, a jungle lagoon, a savanna campfire, a ziggurat, and a learning village with an observatory, one rocket, and a glowing library.",
    islands: {
      Cosmos: [[0.02, 0.24], [0.06, 0.18], [0.2, 0.16], [0.36, 0.17], [0.48, 0.24], [0.44, 0.32], [0.24, 0.35], [0.06, 0.33], [0.02, 0.27]],
      Earth: [[0.5, 0.32], [0.56, 0.2], [0.68, 0.16], [0.8, 0.18], [0.94, 0.28], [0.98, 0.4], [0.82, 0.47], [0.6, 0.42], [0.5, 0.36]],
      Life: [[0.0, 0.44], [0.08, 0.36], [0.28, 0.35], [0.46, 0.36], [0.5, 0.42], [0.5, 0.54], [0.34, 0.59], [0.1, 0.58], [0.0, 0.5]],
      "Hominid Era": [[0.52, 0.5], [0.64, 0.41], [0.84, 0.4], [0.99, 0.48], [0.99, 0.64], [0.76, 0.69], [0.54, 0.62], [0.5, 0.54]],
      "Early Civilizations": [[0.0, 0.66], [0.08, 0.57], [0.26, 0.55], [0.46, 0.6], [0.48, 0.72], [0.3, 0.745], [0.08, 0.76], [0.0, 0.7]],
      Modern: [[0.2, 0.8], [0.34, 0.7], [0.55, 0.68], [0.58, 0.635], [0.73, 0.635], [0.76, 0.7], [0.78, 0.74], [0.94, 0.8], [0.92, 0.94], [0.6, 0.99], [0.34, 0.97], [0.2, 0.88]],
    },
    landmarks: [
      { event: "Galileo's telescope", pts: [[0.745, 0.818], [0.792, 0.818], [0.792, 0.858], [0.745, 0.858]] },
      { event: "Moon landing", pts: [[0.868, 0.812], [0.908, 0.812], [0.908, 0.868], [0.868, 0.868]] },
      { event: "World Wide Web", pts: [[0.768, 0.918], [0.812, 0.918], [0.812, 0.958], [0.768, 0.958]] },
    ],
    fx: {
      mist: [[0.16, 0.18], [0.26, 0.14], [0.22, 0.24]],
      lava: [0.64, 0.24],
      caldera: [0.76, 0.32],
      lavaFlow: [[0.7, 0.28], [0.74, 0.36], [0.72, 0.44]],
      fire: [0.720, 0.578],
      falls: [[0.196, 0.419], [0.196, 0.490]],
      beaches: [[0.2, 0.48], [0.26, 0.85]],
      clouds: [[0.72, 0.48]],
      turbines: [[0.18, 0.95], [0.92, 0.97]],
      rocket: [0.87, 0.83],
      flyers: [[0.22, 0.34], [0.34, 0.32], [0.16, 0.46]],
      daylight: true,
      city: "Modern",
    },
  };
  const CIV = {
    src: "plates/early-civ-16x9.jpg",
    alt: "Early Civilizations island: stone pillars, a wheat field, a mudbrick town, ziggurats, a pyramid, and a carved tablet.",
    landmarks: [
      { event: "Jericho's walls", pts: [[0.5, 0.46], [0.64, 0.44], [0.78, 0.5], [0.78, 0.62], [0.6, 0.66], [0.5, 0.56]] },
      { event: "First farming", pts: [[0.17, 0.46], [0.32, 0.43], [0.43, 0.48], [0.41, 0.59], [0.2, 0.59], [0.15, 0.52]] },
      { event: "Göbekli Tepe", pts: [[0.06, 0.42], [0.14, 0.33], [0.24, 0.32], [0.36, 0.34], [0.41, 0.4], [0.4, 0.52], [0.22, 0.55], [0.07, 0.51]] },
      { event: "Uruk", pts: [[0.45, 0.38], [0.53, 0.29], [0.65, 0.31], [0.67, 0.46], [0.57, 0.52], [0.45, 0.48]] },
      { event: "Egypt unified", pts: [[0.73, 0.37], [0.81, 0.31], [0.91, 0.35], [0.91, 0.49], [0.8, 0.53], [0.73, 0.46]] },
      { event: "Cuneiform writing", pts: [[0.73, 0.5], [0.86, 0.47], [0.95, 0.52], [0.95, 0.73], [0.78, 0.75], [0.71, 0.62]] },
      { event: "Great Pyramid of Giza", pts: [[0.45, 0.58], [0.56, 0.53], [0.7, 0.62], [0.73, 0.79], [0.5, 0.83], [0.43, 0.7]] },
    ],
    pins: {
      "End of the Ice Age": [0.18, 0.66],
      "Göbekli Tepe": [0.24, 0.4],
      "First farming": [0.33, 0.56],
      "Jericho's walls": [0.6, 0.5],
      "Maize domesticated": [0.42, 0.78],
      "Horses and the plow": [0.72, 0.3],
      "Uruk": [0.52, 0.32],
      "Cuneiform writing": [0.84, 0.58],
      "Egypt unified": [0.78, 0.38],
      "Great Pyramid of Giza": [0.55, 0.7],
      "The wheel": [0.38, 0.44],
      "Code of Hammurabi": [0.68, 0.44],
      "Iron Age": [0.48, 0.86],
      "Athenian democracy": [0.28, 0.84],
      "Alexander the Great": [0.66, 0.8],
      "Silk Road": [0.78, 0.74],
      "Birth of Jesus": [0.88, 0.72],
      "Birth of Islam": [0.88, 0.46],
      "Mongol Empire": [0.2, 0.52],
      "Roman Empire": [0.46, 0.62],
      "Magna Carta": [0.34, 0.7],
      "Black Death": [0.7, 0.64],
      "Printing press": [0.24, 0.78],
      "Columbus reaches the Americas": [0.84, 0.84],
    },
  };

  let view = "overview";
  let plateKey = "wide";
  let spec = WIDE;
  let hereEra = "Cosmos";
  let hotName = null;
  let lockedEra = null;
  let lastSyncKey = "";
  let detailEvents = [];
  let detailIndex = 0;
  let pose = "idle";
  let poseDone = null;
  let busy = false;
  let running = false;
  let raf = 0;
  let t0 = performance.now();
  const cam = { x: 0, y: 0, s: 1, ox: 0.5, oy: 0.5 };
  const goal = { x: 0, y: 0, s: 1.03, ox: 0.5, oy: 0.5 };
  let parallax = { x: 0, y: 0 };
  let look = { x: 0, y: 0 };
  let userZoom = 1;
  let pan = { x: 0, y: 0 };
  let dragged = false;
  let sharp = null;
  let hiToken = 0;
  const ZOOM_MIN = 0.92;
  const ZOOM_MAX = 4;
  let mask = null;
  let stars = [];
  let sparkles = [];
  const pointers = new Map();
  let pinchDist = 0;
  let videoHold = false;

  function plateForViewport() {
    return innerWidth <= 720 ? TALL : WIDE;
  }
  function fitBox() {
    const iw = img.naturalWidth || 1280;
    const ih = img.naturalHeight || 720;
    const vw = plate.clientWidth || innerWidth;
    const vh = plate.clientHeight || innerHeight;
    const cover = Math.max(vw / iw, vh / ih);
    const contain = Math.min(vw / iw, vh / ih);
    const crop = 1 - contain / cover;
    const scale = crop > 0.075 ? contain : cover;
    const w = iw * scale;
    const h = ih * scale;
    return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
  }
  function layoutScene() {
    const box = fitBox();
    scene.style.left = box.x + "px";
    scene.style.top = box.y + "px";
    scene.style.width = box.w + "px";
    scene.style.height = box.h + "px";
    syncBuffers();
  }
  function zoomCap() {
    return view === "overview" ? ZOOM_MAX : 1.35;
  }
  function clampPan(x, y, s) {
    const box = fitBox();
    const w = box.w;
    const h = box.h;
    const vw = plate.clientWidth || innerWidth;
    const vh = plate.clientHeight || innerHeight;
    const ox = 0.5 * w;
    const oy = 0.5 * h;
    let minX = vw - w * s - box.x - ox * (1 - s);
    let maxX = -box.x - ox * (1 - s);
    let minY = vh - h * s - box.y - oy * (1 - s);
    let maxY = -box.y - oy * (1 - s);
    if (minX > maxX) {
      const c = (minX + maxX) / 2;
      minX = maxX = c;
    }
    if (minY > maxY) {
      const c = (minY + maxY) / 2;
      minY = maxY = c;
    }
    if (s < 1.2) {
      minX = Math.min(minX, -28);
      maxX = Math.max(maxX, 28);
      minY = Math.min(minY, -20);
      maxY = Math.max(maxY, 20);
    }
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
    };
  }
  function syncBuffers() {
    const box = fitBox();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const zoomQ = Math.max(1, Math.round(Math.max(1, cam.s) * 4) / 4);
    const source = sharp && sharp.complete && sharp.naturalWidth ? sharp : img;
    const nw = source.naturalWidth || box.w;
    const nh = source.naturalHeight || box.h;
    let pw = Math.max(2, Math.round(box.w * dpr * zoomQ));
    let ph = Math.max(2, Math.round(box.h * dpr * zoomQ));
    const cap = Math.min(1, nw / pw, nh / ph);
    if (cap < 1) {
      pw = Math.max(2, Math.round(pw * cap));
      ph = Math.max(2, Math.round(ph * cap));
    }
    const useSharp = view === "overview" && zoomQ * dpr > 1.2 && pw > box.w * 1.15 && source.complete;
    const srcId = source.src || "";
    const syncKey = [pw, ph, view, useSharp ? 1 : 0, srcId].join("|");
    if (syncKey === lastSyncKey && fx.width === pw && fx.height === ph) return;
    lastSyncKey = syncKey;
    if (fx.width !== pw || fx.height !== ph) {
      fx.width = pw;
      fx.height = ph;
      fx.style.width = "100%";
      fx.style.height = "100%";
      g = fx.getContext("2d", { alpha: true });
    }
    if (useSharp) {
      if (photo.width !== pw || photo.height !== ph || photo.dataset.src !== srcId) {
        photo.width = pw;
        photo.height = ph;
        photo.dataset.src = srcId;
        const pg = photo.getContext("2d", { alpha: false });
        pg.imageSmoothingEnabled = true;
        pg.imageSmoothingQuality = "high";
        pg.drawImage(source, 0, 0, pw, ph);
      }
      photo.style.visibility = "visible";
      img.style.visibility = "hidden";
      sky.style.visibility = "hidden";
    } else if (photo.style.visibility !== "hidden") {
      photo.style.visibility = "hidden";
      img.style.visibility = "visible";
      sky.style.visibility = "visible";
    }
  }
  function applyCam() {
    scene.style.transformOrigin = cam.ox * 100 + "% " + cam.oy * 100 + "%";
    scene.style.transform = "translate(" + cam.x.toFixed(2) + "px," + cam.y.toFixed(2) + "px) scale(" + cam.s.toFixed(4) + ")";
  }
  function damp(a, b, k, dt) {
    return a + (b - a) * (1 - Math.exp(-k * dt));
  }
  function imageToScreen(nx, ny) {
    const w = scene.offsetWidth || 1;
    const h = scene.offsetHeight || 1;
    const ox = cam.ox * w;
    const oy = cam.oy * h;
    return {
      x: scene.offsetLeft + ox + (nx * w - ox) * cam.s + cam.x,
      y: scene.offsetTop + oy + (ny * h - oy) * cam.s + cam.y,
    };
  }
  function bbox(pts) {
    let minx = 1, miny = 1, maxx = 0, maxy = 0;
    for (const p of pts) {
      minx = Math.min(minx, p[0]);
      miny = Math.min(miny, p[1]);
      maxx = Math.max(maxx, p[0]);
      maxy = Math.max(maxy, p[1]);
    }
    return { minx, miny, maxx, maxy, cx: (minx + maxx) / 2, cy: (miny + maxy) / 2 };
  }
  function polyAttr(pts) {
    return pts.map((p) => (p[0] * 100).toFixed(2) + "," + (p[1] * 100).toFixed(2)).join(" ");
  }
  function clipOf(pts) {
    return "polygon(" + pts.map((p) => (p[0] * 100).toFixed(2) + "% " + (p[1] * 100).toFixed(2) + "%").join(",") + ")";
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not load " + src));
      el.src = src;
    });
  }

  function buildMask(image) {
    const w = 80;
    const h = Math.max(8, Math.round(w * image.naturalHeight / image.naturalWidth));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cg = c.getContext("2d", { willReadFrequently: true });
    cg.drawImage(image, 0, 0, w, h);
    const data = cg.getImageData(0, 0, w, h).data;
    const ocean = new Uint8Array(w * h);
    const sky = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4];
      const gg = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const y = Math.floor(i / w) / h;
      const max = Math.max(r, gg, b);
      if (y < 0.42 && b + 8 > r && max < 110) sky[i] = 1;
      if (b > r + 12 && b + 6 > gg && max < 120 && y > 0.12) ocean[i] = 1;
    }
    return { ocean, sky, w, h };
  }
  function maskAt(buf, nx, ny) {
    if (!mask) return 0;
    const x = Math.max(0, Math.min(mask.w - 1, Math.floor(nx * mask.w)));
    const y = Math.max(0, Math.min(mask.h - 1, Math.floor(ny * mask.h)));
    return buf[y * mask.w + x];
  }
  function seedField() {
    stars = [];
    sparkles = [];
    const nStars = phone ? 36 : 80;
    const nSpark = phone ? 24 : 56;
    let guard = 0;
    while (stars.length < nStars && guard < 4000) {
      guard++;
      const x = Math.random();
      const y = Math.random() * 0.4;
      if (!mask || maskAt(mask.sky, x, y)) stars.push({ x, y, p: Math.random() * 6.28, s: 0.6 + Math.random() * 1.4 });
    }
    guard = 0;
    while (sparkles.length < nSpark && guard < 4000) {
      guard++;
      const x = Math.random();
      const y = 0.2 + Math.random() * 0.75;
      if (!mask || maskAt(mask.ocean, x, y)) sparkles.push({ x, y, p: Math.random() * 6.28, v: 0.15 + Math.random() * 0.35 });
    }
  }

  function clearHot() {
    svg.replaceChildren();
    lifts.replaceChildren();
    labelLayer.replaceChildren();
  }
  function addPoly(pts, key, label, opts) {
    opts = opts || {};
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    poly.setAttribute("points", polyAttr(pts));
    poly.dataset.key = key;
    poly.setAttribute("role", "button");
    poly.setAttribute("tabindex", "0");
    poly.setAttribute("aria-label", label);
    poly.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse" || busy) return;
      if (view === "overview" && lockedEra) return;
      if (opts.event) openLandmark(opts.event);
      else if (view === "overview") focusIsland(key, false);
      else if (view === "detail") previewLandmark(key);
    });
    poly.addEventListener("pointerdown", (event) => {
      poly.dataset.pointer = event.pointerType || "mouse";
    });
    poly.addEventListener("click", (event) => {
      if (busy || dragged) return;
      if (opts.event) {
        event.stopPropagation();
        openLandmark(opts.event);
        return;
      }
      if (view === "overview") {
        if (hotName === key && poly.dataset.pointer !== "mouse") enterEra(key);
        else {
          lockedEra = key;
          focusIsland(key, false);
        }
      } else {
        const idx = detailEvents.findIndex((e) => e.n === key);
        if (idx >= 0) selectDetail(idx, true);
      }
    });
    poly.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (view === "overview" && !opts.event && (lockedEra === key || hotName === key) && !teaser.hidden) enterEra(key);
        else poly.click();
      }
    });
    svg.appendChild(poly);
    const lift = document.createElement("div");
    lift.className = "island-lift";
    lift.dataset.key = key;
    lift.style.clipPath = clipOf(pts);
    lift.style.backgroundImage = "url(\"" + spec.src + "\")";
    const box = bbox(pts);
    lift.style.transformOrigin = box.cx * 100 + "% " + box.cy * 100 + "%";
    lift.style.setProperty("--glow", opts.glow || eraColor(view === "overview" ? key : hereEra));
    lifts.appendChild(lift);
    return box;
  }

  function renderOverviewHotspots() {
    clearHot();
    for (const name of ERAS) {
      const pts = spec.islands[name];
      if (!pts) continue;
      const box = addPoly(pts, name, eraLabel(name) + ", " + eraSpan(eraIndex(name)));
      const lab = document.createElement("div");
      lab.className = "plate-label";
      lab.dataset.key = name;
      lab.innerHTML = "<strong></strong><span></span>";
      const strong = lab.querySelector("strong");
      strong.textContent = "";
      const badge = document.createElement("b");
      badge.className = "stop-num";
      badge.textContent = String(["Cosmos", "Earth", "Life", "Hominid Era", "Early Civilizations", "Modern"].indexOf(name) + 1);
      badge.style.background = eraColor(name);
      strong.append(badge, document.createTextNode(" " + eraLabel(name).toUpperCase()));
      lab.querySelector("span").textContent = eraSpan(eraIndex(name));
      let nx = box.cx;
      let ny = box.miny + (box.maxy - box.miny) * 0.12;
      if (plateKey === "tall") {
        const phoneLabel = {
          Cosmos: [0.24, 0.175],
          Earth: [0.74, 0.155],
          Life: [0.22, 0.355],
          "Hominid Era": [0.76, 0.46],
          "Early Civilizations": [0.22, 0.555],
          Modern: [0.4, 0.88],
        };
        if (phoneLabel[name]) {
          nx = phoneLabel[name][0];
          ny = phoneLabel[name][1];
        }
      } else if (name === "Modern") {
        nx = 0.275;
        ny = 0.765;
      }
      lab.dataset.nx = String(nx);
      lab.dataset.ny = String(ny);
      labelLayer.appendChild(lab);
    }
    for (const mark of spec.landmarks || []) {
      addPoly(mark.pts, mark.event, mark.event, { event: mark.event, glow: eraColor("Modern") });
    }
    applyHotVisual();
    placeEraArrows();
  }
  function pinPoint(name, index) {
    const known = CIV.pins && CIV.pins[name];
    if (known) return known;
    const col = index % 4;
    const row = Math.floor(index / 4);
    return [0.24 + col * 0.16, 0.36 + row * 0.1];
  }
  function renderDetailHotspots() {
    clearHot();
    for (const mark of CIV.landmarks) {
      addPoly(mark.pts, mark.event, mark.event);
    }
    detailEvents.forEach((event, index) => {
      const at = pinPoint(event.n, index);
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "era-pin";
      if (DT.INV.has(event.n)) pin.classList.add("inv");
      pin.dataset.event = event.n;
      pin.dataset.nx = String(at[0]);
      pin.dataset.ny = String(at[1]);
      pin.setAttribute("aria-label", event.n);
      const mark = document.createElement("i");
      mark.style.background = eraColor(DETAIL_ERA);
      const name = document.createElement("span");
      name.textContent = event.n;
      pin.append(mark, name);
      pin.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        selectDetail(index, true);
      });
      labelLayer.appendChild(pin);
    });
    applyHotVisual();
  }
  function applyHotVisual() {
    const key = view === "overview" ? hotName : detailEvents[detailIndex] && detailEvents[detailIndex].n;
    plate.classList.toggle("dimmed", !!key);
    lifts.querySelectorAll(".island-lift").forEach((el) => {
      el.classList.toggle("hot", el.dataset.key === key);
    });
    svg.querySelectorAll("polygon").forEach((el) => {
      el.classList.toggle("hot", el.dataset.key === key);
    });
    labelLayer.querySelectorAll(".plate-label").forEach((el) => {
      el.classList.toggle("hot", el.dataset.key === key);
    });
  }

  function focusIsland(name, pin) {
    hotName = name;
    if (pin) hereEra = name;
    card.hidden = true;
    applyHotVisual();
    showTeaser(name);
  }
  function openLandmark(name) {
    const event = DT.ev.find((row) => row.n === name);
    if (!event) return;
    hotName = name;
    hideTeaser();
    showCard(event);
    applyHotVisual();
  }
  function showTeaser(name) {
    const events = eraEvents(name);
    const inventions = events.filter((e) => DT.INV.has(e.n)).length;
    const heads = events.filter((e) => e.rank === 1).slice(0, 3);
    teaser.hidden = false;
    teaser.style.setProperty("--mark", eraColor(name));
    document.getElementById("teaser-dates").textContent = eraSpan(eraIndex(name));
    document.getElementById("teaser-name").textContent = eraLabel(name);
    document.getElementById("teaser-meta").textContent = events.length + " events · " + inventions + " invention" + (inventions === 1 ? "" : "s");
    const ul = document.getElementById("teaser-heads");
    ul.replaceChildren();
    for (const ev of heads) {
      const li = document.createElement("li");
      li.textContent = ev.n;
      ul.appendChild(li);
    }
    document.getElementById("teaser-enter").textContent = "Enter era →";
    document.getElementById("teaser-enter").onclick = () => enterEra(name);
    placeTeaser(name);
    updateEraArrows();
  }
  function hideTeaser() {
    teaser.hidden = true;
    teaser.style.top = "";
    teaser.style.bottom = "";
  }
  function placeTeaser(name) {
    teaser.style.top = "";
    teaser.style.bottom = "";
    const poly = [...svg.querySelectorAll("polygon")].find((el) => el.dataset.key === name);
    if (!poly) return;
    const box = poly.getBoundingClientRect();
    const islandMid = (box.top + box.bottom) / 2;
    // Keep the preview card off the selected island so the era stays tappable.
    if (islandMid > innerHeight * 0.5) {
      teaser.style.top = "calc(76px + env(safe-area-inset-top))";
      teaser.style.bottom = "auto";
    } else {
      teaser.style.top = "auto";
      teaser.style.bottom = "calc(108px + env(safe-area-inset-bottom))";
    }
  }
  function placeEraArrows() {
    if (!timePrev || !timeNext) return;
    if (view !== "overview" || !document.body.classList.contains("plate-mode")) return;
    const prevHidden = timePrev.hidden;
    const nextHidden = timeNext.hidden;
    timePrev.hidden = true;
    timeNext.hidden = true;
    const eraPolys = [...svg.querySelectorAll("polygon")].filter((el) => ERAS.includes(el.dataset.key));
    function blocked(btn, topPx) {
      const w = 68;
      const left = btn === timePrev ? 10 : innerWidth - 10 - w;
      const mid = left + w / 2;
      const pts = [
        [mid, topPx],
        [left + 8, topPx - 16],
        [left + w - 8, topPx - 16],
        [left + 8, topPx + 16],
        [left + w - 8, topPx + 16],
      ];
      return pts.some(([x, y]) => {
        const el = document.elementFromPoint(x, y);
        return el && eraPolys.includes(el);
      });
    }
    const candidates = [0.46, 0.38, 0.54, 0.32, 0.6, 0.26, 0.66, 0.22, 0.7];
    let chosen = 0.46;
    for (const frac of candidates) {
      const topPx = innerHeight * frac;
      if (!blocked(timePrev, topPx) && !blocked(timeNext, topPx)) {
        chosen = frac;
        break;
      }
    }
    timePrev.style.top = (chosen * 100).toFixed(2) + "%";
    timeNext.style.top = (chosen * 100).toFixed(2) + "%";
    timePrev.hidden = prevHidden;
    timeNext.hidden = nextHidden;
  }
  function clearEraSelection() {
    lockedEra = null;
    hotName = null;
    hideTeaser();
    applyHotVisual();
    updateEraArrows();
  }

  function showCard(event) {
    card.hidden = false;
    cardName.textContent = event.n;
    cardDate.textContent = eventDate(event);
    cardText.textContent = event.txt;
    cardMark.style.background = eraColor(event.era);
    cardMark.classList.toggle("inv", DT.INV.has(event.n));
    const rel = DT.VIDEOS[event.n];
    cardPlay.hidden = !rel;
    if (rel) {
      cardPlay.dataset.src = new URL("../" + rel + ".mp4", document.baseURI).href;
      cardPlay.dataset.vtt = new URL("../" + rel + ".vtt", document.baseURI).href;
    }
  }

  function landmarkOf(name) {
    return (CIV.landmarks || []).find((m) => m.event === name) || null;
  }
  function selectDetail(index, pan) {
    detailIndex = Math.max(0, Math.min(detailEvents.length - 1, index));
    const event = detailEvents[detailIndex];
    showCard(event);
    applyHotVisual();
    prevBtn.disabled = detailIndex <= 0;
    nextBtn.disabled = detailIndex >= detailEvents.length - 1;
    const buttons = bar.querySelectorAll(".dot");
    buttons.forEach((btn, i) => {
      if (i === detailIndex) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    });
    const current = bar.querySelector('[aria-current="true"]');
    if (current && current.scrollIntoView) current.scrollIntoView({ inline: "center", block: "nearest" });
    labelLayer.querySelectorAll(".era-pin").forEach((pin) => {
      pin.classList.toggle("current", pin.dataset.event === event.n);
    });
    if (!pan) return;
    delete goal._base;
    const mark = landmarkOf(event.n);
    pose = "hold";
    if (mark) {
      const box = bbox(mark.pts);
      goal.ox = box.cx;
      goal.oy = box.cy;
      goal.s = phone ? 1.35 : 1.72;
      const dest = desiredShift(box.cx, box.cy, goal.s, 0.5, phone ? 0.38 : 0.4);
      goal.x = dest.x;
      goal.y = dest.y;
    } else {
      goal.ox = 0.5;
      goal.oy = 0.55;
      goal.s = 1.08 * userZoom;
      const dest = desiredShift(0.5, 0.55, goal.s, 0.5, 0.46);
      goal.x = dest.x;
      goal.y = dest.y;
    }
  }
  function desiredShift(nx, ny, scale, vx, vy) {
    const w = scene.offsetWidth || plate.clientWidth;
    const h = scene.offsetHeight || plate.clientHeight;
    const sx = scene.offsetLeft + nx * w;
    const sy = scene.offsetTop + ny * h;
    return { x: plate.clientWidth * vx - sx, y: plate.clientHeight * vy - sy };
  }
  function renderEventBar() {
    bar.className = "bar events";
    bar.setAttribute("aria-label", eraLabel(DETAIL_ERA) + " events");
    bar.replaceChildren();
    detailEvents.forEach((event, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dot";
      if (DT.INV.has(event.n)) btn.classList.add("inv");
      if (DT.VIDEOS[event.n]) btn.classList.add("vid");
      btn.style.background = eraColor(DETAIL_ERA);
      const kind = DT.INV.has(event.n) ? "Invention" : "Event";
      btn.setAttribute("aria-label", kind + ": " + event.n);
      btn.addEventListener("click", () => selectDetail(i, true));
      bar.appendChild(btn);
    });
  }
  function selectedEraName() {
    return lockedEra || hotName || hereEra || ERAS[0];
  }
  function updateEraArrows() {
    if (!timePrev || !timeNext) return;
    const overview = view === "overview" && document.body.classList.contains("plate-mode");
    timePrev.hidden = !overview;
    timeNext.hidden = !overview;
    if (!overview) return;
    const browsing = !!(lockedEra || (hotName && ERAS.includes(hotName)));
    const i = eraIndex(selectedEraName());
    timePrev.disabled = browsing && i <= 0;
    timeNext.disabled = browsing && i >= ERAS.length - 1;
    timePrev.setAttribute("aria-label", "Back in time");
    timePrev.setAttribute("title", "Back in time");
    timeNext.setAttribute("aria-label", "Fwd in time");
    timeNext.setAttribute("title", "Fwd in time");
  }
  function stepEra(dir) {
    if (view !== "overview" || busy) return;
    if (!player.hidden || !videosPanel.hidden) return;
    let i = eraIndex(selectedEraName());
    if (!(lockedEra || (hotName && ERAS.includes(hotName)))) i = dir > 0 ? -1 : ERAS.length;
    const next = i + dir;
    if (next < 0 || next >= ERAS.length) return;
    lockedEra = ERAS[next];
    focusIsland(ERAS[next], false);
    updateEraArrows();
  }
  function chromeOverview() {
    document.body.classList.add("plate-mode");
    document.body.classList.remove("view-3d");
    backBtn.hidden = true;
    eraTitle.hidden = true;
    prevBtn.hidden = true;
    nextBtn.hidden = true;
    card.hidden = true;
    herePin.hidden = false;
    labelLayer.hidden = false;
    bar.hidden = true;
    bar.replaceChildren();
    hint.textContent = phone ? "Tap an island, or use ‹ › to browse eras." : "Hover an island, or use ‹ › to browse eras. Drag to look across the painting. Scroll to zoom.";
    updateEraArrows();
    placeEraArrows();
  }
  function chromeDetail() {
    document.body.classList.add("plate-mode");
    backBtn.hidden = false;
    eraTitle.hidden = false;
    eraTitle.textContent = eraLabel(DETAIL_ERA).toUpperCase();
    eraTitle.style.color = eraColor(DETAIL_ERA);
    prevBtn.hidden = false;
    nextBtn.hidden = false;
    if (timePrev) timePrev.hidden = true;
    if (timeNext) timeNext.hidden = true;
    hideTeaser();
    herePin.hidden = true;
    bar.hidden = false;
    labelLayer.hidden = false;
    hint.textContent = phone ? "Tap a marker. Back to map returns to the islands." : "Click a marker for its story. Esc or Back to map returns to the islands.";
    renderEventBar();
  }

  function upgradeHi(next, token) {
    if (!next.hi) return;
    const el = new Image();
    el.onload = () => {
      if (token !== hiToken || spec !== next) return;
      sharp = el;
      img.src = next.hi;
      sky.src = next.hi;
      back.src = next.hi;
      lifts.querySelectorAll(".island-lift").forEach((lift) => {
        lift.style.backgroundImage = "url(\"" + next.hi + "\")";
      });
      photo.dataset.src = "";
      lastSyncKey = "";
      syncBuffers();
    };
    el.onerror = () => {};
    el.src = next.hi;
  }
  async function useSpec(next, hotspotMode) {
    const showing = img.getAttribute("src") || "";
    const same = spec === next && img.complete && (showing === next.src || showing === next.hi);
    spec = next;
    if (!same) {
      const token = ++hiToken;
      sharp = null;
      photo.dataset.src = "";
      lastSyncKey = "";
      photo.style.visibility = "hidden";
      img.style.visibility = "visible";
      sky.style.visibility = "visible";
      const el = await loadImage(next.src);
      if (token !== hiToken) return;
      img.src = next.src;
      sky.src = next.src;
      back.src = next.src;
      img.alt = next.alt;
      await (img.decode ? img.decode() : Promise.resolve());
      mask = buildMask(el);
      layoutScene();
      loading.hidden = true;
      upgradeHi(next, token);
    }
    if (hotspotMode === "detail") renderDetailHotspots();
    else renderOverviewHotspots();
    seedField();
    sky.style.transform = "translate(0px, 0px)";
  }

  function idleGoal(time) {
    const breathe = reduced ? 1.02 : 1.03 + Math.sin(time * 0.22) * 0.018;
    goal.s = breathe * userZoom;
    goal.ox = 0.5;
    goal.oy = 0.5;
    look.x = damp(look.x, 0, 1.4, 0.016);
    look.y = damp(look.y, 0, 1.4, 0.016);
    if (userZoom <= 1.001) {
      pan.x = damp(pan.x, 0, 3, 0.016);
      pan.y = damp(pan.y, 0, 3, 0.016);
    }
    const held = clampPan(pan.x, pan.y, breathe * userZoom);
    pan.x = held.x;
    pan.y = held.y;
    const placed = clampPan(pan.x + parallax.x + look.x, pan.y + parallax.y + look.y, breathe * userZoom);
    goal.x = placed.x;
    goal.y = placed.y;
  }
  function setZoomGoal(nx, ny, scale) {
    goal.ox = nx;
    goal.oy = ny;
    goal.s = scale;
    const dest = desiredShift(nx, ny, scale, 0.5, 0.42);
    goal.x = dest.x;
    goal.y = dest.y;
  }

  async function enterEra(name) {
    if (busy) return;
    busy = true;
    hereEra = name;
    hotName = name;
    lockedEra = name;
    hideTeaser();
    applyHotVisual();
    window.__ARCH_ENTER__ = name;
    const threePromise = import("./main.js");
    const pts = (spec.islands && spec.islands[name]) || null;
    const box = pts ? bbox(pts) : { cx: 0.5, cy: 0.5 };
    pose = "zoom";
    setZoomGoal(box.cx, box.cy, reduced ? 1.2 : 2.05);
    await waitPose(reduced ? 280 : 1100);
    scene.style.opacity = "0";
    await wait(reduced ? 80 : 380);
    try {
      if (threePromise) await threePromise;
      await window.ARCH.ready;
      if (window.ARCH.wake) window.ARCH.wake();
      window.ARCH.enterEra(name);
      plate.hidden = true;
      if (timePrev) {
        timePrev.hidden = false;
        timePrev.style.top = "";
      }
      if (timeNext) {
        timeNext.hidden = false;
        timeNext.style.top = "";
      }
      running = false;
      cancelAnimationFrame(raf);
    } finally {
      scene.style.opacity = "1";
      busy = false;
    }
  }

  async function openDetail() {
    // Painted Early Civilizations close-up is retired; Enter era always opens the 3D walk.
    await enterEra(DETAIL_ERA);
  }

  async function open3D(name) {
    hereEra = name;
    window.__ARCH_ENTER__ = name;
    document.body.classList.add("view-3d");
    if (!window.ARCH) {
      await import("./main.js");
      await window.ARCH.ready;
    } else if (window.ARCH.wake) window.ARCH.wake();
    window.ARCH.enterEra(name);
    plate.hidden = true;
    if (timePrev) {
      timePrev.hidden = false;
      timePrev.style.top = "";
    }
    if (timeNext) {
      timeNext.hidden = false;
      timeNext.style.top = "";
    }
    running = false;
    cancelAnimationFrame(raf);
  }

  function showOverview() {
    view = "overview";
    pose = "idle";
    hotName = null;
    lockedEra = null;
    hideTeaser();
    plate.hidden = false;
    document.body.classList.add("plate-mode");
    document.body.classList.remove("view-3d");
    const next = plateForViewport();
    plateKey = next === TALL ? "tall" : "wide";
    useSpec(next, "overview").then(() => {
      chromeOverview();
      layoutScene();
      placeEraArrows();
      pose = "idle";
      userZoom = 1;
      cam.x = goal.x = 0;
      cam.y = goal.y = 0;
      cam.s = goal.s = 1.03;
      cam.ox = goal.ox = 0.5;
      cam.oy = goal.oy = 0.5;
      delete goal._base;
      applyCam();
      placeEraArrows();
      if (!running) start();
    }).catch((err) => {
      loading.hidden = true;
      bootError.hidden = false;
      bootError.textContent = err.message || String(err);
    });
  }

  function step(dir) {
    if (view !== "detail") return;
    selectDetail(detailIndex + dir, true);
  }

  function draw(time) {
    const box = fitBox();
    const cw = box.w;
    const ch = box.h;
    if (cw < 2 || ch < 2) return;
    const w = fx.width;
    const h = fx.height;
    g.setTransform(w / cw, 0, 0, h / ch, 0, 0);
    g.clearRect(0, 0, cw, ch);
    g.save();
    const px = (nx) => nx * cw;
    const py = (ny) => ny * ch;

    if (view === "overview" && spec.fx) {
      const day = !!spec.fx.daylight;
      if (!day && spec.fx.milky) {
        const milky = spec.fx.milky;
        const drift = reduced ? 0 : Math.sin(time * 0.15) * cw * 0.03;
        const grd = g.createRadialGradient(px(milky[0]) + drift, py(milky[1]), 8, px(milky[0]) + drift, py(milky[1]), cw * 0.28);
        grd.addColorStop(0, "rgba(210, 220, 255, 0.16)");
        grd.addColorStop(0.45, "rgba(120, 140, 220, 0.07)");
        grd.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grd;
        g.fillRect(0, 0, cw, ch);
      }

      if (!day && spec.fx.nebula) {
      const neb = spec.fx.nebula;
      g.save();
      g.translate(px(neb[0]), py(neb[1]));
      g.rotate(time * 0.15);
      g.strokeStyle = "rgba(170, 140, 255, 0.35)";
      g.lineWidth = 1.2;
      g.beginPath();
      for (let a = 0; a < 9; a += 0.15) {
        const r = 6 + a * 7;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.72;
        if (a === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.fillStyle = "rgba(190, 170, 255, " + (0.18 + Math.sin(time * 1.4) * 0.06) + ")";
      g.beginPath();
      g.arc(0, 0, 5, 0, 6.28);
      g.fill();
      g.restore();
      }

      const lava = spec.fx.lava;
      const pulse = 0.22 + Math.sin(time * 2.2) * 0.1;
      const lg = g.createRadialGradient(px(lava[0]), py(lava[1]), 4, px(lava[0]), py(lava[1]), cw * 0.08);
      lg.addColorStop(0, "rgba(255, 90, 30, " + pulse + ")");
      lg.addColorStop(1, "rgba(255, 40, 0, 0)");
      g.fillStyle = lg;
      g.fillRect(px(lava[0]) - 80, py(lava[1]) - 80, 160, 160);

      const fire = spec.fx.fire;
      const flick = 0.35 + Math.sin(time * 9) * 0.15 + Math.sin(time * 13) * 0.08;
      g.fillStyle = "rgba(255, 170, 60, " + flick + ")";
      g.beginPath();
      g.arc(px(fire[0]), py(fire[1]), 3 + Math.sin(time * 11) * 1.2, 0, 6.28);
      g.fill();

      for (const cloud of spec.fx.clouds || []) {
        const drift = reduced ? 0 : Math.sin(time * 0.12 + cloud[0] * 9) * cw * 0.02;
        g.globalAlpha = 0.14;
        g.fillStyle = "rgba(236, 242, 250, 0.55)";
        g.beginPath();
        g.ellipse(px(cloud[0]) + drift, py(cloud[1]), cw * 0.032, Math.max(4, ch * 0.01), 0, 0, 6.28);
        g.fill();
        g.globalAlpha = 1;
      }
      for (const fall of spec.fx.falls || []) {
        const x = px(fall[0]);
        const y = py(fall[1]);
        for (let i = 0; i < 5; i++) {
          const u = reduced ? i / 5 : (time * 0.9 + i * 0.2) % 1;
          g.globalAlpha = 0.45 * (1 - u);
          g.fillStyle = "rgba(214, 246, 255, 0.95)";
          g.fillRect(x - 1.4, y + u * ch * 0.055, 2.8, 7);
        }
        g.globalAlpha = 0.35;
        g.fillStyle = "rgba(190, 235, 255, 0.8)";
        g.beginPath();
        g.ellipse(x, y + ch * 0.058, 7, 2.2, 0, 0, 6.28);
        g.fill();
        g.globalAlpha = 1;
      }
      const flow = spec.fx.lavaFlow || [];
      if (flow.length > 1) {
        const end = flow[flow.length - 1];
        const glow = g.createRadialGradient(px(end[0]), py(end[1]), 1, px(end[0]), py(end[1]), 18);
        glow.addColorStop(0, "rgba(255, 120, 40, 0.45)");
        glow.addColorStop(1, "rgba(255, 60, 0, 0)");
        g.fillStyle = glow;
        g.beginPath();
        g.arc(px(end[0]), py(end[1]), 18, 0, 6.28);
        g.fill();
        for (let i = 0; i < 4; i++) {
          const u = reduced ? i / 4 : (time * 0.32 + i * 0.25) % 1;
          g.globalAlpha = 0.3 * (1 - u);
          g.fillStyle = "rgba(226, 228, 236, 0.85)";
          g.beginPath();
          g.arc(px(end[0]) + Math.sin(time + i) * 5, py(end[1]) - u * 26, 2.5 + u * 7, 0, 6.28);
          g.fill();
        }
        g.globalAlpha = 1;
      }
      for (const beach of spec.fx.beaches || []) {
        const wave = reduced ? 0.35 : 0.22 + 0.38 * (0.5 + 0.5 * Math.sin(time * 1.7 + beach[0] * 14));
        const x = px(beach[0]);
        const y = py(beach[1]);
        g.strokeStyle = "rgba(236, 248, 255, " + wave + ")";
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x - 18, y);
        g.quadraticCurveTo(x, y - 2 - wave * 6, x + 18, y);
        g.stroke();
        g.globalAlpha = wave * 0.7;
        g.fillStyle = "rgba(255,255,255,0.85)";
        g.fillRect(x - 6 + Math.sin(time * 2 + beach[1]) * 4, y - 1, 3, 1.4);
        g.globalAlpha = 1;
      }

      for (const turbine of spec.fx.turbines || []) {
        const x = px(turbine[0]);
        const y = py(turbine[1]);
        g.save();
        g.translate(x, y);
        g.rotate(reduced ? 0.4 : time * 0.9 + turbine[0] * 6);
        g.strokeStyle = spec.fx.daylight ? "rgba(40, 55, 70, 0.4)" : "rgba(226, 236, 248, 0.55)";
        g.lineWidth = 1.1;
        for (let blade = 0; blade < 3; blade++) {
          const angle = blade * ((Math.PI * 2) / 3);
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.cos(angle) * 8, Math.sin(angle) * 8);
          g.stroke();
        }
        g.restore();
      }
      if (spec.fx.rocket) {
        const rocket = spec.fx.rocket;
        const burn = 0.35 + Math.sin(time * 2.4) * 0.12;
        const rg = g.createRadialGradient(px(rocket[0]), py(rocket[1]), 2, px(rocket[0]), py(rocket[1]), 26);
        rg.addColorStop(0, "rgba(255, 226, 170, " + burn + ")");
        rg.addColorStop(0.45, "rgba(255, 140, 60, " + burn * 0.45 + ")");
        rg.addColorStop(1, "rgba(255, 80, 20, 0)");
        g.fillStyle = rg;
        g.beginPath();
        g.arc(px(rocket[0]), py(rocket[1]), 26, 0, 6.28);
        g.fill();
      }

      const cityPts = spec.islands[spec.fx.city];
      if (cityPts) {
        const box = bbox(cityPts);
        for (let i = 0; i < (phone ? 10 : 18); i++) {
          const tw = 0.5 + 0.5 * Math.sin(time * (2 + (i % 5)) + i);
          if (tw < 0.35) continue;
          const x = box.minx + ((i * 37) % 100) / 100 * (box.maxx - box.minx);
          const y = box.miny + ((i * 53) % 100) / 100 * (box.maxy - box.miny);
          const glow = spec.fx.daylight ? 0.08 + tw * 0.1 : 0.25 + tw * 0.55;
          g.fillStyle = "rgba(255, 214, 140, " + glow + ")";
          g.fillRect(px(x), py(y), spec.fx.daylight ? 1.2 : 1.6, spec.fx.daylight ? 1.2 : 1.6);
        }
      }
      for (const puff of spec.fx.mist || []) {
        const drift = reduced ? 0 : Math.sin(time * 0.35 + puff[0] * 9) * 5;
        const radius = phone ? 18 : 34;
        const grd = g.createRadialGradient(px(puff[0]) + drift, py(puff[1]), 2, px(puff[0]) + drift, py(puff[1]), radius);
        grd.addColorStop(0, "rgba(214, 218, 224, 0.32)");
        grd.addColorStop(1, "rgba(150, 156, 164, 0)");
        g.fillStyle = grd;
        g.beginPath();
        g.arc(px(puff[0]) + drift, py(puff[1]), radius, 0, 6.28);
        g.fill();
      }
      for (const speck of spec.fx.specks || []) {
        const tw = 0.35 + 0.6 * (0.5 + 0.5 * Math.sin(time * 1.5 + speck[0] * 18));
        g.fillStyle = "rgba(236, 242, 248, " + tw + ")";
        g.fillRect(px(speck[0]), py(speck[1]), phone ? 1.3 : 1.7, phone ? 1.3 : 1.7);
      }
      if (spec.fx.seam) {
        const seam = spec.fx.seam;
        const sy = py(seam[0]);
        const x0 = px(seam[1]);
        const x1 = px(seam[2]);
        const band = 22;
        const wash = g.createLinearGradient(0, sy - band, 0, sy + band);
        wash.addColorStop(0, "rgba(5, 34, 74, 0)");
        wash.addColorStop(0.18, "rgba(6, 36, 78, 0.72)");
        wash.addColorStop(0.5, "rgba(7, 46, 98, 0.88)");
        wash.addColorStop(0.82, "rgba(8, 52, 110, 0.72)");
        wash.addColorStop(1, "rgba(8, 54, 112, 0)");
        g.save();
        g.fillStyle = wash;
        g.fillRect(x0, sy - band, x1 - x0, band * 2);
        g.restore();
      }
      if (spec.fx.caldera) {
        const c = spec.fx.caldera;
        const steam = 0.18 + 0.08 * Math.sin(time * 1.4);
        g.fillStyle = "rgba(220, 224, 230, " + steam + ")";
        g.beginPath();
        g.ellipse(px(c[0]), py(c[1]) - 6, 8, 4, 0, 0, 6.28);
        g.fill();
      }
      for (const flyer of spec.fx.flyers || []) {
        const x = px(flyer[0] + Math.sin(time * 0.28 + flyer[1] * 9) * 0.035);
        const y = py(flyer[1] + Math.cos(time * 0.22 + flyer[0] * 8) * 0.015);
        const flap = Math.sin(time * 7 + flyer[0] * 12) * 3;
        g.save();
        g.translate(x, y);
        g.strokeStyle = "rgba(35, 28, 18, 0.62)";
        g.lineWidth = 1.15;
        g.beginPath();
        g.moveTo(-7, flap);
        g.quadraticCurveTo(0, -2 - Math.abs(flap), 7, flap);
        g.stroke();
        g.restore();
      }
    }

    if (!spec.fx || !spec.fx.daylight) for (const star of stars) {
      const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time * 1.7 + star.p));
      g.fillStyle = "rgba(255,255,255," + a + ")";
      g.fillRect(px(star.x), py(star.y), star.s, star.s);
    }
    if (!spec.fx || !spec.fx.daylight) {
    g.globalCompositeOperation = "lighter";
    for (const sp of sparkles) {
      const a = 0.15 + 0.45 * (0.5 + 0.5 * Math.sin(time * sp.v * 3 + sp.p));
      const x = px(sp.x + Math.sin(time * sp.v + sp.p) * 0.004);
      g.fillStyle = "rgba(190, 220, 255, " + a + ")";
      g.fillRect(x, py(sp.y), 2.2, 1);
    }
    }
    g.restore();
    g.globalCompositeOperation = "source-over";
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const time = (now - t0) / 1000;
    const dt = 0.016;
    if (pose === "idle" && view === "overview") idleGoal(time);
    else     if (pose === "hold" && view === "detail" && !reduced) {
      const base = goal._base || goal.s;
      goal._base = base;
      goal.s = base + Math.sin(time * 0.35) * 0.012;
    }
    const k = pose === "zoom" ? 3.1 : 2.4;
    cam.x = damp(cam.x, goal.x, k, dt);
    cam.y = damp(cam.y, goal.y, k, dt);
    cam.s = damp(cam.s, goal.s, k, dt);
    cam.ox = damp(cam.ox, goal.ox, k, dt);
    cam.oy = damp(cam.oy, goal.oy, k, dt);
    applyCam();
    if (view === "overview") syncBuffers();
    if (pose === "zoom" && Math.abs(cam.s - goal.s) < 0.02 && Math.hypot(cam.x - goal.x, cam.y - goal.y) < 8) {
      pose = "hold";
      if (poseDone) {
        const fn = poseDone;
        poseDone = null;
        fn();
      }
    }
    const skyShift = (parallax.x + look.x) * 0.45;
    const skyShiftY = (parallax.y + look.y) * 0.35;
    sky.style.transform = "translate(" + skyShift.toFixed(1) + "px," + skyShiftY.toFixed(1) + "px)";
    labelLayer.querySelectorAll(".plate-label").forEach((lab) => {
      const p = imageToScreen(Number(lab.dataset.nx), Number(lab.dataset.ny));
      const half = (lab._half || (lab._half = lab.offsetWidth / 2 + 8));
      const x = userZoom > 1.2 ? p.x : Math.max(half, Math.min(plate.clientWidth - half, p.x));
      const y = userZoom > 1.2 ? p.y : Math.max(58, Math.min(plate.clientHeight - 96, p.y));
      lab.style.transform = "translate(-50%, -100%) translate(" + x + "px," + y + "px)";
    });
    labelLayer.querySelectorAll(".era-pin").forEach((pin) => {
      const p = imageToScreen(Number(pin.dataset.nx), Number(pin.dataset.ny));
      pin.classList.toggle("flip", p.x > plate.clientWidth * 0.72);
      pin.style.transform = "translate(" + (p.x - 16) + "px," + (p.y - 16) + "px)";
    });
    if (view === "overview" && !herePin.hidden) {
      const pts = spec.islands[hereEra];
      if (pts) {
        const box = bbox(pts);
        const p = imageToScreen(box.cx, box.miny + (box.maxy - box.miny) * 0.34);
        herePin.style.transform = "translate(-50%, 0) translate(" + p.x + "px," + p.y + "px)";
      }
    }
    draw(time);
  }
  function start() {
    if (running) return;
    running = true;
    t0 = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function waitPose(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms + 400);
      poseDone = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  function zoomAt(screenX, screenY, factor) {
    const cap = zoomCap();
    const next = Math.max(ZOOM_MIN, Math.min(cap, userZoom * factor));
    if (view !== "overview" || next === userZoom) {
      userZoom = next;
      return;
    }
    const w = scene.offsetWidth || 1;
    const h = scene.offsetHeight || 1;
    const s1 = cam.s || 1;
    const s2 = (reduced ? 1.02 : 1.03) * next;
    const ox = (cam.ox || 0.5) * w;
    const oy = (cam.oy || 0.5) * h;
    const left = scene.offsetLeft;
    const top = scene.offsetTop;
    const localX = (screenX - left - cam.x - ox) / s1;
    const localY = (screenY - top - cam.y - oy) / s1;
    const camX2 = screenX - left - ox - localX * s2;
    const camY2 = screenY - top - oy - localY * s2;
    const c = clampPan(camX2 - look.x - parallax.x, camY2 - look.y - parallax.y, s2);
    pan.x = c.x;
    pan.y = c.y;
    userZoom = next;
  }
  function onPointer(event) {
    dragged = false;
    const zoomed = view === "overview" && userZoom > 1.12;
    const blocked = event.target.closest && event.target.closest(zoomed ? "button, a, #teaser, #card" : "polygon, button, a, #teaser, #card");
    if (blocked) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, moved: 0 });
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  }
  plate.addEventListener("pointerdown", (event) => {
    if (busy) return;
    onPointer(event);
  });
  plate.addEventListener("pointermove", (event) => {
    if (busy) return;
    const prev = pointers.get(event.pointerId);
    if (!prev) {
      if (event.pointerType === "mouse" && view === "overview") {
        const nx = (event.clientX / plate.clientWidth) * 2 - 1;
        const ny = (event.clientY / plate.clientHeight) * 2 - 1;
        parallax.x = nx * -14;
        parallax.y = ny * -10;
      }
      return;
    }
    const dx = event.clientX - prev.x;
    const dy = event.clientY - prev.y;
    prev.x = event.clientX;
    prev.y = event.clientY;
    prev.moved += Math.abs(dx) + Math.abs(dy);
    if (prev.moved > 5) dragged = true;
    if (pointers.size >= 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDist) zoomAt((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2, dist / pinchDist);
      pinchDist = dist;
    } else if (view === "overview" && userZoom > 1.12) {
      pan.x += dx;
      pan.y += dy;
      const c = clampPan(pan.x, pan.y, Math.max(cam.s, userZoom));
      pan.x = c.x;
      pan.y = c.y;
    } else {
      look.x += dx * 0.35;
      look.y += dy * 0.35;
      look.x = Math.max(-28, Math.min(28, look.x));
      look.y = Math.max(-20, Math.min(20, look.y));
    }
  });
  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDist = 0;
  }
  plate.addEventListener("pointerup", endPointer);
  plate.addEventListener("pointercancel", endPointer);
  plate.addEventListener("pointerleave", (event) => {
    if (event.target === plate && view === "overview" && !teaser.matches(":hover")) {
      parallax.x = 0;
      parallax.y = 0;
    }
  });
  addEventListener("wheel", (event) => {
    if (!document.body.classList.contains("plate-mode") || busy) return;
    if (event.target.closest("#card-text, #videos-panel, #credits, #bottom, .hud-tools")) return;
    event.preventDefault();
    zoomAt(event.clientX, event.clientY, event.deltaY > 0 ? 0.96 : 1.04);
  }, { passive: false });
  addEventListener("deviceorientation", (event) => {
    if (!document.body.classList.contains("plate-mode") || busy) return;
    const gx = Math.max(-1, Math.min(1, (event.gamma || 0) / 28));
    const gy = Math.max(-1, Math.min(1, ((event.beta || 0) - 40) / 35));
    parallax.x = gx * -16;
    parallax.y = gy * -12;
  });

  function previewLandmark(name) {
    const idx = detailEvents.findIndex((e) => e.n === name);
    if (idx >= 0 && idx !== detailIndex) selectDetail(idx, true);
    else if (idx === detailIndex) showCard(detailEvents[idx]);
  }

  function buildVideoList() {
    const byEra = new Map();
    for (const event of DT.ev) {
      if (!DT.VIDEOS[event.n]) continue;
      if (!byEra.has(event.era)) byEra.set(event.era, []);
      byEra.get(event.era).push(event);
    }
    videosList.replaceChildren();
    for (const [era, events] of byEra) {
      for (const event of events) {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "v-item";
        btn.innerHTML = "<span></span><small></small>";
        btn.querySelector("span").textContent = event.n;
        btn.querySelector("small").textContent = eraLabel(era);
        btn.addEventListener("click", () => {
          videosPanel.hidden = true;
          videosBtn.setAttribute("aria-expanded", "false");
          if (document.body.classList.contains("view-3d") && window.ARCH) {
            window.ARCH.goto(event.n);
            return;
          }
          enterEra(era).then(() => {
            if (window.ARCH) window.ARCH.goto(event.n);
          });
        });
        li.appendChild(btn);
        videosList.appendChild(li);
      }
    }
  }
  function mediaURL(rel, ext) {
    return new URL("../" + rel + ext, document.baseURI).href;
  }
  function armCaptions() {
    const tracks = video.textTracks;
    for (let i = 0; i < tracks.length; i++) tracks[i].mode = "showing";
  }
  function openPlateVideo(event) {
    const rel = DT.VIDEOS[event.n];
    if (!rel) return;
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
    if (document.body.classList.contains("view-3d") && window.ARCH && window.ARCH.pause) {
      window.ARCH.pause();
      videoHold = true;
    }
    const playPromise = video.play();
    if (playPromise && playPromise.catch) playPromise.catch(() => {});
    armCaptions();
    video.addEventListener("loadedmetadata", armCaptions, { once: true });
    window.setTimeout(armCaptions, 300);
    playerClose.focus();
  }
  function closePlateVideo() {
    if (player.hidden) return;
    video.pause();
    player.hidden = true;
    video.innerHTML = "";
    if (videoHold && window.ARCH && window.ARCH.resume) {
      window.ARCH.resume();
      videoHold = false;
    }
  }
  window.PlateVideo = { open: openPlateVideo, close: closePlateVideo };

  videosBtn.addEventListener("click", () => {
    const open = videosPanel.hidden;
    if (open) buildVideoList();
    videosPanel.hidden = !open;
    videosBtn.setAttribute("aria-expanded", open ? "true" : "false");
  });
  videosClose.addEventListener("click", () => {
    videosPanel.hidden = true;
    videosBtn.setAttribute("aria-expanded", "false");
  });
  playerClose.addEventListener("click", closePlateVideo);
  playerBackdrop.addEventListener("click", closePlateVideo);
  cardPlay.addEventListener("click", () => {
    if (!document.body.classList.contains("plate-mode")) return;
    const event = view === "detail" ? detailEvents[detailIndex] : DT.ev.find((row) => row.n === cardName.textContent);
    if (event) openPlateVideo(event);
  });
  if (creditsBtn && credits) {
    creditsBtn.addEventListener("click", () => {
      const open = credits.hidden;
      credits.hidden = !open;
      creditsBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  if (creditsClose && credits) {
    creditsClose.addEventListener("click", () => {
      credits.hidden = true;
      if (creditsBtn) creditsBtn.setAttribute("aria-expanded", "false");
    });
  }
  function leaveDetail() {
    if (view !== "detail") return;
    scene.style.opacity = "0";
    setTimeout(() => {
      showOverview();
      scene.style.opacity = "1";
    }, reduced ? 40 : 280);
  }
  backBtn.addEventListener("click", () => PlateMap.back());
  addEventListener("popstate", () => {
    if (history.state && history.state.archipelago === "detail") showOverview();
  });
  let edgeSwipe = null;
  plate.addEventListener("pointerdown", (event) => {
    if (view === "detail" && event.clientX < 28) edgeSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  plate.addEventListener("pointerup", (event) => {
    if (!edgeSwipe || edgeSwipe.id !== event.pointerId) return;
    const dx = event.clientX - edgeSwipe.x;
    const dy = event.clientY - edgeSwipe.y;
    edgeSwipe = null;
    if (dx > 72 && Math.abs(dy) < 80) PlateMap.back();
  });
  prevBtn.addEventListener("click", () => {
    if (document.body.classList.contains("plate-mode")) step(-1);
  });
  nextBtn.addEventListener("click", () => {
    if (document.body.classList.contains("plate-mode")) step(1);
  });
  if (timePrev) {
    timePrev.addEventListener("click", () => {
      if (document.body.classList.contains("plate-mode")) stepEra(-1);
    });
  }
  if (timeNext) {
    timeNext.addEventListener("click", () => {
      if (document.body.classList.contains("plate-mode")) stepEra(1);
    });
  }
  addEventListener("keydown", (event) => {
    if (!document.body.classList.contains("plate-mode")) return;
    if (event.key === "Escape") {
      if (!player.hidden) closePlateVideo();
      else if (!videosPanel.hidden) {
        videosPanel.hidden = true;
        videosBtn.setAttribute("aria-expanded", "false");
      } else if (view === "detail" && !card.hidden) {
        card.hidden = true;
      } else if (view === "detail") PlateMap.back();
      else if (view === "overview" && !card.hidden) {
        card.hidden = true;
        clearEraSelection();
      } else if (view === "overview" && (!teaser.hidden || lockedEra)) {
        clearEraSelection();
      }
      return;
    }
    if (view === "overview" && player.hidden && videosPanel.hidden) {
      const typing = event.target && event.target.closest && event.target.closest("input, textarea");
      if (!typing && event.key === "ArrowRight") {
        event.preventDefault();
        stepEra(1);
        return;
      }
      if (!typing && event.key === "ArrowLeft") {
        event.preventDefault();
        stepEra(-1);
        return;
      }
      if (event.target && event.target.closest && event.target.closest("button, a, input, textarea")) return;
      if (lockedEra && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        enterEra(lockedEra);
        return;
      }
    }
    if (view !== "detail" || !player.hidden) return;
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
  });
  addEventListener("resize", () => {
    if (!document.body.classList.contains("plate-mode")) return;
    lastSyncKey = "";
    labelLayer.querySelectorAll(".plate-label").forEach((lab) => { lab._half = 0; });
    const want = plateForViewport();
    if (view === "overview" && want !== spec) {
      useSpec(want, "overview").then(() => {
        layoutScene();
        placeEraArrows();
      });
    } else {
      layoutScene();
      placeEraArrows();
    }
  });

  const PlateMap = {
    show: showOverview,
    back() {
      if (document.body.classList.contains("view-3d")) {
        if (window.ARCH && window.ARCH.sleep) window.ARCH.sleep();
        showOverview();
        return;
      }
      if (view === "detail") {
        showOverview();
      }
    },
    auditDetail() {
      const errors = [];
      const events = eraEvents(DETAIL_ERA);
      if (!events.length) errors.push("Early Civilizations has no events");
      if (document.getElementById("teaser-walk")) errors.push("Teaser still has a Walk in 3D button");
      if (document.getElementById("walk-3d")) errors.push("Header still has a Walk in 3D button");
      if (view === "detail" || plateKey === "civ") errors.push("Painted Early Civilizations close-up is still open");
      if ((img.getAttribute("src") || "").includes("early-civ")) errors.push("Painted Early Civilizations close-up plate is showing");
      return Promise.resolve(errors);
    },
    detailCount() {
      return eraEvents(DETAIL_ERA).length;
    },
    preview(name) {
      if (view !== "overview") showOverview();
      focusIsland(name, false);
    },
    enter: enterEra,
  };
  window.PlateMap = PlateMap;

  if (!new URLSearchParams(location.search).has("audit")) {
    loading.textContent = "Opening the map…";
    showOverview();
  } else {
    loading.hidden = true;
  }
  img.addEventListener("load", () => {
    loading.hidden = true;
  });

  /* Closing the event card in plate-mode (overview landmark cards). */
  document.getElementById("card-close").addEventListener("click", (event) => {
    event.stopPropagation();
    if (!document.body.classList.contains("plate-mode")) return;
    card.hidden = true;
  });
  plate.addEventListener("click", (event) => {
    if (!document.body.classList.contains("plate-mode") || dragged) return;
    if (event.target.closest && event.target.closest("polygon, .era-pin, .plate-label, button, a, #card, #teaser")) return;
    if (!card.hidden) card.hidden = true;
    if (view === "overview" && (lockedEra || !teaser.hidden)) clearEraSelection();
  });
})();
