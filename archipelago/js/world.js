/* Ocean, islands, bridges, and the traveler. Layout keeps every landmark
   inside the walkable disc and at least 7.5 units from its neighbors. */
(function () {
  const SURFACE = 7.4;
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
    Earth: ["#3a2218", 0.06],
    Life: ["#1c6a34", 0.04],
    "Hominid Era": ["#8a6232", 0.04],
    "Early Civilizations": ["#3e7a28", 0.04],
    Modern: ["#161822", 0.08],
  };

  function layoutPoints(n) {
    const pts = [];
    const gap = 7.8;
    let remaining = n;
    let ring = 0;
    while (remaining > 0) {
      const r = 8.3 + ring * 7.7;
      const fit = Math.max(3, Math.floor((2 * Math.PI * r) / gap));
      const count = Math.min(fit, remaining);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.47 - Math.PI / 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, SURFACE, Math.sin(a) * r));
      }
      remaining -= count;
      ring++;
    }
    const min = 7.55;
    for (let iter = 0; iter < 16; iter++) {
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
      for (const p of pts) {
        const d = Math.hypot(p.x, p.z) || 0.0001;
        if (d < 7.4) {
          p.x *= 7.4 / d;
          p.z *= 7.4 / d;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return pts;
  }

  function rockMaterial() {
    return new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.06, vertexColors: true });
  }

  function makeRock(radius, seed) {
    const pts = [
      new THREE.Vector2(radius * 0.12, -12),
      new THREE.Vector2(radius * 0.48, -4),
      new THREE.Vector2(radius * 0.7, 0.4),
      new THREE.Vector2(radius * 0.92, 3.4),
      new THREE.Vector2(radius * 1.0, SURFACE - 1.6),
      new THREE.Vector2(radius * 0.84, SURFACE),
      new THREE.Vector2(0.01, SURFACE),
    ];
    const geo = new THREE.LatheGeometry(pts, 40);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const wobble = 1 + 0.045 * Math.sin(a * 3 + seed) + 0.025 * Math.sin(a * 7 - seed * 1.7);
      const edge = Math.min(1, Math.hypot(x, z) / radius);
      pos.setX(i, x * (1 + (wobble - 1) * edge));
      pos.setZ(i, z * (1 + (wobble - 1) * edge));
      if (y < SURFACE - 0.2) pos.setY(i, y + 0.25 * Math.sin(a * 4 + seed) * edge);
    }
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, (y + 3) / (SURFACE + 3)));
      colors[i * 3] = 0.07 + t * 0.16;
      colors[i * 3 + 1] = 0.08 + t * 0.13;
      colors[i * 3 + 2] = 0.11 + t * 0.1;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  function windowTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 128;
    const g = c.getContext("2d");
    g.fillStyle = "#12141c";
    g.fillRect(0, 0, 64, 128);
    for (let y = 6; y < 124; y += 14) {
      for (let x = 5; x < 60; x += 12) {
        const on = ((x * 13 + y * 7) % 10) > 2;
        g.fillStyle = on ? (y % 28 === 6 ? "#ffd28a" : "#ffbf6a") : "#1a1c26";
        g.fillRect(x, y, 6, 8);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function puffTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, "rgba(230,230,235,0.75)");
    grd.addColorStop(1, "rgba(230,230,235,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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

  function addRibbon(scene, points, colorA, colorB, radius, flowMats) {
    if (points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.12);
    const geo = new THREE.TubeGeometry(curve, Math.max(12, points.length * 8), radius, 5, false);
    const mat = flowMaterial(colorA, colorB);
    flowMats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    scene.add(mesh);
    return mesh;
  }

  function hero(name, group, color) {
    const M = window.ArchipelagoMarkers;
    const add = (mesh) => {
      mesh.traverse((o) => {
        o.userData.scenery = true;
      });
      group.add(mesh);
      return mesh;
    };
    if (name === "Cosmos") {
      const count = 420;
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const c = new THREE.Color(color);
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const a = t * Math.PI * 7.5;
        const r = 0.4 + t * 5.2;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = SURFACE + 1.3 + (Math.sin(a * 3) * 0.25);
        pos[i * 3 + 2] = Math.sin(a) * r * 0.72;
        const w = 0.45 + (1 - t) * 0.7;
        col[i * 3] = Math.min(1, c.r * w + 0.25);
        col[i * 3 + 1] = Math.min(1, c.g * w + 0.3);
        col[i * 3 + 2] = Math.min(1, c.b * w + 0.45);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, fog: false })
      );
      add(pts);
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xf7f8ff })
      );
      core.position.y = SURFACE + 1.3;
      add(core);
    } else if (name === "Earth") {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const crack = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 0.06, 0.12),
          new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff5a1a : 0xffb15a })
        );
        crack.position.set(Math.cos(a) * 1.2, SURFACE + 0.08, Math.sin(a) * 1.2);
        crack.rotation.y = -a + 0.4;
        add(crack);
      }
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 24, 18),
        new THREE.MeshLambertMaterial({ color: 0xd5d8e0, emissive: 0x88909c, emissiveIntensity: 0.18 })
      );
      moon.position.set(1.6, SURFACE + 8.4, -0.8);
      moon.scale.setScalar(1.35);
      add(moon);
      const crater = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshLambertMaterial({ color: 0x9aa0aa }));
      crater.position.set(1.9, SURFACE + 7.6, -0.15);
      add(crater);
    } else if (name === "Life") {
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(1.6, 20),
        new THREE.MeshBasicMaterial({ color: 0x1c6e88, transparent: true, opacity: 0.85 })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(-1.6, SURFACE + 0.05, 1.1);
      add(pool);
      for (const [x, z, s] of [[-2.2, -1.4, 1], [2.1, 0.4, 0.8], [0.4, -2.2, 1.1], [-0.6, 2.0, 0.7]]) {
        const fern = new THREE.Mesh(new THREE.ConeGeometry(0.45 * s, 1.3 * s, 6), new THREE.MeshLambertMaterial({ color: 0x2f9a48, emissive: 0x145028, emissiveIntensity: 0.2 }));
        fern.position.set(x, SURFACE + 0.65 * s, z);
        add(fern);
      }
      const dino = M.buildMarker({ n: "First dinosaurs" }, color, false, false);
      dino.position.set(1.3, SURFACE, -1.1);
      dino.scale.setScalar(1.8);
      dino.rotation.y = 0.8;
      dino.traverse((o) => {
        o.userData.event = null;
        o.userData.scenery = true;
        if (o.userData.pick) o.visible = false;
      });
      group.add(dino);
    } else if (name === "Hominid Era") {
      for (const [x, z] of [[-2.2, -0.4], [2.0, 1.1]]) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.6, 6), new THREE.MeshLambertMaterial({ color: 0x5a3d28 }));
        trunk.position.set(x, SURFACE + 0.8, z);
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 8), new THREE.MeshLambertMaterial({ color: 0x6a8a32, emissive: 0x24380f, emissiveIntensity: 0.15 }));
        canopy.position.set(x, SURFACE + 1.7, z);
        canopy.scale.y = 0.45;
        add(trunk);
        add(canopy);
      }
      const logs = new THREE.Group();
      const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a22 });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 7), fireMat);
      flame.position.y = SURFACE + 0.7;
      const log = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.16), new THREE.MeshLambertMaterial({ color: 0x4a3424 }));
      log.position.y = SURFACE + 0.2;
      log.rotation.y = 0.6;
      logs.add(flame, log);
      logs.position.set(0.2, 0, 0.4);
      logs.userData.flame = flame;
      group.add(logs);
      group.userData.flame = flame;
    } else if (name === "Early Civilizations") {
      for (const [x, z] of [[-1.6, -1.2], [-0.9, -1.2], [-1.6, -0.5]]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 0.18), new THREE.MeshLambertMaterial({ color: 0xcbb892, emissive: 0x3a3018, emissiveIntensity: 0.08 }));
        p.position.set(x, SURFACE + 0.75, z);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.22), new THREE.MeshLambertMaterial({ color: 0xb6a27e }));
        cap.position.set(x, SURFACE + 1.55, z);
        add(p);
        add(cap);
      }
      const zig = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 1.6), new THREE.MeshLambertMaterial({ color: 0xd2b48a }));
      zig.position.set(1.5, SURFACE + 0.25, -1.2);
      const zig2 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, 1.0), new THREE.MeshLambertMaterial({ color: 0xc4a574 }));
      zig2.position.set(1.5, SURFACE + 0.6, -1.2);
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.15, 4), new THREE.MeshLambertMaterial({ color: 0xe6d3a1, emissive: 0x5a4a28, emissiveIntensity: 0.12 }));
      pyr.position.set(1.2, SURFACE + 0.7, 1.3);
      pyr.rotation.y = Math.PI / 4;
      add(zig);
      add(zig2);
      add(pyr);
      for (let i = 0; i < 10; i++) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 4), new THREE.MeshLambertMaterial({ color: 0xe2c15a, emissive: 0x6a5010, emissiveIntensity: 0.15 }));
        stalk.position.set(-2.2 + (i % 5) * 0.28, SURFACE + 0.35, 1.4 + Math.floor(i / 5) * 0.28);
        add(stalk);
      }
    } else if (name === "Modern") {
      const tex = windowTexture();
      const bmat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffcc88, emissiveMap: tex, emissiveIntensity: 0.85 });
      const specs = [[-1.4, 0.4, 0.7, 2.4], [0.1, -0.2, 0.6, 1.5], [1.1, 0.6, 0.55, 3.1], [-0.2, 1.2, 0.5, 1.8]];
      for (const [x, z, w, h] of specs) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bmat);
        b.position.set(x, SURFACE + h / 2, z);
        add(b);
      }
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.4, 8), new THREE.MeshLambertMaterial({ color: 0x5a534c }));
      stack.position.set(-1.6, SURFACE + 2.2, -1.2);
      add(stack);
      const rocket = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.5, 10), new THREE.MeshLambertMaterial({ color: 0xf4f7fb, emissive: 0x667, emissiveIntensity: 0.2 }));
      rocket.position.set(2.0, SURFACE + 1.1, -1.5);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 10), new THREE.MeshLambertMaterial({ color: 0xe06bc8, emissive: 0xe06bc8, emissiveIntensity: 0.35 }));
      nose.position.set(2.0, SURFACE + 2.05, -1.5);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffb15a }));
      flame.position.set(2.0, SURFACE + 0.2, -1.5);
      flame.rotation.x = Math.PI;
      add(rocket);
      add(nose);
      add(flame);
      group.userData.stack = stack;
      group.userData.flame = flame;
    }
  }

  function createOcean(renderer, islands, coarse) {
    const seg = coarse ? 110 : 200;
    const geo = new THREE.PlaneGeometry(coarse ? 720 : 860, coarse ? 720 : 860, seg, seg);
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
        uIslands: { value: islandUniforms },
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
          vec3 deep = vec3(0.012, 0.04, 0.075);
          vec3 midc = vec3(0.03, 0.16, 0.2);
          vec3 col = mix(deep, midc, fres);
          vec3 R = reflect(-uSun, N);
          float spec = pow(max(dot(R, V), 0.0), 16.0);
          col += spec * vec3(0.42, 0.55, 0.72);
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
            shore += smoothstep(2.4, 0.15, abs(d - uIslands[i].z));
          }
          col = mix(col, vec3(0.78, 0.88, 0.92), clamp(shore, 0.0, 1.0) * 0.55);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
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
      const size = new THREE.Vector2();
      renderer.getDrawingBufferSize(size);
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, virtualCamera);
      renderer.toneMapping = prevTM;
      renderer.setRenderTarget(prevTarget);
      renderer.setViewport(0, 0, size.x, size.y);
      mesh.visible = true;
    }

    return {
      mesh,
      renderReflection,
      update(time, camera) {
        mat.uniforms.uTime.value = time;
        mat.uniforms.uCam.value.copy(camera.position);
      },
      disableReflection() {
        reflectOff = true;
        mat.uniforms.uMix.value = 0;
      },
    };
  }

  function create(scene, renderer, camera, opts) {
    const coarse = !!opts.coarse;
    const DT = window.DeepTime;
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

    const rockMat = rockMaterial();
    const stops = [];
    islands.forEach((isl, eraIndex) => {
      const group = new THREE.Group();
      group.position.set(isl.cx, 0, isl.cz);
      group.name = "island:" + isl.name;
      const rock = new THREE.Mesh(makeRock(isl.rockR, eraIndex * 1.7 + 0.4), rockMat);
      rock.userData.island = isl;
      group.add(rock);
      const topSpec = TOPS[isl.name] || ["#244", 0.05];
      const top = new THREE.Mesh(
        new THREE.CircleGeometry(isl.rockR * 0.9, 48),
        new THREE.MeshLambertMaterial({
          color: new THREE.Color(topSpec[0]),
          emissive: new THREE.Color(topSpec[0]),
          emissiveIntensity: topSpec[1],
        })
      );
      top.rotation.x = -Math.PI / 2;
      top.position.y = SURFACE + 0.02;
      top.userData.island = isl;
      group.add(top);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(isl.rockR * 0.98, 0.22, 8, 48),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(isl.color) })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = SURFACE * 0.62;
      group.add(rim);
      hero(isl.name, group, isl.color);
      const worldPts = [];
      isl.events.forEach((event, i) => {
        const local = isl.local[i];
        const marker = window.ArchipelagoMarkers.buildMarker(event, isl.color, DT.INV.has(event.n), !!DT.VIDEOS[event.n]);
        marker.position.copy(local);
        const ang = Math.atan2(local.x, local.z);
        marker.rotation.y = ang;
        group.add(marker);
        const position = new THREE.Vector3(isl.cx + local.x, SURFACE, isl.cz + local.z);
        const stop = { event, era: isl, position, marker, index: stops.length, eraIndex, localIndex: i };
        marker.userData.stop = stop;
        stops.push(stop);
        worldPts.push(position.clone().setY(SURFACE + 0.16));
      });
      addRibbon(scene, worldPts, isl.color, isl.color, 0.18, flowMats);
      isl.group = group;
      isl.mesh = rock;
      scene.add(group);
    });

    const bridges = [];
    for (let i = 0; i < islands.length - 1; i++) {
      const a = islands[i];
      const b = islands[i + 1];
      const dir = new THREE.Vector3(b.cx - a.cx, 0, b.cz - a.cz);
      const len = dir.length() || 1;
      dir.multiplyScalar(1 / len);
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(Math.min(18, len * 0.08));
      const start = new THREE.Vector3(a.cx, SURFACE, a.cz).add(dir.clone().multiplyScalar(a.walk - 2));
      const end = new THREE.Vector3(b.cx, SURFACE, b.cz).add(dir.clone().multiplyScalar(-(b.walk - 2)));
      const mid = start.clone().lerp(end, 0.5);
      mid.y = SURFACE + Math.min(4.5, len * 0.045);
      mid.add(side);
      const c1 = start.clone().lerp(mid, 0.45);
      c1.y = SURFACE + Math.min(2.2, len * 0.02);
      const c2 = end.clone().lerp(mid, 0.45);
      c2.y = c1.y;
      const curve = new THREE.CatmullRomCurve3([start, c1, mid, c2, end]);
      const samples = curve.getPoints(48);
      bridges.push({ from: a, to: b, samples, curve });
      const glowPts = samples.map((p) => p.clone().setY(p.y + 0.2));
      addRibbon(scene, glowPts, a.color, b.color, 0.72, flowMats);
      addRibbon(scene, glowPts, a.color, b.color, 0.26, flowMats);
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
    scene.add(stars);

    const center = new THREE.Vector3();
    islands.forEach((isl) => center.add(new THREE.Vector3(isl.cx, 0, isl.cz)));
    center.multiplyScalar(1 / islands.length);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      const dist = scale * 1.15 + 30;
      const islet = new THREE.Mesh(makeRock(7 + i * 2, i + 2), rockMat);
      islet.position.set(center.x + Math.cos(a) * dist, -1.5, center.z + Math.sin(a) * dist);
      islet.scale.y = 0.7;
      scene.add(islet);
    }

    const traveler = new THREE.Group();
    traveler.name = "traveler";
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
    traveler.position.copy(stops[0].position);
    traveler.visible = false;
    scene.add(traveler);

    const puffs = [];
    const puffMat = new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false, opacity: 0.45 });
    const modern = islands.find((i) => i.name === "Modern");
    if (modern) {
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Sprite(puffMat.clone());
        s.position.set(modern.cx - 1.6, SURFACE + 2.8 + i * 0.4, modern.cz - 1.2);
        s.scale.setScalar(0.8 + i * 0.25);
        s.userData.base = s.position.y;
        s.userData.seed = i;
        scene.add(s);
        puffs.push(s);
      }
    }

    const halfWidth = 2.9;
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
    function islandAt(x, z) {
      let best = null;
      for (const isl of islands) {
        const dx = x - isl.cx;
        const dz = z - isl.cz;
        const d2 = dx * dx + dz * dz;
        if (d2 <= isl.walk * isl.walk && (!best || d2 < best.d2)) best = { isl, d2 };
      }
      return best && best.isl;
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
    function bridgeAt(x, z) {
      let best = null;
      for (const bridge of bridges) {
        const c = closestOnPolyline(x, z, bridge.samples);
        if (!best || c.d2 < best.d2) best = c;
      }
      if (!best || best.d2 > (halfWidth + 0.8) * (halfWidth + 0.8)) return null;
      const d = Math.sqrt(best.d2);
      if (d > halfWidth) {
        const k = halfWidth / d;
        return { x: best.x + (x - best.x) * k, z: best.z + (z - best.z) * k, y: best.y };
      }
      return { x, y: best.y, z };
    }
    function constrain(desired) {
      const onIsland = islandAt(desired.x, desired.z);
      if (onIsland) return { x: desired.x, y: SURFACE, z: desired.z, island: onIsland };
      const onBridge = bridgeAt(desired.x, desired.z);
      if (onBridge) return { x: onBridge.x, y: onBridge.y, z: onBridge.z, bridge: true };
      const home = nearestIsland(desired.x, desired.z);
      const dx = desired.x - home.cx;
      const dz = desired.z - home.cz;
      const d = Math.hypot(dx, dz) || 1;
      const r = home.walk;
      return { x: home.cx + (dx / d) * r, y: SURFACE, z: home.cz + (dz / d) * r, island: home };
    }

    const box = new THREE.Box3();
    islands.forEach((isl) => {
      box.expandByPoint(new THREE.Vector3(isl.cx - isl.rockR, 0, isl.cz - isl.rockR));
      box.expandByPoint(new THREE.Vector3(isl.cx + isl.rockR, SURFACE + 8, isl.cz + isl.rockR));
    });
    const overviewCenter = box.getCenter(new THREE.Vector3());
    overviewCenter.y = 4;
    const size = box.getSize(new THREE.Vector3());

    scene.background = new THREE.Color(0x03050d);
    scene.fog = new THREE.Fog(0x03050d, Math.max(size.x, size.z) * 0.85, Math.max(size.x, size.z) * 2.4);
    scene.add(new THREE.HemisphereLight(0xb7c4ee, 0x2a2118, 0.55));
    const key = new THREE.DirectionalLight(0xe4e9ff, 1.55);
    key.position.set(-80, 140, 60);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xc47a4a, 0.28);
    fill.position.set(70, 40, -50);
    scene.add(fill);

    let reflectFailed = false;
    return {
      SURFACE,
      islands,
      stops,
      bridges,
      traveler,
      ocean,
      overviewCenter,
      overviewSize: size,
      stars,
      constrain,
      islandAt,
      frameDistance(camera) {
        const fov = (camera.fov * Math.PI) / 180;
        const halfH = Math.tan(fov / 2);
        const halfW = halfH * Math.max(camera.aspect, 0.6);
        const distW = (size.x * 0.58) / halfW;
        const distD = (size.z * 0.58) / halfH;
        return Math.max(distW, distD, 90) * 1.02;
      },
      update(time, camera, dt) {
        for (const mat of flowMats) mat.uniforms.uTime.value = time;
        ocean.update(time, camera);
        if (traveler.visible) {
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
        for (const puff of puffs) {
          const t = (time * 0.35 + puff.userData.seed * 0.37) % 1;
          puff.position.y = puff.userData.base + t * 2.4;
          puff.material.opacity = 0.4 * (1 - t);
          puff.scale.setScalar(0.7 + t * 1.4);
        }
        const tmp = new THREE.Vector3();
        for (const stop of stops) {
          const beacon = stop.marker.userData.beacon;
          if (!beacon) continue;
          beacon.getWorldPosition(tmp);
          const dist = camera.position.distanceTo(tmp);
          const s = THREE.MathUtils.clamp(dist * 0.042, 1.2, 8);
          beacon.scale.set(s, s, 1);
          beacon.position.y = 4.25 + Math.sin(time * 2 + stop.index) * 0.12;
        }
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

  window.ArchipelagoWorld = { create, SURFACE };
})();
