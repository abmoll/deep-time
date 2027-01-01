/* Long Walk: one long island carrying all 103 stations in date order. */
import * as THREE from "three";
import { ArchipelagoMarkers } from "./markers.js";
import { IslandModels } from "./modelLoader.js";
import { CosmosStations } from "./cosmosStations.js";
import { rebuildEraPath, loadPathSurfaces } from "./path.js";

const ZOOM_YEARS = 10e6;
const MIN_ALONG = 5.6;
const SIDE = 3.35;
const HALF_W = 12.8;
const PAD = 16;
const BLEND = 14;

function formatYears(t) {
  const num = (v, d) => v.toLocaleString("en-US", { maximumFractionDigits: d });
  if (t >= 1e9) return num(t / 1e9, 1) + " billion years ago";
  if (t >= 1e6) return num(t / 1e6, 1) + " million years ago";
  if (t >= 1e3) return num(t / 1e3, 0) + " thousand years ago";
  if (t >= 1) return num(t, 0) + " years ago";
  return "Today";
}

function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function signTexture(text, seed) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 640, 180);

  const plank = (x, y, w, h, tone) => {
    ctx.fillStyle = tone;
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 18; i++) {
      const gy = y + 4 + hash(seed + i * 3.1) * (h - 8);
      ctx.strokeStyle = "rgba(62, 38, 18," + (0.12 + hash(seed + i) * 0.18) + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 4, gy);
      ctx.bezierCurveTo(x + w * 0.3, gy + 2, x + w * 0.7, gy - 2, x + w - 4, gy + 1);
      ctx.stroke();
    }
  };
  plank(18, 22, 470, 136, "#8d6236");
  plank(470, 48, 78, 84, "#7a542e");

  ctx.fillStyle = "rgba(214, 186, 132, 0.55)";
  ctx.fillRect(36, 40, 430, 100);
  ctx.fillStyle = "rgba(90, 58, 28, 0.18)";
  for (let i = 0; i < 40; i++) {
    ctx.fillRect(40 + hash(seed + i * 5) * 410, 44 + hash(seed + i * 7) * 90, 8 + hash(i) * 18, 2);
  }

  ctx.strokeStyle = "rgba(48, 28, 12, 0.55)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const x0 = 50 + hash(seed + i * 11) * 400;
    ctx.beginPath();
    ctx.moveTo(x0, 28);
    ctx.lineTo(x0 + 8, 70 + hash(i) * 40);
    ctx.lineTo(x0 - 4, 140);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 16; i++) {
    const edge = i % 2 === 0 ? 18 : 150;
    ctx.beginPath();
    ctx.ellipse(30 + hash(seed + i * 2.2) * 500, edge + (hash(i + seed) - 0.5) * 10, 7 + hash(i) * 10, 4 + hash(i + 2) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(548, 48);
  ctx.lineTo(612, 90);
  ctx.lineTo(548, 132);
  ctx.closePath();
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#7a542e";
  ctx.fill();

  ctx.fillStyle = "rgba(42, 26, 12, 0.82)";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = text.split("");
  const width = Math.min(430, ctx.measureText(text).width);
  let cursor = 250 - width / 2;
  ctx.textAlign = "left";
  chars.forEach((ch, i) => {
    const wobble = (hash(seed + i * 1.7) - 0.5) * 2.2;
    ctx.globalAlpha = 0.72 + hash(seed + i) * 0.22;
    ctx.fillText(ch, cursor, 92 + wobble);
    cursor += ctx.measureText(ch).width;
  });
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#6a3a28";
  [[48, 40], [430, 42], [52, 138], [426, 136]].forEach(([nx, ny], i) => {
    ctx.beginPath();
    ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i % 2 ? "#8a4a30" : "#5a3020";
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function postTexture(seed) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#8d7d6c";
  ctx.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 46; i++) {
    const x = hash(seed + i * 1.7) * 128;
    const shade = 70 + hash(seed + i * 2.3) * 50;
    ctx.strokeStyle = "rgba(" + shade + "," + (shade - 8) + "," + (shade - 18) + "," + (0.18 + hash(i + seed) * 0.28) + ")";
    ctx.lineWidth = 1 + hash(i * 3.1) * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 4, 160, x - 5, 340, x + 2, 512);
    ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = "rgba(168, 156, 140," + (0.08 + hash(seed + i) * 0.12) + ")";
    ctx.fillRect(hash(seed + i * 4.2) * 110, hash(seed + i * 5.5) * 480, 10 + hash(i) * 16, 18 + hash(i + 2) * 40);
  }
  ctx.strokeStyle = "rgba(48, 40, 34, 0.72)";
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 7; i++) {
    const x0 = 12 + hash(seed + i * 8.1) * 100;
    ctx.beginPath();
    ctx.moveTo(x0, 20 + hash(i) * 40);
    ctx.lineTo(x0 + (hash(i + 3) - 0.5) * 10, 180 + hash(i + 1) * 80);
    ctx.lineTo(x0 + (hash(i + 5) - 0.5) * 14, 360 + hash(i + 2) * 90);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2, 1.6);
  tex.needsUpdate = true;
  return tex;
}

