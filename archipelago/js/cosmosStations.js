/* Cosmos island station models.
   Lightweight geometric placeholders stay on the markers until the traveler
   enters Cosmos (or steps onto a bridge leading to it). Then NASA-textured
   landmarks replace those placeholders. Each station is large enough to read
   from the walk view, seated on its own pedestal, and kept inside a bound
   that still leaves open ground between neighbors. */
import * as THREE from "three";

const TEX = {
  sun: new URL("../textures/cosmos/sun_surface.webp", import.meta.url).href,
  sunDisk: new URL("../textures/cosmos/sun_disk.webp", import.meta.url).href,
  corona: new URL("../textures/cosmos/sun_corona.webp", import.meta.url).href,
  crab: new URL("../textures/cosmos/crab_nebula.webp", import.meta.url).href,
  pillars: new URL("../textures/cosmos/pillars.webp", import.meta.url).href,
  pillarsHubble: new URL("../textures/cosmos/pillars_hubble.webp", import.meta.url).href,
  carina: new URL("../textures/cosmos/carina.webp", import.meta.url).href,
  orion: new URL("../textures/cosmos/orion.webp", import.meta.url).href,
  andromeda: new URL("../textures/cosmos/andromeda.webp", import.meta.url).href,
  milkyWay: new URL("../textures/cosmos/milky_way.webp", import.meta.url).href,
};

const BASE_Y = 1.12; // builder height; mount() then seats the finished landmark on the pedestal
const PEDESTAL_TOP = 0.38; // marker-local top of the station pedestal
const TARGET_R = 1.78; // marker-local core radius after fit
const MAX_R = 2.45; // loose bound; arms, corona, and wisps may extend past the core
const MAX_H = 5.1; // tall nebulae can rise above the pedestal without filling the walk view
const GLOW_MAX = 1.7;
// Big Bang is the opening Cosmos landmark, so it is fitted larger than the other eight stations.
const BIG_BANG_GROW = 1.52;
const phone = typeof matchMedia === "function" && (matchMedia("(pointer: coarse)").matches || innerWidth < 900);

const pending = [];
const live = [];
let started = false;
let loaded = false;
let textures = {};
let starSprite = null;
let dustSprite = null;
let burstSprite = null;
let hazeSprite = null;

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeStarSprite() {
  if (starSprite) return starSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.18, "rgba(255,244,220,0.82)");
  grd.addColorStop(0.42, "rgba(180,210,255,0.18)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  starSprite = new THREE.CanvasTexture(c);
  starSprite.colorSpace = THREE.SRGBColorSpace;
  return starSprite;
}

