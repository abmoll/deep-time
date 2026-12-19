/* Procedural landmarks. Inventions carry a small diamond. */
import * as THREE from "three";
let ArchipelagoMarkers;
(function () {
  const H = Math.PI / 2;
  const geos = new Map();
  const mats = new Map();
  let playTexture = null;
  let playMaterial = null;

  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const m = (c) => Math.max(0, Math.min(255, Math.round(c * (1 - k))));
    return "#" + [m(n >> 16), m((n >> 8) & 255), m(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function tint(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const m = (c) => Math.max(0, Math.min(255, Math.round(c + (255 - c) * k)));
    return "#" + [m(n >> 16), m((n >> 8) & 255), m(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function geo(type, args) {
    const key = type + JSON.stringify(args);
    let g = geos.get(key);
    if (g) return g;
    if (type === "sphere") g = new THREE.SphereGeometry(args[0], args[1] || 16, args[2] || 12);
    else if (type === "box") g = new THREE.BoxGeometry(args[0], args[1], args[2]);
    else if (type === "cyl") g = new THREE.CylinderGeometry(args[0], args[1], args[2], args[3] || 10);
    else if (type === "cone") g = new THREE.ConeGeometry(args[0], args[1], args[2] || 5);
    else if (type === "torus") g = new THREE.TorusGeometry(args[0], args[1], args[2] || 8, args[3] || 18);
    else if (type === "oct") g = new THREE.OctahedronGeometry(args[0]);
    else if (type === "ico") g = new THREE.IcosahedronGeometry(args[0], args[1] || 0);
    else if (type === "dod") g = new THREE.DodecahedronGeometry(args[0]);
    else throw new Error("unknown part " + type);
    geos.set(key, g);
    return g;
  }
  function mat(color, em, rough, metal) {
    const key = color + "|" + em + "|" + (rough == null ? 0.7 : rough) + "|" + (metal || 0);
    let m = mats.get(key);
    if (m) return m;
    m = new THREE.MeshLambertMaterial({
      color: new THREE.Color(color),
      emissive: new THREE.Color(color),
      emissiveIntensity: em || 0,
    });
    mats.set(key, m);
    return m;
  }
  function q(t, a, x, y, z, c, e, rx, ry, rz, sc) {
    return { t, a, x, y, z, c, e: e || 0, rx: rx || 0, ry: ry || 0, rz: rz || 0, sc: sc || null };
  }
  function addPart(group, p) {
    const mesh = new THREE.Mesh(geo(p.t, p.a), mat(p.c, p.e));
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.set(p.rx, p.ry, p.rz);
    if (p.sc) {
      if (Array.isArray(p.sc)) mesh.scale.set(p.sc[0], p.sc[1], p.sc[2]);
      else mesh.scale.setScalar(p.sc);
    }
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
    return mesh;
  }

  function person(c, s, skin) {
    s = s || 1;
    skin = skin || "#e4c4a4";
    return [
      q("cyl", [0.18 * s, 0.22 * s, 0.7 * s, 8], 0, 0.62 * s, 0, c, 0.04),
      q("sphere", [0.2 * s, 12, 10], 0, 1.14 * s, 0, skin, 0.05),
      q("box", [0.58 * s, 0.1 * s, 0.12 * s], 0, 0.82 * s, 0, c, 0.04),
      q("box", [0.1 * s, 0.46 * s, 0.12 * s], -0.12 * s, 0.26 * s, 0, "#3b342c", 0),
      q("box", [0.1 * s, 0.46 * s, 0.12 * s], 0.12 * s, 0.26 * s, 0, "#3b342c", 0),
    ];
  }
  function quadruped(c, s, neck) {
    s = s || 1;
    const parts = [
      q("box", [0.95 * s, 0.32 * s, 0.3 * s], 0, 0.48 * s, 0, c, 0.03),
      q("box", [0.3 * s, 0.26 * s, 0.24 * s], 0.52 * s, 0.7 * s, 0, c, 0.03),
      q("box", [0.32 * s, 0.1 * s, 0.1 * s], -0.58 * s, 0.55 * s, 0, c, 0.02),
    ];
    for (const [x, z] of [[0.28, 0.12], [0.28, -0.12], [-0.28, 0.12], [-0.28, -0.12]]) {
      parts.push(q("cyl", [0.055 * s, 0.06 * s, 0.36 * s, 6], x * s, 0.18 * s, z * s, shade(c, 0.15), 0));
    }
    if (neck) parts.push(q("cyl", [0.07 * s, 0.09 * s, 0.42 * s, 6], 0.62 * s, 0.95 * s, 0, c, 0.03, 0, 0, -0.7));
    return parts;
  }
  function tree(h, leaf) {
    return [
      q("cyl", [0.07, 0.11, h, 6], 0, h / 2, 0, "#5c3d24", 0),
      q("cone", [0.55, 0.85, 7], 0, h + 0.15, 0, leaf, 0.06),
      q("cone", [0.38, 0.6, 7], 0, h + 0.55, 0, tint(leaf, 0.2), 0.08),
    ];
  }
  function fire() {
    return [
      q("box", [0.72, 0.1, 0.16], 0, 0.2, 0, "#4a3424", 0, 0, 0.5, 0),
      q("box", [0.72, 0.1, 0.16], 0, 0.28, 0, "#3a2a1c", 0, 0, -0.4, 0),
      q("cone", [0.22, 0.55, 7], 0, 0.72, 0, "#ff6a12", 1.15),
      q("cone", [0.11, 0.36, 6], 0, 0.98, 0, "#ffe08a", 1.35),
    ];
  }
  function fish(c) {
    return [
      q("sphere", [0.36, 14, 10], 0, 0.7, 0, c, 0.12, 0, 0, 0, [1.45, 0.72, 0.55]),
      q("cone", [0.16, 0.38, 4], -0.58, 0.7, 0, c, 0.08, 0, 0, H),
      q("sphere", [0.05, 8, 6], 0.28, 0.82, 0.12, "#111111", 0.2),
    ];
  }
  function ship(hull, sail) {
    return [
      q("box", [1.15, 0.28, 0.42], 0, 0.42, 0, hull, 0.04),
      q("box", [0.42, 0.16, 0.46], 0.48, 0.58, 0, shade(hull, 0.1), 0.04),
      q("cyl", [0.035, 0.035, 0.95, 6], -0.05, 1.0, 0, "#e6d7b8", 0.05),
      q("box", [0.06, 0.62, 0.48], -0.02, 1.05, 0, sail, 0.12),
    ];
  }
  function book(cover) {
    return [
      q("box", [0.72, 0.12, 0.92], 0, 0.42, 0, cover, 0.08),
      q("box", [0.6, 0.025, 0.78], 0, 0.5, 0, "#f6f1e6", 0.2),
      q("box", [0.04, 0.14, 0.92], -0.34, 0.42, 0, shade(cover, 0.2), 0.05),
    ];
  }
  function crystal(c) {
    return [
      q("oct", [0.38], 0, 0.7, 0, c, 0.55),
      q("oct", [0.22], 0.28, 0.48, 0.1, tint(c, 0.3), 0.4, 0.3, 0.4, 0),
      q("oct", [0.16], -0.22, 0.4, -0.08, "#f4f7ff", 0.45, 0.2, 0.8, 0),
    ];
  }
  function plant(leaf) {
    return [
      q("cyl", [0.04, 0.05, 0.7, 5], 0, 0.4, 0, "#3f6a32", 0.05),
      q("sphere", [0.28, 10, 8], 0, 0.95, 0, leaf, 0.08, 0, 0, 0, [1, 0.7, 1]),
      q("sphere", [0.18, 8, 6], 0.16, 0.75, 0.1, tint(leaf, 0.15), 0.06),
    ];
  }
  function flower(petal) {
    const parts = [q("cyl", [0.03, 0.04, 0.7, 5], 0, 0.4, 0, "#3d6b32", 0.04)];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.push(q("sphere", [0.12, 8, 6], Math.cos(a) * 0.2, 0.92, Math.sin(a) * 0.2, petal, 0.15));
    }
    parts.push(q("sphere", [0.1, 8, 6], 0, 0.96, 0, "#ffe27a", 0.35));
    return parts;
  }
  function pillars(c) {
    const parts = [];
    for (const [x, z] of [[-0.45, -0.28], [0.45, -0.28], [-0.45, 0.28], [0.45, 0.28]]) {
      parts.push(q("box", [0.16, 1.15, 0.16], x, 0.7, z, c, 0.05));
      parts.push(q("box", [0.28, 0.1, 0.16], x, 1.32, z, shade(c, 0.1), 0.08));
    }
    return parts;
  }
  function ziggurat(c) {
    return [
      q("box", [1.45, 0.36, 1.45], 0, 0.34, 0, c, 0.04),
      q("box", [1.0, 0.32, 1.0], 0, 0.66, 0, shade(c, 0.08), 0.05),
      q("box", [0.55, 0.28, 0.55], 0, 0.96, 0, shade(c, 0.16), 0.08),
    ];
  }
  function dna(c) {
    const parts = [];
    for (let i = 0; i < 8; i++) {
      const a = i * 0.75;
      const y = 0.32 + i * 0.2;
      parts.push(q("sphere", [0.075, 8, 6], Math.cos(a) * 0.26, y, Math.sin(a) * 0.26, c, 0.45));
      parts.push(q("sphere", [0.075, 8, 6], Math.cos(a + Math.PI) * 0.26, y, Math.sin(a + Math.PI) * 0.26, "#f3f6ff", 0.3));
    }
    return parts;
  }
  function galaxy(c, tilt) {
    const parts = [q("sphere", [0.28, 12, 10], 0, 1.1, 0, "#ffffff", 1.2)];
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 7;
      const a = t * Math.PI * 3.2;
      const r = 0.25 + t * 0.7;
      parts.push(q("sphere", [0.08 + (1 - t) * 0.06, 8, 6], Math.cos(a) * r, 1.1, Math.sin(a) * r, i % 2 ? c : "#dbe4ff", 0.7));
    }
    return parts.map((p) => Object.assign(p, { rx: p.rx + tilt * 0.2 }));
  }
  function cityBlock(c) {
    return [
      q("box", [0.42, 1.15, 0.42], -0.28, 0.7, 0, "#2a3148", 0.15),
      q("box", [0.36, 0.72, 0.36], 0.22, 0.5, 0.08, "#343c58", 0.12),
      q("box", [0.08, 0.7, 0.08], 0.42, 0.85, -0.2, "#4a4038", 0.05),
      q("cone", [0.1, 0.22, 6], 0.42, 1.28, -0.2, "#6a6058", 0.08),
    ];
  }

  const tikOlive = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tikLimb = new THREE.MeshLambertMaterial({ color: "#4a5634" });
  const tikTail = new THREE.MeshLambertMaterial({ color: "#3e4c30" });
  const tikNeck = new THREE.MeshLambertMaterial({ color: "#8a7352" });
  const tikEye = new THREE.MeshLambertMaterial({ color: "#1a140c" });
  function linkBone(a, b, r0, r1, material) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length() || 0.001;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 6), material);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.castShadow = false;
    return mesh;
  }
  function paintOlive(colors, index, up) {
    const mottl = 0.78 + 0.16 * Math.sin(index * 2.1) + 0.08 * Math.sin(index * 0.37);
    const dorsal = up > 0 ? up : 0;
    const belly = up < 0 ? -up : 0;
    colors.push(
      (0.40 + belly * 0.38) * mottl,
      (0.46 + dorsal * 0.06 + belly * 0.30) * mottl,
      (0.16 + belly * 0.14) * mottl
    );
  }
  function tiktaalikBody() {
    const sections = 14;
    const around = 10;
    const positions = [];
    const colors = [];
    const indices = [];
    for (let i = 0; i <= sections; i++) {
      const t = i / sections;
      const x = THREE.MathUtils.lerp(-0.62, 0.32, t);
      const bulk = Math.pow(Math.sin(t * Math.PI), 0.75);
      const ry = 0.04 + 0.16 * bulk;
      const rz = 0.03 + 0.13 * bulk;
      const y0 = THREE.MathUtils.lerp(0.14, 0.38, t * t);
      for (let j = 0; j < around; j++) {
        const a = (j / around) * Math.PI * 2;
        const cy = Math.cos(a);
        const y = y0 + cy * ry * (cy > 0 ? 1 : 0.72);
        const z = Math.sin(a) * rz;
        positions.push(x, y, z);
        paintOlive(colors, i * 3 + j, cy);
      }
    }
    for (let i = 0; i < sections; i++) {
      for (let j = 0; j < around; j++) {
        const a = i * around + j;
        const b = i * around + ((j + 1) % around);
        const c = a + around;
        const d = b + around;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, tikOlive);
    mesh.castShadow = false;
    return mesh;
  }
  function tiktaalikHead() {
    const geo = new THREE.SphereGeometry(0.18, 12, 8);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      x = x * (x > 0 ? 1.45 : 0.9);
      y *= 0.48;
      z *= 1.5;
      pos.setXYZ(i, x, y, z);
      const belly = Math.max(0, -y / 0.1);
      const mottl = 0.88 + 0.12 * Math.sin(i * 1.4);
      colors[i * 3] = (0.38 + belly * 0.40) * mottl;
      colors[i * 3 + 1] = (0.42 + belly * 0.30) * mottl;
      colors[i * 3 + 2] = (0.16 + belly * 0.14) * mottl;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, tikOlive);
    mesh.position.set(0.55, 0.46, 0);
    mesh.castShadow = false;
    return mesh;
  }
  function tiktaalikFins() {
    const group = new THREE.Group();
    for (const side of [1, -1]) {
      const shoulder = new THREE.Vector3(0.16, 0.32, side * 0.14);
      const elbow = new THREE.Vector3(0.32, 0.15, side * 0.26);
      const wrist = new THREE.Vector3(0.46, 0.045, side * 0.34);
      group.add(linkBone(shoulder, elbow, 0.052, 0.04, tikLimb));
      group.add(linkBone(elbow, wrist, 0.038, 0.028, tikLimb));
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.13), tikTail);
      paddle.position.set(wrist.x + 0.06, wrist.y, wrist.z + side * 0.02);
      paddle.rotation.z = -0.35;
      paddle.rotation.y = side * 0.4;
      paddle.castShadow = false;
      group.add(paddle);
      const hip = new THREE.Vector3(-0.16, 0.18, side * 0.08);
      const foot = new THREE.Vector3(-0.04, 0.06, side * 0.16);
      group.add(linkBone(hip, foot, 0.026, 0.018, tikLimb));
    }
    return group;
  }
  function tiktaalikTail() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.04);
    shape.quadraticCurveTo(-0.18, 0.16, -0.36, 0.02);
    shape.quadraticCurveTo(-0.22, 0, -0.34, -0.1);
    shape.quadraticCurveTo(-0.12, -0.04, 0, -0.03);
    const fin = new THREE.Mesh(new THREE.ShapeGeometry(shape), tikTail);
    fin.position.set(-0.6, 0.16, 0);
    fin.castShadow = false;
    return fin;
  }
  function makeTiktaalik() {
    const group = new THREE.Group();
    group.add(tiktaalikBody());
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.14, 7), tikNeck);
    neck.rotation.z = Math.PI / 2;
    neck.position.set(0.4, 0.4, 0);
    neck.castShadow = false;
    group.add(neck);
    group.add(tiktaalikHead());
    for (const side of [1, -1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), tikEye);
      eye.position.set(0.56, 0.56, side * 0.11);
      eye.castShadow = false;
      group.add(eye);
    }
    group.add(tiktaalikFins());
    group.add(tiktaalikTail());
    group.scale.setScalar(0.85);
    // Lift the fallback figure onto the statue pedestal cap until the model swaps in.
    group.position.y = 0.83; // lowest fin ~0.02 above group origin -> marker-local ~1.40 (x0.85 x1.65)
    group.name = "tiktaalik-fallback";
    swapInTiktaalikModel(group);
    return group;
  }

  /* Real model supplied by Alex: "Tiktaalik Accurate Rigged" by BB-N8 (Sketchfab, CC-BY-4.0).
     The procedural figure above stays only as a fallback if the model fails to load. */
  const TIKTAALIK_URL = new URL("../models/tiktaalik.glb", import.meta.url).href;
  let tiktaalikGltf = null;
  function loadTiktaalikGltf() {
    if (!tiktaalikGltf) {
      tiktaalikGltf = Promise.all([
        import("three/addons/loaders/GLTFLoader.js"),
        import("three/addons/libs/meshopt_decoder.module.js"),
      ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        return loader.loadAsync(TIKTAALIK_URL);
      });
    }
    return tiktaalikGltf;
  }
  function swapInTiktaalikModel(group) {
    loadTiktaalikGltf().then((gltf) => {
      const model = gltf.scene;
      model.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = false;
          if (o.isSkinnedMesh) o.frustumCulled = false;
        }
      });
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      // Fit the ~24.6-unit-long model to about the procedural figure's length.
      const k = 1.75 / Math.max(size.x, size.y, size.z);
      model.position.set(-center.x, -box.min.y, -center.z);
      const fit = new THREE.Group();
      fit.add(model);
      fit.scale.setScalar(k);
      // Model faces +Z; the procedural figure faces +X.
      fit.rotation.y = Math.PI / 2;
      fit.position.y = 1.40 / (0.85 * 1.65); // lowest point on the pedestal cap top (marker-local y = 1.40)
      fit.name = "tiktaalik-model";
      group.clear();
      group.position.y = 0;
      group.add(fit);
    }).catch((err) => {
      console.warn("Tiktaalik model did not load; keeping the procedural figure", err);
    });
  }

  const RECIPES = {
    "Big Bang": (c) => [
      q("sphere", [0.42, 18, 14], 0, 1.2, 0, "#ffffff", 1.6),
      q("torus", [0.72, 0.04, 8, 28], 0, 1.2, 0, c, 0.95, H, 0.2, 0),
      q("torus", [1.05, 0.028, 8, 32], 0, 1.2, 0, "#ffffff", 0.55, 1.1, 0.8, 0.4),
    ],
    "First stars": (c) => [
      q("ico", [0.22], -0.15, 1.15, 0, "#fff6d0", 1.3),
      q("ico", [0.14], 0.32, 0.85, 0.1, c, 0.9),
      q("ico", [0.1], -0.28, 0.7, -0.15, "#ffffff", 0.8),
      q("oct", [0.08], 0.1, 1.45, -0.1, "#ffffff", 1.1),
    ],
    "First supernovae": (c) => [
      q("sphere", [0.22, 12, 10], 0, 1.05, 0, "#fff1c2", 1.4),
      q("cone", [0.08, 0.7, 4], 0.45, 1.05, 0, c, 0.8, 0, 0, -H),
      q("cone", [0.08, 0.6, 4], -0.35, 1.15, 0.2, "#ffffff", 0.7, 0.4, 0.6, 2),
      q("ico", [0.12], 0.2, 0.55, 0.3, "#ffb347", 0.6),
    ],
    "First galaxies": (c) => galaxy(c, 0.4),
    "Milky Way forms": (c) => galaxy("#9eb6ff", 0.15),
    Reionization: (c) => [
      q("sphere", [0.4, 16, 12], 0, 1.05, 0, c, 0.35, 0, 0, 0, [1, 1, 1]),
      q("torus", [0.7, 0.02, 6, 24], 0, 1.05, 0, "#ffffff", 0.8, H, 0, 0),
      q("cone", [0.06, 0.55, 4], 0, 1.7, 0, "#ffffff", 0.7),
    ],
    "Andromeda forms": (c) => galaxy("#c9b6ff", 0.9),
    "Peak star formation": (c) => [
      q("ico", [0.16], 0, 1.2, 0, "#fff", 1.3),
      q("ico", [0.12], 0.28, 0.9, 0.05, c, 1),
      q("ico", [0.1], -0.26, 0.95, -0.1, "#ffe9a8", 1),
      q("ico", [0.09], 0.05, 0.65, 0.25, "#fff", 0.8),
      q("ico", [0.08], -0.1, 1.5, -0.05, c, 0.9),
    ],
    "Sun forms": () => [
      q("sphere", [0.55, 18, 14], 0, 1.15, 0, "#ffd56a", 1.15),
      q("sphere", [0.22, 12, 10], 0, 1.15, 0, "#fff6d2", 1.6),
    ],
    "Earth forms": (c) => [
      q("sphere", [0.5, 18, 14], 0, 1.05, 0, "#3a7ec4", 0.15),
      q("sphere", [0.22, 10, 8], 0.22, 1.2, 0.15, "#6a9a55", 0.08),
      q("sphere", [0.16, 8, 6], -0.2, 0.85, 0.28, "#c4a06a", 0.05),
    ],
    "The Moon forms": (c) => [
      q("sphere", [0.28, 14, 12], -0.35, 0.7, 0, "#3d8eb8", 0.12),
      q("sphere", [0.42, 16, 12], 0.28, 1.15, 0, "#d5d8e0", 0.2),
      q("sphere", [0.08, 8, 6], 0.4, 1.28, 0.22, "#9aa0aa", 0.05),
    ],
    "Oldest zircons": (c) => crystal(c),
    "First oceans": (c) => [
      q("cyl", [0.7, 0.7, 0.12, 20], 0, 0.35, 0, "#1f6f8a", 0.2),
      q("sphere", [0.12, 8, 6], -0.2, 0.55, 0.1, "#bfefff", 0.4),
      q("sphere", [0.08, 8, 6], 0.25, 0.5, -0.1, "#ffffff", 0.35),
      q("torus", [0.45, 0.03, 6, 18], 0, 0.48, 0, c, 0.4, H, 0, 0),
    ],
    "Late Heavy Bombardment": (c) => [
      q("cyl", [0.55, 0.7, 0.18, 14], 0, 0.28, 0, "#5a5148", 0.04),
      q("ico", [0.16], 0.35, 0.7, 0.1, "#7a6552", 0.05),
      q("ico", [0.1], -0.3, 0.85, -0.05, c, 0.2),
      q("sphere", [0.08, 8, 6], 0.05, 0.95, 0.2, "#ffb080", 0.7),
    ],
    "Great Oxygenation": (c) => [
      q("sphere", [0.14, 10, 8], 0, 0.7, 0, "#d8fff4", 0.45),
      q("sphere", [0.2, 10, 8], -0.28, 1.05, 0.05, c, 0.35),
      q("sphere", [0.1, 8, 6], 0.3, 1.25, -0.08, "#ffffff", 0.4),
      q("sphere", [0.16, 8, 6], 0.12, 0.5, -0.2, "#9af0d8", 0.3),
    ],
    Rodinia: (c) => [
      q("sphere", [0.48, 16, 12], 0, 1.0, 0, "#2f6ea8", 0.1),
      q("box", [0.55, 0.12, 0.42], 0.05, 1.28, 0, "#c2a36a", 0.08, 0.4, 0.2, 0.3),
    ],
    "Snowball Earth": () => [
      q("sphere", [0.5, 16, 12], 0, 1.05, 0, "#f4fbff", 0.35),
      q("sphere", [0.16, 8, 6], 0.28, 1.25, 0.15, "#ffffff", 0.5),
      q("ico", [0.12], -0.3, 0.7, 0.1, "#d5e6f2", 0.25),
    ],
    Pangaea: (c) => [
      q("sphere", [0.48, 16, 12], 0, 1.0, 0, "#2c6ea6", 0.1),
      q("box", [0.62, 0.14, 0.36], 0, 1.22, 0.05, "#7d9a58", 0.08, 0.2, 0.4, 0),
    ],
    "Himalayas begin": () => [
      q("cone", [0.55, 1.15, 5], 0, 0.75, 0, "#8a7560", 0.04),
      q("cone", [0.28, 0.45, 5], 0, 1.35, 0, "#f4f7fb", 0.25),
      q("cone", [0.32, 0.7, 5], -0.4, 0.5, 0.1, "#6e5c4c", 0.03),
    ],
    "First life": (c) => [
      q("sphere", [0.4, 16, 12], 0, 0.9, 0, "#7dffb2", 0.35, 0, 0, 0, [1, 0.85, 1]),
      q("sphere", [0.12, 10, 8], 0.08, 0.98, 0.1, "#e8fff2", 0.5),
    ],
    Stromatolites: (c) => [
      q("cyl", [0.42, 0.5, 0.22, 10], 0, 0.2, 0, "#6d8f78", 0.05),
      q("cyl", [0.32, 0.38, 0.2, 10], 0, 0.4, 0, "#8fb59a", 0.06),
      q("cyl", [0.22, 0.28, 0.18, 10], 0, 0.58, 0, c, 0.1),
    ],
    Eukaryotes: (c) => [
      q("sphere", [0.42, 16, 12], 0, 0.95, 0, "#9ef0c4", 0.3),
      q("sphere", [0.16, 12, 10], 0.05, 1.02, 0.08, "#ffe29a", 0.55),
    ],
    "Multicellular life": (c) => [
      q("sphere", [0.2, 10, 8], 0, 0.7, 0, c, 0.25),
      q("sphere", [0.16, 10, 8], 0.28, 0.85, 0.05, tint(c, 0.2), 0.3),
      q("sphere", [0.14, 8, 6], -0.22, 0.9, -0.05, "#d8ffe8", 0.25),
      q("sphere", [0.12, 8, 6], 0.05, 1.1, -0.1, c, 0.3),
    ],
    "Ediacaran biota": (c) => [
      q("sphere", [0.45, 12, 8], 0, 0.4, 0, c, 0.12, 0, 0, 0, [1.2, 0.28, 0.8]),
      q("box", [0.08, 0.5, 0.35], 0, 0.7, 0, tint(c, 0.25), 0.1, 0.2, 0, 0.3),
    ],
    "Cambrian explosion": (c) => [
      q("sphere", [0.32, 12, 8], 0, 0.48, 0, "#7a8f62", 0.08, 0, 0, 0, [1.5, 0.45, 0.8]),
      q("box", [0.18, 0.08, 0.5], 0, 0.55, 0.15, "#5e7048", 0.05),
      q("sphere", [0.08, 8, 6], 0.35, 0.58, 0.2, "#222", 0.2),
      q("cone", [0.1, 0.28, 5], -0.45, 0.5, 0, c, 0.1, 0, 0, H),
    ],
    "First vertebrates": (c) => fish(c),
    "First land plants": () => plant("#3f9a4a").concat([q("sphere", [0.16, 8, 6], -0.2, 0.55, 0.05, "#2f7a38", 0.05)]),
    "First tetrapods": () => [],
    "Great Dying": () => [
      q("cone", [0.55, 0.9, 7], 0, 0.6, 0, "#4a403c", 0.05),
      q("sphere", [0.16, 10, 8], 0, 1.15, 0, "#ff5a2a", 1.1),
      q("cone", [0.1, 0.35, 6], 0.15, 1.4, 0, "#666", 0.15, 0.4, 0, 0.2),
    ],
    "First dinosaurs": () => [
      q("box", [0.85, 0.32, 0.28], 0, 0.7, 0, "#6a8f45", 0.05),
      q("box", [0.28, 0.55, 0.2], 0.48, 1.15, 0, "#6a8f45", 0.05, 0, 0, -0.5),
      q("box", [0.22, 0.16, 0.18], 0.78, 1.4, 0, "#7ea356", 0.06),
      q("box", [0.7, 0.12, 0.12], -0.7, 0.72, 0, "#5e8240", 0.04, 0, 0, 0.35),
      q("cyl", [0.05, 0.05, 0.4, 5], 0.25, 0.28, 0.12, "#5a7038", 0),
      q("cyl", [0.05, 0.05, 0.4, 5], -0.2, 0.26, 0.12, "#5a7038", 0),
    ],
    "First mammals": () => quadruped("#b08a62", 0.7),
    "First flowering plants": () => flower("#e85a8c"),
    "Dinosaur extinction": (c) => [
      q("ico", [0.28], 0.15, 1.35, 0, "#6a5a50", 0.1),
      q("cone", [0.08, 0.7, 5], 0.35, 1.15, 0.1, "#ffb080", 0.8, 0.5, 0.2, -0.4),
      q("cyl", [0.5, 0.62, 0.12, 12], 0, 0.2, 0, "#5a5048", 0.05),
      q("sphere", [0.1, 8, 6], -0.2, 0.4, 0.15, c, 0.4),
    ],
    "First primates": (c) => person("#8d6b4a", 0.7, "#c49a78").concat(tree(0.9, "#2f8a44").map((p) => Object.assign({}, p, { x: p.x - 0.45 }))),
    "First hominins": (c) => person(c, 0.9, "#c9a07c").concat([
      q("sphere", [0.16, 8, 6], 0.35, 0.9, 0, "#6a5344", 0.04),
    ]),
    "Australopithecus afarensis": (c) => person("#c4a882", 0.95, "#d2b090").concat([
      q("box", [0.7, 0.08, 0.1], 0, 0.85, 0.05, "#b8956a", 0.05),
    ]),
    "Laetoli footprints": (c) => [
      q("cyl", [0.7, 0.7, 0.1, 14], 0, 0.16, 0, "#a88458", 0.05),
      q("sphere", [0.12, 8, 6], -0.12, 0.28, 0.05, shade(c, 0.2), 0.08, 0, 0, 0, [0.7, 0.35, 1.1]),
      q("sphere", [0.12, 8, 6], 0.16, 0.28, -0.18, shade(c, 0.2), 0.08, 0, 0, 0, [0.7, 0.35, 1.1]),
    ],
    "First stone tools": () => [
      q("ico", [0.32], 0, 0.55, 0, "#9a9288", 0.06),
      q("box", [0.45, 0.08, 0.18], 0.15, 0.35, 0.1, "#b7aea4", 0.08, 0.3, 0.4, 0.6),
    ],
    Lucy: () => person("#d7c4a4", 0.8, "#e6d2b8").concat([
      q("box", [0.4, 0.06, 0.1], 0.15, 0.35, 0.2, "#f3ead8", 0.25),
    ]),
    "Homo habilis": (c) => person(c, 0.9).concat([
      q("ico", [0.12], 0.38, 0.7, 0.12, "#8d8680", 0.08),
    ]),
    "Homo erectus": (c) => person(c, 1.08),
    "First out of Africa": (c) => person(c, 0.85).concat([
      q("box", [0.9, 0.05, 0.18], 0.2, 0.2, 0.35, "#e6d2a8", 0.12),
      q("cone", [0.08, 0.22, 4], 0.7, 0.28, 0.35, c, 0.4, 0, 0, -H),
    ]),
    "Acheulean hand axes": (c) => [
      q("cone", [0.28, 0.7, 4], 0, 0.7, 0, "#8a8178", 0.08),
      q("box", [0.08, 0.5, 0.35], 0, 0.85, 0, tint(c, 0.2), 0.15),
    ],
    "Controlled fire": () => fire(),
    "Homo heidelbergensis": (c) => person("#b4532a", 1.05, "#d7b090"),
    "Homo sapiens": (c) => person(c, 1.05, "#e7c6a6").concat([
      q("cone", [0.05, 0.7, 5], 0.42, 0.7, 0.1, "#6b5344", 0.05, 0, 0, 0.15),
    ]),
    "First burials": (c) => [
      q("sphere", [0.45, 12, 8], 0, 0.28, 0, "#8d7452", 0.04, 0, 0, 0, [1.2, 0.45, 0.9]),
      q("box", [0.12, 0.55, 0.28], 0, 0.7, 0, "#d9d3c8", 0.08),
      q("sphere", [0.08, 8, 6], 0, 1.05, 0, c, 0.35),
    ],
    "Shell beads": (c) => [
      q("torus", [0.16, 0.05, 8, 14], -0.28, 0.7, 0, "#f2efe6", 0.2, 0.4, 0.2, 0),
      q("torus", [0.14, 0.045, 8, 14], 0, 0.85, 0.05, c, 0.35, 0.2, 0.5, 0),
      q("torus", [0.12, 0.04, 8, 14], 0.26, 0.68, -0.05, "#ffe9b0", 0.3, 0.6, 0, 0.3),
    ],
    "Toba eruption": () => [
      q("cone", [0.7, 1.05, 8], 0, 0.65, 0, "#5c5148", 0.04),
      q("sphere", [0.2, 10, 8], 0, 1.25, 0, "#ff5a22", 1.2),
      q("sphere", [0.28, 8, 6], 0.1, 1.55, 0, "#9a9a9a", 0.15, 0, 0, 0, [1, 0.6, 1]),
    ],
    "Out of Africa": (c) => person("#d08a4a", 0.8).concat([
      q("box", [1.0, 0.05, 0.12], 0, 0.18, 0.4, "#e7d3a4", 0.1),
      q("cone", [0.07, 0.2, 4], 0.55, 0.26, 0.4, c, 0.45, 0, 0, -H),
      q("sphere", [0.12, 8, 6], -0.45, 0.4, 0.15, "#c4a574", 0.05),
    ]),
    "Cave art": (c) => [
      q("box", [0.9, 1.15, 0.18], 0, 0.75, 0, "#6a5a48", 0.04),
      q("torus", [0.55, 0.12, 8, 16], 0, 0.85, 0.08, "#3a3028", 0.02, H, 0, 0),
      q("sphere", [0.08, 8, 6], -0.12, 0.95, 0.16, c, 0.4),
      q("box", [0.22, 0.08, 0.04], 0.12, 0.75, 0.16, "#f0e2c0", 0.2),
    ],
    "Neanderthal extinction": (c) => [
      q("box", [0.16, 0.7, 0.4], 0, 0.5, 0, "#8a8178", 0.05),
      q("sphere", [0.22, 10, 8], 0, 0.95, 0, shade(c, 0.25), 0.08),
      q("cone", [0.18, 0.35, 6], 0.35, 0.4, 0, "#5a5048", 0.04, 0, 0, 0.8),
    ],
    "First pottery": (c) => [
      q("cyl", [0.22, 0.28, 0.35, 12], 0, 0.35, 0, "#a85a3a", 0.06),
      q("sphere", [0.3, 14, 10], 0, 0.7, 0, "#c46a42", 0.08, 0, 0, 0, [1, 0.85, 1]),
      q("torus", [0.2, 0.04, 6, 14], 0, 0.95, 0, c, 0.15, H, 0, 0),
    ],
    Lascaux: (c) => [
      q("box", [1.05, 0.85, 0.16], 0, 0.6, 0, "#5c4a38", 0.04),
      q("box", [0.35, 0.16, 0.05], -0.15, 0.7, 0.12, c, 0.35),
      q("sphere", [0.1, 8, 6], 0.22, 0.55, 0.12, "#f0d8a0", 0.25),
      q("box", [0.2, 0.08, 0.04], 0.05, 0.85, 0.12, "#e8e0d0", 0.2),
    ],
    "First Humans in the Americas": (c) => person(c, 0.85).concat(ship("#8a6238", "#e6d2a8").map((p) => Object.assign({}, p, { x: p.x + 0.15, y: p.y * 0.7 }))),
    "Dogs domesticated": () => quadruped("#c49a62", 0.55).concat([
      q("sphere", [0.1, 8, 6], 0.42, 0.62, 0.12, "#2a2420", 0.1),
    ]),
    "End of the Ice Age": (c) => [
      q("ico", [0.35], -0.2, 0.55, 0, "#f7fbff", 0.4),
      q("cyl", [0.4, 0.4, 0.1, 12], 0.25, 0.2, 0.05, c, 0.2),
      q("sphere", [0.1, 8, 6], 0.15, 0.85, 0.1, "#dff4ff", 0.3),
    ],
    "Göbekli Tepe": (c) => pillars("#c2b49a"),
    "First farming": () => [
      q("cyl", [0.03, 0.04, 0.85, 4], -0.18, 0.5, 0, "#c6a43a", 0.15),
      q("cyl", [0.03, 0.04, 0.95, 4], 0, 0.55, 0.08, "#e2c15a", 0.2),
      q("cyl", [0.03, 0.04, 0.75, 4], 0.2, 0.45, -0.05, "#d4b04a", 0.15),
      q("sphere", [0.1, 8, 6], 0, 1.05, 0.08, "#f0d878", 0.25),
      q("box", [0.7, 0.08, 0.5], 0, 0.12, 0, "#6a8a40", 0.05),
    ],
    "Jericho's walls": (c) => [
      q("box", [1.2, 0.55, 0.22], 0, 0.45, 0, "#c2a888", 0.05),
      q("box", [0.22, 0.85, 0.22], -0.55, 0.55, 0, "#b89a78", 0.05),
      q("box", [0.22, 0.85, 0.22], 0.55, 0.55, 0, "#b89a78", 0.05),
      q("cyl", [0.16, 0.16, 0.7, 8], 0, 0.85, -0.15, c, 0.08),
    ],
    "Maize domesticated": () => [
      q("cyl", [0.06, 0.07, 1.15, 6], 0, 0.65, 0, "#3e8a32", 0.08),
      q("sphere", [0.14, 8, 6], 0.02, 0.7, 0.08, "#f2d25a", 0.25, 0, 0, 0, [0.7, 1.3, 0.7]),
      q("cone", [0.22, 0.4, 5], 0, 1.25, 0, "#6aaa48", 0.08),
    ],
    "Horses and the plow": (c) => quadruped("#8a5a32", 0.8, true).concat([
      q("box", [0.55, 0.08, 0.12], -0.7, 0.28, 0, "#6a5038", 0.05),
      q("box", [0.08, 0.28, 0.2], -0.95, 0.2, 0, c, 0.1),
    ]),
    Uruk: (c) => ziggurat("#d2b48a").concat([q("box", [0.2, 0.35, 0.2], 0, 1.25, 0, c, 0.15)]),
    "The wheel": (c) => [
      q("torus", [0.42, 0.08, 8, 18], 0, 0.7, 0, "#6a5340", 0.1),
      q("box", [0.7, 0.06, 0.06], 0, 0.7, 0, c, 0.25),
      q("box", [0.06, 0.7, 0.06], 0, 0.7, 0, c, 0.25),
      q("cyl", [0.08, 0.08, 0.2, 8], 0, 0.7, 0, "#e6d2a8", 0.2),
    ],
    "Cuneiform writing": (c) => [
      q("box", [0.7, 0.12, 0.9], 0, 0.4, 0, "#c4a574", 0.06, 0.15, 0, 0),
      q("box", [0.5, 0.02, 0.06], 0, 0.5, 0.1, "#3a2c20", 0.1),
      q("box", [0.5, 0.02, 0.06], 0, 0.5, -0.12, "#3a2c20", 0.1),
      q("box", [0.06, 0.02, 0.55], -0.1, 0.5, 0, c, 0.2),
    ],
    "Egypt unified": (c) => [
      q("box", [0.28, 1.15, 0.28], -0.4, 0.7, 0, "#e6d2a0", 0.08),
      q("box", [0.28, 1.15, 0.28], 0.4, 0.7, 0, "#e6d2a0", 0.08),
      q("box", [1.15, 0.16, 0.4], 0, 1.25, 0, "#f0e2b8", 0.1),
      q("cone", [0.12, 0.28, 4], 0, 1.5, 0, c, 0.35),
    ],
    "Great Pyramid of Giza": () => [
      q("cone", [0.85, 1.25, 4], 0, 0.75, 0, "#e6d3a1", 0.12),
      q("box", [0.18, 0.08, 0.12], 0, 0.55, 0.42, "#6a5a40", 0.05),
      q("cyl", [0.7, 0.7, 0.08, 4], 0, 0.12, 0, "#cbb98a", 0.06),
    ],
    "Code of Hammurabi": (c) => [
      q("box", [0.55, 1.2, 0.12], 0, 0.75, 0, "#2a2a28", 0.08),
      q("cone", [0.38, 0.28, 4], 0, 1.45, 0, "#3a3a36", 0.1),
      q("box", [0.36, 0.02, 0.04], 0, 0.9, 0.08, c, 0.35),
      q("box", [0.36, 0.02, 0.04], 0, 0.7, 0.08, "#e6dcc0", 0.25),
    ],
    "Iron Age": (c) => [
      q("box", [0.7, 0.22, 0.35], 0, 0.4, 0, "#4a4e56", 0.12),
      q("cone", [0.12, 0.45, 4], 0.15, 0.75, 0, "#9aa0aa", 0.25, 0, 0, 0.4),
      q("box", [0.4, 0.08, 0.08], -0.15, 0.7, 0, c, 0.3),
    ],
    "Athenian democracy": (c) => [
      q("cyl", [0.1, 0.12, 0.9, 8], -0.35, 0.6, 0, "#f0e6d0", 0.08),
      q("cyl", [0.1, 0.12, 0.9, 8], 0.35, 0.6, 0, "#f0e6d0", 0.08),
      q("cyl", [0.1, 0.12, 0.9, 8], 0, 0.6, 0, "#f0e6d0", 0.08),
      q("box", [1.05, 0.12, 0.45], 0, 1.12, 0, "#f7f1e4", 0.1),
      q("box", [0.35, 0.18, 0.35], 0, 1.28, 0, c, 0.2),
    ],
    "Alexander the Great": (c) => person("#c4553a", 1).concat([
      q("cyl", [0.04, 0.04, 1.05, 5], 0.42, 0.7, 0.05, "#d8d2c8", 0.15, 0, 0, 0.15),
      q("cone", [0.1, 0.16, 4], 0.42, 1.25, 0.05, c, 0.4),
    ]),
    "Silk Road": (c) => quadruped("#c2a06a", 0.7, true).concat([
      q("box", [0.28, 0.22, 0.22], -0.15, 0.75, 0, c, 0.12),
      q("box", [0.8, 0.04, 0.15], 0, 0.2, 0.45, "#e6d2a4", 0.08),
    ]),
    "Roman Empire": (c) => [
      q("box", [0.7, 0.9, 0.2], 0, 0.6, 0, "#e7e0d4", 0.08),
      q("torus", [0.28, 0.07, 8, 16], 0, 0.85, 0.08, "#f4efe4", 0.12, H, 0, 0),
      q("cyl", [0.08, 0.08, 1.15, 8], 0.55, 0.7, 0, "#f7f3ea", 0.1),
      q("box", [0.22, 0.16, 0.05], 0, 1.15, 0.12, c, 0.35),
    ],
    "Birth of Jesus": (c) => [
      q("box", [0.7, 0.4, 0.5], 0, 0.35, 0, "#8a6244", 0.05),
      q("cone", [0.6, 0.4, 4], 0, 0.75, 0, "#6a4630", 0.05),
      q("oct", [0.16], 0, 1.25, 0, "#fff4c8", 1.2),
      q("cone", [0.04, 0.35, 4], 0, 1.0, 0, c, 0.4),
    ],
    "Birth of Islam": (c) => [
      q("torus", [0.42, 0.06, 8, 20], 0, 0.85, 0, "#f4efe2", 0.15, H, 0, 0),
      q("box", [0.16, 0.7, 0.16], 0, 0.45, 0, "#e7dfd0", 0.08),
      q("torus", [0.22, 0.045, 8, 18], 0.15, 1.35, 0, c, 0.45, H, 0.4, 0),
      q("sphere", [0.07, 8, 6], 0.38, 1.4, 0, c, 0.55),
    ],
    "Mongol Empire": (c) => [
      q("cyl", [0.55, 0.55, 0.45, 12], 0, 0.4, 0, "#f0e6d4", 0.08),
      q("cone", [0.7, 0.45, 12], 0, 0.85, 0, c, 0.12),
      q("cyl", [0.04, 0.04, 0.7, 5], 0, 1.2, 0, "#6a5038", 0.05),
    ],
    "Magna Carta": (c) => [
      q("cyl", [0.12, 0.12, 0.7, 10], -0.22, 0.55, 0, "#8a6240", 0.06, 0, 0, H),
      q("box", [0.7, 0.55, 0.04], 0.15, 0.6, 0, "#f3ead4", 0.18),
      q("box", [0.5, 0.02, 0.02], 0.15, 0.7, 0.04, c, 0.3),
      q("box", [0.4, 0.02, 0.02], 0.15, 0.55, 0.04, "#6a5030", 0.1),
    ],
    "Black Death": () => [
      q("box", [0.9, 0.7, 0.16], 0, 0.5, 0, "#2c3038", 0.06),
      q("box", [0.28, 0.5, 0.08], 0, 0.5, 0.1, "#1a1c22", 0.04),
      q("torus", [0.16, 0.035, 6, 12], 0, 0.85, 0.12, "#4a4038", 0.05, H, 0, 0),
      q("sphere", [0.08, 8, 6], 0.35, 0.95, 0, "#666", 0.15),
    ],
    "Printing press": (c) => [
      q("box", [0.7, 0.9, 0.4], 0, 0.6, 0, "#5c4030", 0.06),
      q("box", [0.5, 0.08, 0.32], 0, 1.05, 0, "#3a2a22", 0.08),
      q("box", [0.42, 0.02, 0.28], 0, 0.7, 0.18, "#f4efe4", 0.25),
      q("cyl", [0.06, 0.06, 0.5, 8], 0, 1.2, 0, c, 0.2),
    ],
    "Columbus reaches the Americas": (c) => ship("#7a4a2a", "#f2efe6").concat([
      q("sphere", [0.18, 10, 8], 0.55, 0.55, 0, c, 0.2),
    ]),
    "Protestant Reformation": (c) => [
      q("box", [0.7, 1.05, 0.16], 0, 0.65, 0, "#6a5038", 0.05),
      q("box", [0.4, 0.55, 0.06], 0, 0.6, 0.1, "#f6f1e6", 0.2),
      q("box", [0.28, 0.02, 0.03], 0, 0.7, 0.14, c, 0.3),
      q("cone", [0.28, 0.3, 4], 0, 1.3, 0, "#4a4038", 0.05),
    ],
    "First circumnavigation": (c) => [
      q("sphere", [0.28, 14, 12], 0, 0.85, 0, "#3a7aaa", 0.15),
      q("torus", [0.42, 0.03, 6, 20], 0, 0.85, 0, c, 0.45, 0.6, 0.4, 0),
      q("box", [0.22, 0.1, 0.08], 0.32, 1.05, 0, "#f2efe6", 0.2),
    ],
    "Scientific Revolution": (c) => [
      q("sphere", [0.16, 12, 10], 0, 0.9, 0, "#ffd56a", 0.9),
      q("torus", [0.4, 0.025, 6, 24], 0, 0.9, 0, c, 0.4, H, 0.3, 0),
      q("torus", [0.55, 0.02, 6, 24], 0, 0.9, 0, "#ffffff", 0.35, 0.8, 0.5, 0.4),
      q("sphere", [0.08, 8, 6], 0.4, 0.9, 0, "#8ec8f0", 0.4),
    ],
    "Jamestown founded": (c) => [
      q("cyl", [0.06, 0.08, 0.9, 6], -0.4, 0.55, 0, "#6a5030", 0.04),
      q("cyl", [0.06, 0.08, 0.9, 6], 0.4, 0.55, 0, "#6a5030", 0.04),
      q("cyl", [0.06, 0.08, 0.9, 6], 0, 0.55, 0.35, "#6a5030", 0.04),
      q("box", [0.7, 0.4, 0.5], 0, 0.35, -0.1, "#8a6844", 0.05),
      q("cone", [0.45, 0.35, 4], 0, 0.7, -0.1, c, 0.1),
    ],
    "Galileo's telescope": (c) => [
      q("cyl", [0.07, 0.1, 0.85, 10], 0.1, 0.85, 0, "#2a3038", 0.1, 0, 0, 0.7),
      q("cyl", [0.12, 0.14, 0.22, 10], 0.42, 1.05, 0, "#3a4550", 0.12, 0, 0, 0.7),
      q("cyl", [0.035, 0.035, 0.7, 6], -0.15, 0.4, 0, "#6a5a48", 0.05),
      q("cyl", [0.035, 0.035, 0.55, 6], 0.2, 0.35, 0.15, c, 0.15, 0.3, 0, 0.4),
    ],
    "Newton's Principia": (c) => book("#5a3a6a").concat([
      q("sphere", [0.12, 10, 8], 0.45, 0.85, 0, c, 0.25),
      q("cyl", [0.015, 0.015, 0.35, 4], 0.45, 0.6, 0, "#888", 0.1),
    ]),
    "Industrial Revolution": (c) => [
      q("box", [1.05, 0.55, 0.6], 0, 0.45, 0, "#3a4048", 0.08),
      q("cyl", [0.12, 0.14, 0.8, 8], 0.3, 1.05, 0, "#5a5248", 0.06),
      q("sphere", [0.16, 8, 6], 0.3, 1.5, 0, "#9aa0a6", 0.2, 0, 0, 0, [1, 0.7, 1]),
      q("torus", [0.22, 0.05, 6, 12], -0.25, 0.55, 0.2, c, 0.25),
    ],
    "Watt's steam engine": (c) => [
      q("cyl", [0.22, 0.22, 0.55, 12], -0.2, 0.5, 0, "#4a5158", 0.12),
      q("box", [0.7, 0.12, 0.35], 0.1, 0.3, 0, "#3a4046", 0.08),
      q("torus", [0.22, 0.045, 6, 14], 0.35, 0.7, 0, c, 0.3),
      q("box", [0.08, 0.4, 0.08], 0.35, 0.85, 0, "#d0d4d8", 0.15),
    ],
    "French Revolution": (c) => [
      q("cyl", [0.06, 0.06, 1.15, 6], 0, 0.7, 0, "#6a5840", 0.05),
      q("box", [0.06, 0.55, 0.7], 0, 1.15, 0, c, 0.2),
      q("box", [0.04, 0.55, 0.7], 0.02, 1.15, 0, "#f4f4f4", 0.25),
      q("box", [0.04, 0.55, 0.35], 0.04, 0.95, 0, "#2a3a8a", 0.2),
    ],
    "Smallpox vaccine": (c) => [
      q("cyl", [0.12, 0.14, 0.45, 10], 0, 0.45, 0, "#d8e4ea", 0.2),
      q("cyl", [0.05, 0.05, 0.2, 8], 0, 0.75, 0, c, 0.35),
      q("sphere", [0.08, 8, 6], 0.22, 0.4, 0, "#e8fff4", 0.3),
      q("box", [0.35, 0.06, 0.25], 0, 0.18, 0, "#6a7a84", 0.08),
    ],
    Telegraph: (c) => [
      q("cyl", [0.05, 0.06, 1.2, 6], -0.4, 0.7, 0, "#5a5044", 0.05),
      q("cyl", [0.05, 0.06, 1.2, 6], 0.4, 0.7, 0, "#5a5044", 0.05),
      q("cyl", [0.015, 0.015, 0.85, 4], 0, 1.15, 0, c, 0.55, 0, 0, H),
      q("box", [0.18, 0.14, 0.12], 0, 0.4, 0, "#2a2e36", 0.15),
    ],
    "Origin of Species": (c) => book("#2f5a38").concat([
      q("cone", [0.1, 0.22, 4], 0.45, 0.7, 0, c, 0.2, 0, 0, 0.4),
      q("sphere", [0.08, 8, 6], 0.55, 0.85, 0.05, "#6a5344", 0.08),
    ]),
    "First powered flight": (c) => [
      q("box", [0.85, 0.12, 0.16], 0, 0.7, 0, "#f4f7fb", 0.15),
      q("box", [0.18, 0.05, 1.15], 0.05, 0.72, 0, "#e4eaf2", 0.12),
      q("box", [0.22, 0.28, 0.04], -0.32, 0.82, 0, c, 0.2),
      q("cyl", [0.06, 0.06, 0.16, 8], 0.35, 0.7, 0, "#333", 0.1, 0, 0, H),
    ],
    "Theory of relativity": (c) => [
      q("torus", [0.32, 0.05, 8, 18], 0, 0.9, 0, "#f4f4f4", 0.3),
      q("box", [0.04, 0.22, 0.04], 0, 1.05, 0, "#222", 0.2),
      q("cone", [0.05, 0.7, 5], 0.45, 0.9, 0, c, 0.8, 0, 0, -H),
      q("sphere", [0.08, 8, 6], 0.85, 0.9, 0, "#ffffff", 1.1),
    ],
    "World War I": () => [
      q("box", [1.1, 0.22, 0.45], 0, 0.25, 0, "#6a6248", 0.04),
      q("box", [0.08, 0.55, 0.08], -0.35, 0.55, 0, "#4a4030", 0.04, 0, 0, 0.15),
      q("box", [0.08, 0.45, 0.08], 0.05, 0.48, 0.1, "#4a4030", 0.04, 0.2, 0, -0.2),
      q("box", [0.08, 0.6, 0.08], 0.35, 0.5, -0.05, "#3a3428", 0.04, 0, 0, 0.4),
    ],
    Penicillin: (c) => [
      q("cyl", [0.38, 0.38, 0.12, 16], 0, 0.35, 0, "#dfe8ea", 0.25),
      q("sphere", [0.1, 8, 6], -0.08, 0.48, 0.05, c, 0.45),
      q("sphere", [0.07, 8, 6], 0.14, 0.46, -0.06, "#8fd48a", 0.4),
      q("sphere", [0.05, 8, 6], 0.02, 0.48, 0.12, "#6a8a58", 0.3),
    ],
    "World War II": (c) => [
      q("box", [1.2, 0.22, 0.28], 0, 0.4, 0, "#3e4652", 0.1),
      q("box", [0.35, 0.28, 0.32], -0.15, 0.6, 0, "#4a5564", 0.12),
      q("cyl", [0.06, 0.06, 0.45, 6], 0.35, 0.65, 0, "#222", 0.15, 0, 0, H),
      q("box", [0.16, 0.35, 0.04], 0.55, 0.7, 0, c, 0.25),
    ],
    "DNA double helix": (c) => dna(c),
    "Sputnik 1": (c) => [
      q("sphere", [0.28, 16, 12], 0, 0.9, 0, "#d7dde6", 0.45),
      q("cyl", [0.02, 0.02, 0.9, 4], 0, 0.9, 0, c, 0.4, 0, 0, H),
      q("cyl", [0.02, 0.02, 0.7, 4], 0, 0.9, 0, "#f4f7fb", 0.35, H, 0, 0),
      q("sphere", [0.05, 8, 6], 0.48, 0.9, 0, "#ff5a5a", 0.8),
    ],
    "Moon landing": (c) => [
      q("box", [0.4, 0.28, 0.4], 0, 0.7, 0, "#e8eef6", 0.35),
      q("cyl", [0.035, 0.05, 0.45, 5], 0.28, 0.4, 0.28, "#c5ced8", 0.15, 0.4, 0, 0.4),
      q("cyl", [0.035, 0.05, 0.45, 5], -0.28, 0.4, 0.28, "#c5ced8", 0.15, 0.4, 0, -0.4),
      q("cyl", [0.035, 0.05, 0.45, 5], 0.28, 0.4, -0.28, "#c5ced8", 0.15, -0.4, 0, 0.4),
      q("cyl", [0.035, 0.05, 0.45, 5], -0.28, 0.4, -0.28, "#c5ced8", 0.15, -0.4, 0, -0.4),
      q("box", [0.025, 0.55, 0.025], 0.45, 0.85, 0, "#f4f4f4", 0.3),
      q("box", [0.22, 0.14, 0.02], 0.58, 1.05, 0, c, 0.45),
    ],
    "World Wide Web": (c) => [
      q("sphere", [0.1, 10, 8], 0, 0.9, 0, "#ffffff", 0.8),
      q("sphere", [0.08, 8, 6], 0.4, 0.7, 0.1, c, 0.55),
      q("sphere", [0.08, 8, 6], -0.35, 0.65, -0.1, c, 0.55),
      q("sphere", [0.07, 8, 6], 0.1, 1.25, -0.15, "#9fd0ff", 0.6),
      q("cyl", [0.015, 0.015, 0.45, 4], 0.2, 0.8, 0.05, "#ffffff", 0.4, 0, 0, H),
      q("cyl", [0.015, 0.015, 0.4, 4], -0.18, 0.78, -0.05, "#ffffff", 0.4, 0.2, 0.4, 1.2),
    ],
    "Human Genome Project": (c) => dna("#7ee0ff").concat(book(c).map((p) => Object.assign({}, p, { x: p.x + 0.55, y: p.y * 0.8 }))),
    ChatGPT: (c) => [
      q("box", [0.85, 0.55, 0.12], 0, 0.75, 0, "#f4f7fb", 0.35, 0, 0, 0, null),
      q("box", [0.55, 0.32, 0.1], 0.2, 0.45, 0.08, c, 0.4),
      q("sphere", [0.06, 8, 6], -0.15, 0.8, 0.1, c, 0.8),
      q("sphere", [0.06, 8, 6], 0, 0.8, 0.1, "#9ad0ff", 0.7),
      q("sphere", [0.06, 8, 6], 0.15, 0.8, 0.1, "#ffffff", 0.8),
    ],
  };

  function playBadgeTexture() {
    if (playTexture) return playTexture;
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    g.clearRect(0, 0, 128, 128);
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fillStyle = "rgba(6, 8, 16, 0.55)";
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.beginPath();
    g.moveTo(50, 38);
    g.lineTo(50, 90);
    g.lineTo(96, 64);
    g.closePath();
    g.fillStyle = "#ffffff";
    g.fill();
    playTexture = new THREE.CanvasTexture(c);
    playTexture.colorSpace = THREE.SRGBColorSpace;
    playMaterial = new THREE.SpriteMaterial({
      map: playTexture,
      transparent: true,
      depthWrite: false,
    });
    return playTexture;
  }

  /* Museum-style statue pedestal for Tiktaalik at First tetrapods.
     Marker origin sits at SURFACE + 0.22; the raised sand trail is at SURFACE + 0.56,
     so the trail top is marker-local y = +0.34. The pedestal is NOT scaled by visual (1.65),
     and its cap top sits at marker-local y = 1.40, where Tiktaalik's lowest point rests. */
  function makeStatuePedestal() {
    const ped = new THREE.Group();
    ped.name = "tiktaalik-pedestal";
    const stone = (w, h, d, y, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
      m.position.y = y;
      ped.add(m);
      return m;
    };
    stone(2.8, 0.35, 2.0, 0.325, "#3d4148");  // lower base slab, y 0.15..0.50, set into the trail
    stone(2.5, 0.12, 1.75, 0.56, "#565c66");  // stepped molding, y 0.50..0.62
    stone(2.2, 0.66, 1.5, 0.95, "#4a505a");   // pedestal body, y 0.62..1.28
    stone(2.45, 0.12, 1.7, 1.34, "#666d78");  // top cap slab, y 1.28..1.40
    // Warm bronze plaque on each face of the body, centered at y = 0.95 (above the trail).
    const bronze = new THREE.MeshStandardMaterial({ color: "#b08d4a", metalness: 0.75, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: "#6e5526", metalness: 0.6, roughness: 0.5 });
    for (const [rx, ry, x, z] of [[0, 0, 0, -0.765], [0, Math.PI, 0, 0.765], [0, -Math.PI / 2, -1.115, 0], [0, Math.PI / 2, 1.115, 0]]) {
      const side = Math.abs(x) > 0;
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(side ? 0.9 : 1.2, 0.28, 0.03), bronze);
      plaque.position.set(x, 0.95, z);
      plaque.rotation.y = ry;
      ped.add(plaque);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(side ? 0.78 : 1.06, 0.15, 0.012), dark);
      const nx = x === 0 ? 0 : Math.sign(x) * 0.02, nz = z === 0 ? 0 : Math.sign(z) * 0.02;
      inset.position.set(x + nx, 0.95, z + nz);
      inset.rotation.y = ry;
      ped.add(inset);
    }
    return ped;
  }

  function buildMarker(event, color, invention, hasVideo) {
    const group = new THREE.Group();
    group.name = "marker:" + event.n;
    const recipe = RECIPES[event.n];
    const parts = recipe ? recipe(color) : [
      q("box", [0.55, 1.3, 0.22], 0, 0.8, 0, "#8d8478", 0.04),
      q("box", [0.62, 0.12, 0.28], 0, 1.5, 0, color, 0.35),
    ];
    const MONUMENT = {
      "Great Pyramid of Giza": 3.6,
      Uruk: 2.8,
      "Göbekli Tepe": 2.4,
      "Roman Empire": 2.3,
      "Jericho's walls": 2,
      "First dinosaurs": 2.8,
      "Dinosaur extinction": 2.2,
      "Moon landing": 2.7,
      "Sputnik 1": 1.8,
      "Industrial Revolution": 2.1,
      "Cambrian explosion": 1.9,
      "Controlled fire": 1.7,
      "The wheel": 1.8,
    };
    const visual = new THREE.Group();
    if (event.n === "First tetrapods") visual.add(makeTiktaalik());
    else for (const p of parts) addPart(visual, p);
    visual.scale.setScalar(MONUMENT[event.n] || 1.65);
    if (event.n === "First tetrapods") group.add(makeStatuePedestal());
    else addPart(group, q("cyl", [0.42, 0.22, 0.5, 8], 0, 0.11, 0, "#3a342c", 0.02));
    group.add(visual);

    if (invention) {
      const diamond = addPart(group, q("oct", [0.22], 0.55, 0.55, 0.15, shade(color, 0.15), 0.45));
      diamond.rotation.y = Math.PI / 4;
      group.userData.emblem = diamond;
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.38, 28),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -H;
    ring.position.y = 0.06;
    ring.visible = false;
    group.add(ring);
    group.userData.selectRing = ring;

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(2.05, 8, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    );
    hit.position.y = 1.5;
    hit.layers.set(2);
    hit.userData.pick = true;
    group.add(hit);

    group.userData.event = event;
    group.userData.invention = !!invention;
    group.userData.hasVideo = !!hasVideo;
    group.userData.themed = !!recipe;
    group.traverse((obj) => {
      if (obj !== hit) obj.userData.event = event;
    });
    return group;
  }

  ArchipelagoMarkers = {
    buildMarker,
    recipeNames: () => Object.keys(RECIPES),
  };
  window.ArchipelagoMarkers = ArchipelagoMarkers;
})();
export { ArchipelagoMarkers };
