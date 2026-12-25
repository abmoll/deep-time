/* Cosmos island station models.
   Lightweight geometric placeholders stay on the markers until the traveler
   enters Cosmos (or steps onto a bridge leading to it). Then compact NASA-textured
   landmarks replace those placeholders. Each station is sized to sit on its own
   pedestal and stay inside its ground ring, with a distinct silhouette and palette
   so neighbors never visually merge. */
import * as THREE from "three";

const TEX = {
  sun: new URL("../textures/cosmos/sun_surface.webp", import.meta.url).href,
  corona: new URL("../textures/cosmos/sun_corona.webp", import.meta.url).href,
  crab: new URL("../textures/cosmos/crab_nebula.webp", import.meta.url).href,
  pillars: new URL("../textures/cosmos/pillars.webp", import.meta.url).href,
  carina: new URL("../textures/cosmos/carina.webp", import.meta.url).href,
  orion: new URL("../textures/cosmos/orion.webp", import.meta.url).href,
  andromeda: new URL("../textures/cosmos/andromeda.webp", import.meta.url).href,
};

const BASE_Y = 1.12; // builder height; mount() then seats the finished landmark on the pedestal
const PEDESTAL_TOP = 0.38; // marker-local top of the station pedestal
const MAX_R = 0.92; // marker-local bound; ground ring inner radius is 1.05
const GLOW_MAX = 0.38;
const phone = typeof matchMedia === "function" && (matchMedia("(pointer: coarse)").matches || innerWidth < 900);

const pending = [];
const live = [];
let started = false;
let loaded = false;
let textures = {};
let starSprite = null;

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

function glowSprite(color, scale, opacity) {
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
  s.scale.setScalar(Math.min(scale, GLOW_MAX));
  s.renderOrder = 3;
  s.userData.noFootprint = true;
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
      const fade = Math.max(0, Math.min(1, (0.98 - r) / 0.1));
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
      img.data[i + 3] = Math.round(fade * (0.22 + armAmt * 0.7 + bulge * 0.55) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  const ellipse = cfg.ellipse || null;
  const w = c.width;
  const h = c.height;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const luma = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      d[i] = Math.min(255, Math.round(d[i] * boost));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] * boost));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] * boost));
      let alpha = luma < t ? 0 : Math.min(255, Math.round((luma - t) * 2.05));
      if (fade > 0) {
        const nx = ((x + 0.5) / w) * 2 - 1;
        const ny = ((y + 0.5) / h) * 2 - 1;
        const e = Math.hypot(nx, ny);
        const edge = 1 - fade;
        if (e >= 1) alpha = 0;
        else if (e > edge) alpha = Math.round(alpha * (1 - (e - edge) / fade));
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
        else if (e > 0.82) alpha = Math.round(alpha * (1 - (e - 0.82) / 0.18));
      }
      d[i + 3] = alpha;
    }
  }
  g.putImageData(data, 0, 0);
  const out = new THREE.CanvasTexture(c);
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
    opacity: opacity == null ? 0.96 : opacity,
    depthWrite: false,
    blending: THREE.NormalBlending,
    fog: false,
    toneMapped: false,
    alphaTest: 0.08,
  }));
  sprite.scale.set(width, height, 1);
  sprite.renderOrder = 4;
  sprite.userData.noFootprint = true;
  return sprite;
}

function galaxyFace(map, width, height, opacity, color) {
  const sprite = photoSprite(map, width, height, opacity);
  sprite.material.alphaTest = 0.05;
  sprite.material.blending = THREE.NormalBlending;
  if (color) sprite.material.color = new THREE.Color(color);
  sprite.position.y = BASE_Y + 0.04;
  return sprite;
}

function contrastDisk(width, height, color) {
  const disk = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 28),
    new THREE.MeshBasicMaterial({
      color: color == null ? 0x070814 : color,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    })
  );
  disk.scale.set(width, height, 1);
  disk.userData.noFootprint = true;
  disk.userData.billboard = true;
  disk.renderOrder = 1;
  return disk;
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
    if (o.isSprite) {
      o.getWorldPosition(v);
      group.worldToLocal(v);
      const half = Math.max(o.scale.x, o.scale.y) * 0.5;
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

function boundGroup(group) {
  const r = measureRadius(group);
  if (r > MAX_R) group.scale.setScalar(MAX_R / r);
}

function measureMinY(group) {
  group.updateMatrixWorld(true);
  let minY = Infinity;
  const v = new THREE.Vector3();
  group.traverse((o) => {
    if (o.isSprite) {
      o.getWorldPosition(v);
      group.worldToLocal(v);
      minY = Math.min(minY, v.y - o.scale.y * 0.5);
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
    }
  });
  return minY;
}

function seatOnPedestal(group) {
  const minY = measureMinY(group);
  if (isFinite(minY)) group.position.y += PEDESTAL_TOP - minY;
}

function mount(marker, group, name) {
  hidePlaceholder(marker);
  group.name = "cosmos-station:" + name;
  group.userData.cosmosStation = name;
  group.position.y = 0;
  group.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const mat of mats) mat.toneMapped = false;
  });
  boundGroup(group);
  seatOnPedestal(group);
  marker.add(group);
  live.push(group);
}