function glowSprite(color, scale, opacity, maxScale) {
  const mat = new THREE.SpriteMaterial({
    map: makeStarSprite(),
    color,
    transparent: true,
    opacity: opacity == null ? 0.62 : opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(Math.min(scale, maxScale == null ? GLOW_MAX : maxScale));
  s.renderOrder = 3;
  s.userData.noFootprint = true;
  s.userData.boundIgnore = true;
  return s;
}

function points(count, builder, size, opacity) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) builder(i, pos, col, color, i / count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: size,
    map: makeStarSprite(),
    vertexColors: true,
    transparent: true,
    opacity: opacity == null ? 0.95 : opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    fog: false,
    toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = 2;
  pts.userData.noFootprint = true;
  return pts;
}

function makeSpiralTexture(coreHex, armHex, dustHex, arms) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  const img = g.createImageData(256, 256);
  const core = new THREE.Color(coreHex);
  const arm = new THREE.Color(armHex);
  const dust = new THREE.Color(dustHex);
  const nArms = arms || 2;
  const wrap = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const nx = (x + 0.5) / 128 - 1;
      const ny = (y + 0.5) / 128 - 1;
      const r = Math.hypot(nx, ny);
      const i = (y * 256 + x) * 4;
      if (r > 0.98) continue;
      const theta = Math.atan2(ny, nx);
      const fade = Math.max(0, Math.min(1, (0.98 - r) / 0.16));
      const bulge = Math.exp(-r * r * 14);
      let armAmt = 0;
      let laneAmt = 0;
      for (let k = 0; k < nArms; k++) {
        const armAngle = Math.log(r + 0.08) * 3.55 + (k * Math.PI * 2) / nArms;
        const d = wrap(theta - armAngle);
        const width = 0.18 + r * 0.14;
        armAmt = Math.max(armAmt, Math.exp(-(d * d) / (2 * width * width)));
        const laneD = wrap(theta - armAngle - 0.26);
        laneAmt = Math.max(laneAmt, Math.exp(-(laneD * laneD) / (2 * 0.07 * 0.07)));
      }
      const mixed = dust.clone();
      mixed.lerp(arm, Math.min(1, 0.12 + armAmt * 1.05));
      mixed.lerp(core, bulge);
      if (laneAmt > 0.35 && r > 0.14 && bulge < 0.45) mixed.lerp(dust, laneAmt * 0.72);
      const sparkle = ((x * 73 + y * 149) % 97) / 97;
      const bright = 0.42 + armAmt * 1.15 + bulge * 1.15 + (armAmt > 0.45 && sparkle > 0.9 ? 0.4 : 0);
      img.data[i] = Math.min(255, mixed.r * 255 * bright);
      img.data[i + 1] = Math.min(255, mixed.g * 255 * bright);
      img.data[i + 2] = Math.min(255, mixed.b * 255 * bright);
      img.data[i + 3] = Math.round(fade * (0.18 + armAmt * 0.72 + bulge * 0.55) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDustTexture() {
  if (dustSprite) return dustSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const nx = (x + 0.5) / 128 - 1;
      const ny = (y + 0.5) / 128 - 1;
      const r = Math.hypot(nx, ny);
      const i = (y * 256 + x) * 4;
      if (r < 0.38 || r > 0.98) continue;
      const band = 0.5 + 0.5 * Math.sin(r * 46 + Math.sin(nx * 9) * 1.8);
      const fine = 0.5 + 0.5 * Math.sin(r * 91 + ny * 7);
      const lane = 0.5 + 0.5 * Math.sin(r * 23 + Math.cos(nx * 5) * 1.2);
      const gap = lane > 0.78 ? 0.22 : 1;
      const n = ((x * 47 + y * 91) % 53) / 53;
      const fade = Math.min(1, (r - 0.36) / 0.08) * Math.min(1, (0.99 - r) / 0.14);
      const warm = 0.42 + band * 0.34 + fine * 0.14 + n * 0.1;
      img.data[i] = Math.round(228 * warm);
      img.data[i + 1] = Math.round(168 * warm);
      img.data[i + 2] = Math.round(92 * warm);
      img.data[i + 3] = Math.round(fade * gap * (0.28 + band * 0.52 + fine * 0.16) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  dustSprite = new THREE.CanvasTexture(c);
  dustSprite.colorSpace = THREE.SRGBColorSpace;
  return dustSprite;
}

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 5; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function makeBurstTexture() {
  if (burstSprite) return burstSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const img = g.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const nx = (x + 0.5) / 256 - 1;
      const ny = (y + 0.5) / 256 - 1;
      const r = Math.hypot(nx, ny);
      const i = (y * 512 + x) * 4;
      if (r > 1) continue;
      const ang = Math.atan2(ny, nx);
      const turb = fbm(nx * 3.4 + 2.2, ny * 3.4 - 1.4);
      const fine = fbm(nx * 8.5 - 1.1, ny * 8.5 + 0.7);
      const fil = Math.pow(Math.abs(Math.sin(ang * 7.0 + turb * 6.2)), 1.8);
      const edge = 0.42 + turb * 0.28 + fine * 0.12 + fil * 0.1;
      if (r > edge) continue;
      const core = Math.exp(-r * r * 18.0);
      const body = Math.exp(-r * r * 3.4) * (0.28 + turb * 0.7 + fine * 0.25);
      const shock = Math.exp(-Math.pow((r - 0.34 - turb * 0.08) * 9.5, 2)) * 0.48;
      const fade = Math.max(0, (edge - r) / 0.26);
      const heat = Math.min(1, core * 0.72 + body * 0.85 + shock + fil * body * 0.4);
      const warm = Math.min(1, core * 0.95 + body * 0.78 + shock * 0.55);
      img.data[i] = Math.min(255, Math.round(255 * Math.min(1, 0.42 + warm * 0.58)));
      img.data[i + 1] = Math.min(255, Math.round(255 * Math.min(1, core * 0.72 + body * 0.42 + shock * 0.22 + fine * 0.08)));
      img.data[i + 2] = Math.min(255, Math.round(255 * Math.min(1, core * 0.55 + body * 0.22 + shock * 0.48 + (1 - r) * 0.08)));
      img.data[i + 3] = Math.round(Math.min(1, heat) * Math.min(1, fade) * 235);
    }
  }
  g.putImageData(img, 0, 0);
  burstSprite = new THREE.CanvasTexture(c);
  burstSprite.colorSpace = THREE.SRGBColorSpace;
  return burstSprite;
}

const opaqueCache = new WeakMap();

function opaqueBounds(map) {
  if (!map || !map.image) return null;
  if (opaqueCache.has(map)) return opaqueCache.get(map);
  const img = map.image;
  const w = img.width;
  const h = img.height;
  if (!w || !h) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  try {
    g.drawImage(img, 0, 0);
  } catch (err) {
    return null;
  }
  const data = g.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 28) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const bounds = maxX < 0 ? null : {
    left: minX / w,
    right: (maxX + 1) / w,
    top: minY / h,
    bottom: (maxY + 1) / h,
  };
  opaqueCache.set(map, bounds);
  return bounds;
}

function spriteOpaque(sprite) {
  const b = opaqueBounds(sprite.material && sprite.material.map);
  const sx = sprite.scale.x;
  const sy = sprite.scale.y;
  if (!b) return { halfW: sx * 0.5, top: sy * 0.5, bottom: -sy * 0.5 };
  return {
    halfW: sx * Math.max(0.5 - b.left, b.right - 0.5, 0.08),
    top: sy * (0.5 - b.top),
    bottom: sy * (0.5 - b.bottom),
  };
}

function makeHazeTexture() {
  if (hazeSprite) return hazeSprite;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const nx = (x + 0.5) / 128 - 1;
      const ny = (y + 0.5) / 128 - 1;
      const r = Math.hypot(nx, ny);
      const i = (y * 256 + x) * 4;
      if (r > 0.92) continue;
      const n = fbm(nx * 2.8 + 1.4, ny * 2.8 - 0.6);
      const n2 = fbm(nx * 5.5 - 2.2, ny * 5.5 + 1.1);
      const cloud = Math.max(0, n * 0.75 + n2 * 0.45 - 0.28);
      const body = Math.exp(-r * r * 2.4) * cloud;
      const fade = Math.max(0, (0.92 - r) / 0.38);
      img.data[i] = Math.round(168 + n * 40);
      img.data[i + 1] = Math.round(120 + n2 * 30);
      img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(Math.min(1, body * 1.35) * Math.min(1, fade) * 220);
    }
  }
  g.putImageData(img, 0, 0);
  hazeSprite = new THREE.CanvasTexture(c);
  hazeSprite.colorSpace = THREE.SRGBColorSpace;
  return hazeSprite;
}