function roughPostGeometry(seed) {
  const geo = new THREE.CylinderGeometry(0.1, 0.145, 1.78, 9, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;
    const bark = 1 + 0.06 * Math.sin(ang * 5 + seed) + 0.035 * Math.sin(ang * 9 - y * 3 + seed);
    pos.setX(i, x * bark);
    pos.setZ(i, z * bark);
    if (y > 0.72) {
      const cut = 0.05 * Math.sin(ang * 3 + seed * 2) + 0.035 * Math.sin(ang * 7 - seed);
      pos.setY(i, y + cut);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function makeSign(text, arrow, seed) {
  const group = new THREE.Group();
  group.name = "date-sign";
  const wood = new THREE.MeshStandardMaterial({
    map: postTexture(seed),
    color: 0xe4d8c8,
    roughness: 0.94,
    metalness: 0.02,
    emissive: 0x6a5e52,
    emissiveIntensity: 0.16,
  });

  const lean = 0.07 + (hash(seed) - 0.5) * 0.1;
  const tilt = (hash(seed + 2) - 0.5) * 0.1;
  const post = new THREE.Mesh(roughPostGeometry(seed), wood);
  post.position.y = 0.86;
  post.rotation.z = lean * (hash(seed + 6) > 0.5 ? 1 : -1);
  post.rotation.x = tilt;
  group.add(post);

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 0.7),
    new THREE.MeshBasicMaterial({ map: signTexture(text, seed), transparent: true, toneMapped: false, side: THREE.DoubleSide })
  );
  face.position.set(0, 1.5, 0.06);
  face.rotation.z = (hash(seed + 4) - 0.5) * 0.08;
  group.add(face);
  const back = face.clone();
  back.position.z = -0.06;
  back.rotation.y = Math.PI;
  group.add(back);

  const nailMat = new THREE.MeshStandardMaterial({ color: 0x6a4030, roughness: 0.55, metalness: 0.45 });
  for (const ny of [1.62, 1.36]) {
    const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 6), nailMat);
    nail.rotation.x = Math.PI / 2;
    nail.position.set(arrow * 0.18, ny, 0.05);
    group.add(nail);
  }
  group.rotation.y = (hash(seed + 8) - 0.5) * 0.18;
  return group;
}

function groundFile(era) {
  const name = era === "Hominid Era" ? "hominids" : era === "Early Civilizations" ? "earlycivs" : era.toLowerCase();
  return new URL("../textures/" + name + "_ground_diff.webp", import.meta.url).href;
}

function cliffNoise(x, r, side) {
  return Math.sin(x * 0.37 + r * 1.9 + side * 1.4) * 0.55
    + Math.sin(x * 0.91 + r * 2.7 - side) * 0.32
    + Math.sin(x * 1.85 + r * 0.8 + side * 2.2) * 0.18
    + (hash(x * 0.73 + r * 3.1 + side * 5.5) - 0.5) * 0.42;
}