/* ---------- station builders (marker-local units; keep radius ≲ 0.92) ---------- */

function buildBigBang() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xfff8e8, fog: false, toneMapped: false })
  );
  core.position.y = BASE_Y;
  g.add(core);
  const hot = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xffc56a, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })
  );
  hot.position.y = BASE_Y;
  g.add(hot);
  const bangGlow = glowSprite(0xffe2a0, 0.34, 0.58);
  bangGlow.position.set(0, BASE_Y, 0);
  g.add(bangGlow);

  const shockRings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42 + i * 0.12, 0.022, 8, 36),
      new THREE.MeshBasicMaterial({
        color: i === 1 ? 0x7ec8ff : 0xffe7b0,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      })
    );
    ring.position.y = BASE_Y;
    ring.rotation.x = Math.PI / 2 + i * 0.28;
    ring.rotation.y = i * 0.45;
    ring.userData.shock = i;
    g.add(ring);
    shockRings.push(ring);
  }

  const burst = points(phone ? 56 : 96, (i, pos, col, color, t) => {
    const a = t * Math.PI * 2 * 7.3;
    const b = Math.acos(2 * ((i * 0.618) % 1) - 1);
    const r = 0.16 + (i % 7) * 0.055;
    pos[i * 3] = Math.sin(b) * Math.cos(a) * r;
    pos[i * 3 + 1] = BASE_Y + Math.cos(b) * r * 0.88;
    pos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
    color.set(i % 3 ? 0xffe2a8 : 0x9fe7ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, phone ? 0.08 : 0.066, 0.95);
  g.add(burst);

  g.userData.tick = (time) => {
    const pulse = 1 + Math.sin(time * 3.2) * 0.045;
    core.scale.setScalar(pulse);
    hot.scale.setScalar(1.03 + Math.sin(time * 2.4) * 0.05);
    burst.rotation.y = time * 0.18;
    for (const ring of shockRings) {
      const k = (time * 0.28 + ring.userData.shock * 0.33) % 1;
      ring.scale.setScalar(0.9 + k * 0.1);
      ring.material.opacity = 0.88 * (1 - k * 0.82);
    }
  };
  return g;
}

function buildFirstStars() {
  const g = new THREE.Group();
  const rnd = rand(17);
  const cloudCols = [0x1a4a9a, 0x2a6ad0, 0x4a8cff];
  for (let i = 0; i < 3; i++) {
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(0.3 + i * 0.08, 16, 12),
      new THREE.MeshBasicMaterial({
        color: cloudCols[i],
        transparent: true,
        opacity: 0.28 - i * 0.05,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      })
    );
    cloud.position.set((rnd() - 0.5) * 0.08, BASE_Y + (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.08);
    cloud.scale.set(1.08, 0.9, 1.02);
    g.add(cloud);
  }
  if (textures.orion) {
    const haze = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12),
      addTex(textures.orion, { opacity: 0.5, blending: THREE.AdditiveBlending, color: 0x7eb6ff })
    );
    haze.position.y = BASE_Y;
    haze.rotation.y = 0.6;
    g.add(haze);
    const card = photoSprite(textures.orion, 0.58, 0.46, 0.72);
    card.material.color = new THREE.Color(0x8ec4ff);
    card.material.blending = THREE.AdditiveBlending;
    card.position.y = BASE_Y;
    g.add(card);
  }
  const wisps = points(phone ? 48 : 84, (i, pos, col, color) => {
    const a = rnd() * Math.PI * 2;
    const r = 0.08 + rnd() * 0.36;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = BASE_Y + (rnd() - 0.5) * 0.4;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.92;
    color.set(rnd() > 0.55 ? 0xe8f4ff : 0x6aa8ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.078, 0.9);
  g.add(wisps);

  const stars = [];
  const starPos = [[0.02, 0.06, 0.16], [-0.16, -0.04, 0.12], [0.15, 0.1, 0.11], [-0.05, 0.16, 0.1], [0.1, -0.13, 0.14], [-0.12, 0.08, -0.12]];
  for (let i = 0; i < starPos.length; i++) {
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(i === 0 ? 0.1 : 0.068, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xf7fcff, fog: false, toneMapped: false })
    );
    star.position.set(starPos[i][0], BASE_Y + starPos[i][1], starPos[i][2]);
    g.add(star);
    const glow = glowSprite(0xd6ecff, i === 0 ? 0.3 : 0.22, 0.92);
    glow.position.copy(star.position);
    g.add(glow);
    stars.push({ star, glow, phase: i * 1.3 });
  }
  g.userData.tick = (time) => {
    wisps.rotation.y = time * 0.07;
    for (const s of stars) {
      const k = 0.88 + Math.sin(time * 2.6 + s.phase) * 0.14;
      s.star.scale.setScalar(k);
      s.glow.material.opacity = 0.68 + Math.sin(time * 3.1 + s.phase) * 0.2;
    }
  };
  return g;
}