function cropOpaque(canvas, pad) {
  const g = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  const data = g.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 10) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX) return canvas;
  const p = pad == null ? 6 : pad;
  minX = Math.max(0, minX - p);
  minY = Math.max(0, minY - p);
  maxX = Math.min(w - 1, maxX + p);
  maxY = Math.min(h - 1, maxY + p);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  if (cw >= w - 2 && ch >= h - 2) return canvas;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d").drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
  return out;
}

function withLumaAlpha(tex, opts) {
  if (!tex || !tex.image) return tex;
  const cfg = typeof opts === "number" ? { cut: opts } : opts || {};
  const img = tex.image;
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  const d = data.data;
  const t = cfg.cut == null ? 16 : cfg.cut;
  const boost = cfg.boost == null ? 1.55 : cfg.boost;
  const fade = cfg.fade == null ? 0 : cfg.fade;
  const rectFade = cfg.rectFade == null ? 0 : cfg.rectFade;
  const ellipse = cfg.ellipse || null;
  const w = c.width;
  const h = c.height;
  const keepAlpha = !!cfg.keepAlpha;
  const key = cfg.key || "";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const srcA = d[i + 3];
      const luma = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      d[i] = Math.min(255, Math.round(d[i] * boost));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] * boost));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] * boost));
      let alpha = luma < t ? 0 : Math.min(255, Math.round((luma - t) * 2.35));
      if (keepAlpha) alpha = srcA < 8 ? 0 : Math.min(255, Math.round(srcA * (cfg.alphaBoost || 1.15)));
      if (key === "pillars") {
        const warm = d[i] - d[i + 2];
        const glow = Math.max(0, luma - 48) / 70;
        const dust = Math.max(0, warm - 4) / 36;
        const body = Math.max(glow, dust, luma > 118 ? 1 : 0);
        alpha = Math.round(Math.min(1, body * 1.15) * 255);
      }
      if (fade > 0) {
        const nx = ((x + 0.5) / w) * 2 - 1;
        const ny = ((y + 0.5) / h) * 2 - 1;
        const e = Math.hypot(nx, ny);
        const edge = 1 - fade;
        if (e >= 1) alpha = 0;
        else if (e > edge) alpha = Math.round(alpha * (1 - (e - edge) / fade));
      }
      if (rectFade > 0) {
        const fx = Math.min(x, w - 1 - x) / (w * rectFade);
        const fy = Math.min(y, h - 1 - y) / (h * rectFade);
        alpha = Math.round(alpha * Math.max(0, Math.min(1, Math.min(fx, fy))));
      }
      if (ellipse) {
        const cx = (ellipse.cx == null ? 0.5 : ellipse.cx) * w;
        const cy = (ellipse.cy == null ? 0.5 : ellipse.cy) * h;
        const ang = ellipse.angle || 0;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const dx = x - cx;
        const dy = y - cy;
        const u = (dx * ca + dy * sa) / (ellipse.rx * w);
        const v = (-dx * sa + dy * ca) / (ellipse.ry * h);
        const e = Math.hypot(u, v);
        if (e >= 1) alpha = 0;
        else if (e > 0.72) alpha = Math.round(alpha * (1 - (e - 0.72) / 0.28));
      }
      d[i + 3] = alpha;
    }
  }
  g.putImageData(data, 0, 0);
  const cropped = cfg.crop === false ? c : cropOpaque(c, cfg.pad);
  const out = new THREE.CanvasTexture(cropped);
  out.colorSpace = THREE.SRGBColorSpace;
  out.anisotropy = 4;
  return out;
}

function addTex(map, opts) {
  const mat = new THREE.MeshBasicMaterial(Object.assign({
    map,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  }, opts || {}));
  return mat;
}

function photoSprite(map, width, height, opacity) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map,
    transparent: true,
    opacity: opacity == null ? 0.98 : opacity,
    depthWrite: false,
    blending: THREE.NormalBlending,
    fog: false,
    toneMapped: false,
    alphaTest: 0.02,
  }));
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 4;
  sprite.userData.noFootprint = true;
  return sprite;
}

function photoCard(map, width, opacity) {
  const img = map && map.image;
  const aspect = img && img.width ? img.height / img.width : 1;
  return photoSprite(map, width, width * aspect, opacity);
}

function galaxyFace(map, width, opacity, color) {
  const sprite = photoCard(map, width, opacity);
  sprite.material.alphaTest = 0.04;
  sprite.material.blending = THREE.NormalBlending;
  if (color) sprite.material.color = new THREE.Color(color);
  return sprite;
}

function clearDarkFringe(tex) {
  if (!tex || !tex.image) return tex;
  const img = tex.image;
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  const d = data.data;
  const w = c.width;
  const h = c.height;
  const solid = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) solid[p] = d[i + 3] > 48 ? 1 : 0;
  const interior = new Uint8Array(w * h);
  const rad = 3;
  for (let y = rad; y < h - rad; y++) {
    for (let x = rad; x < w - rad; x++) {
      let keep = 1;
      for (let oy = -rad; oy <= rad && keep; oy++) {
        for (let ox = -rad; ox <= rad; ox++) {
          if (!solid[(y + oy) * w + (x + ox)]) { keep = 0; break; }
        }
      }
      interior[y * w + x] = keep;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (interior[p]) continue;
      const luma = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      const fade = Math.max(0, Math.min(1, (luma - 10) / 34));
      d[i + 3] = Math.round(d[i + 3] * fade);
      if (d[i + 3] < 10) {
        d[i] = 0;
        d[i + 1] = 0;
        d[i + 2] = 0;
        d[i + 3] = 0;
      }
    }
  }
  g.putImageData(data, 0, 0);
  const out = new THREE.CanvasTexture(c);
  out.colorSpace = THREE.SRGBColorSpace;
  out.anisotropy = 4;
  return out;
}