function buildCliff(startX, endX, shoreHalf, surface, rockMat, tier) {
  const steps = tier === "phone" ? 320 : 460;
  const rows = [
    { y: surface + 0.12, inset: -0.18, jag: 1.05, lip: 0.42 },
    { y: surface - 0.85, inset: 0.22, jag: 1.15, lip: 0.2 },
    { y: surface - 1.9, inset: -0.62, jag: 1.35, lip: 0.12 },
    { y: surface - 3.15, inset: 0.55, jag: 0.88, lip: 0.08 },
    { y: 6.4, inset: 0.12, jag: 1.05, lip: 0.06 },
    { y: 3.3, inset: 0.78, jag: 0.82, lip: 0.04 },
    { y: 0.7, inset: 1.22, jag: 0.62, lip: 0.02 },
    { y: -1.9, inset: 1.55, jag: 0.4, lip: 0 },
  ];
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const pushVert = (x, y, z, cr, cg, cb) => {
    positions.push(x, y, z);
    colors.push(cr, cg, cb);
    uvs.push(x * 0.28, y * 0.22);
    return positions.length / 3 - 1;
  };
  for (const side of [-1, 1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const x = startX + ((endX - startX) * i) / steps;
      const half = shoreHalf(x);
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const n = cliffNoise(x, r, side);
        const z = side * (half + row.inset + n * row.jag);
        const y = row.y + n * row.lip + Math.sin(x * 1.15 + r * 1.4 + side) * 0.12;
        const band = y < 0.6 ? 0.48 : y < 3.4 ? 0.7 : y < surface - 2.4 ? 0.92 : 1.12;
        const grit = 0.9 + 0.14 * Math.sin(x * 1.7 + y * 0.8 + side);
        let wet = 0;
        if (y < 0.2) wet = 1;
        else if (y < 2.2) wet = (2.2 - y) / 2.0;
        const dark = 1 - 0.38 * wet;
        pushVert(
          x,
          y,
          z,
          Math.min(1.25, (0.58 + band * 0.3) * grit * dark),
          Math.min(1.18, (0.55 + band * 0.28) * grit * dark),
          Math.min(1.12, (0.5 + band * 0.24) * grit * dark)
        );
      }
    }
    for (let i = 0; i < steps; i++) {
      for (let r = 0; r < rows.length - 1; r++) {
        const a = base + i * rows.length + r;
        const b = a + rows.length;
        const c = a + 1;
        const d = b + 1;
        if (side > 0) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, rockMat);
  mesh.name = "long-walk-cliff";
  rockMat.vertexColors = true;
  return mesh;
}

function scatterCliffRocks(group, startX, endX, shoreHalf, surface, tier) {
  const phone = tier === "phone";
  const step = phone ? 5.4 : 3.6;
  const rocks = [];
  for (let x = startX + 4; x < endX - 4; x += step) {
    for (const side of [-1, 1]) {
      if (hash(x * 1.9 + side * 4) < 0.28) continue;
      const half = shoreHalf(x);
      const drop = 0.4 + hash(x * 2.7 + side) * 2.6;
      rocks.push({
        x: x + (hash(x * 3.3 + side) - 0.5) * 1.4,
        y: surface - drop,
        z: side * (half + 0.15 + hash(x * 4.1 + side) * 0.7),
        sx: 0.55 + hash(x * 5.2 + side) * 0.7,
        sy: 0.38 + hash(x * 6.4 + side) * 0.55,
        sz: 0.42 + hash(x * 2.2 + side) * 0.5,
        rx: hash(x + side) * 1.2,
        ry: hash(x * 1.4) * Math.PI,
      });
    }
  }
  if (!rocks.length) return;
  const geo = new THREE.DodecahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a9084, roughness: 0.96, metalness: 0.03 });
  new THREE.TextureLoader().load(new URL("../assets/textures/rock_diff.webp", import.meta.url).href, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1.6, 1.6);
    mat.map = tex;
    mat.needsUpdate = true;
  });
  const mesh = new THREE.InstancedMesh(geo, mat, rocks.length);
  mesh.name = "long-walk-cliff-rocks";
  const dummy = new THREE.Object3D();
  rocks.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.rx, p.ry, p.rx * 0.4);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
}