function buildSupernova() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xe8fbff, fog: false, toneMapped: false })
  );
  core.position.y = BASE_Y;
  g.add(core);
  const snGlow = glowSprite(0x7dffd8, 0.26, 0.58);
  snGlow.position.set(0, BASE_Y, 0);
  g.add(snGlow);

  const layers = [];
  const radii = [0.3, 0.42, 0.54];
  for (let i = 0; i < radii.length; i++) {
    const mat = textures.crab
      ? addTex(textures.crab, {
          opacity: 0.78 - i * 0.1,
          blending: THREE.AdditiveBlending,
          side: THREE.FrontSide,
          color: i === 1 ? 0xb8ffe8 : 0xffc8a0,
        })
      : new THREE.MeshBasicMaterial({
          color: i === 1 ? 0x7dffd2 : 0xff9a62,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          fog: false,
          toneMapped: false,
        });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(radii[i], 24, 16), mat);
    shell.position.y = BASE_Y;
    shell.rotation.y = i * 0.7;
    g.add(shell);
    layers.push(shell);
  }
  if (textures.crab) {
    const crabCard = photoSprite(textures.crab, 0.7, 0.7, 0.98);
    crabCard.position.y = BASE_Y;
    g.add(crabCard);
  }
  for (let i = 0; i < 8; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.34 + (i % 3) * 0.09, 0.018, 6, 24, Math.PI * (0.75 + (i % 3) * 0.22)),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xff8a4a : 0x5dffc4,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      })
    );
    arc.position.y = BASE_Y;
    arc.rotation.set(0.4 + i * 0.35, i * 0.8, 0.2 * i);
    g.add(arc);
  }
  const debris = points(phone ? 40 : 68, (i, pos, col, color, t) => {
    const a = t * Math.PI * 12;
    const r = 0.2 + (i % 6) * 0.045;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = BASE_Y + Math.sin(a * 1.7) * 0.2;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.85;
    color.set(i % 2 ? 0xffb070 : 0x7dffd8);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.06, 0.9);
  g.add(debris);

  g.userData.tick = (time) => {
    const swell = 1 + Math.sin(time * 0.7) * 0.02;
    for (let i = 0; i < layers.length; i++) {
      layers[i].rotation.y = time * (0.08 + i * 0.03);
      layers[i].scale.setScalar(swell);
    }
    debris.rotation.y = -time * 0.12;
    core.scale.setScalar(1 + Math.sin(time * 8) * 0.08);
  };
  return g;
}