function hidePlaceholder(marker) {
  const visual = marker.children.find((c) => c.userData && c.userData.placeholderVisual);
  if (!visual) return;
  visual.visible = false;
  visual.traverse((o) => {
    o.visible = false;
  });
}

function measureRadius(group) {
  group.updateMatrixWorld(true);
  let r = 0;
  const v = new THREE.Vector3();
  group.traverse((o) => {
    if (o.userData && o.userData.boundIgnore) return;
    if (o.isSprite) {
      o.getWorldPosition(v);
      group.worldToLocal(v);
      // Sprites face the camera, so ground clearance follows visible width, not the transparent card.
      const half = spriteOpaque(o).halfW;
      r = Math.max(r, Math.hypot(v.x, v.z) + half);
      return;
    }
    const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pos) return;
    const pad = o.isPoints && o.material && o.material.size ? o.material.size * 0.5 : 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      o.localToWorld(v);
      group.worldToLocal(v);
      r = Math.max(r, Math.hypot(v.x, v.z) + pad);
    }
  });
  return r;
}

function measureYRange(group) {
  group.updateMatrixWorld(true);
  let minY = Infinity;
  let maxY = -Infinity;
  const v = new THREE.Vector3();
  group.traverse((o) => {
    if (o.userData && (o.userData.boundIgnore || o.userData.seatIgnore)) return;
    if (o.isSprite) {
      o.getWorldPosition(v);
      group.worldToLocal(v);
      const ext = spriteOpaque(o);
      minY = Math.min(minY, v.y + ext.bottom);
      maxY = Math.max(maxY, v.y + ext.top);
      return;
    }
    const pos = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    if (!pos) return;
    const pad = o.isPoints && o.material && o.material.size ? o.material.size * 0.5 : 0;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      o.localToWorld(v);
      group.worldToLocal(v);
      minY = Math.min(minY, v.y - pad);
      maxY = Math.max(maxY, v.y + pad);
    }
  });
  return { minY, maxY };
}

function fitGroup(group) {
  const r = measureRadius(group);
  const span = measureYRange(group);
  const h = span.maxY - span.minY;
  if (!(r > 0.04)) return;
  const targetR = group.userData.fitTargetR || TARGET_R;
  const maxR = group.userData.fitMaxR || MAX_R;
  const maxH = group.userData.fitMaxH || MAX_H;
  let scale = 1;
  if (r < targetR) scale = targetR / r;
  // Soft outer pieces are ignored by measureRadius, so the core can grow while
  // arms, corona, dust, and wisps bleed past maxR when that looks more natural.
  if (r * scale > maxR) scale = maxR / r;
  if (h * scale > maxH) scale = maxH / h;
  group.scale.setScalar(scale);
}

function seatOnPedestal(group) {
  const minY = measureYRange(group).minY;
  const scale = group.scale.y || 1;
  // measureYRange reports group-local Y; the marker sees that height times group scale.
  // A small sink lets the bright body, rather than a faint feathered tip, meet the pedestal.
  const sink = group.userData.seatSink || 0;
  if (isFinite(minY)) group.position.y += PEDESTAL_TOP - sink - minY * scale;
}

function mount(marker, group, name) {
  hidePlaceholder(marker);
  group.name = "cosmos-station:" + name;
  group.userData.cosmosStation = name;
  group.position.y = 0;
  group.traverse((o) => {
    if (o.isMesh) o.userData.noFootprint = true;
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const mat of mats) mat.toneMapped = false;
  });
  fitGroup(group);
  seatOnPedestal(group);
  marker.add(group);
  live.push(group);
}

/* ---------- station builders (marker-local units; fitGroup scales to TARGET_R) ---------- */

