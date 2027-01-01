/* Ocean, islands, bridges, and the traveler. */
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { ArchipelagoMarkers } from "./markers.js";
import { createRockMaterial, createTerrainMaterial, createSandMaterial, rememberMoon, rememberBridgeMaterial, rememberWater, loadSurfaces } from "./materials.js";
import { buildNature } from "./nature.js";
import { IslandModels } from "./modelLoader.js";
import { CosmosStations } from "./cosmosStations.js";
import { LucyViewer } from "./lucyViewer.js";
import { OVERRIDES } from "./overrides.js";
import { rebuildEraPath, loadPathSurfaces } from "./path.js";
import { buildLongWalk } from "./longWalk.js";
let ArchipelagoWorld;
(function () {
  const SURFACE = 11.2;
  const SLOTS = [
    { x: -1.4, z: 0.05 },
    { x: -0.62, z: -1.05 },
    { x: 0.42, z: -1.35 },
    { x: 1.42, z: -0.12 },
    { x: 0.72, z: 1.02 },
    { x: -0.48, z: 1.2 },
  ];
  const TOPS = {
    Cosmos: ["#14182e", 0.18],
    Earth: ["#8a4030", 0.2],
    Life: ["#3c9a4e", 0.16],
    "Hominid Era": ["#c4924e", 0.12],
    "Early Civilizations": ["#5aaa3a", 0.14],
    Modern: ["#161822", 0.08],
  };

  function layoutPoints(n) {
    const gap = 8.4;
    const cols = Math.max(3, Math.ceil(Math.sqrt(n * 0.9)));
    const rows = Math.ceil(n / cols);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols);
      const colIn = i % cols;
      const colsThis = Math.min(cols, n - row * cols);
      const col = row % 2 ? colsThis - 1 - colIn : colIn;
      const x = (col - (colsThis - 1) / 2) * gap;
      const z = (row - (rows - 1) / 2) * gap;
      pts.push(new THREE.Vector3(x, SURFACE, z));
    }
    const min = 7.6;
    for (let iter = 0; iter < 18; iter++) {
      let moved = false;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          let dx = pts[j].x - pts[i].x;
          let dz = pts[j].z - pts[i].z;
          const d = Math.hypot(dx, dz) || 0.0001;
          if (d < min) {
            const push = (min - d) / 2 + 0.02;
            dx /= d;
            dz /= d;
            pts[i].x -= dx * push;
            pts[i].z -= dz * push;
            pts[j].x += dx * push;
            pts[j].z += dz * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    return pts;
  }

  function rockMaterial() {
    return createRockMaterial();
  }

  /* Hominid Era layout: one wavy lazy-S expedition trail from the Life bridge
     to the Early Civilizations bridge. Other islands keep the original grid. */
  function hominidFrame(isl, life, civ) {
    const toLife = { x: life.cx - isl.cx, z: life.cz - isl.cz };
    const toCiv = { x: civ.cx - isl.cx, z: civ.cz - isl.cz };
    const lifeLen = Math.hypot(toLife.x, toLife.z) || 1;
    const civLen = Math.hypot(toCiv.x, toCiv.z) || 1;
    toLife.x /= lifeLen; toLife.z /= lifeLen;
    toCiv.x /= civLen; toCiv.z /= civLen;
    const westLen = Math.hypot(toLife.x + toCiv.x, toLife.z + toCiv.z) || 1;
    const west = { x: (toLife.x + toCiv.x) / westLen, z: (toLife.z + toCiv.z) / westLen };
    const east = { x: -west.x, z: -west.z };
    const nsLen = Math.hypot(toCiv.x - toLife.x, toCiv.z - toLife.z) || 1;
    const ns = { x: (toCiv.x - toLife.x) / nsLen, z: (toCiv.z - toLife.z) / nsLen };
    return { toLife, toCiv, east, ns };
  }
  function hominidPoint(east, ns, e, n) {
    return { x: east.x * e + ns.x * n, z: east.z * e + ns.z * n };
  }
  function hominidToFrame(east, ns, p) {
    return { e: p.x * east.x + p.z * east.z, n: p.x * ns.x + p.z * ns.z };
  }
  function applyHominidScenicTrail(islands) {
    const isl = islands.find((item) => item.name === "Hominid Era");
    const life = islands.find((item) => item.name === "Life");
    const civ = islands.find((item) => item.name === "Early Civilizations");
    if (!isl || !life || !civ) return;

    // Grow the island and slide it east so the other five islands stay put
    // while the 21 stations get a wide trail with room inside the rim.
    isl.walk = 54;
    isl.rockR = isl.walk + 1.1;
    if (isl.cx < 128) isl.cx = 128;

    const frame = hominidFrame(isl, life, civ);
    const gateR = isl.walk - 4.2;
    const inGate = { x: frame.toLife.x * gateR, z: frame.toLife.z * gateR };
    const outGate = { x: frame.toCiv.x * gateR, z: frame.toCiv.z * gateR };
    const inn = hominidToFrame(frame.east, frame.ns, inGate);
    const out = hominidToFrame(frame.east, frame.ns, outGate);
    const P = (e, n) => hominidPoint(frame.east, frame.ns, e, n);
    const trailR = isl.walk - 8.2;
    const clampTrail = (p) => {
      const r = Math.hypot(p.x, p.z);
      if (r <= trailR || r < 1e-4) return p;
      const s = trailR / r;
      return { x: p.x * s, z: p.z * s };
    };
    const samplesEN = [];
    // Wavy lazy S from the Life bridge to the Early Civilizations bridge.
    // The upper curve sweeps east, the lower curve drifts west, and gentle
    // waviness keeps the park-trail feel without straight bars or hairpins.
    const nSpan = out.n - inn.n;
    const waypoints = [
      inGate,
      P(inn.e + 16, inn.n + nSpan * 0.05),
      P(-2, inn.n + nSpan * 0.12),
      P(16, inn.n + nSpan * 0.20),
      P(30, inn.n + nSpan * 0.30),
      P(37.5, inn.n + nSpan * 0.42),
      P(32, inn.n + nSpan * 0.52),
      P(16, inn.n + nSpan * 0.60),
      P(-2, inn.n + nSpan * 0.68),
      P(-18, inn.n + nSpan * 0.76),
      P(-31, inn.n + nSpan * 0.84),
      P(out.e + 10, out.n - nSpan * 0.06),
      outGate,
    ].map(clampTrail);
    const guide = new THREE.CatmullRomCurve3(
      waypoints.map((p) => new THREE.Vector3(p.x, 0, p.z)),
      false,
      "centripetal",
      0.5
    );
    const guidePts = guide.getSpacedPoints(150);
    samplesEN.push(clampTrail(inGate));
    for (let i = 1; i < guidePts.length - 1; i++) {
      const prev = guidePts[i - 1];
      const next = guidePts[i + 1];
      let tx = next.x - prev.x, tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const t = i / (guidePts.length - 1);
      const env = Math.sin(Math.PI * t);
      const wave = env * (3.0 * Math.sin(t * Math.PI * 4.6 + 0.4) + 1.35 * Math.sin(t * Math.PI * 8.0 - 0.5));
      const p = clampTrail({ x: guidePts[i].x - tz * wave, z: guidePts[i].z + tx * wave });
      const last = samplesEN[samplesEN.length - 1];
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.28) continue;
      samplesEN.push(p);
    }
    samplesEN.push(clampTrail(outGate));
    const curve = new THREE.CatmullRomCurve3(
      samplesEN.map((p) => new THREE.Vector3(p.x, 0, p.z)),
      false,
      "centripetal",
      0.5
    );
    const length = curve.getLength();
    const samples = curve.getSpacedPoints(Math.max(120, Math.round(length * 2.4)));
    const cum = [0];
    for (let i = 1; i < samples.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(samples[i].x - samples[i - 1].x, samples[i].z - samples[i - 1].z));
    }
    const pathLen = cum[cum.length - 1] || length;
    function atS(s) {
      s = Math.max(0, Math.min(pathLen, s));
      for (let i = 1; i < cum.length; i++) {
        if (cum[i] >= s) {
          const span = cum[i] - cum[i - 1] || 1;
          const t = (s - cum[i - 1]) / span;
          return {
            x: samples[i - 1].x + (samples[i].x - samples[i - 1].x) * t,
            z: samples[i - 1].z + (samples[i].z - samples[i - 1].z) * t,
          };
        }
      }
      const last = samples[samples.length - 1];
      return { x: last.x, z: last.z };
    }

    const n = isl.events.length;
    const inset = 14;
    const s0 = inset;
    const s1 = Math.max(s0 + 1, pathLen - inset);
    // Stand far enough off the trail that a phone close-up frames the whole bust and pedestal.
    const offset = 6.5;
    const samplesS = [];
    for (let i = 0; i < n; i++) samplesS.push(n > 1 ? s0 + ((s1 - s0) * i) / (n - 1) : (s0 + s1) / 2);

    let lastSide = 0;
    function placeAt(s) {
      const p = atS(s);
      const ahead = atS(Math.min(pathLen, s + 1.1));
      const back = atS(Math.max(0, s - 1.1));
      let tx = ahead.x - back.x, tz = ahead.z - back.z;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const px = -tz, pz = tx;
      const rim = isl.walk - 12;
      const cand = (sgn) => {
        let use = offset;
        let x = p.x + px * sgn * use;
        let z = p.z + pz * sgn * use;
        const r = Math.hypot(x, z);
        if (r > rim) {
          use = Math.max(5.4, offset - (r - rim));
          x = p.x + px * sgn * use;
          z = p.z + pz * sgn * use;
        }
        return { x, z, r: Math.hypot(x, z), inside: Math.hypot(x, z) <= rim + 0.05 };
      };
      const plus = cand(1);
      const minus = cand(-1);
      // Prefer the inland side so exhibits stay inside the rim on the outer bends.
      let sgn = plus.r <= minus.r ? 1 : -1;
      if (lastSide && ((lastSide > 0 && minus.inside) || (lastSide < 0 && plus.inside))) {
        const keep = lastSide > 0 ? plus : minus;
        const other = lastSide > 0 ? minus : plus;
        if (keep.inside || keep.r <= other.r) sgn = lastSide;
      }
      if (sgn > 0 && !plus.inside && minus.inside) sgn = -1;
      if (sgn < 0 && !minus.inside && plus.inside) sgn = 1;
      lastSide = sgn;
      const chosen = sgn > 0 ? plus : minus;
      return { p, x: chosen.x, z: chosen.z };
    }

    for (let iter = 0; iter < 28; iter++) {
      let moved = false;
      for (let i = 1; i < n; i++) {
        const a = placeAt(samplesS[i - 1]);
        const b = placeAt(samplesS[i]);
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d < 9.6) {
          const gap = (9.6 - d) * 0.55;
          samplesS[i - 1] = Math.max(s0, samplesS[i - 1] - gap);
          samplesS[i] = Math.min(s1, samplesS[i] + gap);
          moved = true;
        }
      }
      if (!moved) break;
    }

    const local = [];
    const walk = [];
    lastSide = 0;
    for (let i = 0; i < n; i++) {
      const placed = placeAt(samplesS[i]);
      const station = new THREE.Vector3(placed.x, SURFACE, placed.z);
      station.rot = Math.atan2(placed.p.x - placed.x, placed.p.z - placed.z);
      local.push(station);
      walk.push({ x: placed.p.x, z: placed.p.z });
    }
    // Push any remaining close pairs apart while keeping each exhibit beside its trail stop.
    for (let iter = 0; iter < 24; iter++) {
      let moved = false;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = local[j].x - local[i].x;
          let dz = local[j].z - local[i].z;
          const d = Math.hypot(dx, dz) || 0.0001;
          if (d >= 8.8) continue;
          const push = (8.8 - d) / 2 + 0.02;
          dx /= d; dz /= d;
          local[i].x -= dx * push; local[i].z -= dz * push;
          local[j].x += dx * push; local[j].z += dz * push;
          moved = true;
        }
      }
      for (let i = 0; i < n; i++) {
        const rim = isl.walk - 12;
        const r = Math.hypot(local[i].x, local[i].z);
        if (r > rim) {
          local[i].x *= rim / r;
          local[i].z *= rim / r;
        }
        const wx = walk[i].x, wz = walk[i].z;
        let sx = local[i].x - wx, sz = local[i].z - wz;
        const sd = Math.hypot(sx, sz) || 0.0001;
        if (sd < 5.8 || sd > 7.4) {
          sx /= sd; sz /= sd;
          const beside = sd < 5.8 ? 5.8 : 7.4;
          local[i].x = wx + sx * beside;
          local[i].z = wz + sz * beside;
        }
        const rr = Math.hypot(local[i].x, local[i].z);
        if (rr > rim) {
          local[i].x *= rim / rr;
          local[i].z *= rim / rr;
        }
        local[i].rot = Math.atan2(wx - local[i].x, wz - local[i].z);
      }
      if (!moved) break;
    }
    isl.local = local;
    isl.hominidWalk = walk;
    isl.hominidTrail = samples.map((p) => ({ x: p.x, z: p.z }));
  }

  /* Rocky-shore pass: each island is a solid craggy landmass that flares OUTWARD as it
     descends from the walkable rim through the waterline and deep below it, instead of the
     old underside that pinched inward into a floating saucer. */
  const WATER_Y = 0;
  function shoreShape(a, seed) {
    // Multi-frequency headlands (+) and coves (-), roughly 0.84 .. 1.16.
    return 1 + 0.06 * Math.sin(a * 2 + seed * 0.9) + 0.04 * Math.sin(a * 3.3 - seed * 1.7)
      + 0.025 * Math.sin(a * 5.1 + seed * 0.4) + 0.015 * Math.sin(a * 8.7 - seed * 2.3);
  }
  // [radius factor, y, shore-shape strength, ledge jitter]
  const SHORE_PROFILE = [
    [1.36, -24, 1.0, 0],
    [1.33, -12, 1.0, 0],
    [1.3, -5, 1.0, 1],
    [1.27, -1.4, 1.0, 1],
    [1.26, -0.2, 1.0, 1],   // waterline
    [1.25, 0.6, 0.95, 1],
    [1.18, 1.0, 0.9, 1],    // ledge
    [1.17, 2.2, 0.85, 1],
    [1.11, 2.6, 0.8, 1],    // ledge
    [1.1, 3.9, 0.7, 1],
    [1.05, 4.3, 0.6, 1],    // ledge
    [1.04, 5.6, 0.5, 0],
    [1.05, 6.4, 0.45, 0],
    [0.98, SURFACE - 2.2, 0.8, 0],
    [0.86, SURFACE - 0.15, 1.0, 0],
    [0.45, SURFACE - 1.4, 0, 0],
    [0.01, SURFACE - 2.2, 0, 0],
  ];
  function shoreRadiusAt(radius, seed, a, y) {
    // Interpolate the profile radius at height y (local), including shore shape.
    let f = SHORE_PROFILE[0][0], k = SHORE_PROFILE[0][2];
    for (let i = 1; i < SHORE_PROFILE.length; i++) {
      const p0 = SHORE_PROFILE[i - 1], p1 = SHORE_PROFILE[i];
      if (y >= p0[1] && y <= p1[1]) {
        const t = (y - p0[1]) / ((p1[1] - p0[1]) || 1);
        f = p0[0] + (p1[0] - p0[0]) * t;
        k = p0[2] + (p1[2] - p0[2]) * t;
        break;
      }
    }
    const shape = shoreShape(a, seed);
    return radius * f * (1 + (shape - 1) * k);
  }

  function makeRock(radius, seed) {
    const pts = [new THREE.Vector2(0.01, -24)];
    for (const p of SHORE_PROFILE) pts.push(new THREE.Vector2(radius * p[0], p[1]));
    const geo = new THREE.LatheGeometry(pts, 112);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      if (r < 0.02) continue;
      // Find this profile ring.
      let ring = SHORE_PROFILE[0];
      let best = 1e9;
      for (const p of SHORE_PROFILE) {
        const d = Math.abs(p[1] - y) + Math.abs(radius * p[0] - r) * 0.5;
        if (d < best) { best = d; ring = p; }
      }
      if (y > SURFACE - 0.3 && ring[1] < SURFACE - 1) ring = SHORE_PROFILE[SHORE_PROFILE.length - 1];
      const wobble = shoreShape(a, seed);
      const edge = Math.min(1, r / radius);
      const k = ring[2] * (ring[1] > SURFACE - 3 ? edge : 1);
      let f = 1 + (wobble - 1) * k;
      // Legacy rim wobble removed: it flared the top lip wider than the rocky ledge below,
      // leaving an undercut overhang. The lip now follows the shore shape and slopes
      // smoothly outward from the plateau down into the sea.
      if (ring[3]) {
        // Rugged broken ledges: small angular chips in and out.
        f *= 1 + 0.035 * Math.sin(a * 17 + ring[1] * 2.3 + seed) + 0.02 * Math.sin(a * 29 - ring[1] + seed * 3);
      }
      pos.setX(i, x * f);
      pos.setZ(i, z * f);
      if (ring[3]) pos.setY(i, y + 0.22 * Math.sin(a * 7 + ring[1] * 1.7 + seed) + 0.12 * Math.sin(a * 13 - seed));
      else if (y < SURFACE - 0.2 && y > 5) pos.setY(i, y + 0.25 * Math.sin(a * 4 + seed) * edge);
    }
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      const band = y < 0.5 ? 0.45 : y < 3.2 ? 0.7 : y < SURFACE - 3 ? 1 : 1.25;
      const grit = 0.92 + 0.12 * Math.sin(a * 6 + y);
      let cr = Math.min(1.2, (0.62 + band * 0.28) * grit);
      let cg = Math.min(1.15, (0.58 + band * 0.26) * grit);
      let cb = Math.min(1.1, (0.55 + band * 0.22) * grit);
      // Wet-rock darkening: damp band just above the waterline, darker wet rock below it.
      let wet = 0;
      if (y < WATER_Y - 0.6) wet = 1;
      else if (y < WATER_Y + 1.8) wet = (WATER_Y + 1.8 - y) / 2.4;
      const dark = 1 - 0.42 * wet;
      cr *= dark; cg *= dark; cb *= dark * (1 - 0.04 * wet);
      colors[i * 3] = cr;
      colors[i * 3 + 1] = cg;
      colors[i * 3 + 2] = cb;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.userData.shoreRadiusAt = (a, y) => shoreRadiusAt(radius, seed, a, y);
    return geo;
  }

  function flowMaterial(colorA, colorB) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: new THREE.Color(colorA) },
        uB: { value: new THREE.Color(colorB) },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uA;
        uniform vec3 uB;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float dash = 0.35 + 0.65 * smoothstep(0.25, 0.75, fract(vUv.y * 7.0 - uTime * 0.18));
          vec3 col = mix(uA, uB, clamp(vUv.y, 0.0, 1.0)) * dash;
          gl_FragColor = vec4(col, 0.95);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
  }

  function addRibbon(scene, points, colorA, colorB, radius, flowMats, tension) {
    if (points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", tension == null ? 0.5 : tension);
    const geo = new THREE.TubeGeometry(curve, Math.max(12, points.length * 8), radius, 5, false);
    const mat = flowMaterial(colorA, colorB);
    flowMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    scene.add(mesh);
    return mesh;
  }

  function rand(seed) {
    let s = (Math.floor(seed * 9973) || 1) >>> 0;
    return function () {
      s = (Math.imul(s, 16807) + 1) >>> 0;
      return s / 4294967296;
    };
  }
  function segDist(px, pz, a, b) {
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz || 1;
    let t = ((px - a.x) * abx + (pz - a.z) * abz) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a.x + abx * t), pz - (a.z + abz * t));
  }
  // True when a local-space point sits in the cleared corridor along the island trail.
  function inCorridor(local, x, z, pad) {
    const route = local && local.route;
    if (!route) return false;
    for (let i = 1; i < route.length; i++) {
      if (segDist(x, z, route[i - 1], route[i]) < pad) return true;
    }
    return false;
  }
  function clearSpot(local, radius, next, minDist) {
    for (let t = 0; t < 48; t++) {
      const a = next() * Math.PI * 2;
      const r = Math.sqrt(next()) * radius * 0.7;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      let ok = true;
      for (const p of local) {
        if (Math.hypot(p.x - x, p.z - z) < minDist) ok = false;
      }
      if (ok && inCorridor(local, x, z, 3.6)) ok = false;
      if (ok) return { x, z };
    }
    return null;
  }
  function makeTerrain(radius, hex, seed, era) {
    const geo = new THREE.CircleGeometry(radius * 0.78, 56);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const base = new THREE.Color(hex);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const n = Math.sin(x * 0.33 + seed) * Math.cos(z * 0.29 - seed) * 0.32 + Math.sin((x + z) * 0.85 + seed) * 0.12;
      const edge = Math.min(1, Math.hypot(x, z) / (radius * 0.78));
      pos.setY(i, SURFACE + 0.12 + n * (1 - edge * edge));
      let shade = 0.95 + 0.4 * (0.5 + 0.5 * Math.sin(x * 1.4 + z * 1.1 + seed));
      const col = base.clone();
      if (era === "Earth" && Math.sin(x * 0.8 + seed) * Math.cos(z * 0.7) > 0.45) col.set("#ff6a22");
      if (era === "Cosmos") col.lerp(new THREE.Color("#6d7dff"), 0.35);
      if (era === "Hominid Era" && shade > 1.02) col.lerp(new THREE.Color("#c4a15a"), 0.45);
      col.multiplyScalar(shade);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const tuv = geo.attributes.uv;
    if (tuv) {
      {
        // Every island: planar 0..1 UVs across the whole disc so one unique,
        // non-repeating organic ground map covers the island with zero tiling.
        const Rt = radius * 0.78;
        for (let i = 0; i < pos.count; i++) tuv.setXY(i, pos.getX(i) / (2 * Rt) + 0.5, pos.getZ(i) / (2 * Rt) + 0.5);
      }
      tuv.needsUpdate = true;
    }
    return new THREE.Mesh(geo, createTerrainMaterial(era, hex));
  }
  const grassMats = [];
  function addGrass(group, local, radius, count, era) {
    const geo = new THREE.PlaneGeometry(0.07, 0.36, 1, 2);
    geo.translate(0, 0.18, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: era === "Hominid Era" ? 0xd2b15a : 0x3f9a3e,
      roughness: 0.9,
      side: THREE.DoubleSide,
      emissive: era === "Hominid Era" ? 0x5a4010 : 0x143010,
      emissiveIntensity: 0.12,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      shader.vertexShader = "uniform float uTime;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.x += sin(uTime * 1.7 + transformed.y * 4.0) * transformed.y * 0.22;"
      );
      mat.userData.shader = shader;
    };
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.userData.scenery = true;
    const dummy = new THREE.Object3D();
    let placed = 0;
    let s = count * 19 + 5;
    const rnd = () => {
      s = (Math.imul(s, 16807) + 3) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < count * 4 && placed < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * radius;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      let ok = true;
      for (const p of local) if (Math.hypot(p.x - x, p.z - z) < 1.7) ok = false;
      if (ok && inCorridor(local, x, z, 1.9)) ok = false;
      if (!ok) continue;
      dummy.position.set(x, SURFACE, z);
      dummy.rotation.y = rnd() * Math.PI;
      dummy.scale.set(0.8 + rnd() * 0.4, 0.55 + rnd() * 0.7, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed++, dummy.matrix);
    }
    mesh.count = Math.max(1, placed);
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    grassMats.push(mat);
  }
  const natureSpots = {};
  function hero(isl, group, tier) {
    const coarse = tier === "phone" || tier === true;
    const name = isl.name;
    const local = isl.local;
    const R = isl.rockR;
    const next = rand(isl.index * 17 + 3);
    const add = (mesh) => {
      mesh.traverse((o) => {
        o.userData.scenery = true;
      });
      group.add(mesh);
      return mesh;
    };
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a3a24 });
    // Toy ball-on-stick trees and cone ferns are replaced by real foliage (see nature.js).
    const spots = (natureSpots[name] = natureSpots[name] || { trees: [], ferns: [], group, isl });
    function tree(x, z, s) {
      spots.trees.push({ x, z, s });
    }
    function fern(x, z, s) {
      spots.ferns.push({ x, z, s });
    }
    // Cosmos station landmarks carry the island identity. The old island-wide
    // spiral and center core sat across neighboring pedestals and visually
    // merged with the Milky Way station, so Cosmos keeps a clear dark ground.
    if (name === "Earth") {
      const vol = new THREE.Mesh(new THREE.ConeGeometry(3.2, 4.4, 8), new THREE.MeshLambertMaterial({ color: 0x3a241c, emissive: 0x4a180c, emissiveIntensity: 0.25 }));
      vol.position.set(-1.2, SURFACE + 2.1, 0.4);
      add(vol);
      const crater = new THREE.Mesh(new THREE.CircleGeometry(0.7, 10), new THREE.MeshBasicMaterial({ color: 0xff5a18 }));
      crater.rotation.x = -Math.PI / 2;
      crater.position.set(-1.2, SURFACE + 4.35, 0.4);
      add(crater);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const len = 4 + (i % 3);
        const crack = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.18), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff4a12 : 0xffb15a }));
        crack.position.set(Math.cos(a) * 2.4, SURFACE + 0.12, Math.sin(a) * 2.4);
        crack.rotation.y = -a;
        add(crack);
      }
      const moon = new THREE.Mesh(new THREE.SphereGeometry(2.6, 28, 20), new THREE.MeshStandardMaterial({ color: 0xd9dde6, roughness: 0.95 }));
      moon.position.set(2.2, SURFACE + 11.5, -1.4);
      moon.name = "hero-moon";
      rememberMoon(moon);
      add(moon);
    } else if (name === "Life") {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(2.4, 22), new THREE.MeshBasicMaterial({ color: 0x1a6e86, transparent: true, opacity: 0.9 }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(-2.2, SURFACE + 0.08, 1.4);
      add(pool);
      const nTrees = coarse ? 5 : 9;
      for (let i = 0; i < nTrees; i++) {
        const spot = clearSpot(local, R, next, 3.2);
        if (!spot) continue;
        if (i % 2) fern(spot.x, spot.z, 1.3 + next());
        else tree(spot.x, spot.z, 1.1 + next() * 0.8);
      }
      const dino = ArchipelagoMarkers.buildMarker({ n: "First dinosaurs" }, isl.color, false, false);
      dino.position.set(1.6, SURFACE, -1.4);
      dino.scale.setScalar(2.6);
      dino.rotation.y = 0.7;
      dino.traverse((o) => {
        o.userData.event = null;
        o.userData.scenery = true;
        if (o.userData.pick) o.visible = false;
        if (o.userData.selectRing) o.visible = false;
      });
      group.add(dino);
    } else if (name === "Hominid Era") {
      // Station exhibits carry the island. Keep a few savanna trees off the
      // pedestals; the old island-wide campfire sat across the walk view.
      const spots = [];
      for (let i = 0; i < (coarse ? 3 : 5); i++) {
        const spot = clearSpot(local, R, next, 3.4);
        if (spot) spots.push(spot);
      }
      for (const spot of spots) tree(spot.x, spot.z, 1.4);
    } else if (name === "Early Civilizations") {
      // Station models carry the island identity. The old island-wide pillars,
      // ziggurat, cone pyramid, and wheat stalks sat across neighboring
      // pedestals and blocked the phone walk view of Iron Age and Birth of Jesus.
    } else if (name === "Modern") {
      // Station models carry the island identity. The old island-wide towers,
      // chimneys, and rocket sat across neighboring pedestals and blocked the
      // phone walk view of the Modern stations.
    }
    const blades = tier === "ultra" ? 900 : tier === "phone" || tier === true ? 140 : 420;
    // Blocky grass-blade strips removed on all islands for the organic ground covers.
  }

  function createOcean(renderer, islands, coarse) {
    const seg = coarse ? 90 : 160;
    const geo = new THREE.PlaneGeometry(coarse ? 1400 : 1800, coarse ? 1400 : 1800, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const rt = new THREE.WebGLRenderTarget(coarse ? 384 : 640, coarse ? 384 : 640, {
      samples: 0,
      depthBuffer: true,
    });
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    const islandUniforms = islands.map((isl) => new THREE.Vector3(isl.cx, isl.cz, isl.rockR * 0.92));
    while (islandUniforms.length < 6) islandUniforms.push(new THREE.Vector3(0, 0, -1));
    const sunDir = new THREE.Vector3(-0.45, 0.72, 0.35).normalize();
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReflect: { value: rt.texture },
        uTexMatrix: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() },
        uSun: { value: sunDir },
        uMix: { value: 1 },
        uDay: { value: 0 },
        uFogNear: { value: 160 },
        uFogFar: { value: 520 },
        uIslands: { value: islandUniforms },
        uHaze: { value: new THREE.Color(0x03050b) },
        uWarm: { value: 0 },
        uWaterNor: { value: null },
        uHasNor: { value: 0 },
        uEnv: { value: null },
        uHasEnv: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying float vHeight;
        varying vec4 vReflect;
        uniform mat4 uTexMatrix;
        void wave(vec2 xz, float t, out float h, out vec3 n) {
          vec2 d1 = normalize(vec2(1.0, 0.25));
          vec2 d2 = normalize(vec2(-0.35, 1.0));
          vec2 d3 = normalize(vec2(0.15, -1.0));
          vec2 d4 = normalize(vec2(-0.8, -0.4));
          float k1 = 6.28318 / 46.0;
          float k2 = 6.28318 / 23.0;
          float k3 = 6.28318 / 13.0;
          float k4 = 6.28318 / 7.5;
          float p1 = dot(d1, xz) * k1 + t * 0.7;
          float p2 = dot(d2, xz) * k2 + t * 0.95;
          float p3 = dot(d3, xz) * k3 + t * 1.2;
          float p4 = dot(d4, xz) * k4 + t * 1.45;
          h = 0.42 * sin(p1) + 0.22 * sin(p2) + 0.1 * sin(p3) + 0.04 * sin(p4);
          float dx = 0.42 * k1 * d1.x * cos(p1) + 0.22 * k2 * d2.x * cos(p2) + 0.1 * k3 * d3.x * cos(p3) + 0.04 * k4 * d4.x * cos(p4);
          float dz = 0.42 * k1 * d1.y * cos(p1) + 0.22 * k2 * d2.y * cos(p2) + 0.1 * k3 * d3.y * cos(p3) + 0.04 * k4 * d4.y * cos(p4);
          n = normalize(vec3(-dx, 1.0, -dz));
        }
        void main() {
          float h; vec3 n;
          wave(position.xz, uTime, h, n);
          vec3 pos = position;
          pos.y += h;
          vec4 world = modelMatrix * vec4(pos, 1.0);
          vWorld = world.xyz;
          vNormal = normalize(mat3(modelMatrix) * n);
          vHeight = h;
          vReflect = uTexMatrix * vec4(world.x, 0.0, world.z, 1.0);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform sampler2D uReflect;
        uniform vec3 uCam;
        uniform vec3 uSun;
        uniform float uMix;
        uniform float uDay;
        uniform vec3 uHaze;
        uniform float uWarm;
        uniform sampler2D uWaterNor;
        uniform float uHasNor;
        uniform sampler2D uEnv;
        uniform float uHasEnv;
        uniform float uTime;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform vec3 uIslands[6];
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying float vHeight;
        varying vec4 vReflect;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(uCam - vWorld);
          float ndv = max(dot(N, V), 0.0);
          float fres = pow(1.0 - ndv, 3.4);
          vec3 deep = mix(vec3(0.015, 0.055, 0.11), vec3(0.02, 0.15, 0.2), uDay);
          vec3 midc = mix(vec3(0.03, 0.2, 0.28), vec3(0.22, 0.55, 0.56), uDay);
          deep = mix(deep, vec3(0.04, 0.14, 0.32), uWarm);
          midc = mix(midc, vec3(0.24, 0.455, 0.70), uWarm);
          // Real ripple detail: two scrolling samples of a tileable water normal map.
          if (uHasNor > 0.5) {
            vec2 wuv1 = vWorld.xz * 0.045 + vec2(uTime * 0.012, uTime * 0.007);
            vec2 wuv2 = vWorld.xz * 0.11 + vec2(-uTime * 0.009, uTime * 0.014);
            vec3 n1 = texture2D(uWaterNor, wuv1).xyz * 2.0 - 1.0;
            vec3 n2 = texture2D(uWaterNor, wuv2).xyz * 2.0 - 1.0;
            float fade = 1.0 - smoothstep(60.0, 320.0, distance(vWorld.xz, uCam.xz));
            N = normalize(N + vec3(n1.x + n2.x * 0.6, 0.0, n1.y + n2.y * 0.6) * 0.55 * fade);
            ndv = max(dot(N, V), 0.0);
            fres = pow(1.0 - ndv, 3.4);
          }
          // Deep alpine-lake blue, turquoise only in the glancing shallows.
          deep = mix(deep, vec3(0.012, 0.085, 0.2), uDay * 0.9);
          midc = mix(midc, vec3(0.08, 0.34, 0.46), uDay * 0.8);
          vec3 col = mix(deep, midc, fres);
          // Sky reflection from the HDRI environment (equirectangular).
          if (uHasEnv > 0.5) {
            vec3 Rv = reflect(-V, N);
            Rv.y = abs(Rv.y) * 0.9 + 0.04;
            vec2 euv = vec2(atan(Rv.z, Rv.x) / 6.2831853 + 0.5, asin(clamp(Rv.y, -1.0, 1.0)) / 3.14159265 + 0.5);
            vec3 skyR = texture2D(uEnv, euv).rgb;
            skyR = skyR * skyR * 0.9 + skyR * 0.1;
            col = mix(col, skyR, (0.12 + fres * 0.5) * (0.35 + 0.65 * uDay));
          }
          vec3 R = reflect(-uSun, N);
          float spec = pow(max(dot(R, V), 0.0), 90.0) * 1.4 + pow(max(dot(R, V), 0.0), 18.0) * 0.08;
          col += spec * mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.72, 0.42), uWarm);
          vec2 uv = vReflect.xy / max(vReflect.w, 0.0001);
          uv += N.xz * 0.035;
          vec3 refl = vec3(0.02, 0.045, 0.08);
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 && uMix > 0.5) {
            refl = texture2D(uReflect, uv).rgb;
          }
          col = mix(col, refl, (0.22 + fres * 0.62) * uMix);
          float foam = smoothstep(0.68, 0.82, vHeight);
          col = mix(col, vec3(0.78, 0.88, 0.94), foam * 0.28);
          float shore = 0.0;
          for (int i = 0; i < 6; i++) {
            if (uIslands[i].z < 0.0) continue;
            float d = distance(vWorld.xz, uIslands[i].xy);
            shore += smoothstep(1.15, 0.05, abs(d - uIslands[i].z));
          }
          col = mix(col, vec3(0.78, 0.9, 0.94), clamp(shore, 0.0, 1.0) * 0.32);
          float distC = distance(vWorld.xz, uCam.xz);
          float haze = smoothstep(uFogNear, uFogFar, distC);
          col = mix(col, uHaze, haze);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    let reach = 120;
    for (const isl of islands) reach = Math.max(reach, Math.hypot(isl.cx, isl.cz) + isl.rockR);
    mat.uniforms.uFogNear.value = reach * 0.3;
    mat.uniforms.uFogFar.value = reach * 1.85;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = "ocean";
    mesh.frustumCulled = false;
    mesh.receiveShadow = false;

    const anchor = new THREE.Object3D();
    anchor.rotation.x = -Math.PI / 2;
    anchor.updateMatrixWorld(true);
    const virtualCamera = new THREE.PerspectiveCamera();
    const reflectorPlane = new THREE.Plane();
    const normal = new THREE.Vector3();
    const reflectorWorldPosition = new THREE.Vector3();
    const cameraWorldPosition = new THREE.Vector3();
    const rotationMatrix = new THREE.Matrix4();
    const lookAtPosition = new THREE.Vector3();
    const clipPlane = new THREE.Vector4();
    const view = new THREE.Vector3();
    const target = new THREE.Vector3();
    const q = new THREE.Vector4();
    const textureMatrix = new THREE.Matrix4();
    let reflectOff = false;
    let frame = 0;

    function renderReflection(renderer, scene, camera) {
      if (reflectOff) return;
      frame++;
      if (coarse && frame % 2 === 1) return;
      anchor.updateMatrixWorld(true);
      reflectorWorldPosition.setFromMatrixPosition(anchor.matrixWorld);
      cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
      rotationMatrix.extractRotation(anchor.matrixWorld);
      normal.set(0, 0, 1);
      normal.applyMatrix4(rotationMatrix);
      view.subVectors(reflectorWorldPosition, cameraWorldPosition);
      if (view.dot(normal) > 0) return;
      view.reflect(normal).negate();
      view.add(reflectorWorldPosition);
      rotationMatrix.extractRotation(camera.matrixWorld);
      lookAtPosition.set(0, 0, -1);
      lookAtPosition.applyMatrix4(rotationMatrix);
      lookAtPosition.add(cameraWorldPosition);
      target.subVectors(reflectorWorldPosition, lookAtPosition);
      target.reflect(normal).negate();
      target.add(reflectorWorldPosition);
      virtualCamera.position.copy(view);
      virtualCamera.up.set(0, 1, 0);
      virtualCamera.up.applyMatrix4(rotationMatrix);
      virtualCamera.up.reflect(normal);
      virtualCamera.lookAt(target);
      virtualCamera.updateMatrixWorld(true);
      virtualCamera.fov = camera.fov;
      virtualCamera.aspect = camera.aspect;
      virtualCamera.near = camera.near;
      virtualCamera.far = camera.far;
      virtualCamera.updateProjectionMatrix();
      virtualCamera.layers.mask = camera.layers.mask;
      textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      textureMatrix.multiply(virtualCamera.projectionMatrix);
      textureMatrix.multiply(virtualCamera.matrixWorldInverse);
      mat.uniforms.uTexMatrix.value.copy(textureMatrix);
      reflectorPlane.setFromNormalAndCoplanarPoint(normal, reflectorWorldPosition);
      reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
      clipPlane.set(reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant);
      const projectionMatrix = virtualCamera.projectionMatrix;
      q.x = (Math.sign(clipPlane.x) + projectionMatrix.elements[8]) / projectionMatrix.elements[0];
      q.y = (Math.sign(clipPlane.y) + projectionMatrix.elements[9]) / projectionMatrix.elements[5];
      q.z = -1;
      q.w = (1 + projectionMatrix.elements[10]) / projectionMatrix.elements[14];
      clipPlane.multiplyScalar(2 / clipPlane.dot(q));
      projectionMatrix.elements[2] = clipPlane.x;
      projectionMatrix.elements[6] = clipPlane.y;
      projectionMatrix.elements[10] = clipPlane.z + 1;
      projectionMatrix.elements[14] = clipPlane.w;
      mesh.visible = false;
      const prevTarget = renderer.getRenderTarget();
      const prevTM = renderer.toneMapping;
      const prevXr = renderer.xr.enabled;
      const size = new THREE.Vector2();
      const viewport = new THREE.Vector4();
      renderer.getDrawingBufferSize(size);
      renderer.getViewport(viewport);
      try {
        renderer.xr.enabled = false;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene, virtualCamera);
      } finally {
        renderer.toneMapping = prevTM;
        renderer.xr.enabled = prevXr;
        renderer.setRenderTarget(prevTarget);
        renderer.setViewport(viewport);
        mesh.visible = true;
      }
    }

    rememberWater({
      setNormalMap(tex) {
        mat.uniforms.uWaterNor.value = tex;
        mat.uniforms.uHasNor.value = 1;
      },
      setEnv(tex) {
        mat.uniforms.uEnv.value = tex;
        mat.uniforms.uHasEnv.value = 1;
      },
    });
    return {
      mesh,
      renderReflection,
      update(time, camera) {
        mat.uniforms.uTime.value = time;
        mat.uniforms.uCam.value.copy(camera.position);
      },
      setDay(v) {
        mat.uniforms.uDay.value = v;
      },
      disableReflection() {
        reflectOff = true;
        mat.uniforms.uMix.value = 0;
      },
      setIslandFoam(on) {
        const list = mat.uniforms.uIslands.value;
        for (let i = 0; i < islands.length; i++) {
          list[i].set(islands[i].cx, islands[i].cz, on ? islands[i].rockR * 0.92 : -1);
        }
      },
    };
  }


  function plankTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#8a6438";
    g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 4; i++) {
      const shade = 150 + ((i * 37) % 40);
      g.fillStyle = "rgb(" + (shade + 30) + "," + (shade - 5) + "," + (shade - 55) + ")";
      g.fillRect(0, i * 32 + 2, 64, 28);
    }
    g.fillStyle = "rgba(255,225,170,0.4)";
    g.fillRect(0, 0, 3, 128);
    g.fillRect(61, 0, 3, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function sideFrames(curve, segs) {
    const pts = [];
    const sides = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const side = new THREE.Vector3(-tan.z, 0, tan.x);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      pts.push(p);
      sides.push(side);
    }
    return { pts, sides };
  }
  function stripGeometry(curve, width, yBottom, yTop, uvScale, segs, off) {
    off = off || 0;
    const { pts, sides } = sideFrames(curve, segs);
    const pos = [];
    const uv = [];
    const idx = [];
    const hw = width / 2;
    let dist = 0;
    const solid = yBottom < yTop - 0.001;
    for (let i = 0; i <= segs; i++) {
      if (i) dist += pts[i].distanceTo(pts[i - 1]);
      const p = pts[i];
      const sd = sides[i];
      const lx = p.x + sd.x * (off - hw);
      const lz = p.z + sd.z * (off - hw);
      const rx = p.x + sd.x * (off + hw);
      const rz = p.z + sd.z * (off + hw);
      pos.push(lx, p.y + yTop, lz, rx, p.y + yTop, rz);
      uv.push(0, dist * uvScale, 1, dist * uvScale);
      if (solid) {
        pos.push(lx, p.y + yBottom, lz, rx, p.y + yBottom, rz);
        uv.push(0, dist * uvScale, 1, dist * uvScale);
      }
    }
    const stride = solid ? 4 : 2;
    for (let i = 0; i < segs; i++) {
      const a = i * stride;
      const b = (i + 1) * stride;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
      if (solid) {
        idx.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
        idx.push(a, a + 2, b, a + 2, b, b + 2);
        idx.push(a + 1, b + 1, a + 3, a + 3, b + 1, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  const TRAIL_Y = 0.56;
  function buildTrail(isl, group) {
    const route = isl.local.route;
    if (!route || route.length < 2) return;
    const pts = route.map((p) => new THREE.Vector3(p.x, SURFACE + TRAIL_Y, p.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
    const len = curve.getLength();
    const segs = Math.max(24, Math.round(len * 1.5));
    const path = new THREE.CatmullRomCurve3(curve.getSpacedPoints(segs), false, "centripetal", 0.5);
    // The sand trail ribbon, its edge dots, and the trail arrows are removed; the route curve is kept for navigation.
    isl.trailCurve = path;
  }
  function buildGateway(gate, scene) {
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5636, emissive: 0x2e1c0c, emissiveIntensity: 0.3 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xffd79a });
    for (const sgn of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.2, 8), wood);
      post.position.set(sgn * 2.25, 2.1, 0);
      g.add(post);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), glow);
      lamp.position.set(sgn * 2.25, 4.35, 0);
      g.add(lamp);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.32, 0.34), wood);
    beam.position.y = 4.1;
    g.add(beam);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.07, 0.38), glow);
    trim.position.y = 3.9;
    g.add(trim);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.2, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 2.6;
    hit.userData.gateway = gate;
    hit.layers.set(2);
    g.add(hit);
    gate.hit = hit;
    g.position.copy(gate.position);
    g.rotation.y = Math.atan2(gate.dir.x, gate.dir.z);
    gate.object = g;
    scene.add(g);
  }

  /* Distant photorealistic alpine horizon: one seamless 360 panorama strip on an
     open cylinder, with the sky above the ridgeline transparent. */
  function addMountainRing(scene, center, scale, coarse) {
    const group = new THREE.Group();
    group.name = "mountain-ring";
    const radius = 980;
    const height = 260;
    const geo = new THREE.CylinderGeometry(radius, radius, height, 96, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    // Bottom of the cylinder sits just below the water line (y = -15).
    mesh.position.set(center.x, -15 + height / 2, center.z);
    mesh.frustumCulled = false;
    mesh.userData.scenery = true;
    mesh.renderOrder = -5;
    group.add(mesh);
    new THREE.TextureLoader().load("textures/alpine_horizon.webp", (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      // Keep the photo's proportions: one repeat spans (circumference / repeat) horizontally
      // and the cylinder height vertically.
      const aspect = tex.image && tex.image.height ? tex.image.width / tex.image.height : 2.117;
      const circumference = 2 * Math.PI * radius;
      tex.repeat.set(Math.max(1, Math.round(circumference / (height * aspect))), 1);
      tex.anisotropy = 4;
      mat.map = tex;
      mat.needsUpdate = true;
    });
    scene.add(group);
    return group;
  }

  function create(scene, renderer, camera, opts) {
    const coarse = !!opts.coarse;
    const DT = window.DeepTime;
    let longWalk = null;
    let longWalkOn = false;
    const sFile = (OVERRIDES && OVERRIDES.stations) || {};
    const gFile = (OVERRIDES && OVERRIDES.globals) || {};
    const liveStation = {};
    const modelDefaults = {};
    const poseDefaults = {};
    for (const name of Object.keys(sFile)) liveStation[name] = Object.assign({}, sFile[name]);
    const gLive = Object.assign({}, gFile);
    function modelTune(name, spec) {
      const o = liveStation[name] || {};
      return {
        targetSize: o.targetSize != null ? o.targetSize : spec.targetSize,
        rotationY: o.rotationY != null ? o.rotationY : (spec.rotationY || 0),
        tiltX: o.tiltX != null ? o.tiltX : (spec.tiltX || 0),
      };
    }
    function rememberModel(name, spec) {
      if (!modelDefaults[name]) {
        modelDefaults[name] = {
          rotationY: spec.rotationY || 0,
          tiltX: spec.tiltX || 0,
          targetSize: spec.targetSize,
        };
      }
    }
    const flowMats = [];
    const islands = DT.eras.map((era, index) => {
      const events = DT.ev.filter((e) => e.era === era[0]);
      const local = layoutPoints(events.length);
      let maxR = 8;
      for (const p of local) maxR = Math.max(maxR, Math.hypot(p.x, p.z));
      const walk = maxR + 5.5;
      const rockR = walk + 1.1;
      return {
        index,
        name: era[0],
        color: era[2],
        events,
        local,
        walk,
        rockR,
        cx: 0,
        cz: 0,
      };
    });

    let scale = 42;
    for (let iter = 0; iter < 24; iter++) {
      let ok = true;
      for (let i = 0; i < islands.length; i++) {
        for (let j = i + 1; j < islands.length; j++) {
          const dx = (SLOTS[i].x - SLOTS[j].x) * scale;
          const dz = (SLOTS[i].z - SLOTS[j].z) * scale;
          const need = islands[i].rockR + islands[j].rockR + 26;
          if (dx * dx + dz * dz < need * need) ok = false;
        }
      }
      if (ok) break;
      scale *= 1.08;
    }
    islands.forEach((isl, i) => {
      isl.cx = SLOTS[i].x * scale;
      isl.cz = SLOTS[i].z * scale;
    });
    applyHominidScenicTrail(islands);

    // Plan the inter-era bridges first so each island knows where its trail meets a gateway.
    const bridgePlans = [];
    const gateways = [];
    const BRIDGE_HALF = 1.8;
    for (let i = 0; i < islands.length - 1; i++) {
      const a = islands[i];
      const b = islands[i + 1];
      const dir = new THREE.Vector3(b.cx - a.cx, 0, b.cz - a.cz);
      const len = dir.length() || 1;
      dir.multiplyScalar(1 / len);
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(Math.min(6, len * 0.03));
      const start = new THREE.Vector3(a.cx, SURFACE, a.cz).add(dir.clone().multiplyScalar(a.walk - 5));
      const end = new THREE.Vector3(b.cx, SURFACE, b.cz).add(dir.clone().multiplyScalar(-(b.walk - 5)));
      const arch = THREE.MathUtils.clamp(len * 0.1, 3.5, 5.5);
      const mid = start.clone().lerp(end, 0.5);
      mid.y = SURFACE + arch;
      mid.add(side);
      const c1 = start.clone().lerp(mid, 0.5);
      c1.y = SURFACE + arch * 0.62;
      const c2 = end.clone().lerp(mid, 0.5);
      c2.y = c1.y;
      const curve = new THREE.CatmullRomCurve3([start, c1, mid, c2, end]);
      const samples = curve.getSpacedPoints(72);
      const plan = { from: a, to: b, samples, curve, arch };
      bridgePlans.push(plan);
      const gateA = { island: a, other: b, bridge: plan, forward: true,
        position: new THREE.Vector3(a.cx, SURFACE, a.cz).add(dir.clone().multiplyScalar(a.walk - 4.2)), dir: dir.clone() };
      const gateB = { island: b, other: a, bridge: plan, forward: false,
        position: new THREE.Vector3(b.cx, SURFACE, b.cz).add(dir.clone().multiplyScalar(-(b.walk - 4.2))), dir: dir.clone().negate() };
      plan.gateA = gateA;
      plan.gateB = gateB;
      gateways.push(gateA, gateB);
    }
    for (const isl of islands) {
      const inGate = gateways.find((g) => g.island === isl && !g.forward) || null;
      const outGate = gateways.find((g) => g.island === isl && g.forward) || null;
      const route = [];
      if (inGate) route.push({ x: inGate.position.x - isl.cx, z: inGate.position.z - isl.cz });
      if (isl.hominidTrail) {
        for (const p of isl.hominidTrail) route.push({ x: p.x, z: p.z });
      } else if (isl.hominidWalk) {
        for (const p of isl.hominidWalk) route.push({ x: p.x, z: p.z });
      } else {
        for (const p of isl.local) route.push({ x: p.x, z: p.z });
      }
      if (outGate) route.push({ x: outGate.position.x - isl.cx, z: outGate.position.z - isl.cz });
      isl.local.route = route;
      isl.inGate = inGate;
      isl.outGate = outGate;
    }

    const rockMat = rockMaterial();
    const sandMat = createSandMaterial();
    /* Life island creature models (CC0 / CC-BY, see CREDITS.md), lazy-loaded per island.
       Each replaces its station's procedural placeholder once loaded and stands on the
       station pedestal. Model heads point +X; marker-local +Z faces radially outward,
       so rotationY = -PI/2 turns the head outward toward the approaching viewer, and
       Math.PI flips that to face inward. Pedestal top: marker-local y = 0.36. */
    const LIFE_CREATURES = {
      "Cambrian explosion": { file: "trilobite.glb", name: "trilobite", targetSize: 1.5, rotationY: Math.PI, tiltX: 0 },
      "First vertebrates": { file: "jawless_fish.glb", name: "jawless-fish", targetSize: 1.7, rotationY: -Math.PI / 2 + 0.6 },
      "First dinosaurs": { file: "stegosaurus.glb", name: "stegosaurus", targetSize: 3.4, rotationY: -Math.PI / 2 + 0.5 },
      "Dinosaur extinction": { file: "trex.glb", name: "t-rex", targetSize: 3.8, rotationY: -Math.PI / 2 + 0.5 },
      "First mammals": { file: "sabertooth.glb", name: "sabertooth", targetSize: 2.5, rotationY: -Math.PI / 2 + 0.5 },
      "First primates": { file: "early_primate.glb", name: "early-primate", targetSize: 2.25, rotationY: 0.28 },
      // Second batch of Life stations (CC0 Grab3D models, see CREDITS.md).
      "Multicellular life": { file: "kelp.glb", name: "kelp", targetSize: 2.2, rotationY: 0.4 },
      "Ediacaran biota": { file: "jellyfish.glb", name: "jellyfish", targetSize: 2.0, rotationY: 0.3 },
      "First land plants": { file: "fern-plant.glb", name: "fern-plant", targetSize: 2.0, rotationY: 0.5 },
      "Great Dying": { file: "dead-tree.glb", name: "dead-tree", targetSize: 2.6, rotationY: 0.3 },
      "First flowering plants": { file: "poppy.glb", name: "poppy", targetSize: 2.0, rotationY: 0.3 },
      // Remaining primitive Life stations: sculpted exhibits plus a CC0 full-body ape.
      "First life": { file: "first_life.glb", name: "first-life", targetSize: 2.45, rotationY: 0.15 },
      Stromatolites: { file: "stromatolites.glb", name: "stromatolites", targetSize: 2.15, rotationY: 0.25 },
      Eukaryotes: { file: "eukaryote.glb", name: "eukaryote", targetSize: 2.25, rotationY: -Math.PI / 2 },
      "First hominins": { file: "first_hominin.glb", name: "first-hominin", targetSize: 2.4, rotationY: 0.35 },
    };
    const MODEL_DIR = new URL("../models/", import.meta.url);
    /* Early Civilizations station models, lazy-loaded with the same island loader
       as Life. Each replaces its procedural placeholder and stands on the station
       pedestal (marker-local y = 0.36). Sized to read from the phone walk view. */
    const EARLY_CIV_STATIONS = {
      "End of the Ice Age": { file: "ice_age.glb", name: "ice-age", targetSize: 2.55, rotationY: 0.15 },
      "Göbekli Tepe": { file: "gobekli_tepe.glb", name: "gobekli-tepe", targetSize: 2.85, rotationY: 0.2 },
      "First farming": { file: "first_farming.glb", name: "first-farming", targetSize: 2.55, rotationY: 0.35 },
      "Jericho's walls": { file: "jericho_walls.glb", name: "jericho-walls", targetSize: 2.85, rotationY: 0.15 },
      "Maize domesticated": { file: "maize.glb", name: "maize", targetSize: 2.55, rotationY: 0.25 },
      "Horses and the plow": { file: "horses_plow.glb", name: "horses-plow", targetSize: 2.85, rotationY: 1.15 },
      Uruk: { file: "uruk.glb", name: "uruk", targetSize: 3.05, rotationY: 0.35 },
      "The wheel": { file: "the_wheel.glb", name: "the-wheel", targetSize: 2.45, rotationY: 0.2 },
      "Cuneiform writing": { file: "cuneiform.glb", name: "cuneiform", targetSize: 2.5, rotationY: 0.15 },
      "Egypt unified": { file: "egypt_unified.glb", name: "egypt-unified", targetSize: 2.85, rotationY: 0.2 },
      "Great Pyramid of Giza": { file: "great_pyramid.glb", name: "great-pyramid", targetSize: 3.45, rotationY: 0.4 },
      "Code of Hammurabi": { file: "hammurabi.glb", name: "hammurabi", targetSize: 2.55, rotationY: 1.65 },
      "Iron Age": { file: "iron_age.glb", name: "iron-age", targetSize: 2.7, rotationY: 0.2 },
      "Athenian democracy": { file: "athenian_democracy.glb", name: "athenian-democracy", targetSize: 3.0, rotationY: 0.3 },
      "Alexander the Great": { file: "alexander.glb", name: "alexander", targetSize: 2.45, rotationY: 0.25 },
      "Silk Road": { file: "silk_road.glb", name: "silk-road", targetSize: 2.7, rotationY: 0.55 },
      "Roman Empire": { file: "roman_empire.glb", name: "roman-empire", targetSize: 3.15, rotationY: 0.2 },
      "Birth of Jesus": { file: "birth_of_jesus.glb", name: "birth-of-jesus", targetSize: 2.65, rotationY: 0.15 },
      "Birth of Islam": { file: "birth_of_islam.glb", name: "birth-of-islam", targetSize: 2.9, rotationY: 0.25 },
      "Mongol Empire": { file: "mongol_empire.glb", name: "mongol-empire", targetSize: 2.75, rotationY: -0.35 },
      "Magna Carta": { file: "magna_carta.glb", name: "magna-carta", targetSize: 2.55, rotationY: 0.15 },
      "Black Death": { file: "black_death.glb", name: "black-death", targetSize: 2.35, rotationY: 0.3 },
      "Printing press": { file: "printing_press.glb", name: "printing-press", targetSize: 2.65, rotationY: 0.35 },
      "Columbus reaches the Americas": { file: "columbus_caravel.glb", name: "columbus-caravel", targetSize: 2.95, rotationY: 0.55 },
    };
    /* Hominid Era station models, lazy-loaded with the same island loader as
       Life and Early Civilizations. Each replaces its procedural placeholder
       and stands on the station pedestal (marker-local y = 0.36). */
    /* Marker-local +Z faces the trail stop. Busts, skulls, figures, paintings,
       and tools keep their authored front on +Z (rotationY 0). Fossil and
       footprint slabs carry their detail on the top face, so a positive tiltX
       leans that face toward the walker. */
    const HOMINID_STATIONS = {
      "Australopithecus afarensis": { file: "afarensis.glb", name: "afarensis", targetSize: 2.1, rotationY: 0 },
      "Laetoli footprints": { file: "laetoli.glb", name: "laetoli", targetSize: 2.85, rotationY: 0, tiltX: 0.95 },
      "First stone tools": { file: "stone_tools.glb", name: "stone-tools", targetSize: 2.7, rotationY: 0 },
      Lucy: { file: "lucy.glb", name: "lucy", targetSize: 2.7, rotationY: Math.PI, tiltX: 0.55 },
      "Homo habilis": { file: "habilis.glb", name: "habilis", targetSize: 2.55, rotationY: 0 },
      "Homo erectus": { file: "erectus.glb", name: "erectus", targetSize: 2.9, rotationY: 0 },
      "First out of Africa": { file: "dmanisi.glb", name: "dmanisi", targetSize: 2.45, rotationY: 0 },
      "Acheulean hand axes": { file: "acheulean.glb", name: "acheulean", targetSize: 2.55, rotationY: 0 },
      "Controlled fire": { file: "controlled_fire.glb", name: "controlled-fire", targetSize: 2.5, rotationY: 0 },
      "Homo heidelbergensis": { file: "heidelbergensis.glb", name: "heidelbergensis", targetSize: 2.9, rotationY: 0 },
      "Homo sapiens": { file: "sapiens.glb", name: "sapiens", targetSize: 2.75, rotationY: 0 },
      "Out of Africa": { file: "out_of_africa.glb", name: "out-of-africa", targetSize: 2.72, rotationY: 0 },
      "Cave art": { file: "cave_art.glb", name: "cave-art", targetSize: 2.85, rotationY: 0 },
      Lascaux: { file: "lascaux.glb", name: "lascaux", targetSize: 2.95, rotationY: 0 },
      "First Humans in the Americas": { file: "americas.glb", name: "americas", targetSize: 2.7, rotationY: 0, tiltX: 0.7 },
      "Dogs domesticated": { file: "dogs.glb", name: "dogs", targetSize: 2.55, rotationY: 0 },
      "First burials": { file: "burial.glb", name: "burial", targetSize: 2.55, rotationY: 0, tiltX: 0.62 },
      "Shell beads": { file: "beads.glb", name: "beads", targetSize: 2.55, rotationY: 0, tiltX: 0.85 },
      "Toba eruption": { file: "toba.glb", name: "toba", targetSize: 3.1, rotationY: 0, tiltX: 0.78 },
      "Neanderthal extinction": { file: "neanderthal.glb", name: "neanderthal", targetSize: 2.55, rotationY: 0 },
      "First pottery": { file: "pottery.glb", name: "pottery", targetSize: 2.5, rotationY: 0 },
    };
    /* Earth station models, lazy-loaded with the same island loader as Life,
       Hominid Era, and Early Civilizations. Each replaces its procedural
       placeholder and stands on the station pedestal (marker-local y = 0.36). */
    const EARTH_STATIONS = {
      "Earth forms": { file: "earth_forms.glb", name: "earth-forms", targetSize: 2.85, rotationY: 0.2 },
      "The Moon forms": { file: "moon_forms.glb", name: "moon-forms", targetSize: 3.05, rotationY: 0.35 },
      "Oldest zircons": { file: "oldest_zircons.glb", name: "oldest-zircons", targetSize: 2.7, rotationY: 0.25 },
      "First oceans": { file: "first_oceans.glb", name: "first-oceans", targetSize: 2.75, rotationY: 0.15 },
      "Late Heavy Bombardment": { file: "late_heavy_bombardment.glb", name: "late-heavy-bombardment", targetSize: 3.05, rotationY: 0.2 },
      "Great Oxygenation": { file: "great_oxygenation.glb", name: "great-oxygenation", targetSize: 2.85, rotationY: 0.3 },
      Rodinia: { file: "rodinia.glb", name: "rodinia", targetSize: 2.65, rotationY: -1.65 },
      "Snowball Earth": { file: "snowball_earth.glb", name: "snowball-earth", targetSize: 2.7, rotationY: -0.95 },
      Pangaea: { file: "pangaea.glb", name: "pangaea", targetSize: 2.65, rotationY: 0.85 },
      "Himalayas begin": { file: "himalayas_begin.glb", name: "himalayas-begin", targetSize: 3.05, rotationY: 0.2 },
    };
    /* Modern station models, lazy-loaded with the same island loader as Life
       and Early Civilizations. Each replaces its procedural placeholder and
       rests on the ground. Modern markers have no flower-pot pedestal. */
    const MODERN_STATIONS = {
      "Protestant Reformation": { file: "protestant_reformation.glb", name: "protestant-reformation", targetSize: 2.55, rotationY: 4.8 },
      "First circumnavigation": { file: "first_circumnavigation.glb", name: "first-circumnavigation", targetSize: 2.95, rotationY: 3.0 },
      "Scientific Revolution": { file: "scientific_revolution.glb", name: "scientific-revolution", targetSize: 2.55, rotationY: 0.25 },
      "Jamestown founded": { file: "jamestown_founded.glb", name: "jamestown-founded", targetSize: 2.75, rotationY: 1.9 },
      "Galileo's telescope": { file: "galileos_telescope.glb", name: "galileos-telescope", targetSize: 2.65, rotationY: 0.4 },
      "Newton's Principia": { file: "newtons_principia.glb", name: "newtons-principia", targetSize: 2.35, rotationY: 2.8 },
      "Industrial Revolution": { file: "industrial_revolution.glb", name: "industrial-revolution", targetSize: 3.05, rotationY: 0.25 },
      "Watt's steam engine": { file: "watts_steam_engine.glb", name: "watts-steam-engine", targetSize: 2.7, rotationY: 0.35 },
      "French Revolution": { file: "french_revolution.glb", name: "french-revolution", targetSize: 2.95, rotationY: 0.2 },
      "Smallpox vaccine": { file: "smallpox_vaccine.glb", name: "smallpox-vaccine", targetSize: 2.4, rotationY: 0.25 },
      Telegraph: { file: "telegraph.glb", name: "telegraph", targetSize: 2.45, rotationY: 0.3 },
      "Origin of Species": { file: "origin_of_species.glb", name: "origin-of-species", targetSize: 2.45, rotationY: 1.8 },
      "First powered flight": { file: "first_powered_flight.glb", name: "first-powered-flight", targetSize: 3.05, rotationY: 1.8 },
      "Theory of relativity": { file: "theory_of_relativity.glb", name: "theory-of-relativity", targetSize: 2.65, rotationY: 0.2 },
      "World War I": { file: "world_war_i.glb", name: "world-war-i", targetSize: 2.85, rotationY: 0.4 },
      Penicillin: { file: "penicillin.glb", name: "penicillin", targetSize: 2.45, rotationY: 0.35 },
      "World War II": { file: "world_war_ii.glb", name: "world-war-ii", targetSize: 2.95, rotationY: 0.45 },
      "DNA double helix": { file: "dna_double_helix.glb", name: "dna-double-helix", targetSize: 2.55, rotationY: 0.2 },
      "Sputnik 1": { file: "sputnik_1.glb", name: "sputnik-1", targetSize: 2.55, rotationY: 0.3 },
      "Moon landing": { file: "moon_landing.glb", name: "moon-landing", targetSize: 2.85, rotationY: 0.35 },
      "World Wide Web": { file: "world_wide_web.glb", name: "world-wide-web", targetSize: 2.55, rotationY: 0.15 },
      "Human Genome Project": { file: "human_genome_project.glb", name: "human-genome-project", targetSize: 2.55, rotationY: 0.25 },
      ChatGPT: { file: "chatgpt.glb", name: "chatgpt", targetSize: 2.65, rotationY: 0.2 },
    };
    const lifeMotion = [];
    function stabilizeCellExhibit(fit) {
      IslandModels.stabilizeCellExhibit(fit);
    }
    function tagInspectable(marker, object) {
      const event = marker.userData.event;
      if (!event || !object || !LucyViewer.canTapStation(event.n)) return;
      const spec = LucyViewer.exhibitFor(event.n);
      object.userData.inspectExhibit = spec.id;
      object.traverse((o) => {
        o.userData.event = event;
        o.userData.inspectExhibit = spec.id;
      });
    }
    function registerEarlyCivStation(event, marker, bucket) {
      const spec = EARLY_CIV_STATIONS[event.n];
      if (!spec) return;
      rememberModel(event.n, spec);
      const tune = modelTune(event.n, spec);
      marker.userData.mountedSize = tune.targetSize;
      IslandModels.registerIslandModel(bucket || "Early Civilizations", {
        url: new URL(spec.file, MODEL_DIR).href,
        name: spec.name,
        marker,
        targetSize: tune.targetSize,
        rotationY: tune.rotationY,
        tiltX: tune.tiltX,
        baseY: 0.36,
        mount: (gltf, marker, mountSpec) => {
          IslandModels.mountCreatureOnPedestal(gltf, marker, mountSpec);
        },
      });
    }
    function registerHominidStation(event, marker, bucket) {
      const spec = HOMINID_STATIONS[event.n];
      if (!spec) return;
      rememberModel(event.n, spec);
      const tune = modelTune(event.n, spec);
      marker.userData.mountedSize = tune.targetSize;
      IslandModels.registerIslandModel(bucket || "Hominid Era", {
        url: new URL(spec.file, MODEL_DIR).href,
        name: spec.name,
        marker,
        targetSize: tune.targetSize,
        rotationY: tune.rotationY,
        tiltX: tune.tiltX,
        baseY: 0.36,
        mount: (gltf, marker, mountSpec) => {
          IslandModels.mountCreatureOnPedestal(gltf, marker, mountSpec);
          // The Out of Africa figure is the station display. Only the skull beside it opens the viewer.
          if (mountSpec.name !== "out-of-africa") {
            tagInspectable(marker, marker.getObjectByName("creature-model:" + mountSpec.name));
          }
          if (mountSpec.name === "lucy" && marker.userData.stop) refreshStationKeep(marker.userData.stop);
          if (mountSpec.name === "heidelbergensis") {
            const fit = marker.getObjectByName("creature-model:heidelbergensis");
            if (fit) {
              // The compressed GLB has no base color, so match the clay of the
              // neighboring Jebel Irhoud and Sangiran reconstructions.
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
          }
          if (mountSpec.name === "burial") {
            const fit = marker.getObjectByName("creature-model:burial");
            if (!fit) return;
            // The ochre mound covers the cairn and offerings. Flatten it into
            // a grave bed so the burial reads from the low phone walk camera.
            fit.traverse((o) => {
              if (!o.isMesh || o.name !== "grave") return;
              o.scale.y *= 0.18;
              o.position.y -= 0.08;
            });
            return;
          }
          if (mountSpec.name !== "toba") return;
          const fit = marker.getObjectByName("creature-model:toba");
          if (!fit) return;
          // The lake sits under the rim from the low walk camera, and the ash
          // spheres cover the caldera. Lift the lake and raise a lighter plume.
          fit.traverse((o) => {
            if (!o.isMesh) return;
            if (o.name === "lake" || o.name === "fissure" || o.name === "glow") o.position.y += 0.16;
            if (o.name === "ash0") o.position.y += 0.22;
            if (o.name !== "ash0" && o.name !== "glow") return;
            if (!o.material) return;
            const src = Array.isArray(o.material) ? o.material : [o.material];
            const mats = src.map((m) => {
              const lifted = m.clone();
              lifted.transparent = true;
              lifted.depthWrite = false;
              if (o.name === "ash0") lifted.opacity = 0.7;
              else lifted.opacity = 0.9;
              lifted.needsUpdate = true;
              return lifted;
            });
            o.material = Array.isArray(o.material) ? mats : mats[0];
          });
        },
      });
      tagInspectable(marker, marker.children.find((c) => c.userData && c.userData.placeholderVisual));
      if (event.n === "Out of Africa") {
        // Larger Homo sapiens cranium floating beside the migrant, crown level with his head.
        // 1.15 is about 2.3 times the earlier 0.5 display size so the skull reads on a phone.
        IslandModels.registerIslandModel("Hominid Era", {
          url: new URL("sapiens_cranium.glb", MODEL_DIR).href,
          name: "sapiens-cranium",
          marker,
          targetSize: 1.15,
          rotationY: 0,
          offsetX: 1.62,
          offsetZ: 0,
          mount: (gltf, marker, mountSpec) => {
            const ox = mountSpec.offsetX || 0;
            const oz = mountSpec.offsetZ || 0;
            const fit = IslandModels.fitModel(gltf, mountSpec.targetSize);
            fit.rotation.y = mountSpec.rotationY || 0;
            fit.position.set(ox, 0, oz);
            fit.traverse((o) => {
              if (o.name === "plinth") o.visible = false;
            });
            fit.name = "creature-model:sapiens-cranium";
            fit.userData.creature = "sapiens-cranium";
            fit.userData.offsetX = ox;
            fit.userData.offsetZ = oz;
            const shadow = new THREE.Mesh(
              new THREE.CircleGeometry(0.46, 22),
              new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: 0.26, depthWrite: false })
            );
            shadow.rotation.x = -Math.PI / 2;
            shadow.name = "sapiens-cranium-shadow";
            shadow.userData.offsetX = ox;
            shadow.userData.offsetZ = oz;
            shadow.userData.noFootprint = true;
            marker.add(shadow);
            marker.add(fit);
            tagInspectable(marker, fit);
            pinSapiensCranium();
            if (marker.userData.stop) refreshStationKeep(marker.userData.stop);
          },
        });
      }
      if (event.n !== "Lucy") return;
      // Articulated A.L. 288-1 reconstruction stands beside the existing fossil
      // slab, grounded and facing the walker. The original Lucy display stays.
      IslandModels.registerIslandModel("Hominid Era", {
        url: new URL("lucy_al288.glb", MODEL_DIR).href,
        name: "lucy-articulated",
        marker,
        targetSize: 2.5,
        rotationY: -Math.PI / 2,
        offsetX: 1.28,
        offsetZ: -0.22,
        mount: (gltf, marker, mountSpec) => {
          const ox = mountSpec.offsetX || 0;
          const oz = mountSpec.offsetZ || 0;
          marker.updateMatrixWorld(true);
          const worldPos = new THREE.Vector3(ox, 0, oz);
          marker.localToWorld(worldPos);
          const island = marker.userData.stop && marker.userData.stop.era;
          const ground = terrainY(island, worldPos.x, worldPos.z);
          const origin = new THREE.Vector3();
          marker.getWorldPosition(origin);
          const scale = marker.scale.x || 1;
          // Keep the plinth on the terrain even as the marker scale changes.
          const groundY = (ground - origin.y) / scale;
          const plinthH = 0.1;
          const plinth = new THREE.Mesh(
            new THREE.CylinderGeometry(0.52, 0.58, plinthH, 18),
            new THREE.MeshLambertMaterial({ color: 0x8d7354 })
          );
          plinth.position.set(ox, groundY + plinthH / 2, oz);
          plinth.name = "lucy-articulated-plinth";
          plinth.userData.offsetX = ox;
          plinth.userData.offsetZ = oz;
          plinth.userData.plinthH = plinthH;
          const fit = IslandModels.fitModel(gltf, mountSpec.targetSize);
          fit.rotation.y = mountSpec.rotationY || 0;
          fit.position.set(ox, 0, oz);
          marker.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(fit);
          const minLocal = box.min.clone().applyMatrix4(marker.matrixWorld.clone().invert());
          fit.position.y += groundY + plinthH - minLocal.y;
          fit.name = "creature-model:lucy-articulated";
          fit.userData.creature = "lucy-articulated";
          fit.userData.lucyArticulated = true;
          fit.userData.offsetX = ox;
          fit.userData.offsetZ = oz;
          fit.userData.plinthH = plinthH;
          fit.userData.seatLift = fit.position.y;
          const eventData = marker.userData.event;
          plinth.userData.event = eventData;
          plinth.userData.lucyArticulated = true;
          fit.traverse((o) => {
            o.userData.event = eventData;
            o.userData.lucyArticulated = true;
          });
          marker.add(plinth);
          marker.add(fit);
          if (marker.userData.stop) refreshStationKeep(marker.userData.stop);
        },
      });
    }
    function stabilizeEarthExhibit(fit) {
      fit.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of mats) {
          if (mat.transmission) {
            mat.transmission = 0;
            mat.thickness = 0;
          }
          if (mat.transparent || (mat.opacity != null && mat.opacity < 0.999)) {
            mat.transparent = true;
            mat.depthWrite = false;
            mat.polygonOffset = true;
            mat.polygonOffsetFactor = 1;
            mat.polygonOffsetUnits = 1;
          }
          mat.needsUpdate = true;
        }
      });
      const name = fit.userData.creature;
      if (name === "late-heavy-bombardment") liftBombardmentExhibit(fit);
      if (name === "moon-forms") liftMoonExhibit(fit);
      if (name === "himalayas-begin") {
        fit.traverse((o) => {
          if (o.isMesh && /snow/i.test(o.name)) o.scale.multiplyScalar(1.75);
        });
      }
    }
    function liftGlow(mat, intensity) {
      if (!mat.emissive) mat.emissive = new THREE.Color(0xff8a22);
      else mat.emissive.setRGB(1, 0.42, 0.06);
      mat.emissiveIntensity = intensity;
      if (mat.color) mat.color.setRGB(1, 0.48, 0.08);
      mat.toneMapped = false;
      mat.needsUpdate = true;
    }
    function liftRock(mat, gain, emissive) {
      // dark_rock albedo stays near black under the phone key light. Lift the
      // map itself so crater rims and basalt grain stay readable.
      mat.color.setRGB(gain, gain * 0.94, gain * 0.86);
      if (mat.map && !mat.emissiveMap) mat.emissiveMap = mat.map;
      if (!mat.emissive) mat.emissive = new THREE.Color(emissive);
      else mat.emissive.setHex(emissive);
      mat.emissiveIntensity = 0.42;
      mat.roughness = Math.min(mat.roughness == null ? 0.82 : mat.roughness, 0.86);
      mat.toneMapped = false;
      mat.needsUpdate = true;
    }
    function liftBombardmentExhibit(fit) {
      const world = fit.getObjectByName("ancient-world");
      if (!world) return;
      fit.updateMatrixWorld(true);
      const center = world.getWorldPosition(new THREE.Vector3());
      fit.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of mats) {
          const n = mat.name || "";
          if (n === "basalt" || n === "basalt2" || n === "crustdark" || n === "rock") {
            liftRock(mat, 2.8, 0x6a584c);
          }
          if (n.startsWith("fire") || n.startsWith("streak")) liftGlow(mat, 2.8);
        }
        if (!/^(melt|crater|rim)/.test(o.name)) return;
        const wp = o.getWorldPosition(new THREE.Vector3());
        const dir = wp.clone().sub(center);
        if (dir.lengthSq() < 1e-6) return;
        dir.normalize();
        // Keep molten floors inside the crater bowls so the rocky world still reads.
        wp.addScaledVector(dir, o.name.startsWith("melt") ? 0.14 : 0.08);
        o.parent.worldToLocal(wp);
        o.position.copy(wp);
        if (o.name.startsWith("melt")) o.scale.multiplyScalar(1.7);
      });
      // Incoming streaks were long enough to cross onto First oceans and Earth forms.
      fit.traverse((o) => {
        if (!o.isMesh || !/^(streak|fireball|asteroid)/.test(o.name)) return;
        o.scale.multiplyScalar(0.38);
        const wp = o.getWorldPosition(new THREE.Vector3());
        wp.lerp(center, 0.28);
        o.parent.worldToLocal(wp);
        o.position.copy(wp);
      });
    }
    function liftMoonExhibit(fit) {
      fit.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of mats) {
          const n = mat.name || "";
          if (n.startsWith("lava_hot") || n.startsWith("fire")) liftGlow(mat, 2.4);
          if (n === "moon") {
            mat.color.setRGB(2.6, 2.6, 2.7);
            if (mat.map && !mat.emissiveMap) mat.emissiveMap = mat.map;
            if (!mat.emissive) mat.emissive = new THREE.Color(0x9aa3b0);
            else mat.emissive.setHex(0x9aa3b0);
            mat.emissiveIntensity = 0.55;
            mat.toneMapped = false;
            mat.needsUpdate = true;
          }
        }
        if (/^arc/.test(o.name)) o.scale.multiplyScalar(1.28);
      });
    }
    function registerEarthStation(event, marker, bucket) {
      const spec = EARTH_STATIONS[event.n];
      if (!spec) return;
      rememberModel(event.n, spec);
      const tune = modelTune(event.n, spec);
      marker.userData.mountedSize = tune.targetSize;
      IslandModels.registerIslandModel(bucket || "Earth", {
        url: new URL(spec.file, MODEL_DIR).href,
        name: spec.name,
        marker,
        targetSize: tune.targetSize,
        rotationY: tune.rotationY,
        tiltX: tune.tiltX,
        baseY: 0.36,
        mount: (gltf, marker, mountSpec) => {
          IslandModels.mountCreatureOnPedestal(gltf, marker, mountSpec);
          const fit = marker.getObjectByName("creature-model:" + mountSpec.name);
          if (fit) stabilizeEarthExhibit(fit);
        },
      });
    }
    function registerModernStation(event, marker, bucket) {
      const spec = MODERN_STATIONS[event.n];
      if (!spec) return;
      rememberModel(event.n, spec);
      const tune = modelTune(event.n, spec);
      marker.userData.mountedSize = tune.targetSize;
      IslandModels.registerIslandModel(bucket || "Modern", {
        url: new URL(spec.file, MODEL_DIR).href,
        name: spec.name,
        marker,
        targetSize: tune.targetSize,
        rotationY: tune.rotationY,
        tiltX: tune.tiltX,
        baseY: 0,
        mount: (gltf, marker, mountSpec) => {
          IslandModels.mountCreatureOnPedestal(gltf, marker, mountSpec);
        },
      });
    }
    function registerLifeCreature(event, marker, bucket) {
      if (event.n === "First tetrapods") {
        // Tiktaalik keeps its exact look and terracotta flower-pot pedestal; only its loading is deferred.
        let fallback = null;
        marker.traverse((o) => { if (o.name === "tiktaalik-fallback") fallback = o; });
        if (!fallback) return;
        rememberModel(event.n, { targetSize: 1.75, rotationY: Math.PI / 2, tiltX: 0 });
        marker.userData.mountedSize = modelTune(event.n, { targetSize: 1.75 }).targetSize;
        IslandModels.registerIslandModel(bucket || "Life", {
          url: new URL("tiktaalik.glb", MODEL_DIR).href,
          name: "tiktaalik",
          marker,
          mount: (gltf) => ArchipelagoMarkers.swapInTiktaalikModel(fallback, gltf),
        });
        return;
      }
      const spec = LIFE_CREATURES[event.n];
      if (!spec) return;
      rememberModel(event.n, spec);
      const tune = modelTune(event.n, spec);
      marker.userData.mountedSize = tune.targetSize;
      tagInspectable(marker, marker.children.find((c) => c.userData && c.userData.placeholderVisual));
      IslandModels.registerIslandModel(bucket || "Life", {
        url: new URL(spec.file, MODEL_DIR).href,
        name: spec.name,
        marker,
        targetSize: tune.targetSize,
        rotationY: tune.rotationY,
        tiltX: tune.tiltX,
        baseY: 0.36,
        mount: (gltf, marker, mountSpec) => {
          IslandModels.mountCreatureOnPedestal(gltf, marker, mountSpec);
          const fit = marker.getObjectByName("creature-model:" + mountSpec.name);
          if (fit) {
            fit.userData.baseRotY = fit.rotation.y;
            fit.userData.baseY = fit.position.y;
            if (mountSpec.name === "eukaryote" || mountSpec.name === "first-life") {
              stabilizeCellExhibit(fit);
              lifeMotion.push(fit);
            }
            tagInspectable(marker, fit);
          }
        },
      });
    }

    function attachStationModel(event, marker, bucket) {
      if (!event || !marker) return;
      if (event.era === "Life") registerLifeCreature(event, marker, bucket);
      if (event.era === "Early Civilizations") registerEarlyCivStation(event, marker, bucket);
      if (event.era === "Hominid Era") registerHominidStation(event, marker, bucket);
      if (event.era === "Earth") registerEarthStation(event, marker, bucket);
      if (event.era === "Modern") registerModernStation(event, marker, bucket);
    }

    const stops = [];
    islands.forEach((isl, eraIndex) => {
      const group = new THREE.Group();
      group.position.set(isl.cx, 0, isl.cz);
      group.name = "island:" + isl.name;
      const rockGeo = makeRock(isl.rockR, eraIndex * 1.7 + 0.4);
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.userData.island = isl;
      isl.shoreRadiusAt = rockGeo.userData.shoreRadiusAt;
      group.add(rock);
      const topSpec = TOPS[isl.name] || ["#244", 0.05];
      const top = makeTerrain(isl.rockR, topSpec[0], eraIndex * 2.1 + 0.6, isl.name);
      top.userData.island = isl;
      group.add(top);
      if (isl.name !== "Cosmos") {
        const beach = new THREE.Mesh(new THREE.RingGeometry(isl.rockR * 0.9, isl.rockR * 1.06, 40), sandMat);
        beach.rotation.x = -Math.PI / 2;
        beach.position.y = 0.12;
        beach.userData.island = isl;
        group.add(beach);
      }
      const worldPts = [];
      isl.events.forEach((event, i) => {
        const local = isl.local[i];
        const marker = ArchipelagoMarkers.buildMarker(event, isl.color, DT.INV.has(event.n), !!DT.VIDEOS[event.n]);
        marker.position.copy(local);
        // Modern exhibits sit on the terrain. Other islands keep the marker
        // raised so the flower-pot pedestal meets the ground.
        marker.position.y = isl.name === "Modern"
          ? terrainY(isl, isl.cx + local.x, isl.cz + local.z)
          : SURFACE + 0.22;
        const ang = local.rot != null ? local.rot : Math.atan2(local.x, local.z);
        marker.rotation.y = ang;
        group.add(marker);
        const position = new THREE.Vector3(isl.cx + local.x, SURFACE, isl.cz + local.z);
        const stop = { event, era: isl, position, marker, index: stops.length, eraIndex, localIndex: i };
        marker.userData.stop = stop;
        stops.push(stop);
        if (isl.name === "Life") registerLifeCreature(event, marker);
        if (isl.name === "Cosmos") CosmosStations.register(event, marker);
        if (isl.name === "Early Civilizations") registerEarlyCivStation(event, marker);
        if (isl.name === "Hominid Era") registerHominidStation(event, marker);
        if (isl.name === "Earth") registerEarthStation(event, marker);
        if (isl.name === "Modern") registerModernStation(event, marker);
        if (isl.name === "Cosmos") {
          rememberModel(event.n, { targetSize: 1, rotationY: 0, tiltX: 0 });
          marker.userData.mountedSize = modelTune(event.n, { targetSize: 1 }).targetSize;
        }
        worldPts.push(position.clone().setY(SURFACE + 0.42));
      });
      hero(isl, group, opts.tier || (coarse ? "phone" : "high"));
      buildTrail(isl, group);
      isl.group = group;
      isl.mesh = rock;
      scene.add(group);
    });
    function islandBridgeClearance(isl, x, z) {
      let best = Infinity;
      let hit = null;
      for (const br of bridgePlans) {
        if (br.from !== isl && br.to !== isl) continue;
        const c = closestOnPolyline(x, z, br.samples);
        const d = Math.sqrt(c.d2);
        if (d < best) {
          best = d;
          hit = { x: c.x, z: c.z, d };
        }
      }
      for (const gate of gateways) {
        if (gate.island !== isl) continue;
        const sx = -gate.dir.z, sz = gate.dir.x;
        for (const sgn of [-1, 1]) {
          const px = gate.position.x + sx * sgn * 2.25;
          const pz = gate.position.z + sz * sgn * 2.25;
          const d = Math.hypot(x - px, z - pz);
          if (d < best) {
            best = d;
            hit = { x: px, z: pz, d };
          }
        }
      }
      return hit;
    }
    function placeStation(stop, x, z) {
      const isl = stop.era;
      stop.marker.position.x = x - isl.cx;
      stop.marker.position.z = z - isl.cz;
      stop.position.x = x;
      stop.position.z = z;
      if (isl.local && isl.local[stop.localIndex]) {
        isl.local[stop.localIndex].x = stop.marker.position.x;
        isl.local[stop.localIndex].z = stop.marker.position.z;
      }
    }
    function refreshIslandRoute(isl) {
      const route = [];
      if (isl.inGate) route.push({ x: isl.inGate.position.x - isl.cx, z: isl.inGate.position.z - isl.cz });
      if (isl.hominidTrail) {
        for (const p of isl.hominidTrail) route.push({ x: p.x, z: p.z });
      } else if (isl.hominidWalk) {
        for (const p of isl.hominidWalk) route.push({ x: p.x, z: p.z });
      } else {
        for (const p of isl.local) route.push({ x: p.x, z: p.z });
      }
      if (isl.outGate) route.push({ x: isl.outGate.position.x - isl.cx, z: isl.outGate.position.z - isl.cz });
      isl.local.route = route;
    }
    function bridgeDistanceAt(isl, x, z) {
      let best = Infinity;
      for (const br of bridgePlans) {
        if (br.from !== isl && br.to !== isl) continue;
        best = Math.min(best, Math.sqrt(closestOnPolyline(x, z, br.samples).d2));
      }
      return best;
    }
    function nearestBridgeEnd(isl, x, z) {
      let best = null;
      for (const br of bridgePlans) {
        if (br.from !== isl && br.to !== isl) continue;
        const ends = [br.samples[0], br.samples[br.samples.length - 1]];
        for (const end of ends) {
          const d = Math.hypot(x - end.x, z - end.z);
          if (!best || d < best.d) best = { x: end.x, z: end.z, d };
        }
      }
      return best;
    }
    const BRIDGE_RAIL = BRIDGE_HALF + 0.2;
    const BRIDGE_MESH_CLEAR = 4.25;
    function stationPinned(stop) {
      const o = liveStation[stop.event.n] || {};
      return o.x != null || o.z != null;
    }
    function exhibitReach(stop) {
      // Mounted exhibits are wider than the placeholder marker. These floors keep
      // the long or wide models off the railing even before the GLB arrives.
      const named = {
        "Great Pyramid of Giza": 3.35,
        "First tetrapods": 2.7,
        "First oceans": 2.15,
        "Maize domesticated": 2.15,
        "First flowering plants": 1.7,
        "First supernovae": 2.3,
        "Earth forms": 2.2,
        "The Moon forms": 2.3,
        "Pangaea": 2.3,
        "Snowball Earth": 2.2,
        "Himalayas begin": 2.2,
      };
      return Math.max(stop.footprint || 0, named[stop.event.n] || 0, 1.1);
    }
    function bridgeGapAt(isl, x, z) {
      let best = bridgeDistanceAt(isl, x, z) - BRIDGE_RAIL;
      for (const gate of gateways) {
        if (gate.island !== isl) continue;
        const sx = -gate.dir.z, sz = gate.dir.x;
        for (const sgn of [-1, 1]) {
          const px = gate.position.x + sx * sgn * 2.25;
          const pz = gate.position.z + sz * sgn * 2.25;
          best = Math.min(best, Math.hypot(x - px, z - pz) - 0.2);
        }
      }
      return best;
    }
    function stationCrowdsBridge(stop) {
      return bridgeGapAt(stop.era, stop.position.x, stop.position.z) - exhibitReach(stop) < BRIDGE_MESH_CLEAR;
    }
    function meshBridgeClear(stop) {
      stop.marker.updateMatrixWorld(true);
      let minClear = Infinity;
      const consider = (x, z) => {
        minClear = Math.min(minClear, bridgeGapAt(stop.era, x, z));
      };
      stop.marker.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.geometry) return;
        if (o.userData && (o.userData.pick || o.userData.noFootprint)) return;
        if (o.material && o.material.colorWrite === false) return;
        const pos = o.geometry.attributes && o.geometry.attributes.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 70));
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          consider(v.x, v.z);
        }
      });
      return minClear;
    }
    function clearStationsFromBridges(onlyEra) {
      // Move only exhibits that crowd a bridge, ramp, or gateway. A neighbor
      // slides the smallest distance that restores spacing. Authored facing and
      // the walker offset stay with the station, and a tweak override still wins.
      const lineMode = earthLayout === "line";
      // The reachability audit rejects stations closer than 7.2. Keep a little more room
      // after a bridge move. Earth's line layout is authored tighter, so it keeps its own spacing.
      const spacing = lineMode && onlyEra && onlyEra.name === "Earth" ? 0 : 7.35;
      const origin = new Map();
      for (const stop of stops) {
        if (onlyEra && stop.era !== onlyEra) continue;
        stop.home = { x: stop.position.x, z: stop.position.z, rot: stop.marker.rotation.y };
        if (stop.walkPos) stop.homeWalk = { x: stop.walkPos.x, z: stop.walkPos.z };
        origin.set(stop, { x: stop.position.x, z: stop.position.z });
        stop.bridgeMove = 0;
        stop.clearedFromBridge = false;
        stop.bridgeNudge = false;
        stop.walkReseated = false;
      }
      const touched = new Set();
      const markMove = (stop, landing) => {
        const start = origin.get(stop) || stop.home;
        stop.bridgeMove = Math.hypot(stop.position.x - start.x, stop.position.z - start.z);
        if (landing) stop.clearedFromBridge = stop.bridgeMove > 0.05;
        else if (stop.bridgeMove > 0.05) stop.bridgeNudge = true;
      };
      const inside = (stop, x, z) => Math.hypot(x - stop.era.cx, z - stop.era.cz) <= stop.era.walk - 1.4;
      const gapNeed = (stop) => BRIDGE_MESH_CLEAR + exhibitReach(stop);
      const clearEnough = (stop, x, z) => bridgeGapAt(stop.era, x, z) >= gapNeed(stop);
      const spaced = (stop, x, z, skip) => {
        if (spacing <= 0) return true;
        for (const other of stops) {
          if (other === stop || other.era !== stop.era || other === skip) continue;
          if (Math.hypot(other.position.x - x, other.position.z - z) < spacing) return false;
        }
        return true;
      };
      const commit = (stop, x, z, landing) => {
        placeStation(stop, x, z);
        markMove(stop, landing);
        touched.add(stop.era);
      };
      const blockersOf = (stop, x, z) => stops.filter((other) => other !== stop && other.era === stop.era && Math.hypot(other.position.x - x, other.position.z - z) < spacing);
      const nudgeNeighbor = (blocker, tx, tz, depth) => {
        if (stationPinned(blocker) || depth > 2 || spacing <= 0) return false;
        const start = { x: blocker.position.x, z: blocker.position.z };
        let dx = start.x - tx, dz = start.z - tz;
        let len = Math.hypot(dx, dz);
        if (len < 0.2) {
          dx = blocker.era.cx - tx;
          dz = blocker.era.cz - tz;
          len = Math.hypot(dx, dz) || 1;
        }
        dx /= len; dz /= len;
        const tries = [[dx, dz], [-dz, dx], [dz, -dx], [-dx, -dz], [dx * 0.7 - dz * 0.7, dz * 0.7 + dx * 0.7], [dx * 0.7 + dz * 0.7, dz * 0.7 - dx * 0.7]];
        for (const [sx0, sz0] of tries) {
          const sl = Math.hypot(sx0, sz0) || 1;
          const sx = sx0 / sl, sz = sz0 / sl;
          let nx = start.x, nz = start.z;
          let opened = false;
          for (let hop = 0; hop < 18; hop++) {
            nx += sx * 0.25;
            nz += sz * 0.25;
            if (!inside(blocker, nx, nz)) break;
            if (bridgeGapAt(blocker.era, nx, nz) + 0.15 < Math.min(gapNeed(blocker), bridgeGapAt(blocker.era, start.x, start.z))) break;
            if (Math.hypot(nx - tx, nz - tz) >= spacing + 0.05) { opened = true; break; }
          }
          if (!opened) continue;
          let ok = true;
          for (const other of blockersOf(blocker, nx, nz)) {
            if (!nudgeNeighbor(other, nx, nz, depth + 1)) { ok = false; break; }
          }
          if (!ok || !spaced(blocker, nx, nz)) {
            placeStation(blocker, start.x, start.z);
            markMove(blocker, false);
            if (blocker.bridgeMove < 0.05) blocker.bridgeNudge = false;
            continue;
          }
          commit(blocker, nx, nz, false);
          return true;
        }
        placeStation(blocker, start.x, start.z);
        return false;
      };
      const nearestClearSpot = (stop, requireSpace) => {
        const home = origin.get(stop) || stop.position;
        const end = nearestBridgeEnd(stop.era, home.x, home.z);
        let ix = 0, iz = 0;
        if (end) {
          ix = stop.era.cx - end.x;
          iz = stop.era.cz - end.z;
          const il = Math.hypot(ix, iz) || 1;
          ix /= il; iz /= il;
        }
        let best = null;
        for (let rad = 0.3; rad <= 12; rad += 0.3) {
          for (let k = 0; k < 36; k++) {
            const ang = (k / 36) * Math.PI * 2;
            const x = home.x + Math.cos(ang) * rad;
            const z = home.z + Math.sin(ang) * rad;
            if (!inside(stop, x, z) || !clearEnough(stop, x, z)) continue;
            if (stop.homeWalk && stop.home) {
              const wx = stop.homeWalk.x + (x - stop.home.x);
              const wz = stop.homeWalk.z + (z - stop.home.z);
              if (!railInside(stop.era, wx, wz, 1.35)) continue;
            }
            if (requireSpace && !spaced(stop, x, z)) continue;
            const inland = end ? (x - end.x) * ix + (z - end.z) * iz : 0;
            if (end && inland < 0.2) continue;
            let room = 12;
            for (const other of stops) {
              if (other === stop || other.era !== stop.era) continue;
              room = Math.min(room, Math.hypot(other.position.x - x, other.position.z - z));
            }
            const score = rad - Math.min(room, spacing || 8) * 0.08 - inland * 0.01;
            if (!best || score < best.score) best = { x, z, score, rad };
          }
          if (best) return best;
        }
        return best;
      };
      const landingStops = stops.filter((stop) => (!onlyEra || stop.era === onlyEra) && !stationPinned(stop) && stationCrowdsBridge(stop));
      landingStops.sort((a, b) => bridgeGapAt(a.era, a.position.x, a.position.z) - bridgeGapAt(b.era, b.position.x, b.position.z));
      for (const stop of landingStops) {
        // Take the nearest clear spot, then slide only the neighbors that spot would crowd.
        let spot = nearestClearSpot(stop, false);
        if (spot && !spaced(stop, spot.x, spot.z)) {
          const blocked = blockersOf(stop, spot.x, spot.z);
          let ok = true;
          for (const blocker of blocked) {
            if (!nudgeNeighbor(blocker, spot.x, spot.z, 0)) { ok = false; break; }
          }
          if (!ok || !spaced(stop, spot.x, spot.z)) spot = nearestClearSpot(stop, true);
        }
        if (!spot) continue;
        commit(stop, spot.x, spot.z, true);
      }
      for (const isl of touched) refreshIslandRoute(isl);
      return touched.size > 0;
    }
    function walkCameraBlocked(stop, x, z) {
      // The follow camera sits behind the walker, opposite the exhibit.
      const dx = x - stop.position.x, dz = z - stop.position.z;
      const len = Math.hypot(dx, dz) || 1;
      const cx = x + (dx / len) * 7.6;
      const cz = z + (dz / len) * 7.6;
      if (!railInside(stop.era, cx, cz, 0.2)) return true;
      for (const other of stops) {
        if (other === stop || other.era !== stop.era) continue;
        const need = Math.max(other.keep || 3.2, other.footprint || 0) + 0.6;
        if (Math.hypot(other.position.x - cx, other.position.z - cz) < need) return true;
      }
      return false;
    }
    function walkSpotOpen(stop, x, z, minClear) {
      const isl = stop.era;
      if (!railInside(isl, x, z, 1.25)) return false;
      if (bridgeClearanceAt(isl, x, z) < minClear) return false;
      for (const other of stops) {
        if (other === stop || other.era !== isl) continue;
        if (Math.hypot(other.position.x - x, other.position.z - z) < (other.keep || 3.2) + 0.35) return false;
      }
      return true;
    }
    function restoreMovedStationViews() {
      // Keep the authored walker offset and facing after a bridge clearance move.
      for (const stop of stops) {
        if (!stop.home || !stop.walkPos) continue;
        const moved = !!(stop.clearedFromBridge || stop.bridgeNudge);
        if (!moved) continue;
        stop.marker.rotation.y = stop.home.rot;
        if (!stop.homeWalk) continue;
        let x = stop.homeWalk.x + (stop.position.x - stop.home.x);
        let z = stop.homeWalk.z + (stop.position.z - stop.home.z);
        if (!railInside(stop.era, x, z, 1.35)) {
          const pulled = clampInsideIsland(stop.era, x, z, 1.4);
          x = pulled.x; z = pulled.z;
        }
        // Prefer the authored walker offset. A blocked follow-camera is not a reason
        // to swing the stop around the exhibit and lose the front view.
        if (walkSpotOpen(stop, x, z, 1.7)) {
          stop.walkPos.x = x;
          stop.walkPos.z = z;
          stop.walkPos.y = railGroundY(x, z);
          stop.walkReseated = false;
          continue;
        }
        let faceX = stop.homeWalk.x - stop.home.x;
        let faceZ = stop.homeWalk.z - stop.home.z;
        const faceLen = Math.hypot(faceX, faceZ) || 1;
        faceX /= faceLen; faceZ /= faceLen;
        const radius = Math.max(stop.keep + 0.25, Math.hypot(stop.homeWalk.x - stop.home.x, stop.homeWalk.z - stop.home.z));
        let best = null;
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2;
          const dx = Math.cos(ang), dz = Math.sin(ang);
          const align = dx * faceX + dz * faceZ;
          if (align < 0.55) continue;
          const wx = stop.position.x + dx * radius;
          const wz = stop.position.z + dz * radius;
          if (!walkSpotOpen(stop, wx, wz, 2.8)) continue;
          if (walkCameraBlocked(stop, wx, wz)) continue;
          const score = align * 4 - Math.hypot(wx - x, wz - z) * 0.05;
          if (!best || score > best.score) best = { x: wx, z: wz, score };
        }
        if (!best) continue;
        stop.walkPos.x = best.x;
        stop.walkPos.z = best.z;
        stop.walkPos.y = railGroundY(best.x, best.z);
        stop.walkReseated = true;
      }
    }
    function easeStationFromBridge(stop) {
      // After a GLB mounts, the real mesh can reach farther than the placeholder.
      // Nudge that one station inland if the loaded exhibit now crowds a bridge.
      if (!stop || stationPinned(stop)) return false;
      const clear = meshBridgeClear(stop);
      if (!(clear < BRIDGE_MESH_CLEAR)) return false;
      const isl = stop.era;
      const end = nearestBridgeEnd(isl, stop.position.x, stop.position.z);
      if (!end) return false;
      let ix = isl.cx - end.x, iz = isl.cz - end.z;
      const il = Math.hypot(ix, iz) || 1;
      ix /= il; iz /= il;
      const start = { x: stop.position.x, z: stop.position.z };
      if (!stop.home) stop.home = { x: start.x, z: start.z, rot: stop.marker.rotation.y };
      if (!stop.homeWalk && stop.walkPos) stop.homeWalk = { x: stop.walkPos.x, z: stop.walkPos.z };
      let x = start.x, z = start.z;
      let moved = false;
      for (let hop = 0; hop < 28; hop++) {
        x += ix * 0.35;
        z += iz * 0.35;
        if (Math.hypot(x - isl.cx, z - isl.cz) > isl.walk - 1.4) break;
        let clash = false;
        if (!(earthLayout === "line" && isl === earthIsland)) {
          for (const other of stops) {
            if (other === stop || other.era !== isl) continue;
            if (Math.hypot(other.position.x - x, other.position.z - z) < 7.35) { clash = true; break; }
          }
        }
        if (clash) break;
        placeStation(stop, x, z);
        moved = true;
        if (meshBridgeClear(stop) >= BRIDGE_MESH_CLEAR) break;
      }
      if (!moved || meshBridgeClear(stop) < Math.min(BRIDGE_MESH_CLEAR, clear + 0.4)) {
        placeStation(stop, start.x, start.z);
        return false;
      }
      stop.bridgeMove = Math.hypot(stop.position.x - stop.home.x, stop.position.z - stop.home.z);
      stop.clearedFromBridge = true;
      if (stop.walkPos && stop.homeWalk) {
        stop.walkPos.x = stop.homeWalk.x + (stop.position.x - stop.home.x);
        stop.walkPos.z = stop.homeWalk.z + (stop.position.z - stop.home.z);
        stop.walkPos.y = railGroundY(stop.walkPos.x, stop.walkPos.z);
      }
      stop.marker.rotation.y = stop.home.rot;
      refreshIslandRoute(isl);
      poseDefaults[stop.event.n] = { x: stop.position.x, y: stop.marker.position.y, z: stop.position.z };
      if (isl === earthIsland && earthLayout !== "line" && typeof earthOriginal !== "undefined") {
        const idx = earthStops.indexOf(stop);
        if (idx >= 0) earthOriginal[idx] = { x: stop.marker.position.x, z: stop.marker.position.z, rot: stop.marker.rotation.y };
      }
      return true;
    }

    const bridges = bridgePlans;
    const deckTex = plankTexture();
    for (const plan of bridgePlans) {
      const curve = plan.curve;
      const len = curve.getLength();
      const tex = deckTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1, Math.max(1, len / 4.4));
      const deckMesh = new THREE.Mesh(stripGeometry(curve, BRIDGE_HALF * 2, 0, 0.02, 0.23, 96), (() => { const m = new THREE.MeshStandardMaterial({ map: tex, color: 0xd8c3a0, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }); rememberBridgeMaterial(m); return m; })());
      deckMesh.name = "bridge-deck";
      scene.add(deckMesh);
      const under = new THREE.Mesh(stripGeometry(curve, BRIDGE_HALF * 2 + 0.3, -0.55, -0.0, 0.23, 48), new THREE.MeshLambertMaterial({ color: 0x4a3a2c, side: THREE.DoubleSide }));
      scene.add(under);
      const railMat = new THREE.MeshBasicMaterial({ color: 0xffd79a });
      const postMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2e, emissive: 0x2a1a0c, emissiveIntensity: 0.3 });
      for (const off of [-BRIDGE_HALF - 0.08, BRIDGE_HALF + 0.08]) {
        scene.add(new THREE.Mesh(stripGeometry(curve, 0.12, 0.92, 1.04, 0.1, 96, off), railMat));
      }
      const posts = Math.max(3, Math.round(len / 5));
      const frames = sideFrames(curve, posts);
      for (let k = 0; k <= posts; k++) {
        for (const sgn of [-1, 1]) {
          const p = frames.pts[k];
          const sd = frames.sides[k];
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.25, 6), postMat);
          post.position.set(p.x + sd.x * sgn * (BRIDGE_HALF + 0.08), p.y + 0.62, p.z + sd.z * sgn * (BRIDGE_HALF + 0.08));
          scene.add(post);
          if (k % 2 === 0) {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a6 }));
            lamp.position.set(post.position.x, p.y + 1.38, post.position.z);
            scene.add(lamp);
          }
        }
      }
      for (const gate of [plan.gateA, plan.gateB]) buildGateway(gate, scene);
    }

    const ocean = createOcean(renderer, islands, coarse);
    scene.add(ocean.mesh);

    const starCount = coarse ? 900 : 1700;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 780 + Math.random() * 180;
      const theta = Math.random() * Math.PI * 2;
      const y = Math.random() * 0.85 + 0.05;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      starPos[i * 3] = Math.cos(theta) * ring * r;
      starPos[i * 3 + 1] = y * r * 0.75 + 40;
      starPos[i * 3 + 2] = Math.sin(theta) * ring * r;
      const tint = 0.75 + Math.random() * 0.25;
      const warm = Math.random();
      starCol[i * 3] = tint * (warm > 0.85 ? 1 : 0.85);
      starCol[i * 3 + 1] = tint * (warm > 0.85 ? 0.9 : 0.92);
      starCol[i * 3 + 2] = tint * (warm < 0.1 ? 1 : 1);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: coarse ? 1.6 : 2.1,
        vertexColors: true,
        sizeAttenuation: true,
        fog: false,
        transparent: true,
        opacity: 0.95,
      })
    );
    stars.name = "stars";
    scene.add(stars);

    const center = new THREE.Vector3();
    islands.forEach((isl) => center.add(new THREE.Vector3(isl.cx, 0, isl.cz)));
    center.multiplyScalar(1 / islands.length);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      const dist = scale * 1.15 + 30;
      const islet = new THREE.Mesh(makeRock(7 + i * 2, i + 2), rockMat);
      // Rocky-shore pass: decorative islets sit at sea level so their flared rocky shores
      // rise out of the water instead of hovering like floating saucers.
      islet.position.set(center.x + Math.cos(a) * dist, 0, center.z + Math.sin(a) * dist);
      islet.scale.set(1.15, 0.5, 1.15);
      scene.add(islet);
    }

    const traveler = new THREE.Group();
    traveler.name = "traveler";
    // Draw Indy's figure (GLB or cone fallback). traveler.visible still means "in the 3D walk"
    // and drives mood, sky, stars, and lazy island-model loading, so leave the group itself alone.
    // Default: Indy stays hidden. The HUD switch can show the figure.
    let showTravelerFigure = false;
    const cloak = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.95, 8),
      new THREE.MeshLambertMaterial({ color: 0x221c38, emissive: 0x3a2a68, emissiveIntensity: 0.4 })
    );
    cloak.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshLambertMaterial({ color: 0xe0c2a4 }));
    head.position.set(0, 1.12, 0.06);
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 8),
      new THREE.MeshLambertMaterial({ color: 0x2a2148, emissive: 0x4a3480, emissiveIntensity: 0.35 })
    );
    hood.position.set(0, 1.18, -0.02);
    hood.scale.set(1, 0.78, 1.05);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe1a8 }));
    lamp.position.set(0, 0.85, 0.28);
    traveler.add(cloak, head, hood, lamp);
    // Traveler: "Indiana Jones" by ThisIsntAPerson (Sketchfab, CC BY 4.0), supplied by the author. Rigged; looping walk clip.
    // The simple cone above stays only as a fallback until the model loads (or if it fails).
    const ranger = { mixer: null, walk: null, bones: null, model: null, last: null, speed: 0, blend: 0 };
    traveler.userData.ranger = ranger;
    function applyTravelerFigure() {
      const draw = showTravelerFigure;
      if (ranger.model) ranger.model.visible = draw;
      const fallback = draw && !ranger.model;
      for (const part of [cloak, head, hood, lamp]) part.visible = fallback;
    }
    function setTravelerFigure(on) {
      showTravelerFigure = !!on;
      applyTravelerFigure();
      return showTravelerFigure;
    }
    applyTravelerFigure();
    Promise.all([
      import("three/addons/loaders/GLTFLoader.js"),
      import("three/addons/libs/meshopt_decoder.module.js"),
    ])
      .then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        return loader.loadAsync(new URL("../models/traveler.glb", import.meta.url).href);
      })
      .then((gltf) => {
        const model = gltf.scene;
        model.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false;
          if (o.isSkinnedMesh) o.frustumCulled = false;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mat of mats) {
            // Grounded, matte cloth/leather rather than shiny plastic.
            if ("roughness" in mat) mat.roughness = Math.max(mat.roughness ?? 1, 0.85);
            if ("metalness" in mat) mat.metalness = Math.min(mat.metalness ?? 0, 0.05);
            if ("envMapIntensity" in mat) mat.envMapIntensity = 0.6;
          }
        });
        // Capture the GLB's true standing rest pose BEFORE any animation touches the bones
        // (calling skeleton.pose() ignores Armature's 0.01 scale and drops Hips.y by ~1m).
        const bones = [];
        model.traverse((o) => {
          if (o.isBone) bones.push({ b: o, p: o.position.clone(), q: o.quaternion.clone() });
        });
        const mixer = new THREE.AnimationMixer(model);
        const walkClip = gltf.animations.find((a) => /^walk$/i.test(a.name)) || gltf.animations.find((a) => /walk/i.test(a.name));
        const walk = walkClip ? mixer.clipAction(walkClip) : null;
        // Measure lowest boot sole and full height across BOTH the standing rest pose and the walk cycle.
        const box = new THREE.Box3();
        const measure = () => {
          model.updateMatrixWorld(true);
          model.traverse((o) => {
            if (o.isSkinnedMesh) {
              o.computeBoundingBox();
              box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld));
            } else if (o.isMesh) {
              o.geometry.computeBoundingBox();
              box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
            }
          });
        };
        measure();
        let top = box.max.y;
        if (walk) {
          walk.play();
          walk.setLoop(THREE.LoopRepeat, Infinity);
          const steps = 24;
          for (let i = 0; i < steps; i++) {
            walk.time = (i / steps) * walkClip.duration;
            mixer.update(0);
            measure();
            top = Math.max(top, box.max.y);
          }
          walk.time = 0;
        }
        const sole = box.min.y;
        const k = 1.9 / Math.max(0.01, top - sole);
        model.position.y = -sole;
        const fit = new THREE.Group();
        fit.name = "traveler-model";
        fit.add(model);
        fit.scale.setScalar(k);
        // Model faces +Z and main.js turns the traveler with atan2(dx, dz), so no extra yaw.
        traveler.add(fit);
        Object.assign(ranger, { mixer, walk, bones, model: fit, clipDuration: walkClip ? walkClip.duration : 1 });
        applyTravelerFigure();
        if (!walk) {
          // Static model (no clips): remember its extent so the procedural sway can never dip a boot below the soles.
          ranger.static = true;
          ranger.phase = 0;
          ranger.reachX = Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) * k;
          ranger.reachZ = Math.max(Math.abs(box.min.z), Math.abs(box.max.z)) * k;
          ranger.height = (top - sole) * k;
        }
      })
      .catch((err) => {
        console.warn("Traveler model did not load; keeping the simple figure", err);
      });
    traveler.position.copy(stops[0].position);
    traveler.visible = false;
    scene.add(traveler);

    const halfWidth = BRIDGE_HALF - 0.15;
    function closestOnPolyline(x, z, samples) {
      let best = null;
      for (let i = 0; i < samples.length - 1; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const len2 = abx * abx + abz * abz || 1;
        let t = ((x - a.x) * abx + (z - a.z) * abz) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = a.x + abx * t;
        const pz = a.z + abz * t;
        const dx = x - px;
        const dz = z - pz;
        const d2 = dx * dx + dz * dz;
        if (!best || d2 < best.d2) best = { d2, x: px, z: pz, y: a.y + (b.y - a.y) * t };
      }
      return best;
    }
    function terrainY(isl, x, z) {
      if (longWalkOn) return SURFACE + 0.12;
      if (!isl) return SURFACE;
      const lx = x - isl.cx;
      const lz = z - isl.cz;
      const rt = isl.rockR * 0.78;
      const d = Math.hypot(lx, lz);
      if (d >= rt) return SURFACE + 0.03;
      const seed = isl.index * 2.1 + 0.6;
      const n0 = Math.sin(seed) * Math.cos(-seed) * 0.32 + Math.sin(seed) * 0.12;
      const y = SURFACE + 0.12 + n0 * (1 - d / rt);
      return Math.max(SURFACE + 0.03, y + 0.03);
    }

    function islandAt(x, z) {
      if (longWalkOn && longWalk && longWalk.contains(x, z)) return longWalk.eraAt(x);
      let best = null;
      for (const isl of islands) {
        const dx = x - isl.cx;
        const dz = z - isl.cz;
        const d2 = dx * dx + dz * dz;
        if (d2 <= isl.walk * isl.walk && (!best || d2 < best.d2)) best = { isl, d2 };
      }
      return best && best.isl;
    }
    function islandOutline(isl, steps) {
      const n = steps || 48;
      const seed = isl.index * 1.7 + 0.4;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = shoreRadiusAt(isl.rockR, seed, a, SURFACE - 0.15);
        pts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
      }
      return pts;
    }
    function nearestIsland(x, z) {
      let best = islands[0];
      let bestD = Infinity;
      for (const isl of islands) {
        const d = Math.hypot(x - isl.cx, z - isl.cz);
        if (d < bestD) {
          bestD = d;
          best = isl;
        }
      }
      return best;
    }
    function bridgeHit(x, z, extra) {
      let best = null;
      for (const bridge of bridges) {
        const c = closestOnPolyline(x, z, bridge.samples);
        if (!best || c.d2 < best.d2) best = { d2: c.d2, x: c.x, z: c.z, y: c.y, bridge };
      }
      if (!best) return null;
      const reach = halfWidth + extra;
      if (best.d2 > reach * reach) return null;
      return best;
    }
    function bridgeAt(x, z) {
      const best = bridgeHit(x, z, 0.8);
      if (!best) return null;
      const d = Math.sqrt(best.d2);
      if (d > halfWidth) {
        const k = halfWidth / d;
        return { x: best.x + (x - best.x) * k, z: best.z + (z - best.z) * k, y: best.y };
      }
      return { x, y: best.y, z };
    }
    // Walkable area = island discs plus a corridor along each bridge deck that overlaps both rims,
    // so stepping from an island onto a bridge never snags on the rim.
    function constrain(desired) {
      const onIsland = islandAt(desired.x, desired.z);
      const hit = bridgeHit(desired.x, desired.z, 0.9);
      if (hit) {
        const d = Math.sqrt(hit.d2);
        let x = desired.x;
        let z = desired.z;
        if (d > halfWidth) {
          const k = halfWidth / d;
          x = hit.x + (desired.x - hit.x) * k;
          z = hit.z + (desired.z - hit.z) * k;
        }
        const inside = islandAt(x, z);
        if (!onIsland || !inside || d <= halfWidth) {
          const floorY = inside ? terrainY(inside, x, z) : SURFACE;
          return { x, y: Math.max(floorY, hit.y + 0.02), z, bridge: !inside, island: inside || undefined, center: { x: hit.x, z: hit.z } };
        }
        return { x: desired.x, y: terrainY(onIsland, desired.x, desired.z), z: desired.z, island: onIsland };
      }
      if (onIsland) return { x: desired.x, y: terrainY(onIsland, desired.x, desired.z), z: desired.z, island: onIsland };
      const home = nearestIsland(desired.x, desired.z);
      const dx = desired.x - home.cx;
      const dz = desired.z - home.cz;
      const dd = Math.hypot(dx, dz) || 1;
      const r = home.walk;
      const cx = home.cx + (dx / dd) * r;
      const cz = home.cz + (dz / dd) * r;
      return { x: cx, y: terrainY(home, cx, cz), z: cz, island: home };
    }

    const box = new THREE.Box3();
    islands.forEach((isl) => {
      box.expandByPoint(new THREE.Vector3(isl.cx - isl.rockR, 0, isl.cz - isl.rockR));
      box.expandByPoint(new THREE.Vector3(isl.cx + isl.rockR, SURFACE + 14, isl.cz + isl.rockR));
    });
    const overviewCenter = box.getCenter(new THREE.Vector3());
    overviewCenter.y = SURFACE * 0.42;
    const size = box.getSize(new THREE.Vector3());

    scene.background = new THREE.Color(0x02040c);
    const reach = Math.max(size.x, size.z) * 0.5;
    scene.fog = new THREE.Fog(0x02040c, reach * 1.6, reach * 3.4);
    const hemi = new THREE.HemisphereLight(0xc5d0f5, 0x3a2a1c, 0.85);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xeef2ff, 2.15);
    key.position.set(-80, 140, 60);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffc48a, 0.42);
    fill.position.set(70, 40, -50);
    scene.add(fill);
    const ambient = new THREE.AmbientLight(0xffffff, gLive.ambient != null ? gLive.ambient : 0);
    scene.add(ambient);

    const sky = new Sky();
    sky.scale.setScalar(1600);
    scene.add(sky);
    sky.visible = false;
    // Sunset dome: warm amber/peach/rose horizon rising into a dusk violet-blue zenith, with a low golden sun.
    // uCosmos fades it to deep cosmic twilight with a faint distant sunset glow on the horizon.
    const sunsetSun = new THREE.Vector3(-0.55, 0.05, -0.83).normalize();
    const sunsetDome = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 40, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uSun: { value: sunsetSun },
          uCosmos: { value: 0 },
          uHorizon: { value: new THREE.Color("#8fbdec") },
          uPeach: { value: new THREE.Color("#5f93d6") },
          uRose: { value: new THREE.Color("#27549f") },
          uZenith: { value: new THREE.Color("#102e6b") },
        },
        vertexShader: [
          "varying vec3 vDir;",
          "void main() {",
          "  vDir = position;",
          "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
          "}",
        ].join("\n"),
        fragmentShader: [
          "float starHash(vec3 p) {",
          "  p = fract(p * vec3(443.897, 441.423, 437.195));",
          "  p += dot(p, p.yzx + 19.19);",
          "  return fract((p.x + p.y) * p.z);",
          "}",
          "uniform vec3 uSun;",
          "uniform float uCosmos;",
          "uniform vec3 uHorizon;",
          "uniform vec3 uPeach;",
          "uniform vec3 uRose;",
          "uniform vec3 uZenith;",
          "varying vec3 vDir;",
          "void main() {",
          "  vec3 d = normalize(vDir);",
          "  float h = d.y;",
          "  float t = clamp(h, 0.0, 1.0);",
          "  vec3 col = mix(uHorizon, uPeach, smoothstep(0.002, 0.065, t));",
          "  col = mix(col, uRose, smoothstep(0.05, 0.17, t));",
          "  col = mix(col, uZenith, smoothstep(0.15, 0.55, t));",
          "  col = mix(col, uHorizon * 0.92, smoothstep(0.0, -0.12, h));",
          "  vec3 sd = normalize(vec3(uSun.x, 0.0, uSun.z));",
          "  vec3 dh = normalize(vec3(d.x, 0.0, d.z) + 1e-5);",
          "  float toward = max(dot(dh, sd), 0.0);",
          "  float band = exp(-abs(h) * 9.0);",
          "  band = exp(-abs(h) * 14.0);",
          "  col = mix(col, vec3(0.80, 0.89, 1.0), pow(toward, 2.75) * band * 0.25);",
          "  float sunDot = max(dot(d, normalize(uSun)), 0.0);",
          "  col += vec3(0.85, 0.92, 1.0) * pow(sunDot, 12.0) * 0.25;",
          "  float disc = smoothstep(0.9986, 0.9994, sunDot) * smoothstep(-0.02, 0.0, h);",
          "  col = mix(col, vec3(1.0, 0.99, 0.95), disc);",
          "  vec3 night = mix(vec3(0.10, 0.06, 0.13), vec3(0.012, 0.014, 0.045), smoothstep(-0.02, 0.45, h));",
          "  float glow = exp(-abs(h) * 16.0) * (0.35 + 0.65 * pow(toward, 2.0));",
          "  vec3 cosmos = night + vec3(0.95, 0.48, 0.26) * glow * 0.55;",
          "  // Pinpoint stars only in the deepest blue upper sky of the daytime walk.",
          "  vec3 gp = d * 110.0;",
          "  vec3 cid = floor(gp);",
          "  vec3 cf = fract(gp) - 0.5;",
          "  float rnd = starHash(cid);",
          "  vec3 off = vec3(starHash(cid + 1.7), starHash(cid + 4.3), starHash(cid + 8.1)) - 0.5;",
          "  float sd2 = length(cf - off * 0.55);",
          "  float pick = step(0.90, rnd);",
          "  float bright = 0.45 + 0.55 * starHash(cid + 12.9);",
          "  float pin = smoothstep(0.34, 0.10, sd2) * pick * bright;",
          "  float upper = smoothstep(0.12, 0.26, h);",
          "  float starAmt = pin * upper * (1.0 - smoothstep(0.0, 0.5, uCosmos));",
          "  col = mix(col, vec3(0.92, 0.95, 1.0), starAmt * 0.9);",
          "  col = mix(col, cosmos, uCosmos);",
          "  gl_FragColor = vec4(col, 1.0);",
          "  #include <tonemapping_fragment>",
          "  #include <colorspace_fragment>",
          "}",
        ].join("\n"),
      })
    );
    sunsetDome.renderOrder = -10;
    sunsetDome.frustumCulled = false;
    scene.add(sunsetDome);

    const skyU = sky.material.uniforms;
    skyU.mieCoefficient.value = 0.004;
    skyU.mieDirectionalG.value = 0.78;
    const skyBase = {
      horizon: sunsetDome.material.uniforms.uHorizon.value.clone(),
      peach: sunsetDome.material.uniforms.uPeach.value.clone(),
      rose: sunsetDome.material.uniforms.uRose.value.clone(),
      zenith: sunsetDome.material.uniforms.uZenith.value.clone(),
    };
    const fogNear0 = scene.fog.near;
    const fogFar0 = scene.fog.far;
    applyGlobals();
    const mood = (spec) => ({
      fog: new THREE.Color(spec.fog),
      hemiSky: new THREE.Color(spec.hemiSky),
      hemiGround: new THREE.Color(spec.hemiGround),
      key: new THREE.Color(spec.key),
      keyI: spec.keyI,
      fill: spec.fill,
      fillI: spec.fillI,
      exposure: spec.exposure,
      night: spec.night,
      cosmos: !!spec.cosmos,
      turbidity: spec.turbidity || 5,
      rayleigh: spec.rayleigh || 2,
      sun: spec.sun || [40, 24, -30],
    });
    const MOODS = {
      overview: mood({ fog: 0x071422, hemiSky: 0xb7c6ee, hemiGround: 0x24180f, key: 0xe7eeff, keyI: 1.85, fill: 0x88a0c8, fillI: 0.28, exposure: 1.05, night: true }),
      Cosmos: mood({ fog: 0x0b0816, hemiSky: 0x9a8cc8, hemiGround: 0x140c18, key: 0xd8c8f0, keyI: 1.45, fill: 0x6a5aa0, fillI: 0.4, exposure: 1.12, night: true, cosmos: true }),
      Earth: mood({ fog: 0x8fbdec, hemiSky: 0xcfe2ff, hemiGround: 0x3a1a10, key: 0xffc08a, keyI: 2.0, fill: 0xff6a3a, fillI: 0.55, exposure: 1.0, night: false }),
      Life: mood({ fog: 0x8fbdec, hemiSky: 0xcfe2ff, hemiGround: 0x4a3a24, key: 0xffd0a0, keyI: 2.2, fill: 0xff9a5a, fillI: 0.45, exposure: 1.0, night: false }),
      "Hominid Era": mood({ fog: 0x8fbdec, hemiSky: 0xcfe2ff, hemiGround: 0x5a3a1e, key: 0xffc890, keyI: 2.25, fill: 0xff8a3a, fillI: 0.5, exposure: 1.02, night: false }),
      "Early Civilizations": mood({ fog: 0x8fbdec, hemiSky: 0xcfe2ff, hemiGround: 0x5e4628, key: 0xffd0a0, keyI: 2.1, fill: 0xf09a5a, fillI: 0.45, exposure: 1.0, night: false }),
      Modern: mood({ fog: 0x8fbdec, hemiSky: 0xcfe2ff, hemiGround: 0x2a1c28, key: 0xffc0a0, keyI: 1.8, fill: 0xc07090, fillI: 0.35, exposure: 1.0, night: false }),
    };
    const curFog = new THREE.Color(0x071422);
    const curSky = new THREE.Color(0xb7c6ee);
    const curGround = new THREE.Color(0x24180f);
    const curKey = new THREE.Color(0xe7eeff);
    const duskHaze = new THREE.Color();
    const horizonGlow = new THREE.Color("#8fbdec");
    function applyMood(dt) {
      let name = "overview";
      if (traveler.visible) {
        const stood = islandAt(traveler.position.x, traveler.position.z);
        if (stood) name = stood.name;
        else if (traveler.position.y > SURFACE + 0.6) {
          let best = islands[0];
          let bestD = Infinity;
          for (const isl of islands) {
            const d = Math.hypot(isl.cx - traveler.position.x, isl.cz - traveler.position.z);
            if (d < bestD) {
              bestD = d;
              best = isl;
            }
          }
          name = best.name;
        }
      }
      const m = MOODS[name] || MOODS.overview;
      const k = 1 - Math.exp(-Math.max(0.016, dt || 0.016) * 1.25);
      curFog.lerp(m.fog, k);
      curSky.lerp(m.hemiSky, k);
      curGround.lerp(m.hemiGround, k);
      curKey.lerp(m.key, k);
      scene.fog.color.copy(curFog);
      hemi.color.copy(curSky);
      hemi.groundColor.copy(curGround);
      hemi.intensity = gLive.hemi != null ? gLive.hemi : 0.85;
      ambient.intensity = gLive.ambient != null ? gLive.ambient : 0;
      key.color.copy(curKey);
      key.intensity = THREE.MathUtils.damp(key.intensity, gLive.sun != null ? gLive.sun : m.keyI, 2, dt || 0.016);
      fill.color.set(m.fill);
      fill.intensity = THREE.MathUtils.damp(fill.intensity, m.fillI, 2, dt || 0.016);
      if (gLive.fogNear != null) scene.fog.near = gLive.fogNear;
      if (gLive.fogFar != null) scene.fog.far = gLive.fogFar;
      sky.visible = false;
      // The overview keeps its old dark backdrop; every 3D walk era gets the sunset dome.
      const walking = traveler.visible;
      sunsetDome.visible = walking;
      sunsetDome.position.copy(camera.position);
      const cosmosTarget = m.cosmos ? 1 : 0;
      const su = sunsetDome.material.uniforms;
      su.uCosmos.value = THREE.MathUtils.damp(su.uCosmos.value, cosmosTarget, 1.6, dt || 0.016);
      stars.visible = true;
      stars.material.opacity = 0.95;
      if (walking && !m.night) stars.visible = false;
      scene.background = walking ? null : curFog;
      const warm = walking ? 1 - su.uCosmos.value : 0;
      const om = ocean.mesh.material.uniforms;
      const oceanSunDir = new THREE.Vector3(-0.45, 0.72, 0.35).normalize();
      duskHaze.copy(curFog).lerp(horizonGlow, warm);
      om.uWarm.value = warm;
      om.uHaze.value.setRGB(0.012, 0.02, 0.045).lerp(duskHaze, warm);
      om.uSun.value.copy(sunsetSun).lerp(oceanSunDir, 1 - warm).normalize();
      const day = !walking ? (m.night ? 0 : 0.6) : m.cosmos ? 0.05 : 0.7;
      ocean.setDay(THREE.MathUtils.damp(ocean.mesh.material.uniforms.uDay.value, day, 1.6, dt || 0.016));
      renderer.toneMappingExposure = THREE.MathUtils.damp(renderer.toneMappingExposure, m.exposure, 1.6, dt || 0.016);
    }
    const tierName = opts.tier || (coarse ? "phone" : "high");
    buildNature({ scene, islands, natureSpots, tier: tierName, SURFACE, rand, clearSpot, inCorridor });
    addMountainRing(scene, center, scale, coarse);
    loadSurfaces(tierName).then((reg) => {
      if (!reg) return;
      if (reg.env) {
        try {
          const pmrem = new THREE.PMREMGenerator(renderer);
          const envRT = pmrem.fromEquirectangular(reg.env);
          scene.environment = envRT.texture;
          pmrem.dispose();
        } catch (err) {
          console.warn("Environment map unavailable", err);
        }
        ocean.mesh.material.uniforms.uEnv.value = reg.env;
        ocean.mesh.material.uniforms.uHasEnv.value = 1;
      }
    });


    /* Chronological rail: one continuous walkway through all stations in order, across the
       era bridges. Each station gets a walk stop (stop.walkPos) offset safely outside its
       pedestal, model footprint and ground ring, and the rail between stops is pushed out of
       every station's keep-out disc so Indy never walks through or into a station. */
    const RAIL_STEP = 0.35;
    const RING_OUTER = 1.38; // marker-local outer radius of the ground ring
    const MAX_STATION_SCALE = 1.5;
    const INDY_RADIUS = 0.75; // body + whip/holster reach
    const _fb = new THREE.Box3();
    function stationFootprint(stop) {
      // Horizontal radius of the station's visible geometry around its center, scaled up to the
      // largest marker scale (selected stations grow to 1.5).
      const marker = stop.marker;
      marker.updateMatrixWorld(true);
      const ms = marker.scale.x || 1;
      let r = 0;
      marker.traverse((o) => {
        if (!o.isMesh || o.userData.pick || o.userData.noFootprint || o === marker.userData.selectRing || !o.visible) return;
        if (o.material && o.material.colorWrite === false) return;
        _fb.setFromObject(o);
        if (_fb.isEmpty()) return;
        for (const x of [_fb.min.x, _fb.max.x]) for (const z of [_fb.min.z, _fb.max.z]) {
          r = Math.max(r, Math.hypot(x - stop.position.x, z - stop.position.z));
        }
      });
      // Ignore transient/bogus bounds (e.g. a GLB measured mid-mount); stations never exceed ~7.
      if (!isFinite(r) || r > 8) r = stop.footprint || 0;
      return r * Math.max(1, MAX_STATION_SCALE / ms);
    }
    let keepGen = 0;
    function refreshStationKeep(stop) {
      const ringOuter = RING_OUTER * MAX_STATION_SCALE;
      const foot = stationFootprint(stop);
      stop.footprint = foot;
      stop.ringOuter = ringOuter;
      // Generous: Indy's center stays >= footprint + 1.3, and his body (>= 0.75) stays outside
      // the ground ring and the model.
      stop.keep = Math.max(ringOuter + 1.35, foot + 1.35, ringOuter + 0.85 + INDY_RADIUS * 0.6);
      keepGen++;
      return stop.keep;
    }
    function pinLucyArticulated() {
      const stop = stops.find((item) => item.event.n === "Lucy");
      if (!stop) return;
      const marker = stop.marker;
      const fit = marker.getObjectByName("creature-model:lucy-articulated");
      const plinth = marker.getObjectByName("lucy-articulated-plinth");
      if (!fit || !plinth) return;
      const scale = marker.scale.x || 1;
      const ox = fit.userData.offsetX || 0;
      const oz = fit.userData.offsetZ || 0;
      marker.updateMatrixWorld(true);
      const worldPos = new THREE.Vector3(ox, 0, oz);
      marker.localToWorld(worldPos);
      const origin = new THREE.Vector3();
      marker.getWorldPosition(origin);
      const ground = terrainY(stop.era, worldPos.x, worldPos.z);
      const groundLocal = (ground - origin.y) / scale;
      const plinthH = fit.userData.plinthH || 0.1;
      plinth.position.y = groundLocal + plinthH / 2;
      fit.position.y = 0;
      marker.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(fit);
      const inv = marker.matrixWorld.clone().invert();
      const minLocal = box.min.clone().applyMatrix4(inv);
      fit.position.y += groundLocal + plinthH - minLocal.y;
    }
    function pinSapiensCranium() {
      const stop = stops.find((item) => item.event.n === "Out of Africa");
      if (!stop) return;
      const marker = stop.marker;
      const fit = marker.getObjectByName("creature-model:sapiens-cranium");
      const shadow = marker.getObjectByName("sapiens-cranium-shadow");
      const figure = marker.getObjectByName("creature-model:out-of-africa");
      if (!fit || !figure) return;
      const scale = marker.scale.x || 1;
      const ox = fit.userData.offsetX || 0;
      const oz = fit.userData.offsetZ || 0;
      marker.updateMatrixWorld(true);
      const worldPos = new THREE.Vector3(ox, 0, oz);
      marker.localToWorld(worldPos);
      const ground = terrainY(stop.era, worldPos.x, worldPos.z);
      const origin = new THREE.Vector3();
      marker.getWorldPosition(origin);
      const groundLocal = (ground - origin.y) / scale;
      const visibleBox = (root) => {
        const box = new THREE.Box3();
        root.updateMatrixWorld(true);
        root.traverse((o) => {
          if (!o.isMesh || !o.visible || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const part = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
          box.union(part);
        });
        return box;
      };
      figure.updateMatrixWorld(true);
      fit.position.x = ox;
      fit.position.z = oz;
      fit.position.y = 0;
      fit.updateMatrixWorld(true);
      const figBox = visibleBox(figure);
      const skullBox = visibleBox(fit);
      if (figBox.isEmpty() || skullBox.isEmpty()) return;
      // Float the skull so its crown sits level with the hunter's crown.
      const crownLocal = (figBox.max.y - origin.y) / scale;
      const maxLocalY = (skullBox.max.y - origin.y) / scale;
      const restY = crownLocal - maxLocalY;
      const bob = Math.sin(performance.now() * 0.00155) * 0.045;
      fit.position.y = restY + bob;
      if (shadow) {
        shadow.position.set(ox, groundLocal + 0.02, oz);
        const lift = 0.5 + 0.5 * Math.sin(performance.now() * 0.00155);
        shadow.material.opacity = 0.22 + lift * 0.08;
        shadow.scale.setScalar(0.92 + lift * 0.08);
      }
    }
    function railGroundY(x, z) {
      if (longWalkOn && longWalk && longWalk.contains(x, z)) return SURFACE + 0.14;
      const isl = islandAt(x, z);
      if (isl) return terrainY(isl, x, z);
      const b = bridgeHit(x, z, 3);
      if (b) return b.y + 0.02;
      return SURFACE;
    }
    const rail = { pts: [], cum: [], len: 0, stopS: [] };
    function railInside(isl, x, z, margin) {
      return Math.hypot(x - isl.cx, z - isl.cz) <= isl.walk - margin;
    }
    function placeWalkStops() {
      for (const stop of stops) refreshStationKeep(stop);
      const n = stops.length;
      for (let i = 0; i < n; i++) {
        const stop = stops[i];
        const isl = stop.era;
        const prev = stops[i - 1] ? (stops[i - 1].walkPos || stops[i - 1].position) : (isl.inGate ? isl.inGate.position : null);
        const next = stops[i + 1] ? stops[i + 1].position : (isl.outGate ? isl.outGate.position : null);
        const ax = prev ? prev.x : stop.position.x;
        const az = prev ? prev.z : stop.position.z;
        const bx = next ? next.x : stop.position.x;
        const bz = next ? next.z : stop.position.z;
        let tx = bx - ax, tz = bz - az;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl; tz /= tl;
        const px = -tz, pz = tx;
        const cands = [];
        for (const side of [1, -1]) {
          cands.push([px * side, pz * side]);
          for (const tilt of [0.5, -0.5, 0.85, -0.85]) {
            const dx = px * side + tx * tilt, dz = pz * side + tz * tilt;
            const dl = Math.hypot(dx, dz);
            cands.push([dx / dl, dz / dl]);
          }
        }
        let ox = stop.position.x - isl.cx, oz = stop.position.z - isl.cz;
        const ol = Math.hypot(ox, oz);
        if (ol > 0.5) { ox /= ol; oz /= ol; cands.push([ox, oz], [-ox, -oz]); }
        const d = stop.keep + 0.25;
        let best = null;
        for (let ci = 0; ci < cands.length; ci++) {
          const [dx, dz] = cands[ci];
          const x = stop.position.x + dx * d, z = stop.position.z + dz * d;
          if (!railInside(isl, x, z, 1.2)) continue;
          let clear = Infinity;
          for (const other of stops) {
            if (other === stop || other.era !== isl) continue;
            clear = Math.min(clear, Math.hypot(other.position.x - x, other.position.z - z) - other.keep);
          }
          const score = Math.min(clear, 6) - ci * 0.04;
          if (!best || score > best.score) best = { x, z, score, clear };
        }
        if (!best) {
          const dx = ol > 0.5 ? -ox : px, dz = ol > 0.5 ? -oz : pz;
          best = { x: stop.position.x + dx * d, z: stop.position.z + dz * d };
        }
        stop.walkPos = new THREE.Vector3(best.x, railGroundY(best.x, best.z), best.z);
      }
    }
    function pushOutOfStations(x, z) {
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (const stop of stops) {
          const dx = x - stop.position.x, dz = z - stop.position.z;
          const dist = Math.hypot(dx, dz);
          const lim = stop.keep + 0.05;
          if (dist < lim) {
            if (dist < 1e-4) { x = stop.position.x + lim; }
            else { x = stop.position.x + (dx / dist) * lim; z = stop.position.z + (dz / dist) * lim; }
            moved = true;
          }
        }
        if (!moved) break;
      }
      return { x, z };
    }
    function clampInsideIsland(isl, x, z, margin) {
      const dx = x - isl.cx, dz = z - isl.cz;
      const d = Math.hypot(dx, dz);
      const lim = isl.walk - margin;
      if (d > lim && d > 1e-6) return { x: isl.cx + (dx / d) * lim, z: isl.cz + (dz / d) * lim };
      return { x, z };
    }
    function pushOutOfStationsOn(isl, x, z) {
      const R = isl.walk - 1.25;
      for (let pass = 0; pass < 8; pass++) {
        let moved = false;
        for (const stop of stops) {
          if (stop.era !== isl) continue;
          const lim = stop.keep + 0.05;
          const dx = x - stop.position.x, dz = z - stop.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist >= lim) continue;
          moved = true;
          const sx = stop.position.x, sz = stop.position.z;
          const inside = (px, pz) => Math.hypot(px - isl.cx, pz - isl.cz) <= R + 1e-6;
          let nx, nz;
          if (dist < 1e-4) { nx = isl.cx - sx; nz = isl.cz - sz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
          else { nx = dx / dist; nz = dz / dist; }
          const rx = sx + nx * lim, rz = sz + nz * lim;
          if (inside(rx, rz)) { x = rx; z = rz; continue; }
          // Radial exit would leave the island: use the keep-circle / rim-circle intersections,
          // choosing the one on the same side as the incoming point (never the far side).
          const ddx = isl.cx - sx, ddz = isl.cz - sz;
          const D = Math.hypot(ddx, ddz);
          let cands = [];
          if (D > 1e-6 && D < lim + R && D > Math.abs(lim - R)) {
            const aa = (lim * lim - R * R + D * D) / (2 * D);
            const h2 = lim * lim - aa * aa;
            const h = Math.sqrt(Math.max(0, h2));
            const mx = sx + (ddx / D) * aa, mz = sz + (ddz / D) * aa;
            cands.push([mx + (-ddz / D) * h, mz + (ddx / D) * h], [mx - (-ddz / D) * h, mz - (ddx / D) * h]);
          }
          if (!cands.length) {
            const l = Math.hypot(isl.cx - sx, isl.cz - sz) || 1;
            cands.push([sx + ((isl.cx - sx) / l) * lim, sz + ((isl.cz - sz) / l) * lim]);
          }
          let best = cands[0], bd = Infinity;
          for (const c of cands) { const d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; best = c; } }
          x = best[0]; z = best[1];
        }
        const c = clampInsideIsland(isl, x, z, 1.25);
        x = c.x; z = c.z;
        if (!moved) break;
      }
      return { x, z };
    }
    function bridgeCorridorPush(isl, x, z, approaches) {
      for (const br of bridges) {
        if (br.from !== isl && br.to !== isl) continue;
        let nearApproach = false;
        for (const ap of approaches) if (Math.hypot(x - ap.x, z - ap.z) < 0.6) nearApproach = true;
        if (nearApproach) continue;
        const c = closestOnPolyline(x, z, br.samples);
        const d = Math.sqrt(c.d2);
        const clear = BRIDGE_HALF + 1.3;
        if (d >= clear) continue;
        let nx = x - c.x, nz = z - c.z;
        let nl = Math.hypot(nx, nz);
        if (nl < 1e-3) {
          const a = br.samples[0], b = br.samples[br.samples.length - 1];
          nx = -(b.z - a.z); nz = b.x - a.x; nl = Math.hypot(nx, nz) || 1;
          if ((isl.cx - c.x) * nx + (isl.cz - c.z) * nz < 0) { nx = -nx; nz = -nz; }
        }
        x = c.x + (nx / nl) * clear; z = c.z + (nz / nl) * clear;
      }
      return { x, z };
    }
    function bridgeApproach(br, atFrom) {
      const smp = br.samples;
      const e = atFrom ? smp[0] : smp[smp.length - 1];
      const n = atFrom ? smp[2] : smp[smp.length - 3];
      let tx = e.x - n.x, tz = e.z - n.z;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l; tz /= l;
      return { x: e.x + tx * 2.6, z: e.z + tz * 2.6 };
    }
    // ---- Rail geometry helpers (direct straight segments + gentle avoidance) ----
    const BR_CLEAR = BRIDGE_HALF + 0.9; // island rail keeps this far from a bridge deck span
    // Per-bridge cache for the rail builder: segment data in flat arrays, a bounding box for quick
    // rejection, and a reusable result object (railValid only reads .d, so no allocation per call).
    const bridgeRailCache = new Map();
    function bridgeRailData(br) {
      let d = bridgeRailCache.get(br);
      if (d) return d;
      const smp = br.samples;
      const n = smp.length - 1;
      const ax = new Float64Array(n), az = new Float64Array(n), abx = new Float64Array(n), abz = new Float64Array(n), inv = new Float64Array(n);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < n; i++) {
        const a = smp[i], b = smp[i + 1];
        ax[i] = a.x; az[i] = a.z; abx[i] = b.x - a.x; abz[i] = b.z - a.z;
        inv[i] = 1 / (abx[i] * abx[i] + abz[i] * abz[i] || 1);
      }
      for (const p of smp) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
      d = { smp, n, ax, az, abx, abz, inv, minX, maxX, minZ, maxZ, res: { d: 0, best: null }, far: { d: Infinity, best: null } };
      bridgeRailCache.set(br, d);
      return d;
    }
    function bridgeSpanDist(br, x, z) {
      // Distance to the bridge deck span; Infinity when the closest point is a deck end
      // (i.e. the query point lies beyond the entrance, in the approach zone).
      const D = bridgeRailData(br);
      // Outside the deck's bounding box by more than any clearance the rail builder tests:
      // the true span distance is larger than that, so the point cannot be blocked.
      const FAR = BR_CLEAR + 0.2 + 0.5;
      const ox = x < D.minX ? D.minX - x : x > D.maxX ? x - D.maxX : 0;
      const oz = z < D.minZ ? D.minZ - z : z > D.maxZ ? z - D.maxZ : 0;
      if (ox > FAR || oz > FAR || ox * ox + oz * oz > FAR * FAR) return D.far;
      const smp = D.smp;
      let bd = Infinity, bi = 0, btraw = 0, bpx = 0, bpz = 0;
      for (let i = 0; i < D.n; i++) {
        const abx = D.abx[i], abz = D.abz[i];
        const traw = ((x - D.ax[i]) * abx + (z - D.az[i]) * abz) * D.inv[i];
        const t = Math.max(0, Math.min(1, traw));
        const px = D.ax[i] + abx * t, pz = D.az[i] + abz * t;
        const d = Math.hypot(x - px, z - pz);
        if (d < bd) { bd = d; bi = i; btraw = traw; bpx = px; bpz = pz; }
      }
      const best = { d: bd, i: bi, traw: btraw, px: bpx, pz: bpz };
      const r = D.res;
      r.best = best;
      r.d = ((best.i === 0 && best.traw <= 0) || (best.i === smp.length - 2 && best.traw >= 1)) ? Infinity : best.d;
      return r;
    }
    const islandBridgeCache = new Map();
    function islandBridges(isl) {
      let list = islandBridgeCache.get(isl);
      if (!list) { list = bridges.filter((br) => br.from === isl || br.to === isl); islandBridgeCache.set(isl, list); }
      return list;
    }
    // Memoized per station; recomputed if the station or its walk stop moves.
    const stationRailRadiusCache = new Map();
    function stationRailRadius(st) {
      const w0 = st.walkPos;
      const c = stationRailRadiusCache.get(st);
      if (c && c.px === st.position.x && c.pz === st.position.z && c.wx === (w0 ? w0.x : null) && c.wz === (w0 ? w0.z : null) && c.keep === st.keep && c.ring === st.ringOuter) return c.R;
      const R = computeStationRailRadius(st);
      stationRailRadiusCache.set(st, { R, px: st.position.x, pz: st.position.z, wx: w0 ? w0.x : null, wz: w0 ? w0.z : null, keep: st.keep, ring: st.ringOuter });
      return R;
    }
    function computeStationRailRadius(st) {
      // Keep-out radius for the rail, never larger than what the station's own walk stop allows.
      const w = st.walkPos;
      const dw = w ? Math.hypot(w.x - st.position.x, w.z - st.position.z) : st.keep;
      return Math.max(Math.min(st.keep + 0.04, dw - 0.12), Math.min(st.ringOuter + 0.8, dw - 0.12));
    }
    // Flat per-island station list (x, z, keep-out radius) so railValid, which runs millions of
    // times while routing, avoids per-station object/property lookups. Rebuilt if anything it
    // depends on changed, so results are identical to querying each station directly.
    const islandStationCache = new Map();
    let islandStationStamp = -1;
    function islandStationData(isl) {
      // Station keep-out radii depend on keep, which refreshStationKeep updates; key on those values.
      if (keepGen !== islandStationStamp) { islandStationCache.clear(); islandStationStamp = keepGen; }
      let c = islandStationCache.get(isl);
      if (c) return c;
      const list = stops.filter((st) => st.era === isl);
      const n = list.length;
      c = { n, x: new Float64Array(n), z: new Float64Array(n), r: new Float64Array(n) };
      for (let k = 0; k < n; k++) {
        const st = list[k];
        c.x[k] = st.position.x; c.z[k] = st.position.z; c.r[k] = stationRailRadius(st);
      }
      islandStationCache.set(isl, c);
      return c;
    }
    function railValid(isl, x, z, ignoreStops) {
      if (!railInside(isl, x, z, 1.25)) return false;
      if (!ignoreStops) {
        const S = islandStationData(isl);
        for (let k = 0; k < S.n; k++) {
          if (Math.hypot(x - S.x[k], z - S.z[k]) < S.r[k]) return false;
        }
      }
      for (const br of islandBridges(isl)) if (bridgeSpanDist(br, x, z).d < BR_CLEAR) return false;
      return true;
    }
    // Exact clearance shortcuts for segClear. They only ever answer "clear" when every sample the
    // original check would test is valid, so segClear returns exactly the same result as before.
    function orient(ax, az, bx, bz, cx, cz) { return (bx - ax) * (cz - az) - (bz - az) * (cx - ax); }
    function ptSegD2(px, pz, ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az;
      const l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const qx = ax + dx * t - px, qz = az + dz * t - pz;
      return qx * qx + qz * qz;
    }
    function segSegD2(ax, az, bx, bz, cx, cz, dx, dz) {
      const o1 = orient(ax, az, bx, bz, cx, cz), o2 = orient(ax, az, bx, bz, dx, dz);
      const o3 = orient(cx, cz, dx, dz, ax, az), o4 = orient(cx, cz, dx, dz, bx, bz);
      if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return 0;
      return Math.min(ptSegD2(ax, az, cx, cz, dx, dz), ptSegD2(bx, bz, cx, cz, dx, dz), ptSegD2(cx, cz, ax, az, bx, bz), ptSegD2(dx, dz, ax, az, bx, bz));
    }
    // Squared distance from point p to segment ab, plus where along ab (0..L) the closest point lies.
    const _psc = { d2: 0, along: 0 };
    function ptSegClosest(px, pz, ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az;
      const L = Math.hypot(dx, dz);
      let t = L > 0 ? ((px - ax) * dx + (pz - az) * dz) / (L * L) : 0;
      t = Math.max(0, Math.min(1, t));
      const qx = ax + dx * t - px, qz = az + dz * t - pz;
      _psc.d2 = qx * qx + qz * qz;
      _psc.along = t * L;
      return _psc;
    }
    // True only if one of the interior samples segClear tests, at distances k*L/n (k = 1..n-1),
    // lies strictly inside the keep-out disk (cx, cz, R). Then segClear is certainly false.
    function diskHitsSample(cx, cz, R, a, b, L, n) {
      if (n < 2) return false;
      const c = ptSegClosest(cx, cz, a.x, a.z, b.x, b.z);
      if (c.d2 >= R * R) return false;
      const h = Math.sqrt(R * R - c.d2) - 1e-6; // half-length of the chord inside the disk
      const step = L / n;
      let k0 = Math.max(1, Math.ceil((c.along - h) / step));
      const k1 = Math.min(n - 1, Math.floor((c.along + h) / step));
      const dx = b.x - a.x, dz = b.z - a.z;
      for (; k0 <= k1; k0++) {
        const t = k0 / n;
        const ex = a.x + dx * t - cx, ez = a.z + dz * t - cz;
        if (Math.hypot(ex, ez) < R) return true;
      }
      return false;
    }
    function segDefinitelyBlocked(isl, a, b) {
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.ceil(L / 0.2));
      if (n < 2) return false;
      const S = islandStationData(isl);
      for (let k = 0; k < S.n; k++) if (diskHitsSample(S.x[k], S.z[k], S.r[k], a, b, L, n)) return true;
      return false;
    }
    function segDefinitelyClear(isl, a, b) {
      // Island interior is a disk, so a segment with both ends inside stays inside.
      if (!railInside(isl, a.x, a.z, 1.25) || !railInside(isl, b.x, b.z, 1.25)) return false;
      const S = islandStationData(isl);
      for (let k = 0; k < S.n; k++) {
        const rr = S.r[k] + 1e-6;
        if (ptSegD2(S.x[k], S.z[k], a.x, a.z, b.x, b.z) < rr * rr) return false;
      }
      const cc = BR_CLEAR + 1e-6;
      for (const br of islandBridges(isl)) {
        const D = bridgeRailData(br);
        const smp = D.smp;
        // Only the deck span counts (points beyond the entrances are exempt), so skip the end pieces'
        // contribution the same way bridgeSpanDist does: test against the span but ignore a segment
        // that lies entirely beyond an entrance.
        for (let i = 0; i < D.n; i++) {
          const cx = D.ax[i], cz = D.az[i], ex = cx + D.abx[i], ez = cz + D.abz[i];
          if (segSegD2(a.x, a.z, b.x, b.z, cx, cz, ex, ez) < cc * cc) return false;
        }
      }
      return true;
    }
    function segClear(isl, a, b) {
      if (segDefinitelyClear(isl, a, b)) return true;
      if (segDefinitelyBlocked(isl, a, b)) return false;
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.ceil(L / 0.2));
      for (let k = 1; k < n; k++) {
        const t = k / n;
        if (!railValid(isl, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, false)) return false;
      }
      return true;
    }
    // Visibility-graph routing from a to b around station keep-outs, bridge corridors and the rim.
    function routeLeg(isl, a, b) {
      if (segClear(isl, a, b)) return [a, b];
      const cand = [];
      const addC = (x, z) => {
        if (!railValid(isl, x, z, false)) return;
        if (Math.hypot(x - a.x, z - a.z) < 0.05 || Math.hypot(x - b.x, z - b.z) < 0.05) return;
        cand.push({ x, z });
      };
      for (const st of stops) {
        if (st.era !== isl) continue;
        const R0 = stationRailRadius(st);
        // Only stations near this leg matter.
        const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
        let t = ((st.position.x - a.x) * dx + (st.position.z - a.z) * dz) / l2;
        t = Math.max(0, Math.min(1, t));
        if (Math.hypot(a.x + dx * t - st.position.x, a.z + dz * t - st.position.z) > R0 + 3) continue;
        for (const R of [R0 + 0.3, R0 + 1.2]) for (let m = 0; m < 24; m++) {
          const ang = (m / 24) * Math.PI * 2;
          addC(st.position.x + Math.cos(ang) * R, st.position.z + Math.sin(ang) * R);
        }
      }
      for (const br of islandBridges(isl)) {
        const smp = br.samples;
        for (let i = 0; i < smp.length; i += 2) {
          const p0 = smp[Math.max(0, i - 1)], p1 = smp[Math.min(smp.length - 1, i + 1)];
          let nx = -(p1.z - p0.z), nz = p1.x - p0.x;
          const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
          for (const sgn of [1, -1]) for (const off of [BR_CLEAR + 0.3, BR_CLEAR + 1.4]) addC(smp[i].x + nx * sgn * off, smp[i].z + nz * sgn * off);
        }
        // Points just outside the deck ends, beside the entrance.
        for (const e of [0, smp.length - 1]) {
          const n = e === 0 ? smp[1] : smp[smp.length - 2];
          let tx = smp[e].x - n.x, tz = smp[e].z - n.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          for (const sgn of [1, -1]) addC(smp[e].x + tx * 1.0 - tz * sgn * (BR_CLEAR + 0.4), smp[e].z + tz * 1.0 + tx * sgn * (BR_CLEAR + 0.4));
        }
      }
      const V = [a, b, ...cand];
      const n = V.length;
      const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
      dist[0] = 0;
      for (let it = 0; it < n; it++) {
        let u = -1;
        for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
        if (u < 0 || dist[u] === Infinity || u === 1) break;
        done[u] = true;
        for (let v = 0; v < n; v++) {
          if (done[v] || v === u) continue;
          const w = Math.hypot(V[v].x - V[u].x, V[v].z - V[u].z);
          if (dist[u] + w >= dist[v]) continue;
          if (!segClear(isl, V[u], V[v])) continue;
          dist[v] = dist[u] + w; prev[v] = u;
        }
      }
      if (dist[1] === Infinity) {
        // Fallback: straight leg, then push samples out of stations / bridge corridors.
        const L = Math.hypot(b.x - a.x, b.z - a.z);
        const n = Math.max(2, Math.round(L / RAIL_STEP));
        const out = [a];
        for (let k = 1; k < n; k++) {
          const t = k / n;
          let q = pushOutOfStationsOn(isl, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
          q = clampInsideIsland(isl, q.x, q.z, 1.25);
          out.push({ x: q.x, z: q.z });
        }
        out.push(b);
        return out;
      }
      const path = [];
      for (let u = 1; u !== -1; u = prev[u]) path.push(V[u]);
      return path.reverse();
    }
    // Sample a polyline with gently rounded corners (quadratic fillets), keeping samples valid.
    function samplePolyline(isl, nodes, step) {
      const out = [];
      const FILLET = 1.4;
      const pieces = [];
      for (let i = 0; i < nodes.length; i++) {
        if (i === 0 || i === nodes.length - 1 || (nodes[i].stop != null && nodes[i].stop >= 0)) { pieces.push({ type: "pt", p: nodes[i] }); continue; }
        const p = nodes[i - 1], c = nodes[i], q = nodes[i + 1];
        const d1 = Math.hypot(c.x - p.x, c.z - p.z), d2 = Math.hypot(q.x - c.x, q.z - c.z);
        const f = Math.min(FILLET, d1 * 0.4, d2 * 0.4);
        const a = { x: c.x + ((p.x - c.x) / (d1 || 1)) * f, z: c.z + ((p.z - c.z) / (d1 || 1)) * f };
        const b = { x: c.x + ((q.x - c.x) / (d2 || 1)) * f, z: c.z + ((q.z - c.z) / (d2 || 1)) * f };
        // Only round if the fillet stays valid; otherwise keep the sharp corner.
        let ok = true;
        for (let k = 0; k <= 6 && ok; k++) {
          const t = k / 6, u = 1 - t;
          const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x;
          const z = u * u * a.z + 2 * u * t * c.z + t * t * b.z;
          if (!railValid(isl, x, z, false)) ok = false;
        }
        if (ok && f > 0.05) pieces.push({ type: "fillet", a, c, b });
        else pieces.push({ type: "pt", p: c });
      }
      const emit = (x, z, node) => {
        const last = out[out.length - 1];
        if (last && Math.hypot(last.x - x, last.z - z) < 1e-3) { if (node) last.node = node; return; }
        out.push({ x, z, node: node || null });
      };
      for (let i = 0; i < pieces.length; i++) {
        const pc = pieces[i];
        if (pc.type === "pt") emit(pc.p.x, pc.p.z, pc.p);
        else {
          const n = 8;
          for (let k = 0; k <= n; k++) {
            const t = k / n, u = 1 - t;
            emit(u * u * pc.a.x + 2 * u * t * pc.c.x + t * t * pc.b.x, u * u * pc.a.z + 2 * u * t * pc.c.z + t * t * pc.b.z, k === 0 || k === n ? null : null);
          }
        }
      }
      // Densify straight runs.
      const dense = [];
      for (let i = 0; i < out.length; i++) {
        dense.push(out[i]);
        if (i < out.length - 1) {
          const a = out[i], b = out[i + 1];
          const L = Math.hypot(b.x - a.x, b.z - a.z);
          const n = Math.floor(L / step);
          for (let k = 1; k <= n; k++) {
            const t = k / (n + 1);
            dense.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, node: null });
          }
        }
      }
      return dense;
    }
    function moveStopOffBridges(stop) {
      const isl = stop.era;
      const w = stop.walkPos;
      const bad = () => {
        for (const br of islandBridges(isl)) if (bridgeSpanDist(br, w.x, w.z).d < BR_CLEAR + 0.2) return true;
        return !railInside(isl, w.x, w.z, 1.3);
      };
      if (!bad()) return;
      const R = stop.keep + 0.25;
      let best = null;
      for (let m = 0; m < 72; m++) {
        const ang = (m / 72) * Math.PI * 2;
        const x = stop.position.x + Math.cos(ang) * R, z = stop.position.z + Math.sin(ang) * R;
        if (!railInside(isl, x, z, 1.3)) continue;
        let ok = true;
        for (const br of islandBridges(isl)) if (bridgeSpanDist(br, x, z).d < BR_CLEAR + 0.2) ok = false;
        if (!ok) continue;
        let clear = Infinity;
        for (const o of stops) if (o !== stop && o.era === isl) clear = Math.min(clear, Math.hypot(o.position.x - x, o.position.z - z) - o.keep);
        const near = Math.hypot(x - w.x, z - w.z);
        const score = Math.min(clear, 4) * 2 - near * 0.1;
        if (!best || score > best.score) best = { x, z, score };
      }
      if (best) { w.x = best.x; w.z = best.z; }
    }
    function safeApproach(isl, ap) {
      if (railValid(isl, ap.x, ap.z, false)) return ap;
      let best = null;
      for (let ri = 0; ri < 8; ri++) {
        const rad = 0.5 + ri * 0.5;
        for (let m = 0; m < 24; m++) {
          const ang = (m / 24) * Math.PI * 2;
          const x = ap.x + Math.cos(ang) * rad, z = ap.z + Math.sin(ang) * rad;
          if (!railValid(isl, x, z, false)) continue;
          // Prefer staying close to the approach axis in front of the entrance.
          if (!best || rad < best.rad) best = { x, z, rad };
        }
        if (best) break;
      }
      return best ? { x: best.x, z: best.z } : ap;
    }
    // Where a bridge deck passes very close to a station ring, shift the walk line slightly
    // sideways on the deck (never more than 0.45 from the centerline, well inside the rails).
    function offsetBridgeAwayFromStations(out) {
      const MAXOFF = 0.45, WANT = 0.3;
      const n = out.length;
      let j = 0;
      while (j < n) {
        if (!out[j].bridge) { j++; continue; }
        let e = j;
        while (e + 1 < n && out[e + 1].bridge) e++;
        const m = e - j + 1;
        const off = new Array(m).fill(0);
        for (let k = 0; k < m; k++) {
          const p = out[j + k];
          const a = out[Math.max(j, j + k - 1)], b = out[Math.min(e, j + k + 1)];
          let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          const nx = -tz, nz = tx;
          let bestOff = 0, bestClear = -Infinity;
          for (let o = -MAXOFF; o <= MAXOFF + 1e-9; o += 0.05) {
            const x = p.x + nx * o, z = p.z + nz * o;
            let clear = Infinity;
            for (const st of stops) clear = Math.min(clear, Math.hypot(x - st.position.x, z - st.position.z) - st.ringOuter);
            const score = Math.min(clear, WANT) - Math.abs(o) * 0.02;
            if (score > bestClear) { bestClear = score; bestOff = o; }
          }
          off[k] = bestOff;
        }
        // Smooth and taper offsets to zero at both ends of the bridge piece.
        for (let it = 0; it < 12; it++) {
          const c = off.slice();
          for (let k = 1; k < m - 1; k++) off[k] = c[k] * 0.5 + (c[k - 1] + c[k + 1]) * 0.25;
        }
        for (let k = 0; k < m; k++) {
          const taper = Math.min(1, k / 6, (m - 1 - k) / 6);
          off[k] *= Math.max(0, taper);
        }
        for (let k = 0; k < m; k++) {
          const p = out[j + k];
          const a = out[Math.max(j, j + k - 1)], b = out[Math.min(e, j + k + 1)];
          let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          p.x += -tz * off[k]; p.z += tx * off[k];
        }
        j = e + 1;
      }
    }
    // Line layout: stations are ~3.6 apart, so walk stops on alternating sides would make the
    // rail cross the station line between two stations (through their rings). Put every Earth
    // walk stop on the same side of the line, the side away from the volcano, so the rail runs
    // beside the line.
    function placeEarthLineWalkStops() {
      const isl = earthIsland;
      const ax = isl.cx + EARTH_LINE_A.x, az = isl.cz + EARTH_LINE_A.z;
      const dx = EARTH_LINE_B.x - EARTH_LINE_A.x, dz = EARTH_LINE_B.z - EARTH_LINE_A.z;
      const L = Math.hypot(dx, dz) || 1;
      // Direction of decreasing signed side distance (away from the volcano).
      const nx = -dz / L, nz = dx / L;
      for (const stop of earthStops) {
        const d = stop.keep + 0.25;
        let x = stop.position.x + nx * d, z = stop.position.z + nz * d;
        if (!railInside(isl, x, z, 1.35)) {
          // Slide along the keep circle toward the island center until inside the rim.
          let best = null;
          for (let m = 1; m <= 30; m++) {
            for (const sgn of [1, -1]) {
              const ang = sgn * m * 0.05;
              const cx = nx * Math.cos(ang) - nz * Math.sin(ang), cz = nx * Math.sin(ang) + nz * Math.cos(ang);
              const px = stop.position.x + cx * d, pz = stop.position.z + cz * d;
              if (!railInside(isl, px, pz, 1.35)) continue;
              const side = ((px - ax) * dz - (pz - az) * dx) / L;
              if (side > -2.6) continue;
              let clear = Infinity;
              for (const o of earthStops) if (o !== stop) clear = Math.min(clear, Math.hypot(o.position.x - px, o.position.z - pz) - o.keep);
              const score = Math.min(clear, 4) - m * 0.02;
              if (!best || score > best.score) best = { x: px, z: pz, score };
            }
            if (best) break;
          }
          if (best) { x = best.x; z = best.z; }
        }
        stop.walkPos = new THREE.Vector3(x, railGroundY(x, z), z);
      }
    }

    function placeHominidTrailWalkStops() {
      const isl = islands.find((item) => item.name === "Hominid Era");
      if (!isl || !isl.hominidWalk) return;
      const homStops = stops.filter((st) => st.era === isl);
      homStops.forEach((st, i) => {
        const p = isl.hominidWalk[i];
        if (!p) return;
        const x = isl.cx + p.x;
        const z = isl.cz + p.z;
        st.walkPos = new THREE.Vector3(x, railGroundY(x, z), z);
      });
    }

    function bridgeClearanceAt(isl, x, z) {
      let best = Infinity;
      for (const br of bridges) {
        if (br.from !== isl && br.to !== isl) continue;
        best = Math.min(best, Math.sqrt(closestOnPolyline(x, z, br.samples).d2));
      }
      for (const gate of gateways) {
        if (gate.island !== isl) continue;
        const sx = -gate.dir.z, sz = gate.dir.x;
        for (const sgn of [-1, 1]) {
          const px = gate.position.x + sx * sgn * 2.25;
          const pz = gate.position.z + sz * sgn * 2.25;
          best = Math.min(best, Math.hypot(x - px, z - pz));
        }
      }
      return best;
    }
    function buildRail() {
      placeWalkStops();
      if (earthLayout === "line") placeEarthLineWalkStops();
      placeHominidTrailWalkStops();
      for (const stop of stops) {
        const isl = stop.era;
        const w = stop.walkPos;
        if (!railInside(isl, w.x, w.z, 1.3)) {
          const c = clampInsideIsland(isl, w.x, w.z, 1.35);
          const q = pushOutOfStationsOn(isl, c.x, c.z);
          w.x = q.x; w.z = q.z;
        }
        moveStopOffBridges(stop);
        w.y = railGroundY(w.x, w.z);
      }
      restoreMovedStationViews();
      const out = [];
      const add = (x, z, y, bridge, stop, era) => {
        const last = out[out.length - 1];
        if (last && Math.hypot(last.x - x, last.z - z) < 0.05 && (stop == null || stop < 0) && last.stop < 0) return;
        out.push({ x, z, y, bridge: !!bridge, stop: stop == null ? -1 : stop, era: era || null });
      };
      for (let ei = 0; ei < islands.length; ei++) {
        const isl = islands[ei];
        const islStops = stops.filter((st) => st.era === isl);
        if (!islStops.length) continue;
        const inAp = isl.inGate ? safeApproach(isl, bridgeApproach(isl.inGate.bridge, false)) : null;
        const outAp = isl.outGate ? safeApproach(isl, bridgeApproach(isl.outGate.bridge, true)) : null;
        if (isl.hominidTrail && isl.hominidTrail.length > 1) {
          // Follow the lazy S itself so the bends stay curved and Indy never cuts a chord.
          if (inAp) add(inAp.x, inAp.z, terrainY(isl, inAp.x, inAp.z), false, -1, isl.name);
          const worldTrail = isl.hominidTrail.map((p) => ({ x: isl.cx + p.x, z: isl.cz + p.z }));
          const tags = worldTrail.map(() => -1);
          for (const st of islStops) {
            let best = 0, bd = Infinity;
            for (let i = 0; i < worldTrail.length; i++) {
              const d = Math.hypot(worldTrail[i].x - st.walkPos.x, worldTrail[i].z - st.walkPos.z);
              if (d < bd) { bd = d; best = i; }
            }
            tags[best] = stops.indexOf(st);
            st.walkPos.x = worldTrail[best].x;
            st.walkPos.z = worldTrail[best].z;
            st.walkPos.y = railGroundY(st.walkPos.x, st.walkPos.z);
            // Front of the exhibit faces the walker standing at this trail stop.
            st.marker.rotation.y = Math.atan2(st.walkPos.x - st.position.x, st.walkPos.z - st.position.z);
          }
          for (let i = 0; i < worldTrail.length; i++) {
            add(worldTrail[i].x, worldTrail[i].z, terrainY(isl, worldTrail[i].x, worldTrail[i].z), false, tags[i], isl.name);
          }
          if (outAp) add(outAp.x, outAp.z, terrainY(isl, outAp.x, outAp.z), false, -1, isl.name);
        } else {
          const nodes = [];
          if (inAp) nodes.push({ x: inAp.x, z: inAp.z, stop: -1 });
          const lineHere = earthLayout === "line" && isl === earthIsland;
          if (lineHere && inAp) for (const v of EARTH_LINE_VIA_IN) nodes.push({ x: isl.cx + v.x, z: isl.cz + v.z, stop: -1 });
          for (const st of islStops) nodes.push({ x: st.walkPos.x, z: st.walkPos.z, stop: stops.indexOf(st) });
          if (lineHere && outAp) for (const v of EARTH_LINE_VIA_OUT) nodes.push({ x: isl.cx + v.x, z: isl.cz + v.z, stop: -1 });
          if (outAp) nodes.push({ x: outAp.x, z: outAp.z, stop: -1 });
          const routed = [nodes[0]];
          for (let i = 0; i < nodes.length - 1; i++) {
            const leg = routeLeg(isl, nodes[i], nodes[i + 1]);
            for (let k = 1; k < leg.length; k++) routed.push(leg[k]);
          }
          const dense = nodes.length === 1 ? [{ x: nodes[0].x, z: nodes[0].z, node: nodes[0] }] : samplePolyline(isl, routed, RAIL_STEP);
          for (const p of dense) {
            const stIdx = p.node && p.node.stop != null ? p.node.stop : -1;
            add(p.x, p.z, terrainY(isl, p.x, p.z), false, stIdx, isl.name);
          }
        }
        if (outAp && ei < islands.length - 1) {
          const br = isl.outGate.bridge;
          const smp = br.samples;
          const steps = 8;
          for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            const x = outAp.x + (smp[0].x - outAp.x) * t, z = outAp.z + (smp[0].z - outAp.z) * t;
            const islY = terrainY(islandAt(x, z) || isl, x, z);
            add(x, z, Math.max(islY, smp[0].y + 0.02), k === steps, -1, k === steps ? null : isl.name);
          }
          for (let k = 1; k < smp.length; k++) add(smp[k].x, smp[k].z, smp[k].y + 0.02, true, -1, null);
          const next = islands[ei + 1];
          const nAp = bridgeApproach(br, false);
          const last = smp[smp.length - 1];
          for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            const x = last.x + (nAp.x - last.x) * t, z = last.z + (nAp.z - last.z) * t;
            const islY = terrainY(islandAt(x, z) || next, x, z);
            add(x, z, k === steps ? islY : Math.max(islY, last.y + 0.02), k === 1, -1, k === steps ? next.name : null);
          }
        }
      }
      offsetBridgeAwayFromStations(out);
      rail.pts = out;
      rail.cum = [0];
      for (let j = 1; j < out.length; j++) rail.cum.push(rail.cum[j - 1] + Math.hypot(out[j].x - out[j - 1].x, out[j].z - out[j - 1].z));
      rail.len = rail.cum[rail.cum.length - 1];
      rail.stopS = stops.map(() => 0);
      out.forEach((p, j) => { if (p.stop >= 0) rail.stopS[p.stop] = rail.cum[j]; });
      if (earthLayout === "current" && earthCurrentView !== undefined) rememberEarthCurrentView();
    }
    function railIndexAt(s) {
      const cum = rail.cum;
      let lo = 0, hi = cum.length - 1;
      while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
      return lo;
    }
    rail.at = function (s) {
      s = Math.max(0, Math.min(rail.len, s));
      const j = railIndexAt(s);
      const a = rail.pts[j], b = rail.pts[Math.min(j + 1, rail.pts.length - 1)];
      const seg = rail.cum[j + 1] - rail.cum[j] || 1;
      const t = Math.max(0, Math.min(1, (s - rail.cum[j]) / seg));
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      let y = railGroundY(x, z);
      if (a.y != null && b.y != null && (a.bridge || b.bridge)) y = Math.max(y, a.y + (b.y - a.y) * t);
      return { x, z, y };
    };
    rail.tangent = function (s) {
      const a = rail.at(s - 0.4), b = rail.at(s + 0.4);
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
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
    /* Earth station layouts. "current" is the original grid (default). "line" places Earth's
       10 stations in one straight chronological line inside the same island. Only station
       positions (markers, stops, the island route) change; island shape, terrain, and scenery
       are untouched. */
    const earthIsland = islands.find((isl) => isl.name === "Earth");
    const earthStops = stops.filter((st) => st.era === earthIsland);
    const EARTH_LINE_A = { x: -4.13, z: 16.01 };
    const EARTH_LINE_B = { x: 12.98, z: -11.37 };
    // Waypoints just past each end of the line, on the walk-stop side, so the bridge approaches
    // reach the end walk stops without cutting past the end stations.
    const EARTH_LINE_VIA_IN = [{ x: -9.9, z: 16.0 }, { x: -6.6, z: 17.4 }];
    const EARTH_LINE_VIA_OUT = [{ x: 16.2, z: -8.2 }];
    let earthLayout = "current";
    // Authored walks first, so a later spacing nudge can keep the same walker offset.
    placeWalkStops();
    for (const stop of stops) {
      if (stop.walkPos) stop.homeWalk = { x: stop.walkPos.x, z: stop.walkPos.z };
    }
    clearStationsFromBridges();
    capturePoseDefaults();
    applyStationPoses();
    let earthOriginal = earthStops.map((st) => ({ x: st.marker.position.x, z: st.marker.position.z, rot: st.marker.rotation.y }));
    let earthCurrentView = null;
    function rememberEarthCurrentView() {
      earthCurrentView = earthStops.map((st) => ({
        home: st.home ? { x: st.home.x, z: st.home.z, rot: st.home.rot } : null,
        homeWalk: st.homeWalk ? { x: st.homeWalk.x, z: st.homeWalk.z } : null,
        walk: st.walkPos ? { x: st.walkPos.x, z: st.walkPos.z } : null,
        clearedFromBridge: !!st.clearedFromBridge,
        bridgeNudge: !!st.bridgeNudge,
        bridgeMove: st.bridgeMove || 0,
        walkReseated: !!st.walkReseated,
      }));
    }
    function setEarthLayout(kind) {
      const line = kind === "line";
      if ((line ? "line" : "current") === earthLayout) return earthLayout;
      earthLayout = line ? "line" : "current";
      const isl = earthIsland;
      earthStops.forEach((st, i) => {
        let x, z, rot;
        if (line) {
          const t = earthStops.length > 1 ? i / (earthStops.length - 1) : 0;
          x = EARTH_LINE_A.x + (EARTH_LINE_B.x - EARTH_LINE_A.x) * t;
          z = EARTH_LINE_A.z + (EARTH_LINE_B.z - EARTH_LINE_A.z) * t;
          rot = Math.atan2(x, z);
        } else {
          x = earthOriginal[i].x; z = earthOriginal[i].z; rot = earthOriginal[i].rot;
        }
        st.marker.position.x = x;
        st.marker.position.z = z;
        st.marker.rotation.y = rot;
        st.position.set(isl.cx + x, SURFACE, isl.cz + z);
        isl.local[i].x = x;
        isl.local[i].z = z;
        st.clearedFromBridge = false;
        st.bridgeNudge = false;
        st.bridgeMove = 0;
        st.walkReseated = false;
      });
      if (line) {
        placeWalkStops();
        placeEarthLineWalkStops();
        clearStationsFromBridges(isl);
      } else if (earthCurrentView) {
        earthStops.forEach((st, i) => {
          const saved = earthCurrentView[i];
          if (!saved) return;
          st.home = saved.home;
          st.homeWalk = saved.homeWalk;
          st.clearedFromBridge = saved.clearedFromBridge;
          st.bridgeNudge = saved.bridgeNudge;
          st.bridgeMove = saved.bridgeMove;
          st.walkReseated = saved.walkReseated;
          if (saved.walk && st.walkPos) {
            st.walkPos.x = saved.walk.x;
            st.walkPos.z = saved.walk.z;
          }
        });
      }
      applyStationPoses();
      earthStops.forEach((st) => {
        poseDefaults[st.event.n] = { x: st.position.x, y: st.marker.position.y, z: st.position.z };
      });
      const route = [];
      if (isl.inGate) route.push({ x: isl.inGate.position.x - isl.cx, z: isl.inGate.position.z - isl.cz });
      for (const p of isl.local) route.push({ x: p.x, z: p.z });
      if (isl.outGate) route.push({ x: isl.outGate.position.x - isl.cx, z: isl.outGate.position.z - isl.cz });
      isl.local.route = route;
      rail.rebuild();
      return earthLayout;
    }

    rail.rebuild = function () {
      if (longWalkOn) return;
      buildRail();
      rebuildTimeTrack();
    };
    buildRail();
    rememberEarthCurrentView();

    /* Era-matched natural path along the same chronological rail. */
    const timeTrack = new THREE.Group();
    timeTrack.name = "time-track";
    scene.add(timeTrack);
    function rebuildTimeTrack() {
      if (longWalkOn) return;
      rebuildEraPath(timeTrack, rail.pts, {
        tier: opts.tier || (coarse ? "phone" : "high"),
        groundY: (x, z, p) => (p && p.y != null ? p.y : railGroundY(x, z)),
      });
    }
    loadPathSurfaces(opts.tier || (coarse ? "phone" : "high")).then(() => rebuildTimeTrack());
    rebuildTimeTrack();

    function capturePoseDefaults() {
      for (const stop of stops) {
        poseDefaults[stop.event.n] = {
          x: stop.position.x,
          y: stop.marker.position.y,
          z: stop.position.z,
        };
      }
    }
    function applyStationPose(stop, force) {
      if (stop.longWalk) {
        const o = liveStation[stop.event.n] || {};
        if (!force && o.x == null && o.y == null && o.z == null) return;
        if (o.x != null) {
          stop.marker.position.x = o.x;
          stop.position.x = o.x;
        }
        if (o.y != null) stop.marker.position.y = o.y;
        if (o.z != null) {
          stop.marker.position.z = o.z;
          stop.position.z = o.z;
        }
        return;
      }
      const base = poseDefaults[stop.event.n];
      if (!base) return;
      const o = liveStation[stop.event.n] || {};
      if (!force && o.x == null && o.y == null && o.z == null) return;
      const x = o.x != null ? o.x : base.x;
      const y = o.y != null ? o.y : base.y;
      const z = o.z != null ? o.z : base.z;
      const isl = stop.era;
      stop.marker.position.x = x - isl.cx;
      stop.marker.position.y = y;
      stop.marker.position.z = z - isl.cz;
      stop.position.set(x, SURFACE, z);
      if (isl.local && isl.local[stop.localIndex]) {
        isl.local[stop.localIndex].x = stop.marker.position.x;
        isl.local[stop.localIndex].z = stop.marker.position.z;
      }
    }
    function applyStationPoses(force) {
      for (const stop of stops) applyStationPose(stop, force);
    }
    function exhibitRoot(marker) {
      let found = null;
      marker.traverse((o) => {
        if (found || !o.name) return;
        if (o.name === "creature-model:lucy-articulated") return;
        if (o.name.indexOf("creature-model:") === 0 || o.name.indexOf("cosmos-station:") === 0 || o.name === "tiktaalik-model") found = o;
      });
      return found;
    }
    function reseatExhibit(fit, marker) {
      const modern = marker.userData.stop && marker.userData.stop.era.name === "Modern";
      const cosmos = fit.name && fit.name.indexOf("cosmos-station:") === 0;
      const tik = fit.name === "tiktaalik-model";
      fit.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(fit);
      if (!isFinite(box.min.y)) return;
      if (tik) return;
      const baseY = cosmos ? 0.38 : modern ? 0 : 0.36;
      fit.position.y += baseY - box.min.y;
    }
    function applyLiveModel(stop) {
      const o = liveStation[stop.event.n];
      if (!o || (o.rotationY == null && o.tiltX == null && o.targetSize == null)) return;
      const fit = exhibitRoot(stop.marker);
      if (!fit) return;
      const def = modelDefaults[stop.event.n] || { rotationY: 0, tiltX: 0, targetSize: 1 };
      if (fit.userData.tweakScale0 == null) {
        const defSize = def.targetSize != null ? def.targetSize : 1;
        const mounted = stop.marker.userData.mountedSize != null ? stop.marker.userData.mountedSize : defSize;
        fit.userData.tweakSize0 = defSize;
        fit.userData.tweakScale0 = (fit.scale.x || 1) * (defSize / (mounted || 1));
      }
      const size = o.targetSize != null ? o.targetSize : fit.userData.tweakSize0;
      const size0 = fit.userData.tweakSize0 || 1;
      fit.scale.setScalar(fit.userData.tweakScale0 * (size / size0));
      fit.rotation.y = o.rotationY != null ? o.rotationY : def.rotationY;
      fit.rotation.x = o.tiltX != null ? o.tiltX : def.tiltX;
      if (fit.userData.baseRotY != null) fit.userData.baseRotY = fit.rotation.y;
      reseatExhibit(fit, stop.marker);
    }
    function hasModelLive() {
      for (const name of Object.keys(liveStation)) {
        const o = liveStation[name];
        if (o && (o.rotationY != null || o.tiltX != null || o.targetSize != null)) return true;
      }
      return false;
    }
    function applyLiveModels() {
      if (!hasModelLive()) return;
      for (const stop of stops) applyLiveModel(stop);
    }
    function applyGlobals() {
      if (gLive.water != null) ocean.mesh.position.y = gLive.water;
      const su = sunsetDome.material.uniforms;
      if (gLive.skyColor != null || gLive.skyBrightness != null) {
        const tint = new THREE.Color(gLive.skyColor || "#ffffff");
        const bright = gLive.skyBrightness != null ? gLive.skyBrightness : 1;
        su.uHorizon.value.copy(skyBase.horizon).multiply(tint).multiplyScalar(bright);
        su.uPeach.value.copy(skyBase.peach).multiply(tint).multiplyScalar(bright);
        su.uRose.value.copy(skyBase.rose).multiply(tint).multiplyScalar(bright);
        su.uZenith.value.copy(skyBase.zenith).multiply(tint).multiplyScalar(bright);
      }
      if (gLive.fogNear != null) scene.fog.near = gLive.fogNear;
      if (gLive.fogFar != null) scene.fog.far = gLive.fogFar;
    }
    function stationState(stop) {
      const pose = poseDefaults[stop.event.n] || { x: stop.position.x, y: stop.marker.position.y, z: stop.position.z };
      const def = modelDefaults[stop.event.n] || { rotationY: 0, tiltX: 0, targetSize: 1 };
      const o = liveStation[stop.event.n] || {};
      return {
        name: stop.event.n,
        era: stop.era.name,
        x: o.x != null ? o.x : pose.x,
        y: o.y != null ? o.y : pose.y,
        z: o.z != null ? o.z : pose.z,
        rotationY: o.rotationY != null ? o.rotationY : def.rotationY,
        tiltX: o.tiltX != null ? o.tiltX : def.tiltX,
        targetSize: o.targetSize != null ? o.targetSize : (def.targetSize != null ? def.targetSize : 1),
      };
    }
    function changedJSON() {
      const globals = {};
      const gNow = {
        sun: gLive.sun,
        hemi: gLive.hemi,
        ambient: gLive.ambient,
        fogNear: gLive.fogNear,
        fogFar: gLive.fogFar,
        skyColor: gLive.skyColor,
        skyBrightness: gLive.skyBrightness,
        water: gLive.water,
      };
      const gDef = { hemi: 0.85, ambient: 0, fogNear: fogNear0, fogFar: fogFar0, skyColor: "#ffffff", skyBrightness: 1, water: 0 };
      for (const key of Object.keys(gNow)) {
        if (gNow[key] == null) continue;
        if (gDef[key] != null && gNow[key] === gDef[key]) continue;
        globals[key] = typeof gNow[key] === "number" ? Math.round(gNow[key] * 1000) / 1000 : gNow[key];
      }
      const stations = {};
      for (const stop of stops) {
        const o = liveStation[stop.event.n];
        if (!o) continue;
        const pose = poseDefaults[stop.event.n];
        const def = modelDefaults[stop.event.n] || { rotationY: 0, tiltX: 0, targetSize: 1 };
        const row = {};
        const rnd = (v) => Math.round(v * 1000) / 1000;
        if (o.x != null && o.x !== pose.x) row.x = rnd(o.x);
        if (o.y != null && o.y !== pose.y) row.y = rnd(o.y);
        if (o.z != null && o.z !== pose.z) row.z = rnd(o.z);
        if (o.rotationY != null && o.rotationY !== def.rotationY) row.rotationY = rnd(o.rotationY);
        if (o.tiltX != null && o.tiltX !== def.tiltX) row.tiltX = rnd(o.tiltX);
        if (o.targetSize != null && o.targetSize !== def.targetSize) row.targetSize = rnd(o.targetSize);
        if (Object.keys(row).length) stations[stop.event.n] = row;
      }
      const out = {};
      if (Object.keys(globals).length) out.globals = globals;
      if (Object.keys(stations).length) out.stations = stations;
      return JSON.stringify(out);
    }
    IslandModels.afterMount = (spec) => {
      if (spec && spec.marker && spec.marker.userData.stop) applyLiveModel(spec.marker.userData.stop);
    };
    CosmosStations.afterMount = (spec) => {
      if (spec && spec.marker && spec.marker.userData.stop) applyLiveModel(spec.marker.userData.stop);
    };

    const islandStops = stops.slice();
    const islandRail = {
      pts: null, cum: null, len: 0, stopS: null,
      at: rail.at, tangent: rail.tangent, nearestS: rail.nearestS,
    };
    function snapshotIslandRail() {
      islandRail.pts = rail.pts;
      islandRail.cum = rail.cum;
      islandRail.len = rail.len;
      islandRail.stopS = rail.stopS;
      islandRail.at = rail.at;
      islandRail.tangent = rail.tangent;
      islandRail.nearestS = rail.nearestS;
    }
    snapshotIslandRail();

    const sceneryHidden = [];
    function setArchipelagoVisible(on) {
      islands.forEach((isl) => { if (isl.group) isl.group.visible = on; });
      gateways.forEach((gate) => { if (gate.object) gate.object.visible = on; });
      scene.traverse((obj) => {
        if (!obj.name) return;
        if (obj.name.indexOf("nature-") === 0 || obj.name === "bridge-deck") obj.visible = on;
      });
      if (!on) {
        sceneryHidden.length = 0;
        scene.children.forEach((obj) => {
          if (obj === ocean.mesh || obj.name === "long-walk" || obj.name === "time-track" || obj.name === "traveler" || obj.name === "mountain-ring") return;
          if (obj.isLight || obj.isCamera) return;
          if (islands.some((isl) => isl.group === obj)) return;
          if (obj.visible) {
            // Bridge rails, posts, lamps, undersides, gateways, and islets sit directly on the scene.
            if (obj.name === "ocean" || obj.name === "stars") return;
            const islandGroup = islands.some((isl) => isl.group === obj);
            if (!islandGroup && obj !== traveler && obj.type !== "HemisphereLight") {
              // Leave sky, fog helpers, and the sunset dome alone.
            }
          }
        });
      }
      ocean.setIslandFoam(on);
    }

    function hideLooseArchipelago(on) {
      scene.children.forEach((obj) => {
        if (obj === stars || obj === sunsetDome || obj === sky || obj === traveler || obj === ocean.mesh) return;
        if (obj.name === "long-walk" || obj.name === "time-track" || obj.name === "traveler" || obj.name === "ocean" || obj.name === "mountain-ring" || obj.name === "stars") return;
        if (obj.isLight) return;
        if (islands.some((isl) => isl.group === obj)) return;
        if (!on) {
          if (obj.visible) {
            obj.userData.wasVisible = true;
            obj.visible = false;
            sceneryHidden.push(obj);
          }
        }
      });
      if (on) {
        sceneryHidden.forEach((obj) => { obj.visible = true; });
        sceneryHidden.length = 0;
      }
    }

    function ensureLongWalk() {
      if (longWalk) return longWalk;
      longWalk = buildLongWalk({ SURFACE, islands, attachStationModel }, scene, opts.tier || (coarse ? "phone" : "high"));
      return longWalk;
    }

    function enterLongWalk() {
      const walk = ensureLongWalk();
      if (longWalkOn) return walk;
      snapshotIslandRail();
      longWalkOn = true;
      setArchipelagoVisible(false);
      hideLooseArchipelago(false);
      walk.setVisible(true);
      stops.length = 0;
      for (const stop of walk.stops) stops.push(stop);
      rail.pts = walk.rail.pts;
      rail.cum = walk.rail.cum;
      rail.len = walk.rail.len;
      rail.stopS = walk.rail.stopS;
      rail.at = walk.rail.at;
      rail.tangent = walk.rail.tangent;
      rail.nearestS = walk.rail.nearestS;
      timeTrack.visible = false;
      return walk;
    }

    function leaveLongWalk() {
      if (!longWalkOn) return;
      longWalkOn = false;
      if (longWalk) longWalk.setVisible(false);
      hideLooseArchipelago(true);
      setArchipelagoVisible(true);
      stops.length = 0;
      for (const stop of islandStops) stops.push(stop);
      rail.pts = islandRail.pts;
      rail.cum = islandRail.cum;
      rail.len = islandRail.len;
      rail.stopS = islandRail.stopS;
      rail.at = islandRail.at;
      rail.tangent = islandRail.tangent;
      rail.nearestS = islandRail.nearestS;
      rebuildTimeTrack();
    }

    let reflectFailed = false;
    return {
      SURFACE,
      attachStationModel,
      enterLongWalk,
      leaveLongWalk,
      longWalkActive: () => longWalkOn,
      longWalkState: () => longWalk,
      ensureLongWalk,
      tweak: {
        stations() {
          return stops.map((stop) => stationState(stop));
        },
        get(name) {
          const stop = stops.find((item) => item.event.n === name);
          return stop ? stationState(stop) : null;
        },
        setStation(name, patch) {
          const stop = stops.find((item) => item.event.n === name);
          if (!stop || !patch) return null;
          liveStation[name] = Object.assign({}, liveStation[name], patch);
          applyStationPose(stop, true);
          applyLiveModel(stop);
          if (patch.x != null || patch.y != null || patch.z != null) rail.rebuild();
          return stationState(stop);
        },
        resetStation(name) {
          delete liveStation[name];
          const stop = stops.find((item) => item.event.n === name);
          if (!stop) return null;
          applyStationPose(stop, true);
          const fit = exhibitRoot(stop.marker);
          const def = modelDefaults[name] || { rotationY: 0, tiltX: 0, targetSize: 1 };
          if (fit && fit.userData.tweakScale0 != null) {
            fit.scale.setScalar(fit.userData.tweakScale0);
            fit.rotation.y = def.rotationY;
            fit.rotation.x = def.tiltX;
            if (fit.userData.baseRotY != null) fit.userData.baseRotY = def.rotationY;
            reseatExhibit(fit, stop.marker);
          }
          rail.rebuild();
          return stationState(stop);
        },
        globals() {
          return {
            sun: gLive.sun != null ? gLive.sun : key.intensity,
            hemi: gLive.hemi != null ? gLive.hemi : hemi.intensity,
            ambient: gLive.ambient != null ? gLive.ambient : ambient.intensity,
            fogNear: gLive.fogNear != null ? gLive.fogNear : scene.fog.near,
            fogFar: gLive.fogFar != null ? gLive.fogFar : scene.fog.far,
            skyColor: gLive.skyColor || "#ffffff",
            skyBrightness: gLive.skyBrightness != null ? gLive.skyBrightness : 1,
            water: gLive.water != null ? gLive.water : ocean.mesh.position.y,
          };
        },
        setGlobals(patch) {
          if (!patch) return this.globals();
          Object.assign(gLive, patch);
          applyGlobals();
          return this.globals();
        },
        resetAll() {
          for (const keyName of Object.keys(liveStation)) delete liveStation[keyName];
          for (const keyName of Object.keys(gLive)) delete gLive[keyName];
          applyStationPoses(true);
          for (const stop of stops) {
            const fit = exhibitRoot(stop.marker);
            const def = modelDefaults[stop.event.n] || { rotationY: 0, tiltX: 0, targetSize: 1 };
            if (!fit || fit.userData.tweakScale0 == null) continue;
            fit.scale.setScalar(fit.userData.tweakScale0);
            fit.rotation.y = def.rotationY;
            fit.rotation.x = def.tiltX;
            if (fit.userData.baseRotY != null) fit.userData.baseRotY = def.rotationY;
            reseatExhibit(fit, stop.marker);
          }
          ocean.mesh.position.y = 0;
          scene.fog.near = fogNear0;
          scene.fog.far = fogFar0;
          const su = sunsetDome.material.uniforms;
          su.uHorizon.value.copy(skyBase.horizon);
          su.uPeach.value.copy(skyBase.peach);
          su.uRose.value.copy(skyBase.rose);
          su.uZenith.value.copy(skyBase.zenith);
          applyGlobals();
          rail.rebuild();
        },
        changedJSON,
        highlight(name) {
          for (const stop of stops) {
            let ring = stop.marker.getObjectByName("tweak-highlight");
            if (stop.event.n !== name) {
              if (ring) ring.visible = false;
              continue;
            }
            if (!ring) {
              ring = new THREE.Group();
              ring.name = "tweak-highlight";
              const band = new THREE.Mesh(
                new THREE.RingGeometry(1.7, 2.35, 40),
                new THREE.MeshBasicMaterial({ color: 0xfff1a8, side: THREE.DoubleSide, depthWrite: false, transparent: true, opacity: 1 })
              );
              band.rotation.x = -Math.PI / 2;
              band.position.y = 0.08;
              band.userData.noFootprint = true;
              band.renderOrder = 4;
              ring.add(band);
              stop.marker.add(ring);
            }
            ring.visible = true;
          }
        },
      },
      islands,
      stops,
      bridges,
      rail,
      railGroundY,
      refreshStationKeep,
      easeStationFromBridge,
      setEarthLayout,
      earthLayout: () => earthLayout,
      gateways,
      bridgeHalf: BRIDGE_HALF,
      closestOnBridge(x, z) {
        let best = null;
        for (const bridge of bridges) {
          const c = closestOnPolyline(x, z, bridge.samples);
          if (!best || c.d2 < best.d2) best = { ...c, bridge };
        }
        return best;
      },
      traveler,
      setTravelerFigure,
      travelerFigure: () => showTravelerFigure,
      timeTrack,
      ocean,
      overviewCenter,
      overviewSize: size,
      stars,
      constrain,
      islandAt,
      islandOutline,
      frameDistance(camera) {
        const fov = (camera.fov * Math.PI) / 180;
        const halfH = Math.tan(fov / 2);
        const halfW = halfH * Math.max(camera.aspect, 0.6);
        const distW = (size.x * 0.62) / halfW;
        const distD = (size.z * 0.62) / halfH;
        const distY = ((SURFACE + 18) * 0.85) / halfH;
        const pad = camera.aspect < 0.95 ? 0.98 : 0.9;
        return Math.max(distW, distD, distY, 140) * pad;
      },
      update(time, camera, dt) {
        applyMood(dt);
        for (const mat of flowMats) mat.uniforms.uTime.value = time;
        for (const mat of grassMats) if (mat.userData.shader) mat.userData.shader.uniforms.uTime.value = time;
        ocean.update(time, camera);
        CosmosStations.update(time, camera);
        for (const obj of lifeMotion) {
          const baseRot = obj.userData.baseRotY || 0;
          const baseY = obj.userData.baseY || 0;
          if (obj.userData.creature === "eukaryote") {
            obj.rotation.y = baseRot + Math.sin(time * 0.28) * 0.22;
            obj.position.y = baseY + Math.sin(time * 0.7) * 0.025;
          } else {
            obj.rotation.y = baseRot + Math.sin(time * 0.18) * 0.08;
            obj.position.y = baseY + Math.sin(time * 0.9) * 0.018;
          }
        }
        timeTrack.visible = traveler.visible && !longWalkOn;
        pinLucyArticulated();
        pinSapiensCranium();
        applyLiveModels();
        pinSapiensCranium();
        // Lazy-load an island's GLB models only once the traveler is on it or crossing a bridge into it.
        if (traveler.visible && longWalkOn && longWalk) {
          longWalk.syncModels(traveler.position.x, coarse || (opts.tier === "phone"));
        } else if (traveler.visible) {
          const px = traveler.position.x, pz = traveler.position.z;
          const stoodOn = islandAt(px, pz);
          if (stoodOn) {
            IslandModels.loadIslandModels(stoodOn.name);
            if (stoodOn.name === "Cosmos") CosmosStations.load();
          } else {
            let near = null;
            for (const bridge of bridges) {
              const c = closestOnPolyline(px, pz, bridge.samples);
              if (!near || c.d2 < near.d2) near = { ...c, bridge };
            }
            if (near && near.bridge) {
              IslandModels.loadIslandModels(near.bridge.from.name);
              IslandModels.loadIslandModels(near.bridge.to.name);
              if (near.bridge.from.name === "Cosmos" || near.bridge.to.name === "Cosmos") CosmosStations.load();
            }
          }
        }
        if (traveler.visible && ranger.model) {
          // Skeletal walk driven by the traveler's actual ground speed.
          const step = dt || 0.016;
          const px = traveler.position.x, pz = traveler.position.z;
          const onIsl = islandAt(px, pz);
          if (onIsl) {
            const ty = terrainY(onIsl, px, pz);
            if (traveler.position.y < ty) traveler.position.y = ty;
          }
          let v = 0;
          if (ranger.last) v = Math.hypot(px - ranger.last.x, pz - ranger.last.z) / step;
          ranger.last = { x: px, z: pz };
          if (v > 40) v = 0; // teleports between stops are not walking
          ranger.speed = THREE.MathUtils.damp(ranger.speed, v, 8, step);
          const target = THREE.MathUtils.clamp(ranger.speed / 1.2, 0, 1);
          ranger.blend = THREE.MathUtils.damp(ranger.blend, target, target > ranger.blend ? 7 : 5, step);
          if (ranger.walk) {
            // Stride rate follows speed: ~1x at a stroll, up to ~1.9x at full pace.
            ranger.walk.timeScale = THREE.MathUtils.clamp(0.55 + ranger.speed / 4.2, 0.55, 1.9);
          }
          ranger.mixer.update(step);
          if (ranger.static) {
            // No built-in clips: subtle procedural walk — small forward lean, gentle side sway and a bob,
            // only while moving. The model is lifted by exactly how far the lean/sway would lower a boot,
            // plus an upward-only bob, so the soles never go below their resting height.
            const m = ranger.model;
            const b = ranger.blend;
            ranger.phase += step * (5 + ranger.speed * 1.2) * Math.max(b, 0);
            const lean = 0.05 * b; // radians, top tips toward +Z (forward)
            const sway = Math.sin(ranger.phase) * 0.03 * b;
            const bob = (0.5 - 0.5 * Math.cos(ranger.phase * 2)) * 0.03 * b;
            m.rotation.x = lean;
            m.rotation.z = sway;
            const drop = Math.sin(lean) * ranger.reachZ + Math.sin(Math.abs(sway)) * ranger.reachX;
            m.position.y = drop + bob;
            if (b < 0.002 && ranger.speed < 0.02) {
              m.rotation.x = 0; m.rotation.z = 0; m.position.y = 0;
            }
          }
          const idle = 1 - ranger.blend;
          if (idle > 0.001) {
            for (const { b, p, q } of ranger.bones) {
              b.quaternion.slerp(q, idle);
              b.position.lerp(p, idle);
            }
          }
        } else if (traveler.visible) {
          const bob = Math.sin(time * 7) * 0.04;
          cloak.position.y = 0.55 + bob;
          head.position.y = 1.12 + bob;
          hood.position.y = 1.18 + bob;
        }
        islands.forEach((isl) => {
          if (isl.group.userData.flame) {
            const f = isl.group.userData.flame;
            const s = 0.85 + Math.sin(time * 9 + isl.index) * 0.18;
            f.scale.set(s, 1.05 + Math.sin(time * 11) * 0.15, s);
          }
        });
        if (!reflectFailed) {
          try {
            ocean.renderReflection(renderer, scene, camera);
          } catch (err) {
            reflectFailed = true;
            ocean.disableReflection();
            console.warn("Reflection disabled", err);
          }
        }
      },
    };
  }

  ArchipelagoWorld = { create, SURFACE };
  window.ArchipelagoWorld = ArchipelagoWorld;
})();
export { ArchipelagoWorld };