function buildFirstGalaxies() {
  const g = new THREE.Group();
  const rnd = rand(91);
  // Compact protogalaxy cluster: cyan, magenta, and white clumps so this
  // landmark stays distinct from the gold Milky Way spiral on the next pedestal.
  // Sized up from the first pass so the cluster still reads from the risen view
  // without leaving its own ring.
  const clumps = [
    [0.0, 0.05, 0.0, 0.58, 0.46, "#ffffff", "#b8ecff", "#1a3048", 0xf4fbff],
    [0.26, 0.13, -0.07, 0.4, 0.32, "#e8f8ff", "#7ad4ff", "#163048", 0x6ec8ff],
    [-0.24, -0.02, 0.09, 0.38, 0.3, "#ffeaf6", "#ff8ad0", "#3a1830", 0xff7ec8],
    [0.1, -0.16, 0.14, 0.32, 0.24, "#f0fffa", "#8af4dc", "#143028", 0x7ef0d8],
    [-0.12, 0.17, -0.14, 0.3, 0.22, "#f4ecff", "#c49cff", "#241838", 0xb48cff],
  ];
  for (const [x, y, z, w, h, core, arm, dust, glowCol] of clumps) {
    const face = galaxyFace(makeSpiralTexture(core, arm, dust, 2), w, h, 1);
    face.position.set(x, BASE_Y + y, z);
    g.add(face);
    const glow = glowSprite(glowCol, Math.min(0.26, w * 0.5), 0.72);
    glow.position.copy(face.position);
    g.add(glow);
  }
  for (let s = 0; s < 5; s++) {
    const a = clumps[s];
    const b = clumps[(s + 2) % clumps.length];
    const stream = points(phone ? 14 : 22, (i, pos, col, color, t) => {
      pos[i * 3] = a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 0.022;
      pos[i * 3 + 1] = BASE_Y + a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * 0.022;
      pos[i * 3 + 2] = a[2] + (b[2] - a[2]) * t + (rnd() - 0.5) * 0.022;
      color.set(s % 2 ? 0x8ad8ff : 0xff9ad4);
      col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
    }, 0.055, 0.95);
    g.add(stream);
  }
  const halo = points(phone ? 28 : 46, (i, pos, col, color) => {
    pos[i * 3] = (rnd() - 0.5) * 0.62;
    pos[i * 3 + 1] = BASE_Y + (rnd() - 0.5) * 0.34;
    pos[i * 3 + 2] = (rnd() - 0.5) * 0.56;
    color.set(rnd() > 0.5 ? 0x9ad8ff : 0xff9ad0);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.05, 0.9);
  g.add(halo);
  g.userData.tick = (time) => {
    g.rotation.y = time * 0.08;
  };
  return g;
}

function spiralPoints(count, arms, radius, flatten, colorA, colorB, seed) {
  const rnd = rand(seed);
  return points(count, (i, pos, col, color) => {
    const arm = i % arms;
    const u = rnd();
    const r = Math.pow(u, 0.65) * radius;
    const a = arm * ((Math.PI * 2) / arms) + r * 3.6 + (rnd() - 0.5) * 0.28;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = (rnd() - 0.5) * flatten * (1.1 - r / radius);
    pos[i * 3 + 2] = Math.sin(a) * r;
    color.set(r < radius * 0.22 ? 0xffe2a0 : rnd() > 0.55 ? colorA : colorB);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, phone ? 0.086 : 0.07, 1);
}

function buildMilkyWay() {
  const g = new THREE.Group();
  const spiralMap = makeSpiralTexture("#fff4cc", "#ffc85a", "#3a2410", 2);
  const back = contrastDisk(1.02, 1.02, 0x120c08);
  back.position.y = BASE_Y + 0.04;
  g.add(back);
  const face = galaxyFace(spiralMap, 1.04, 1.04, 1);
  g.add(face);
  const bar = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffc056, transparent: true, opacity: 0.92, fog: false, toneMapped: false })
  );
  bar.scale.set(1.7, 0.38, 0.42);
  bar.position.y = BASE_Y + 0.04;
  g.add(bar);
  const coreGlow = glowSprite(0xffc56a, 0.26, 0.62);
  coreGlow.position.y = BASE_Y + 0.04;
  g.add(coreGlow);
  const arms = spiralPoints(phone ? 90 : 140, 2, 0.5, 0.05, 0xfff6d8, 0xffe0a0, 23);
  arms.position.y = BASE_Y + 0.04;
  g.add(arms);
  g.userData.tick = (time, camera) => {
    face.material.rotation = time * 0.12;
    bar.rotation.y = time * 0.12;
    arms.rotation.y = time * 0.12;
    if (camera) back.quaternion.copy(camera.quaternion);
  };
  return g;
}