function buildBigBang() {
  const g = new THREE.Group();
  const burst = photoSprite(makeBurstTexture(), 2.7, 2.7, 1);
  burst.material.blending = THREE.NormalBlending;
  burst.position.y = BASE_Y + 0.12;
  burst.renderOrder = 5;
  g.add(burst);
  const plume = photoSprite(makeBurstTexture(), 2.05, 2.05, 0.4);
  plume.material.blending = THREE.AdditiveBlending;
  plume.material.rotation = 0.7;
  plume.material.color = new THREE.Color(0xffc48a);
  plume.position.set(0.04, BASE_Y + 0.14, 0.02);
  plume.renderOrder = 6;
  plume.userData.seatIgnore = true;
  g.add(plume);
  const hot = glowSprite(0xffd2a0, 0.62, 0.32, 2.2);
  hot.position.set(0, BASE_Y + 0.12, 0);
  hot.userData.seatIgnore = true;
  g.add(hot);
  const cool = glowSprite(0x9ad8ff, 1.28, 0.13, 2.2);
  cool.position.set(0, BASE_Y + 0.12, 0);
  cool.userData.seatIgnore = true;
  g.add(cool);
  const ray = glowSprite(0xffe0b0, 1.62, 0.11, 2.2);
  ray.position.set(0, BASE_Y + 0.12, 0);
  ray.userData.seatIgnore = true;
  g.add(ray);

  const shells = [];
  for (let i = 0; i < 3; i++) {
    const size = 2.0 + i * 0.32;
    const shell = photoSprite(makeBurstTexture(), size, size, 0.18 - i * 0.04);
    shell.material.blending = THREE.AdditiveBlending;
    shell.material.color = new THREE.Color(i === 2 ? 0x9ad8ff : i === 1 ? 0xffc48a : 0xffd090);
    shell.material.rotation = i * 0.9;
    shell.position.y = BASE_Y + 0.12;
    shell.userData.shock = i;
    shell.userData.shockSize = size;
    shell.userData.boundIgnore = true;
    shell.userData.seatIgnore = true;
    g.add(shell);
    shells.push(shell);
  }

  const ejecta = points(phone ? 130 : 220, (i, pos, col, color, t) => {
    const a = t * Math.PI * 2 * 7.3;
    const b = Math.acos(2 * ((i * 0.618) % 1) - 1);
    const r = 0.34 + (i % 11) * 0.085;
    pos[i * 3] = Math.sin(b) * Math.cos(a) * r;
    pos[i * 3 + 1] = BASE_Y + 0.12 + Math.cos(b) * r * 0.85;
    pos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
    color.set(i % 3 ? 0xffe2a8 : 0x9fe7ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, phone ? 0.11 : 0.09, 0.95);
  g.add(ejecta);

  g.userData.fitTargetR = TARGET_R * BIG_BANG_GROW;
  g.userData.fitMaxR = MAX_R * BIG_BANG_GROW;
  g.userData.fitMaxH = MAX_H * BIG_BANG_GROW;
  // The burst sprite's faint fringe measures lower than the bright body, so sink
  // enough that the radiant core sits just above the pedestal instead of floating.
  g.userData.seatSink = 0.42;
  g.userData.tick = (time) => {
    burst.material.rotation = Math.sin(time * 0.15) * 0.04;
    plume.material.rotation = 0.7 + time * 0.05;
    burst.material.opacity = 0.92 + Math.sin(time * 2.6) * 0.06;
    ejecta.rotation.y = time * 0.16;
    for (const shell of shells) {
      const k = (time * 0.22 + shell.userData.shock * 0.33) % 1;
      const s = shell.userData.shockSize * (0.96 + k * 0.12);
      shell.scale.set(s, s, 1);
      shell.material.opacity = (0.18 - shell.userData.shock * 0.04) * (1 - k * 0.55);
    }
  };
  return g;
}

function buildFirstStars() {
  const g = new THREE.Group();
  const rnd = rand(17);
  if (textures.orion) {
    const back = photoCard(textures.orion, 1.95, 0.55);
    back.material.blending = THREE.AdditiveBlending;
    back.position.set(-0.06, BASE_Y + 0.08, -0.16);
    g.add(back);
    const card = photoCard(textures.orion, 2.15, 0.98);
    card.position.set(0.02, BASE_Y + 0.05, 0.04);
    g.add(card);
  }
  const haze = photoSprite(makeHazeTexture(), 1.9, 1.55, 0.28);
  haze.material.blending = THREE.AdditiveBlending;
  haze.material.color = new THREE.Color(0x7eb6ff);
  haze.position.y = BASE_Y;
  haze.userData.boundIgnore = true;
  g.add(haze);

  const wisps = points(phone ? 70 : 120, (i, pos, col, color) => {
    const a = rnd() * Math.PI * 2;
    const r = 0.16 + rnd() * 0.78;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = BASE_Y + (rnd() - 0.5) * 0.9;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.9;
    color.set(rnd() > 0.55 ? 0xe8f4ff : 0x6aa8ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.1, 0.9);
  g.add(wisps);

  const stars = [];
  const starPos = [[0.06, 0.12, 0.32], [-0.34, -0.08, 0.22], [0.32, 0.18, 0.2], [-0.1, 0.34, 0.18], [0.2, -0.26, 0.26], [-0.24, 0.14, -0.22]];
  for (let i = 0; i < starPos.length; i++) {
    const glow = glowSprite(i === 0 ? 0xfff6e0 : 0xd6ecff, i === 0 ? 0.42 : 0.26, 0.95);
    glow.position.set(starPos[i][0], BASE_Y + starPos[i][1], starPos[i][2]);
    g.add(glow);
    stars.push({ glow, phase: i * 1.3 });
  }
  g.userData.seatSink = 0.12;
  g.userData.tick = (time) => {
    wisps.rotation.y = time * 0.07;
    for (const s of stars) {
      s.glow.material.opacity = 0.72 + Math.sin(time * 3.1 + s.phase) * 0.2;
    }
  };
  return g;
}

function buildSupernova() {
  const g = new THREE.Group();
  const core = glowSprite(0xe8fbff, 0.42, 0.7);
  core.position.y = BASE_Y;
  g.add(core);

  if (textures.crab) {
    const back = photoCard(textures.crab, 1.85, 0.55);
    back.material.blending = THREE.AdditiveBlending;
    back.position.set(-0.06, BASE_Y + 0.04, -0.16);
    g.add(back);
    const crabCard = photoCard(textures.crab, 2.05, 1);
    crabCard.position.set(0.02, BASE_Y, 0.04);
    g.add(crabCard);
  }
  const debris = points(phone ? 60 : 100, (i, pos, col, color, t) => {
    const a = t * Math.PI * 12;
    const r = 0.42 + (i % 6) * 0.1;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = BASE_Y + Math.sin(a * 1.7) * 0.42;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.85;
    color.set(i % 2 ? 0xffb070 : 0x7dffd8);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.08, 0.88);
  g.add(debris);

  g.userData.seatSink = 0.08;
  g.userData.tick = (time) => {
    debris.rotation.y = -time * 0.12;
    core.material.opacity = 0.55 + Math.sin(time * 8) * 0.18;
  };
  return g;
}

function buildFirstGalaxies() {
  const g = new THREE.Group();
  const rnd = rand(91);
  const maps = [
    textures.milkyWay || makeSpiralTexture("#ffffff", "#b8ecff", "#1a3048", 2),
    textures.andromeda || makeSpiralTexture("#e8f8ff", "#7ad4ff", "#163048", 2),
    textures.milkyWay || makeSpiralTexture("#ffeaf6", "#ff8ad0", "#3a1830", 2),
    textures.andromeda || makeSpiralTexture("#f0fffa", "#8af4dc", "#143028", 2),
    textures.milkyWay || makeSpiralTexture("#f4ecff", "#c49cff", "#241838", 2),
  ];
  const tints = [0xffffff, 0xe7f1ff, 0xfff1e4, 0xe9fff8, 0xf3ecff];
  const clumps = [
    [0.0, 0.16, 0.0, 1.02, 1],
    [0.62, 0.34, -0.16, 0.7, 0.98],
    [-0.6, 0.08, 0.16, 0.66, 0.98],
    [0.24, -0.08, 0.24, 0.56, 0.96],
    [-0.26, 0.42, -0.24, 0.52, 0.96],
  ];
  clumps.forEach((clump, i) => {
    const [x, y, z, w, opacity] = clump;
    const face = galaxyFace(maps[i], w, opacity, tints[i]);
    face.material.rotation = (i - 2) * 0.28;
    face.material.alphaTest = 0.06;
    face.position.set(x, BASE_Y + y, z);
    g.add(face);
    const glow = glowSprite(tints[i], Math.min(0.48, w * 0.42), 0.42);
    glow.position.copy(face.position);
    g.add(glow);
  });
  for (let s = 0; s < 5; s++) {
    const a = clumps[s];
    const b = clumps[(s + 2) % clumps.length];
    const stream = points(phone ? 18 : 28, (i, pos, col, color, t) => {
      pos[i * 3] = a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 0.04;
      pos[i * 3 + 1] = BASE_Y + a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * 0.04;
      pos[i * 3 + 2] = a[2] + (b[2] - a[2]) * t + (rnd() - 0.5) * 0.04;
      color.set(s % 2 ? 0x8ad8ff : 0xff9ad4);
      col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
    }, 0.065, 0.9);
    g.add(stream);
  }
  g.userData.seatSink = 0.1;
  g.userData.tick = (time) => {
    g.rotation.y = time * 0.07;
  };
  return g;
}

function buildMilkyWay() {
  const g = new THREE.Group();
  const map = textures.milkyWay || makeSpiralTexture("#fff4cc", "#ffc85a", "#3a2410", 2);
  const face = galaxyFace(map, 2.7, 1);
  face.material.rotation = -0.22;
  face.position.y = BASE_Y + 0.16;
  g.add(face);
  const coreGlow = glowSprite(0xffd8a0, 0.62, 0.34);
  coreGlow.position.y = BASE_Y + 0.12;
  coreGlow.userData.boundIgnore = true;
  g.add(coreGlow);
  const halo = glowSprite(0x9eb6ff, 0.95, 0.14);
  halo.position.y = BASE_Y + 0.12;
  halo.userData.boundIgnore = true;
  g.add(halo);
  g.userData.seatSink = 0.05;
  g.userData.tick = (time) => {
    face.material.rotation = -0.18 + Math.sin(time * 0.12) * 0.03;
  };
  return g;
}

function buildReionization() {
  const g = new THREE.Group();
  const hazeMap = textures.carina || textures.orion || makeHazeTexture();
  const haze = photoCard(hazeMap, 2.25, 0.96);
  haze.material.blending = THREE.NormalBlending;
  haze.material.color = new THREE.Color(0xf4f0ff);
  haze.material.depthWrite = false;
  haze.material.alphaTest = 0.04;
  haze.position.y = BASE_Y + 0.08;
  g.add(haze);
  const veil = photoCard(hazeMap, 1.85, 0.42);
  veil.material.blending = THREE.AdditiveBlending;
  veil.material.color = new THREE.Color(0xb9a6ff);
  veil.material.rotation = 0.35;
  veil.position.set(-0.04, BASE_Y + 0.12, -0.12);
  veil.userData.seatIgnore = true;
  g.add(veil);
  const outer = photoSprite(makeHazeTexture(), 2.15, 1.9, 0.22);
  outer.material.blending = THREE.AdditiveBlending;
  outer.material.color = new THREE.Color(0xc4a4ff);
  outer.material.rotation = 0.8;
  outer.position.y = BASE_Y;
  outer.userData.boundIgnore = true;
  outer.userData.seatIgnore = true;
  g.add(outer);
  const inner = glowSprite(0xe0d4ff, 0.7, 0.36);
  inner.position.set(0, BASE_Y, 0);
  g.add(inner);

  const stars = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    const star = glowSprite(0xf4f7ff, 0.32, 0.92);
    star.position.set(Math.cos(a) * 0.28, BASE_Y + (i % 2 ? 0.12 : -0.06), Math.sin(a) * 0.28);
    g.add(star);
    stars.push(star);
  }
  g.userData.seatSink = 0.12;
  g.userData.tick = (time) => {
    const clear = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.45));
    haze.material.opacity = 0.78 + clear * 0.14;
    outer.material.opacity = 0.22 + clear * 0.12;
    inner.material.opacity = 0.2 + clear * 0.18;
    for (const star of stars) star.material.opacity = 0.7 + Math.sin(time * 3 + star.position.x) * 0.2;
  };
  return g;
}

function buildAndromeda() {
  const g = new THREE.Group();
  const map = textures.andromeda || makeSpiralTexture("#f7fbff", "#9bb6ff", "#2a3c78", 2);
  const face = galaxyFace(map, 2.85, 1, 0xffffff);
  face.material.rotation = -0.28;
  face.position.y = BASE_Y + 0.14;
  g.add(face);
  const coreGlow = glowSprite(0xc9d8ff, 0.52, 0.28);
  coreGlow.position.y = BASE_Y + 0.1;
  coreGlow.userData.boundIgnore = true;
  coreGlow.userData.seatIgnore = true;
  g.add(coreGlow);
  const halo = glowSprite(0xa8b8ff, 1.0, 0.12);
  halo.position.y = BASE_Y + 0.1;
  halo.userData.boundIgnore = true;
  halo.userData.seatIgnore = true;
  g.add(halo);

  const sats = [
    [0.92, 0.28, -0.08, 0.28, -0.4],
    [-0.88, 0.22, 0.06, 0.22, 0.5],
  ];
  for (const [x, y, z, w, rot] of sats) {
    const dwarf = galaxyFace(map, w, 0.7, 0xdde6ff);
    dwarf.material.rotation = rot;
    dwarf.position.set(x, BASE_Y + y, z);
    dwarf.userData.seatIgnore = true;
    g.add(dwarf);
  }
  // The tilted disk sits higher than the faint sprite fringe used for seating.
  g.userData.seatSink = 0.52;
  g.userData.tick = (time) => {
    face.material.rotation = -0.18 + Math.sin(time * 0.15) * 0.03;
  };
  return g;
}

function buildPeakStarFormation() {
  const g = new THREE.Group();
  if (textures.carina) {
    const haze = photoCard(textures.carina, 2.15, 0.34);
    haze.material.blending = THREE.AdditiveBlending;
    haze.material.alphaTest = 0.03;
    haze.position.set(0.02, BASE_Y + 0.72, -0.38);
    haze.userData.seatIgnore = true;
    haze.userData.boundIgnore = true;
    g.add(haze);
  }
  if (textures.pillarsHubble) {
    const back = photoCard(textures.pillarsHubble, 1.55, 0.55);
    back.material.alphaTest = 0.12;
    back.material.blending = THREE.AdditiveBlending;
    back.position.set(-0.14, BASE_Y + 0.62, -0.2);
    back.userData.seatIgnore = true;
    back.userData.boundIgnore = true;
    g.add(back);
  }
  if (textures.pillars) {
    const front = photoCard(textures.pillars, 2.2, 1);
    front.material.alphaTest = 0.04;
    front.position.set(0.1, BASE_Y + 0.86, 0.12);
    front.renderOrder = 5;
    g.add(front);
  } else if (!textures.pillarsHubble && textures.carina) {
    const front = photoCard(textures.carina, 2.05, 1);
    front.position.set(0.02, BASE_Y + 0.7, 0.06);
    g.add(front);
  }
  const cluster = points(phone ? 70 : 120, (i, pos, col, color) => {
    const a = i * 2.399;
    const r = 0.08 + (i % 8) * 0.04;
    pos[i * 3] = Math.cos(a) * r + 0.04;
    pos[i * 3 + 1] = BASE_Y + 1.05 + (i % 7) * 0.05;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.55;
    color.set(i % 3 ? 0xf4fbff : 0x9ad8ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.055, 0.95);
  g.add(cluster);
  const nebula = points(phone ? 56 : 96, (i, pos, col, color) => {
    const a = i * 0.7;
    pos[i * 3] = Math.cos(a) * (0.28 + (i % 6) * 0.055);
    pos[i * 3 + 1] = BASE_Y + 0.15 + (i % 9) * 0.1;
    pos[i * 3 + 2] = Math.sin(a * 1.3) * (0.22 + (i % 5) * 0.045);
    color.set(i % 2 ? 0xe0b07a : 0x8ec8ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.07, 0.62);
  g.add(nebula);
  const rim = glowSprite(0x8ec8ff, 0.7, 0.16);
  rim.position.set(0.08, BASE_Y + 1.22, 0.04);
  rim.userData.seatIgnore = true;
  g.add(rim);
  const ion = glowSprite(0xffc48a, 0.42, 0.12);
  ion.position.set(-0.06, BASE_Y + 0.42, 0.08);
  ion.userData.seatIgnore = true;
  g.add(ion);
  g.userData.seatSink = 0.14;
  g.userData.tick = (time) => {
    cluster.rotation.y = time * 0.12;
    nebula.rotation.y = -time * 0.04;
  };
  return g;
}

function buildSun() {
  const g = new THREE.Group();
  const sunMat = textures.sun
    ? new THREE.MeshBasicMaterial({ map: textures.sun, color: 0xfff1c8, fog: false, toneMapped: false })
    : new THREE.MeshBasicMaterial({ color: 0xffc44a, fog: false, toneMapped: false });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 32), sunMat);
  sun.position.y = BASE_Y;
  sun.userData.noFootprint = true;
  g.add(sun);

  if (textures.sunDisk) {
    const face = photoSprite(textures.sunDisk, 1.22, 1.22, 0.42);
    face.material.blending = THREE.AdditiveBlending;
    face.position.y = BASE_Y;
    face.renderOrder = 3;
    face.userData.seatIgnore = true;
    face.userData.boundIgnore = true;
    g.add(face);
  }

  if (textures.corona) {
    const coronaCard = photoSprite(textures.corona, 2.35, 2.35, 0.98);
    coronaCard.material.blending = THREE.AdditiveBlending;
    coronaCard.material.depthWrite = false;
    coronaCard.material.alphaTest = 0.02;
    coronaCard.position.y = BASE_Y;
    coronaCard.renderOrder = 2;
    coronaCard.userData.seatIgnore = true;
    coronaCard.userData.boundIgnore = true;
    g.add(coronaCard);
    g.userData.coronaCard = coronaCard;
  }
  const corona = glowSprite(0xffc878, 1.05, 0.28);
  corona.position.set(0, BASE_Y, 0);
  corona.userData.seatIgnore = true;
  g.add(corona);
  const limb = glowSprite(0xfff0c8, 0.78, 0.22);
  limb.position.set(0, BASE_Y, 0);
  limb.userData.seatIgnore = true;
  g.add(limb);

  const disk = new THREE.Group();
  disk.position.y = BASE_Y;
  disk.rotation.x = 1.12;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.74, 1.38, 96),
    new THREE.MeshBasicMaterial({
      map: makeDustTexture(),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.userData.noFootprint = true;
  ring.userData.seatIgnore = true;
  disk.add(ring);
  const ringInner = new THREE.Mesh(
    new THREE.RingGeometry(0.78, 1.08, 80),
    new THREE.MeshBasicMaterial({
      map: makeDustTexture(),
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  ringInner.rotation.x = -Math.PI / 2;
  ringInner.position.y = 0.015;
  ringInner.userData.noFootprint = true;
  ringInner.userData.seatIgnore = true;
  disk.add(ringInner);
  const dust = points(phone ? 100 : 170, (i, pos, col, color, t) => {
    const a = t * Math.PI * 12;
    const r = 0.78 + (i % 8) * 0.06;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = ((i % 5) - 2) * 0.018;
    pos[i * 3 + 2] = Math.sin(a) * r;
    color.set(i % 3 ? 0xe0c090 : 0x8a6a48);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.06, 0.88);
  dust.userData.seatIgnore = true;
  disk.add(dust);
  disk.userData.seatIgnore = true;
  g.add(disk);

  g.userData.tick = (time) => {
    sun.rotation.y = time * 0.18;
    if (sun.material.map) {
      sun.material.map.offset.x = (time * 0.015) % 1;
      sun.material.map.offset.y = Math.sin(time * 0.2) * 0.02;
    }
    if (g.userData.coronaCard) g.userData.coronaCard.material.rotation = time * 0.04;
    disk.rotation.y = time * 0.22;
  };
  return g;
}

const BUILDERS = {
  "Big Bang": buildBigBang,
  "First stars": buildFirstStars,
  "First supernovae": buildSupernova,
  "First galaxies": buildFirstGalaxies,
  "Milky Way forms": buildMilkyWay,
  Reionization: buildReionization,
  "Andromeda forms": buildAndromeda,
  "Peak star formation": buildPeakStarFormation,
  "Sun forms": buildSun,
};

function loadTexture(url) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

function mountAll() {
  for (const spec of pending) {
    if (spec.mounted) continue;
    const build = BUILDERS[spec.event.n];
    if (!build) continue;
    try {
      mount(spec.marker, build(), spec.event.n);
      spec.mounted = true;
      if (CosmosStations.afterMount) CosmosStations.afterMount(spec);
    } catch (err) {
      console.warn("Cosmos station model failed; keeping the placeholder:", spec.event.n, err);
    }
  }
}

function register(event, marker) {
  if (!BUILDERS[event.n]) return;
  pending.push({ event, marker, mounted: false });
  if (loaded) mountAll();
}

function load() {
  if (started) return;
  started = true;
  Promise.all([
    loadTexture(TEX.sun),
    loadTexture(TEX.sunDisk),
    loadTexture(TEX.corona),
    loadTexture(TEX.crab),
    loadTexture(TEX.pillars),
    loadTexture(TEX.pillarsHubble),
    loadTexture(TEX.carina),
    loadTexture(TEX.orion),
    loadTexture(TEX.andromeda),
    loadTexture(TEX.milkyWay),
  ]).then(([sun, sunDisk, corona, crab, pillars, pillarsHubble, carina, orion, andromeda, milkyWay]) => {
    textures = {
      sun,
      sunDisk,
      corona: withLumaAlpha(corona, { keepAlpha: true, boost: 1.1, alphaBoost: 1.05, crop: true }),
      crab: withLumaAlpha(crab, { keepAlpha: true, boost: 1.16, alphaBoost: 1.02, crop: true }),
      pillars: withLumaAlpha(pillars, { keepAlpha: true, boost: 1.08, alphaBoost: 1.0, crop: true }),
      pillarsHubble: withLumaAlpha(pillarsHubble, { keepAlpha: true, boost: 1.06, alphaBoost: 1.0, crop: true }),
      carina: withLumaAlpha(carina, { keepAlpha: true, boost: 1.12, alphaBoost: 1.0, crop: true }),
      orion: withLumaAlpha(orion, { keepAlpha: true, boost: 1.1, alphaBoost: 1.02, crop: true }),
      andromeda: clearDarkFringe(withLumaAlpha(andromeda, {
        keepAlpha: true,
        boost: 1.16,
        alphaBoost: 1.04,
        crop: true,
        pad: 4,
      })),
      milkyWay: clearDarkFringe(withLumaAlpha(milkyWay, {
        keepAlpha: true,
        boost: 1.18,
        alphaBoost: 1.02,
        crop: true,
        pad: 4,
      })),
    };
    if (sun) sun.wrapS = sun.wrapT = THREE.RepeatWrapping;
    loaded = true;
    mountAll();
  });
}

function update(time, camera) {
  for (const group of live) {
    if (group.userData.tick) group.userData.tick(time, camera);
  }
}

function localRadius(group) {
  return measureRadius(group) * (group.scale.x || 1);
}

function status() {
  return {
    started,
    loaded,
    registered: pending.length,
    mounted: pending.filter((s) => s.mounted).length,
    maxR: MAX_R,
    bounds: live.map((group) => ({
      name: group.userData.cosmosStation,
      radius: +localRadius(group).toFixed(3),
    })),
  };
}

const CosmosStations = { register, load, update, status };
if (typeof window !== "undefined") window.CosmosStations = CosmosStations;
export { CosmosStations };
