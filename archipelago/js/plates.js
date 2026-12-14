/* Living 2.5D map. The overview and the Early Civilizations close-up are painted
   plates. Other eras fall through to the existing 3D walk. */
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
  const bar = document.getElementById("bar");
  const hint = document.getElementById("hint");
  const card = document.getElementById("card");
  const cardName = document.getElementById("card-name");
  const cardDate = document.getElementById("card-date");
  const cardText = document.getElementById("card-text");
  const cardPlay = document.getElementById("card-play");
  const cardMark = document.getElementById("card-mark");
  const walkBtn = document.getElementById("walk-3d");
  const videosBtn = document.getElementById("videos-btn");
  const videosPanel = document.getElementById("videos-panel");
  const videosList = document.getElementById("videos-list");
  const videosClose = document.getElementById("videos-close");
  const player = document.getElementById("player");
  const playerTitle = document.getElementById("player-title");
  const playerClose = document.getElementById("player-close");
  const playerBackdrop = document.getElementById("player-backdrop");
  const video = document.getElementById("player-video");
  const soundBtn = document.getElementById("sound-btn");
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
    bridges: [
      { color: "#2fa3a8", label: "to 4.54 Bya", pts: [[0.14, 0.5], [0.24, 0.47], [0.34, 0.44]] },
      { color: "#4cc46a", label: "to 3.8 Bya", pts: [[0.4, 0.4], [0.48, 0.37], [0.56, 0.34]] },
      { color: "#ffb347", label: "to 3.9 Mya", pts: [[0.68, 0.38], [0.78, 0.35], [0.87, 0.36]] },
      { color: "#9acd32", label: "to 11,500 ya", pts: [[0.9, 0.44], [0.88, 0.54], [0.84, 0.64]] },
      { color: "#e06bc8", label: "to 1500 CE", pts: [[0.64, 0.66], [0.52, 0.675], [0.395, 0.695]] },
    ],
    landmarks: [
      { event: "Galileo's telescope", pts: [[0.22, 0.66], [0.32, 0.66], [0.32, 0.77], [0.22, 0.77]] },
      { event: "Moon landing", pts: [[0.428, 0.69], [0.465, 0.69], [0.465, 0.87], [0.428, 0.87]] },
      { event: "World Wide Web", pts: [[0.36, 0.8], [0.45, 0.8], [0.45, 0.91], [0.36, 0.91]] },
    ],
    fx: {
      mist: [[0.1, 0.46], [0.16, 0.4], [0.18, 0.52]],
      lava: [0.38, 0.3],
      caldera: [0.48, 0.38],
      lavaFlow: [[0.42, 0.38], [0.44, 0.44], [0.42, 0.52]],
      fire: [0.92, 0.42],
      falls: [[0.58, 0.3], [0.64, 0.36]],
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
    bridges: [
      { color: "#2fa3a8", label: "to 4.54 Bya", pts: [[0.38, 0.19], [0.64, 0.24]], nudge: [0, 0.045] },
      { color: "#4cc46a", label: "to 3.8 Bya", pts: [[0.7, 0.3], [0.42, 0.39]], nudge: [0.02, 0.03] },
      { color: "#ffb347", label: "to 3.9 Mya", pts: [[0.36, 0.52], [0.56, 0.53]], nudge: [0, -0.04] },
      { color: "#9acd32", label: "to 11,500 ya", pts: [[0.64, 0.58], [0.46, 0.67]], nudge: [0.05, 0.01] },
      { color: "#e06bc8", label: "to 1500 CE", pts: [[0.28, 0.7], [0.37, 0.76]], nudge: [0.04, -0.02] },
    ],
    landmarks: [
      { event: "Galileo's telescope", pts: [[0.71, 0.8], [0.82, 0.8], [0.82, 0.87], [0.71, 0.87]] },
      { event: "Moon landing", pts: [[0.83, 0.77], [0.93, 0.77], [0.93, 0.9], [0.83, 0.9]] },
      { event: "World Wide Web", pts: [[0.7, 0.875], [0.85, 0.875], [0.85, 0.97], [0.7, 0.97]] },
    ],
    fx: {
      mist: [[0.16, 0.18], [0.26, 0.14], [0.22, 0.24]],
      lava: [0.64, 0.24],
      caldera: [0.76, 0.32],
      lavaFlow: [[0.7, 0.28], [0.74, 0.36], [0.72, 0.44]],
      fire: [0.74, 0.56],
      falls: [[0.14, 0.42], [0.12, 0.5]],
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
  let motes = [];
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
    if (fx.width !== pw || fx.height !== ph) {
      fx.width = pw;
      fx.height = ph;
      fx.style.width = "100%";
      fx.style.height = "100%";
      g = fx.getContext("2d", { alpha: true });
    }
    const useSharp = view === "overview" && zoomQ * dpr > 1.2 && pw > box.w * 1.15 && source.complete;
    if (useSharp) {
      lifts.querySelectorAll(".island-lift.hot").forEach((el) => el.classList.remove("hot"));
      const srcId = source.src || "";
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
    motes = [];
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
    for (const bridge of spec.bridges || []) {
      const count = phone ? 7 : 12;
      for (let i = 0; i < count; i++) motes.push({ bridge, u: i / count, speed: 0.045 + (i % 3) * 0.01 });
    }
  }
  function pointOn(pts, u) {
    if (pts.length === 1) return pts[0];
    const spans = [];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      spans.push(len);
      total += len;
    }
    const clamped = Math.min(1, Math.max(0, u));
    let d = clamped * total;
    for (let i = 0; i < spans.length; i++) {
      if (d <= spans[i] || i === spans.length - 1) {
        const t = spans[i] ? d / spans[i] : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      }
      d -= spans[i];
    }
    return pts[pts.length - 1];
  }
  function bridgeCurve(pts) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1e-6;
    let nx = -dy / len;
    let ny = dx / len;
    let bow = 0.14 * len;
    if (pts.length > 2) {
      const mid = pts[Math.floor(pts.length / 2)];
      const vx = mid[0] - (a[0] + b[0]) / 2;
      const vy = mid[1] - (a[1] + b[1]) / 2;
      if (vx * nx + vy * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      bow = Math.max(0.1 * len, Math.min(0.2 * len, Math.hypot(vx, vy) || bow));
    }
    nx = -nx;
    ny = -ny;
    return {
      a: a,
      b: b,
      c1: [a[0] + dx / 3 + nx * bow, a[1] + dy / 3 + ny * bow],
      c2: [a[0] + (2 * dx) / 3 + nx * bow, a[1] + (2 * dy) / 3 + ny * bow],
    };
  }
  function curveAt(pts, u) {
    const c = bridgeCurve(pts);
    const o = 1 - u;
    return [
      o * o * o * c.a[0] + 3 * o * o * u * c.c1[0] + 3 * o * u * u * c.c2[0] + u * u * u * c.b[0],
      o * o * o * c.a[1] + 3 * o * o * u * c.c1[1] + 3 * o * u * u * c.c2[1] + u * u * u * c.b[1],
    ];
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
        if (key === DETAIL_ERA || (hotName === key && poly.dataset.pointer !== "mouse")) enterEra(key);
        else focusIsland(key, false);
      } else {
        const idx = detailEvents.findIndex((e) => e.n === key);
        if (idx >= 0) selectDetail(idx, true);
      }
    });
    poly.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        poly.click();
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
    renderBridgePills();
  }
  function renderBridgePills() {
    labelLayer.querySelectorAll(".bridge-pill").forEach((el) => el.remove());
    (spec.bridges || []).forEach((bridge, index) => {
      const pill = document.createElement("div");
      pill.className = "bridge-pill";
      pill.dataset.index = String(index);
      pill.textContent = bridge.label;
      pill.style.borderColor = bridge.color;
      pill.style.color = bridge.color;
      labelLayer.appendChild(pill);
    });
  }
  function buildTimeScale() {
    let scale = document.getElementById("time-scale");
    if (scale) return;
    scale = document.createElement("div");
    scale.id = "time-scale";
    scale.innerHTML = "<p>Era lengths, log scale</p><div class=\"scale-bar\"></div>";
    const parts = [
      ["Cosmos", 9.97, "#5b6cff"],
      ["Earth", 8.87, "#2fa3a8"],
      ["Life", 9.58, "#4cc46a"],
      ["Hominid", 6.59, "#ffb347"],
      ["Early", 4.0, "#9acd32"],
      ["Modern", 2.7, "#e06bc8"],
    ];
    const total = parts.reduce((sum, part) => sum + part[1], 0);
    const bar = scale.querySelector(".scale-bar");
    for (const part of parts) {
      const seg = document.createElement("i");
      seg.style.width = (part[1] / total) * 100 + "%";
      seg.style.background = part[2];
      seg.title = part[0];
      bar.appendChild(seg);
    }
    plate.appendChild(scale);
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
    document.getElementById("teaser-enter").textContent = name === DETAIL_ERA ? "Enter era →" : "Enter era →";
    document.getElementById("teaser-enter").onclick = () => enterEra(name);
    document.getElementById("teaser-walk").onclick = () => open3D(name);
  }
  function hideTeaser() {
    teaser.hidden = true;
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
  function renderEraBar() {
    bar.className = "bar eras";
    bar.setAttribute("aria-label", "Eras");
    bar.replaceChildren();
    DT.eras.forEach((row, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "era-btn";
      btn.innerHTML = "<i></i><span></span>";
      btn.querySelector("i").style.background = row[2];
      btn.querySelector("span").textContent = eraLabel(row[0]);
      btn.setAttribute("aria-label", "Open " + eraLabel(row[0]));
      if (row[0] === hereEra) btn.setAttribute("aria-current", "true");
      btn.addEventListener("click", () => enterEra(row[0]));
      bar.appendChild(btn);
    });
  }
  function chromeOverview() {
    document.body.classList.add("plate-mode");
    document.body.classList.remove("view-3d");
    backBtn.hidden = true;
    eraTitle.hidden = true;
    prevBtn.hidden = true;
    nextBtn.hidden = true;
    walkBtn.hidden = true;
    card.hidden = true;
    herePin.hidden = false;
    labelLayer.hidden = false;
    const scale = document.getElementById("time-scale");
    if (scale) scale.hidden = false;
    hint.textContent = phone ? "Tap an island to preview it." : "Hover an island. Drag to look across the painting. Scroll to zoom.";
    renderEraBar();
  }
  function chromeDetail() {
    document.body.classList.add("plate-mode");
    backBtn.hidden = false;
    eraTitle.hidden = false;
    eraTitle.textContent = eraLabel(DETAIL_ERA).toUpperCase();
    eraTitle.style.color = eraColor(DETAIL_ERA);
    prevBtn.hidden = false;
    nextBtn.hidden = false;
    walkBtn.hidden = false;
    hideTeaser();
    herePin.hidden = true;
    const scale = document.getElementById("time-scale");
    if (scale) scale.hidden = true;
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
    hideTeaser();
    applyHotVisual();
    if (name !== DETAIL_ERA) window.__ARCH_ENTER__ = name;
    const threePromise = name === DETAIL_ERA ? null : import("./main.js");
    const pts = (spec.islands && spec.islands[name]) || null;
    const box = pts ? bbox(pts) : { cx: 0.5, cy: 0.5 };
    pose = "zoom";
    setZoomGoal(box.cx, box.cy, reduced ? 1.2 : 2.05);
    await waitPose(reduced ? 280 : 1100);
    scene.style.opacity = "0";
    await wait(reduced ? 80 : 380);
    try {
      if (name === DETAIL_ERA) await openDetail();
      else {
        if (threePromise) await threePromise;
        await window.ARCH.ready;
        if (window.ARCH.wake) window.ARCH.wake();
        window.ARCH.enterEra(name);
        plate.hidden = true;
        running = false;
        cancelAnimationFrame(raf);
      }
    } finally {
      scene.style.opacity = "1";
      busy = false;
    }
  }

  async function openDetail() {
    view = "detail";
    plateKey = "civ";
    plate.hidden = false;
    document.body.classList.add("plate-mode");
    detailEvents = eraEvents(DETAIL_ERA);
    await useSpec(CIV, "detail");
    chromeDetail();
    pose = "hold";
    goal.x = cam.x = 0;
    goal.y = cam.y = 0;
    goal.s = cam.s = 1.02;
    goal.ox = cam.ox = 0.5;
    goal.oy = cam.oy = 0.5;
    delete goal._base;
    const opening = Math.max(0, detailEvents.findIndex((e) => e.n === "Göbekli Tepe"));
    selectDetail(opening, false);
    applyCam();
    if (!running) start();
    if (!(history.state && history.state.archipelago === "detail")) {
      history.pushState({ archipelago: "detail" }, "");
    }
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
    running = false;
    cancelAnimationFrame(raf);
  }

  function showOverview() {
    view = "overview";
    pose = "idle";
    hotName = null;
    hideTeaser();
    plate.hidden = false;
    document.body.classList.add("plate-mode");
    document.body.classList.remove("view-3d");
    const next = plateForViewport();
    plateKey = next === TALL ? "tall" : "wide";
    useSpec(next, "overview").then(() => {
      chromeOverview();
      layoutScene();
      pose = "idle";
      userZoom = 1;
      cam.x = goal.x = 0;
      cam.y = goal.y = 0;
      cam.s = goal.s = 1.03;
      cam.ox = goal.ox = 0.5;
      cam.oy = goal.oy = 0.5;
      delete goal._base;
      applyCam();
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

  function drawBridges(g, time, px, py) {
    const ch = fx.clientHeight || 1;
    const steps = 40;
    for (const bridge of spec.bridges || []) {
      const samples = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const p = curveAt(bridge.pts, u);
        const x = px(p[0]);
        const y = py(p[1]);
        const scale = 0.45 + 0.85 * Math.max(0, Math.min(1, y / ch));
        const deck = (phone ? 4.8 : 6) * scale;
        const beam = deck * 0.5;
        const gap = deck * 1.55;
        const end = Math.min(u, 1 - u);
        const rampT = end < 0.18 ? 1 - end / 0.18 : 0;
        const ramp = rampT * rampT * (3 - 2 * rampT) * deck * 0.7;
        samples.push({ x, y, u, scale, deck, beam, gap, lift: gap + beam + ramp });
      }
      let normals = samples.map((p, i) => {
        const a = samples[Math.max(0, i - 1)];
        const b = samples[Math.min(samples.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        return [-dy / len, dx / len];
      });
      if (normals.reduce((sum, n) => sum + n[1], 0) < 0) normals = normals.map((n) => [-n[0], -n[1]]);
      const deckTop = (dist) => samples.map((p, i) => [
        p.x + normals[i][0] * dist,
        p.y - p.lift + normals[i][1] * dist,
      ]);
      const ribbon = (edgeA, edgeB, color, alpha) => {
        if (edgeA.length < 2) return;
        g.save();
        g.globalAlpha = alpha;
        g.fillStyle = color;
        g.beginPath();
        edgeA.forEach((pt, i) => (i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])));
        for (let i = edgeB.length - 1; i >= 0; i--) g.lineTo(edgeB[i][0], edgeB[i][1]);
        g.closePath();
        g.fill();
        g.restore();
      };
      const trace = (pts, width, color, alpha) => {
        if (pts.length < 2) return;
        g.save();
        g.globalAlpha = alpha;
        g.strokeStyle = color;
        g.lineWidth = width;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.beginPath();
        pts.forEach((pt, i) => (i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])));
        g.stroke();
        g.restore();
      };
      const spanIdx = samples.map((p, i) => (i ? Math.hypot(p.x - samples[i - 1].x, p.y - samples[i - 1].y) : 0));
      const inSpan = (i) => samples[i].u > 0.08 && samples[i].u < 0.92;
      const far = [];
      const near = [];
      const sole = [];
      const shadowA = [];
      const shadowB = [];
      samples.forEach((p, i) => {
        if (!inSpan(i)) return;
        const n = normals[i];
        const half = p.deck * 0.5;
        far.push([p.x - n[0] * half, p.y - p.lift - n[1] * half]);
        near.push([p.x + n[0] * half, p.y - p.lift + n[1] * half]);
        sole.push([p.x + n[0] * half, p.y - p.lift + p.beam + n[1] * half]);
        shadowA.push([p.x - n[0] * half + 2 * p.scale, p.y + 3]);
        shadowB.push([p.x + n[0] * (half + p.beam) + 3 * p.scale, p.y + 5]);
      });
      ribbon(shadowA, shadowB, "rgba(18, 28, 40, 0.28)", 0.85);

      let walked = 0;
      let sincePier = 1000;
      samples.forEach((p, i) => {
        if (i) walked += spanIdx[i];
        if (p.u < 0.2 || p.u > 0.8) return;
        sincePier += i ? spanIdx[i] : 0;
        if (sincePier < p.deck * 4) return;
        sincePier = 0;
        const n = normals[i];
        const beamY = p.y - p.lift + p.beam;
        const drop = Math.max(3, p.y - beamY);
        const hw = Math.max(1.3, (phone ? 1.15 : 1.45) * p.scale);
        [-0.34, 0.34].forEach((side) => {
          const x = p.x + n[0] * p.deck * side;
          g.fillStyle = "#2b2420";
          g.fillRect(x - hw, beamY, hw * 2, drop);
          g.fillStyle = "rgba(20, 16, 14, 0.35)";
          g.fillRect(x - hw * 0.7, p.y + 1, hw * 1.4, phone ? 4 : 5);
        });
      });

      ribbon(near, sole, "#3e2c20", 1);
      ribbon(far, near, "#b8956a", 1);
      g.save();
      g.strokeStyle = "rgba(110, 74, 42, 0.28)";
      g.lineWidth = 1;
      let plank = 0;
      for (let i = 1; i < samples.length; i++) {
        if (!inSpan(i)) continue;
        plank += spanIdx[i];
        if (plank < Math.max(3, samples[i].deck * 0.7)) continue;
        plank = 0;
        const n = normals[i];
        const half = samples[i].deck * 0.5;
        const top = samples[i].y - samples[i].lift;
        g.beginPath();
        g.moveTo(samples[i].x - n[0] * half, top - n[1] * half);
        g.lineTo(samples[i].x + n[0] * half, top + n[1] * half);
        g.stroke();
      }
      g.restore();
      trace(near, 1, "#6a4a30", 0.7);

      const lamps = [];
      const rail = [];
      let sinceLamp = 1000;
      g.save();
      g.strokeStyle = "#3a2a1e";
      g.lineWidth = 1;
      samples.forEach((p, i) => {
        if (!inSpan(i)) return;
        sinceLamp += i ? spanIdx[i] : 0;
        if (sinceLamp < p.deck * 2.4) return;
        sinceLamp = 0;
        const n = normals[i];
        const top = p.y - p.lift;
        const rise = (phone ? 3.4 : 4.2) * p.scale;
        const foot = [p.x - n[0] * p.deck * 0.5, top - n[1] * p.deck * 0.5];
        const head = [foot[0], foot[1] - rise];
        g.beginPath();
        g.moveTo(foot[0], foot[1]);
        g.lineTo(head[0], head[1]);
        g.stroke();
        rail.push(head);
        lamps.push({ x: head[0], y: head[1], water: p.y, scale: p.scale });
      });
      g.restore();
      trace(rail, 1, "#3a2a1e", 0.95);
      const flicker = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(time * 1.2));
      lamps.forEach((lamp) => {
        const glow = (phone ? 2.6 : 3.2) * lamp.scale;
        const halo = g.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, glow);
        halo.addColorStop(0, "rgba(255, 226, 176, " + (0.95 * flicker) + ")");
        halo.addColorStop(0.45, "rgba(255, 186, 96, " + (0.28 * flicker) + ")");
        halo.addColorStop(1, "rgba(255, 170, 70, 0)");
        g.fillStyle = halo;
        g.beginPath();
        g.arc(lamp.x, lamp.y, glow, 0, 6.28);
        g.fill();
        g.fillStyle = "#ffe2b0";
        g.beginPath();
        g.arc(lamp.x, lamp.y, 0.7, 0, 6.28);
        g.fill();
        const streak = (phone ? 14 : 18) * lamp.scale;
        const grd = g.createLinearGradient(lamp.x, lamp.water, lamp.x, lamp.water + streak);
        grd.addColorStop(0, "rgba(255, 196, 120, 0.42)");
        grd.addColorStop(1, "rgba(255, 180, 80, 0)");
        g.strokeStyle = grd;
        g.lineWidth = 1.15;
        g.beginPath();
        g.moveTo(lamp.x, lamp.water + 1);
        g.lineTo(lamp.x, lamp.water + streak);
        g.stroke();
      });

      [0.08, 0.92].forEach((at) => {
        let i = 0;
        samples.forEach((s, idx) => {
          if (Math.abs(s.u - at) < Math.abs(samples[i].u - at)) i = idx;
        });
        const end = at > 0.5;
        const p = samples[i];
        const shore = samples[end ? steps : 0];
        const len = Math.hypot(shore.x - p.x, shore.y - p.y) || 1;
        const ux = (shore.x - p.x) / len;
        const uy = (shore.y - p.y) / len;
        const n = normals[i];
        const top = p.y - p.lift;
        const half = p.deck * 0.72;
        const reach = len + 2 * p.scale;
        g.save();
        g.fillStyle = "#8f8880";
        g.beginPath();
        g.moveTo(p.x - n[0] * half, top - n[1] * half);
        g.lineTo(p.x + n[0] * half, top + n[1] * half);
        g.lineTo(p.x + ux * reach * 0.55 + n[0] * half * 1.15, top + uy * reach * 0.55 + n[1] * half * 1.15 - p.deck * 0.25);
        g.lineTo(p.x + ux * reach * 0.55 - n[0] * half * 1.15, top + uy * reach * 0.55 - n[1] * half * 1.15 - p.deck * 0.25);
        g.closePath();
        g.fill();
        g.fillStyle = "#6f6a64";
        g.beginPath();
        const x2 = p.x + ux * reach * 0.55;
        const y2 = top + uy * reach * 0.55 - p.deck * 0.25;
        g.moveTo(x2 - n[0] * half * 1.1, y2 - n[1] * half * 1.1);
        g.lineTo(x2 + n[0] * half * 1.1, y2 + n[1] * half * 1.1);
        g.lineTo(x2 + ux * reach * 0.55 + n[0] * half * 1.25, y2 + uy * reach * 0.55 + n[1] * half * 1.25 - p.deck * 0.2);
        g.lineTo(x2 + ux * reach * 0.55 - n[0] * half * 1.25, y2 + uy * reach * 0.55 - n[1] * half * 1.25 - p.deck * 0.2);
        g.closePath();
        g.fill();
        g.restore();
        const lx = p.x - n[0] * p.deck * 0.5 + ux * reach * 0.35;
        const ly = top - n[1] * p.deck * 0.5 - (phone ? 3.4 : 4.2) * p.scale + uy * reach * 0.2;
        const glow = (phone ? 2.4 : 3) * p.scale;
        const halo = g.createRadialGradient(lx, ly, 0, lx, ly, glow);
        halo.addColorStop(0, "rgba(255, 226, 176, 0.9)");
        halo.addColorStop(1, "rgba(255, 180, 80, 0)");
        g.fillStyle = halo;
        g.beginPath();
        g.arc(lx, ly, glow, 0, 6.28);
        g.fill();
        g.fillStyle = "#ffe2b0";
        g.beginPath();
        g.arc(lx, ly, 0.7, 0, 6.28);
        g.fill();
      });
    }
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
      drawBridges(g, time, px, py);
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
      const half = lab.offsetWidth / 2 + 8;
      const x = userZoom > 1.2 ? p.x : Math.max(half, Math.min(plate.clientWidth - half, p.x));
      const y = userZoom > 1.2 ? p.y : Math.max(58, Math.min(plate.clientHeight - 96, p.y));
      lab.style.transform = "translate(-50%, -100%) translate(" + x + "px," + y + "px)";
    });
    labelLayer.querySelectorAll(".bridge-pill").forEach((pill) => {
      pill.hidden = view !== "overview";
      if (pill.hidden) return;
      const bridge = spec.bridges[Number(pill.dataset.index)];
      if (!bridge) return;
      const at = curveAt(bridge.pts, 0.5);
      const mid = bridge.nudge ? [at[0] + bridge.nudge[0], at[1] + bridge.nudge[1]] : at;
      const p = imageToScreen(mid[0], mid[1]);
      pill.style.transform = "translate(-50%, -140%) translate(" + p.x + "px," + p.y + "px)";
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
          const inEra = eraEvents(era);
          if (document.body.classList.contains("view-3d") && window.ARCH) {
            window.ARCH.goto(event.n);
            return;
          }
          if (era === DETAIL_ERA && view === "detail") {
            const idx = inEra.findIndex((e) => e.n === event.n);
            if (idx >= 0) selectDetail(idx, true);
            if (DT.VIDEOS[event.n]) openPlateVideo(event);
            return;
          }
          enterEra(era).then(() => {
            if (era === DETAIL_ERA) {
              const idx = eraEvents(era).findIndex((e) => e.n === event.n);
              if (idx >= 0) selectDetail(idx, true);
            }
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
  if (soundBtn) {
    soundBtn.addEventListener("click", () => {
      if (window.ARCH && window.ARCH.toggleSound) window.ARCH.toggleSound();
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
    if (view === "detail" && !(history.state && history.state.archipelago === "detail")) leaveDetail();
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
  walkBtn.addEventListener("click", () => {
    const name = view === "detail" ? DETAIL_ERA : hotName || hereEra;
    open3D(name);
  });
  addEventListener("keydown", (event) => {
    if (!document.body.classList.contains("plate-mode")) return;
    if (event.key === "Escape") {
      if (!player.hidden) closePlateVideo();
      else if (!videosPanel.hidden) {
        videosPanel.hidden = true;
        videosBtn.setAttribute("aria-expanded", "false");
      } else if (view === "detail") PlateMap.back();
      else if (view === "overview" && !card.hidden) {
        card.hidden = true;
        hotName = null;
        applyHotVisual();
      } else if (view === "overview" && !teaser.hidden) {
        hideTeaser();
        hotName = null;
        applyHotVisual();
      }
      return;
    }
    if (view !== "detail" || !player.hidden) return;
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
  });
  addEventListener("resize", () => {
    if (!document.body.classList.contains("plate-mode")) return;
    const want = plateForViewport();
    if (view === "overview" && want !== spec) {
      useSpec(want, "overview").then(layoutScene);
    } else layoutScene();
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
        if (history.state && history.state.archipelago === "detail") {
          history.back();
          return;
        }
        leaveDetail();
      }
    },
    auditDetail() {
      return openDetail().then(() => {
        const errors = [];
        const events = eraEvents(DETAIL_ERA);
        if (view !== "detail") errors.push("Detail view did not open");
        if (plate.hidden) errors.push("Detail plate is hidden");
        if (backBtn.hidden) errors.push("Back to map is hidden in the detail view");
        if (!img.src.includes("early-civ")) errors.push("Detail view is not the Early Civilizations plate");
        if (detailEvents.length !== events.length) errors.push("Detail lists " + detailEvents.length + " of " + events.length + " Early Civilizations events");
        const pins = [...labelLayer.querySelectorAll(".era-pin")].map((pin) => pin.dataset.event);
        for (const event of events) {
          if (!pins.includes(event.n)) errors.push("Detail marker missing for " + event.n);
        }
        const labels = [...bar.querySelectorAll(".dot")].map((btn) => btn.getAttribute("aria-label") || "");
        for (const event of events) {
          if (!labels.some((label) => label.includes(event.n))) errors.push("Detail timeline missing " + event.n);
        }
        if (card.hidden || cardName.textContent !== detailEvents[detailIndex].n) errors.push("Detail card is not showing the selected event");
        return errors;
      });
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
    buildTimeScale();
    showOverview();
  } else {
    buildTimeScale();
    loading.hidden = true;
  }
  img.addEventListener("load", () => {
    loading.hidden = true;
  });
})();