function buildReionization() {
  const g = new THREE.Group();
  const fog = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0x6a3ad8,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    })
  );
  fog.position.y = BASE_Y;
  g.add(fog);
  const inner = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0xe0d4ff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    })
  );
  inner.position.y = BASE_Y;
  g.add(inner);
  const fogGlow = glowSprite(0xb48cff, 0.28, 0.28);
  fogGlow.position.set(0, BASE_Y, 0);
  g.add(fogGlow);

  const stars = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xf4f7ff, fog: false, toneMapped: false })
    );
    star.position.set(Math.cos(a) * 0.12, BASE_Y + (i % 2 ? 0.06 : -0.05), Math.sin(a) * 0.12);
    g.add(star);
    stars.push(star);
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(0.042, 0.48, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf2f7ff,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      })
    );
    beam.position.copy(star.position);
    beam.position.y += 0.18;
    beam.rotation.z = Math.cos(a) * 0.42;
    beam.rotation.x = Math.sin(a) * 0.42;
    g.add(beam);
  }
  g.userData.tick = (time) => {
    const clear = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.45));
    inner.scale.setScalar(0.72 + clear * 0.32);
    fog.material.opacity = 0.78 + clear * 0.1;
    fog.rotation.y = time * 0.06;
    for (const star of stars) star.scale.setScalar(0.9 + Math.sin(time * 3 + star.position.x) * 0.12);
  };
  return g;
}

function buildAndromeda() {
  const g = new THREE.Group();
  const map = textures.andromeda || makeSpiralTexture("#f7fbff", "#9bb6ff", "#2a3c78", 2);
  const back = contrastDisk(1.1, 0.76, 0x080914);
  back.position.y = BASE_Y + 0.04;
  back.rotation.z = -0.56;
  g.add(back);
  const face = galaxyFace(map, 1.08, 0.74, 1, 0xffffff);
  face.material.alphaTest = 0.04;
  g.add(face);
  const coreGlow = glowSprite(0xc9d8ff, 0.22, 0.4);
  coreGlow.position.y = BASE_Y + 0.04;
  g.add(coreGlow);

  const sats = [
    [0.3, 0.14, 0.06, 0.05],
    [-0.28, -0.04, -0.06, 0.044],
    [0.04, 0.18, -0.26, 0.038],
  ];
  for (const [x, y, z, r] of sats) {
    const dwarf = new THREE.Mesh(
      new THREE.SphereGeometry(r, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xe8eeff, transparent: true, opacity: 0.95, fog: false, toneMapped: false })
    );
    dwarf.position.set(x, BASE_Y + y, z);
    g.add(dwarf);
    const glow = glowSprite(0xc5d4ff, Math.min(0.16, r * 2.4), 0.5);
    glow.position.copy(dwarf.position);
    g.add(glow);
  }
  g.userData.tick = (time, camera) => {
    face.material.rotation = Math.sin(time * 0.15) * 0.04;
    if (camera) {
      back.quaternion.copy(camera.quaternion);
      back.rotateZ(-0.56);
    }
  };
  return g;
}

function makePillar(h, r, color) {
  const geo = new THREE.CylinderGeometry(r * 0.55, r, h, 8, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const n = Math.sin(pos.getX(i) * 9 + y * 4) * 0.028 + Math.cos(pos.getZ(i) * 7) * 0.022;
    pos.setX(i, pos.getX(i) + n);
    pos.setZ(i, pos.getZ(i) + n * 0.7);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.92 })
  );
  mesh.castShadow = false;
  return mesh;
}

