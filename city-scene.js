import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { gsap } from 'gsap';

export const USER = 'Mac254';
const API = `https://github-contributions-api.jogruber.de/v4/${USER}`;
const GAP = 1.25;
const MAX_H = 14;
const AVE = 3.4;
const SPLIT = 4;
export const ORANGE = '#F45828';
const C = c => new THREE.Color(c);
const palette = ['#2a2a2e', '#5a2a1a', '#9a3c1c', '#d24a20', ORANGE].map(C);
const highlight = C('#FDE7DF');
const SKY = {
  day:   { bg: C('#F7F5F2'), ground: C('#E9E6E2'), plate: C('#D6D1CB'), road: C('#3F3F46'), hemi: 2.1, sun: 3.2, sunColor: C('#FFF4EC'), rim: 0.25, bloom: 0.12, exposure: 1.15, label: C('#3F3F46'), car: C('#3F3F46'), orb: new THREE.Vector3(-20, 62, -80) },
  night: { bg: C('#0A0A0A'), ground: C('#0E0E0F'), plate: C('#161617'), road: C('#111112'), hemi: 0.35, sun: 0.45, sunColor: C('#FFD2C0'), rim: 0.9, bloom: 0.6, exposure: 1.05, label: C('#A1A1AA'), car: C('#FFFFFF'), orb: new THREE.Vector3(34, 16, -70) },
};

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function createCity({ mount = document.body, interactive = true, sky: startSky = 1, onHover, onPick, onStats, onRisen } = {}) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  mount.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = SKY.night.bg.clone();
  scene.fog = new THREE.Fog(SKY.night.bg.clone(), 110, 230);

  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 600);
  camera.position.set(0, 150, 0.01);
  const look = new THREE.Vector3();
  let controls = null;
  if (interactive) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 8;
    controls.maxDistance = 170;
    controls.autoRotateSpeed = 0.5;
  }
  const target = controls ? controls.target : look;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.8);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const hemi = new THREE.HemisphereLight('#ffffff', '#0A0A0A', 0.35);
  const sun = new THREE.DirectionalLight('#ffffff', 0.45);
  sun.position.set(-30, 60, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 26, bottom: -26, near: 1, far: 160 });
  const rim = new THREE.DirectionalLight(ORANGE, 0.9);
  rim.position.set(40, 20, -30);
  scene.add(hemi, sun, rim);

  const world = new THREE.Mesh(new THREE.CircleGeometry(260, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SKY.night.ground, roughness: 1 }));
  world.position.y = -0.62;
  world.receiveShadow = true;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: SKY.night.plate, roughness: 0.85 }));
  plate.receiveShadow = true;
  scene.add(world, plate);

  const glowMap = glowTexture();
  const orb = new THREE.Mesh(new THREE.SphereGeometry(7, 48, 48), new THREE.MeshBasicMaterial({ color: C(ORANGE).multiplyScalar(1.6), fog: false }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: ORANGE, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.setScalar(46);
  orb.add(halo);
  scene.add(orb);

  const stars = (() => {
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const t = Math.random() * Math.PI * 2, p = Math.acos(Math.random() * 0.92), r = 240;
      pos.set([r * Math.sin(p) * Math.cos(t), r * Math.cos(p) + 10, r * Math.sin(p) * Math.sin(t)], i * 3);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: '#FDE7DF', size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
  })();
  scene.add(stars);

  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, transparent: true, opacity: 0.9 });
  const puff = new THREE.IcosahedronGeometry(1, 1);
  for (let c = 0; c < 7; c++) {
    const cloud = new THREE.Group();
    const n = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const r = 1.6 + Math.random() * 1.6;
      m.scale.set(r * 1.3, r * 0.8, r);
      m.position.set(i * 2.2 - n, Math.random() * 1.2, Math.random() * 2 - 1);
      cloud.add(m);
    }
    cloud.position.set(-110 + Math.random() * 220, 30 + Math.random() * 12, -95 + Math.random() * 55);
    clouds.add(cloud);
    gsap.to(cloud.position, { x: '+=220', duration: 120 + Math.random() * 80, ease: 'none', repeat: -1, modifiers: { x: gsap.utils.unitize(x => gsap.utils.wrap(-120, 120, parseFloat(x))) } });
    gsap.to(cloud.position, { y: '+=1.5', duration: 4 + Math.random() * 3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }
  scene.add(clouds);

  const uniforms = { uTime: { value: 0 }, uNight: { value: 1 } };
  const geometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vObjN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 cityPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cityPos = instanceMatrix * cityPos;
        #endif
        vWPos = (modelMatrix * cityPos).xyz;
        vObjN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vObjN;\nuniform float uTime;\nuniform float uNight;\nfloat cityHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float side = 1.0 - step(0.5, abs(vObjN.y));
        float roof = step(0.5, vObjN.y);
        float across = abs(vObjN.x) > 0.5 ? vWPos.z : vWPos.x;
        vec2 cell = vec2(across * 3.4, vWPos.y * 2.6);
        vec2 f = fract(cell);
        vec2 px = max(fwidth(cell), vec2(1e-4));
        vec2 edgeLo = smoothstep(vec2(0.2, 0.26) - px, vec2(0.2, 0.26) + px, f);
        vec2 edgeHi = 1.0 - smoothstep(vec2(0.8) - px, vec2(0.8) + px, f);
        float pane = edgeLo.x * edgeLo.y * edgeHi.x * edgeHi.y;
        float near = 1.0 - smoothstep(0.03, 0.09, max(px.x, px.y));
        float mullion = smoothstep(0.035 - px.x, 0.035 + px.x, abs(f.x - 0.5));
        float transom = smoothstep(0.03 - px.y, 0.03 + px.y, abs(f.y - 0.62));
        pane *= mix(1.0, mullion * transom, near);
        float sill = near * (smoothstep(0.2 - px.y, 0.2, f.y) - smoothstep(0.26, 0.26 + px.y, f.y)) * edgeLo.x * edgeHi.x;
        pane = mix(0.25, pane, 1.0 - smoothstep(0.35, 0.8, max(px.x, px.y)));
        float glass = side * pane * step(0.3, vWPos.y);
        vec2 winId = floor(cell) + floor(vWPos.xz / 1.25) * 17.0;
        vec3 tint = vec3(1.0);
        #ifdef USE_COLOR
          tint = vColor.rgb;
        #endif
        diffuseColor.rgb *= mix(1.0, 0.62, side);
        diffuseColor.rgb += side * sill * 0.12;
        vec3 glassBase = mix(vec3(0.035, 0.04, 0.05), tint * 0.22, 0.35) * (0.8 + 0.4 * cityHash(winId * 3.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, glassBase, glass);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.08, glass);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float lum = dot(tint, vec3(0.3, 0.59, 0.11));
        float on = step(cityHash(winId + floor(uTime * 0.08 + cityHash(winId) * 9.0)), 0.18 + lum * 1.3);
        vec3 glow = mix(vec3(1.0, 0.52, 0.25), vec3(1.0, 0.88, 0.78), cityHash(winId * 1.7));
        float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
        vec3 skyTone = mix(vec3(0.62, 0.66, 0.72), vec3(0.08, 0.08, 0.1), uNight);
        float streak = 0.55 + 0.45 * sin(vWPos.y * 0.9 + across * 2.3);
        totalEmissiveRadiance += glass * skyTone * (0.06 + 0.5 * fres) * streak * (1.0 - 0.7 * uNight);
        totalEmissiveRadiance += glass * on * glow * mix(0.06, 1.05, uNight);
        totalEmissiveRadiance += roof * tint * 0.35 * uNight;`);
  };

  const dynamic = new THREE.Group();
  scene.add(dynamic);
  const state = { days: [], targets: [], bestIndex: -1, top: [], stats: null, risen: false };
  let city = null, anim = [], hovered = -1, beacon = null, cars = null, ring = null, sparks = null, tourTl = null, fireworkCall = null;
  const dummy = new THREE.Object3D();
  const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
  const labelMats = [];
  const sky = { k: startSky };

  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function textPlane(text, size, letter = 6) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const font = `${size}px Anton, Impact, sans-serif`;
    g.font = font;
    c.width = Math.ceil(g.measureText(text).width + text.length * letter + 16);
    c.height = Math.ceil(size * 1.35);
    g.font = font;
    g.letterSpacing = `${letter}px`;
    g.fillStyle = '#ffffff';
    g.textBaseline = 'middle';
    g.fillText(text, 8, c.height / 2);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { tex, aspect: c.width / c.height };
  }

  function computeStats(list) {
    let best = { count: 0 }, run = 0, longest = 0, total = 0;
    for (const d of list) {
      total += d.count;
      if (d.count > best.count) best = d;
      run = d.count > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    return { total, best: best.count, bestDate: best.date, streak: longest };
  }

  function clearDynamic() {
    dynamic.traverse(o => { o.geometry?.dispose(); if (o.material) [o.material].flat().forEach(m => { if (m.map && m.map !== glowMap) m.map.dispose(); m.dispose(); }); });
    dynamic.clear();
    labelMats.length = 0;
    sparks = null;
  }

  function build(list) {
    if (city) { scene.remove(city); city.dispose(); }
    clearDynamic();
    const first = new Date(list[0].date + 'T00:00:00Z').getUTCDay();
    const days = list.map((d, i) => ({ ...d, week: Math.floor((i + first) / 7), day: (i + first) % 7 }));
    const weeks = days[days.length - 1].week + 1;
    const max = Math.max(1, ...days.map(d => d.count));
    const ox = (weeks - 1) * GAP / 2, oz = (6 * GAP + AVE) / 2;
    const W = weeks * GAP + 3, D = 7 * GAP + 3 + AVE;
    const aveZ = ((SPLIT - 1) * GAP + SPLIT * GAP + AVE) / 2 - oz;

    city = new THREE.InstancedMesh(geometry, material, days.length);
    city.castShadow = city.receiveShadow = true;
    let bestIndex = 0;
    const targets = days.map((d, i) => {
      if (d.count > days[bestIndex].count) bestIndex = i;
      const h = d.count ? 0.6 + MAX_H * Math.sqrt(d.count / max) : 0.18;
      city.setColorAt(i, palette[d.level]);
      return { x: d.week * GAP - ox, z: d.day * GAP + (d.day >= SPLIT ? AVE : 0) - oz, h };
    });
    Object.assign(state, {
      days, targets, bestIndex, risen: false,
      top: days.map((_, i) => i).sort((a, b) => days[b].count - days[a].count).slice(0, 3),
      stats: computeStats(days),
      size: { w: W, d: D },
      avenue: { z: aveZ, w: W },
    });
    anim = targets.map(() => ({ p: 0, bump: 1 }));
    scene.add(city);
    plate.scale.set(W, 0.6, D);
    plate.position.y = -0.3;
    buildRoads(W, D, aveZ);
    buildMonths(ox, D);
    buildBeacon();
    buildSparks();
    hovered = -1;
    applySky(sky.k);
    onStats?.(state.stats);
  }

  function rise() {
    return new Promise(resolve => {
      if (!anim.length || !beacon) return resolve();
      const b = state.targets[state.bestIndex];
      gsap.to(anim, {
        p: 1,
        duration: 1.2,
        ease: 'back.out(1.7)',
        stagger: i => Math.hypot(state.targets[i].x - b.x, (state.targets[i].z - b.z) * 1.6) * 0.03,
        onComplete: () => {
          state.risen = true;
          beacon.visible = true;
          gsap.fromTo(beacon.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.9, ease: 'elastic.out(1, 0.45)' });
          fireworks();
          onRisen?.();
          resolve();
        },
      });
    });
  }

  function sink() {
    return new Promise(resolve => {
      if (!anim.length) return resolve();
      gsap.killTweensOf(anim);
      if (beacon) beacon.visible = false;
      gsap.to(anim, { p: 0, duration: 0.45, ease: 'power2.in', stagger: { amount: 0.35, from: 'random' }, onComplete: resolve });
    });
  }

  function buildRoads(W, D, aveZ) {
    const pad = 2.6;
    const rw = W + pad * 2, rd = D + pad * 2;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(rw + 2.4, rd + 2.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SKY.night.road, roughness: 0.95 }));
    road.userData.road = true;
    road.position.y = -0.6;
    road.receiveShadow = true;
    dynamic.add(road);
    const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.08).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(ORANGE).multiplyScalar(1.4) }), 400);
    let n = 0;
    const addDash = (x, z, rot) => { dummy.position.set(x, -0.58, z); dummy.rotation.set(0, rot, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); dash.setMatrixAt(n++, dummy.matrix); };
    for (let x = -rw / 2; x <= rw / 2 && n < 396; x += 2) { addDash(x, -rd / 2, 0); addDash(x, rd / 2, 0); }
    for (let z = -rd / 2 + 2; z < rd / 2 && n < 398; z += 2) { addDash(-rw / 2, z, Math.PI / 2); addDash(rw / 2, z, Math.PI / 2); }
    for (let x = -W / 2 + 0.6; x <= W / 2 && n < 400; x += 2) { dummy.position.set(x, 0.012, aveZ); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); dash.setMatrixAt(n++, dummy.matrix); }
    dash.count = n;
    dynamic.add(dash);

    const avenue = new THREE.Mesh(new THREE.PlaneGeometry(W, AVE - 0.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: SKY.night.road, roughness: 0.9 }));
    avenue.userData.road = true;
    avenue.position.set(0, 0.006, aveZ);
    avenue.receiveShadow = true;
    dynamic.add(avenue);

    const lampCount = Math.floor(W / 3.2) * 2;
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.035, 1.1, 6).translate(0, 0.55, 0), new THREE.MeshStandardMaterial({ color: '#3F3F46', roughness: 0.6 }), lampCount);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshBasicMaterial({ color: C('#FFD2B0').multiplyScalar(2.2) }), lampCount);
    let m = 0;
    for (let x = -W / 2 + 1.6; x < W / 2 && m < lampCount; x += 3.2) {
      for (const sideZ of [-1, 1]) {
        dummy.position.set(x + (sideZ > 0 ? 1.6 : 0), 0, aveZ + sideZ * (AVE / 2 - 0.15));
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        poles.setMatrixAt(m, dummy.matrix);
        dummy.position.y = 1.12;
        dummy.updateMatrix();
        heads.setMatrixAt(m++, dummy.matrix);
      }
    }
    poles.count = heads.count = m;
    heads.userData.lamps = true;
    dynamic.add(poles, heads);
    ring = { w: rw, d: rd };

    const ringCount = 46, count = ringCount + 18;
    cars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.16, 0.22), new THREE.MeshBasicMaterial({ color: '#ffffff' }), count);
    cars.userData.lanes = Array.from({ length: count }, (_, i) => ({ t: Math.random(), speed: (0.012 + Math.random() * 0.01) * (i % 2 ? 1 : -1) * (i < ringCount ? 1 : 2.4), lane: i % 2 ? 0.45 : -0.45, ave: i >= ringCount }));
    cars.userData.avenue = { z: aveZ, w: W };
    cars.userData.colors = cars.userData.lanes.map(l => C(l.speed > 0 ? '#FFF4EC' : ORANGE).multiplyScalar(l.speed > 0 ? 1.15 : 1.3));
    cars.userData.colors.forEach((c, i) => cars.setColorAt(i, c));
    dynamic.add(cars);
  }

  function ringPoint(t, lane) {
    const { w, d } = ring, L = 2 * (w + d);
    let s = ((t % 1) + 1) % 1 * L;
    if (s < w) return [-w / 2 + s, -d / 2 - lane, 0];
    s -= w; if (s < d) return [w / 2 + lane, -d / 2 + s, Math.PI / 2];
    s -= d; if (s < w) return [w / 2 - s, d / 2 + lane, 0];
    s -= w; return [-w / 2 - lane, d / 2 - s, Math.PI / 2];
  }

  function moveCars(dt) {
    if (!cars) return;
    cars.userData.lanes.forEach((l, i) => {
      if (!reduceMotion) l.t += l.speed * dt * 1.6;
      const { z: az, w: aw } = cars.userData.avenue;
      const [x, z, r] = l.ave ? [(((l.t % 1) + 1) % 1 - 0.5) * aw, az + l.lane, 0] : ringPoint(l.t, l.lane);
      dummy.position.set(x, l.ave ? 0.09 : -0.47, z);
      dummy.rotation.set(0, r, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cars.setMatrixAt(i, dummy.matrix);
    });
    cars.instanceMatrix.needsUpdate = true;
  }

  function buildMonths(ox, D) {
    let last = -1;
    const { days } = state;
    days.forEach(d => {
      const m = new Date(d.date + 'T00:00:00Z').getUTCMonth();
      if (m === last) return;
      last = m;
      if (d.week > days[days.length - 1].week - 1) return;
      const { tex, aspect } = textPlane(monthFmt.format(new Date(d.date + 'T00:00:00Z')).toUpperCase(), 64);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: SKY.night.label, depthWrite: false, opacity: 0 });
      labelMats.push(mat);
      const h = 1.1;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h).rotateX(-Math.PI / 2), mat);
      mesh.position.set(d.week * GAP - ox + h * aspect / 2 - 0.5, -0.29, D / 2 - 0.9);
      dynamic.add(mesh);
    });
    gsap.to(labelMats, { opacity: 1, duration: 0.6, stagger: 0.08, delay: 0.6 });
  }

  function buildBeacon() {
    const t = state.targets[state.bestIndex];
    beacon = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.35, 40, 16, 1, true).translate(0, 20, 0), new THREE.MeshBasicMaterial({ color: ORANGE, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), new THREE.MeshBasicMaterial({ color: C(ORANGE).multiplyScalar(3) }));
    const light = new THREE.PointLight(ORANGE, 30, 18, 1.6);
    const { tex, aspect } = textPlane(`BEST DAY · ${state.days[state.bestIndex].count.toLocaleString()}`, 64, 4);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ffffff', transparent: true, depthWrite: false }));
    tag.scale.set(1.3 * aspect, 1.3, 1);
    tag.position.y = 2.2;
    beacon.add(beam, lamp, light, tag);
    beacon.userData = { beam, lamp, light, tag };
    beacon.position.set(t.x, t.h + 0.35, t.z);
    beacon.visible = false;
    dynamic.add(beacon);
    if (!reduceMotion) {
      gsap.to(light, { intensity: 42, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to(lamp.scale, { x: 1.25, y: 1.25, z: 1.25, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      gsap.to(tag.position, { y: 2.6, duration: 1.8, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }
  }

  function buildSparks() {
    const pool = state.days.flatMap((d, i) => Array(d.level).fill(i));
    if (!pool.length) return;
    const n = 260;
    const items = Array.from({ length: n }, () => ({ i: pool[Math.floor(Math.random() * pool.length)], y: Math.random() * 5, speed: 0.8 + Math.random() * 1.6, dx: (Math.random() - 0.5) * 0.7, dz: (Math.random() - 0.5) * 0.7 }));
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    sparks = new THREE.Points(g, new THREE.PointsMaterial({ map: glowMap, color: '#FF9A6A', size: 0.35, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    sparks.userData = { items, pool };
    dynamic.add(sparks);
  }

  function moveSparks(dt) {
    if (!sparks || !state.risen || reduceMotion) return;
    const { items, pool } = sparks.userData, a = sparks.geometry.attributes.position;
    items.forEach((s, k) => {
      s.y += s.speed * dt;
      if (s.y > 5) { s.y = 0; s.i = pool[Math.floor(Math.random() * pool.length)]; }
      const t = state.targets[s.i];
      a.setXYZ(k, t.x + s.dx, t.h * anim[s.i].p + 0.2 + s.y, t.z + s.dz);
    });
    a.needsUpdate = true;
  }

  const fwCount = 240;
  const fireworkPoints = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fwCount * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(fwCount * 3), 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: glowMap, size: 0.7, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    p.visible = false;
    p.userData.vel = Array.from({ length: fwCount }, () => new THREE.Vector3());
    scene.add(p);
    return p;
  })();

  function burst(index = state.bestIndex) {
    if (index < 0 || reduceMotion) return;
    const t = state.targets[index];
    const origin = new THREE.Vector3(t.x + (Math.random() - 0.5) * 8, t.h + 9 + Math.random() * 5, t.z + (Math.random() - 0.5) * 4);
    const { vel } = fireworkPoints.userData, pos = fireworkPoints.geometry.attributes.position, col = fireworkPoints.geometry.attributes.color;
    const tints = [C(ORANGE), C('#FDE7DF'), C('#FFB38F')];
    vel.forEach((v, k) => {
      v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 3);
      const c = tints[k % 3].clone().multiplyScalar(2.2);
      col.setXYZ(k, c.r, c.g, c.b);
    });
    col.needsUpdate = true;
    fireworkPoints.visible = true;
    const s = { t: 0 };
    gsap.to(s, {
      t: 1,
      duration: 2.4,
      ease: 'none',
      onUpdate: () => {
        const e = 1 - Math.pow(1 - s.t, 3);
        vel.forEach((v, k) => pos.setXYZ(k, origin.x + v.x * e, origin.y + v.y * e - 3 * s.t * s.t, origin.z + v.z * e));
        pos.needsUpdate = true;
        fireworkPoints.material.opacity = 1 - s.t * s.t;
      },
      onComplete: () => { fireworkPoints.visible = false; },
    });
  }

  function fireworks() {
    if (reduceMotion) return;
    fireworkCall?.kill();
    burst();
    gsap.delayedCall(0.45, burst);
    fireworkCall = gsap.delayedCall(7 + Math.random() * 4, fireworks);
  }

  function place() {
    if (!city) return;
    state.targets.forEach((t, i) => {
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.92, Math.max(0.001, t.h * anim[i].p * anim[i].bump), 0.92);
      dummy.updateMatrix();
      city.setMatrixAt(i, dummy.matrix);
    });
    city.instanceMatrix.needsUpdate = true;
    city.computeBoundingSphere();
    if (beacon) {
      const t = state.targets[state.bestIndex], a = anim[state.bestIndex];
      beacon.position.y = t.h * a.p * a.bump + 0.35;
    }
  }

  function paint(i, color) {
    city.setColorAt(i, color);
    city.instanceColor.needsUpdate = true;
  }

  async function load(year = 'last') {
    stopTour();
    fireworkCall?.kill();
    const [res] = await Promise.all([fetch(`${API}?y=${year}`), document.fonts.load('64px Anton').catch(() => {}), sink()]);
    if (!res.ok) throw new Error(String(res.status));
    const json = await res.json();
    const today = new Date().toISOString().slice(0, 10);
    const list = json.contributions.filter(d => d.date <= today);
    if (!list.length) throw new Error('empty');
    build(list);
    return state;
  }

  function fly(pos, to, duration = 1.8, ease = 'power3.inOut') {
    if (controls) controls.autoRotate = false;
    gsap.to(camera.position, { ...pos, duration, ease, overwrite: true });
    return gsap.to(target, { ...to, duration, ease, overwrite: true });
  }

  function bounce(i, amount = 1.2) {
    if (!anim[i]) return;
    gsap.fromTo(anim[i], { bump: amount }, { bump: 1, duration: 1, ease: 'elastic.out(1, 0.3)', overwrite: 'auto' });
  }

  function view(i, angle = -0.6, radius = 17) {
    const t = state.targets[i];
    return { pos: { x: t.x + Math.sin(angle) * radius, y: t.h + 7, z: t.z + Math.cos(angle) * radius }, target: { x: t.x, y: t.h * 0.7, z: t.z } };
  }

  function stopTour() {
    if (!tourTl) return;
    tourTl.kill();
    tourTl = null;
    tourStop?.(null);
  }
  let tourStop = null;

  function tour(onStop, home) {
    if (!state.risen) return;
    stopTour();
    if (controls) controls.autoRotate = false;
    tourStop = onStop;
    const tl = gsap.timeline({ onComplete: () => { tourTl = null; onStop?.(null); if (home) fly(home.pos, home.target, 2.2); } });
    state.top.forEach((i, n) => {
      const v = view(i, -0.9 + n * 1.15);
      tl.to(camera.position, { ...v.pos, duration: 2.2, ease: 'power2.inOut' }, n ? '+=2' : 0)
        .to(target, { ...v.target, duration: 2.2, ease: 'power2.inOut' }, '<')
        .call(() => { onStop?.(i, n + 1); bounce(i, 1.3); if (i === state.bestIndex) burst(); });
    });
    tl.to({}, { duration: 2.2 });
    tourTl = tl;
    return tl;
  }

  const tmp = new THREE.Color();
  const arc = new THREE.Vector3();
  function applySky(k) {
    sky.k = k;
    const d = SKY.day, n = SKY.night, lerp = (a, b) => a + (b - a) * k;
    scene.background.copy(d.bg).lerp(n.bg, k);
    scene.fog.color.copy(scene.background);
    world.material.color.copy(d.ground).lerp(n.ground, k);
    plate.material.color.copy(d.plate).lerp(n.plate, k);
    hemi.intensity = lerp(d.hemi, n.hemi);
    sun.intensity = lerp(d.sun, n.sun);
    sun.color.copy(d.sunColor).lerp(n.sunColor, k);
    rim.intensity = lerp(d.rim, n.rim);
    bloom.strength = lerp(d.bloom, n.bloom);
    renderer.toneMappingExposure = lerp(d.exposure, n.exposure);
    stars.material.opacity = k;
    stars.visible = k > 0.01;
    cloudMat.opacity = (1 - k) * 0.9;
    clouds.visible = k < 0.99;
    uniforms.uNight.value = k;
    arc.copy(d.orb).lerp(n.orb, k);
    arc.y += Math.sin(Math.PI * k) * 18;
    orb.position.copy(arc);
    orb.material.color.set(ORANGE).multiplyScalar(lerp(1.0, 1.6));
    halo.material.opacity = lerp(0.3, 0.55);
    dynamic.children.forEach(o => {
      if (o.userData.road) o.material.color.copy(d.road).lerp(n.road, k);
      if (o.userData.lamps) o.material.color.set('#FFD2B0').multiplyScalar(0.9 + 1.5 * k);
    });
    labelMats.forEach(m => m.color.copy(d.label).lerp(n.label, k));
    if (cars) {
      cars.userData.colors.forEach((c, i) => cars.setColorAt(i, tmp.copy(d.car).lerp(c, k)));
      cars.instanceColor.needsUpdate = true;
    }
    if (sparks) sparks.material.opacity = 0.2 + 0.6 * k;
    if (beacon) {
      beacon.userData.beam.material.opacity = lerp(0.12, 0.35);
      beacon.userData.tag.material.color.copy(d.label).lerp(C('#FFFFFF'), k);
    }
  }

  function setSky(k, duration = 2) {
    return gsap.to(sky, { k, duration, ease: 'power2.inOut', overwrite: true, onUpdate: () => applySky(sky.k) });
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerPos = null, downAt = null;
  if (interactive) {
    const el = renderer.domElement;
    el.addEventListener('pointermove', e => {
      pointerPos = { x: e.clientX, y: e.clientY };
      pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    });
    el.addEventListener('pointerleave', () => { pointerPos = null; });
    el.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', e => {
      if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
      pointer.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      pointerPos = { x: e.clientX, y: e.clientY };
      const i = pick();
      if (i >= 0) onPick?.(state.days[i]);
    });
    controls.addEventListener('start', () => {
      controls.autoRotate = false;
      stopTour();
      gsap.killTweensOf([camera.position, controls.target]);
    });
  }

  function pick() {
    if (!city || !pointerPos) return -1;
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(city)[0];
    return hit ? hit.instanceId : -1;
  }

  function hover() {
    const i = pick();
    if (i === hovered) {
      if (i >= 0) onHover?.(state.days[i], pointerPos, false);
      return;
    }
    if (hovered >= 0) paint(hovered, palette[state.days[hovered].level]);
    hovered = i;
    renderer.domElement.style.cursor = i >= 0 ? 'pointer' : 'grab';
    if (i < 0) { onHover?.(null); return; }
    paint(i, highlight);
    if (state.risen) bounce(i, 1.12);
    onHover?.(state.days[i], pointerPos, true);
  }

  let prev = performance.now();
  renderer.setAnimationLoop(t => {
    const dt = Math.min(0.05, (t - prev) / 1000);
    prev = t;
    uniforms.uTime.value = t / 1000;
    if (city) {
      place();
      if (interactive) hover();
      moveCars(dt);
      moveSparks(dt);
    }
    if (controls) controls.update();
    else camera.lookAt(look);
    composer.render();
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });

  applySky(sky.k);

  return { camera, controls, target, state, sky, load, rise, sink, fly, tour, stopTour, bounce, burst, view, applySky, setSky, canvas: renderer.domElement, reduceMotion };
}