function buildGroundStrip(startX, endX, shoreHalf, surface, tier) {
  const steps = tier === "phone" ? 200 : 300;
  const across = 10;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = startX + (endX - startX) * t;
    const half = Math.max(1.4, shoreHalf(x) - 0.08);
    for (let j = 0; j <= across; j++) {
      const v = j / across;
      const z = -half + v * half * 2;
      const edge = Math.abs(v - 0.5) * 2;
      const y = surface + 0.12 - edge * edge * 0.16;
      positions.push(x, y, z);
      uvs.push(t, v);
    }
  }
  const stride = across + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0,
    emissive: 0xffffff,
    emissiveIntensity: 0.22,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "long-walk-ground";
  mesh.userData.longWalkGround = true;
  return mesh;
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function tilePixels(img) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return { w: img.width, h: img.height, data: ctx.getImageData(0, 0, img.width, img.height).data };
}

function sampleTile(tile, u, v) {
  const x = ((Math.floor(u) % tile.w) + tile.w) % tile.w;
  const y = ((Math.floor(v) % tile.h) + tile.h) % tile.h;
  const i = (y * tile.w + x) * 4;
  return [tile.data[i], tile.data[i + 1], tile.data[i + 2]];
}

function bakeEraGround(mat, strips, startX, endX, tier) {
  const eras = [...new Set(strips.map((s) => s.era))];
  Promise.all(eras.map((era) => loadImage(groundFile(era)).then((img) => [era, img]))).then((pairs) => {
    const tiles = new Map();
    for (const [era, img] of pairs) if (img) tiles.set(era, tilePixels(img));
    const width = tier === "phone" ? 1536 : 2560;
    const height = 192;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(width, height);
    const span = endX - startX;
    const eraAtX = (x) => {
      let idx = 0;
      for (let i = 0; i < strips.length; i++) if (x >= strips[i].left) idx = i;
      return idx;
    };
    for (let px = 0; px < width; px++) {
      const x = startX + (px / (width - 1)) * span;
      const idx = eraAtX(x);
      const strip = strips[idx];
      for (let py = 0; py < height; py++) {
        const v = py / (height - 1);
        const noise = Math.sin(x * 0.55 + v * 4.2) * 2.4 + Math.sin(x * 1.7 + v * 7.1) * 1.2;
        let eraA = strip.era;
        let eraB = strip.era;
        let mix = 0;
        const next = strips[idx + 1];
        const prev = strips[idx - 1];
        const smooth = (t) => {
          const u = Math.max(0, Math.min(1, t));
          return u * u * (3 - 2 * u);
        };
        if (next && x > strip.right + noise - BLEND) {
          eraB = next.era;
          mix = smooth((x - (strip.right + noise - BLEND)) / (BLEND * 2));
        } else if (prev && x < strip.left + noise + BLEND) {
          eraA = prev.era;
          eraB = strip.era;
          mix = smooth((x - (strip.left + noise - BLEND)) / (BLEND * 2));
        }
        const tileA = tiles.get(eraA);
        const tileB = tiles.get(eraB) || tileA;
        const u = x * 22;
        const vv = v * 180;
        const a = tileA ? sampleTile(tileA, u, vv) : [90, 80, 70];
        const b = tileB ? sampleTile(tileB, u, vv) : a;
        const o = (py * width + px) * 4;
        image.data[o] = a[0] + (b[0] - a[0]) * mix;
        image.data[o + 1] = a[1] + (b[1] - a[1]) * mix;
        image.data[o + 2] = a[2] + (b[2] - a[2]) * mix;
        image.data[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    mat.map = tex;
    mat.emissiveMap = tex;
    mat.needsUpdate = true;
  });
}

function scatterSides(group, startX, endX, shoreHalf, strips, surface, tier) {
  const phone = tier === "phone";
  const step = phone ? 4.6 : 3.1;
  const rocks = [];
  const tufts = [];
  const eraAt = (x) => {
    let era = strips[0].era;
    for (const strip of strips) if (x >= strip.left) era = strip.era;
    return era;
  };
  for (let x = startX + 5; x < endX - 5; x += step) {
    const era = eraAt(x);
    for (const side of [-1, 1]) {
      const half = shoreHalf(x);
      const z = side * (half - 1.05 - hash(x * 1.7 + side) * 0.85);
      rocks.push({
        x: x + (hash(x * 2.4 + side) - 0.5) * 0.8,
        z,
        s: 0.26 + hash(x * 3.1 + side) * 0.38,
        era,
      });
      const plant = era === "Life" || era === "Early Civilizations" || era === "Hominid Era" || era === "Modern" || era === "Earth";
      if (plant && hash(x * 4.4 + side) > 0.28) {
        tufts.push({
          x: x + 0.6,
          z: side * (half - 1.85 - hash(x + side) * 0.4),
          s: era === "Hominid Era" || era === "Earth" ? 0.8 : 1,
          color: era === "Hominid Era" ? 0xc6b15a : era === "Earth" ? 0x8a7a48 : 0x4f9a45,
        });
      }
    }
  }
  const dummy = new THREE.Object3D();
  if (rocks.length) {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8d847a, roughness: 0.95 });
    const mesh = new THREE.InstancedMesh(geo, mat, rocks.length);
    rocks.forEach((p, i) => {
      dummy.position.set(p.x, surface + 0.18, p.z);
      dummy.rotation.set(p.s, p.x, p.z);
      dummy.scale.set(p.s * 1.25, p.s * 0.62, p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  if (tufts.length) {
    const geo = new THREE.PlaneGeometry(0.24, 0.4);
    geo.translate(0, 0.2, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, tufts.length * 2);
    const color = new THREE.Color();
    tufts.forEach((p, i) => {
      color.set(p.color);
      dummy.position.set(p.x, surface + 0.1, p.z);
      dummy.rotation.set(0, p.x, 0);
      dummy.scale.setScalar(p.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i * 2, dummy.matrix);
      mesh.setColorAt(i * 2, color);
      dummy.rotation.y = p.x + Math.PI / 2;
      dummy.updateMatrix();
      mesh.setMatrixAt(i * 2 + 1, dummy.matrix);
      mesh.setColorAt(i * 2 + 1, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
  }
}

function lateralAt(s) {
  // Soft irregular S: a little wider than the earlier nearly straight line,
  // with slow changes in swing and wavelength so the bends stay gentle.
  const longAmp = 4.15 + 0.55 * Math.sin(s * 0.011 + 0.4);
  const midAmp = 1.35 + 0.4 * Math.sin(s * 0.019 + 1.5);
  return Math.sin(s * 0.036 + 0.2) * longAmp
    + Math.sin(s * 0.021 + 1.1) * midAmp
    + Math.sin(s * 0.068 + 0.7) * 0.38;
}

function lateralSlope(s) {
  const e = 0.35;
  return (lateralAt(s + e) - lateralAt(s - e)) / (2 * e);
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

  function rawS(t) {
    if (t >= ZOOM_YEARS) return ((oldest - t) / deepSpan) * deepLen;
    return deepLen + ((ZOOM_YEARS - t) / zoomSpan) * zoomLen;
  }

  const placed = events.map((event, i) => ({ event, s: rawS(event.t), i }));
  for (let i = 1; i < placed.length; i++) {
    if (placed[i].s < placed[i - 1].s + MIN_ALONG) placed[i].s = placed[i - 1].s + MIN_ALONG;
  }
  const sPad = PAD;
  const pathLen = placed[placed.length - 1].s + sPad * 2;
  for (const row of placed) row.s += sPad;

  const curve = [];
  const step = tier === "phone" ? 1.7 : 1.15;
  let cx = 0;
  for (let s = 0; s <= pathLen + step; s += step) {
    const slope = lateralSlope(s);
    const tx = Math.sqrt(Math.max(0.2, 1 - slope * slope));
    curve.push({ s, x: cx, z: lateralAt(s), tx, tz: slope });
    cx += tx * step;
  }
  const xShift = -(curve[0].x + curve[curve.length - 1].x) / 2;
  const zShift = -(curve.reduce((sum, p) => sum + p.z, 0) / curve.length);
  for (const p of curve) {
    p.x += xShift;
    p.z += zShift;
  }

  function pointAtS(s) {
    const clamped = Math.max(0, Math.min(pathLen, s));
    let lo = 0;
    let hi = curve.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (curve[mid].s <= clamped) lo = mid;
      else hi = mid;
    }
    const a = curve[lo];
    const b = curve[Math.min(curve.length - 1, lo + 1)];
    const span = b.s - a.s || 1;
    const t = Math.max(0, Math.min(1, (clamped - a.s) / span));
    const tx = a.tx + (b.tx - a.tx) * t;
    const tz = a.tz + (b.tz - a.tz) * t;
    const len = Math.hypot(tx, tz) || 1;
    return {
      s: clamped,
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      tx: tx / len,
      tz: tz / len,
    };
  }

  for (const row of placed) {
    const p = pointAtS(row.s);
    row.x = p.x;
    row.z = p.z;
    row.tx = p.tx;
    row.tz = p.tz;
  }

  const startX = Math.min(curve[0].x, curve[curve.length - 1].x) - 8;
  const endX = Math.max(curve[0].x, curve[curve.length - 1].x) + 8;
  const zoomX = (() => {
    const hit = placed.find((row) => row.event.t <= ZOOM_YEARS);
    return hit ? hit.x : pointAtS(deepLen + sPad).x;
  })();

  const group = new THREE.Group();
  group.name = "long-walk";
  group.visible = false;
  scene.add(group);

  function shoreHalf(x) {
    const wobble = Math.sin(x * 0.09) * 0.7 + Math.sin(x * 0.23 + 1.4) * 0.42 + Math.sin(x * 0.51) * 0.22;
    const end = Math.min(1, Math.max(0, (x - startX) / 9), Math.max(0, (endX - x) / 9));
    const round = 0.38 + 0.62 * Math.sin(Math.min(1, end) * Math.PI * 0.5);
    return (HALF_W + wobble) * round;
  }

  const strips = [];
  for (let i = 0; i < placed.length; i++) {
    const era = placed[i].event.era;
    const left = i === 0 ? startX : (placed[i - 1].x + placed[i].x) / 2;
    const right = i === placed.length - 1 ? endX : (placed[i].x + placed[i + 1].x) / 2;
    const last = strips[strips.length - 1];
    if (last && last.era === era) last.right = right;
    else strips.push({ era, left, right });
  }

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.93,
    metalness: 0.04,
    emissive: 0x4a453e,
    emissiveIntensity: 0.1,
    vertexColors: true,
  });
  new THREE.TextureLoader().load(new URL("../assets/textures/rock_diff.webp", import.meta.url).href, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    rockMat.map = tex;
    rockMat.needsUpdate = true;
  });
  group.add(buildCliff(startX, endX, shoreHalf, SURFACE, rockMat, tier));
  scatterCliffRocks(group, startX, endX, shoreHalf, SURFACE, tier);

  const ground = buildGroundStrip(startX, endX, shoreHalf, SURFACE, tier);
  group.add(ground);
  bakeEraGround(ground.material, strips, startX, endX, tier);
  scatterSides(group, startX, endX, shoreHalf, strips, SURFACE, tier);

  const stops = [];
  const railPts = [];
  const addRail = (s, era, stopIndex) => {
    const p = pointAtS(s);
    railPts.push({ x: p.x, z: p.z, y: SURFACE + 0.14, bridge: false, stop: stopIndex == null ? -1 : stopIndex, era, s });
  };

  const sampleStep = tier === "phone" ? 1.7 : 1.15;
  let nextStation = 0;
  addRail(0, placed[0].event.era, -1);
  for (let s = sampleStep; s < pathLen; s += sampleStep) {
    while (nextStation < placed.length && placed[nextStation].s <= s) {
      const row = placed[nextStation];
      addRail(row.s, row.event.era, nextStation);
      nextStation++;
    }
    const era = placed[Math.min(placed.length - 1, Math.max(0, nextStation - 1))].event.era;
    addRail(s, era, -1);
  }
  while (nextStation < placed.length) {
    const row = placed[nextStation];
    addRail(row.s, row.event.era, nextStation);
    nextStation++;
  }
  addRail(pathLen, placed[placed.length - 1].event.era, -1);

  placed.forEach((row, i) => {
    const event = row.event;
    const era = eraByName.get(event.era);
    const side = i % 2 === 0 ? 1 : -1;
    const nx = -row.tz;
    const nz = row.tx;
    const sx = row.x + nx * side * SIDE;
    const sz = row.z + nz * side * SIDE;
    const marker = ArchipelagoMarkers.buildMarker(event, era.color, DT.INV.has(event.n), !!DT.VIDEOS[event.n]);
    marker.position.set(sx, event.era === "Modern" ? SURFACE + 0.12 : SURFACE + 0.22, sz);
    marker.rotation.y = Math.atan2(row.x - sx, row.z - sz);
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
      walkPos: new THREE.Vector3(row.x, SURFACE + 0.14, row.z),
      keep: 2.4,
      ringOuter: 1.38,
      footprint: 1.2,
    };
    marker.userData.stop = stop;
    stops.push(stop);
    if (world.attachStationModel) world.attachStationModel(event, marker, "LongWalk");
    if (event.era === "Cosmos") CosmosStations.register(event, marker);
  });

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
    const a = rail.at(s - 0.45);
    const b = rail.at(s + 0.45);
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

  const signs = new THREE.Group();
  group.add(signs);
  const signEvery = Math.max(52, rail.len / 14);
  for (let s = 22, n = 0; s < rail.len - 16; s += signEvery, n++) {
    const p = pointAtS(s);
    const side = n % 2 === 0 ? 1 : -1;
    const nx = -p.tz;
    const nz = p.tx;
    const sign = makeSign(formatYears(yearsAtS(s)), side, n + 1.3);
    sign.position.set(p.x + nx * side * 2.85, SURFACE + 0.1, p.z + nz * side * 2.85);
    sign.rotation.y = Math.atan2(p.x - sign.position.x, p.z - sign.position.z);
    signs.add(sign);
  }
  const zoomS = (() => {
    const hit = placed.find((row) => row.event.t <= ZOOM_YEARS);
    return hit ? hit.s : deepLen + sPad;
  })();
  const zp = pointAtS(zoomS);
  const scaleSign = makeSign("Last 10 million years expanded", -1, 9.1);
  scaleSign.position.set(zp.x + zp.tz * 2.95, SURFACE + 0.1, zp.z - zp.tx * 2.95);
  scaleSign.rotation.y = Math.atan2(zp.x - scaleSign.position.x, zp.z - scaleSign.position.z);
  signs.add(scaleSign);

  function yearsAtS(s) {
    if (placed.length === 1) return placed[0].event.t;
    if (s <= placed[0].s) return placed[0].event.t;
    if (s >= placed[placed.length - 1].s) return placed[placed.length - 1].event.t;
    for (let i = 1; i < placed.length; i++) {
      if (s <= placed[i].s) {
        const a = placed[i - 1];
        const b = placed[i];
        const t = (s - a.s) / Math.max(1e-4, b.s - a.s);
        return a.event.t + (b.event.t - a.event.t) * t;
      }
    }
    return placed[placed.length - 1].event.t;
  }

  function yearsAtX(x) {
    let best = placed[0];
    let bd = Infinity;
    for (const row of placed) {
      const d = Math.abs(row.x - x);
      if (d < bd) { bd = d; best = row; }
    }
    return best.event.t;
  }

  function yearsPerStep(s) {
    const a = yearsAtS(s);
    const b = yearsAtS(s + 0.8);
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
    return x >= startX - 1 && x <= endX + 1 && Math.abs(z) <= shoreHalf(x) + 0.8;
  }

  function syncModels(px, phone) {
    const near = phone ? 42 : 70;
    const far = phone ? 78 : 140;
    for (const stop of stops) {
      const d = Math.abs(stop.walkPos.x - px);
      const spec = stop.modelSpec;
      if (d <= near) {
        if (stop.event.era === "Cosmos") CosmosStations.load();
        if (spec && spec.state !== "mounted" && spec.state !== "loading") IslandModels.loadStationModel(spec);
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
    length: rail.len,
    contains,
    eraAt,
    yearsAtX,
    yearsAtS,
    yearsPerStep,
    formatYears,
    syncModels,
    setVisible(on) { group.visible = !!on; },
  };
}