function buildPeakStarFormation() {
  const g = new THREE.Group();
  const pillars = [
    [-0.14, -0.08, 0.08, 0.78, 0.08, 0x8a4a3c],
    [0.05, -0.1, -0.04, 0.92, 0.09, 0x6e3c30],
    [0.18, -0.08, 0.06, 0.64, 0.07, 0x9a5644],
  ];
  for (const [x, z, rot, h, r, col] of pillars) {
    const p = makePillar(h, r, col);
    p.position.set(x, 0.4 + h / 2, z);
    p.rotation.y = rot;
    g.add(p);
    const tip = glowSprite(0x7ad4ff, 0.16, 0.7);
    tip.position.set(x, 0.4 + h + 0.03, z);
    g.add(tip);
  }
  if (textures.pillars) {
    const card = photoSprite(textures.pillars, 0.62, 0.68, 1);
    card.position.set(0.02, BASE_Y + 0.22, 0.16);
    g.add(card);
  }
  if (textures.carina) {
    const card = photoSprite(textures.carina, 0.46, 0.34, 0.96);
    card.position.set(-0.16, BASE_Y + 0.04, 0.18);
    g.add(card);
  }
  const cluster = points(phone ? 32 : 54, (i, pos, col, color) => {
    const a = i * 2.399;
    const r = 0.06 + (i % 6) * 0.026;
    pos[i * 3] = Math.cos(a) * r + 0.02;
    pos[i * 3 + 1] = BASE_Y + 0.42 + (i % 5) * 0.035;
    pos[i * 3 + 2] = Math.sin(a) * r;
    color.set(i % 3 ? 0xe8f7ff : 0x9ad8ff);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.062, 1);
  g.add(cluster);
  const nebula = points(phone ? 34 : 58, (i, pos, col, color) => {
    const a = i * 0.7;
    pos[i * 3] = Math.cos(a) * (0.14 + (i % 6) * 0.036);
    pos[i * 3 + 1] = 0.7 + (i % 8) * 0.055;
    pos[i * 3 + 2] = Math.sin(a * 1.3) * (0.14 + (i % 5) * 0.034);
    color.set(i % 2 ? 0xd46a48 : 0x6ec8e8);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.068, 0.78);
  g.add(nebula);
  g.userData.tick = (time) => {
    cluster.rotation.y = time * 0.15;
    nebula.rotation.y = -time * 0.05;
  };
  return g;
}

function buildSun() {
  const g = new THREE.Group();
  const sunMat = textures.sun
    ? new THREE.MeshBasicMaterial({ map: textures.sun, color: 0xffe2a0, fog: false, toneMapped: false })
    : new THREE.MeshBasicMaterial({ color: 0xffc44a, fog: false, toneMapped: false });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 20), sunMat);
  sun.position.y = BASE_Y;
  g.add(sun);

  if (textures.corona) {
    const coronaSkin = new THREE.Mesh(
      new THREE.SphereGeometry(0.376, 24, 16),
      addTex(textures.corona, { opacity: 0.34, blending: THREE.AdditiveBlending })
    );
    coronaSkin.position.y = BASE_Y;
    g.add(coronaSkin);
    g.userData.coronaSkin = coronaSkin;
  }
  const corona = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0xffc85a,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      fog: false,
      toneMapped: false,
    })
  );
  corona.position.y = BASE_Y;
  g.add(corona);
  const sunGlow = glowSprite(0xffd878, 0.3, 0.5);
  sunGlow.position.set(0, BASE_Y, 0);
  g.add(sunGlow);

  const disk = new THREE.Group();
  disk.position.y = BASE_Y;
  disk.rotation.x = 0.52;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.64, 48),
    new THREE.MeshBasicMaterial({
      color: 0xd4b06a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  disk.add(ring);
  const dust = points(phone ? 70 : 110, (i, pos, col, color, t) => {
    const a = t * Math.PI * 10;
    const r = 0.44 + (i % 7) * 0.026;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = ((i % 5) - 2) * 0.01;
    pos[i * 3 + 2] = Math.sin(a) * r;
    color.set(i % 3 ? 0xe0c090 : 0x8a6a48);
    col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b;
  }, 0.052, 0.9);
  disk.add(dust);
  g.add(disk);

  g.userData.tick = (time) => {
    sun.rotation.y = time * 0.18;
    if (sun.material.map) {
      sun.material.map.offset.x = (time * 0.015) % 1;
      sun.material.map.offset.y = Math.sin(time * 0.2) * 0.02;
    }
    if (g.userData.coronaSkin) g.userData.coronaSkin.rotation.y = -time * 0.1;
    corona.scale.setScalar(1 + Math.sin(time * 1.6) * 0.02);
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
    loadTexture(TEX.corona),
    loadTexture(TEX.crab),
    loadTexture(TEX.pillars),
    loadTexture(TEX.carina),
    loadTexture(TEX.orion),
    loadTexture(TEX.andromeda),
  ]).then(([sun, corona, crab, pillars, carina, orion, andromeda]) => {
    textures = {
      sun,
      corona,
      crab: withLumaAlpha(crab, { cut: 36, fade: 0.16, boost: 1.62 }),
      pillars: withLumaAlpha(pillars, { cut: 40, fade: 0.1, boost: 1.58 }),
      carina: withLumaAlpha(carina, { cut: 48, fade: 0.2, boost: 1.58 }),
      orion: withLumaAlpha(orion, { cut: 40, fade: 0.18, boost: 1.5 }),
      andromeda: withLumaAlpha(andromeda, {
        cut: 12,
        boost: 1.42,
        fade: 0.08,
        ellipse: { angle: -0.56, rx: 0.48, ry: 0.3, cx: 0.5, cy: 0.5 },
      }),
    };
    if (sun) sun.wrapS = sun.wrapT = THREE.RepeatWrapping;
    if (corona) corona.wrapS = corona.wrapT = THREE.RepeatWrapping;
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
