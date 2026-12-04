// The 3D world: one stage that every slide re-arranges, plus a "levels"
// pyramid for the solutions and an arena where live votes land as figures.

import * as THREE from '../vendor/three.module.js';
import { Character } from './character.js';
import { POLLS } from '../shared/polls.js';

export const TEAL = '#2ec4b6';
export const GOLD = '#fec50c';
const GREY = '#5d6476';
const MUTED = '#7d8aa8';
const BULLY = '#d64563';
const GUARD = '#33416e';
const PALETTE = ['#8fb3ff', '#c4b5fd', '#f9a8d4', '#86efac', '#fdba74', '#93c5fd', '#a5f3fc', '#fcd34d', '#d8b4fe', '#99f6e4'];

const PYRAMID = new THREE.Vector3(34, 0, 0);
const ARENA = new THREE.Vector3(-34, 0, 0);

const ease = (k) => 1 - Math.exp(-k);

function phoneTexture(lines) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 448;
  const g = c.getContext('2d');
  const r = 36;
  g.fillStyle = '#0e1324';
  g.beginPath(); g.roundRect(0, 0, 256, 448, r); g.fill();
  g.fillStyle = '#1b2442';
  g.beginPath(); g.roundRect(12, 12, 232, 424, r - 10); g.fill();
  let y = 60;
  g.font = '600 26px Inter, Arial, sans-serif';
  for (const [i, text] of lines.entries()) {
    const w = Math.min(200, g.measureText(text).width + 36);
    const x = i % 2 ? 232 - w : 24;
    g.fillStyle = i % 2 ? '#d64563' : '#36406a';
    g.beginPath(); g.roundRect(x, y, w, 52, 20); g.fill();
    g.fillStyle = '#ffffff';
    g.fillText(text, x + 18, y + 35);
    y += 72;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function windowsTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#18213f';
  g.fillRect(0, 0, 128, 256);
  for (let y = 12; y < 250; y += 20) {
    for (let x = 10; x < 120; x += 18) {
      const lit = Math.random() < 0.45;
      g.fillStyle = lit ? (Math.random() < 0.2 ? '#fec50c' : '#ffe9a8') : '#0f1630';
      g.fillRect(x, y, 10, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.5;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0a0f1f');
    this.scene.fog = new THREE.FogExp2('#0a0f1f', 0.022);

    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
    this.camera.position.set(0, 16, 34);
    this.camPos = new THREE.Vector3(0, 3.4, 12);
    this.camLook = new THREE.Vector3(0, 1.2, 0);
    this.lookNow = new THREE.Vector3(0, 1, 0);
    this.offset = 0; // horizontal frame shift so the subject sits right of the text panel
    this.offsetTarget = 0;
    this.orbit = 0;

    this.#lights();
    this.#ground();
    this.#campus();
    this.#props();
    this.#pyramid();
    this.#arena();
    this.#cast();
    this.#dust();

    this.labels = []; // { el, pos: Vector3, visible }
    this.resize();
  }

  // ---------- construction ----------

  #lights() {
    this.scene.add(new THREE.HemisphereLight('#b9ccff', '#1a2140', 1.5));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -12;
    sun.shadow.camera.right = sun.shadow.camera.top = 12;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 50;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    this.rimTeal = new THREE.PointLight(TEAL, 18, 18, 1.6);
    this.rimGold = new THREE.PointLight(GOLD, 10, 14, 1.6);
    this.scene.add(this.rimTeal, this.rimGold);
  }

  #ground() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(160, 64), new THREE.MeshStandardMaterial({ color: '#10172e', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const stage = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.3, 0.08, 64), new THREE.MeshStandardMaterial({ color: '#18203d', roughness: 0.9 }));
    stage.position.y = 0.04;
    stage.receiveShadow = true;
    this.scene.add(stage);
    this.stageRing = new THREE.Mesh(new THREE.TorusGeometry(7.05, 0.035, 8, 128), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.55 }));
    this.stageRing.rotation.x = Math.PI / 2;
    this.stageRing.position.y = 0.09;
    this.scene.add(this.stageRing);
  }

  #campus() {
    const campus = new THREE.Group();
    const win = windowsTexture();
    const mat = new THREE.MeshStandardMaterial({ map: win, emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 0.55, roughness: 0.8 });
    const plain = new THREE.MeshStandardMaterial({ color: '#1a2448', roughness: 0.85 });
    const add = (w, h, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [plain, plain, plain, plain, mat, plain]);
      m.position.set(x, h / 2, z);
      m.castShadow = m.receiveShadow = true;
      campus.add(m);
    };
    add(4.2, 12, 3, 0, 0); // main tower
    add(9, 4.5, 3, -6.6, 1);
    add(9, 4.5, 3, 6.6, 1);
    add(5, 7, 3, -14, -3);
    add(5, 6, 3, 14, -3);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.4, 4), new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.25, metalness: 0.4, roughness: 0.4 }));
    spire.position.set(0, 13.2, 0);
    spire.rotation.y = Math.PI / 4;
    campus.add(spire);
    const treeMat = new THREE.MeshStandardMaterial({ color: '#1f5c58', roughness: 0.9 });
    for (let i = 0; i < 18; i++) {
      const tree = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 7), treeMat);
      const side = i % 2 ? 1 : -1;
      tree.position.set(side * (3 + (i * 1.7) % 14), 1.1, 5 + (i % 3) * 1.6);
      tree.castShadow = true;
      campus.add(tree);
    }
    campus.position.set(0, 0, -22);
    this.scene.add(campus);
  }

  #props() {
    // Pedestal of power (definition slide).
    const goldMat = new THREE.MeshStandardMaterial({ color: '#3b3218', emissive: GOLD, emissiveIntensity: 0.08, metalness: 0.5, roughness: 0.4 });
    this.pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.9, 40), goldMat);
    this.pedestal.castShadow = this.pedestal.receiveShadow = true;
    this.pedestal.position.set(-3.4, -0.5, -1.4);
    this.pedestalY = -0.5;
    this.scene.add(this.pedestal);

    // Guard platform (Stanford slide).
    this.platform = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 1.8), new THREE.MeshStandardMaterial({ color: '#232c52', roughness: 0.6 }));
    this.platform.castShadow = this.platform.receiveShadow = true;
    this.platform.position.set(0, -0.5, -1.8);
    this.platformY = -0.5;
    this.scene.add(this.platform);

    // Chat phones orbiting the hero (consequences slide).
    const chats = [
      ['қараңдар 😂', 'ха-ха', 'кім ол?'],
      ['😂😂😂', 'тағы да ол', 'ұят'],
      ['скрин жібер', '🤡', 'күлкілі'],
      ['ол біздің топта ма?', 'иә 🙄'],
      ['😂', 'өшір', 'жоқ, қалсын'],
      ['неге үндемейді?', '😂😂'],
    ];
    this.phones = chats.map((lines, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.08), new THREE.MeshBasicMaterial({ map: phoneTexture(lines), transparent: true, side: THREE.DoubleSide, fog: false }));
      m.userData = { angle: (i / chats.length) * Math.PI * 2, h: 1.2 + (i % 3) * 0.55, s: 0 };
      m.scale.setScalar(0.0001);
      this.scene.add(m);
      return m;
    });
    this.phonesOn = false;
  }

  #pyramid() {
    const group = new THREE.Group();
    group.position.copy(PYRAMID);
    const tiers = [
      { r: 6.6, label: 'Мемлекет' },
      { r: 4.7, label: 'Университет' },
      { r: 2.8, label: 'Студенттер' },
    ];
    this.tiers = tiers.map((t, i) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r + 0.15, 0.9, 64), new THREE.MeshStandardMaterial({ color: '#19224a', roughness: 0.8 }));
      mesh.position.y = 0.45 + i * 0.9;
      mesh.castShadow = mesh.receiveShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(t.r + 0.08, 0.05, 8, 128), new THREE.MeshBasicMaterial({ color: TEAL, transparent: true, opacity: 0.25 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.9 + i * 0.9;
      group.add(mesh, ring);
      return { mesh, ring, glow: 0.25 };
    });

    // State: a domed parliament-like building on the bottom tier.
    const stone = new THREE.MeshStandardMaterial({ color: '#c9d3ee', roughness: 0.6 });
    const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.3, emissive: GOLD, emissiveIntensity: 0.15 });
    const state = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 0.9), stone);
    base.position.y = 0.35;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), gold);
    dome.position.y = 0.7;
    state.add(base, dome);
    for (let i = 0; i < 5; i++) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 10), stone);
      col.position.set(-0.6 + i * 0.3, 0.3, 0.52);
      state.add(col);
    }
    state.position.set(-1.6, 0.9, 5.4);
    state.traverse((m) => { m.castShadow = true; });
    group.add(state);

    // University: a small tower block on the middle tier.
    const uni = new THREE.Group();
    const block = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.8), stone);
    block.position.y = 0.45;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 0.45), stone);
    tower.position.y = 0.75;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 4), gold);
    tip.position.y = 1.75;
    tip.rotation.y = Math.PI / 4;
    uni.add(block, tower, tip);
    uni.position.set(1.4, 1.8, 3.6);
    uni.traverse((m) => { m.castShadow = true; });
    group.add(uni);

    this.scene.add(group);
    this.pyramidGroup = group;

    // Students on the top tier.
    this.topStudents = [-0.8, 0, 0.8].map((x, i) => {
      const c = new Character({ color: [TEAL, GOLD, '#c4b5fd'][i], scale: 0.62, x: PYRAMID.x + x, z: 0.6, expression: 'happy' });
      c.setTarget({ y: 2.7, rotY: 0, snap: true });
      c.group.position.y = 2.7;
      this.scene.add(c.group);
      return c;
    });

    this.tierLabelPos = [
      new THREE.Vector3(PYRAMID.x + 0.6, 1.2, 6.4),
      new THREE.Vector3(PYRAMID.x + 4.4, 2.1, 1.8),
      new THREE.Vector3(PYRAMID.x, 4.6, 0),
    ];
    this.tierLabels = tiers.map((t) => t.label);
  }

  #arena() {
    this.arenaGroup = new THREE.Group();
    this.arenaGroup.position.copy(ARENA);
    this.scene.add(this.arenaGroup);
    this.pads = {};
    for (const poll of Object.values(POLLS)) {
      const n = poll.options.length;
      this.pads[poll.id] = poll.options.map((o, i) => {
        const x = (i - (n - 1) / 2) * 3.1;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.48, 0.12, 48), new THREE.MeshStandardMaterial({ color: '#161e3b', roughness: 0.9 }));
        pad.position.set(x, 0.06, 0);
        pad.receiveShadow = true;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.05, 8, 96), new THREE.MeshBasicMaterial({ color: o.color }));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(x, 0.13, 0);
        const holder = new THREE.Group();
        holder.add(pad, ring);
        holder.visible = false;
        this.arenaGroup.add(holder);
        return { option: o, holder, x, figures: [] };
      });
    }
    this.voteFigures = { p1: new Map(), p2: new Map() };
    this.arenaPoll = null;
  }

  #cast() {
    this.hero = new Character({ color: GOLD, x: 0, z: 0.5, expression: 'happy' });
    this.crowd = PALETTE.map((color, i) => new Character({ color, x: Math.cos(i) * 5, z: Math.sin(i) * 5 }));
    this.bullies = [0, 1, 2].map(() => new Character({ color: BULLY, expression: 'smirk' }));
    this.everyone = [this.hero, ...this.crowd, ...this.bullies];
    for (const c of this.everyone) this.scene.add(c.group);
  }

  #dust() {
    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 120;
      pos[i * 3 + 1] = Math.random() * 30;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#a9bdf0', size: 0.07, transparent: true, opacity: 0.6, depthWrite: false }));
    this.scene.add(this.dust);
  }

  // ---------- slide states ----------

  ring(n, r, cx = 0, cz = 0, start = 0, span = Math.PI * 2) {
    return Array.from({ length: n }, (_, i) => {
      const a = start + (span === Math.PI * 2 ? (i / n) * span : (i / Math.max(n - 1, 1)) * span);
      return { x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r };
    });
  }

  #resetCast() {
    for (const c of this.everyone) c.clearPending();
  }

  setCamera(pos, look, offset = 0.18) {
    this.camPos.copy(pos);
    this.camLook.copy(look);
    this.offsetTarget = offset;
  }

  // Arrange the world for slide `key` at step `step`.
  show(key, step = 0) {
    this.#resetCast();
    this.orbit = 0;
    this.pedestalY = -0.5;
    this.platformY = -0.5;
    this.phonesOn = false;
    this.tiers.forEach((t) => { t.glow = 0.25; });
    this.tierLabelsOn = false;
    this.showArena(null);
    this.rimTeal.position.set(-3, 3, -3);
    this.rimGold.position.set(3, 2.5, 2);

    const hero = this.hero;
    const crowd = this.crowd;
    const bullies = this.bullies;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    switch (key) {
      case 'title': {
        this.setCamera(V(0, 3.6, 13.5), V(0, 2.2, 0), 0);
        const spots = this.ring(crowd.length, 4.2, 0, 0, 0.3);
        crowd.forEach((c, i) => c.setTarget({ ...spots[i], y: 0, rotY: Math.atan2(-spots[i].x, 6 - spots[i].z) * 0.5, color: PALETTE[i], expression: 'happy', visible: true, scale: 1, badge: null }, i * 0.05));
        hero.setTarget({ x: 0, z: 1.2, y: 0, rotY: 0, color: GOLD, expression: 'happy', visible: true, scale: 1, badge: null });
        bullies.forEach((b, i) => b.setTarget({ x: -2.2 + i * 2.2, z: -2.6, y: 0, rotY: 0, color: PALETTE[(i + 4) % PALETTE.length], expression: 'neutral', visible: true, scale: 1, badge: null }));
        this.orbit = 0.05;
        break;
      }
      case 'definition': {
        this.setCamera(V(1.2, 5.6, 13.8), V(0.2, 1.1, 0), 0.2);
        const spots = this.ring(crowd.length, 2.6, -0.6, -0.4);
        crowd.forEach((c, i) => c.setTarget({ ...spots[i], y: 0, rotY: Math.atan2(-0.6 - spots[i].x, -0.4 - spots[i].z), color: PALETTE[i], expression: 'neutral', visible: true, scale: 1, badge: null }, i * 0.04));
        hero.setTarget({ x: 2.9, z: 1.3, y: 0, rotY: Math.atan2(-0.6 - 2.9, -0.4 - 1.3), color: GOLD, expression: 'sad', visible: true, scale: 1, badge: null });
        this.pedestalY = 0.45;
        bullies.forEach((b, i) => b.setTarget({ x: -3.4 + (i - 1) * 0.75, z: -1.4 + (i === 1 ? -0.3 : 0.2), y: 0.9, rotY: 0.9, color: BULLY, expression: 'smirk', visible: true, scale: 1.12, badge: null }, 0.6 + i * 0.15));
        this.rimGold.position.set(2.9, 2.8, 2.5);
        break;
      }
      case 'bystander': {
        if (step === 1) { this.#arenaView('p1'); break; }
        this.setCamera(V(1.4, 4.8, 12.6), V(0.9, 1.1, 0), 0.22);
        hero.setTarget({ x: 0, z: 0, y: 0, rotY: 0.3, color: GOLD, expression: 'sad', visible: true, scale: 1, badge: '!' });
        bullies.forEach((b, i) => b.setTarget({ x: -1.4 - i * 0.5, z: -0.9 + i * 1.3, y: 0, rotY: 1.2, color: BULLY, expression: 'smirk', visible: i < 2, scale: 1, badge: null }));
        const spots = this.ring(crowd.length, 4, 0.5, 0, Math.PI * 0.15, Math.PI * 0.75);
        crowd.forEach((c, i) => c.setTarget({ ...spots[i], y: 0, rotY: Math.atan2(-spots[i].x, -spots[i].z), color: MUTED, expression: 'worried', visible: true, scale: 1, badge: '?' }, 0.3 + i * 0.35));
        break;
      }
      case 'stanford': {
        this.setCamera(V(0, 4.2, 10.5), V(0, 1.4, -0.6), 0.2);
        this.platformY = 0.45;
        const guards = [bullies[0], bullies[1], bullies[2], crowd[0], crowd[1]];
        guards.forEach((g, i) => g.setTarget({ x: -2.4 + i * 1.2, z: -1.8, y: 0.9, rotY: 0, color: GUARD, expression: 'smirk', visible: true, scale: 1.05, badge: null }, i * 0.12));
        const prisoners = crowd.slice(2);
        prisoners.forEach((p, i) => p.setTarget({ x: -3.2 + (i % 4) * 2.1 + (i > 3 ? 1 : 0), z: 0.9 + (i > 3 ? 1.4 : 0), y: 0, rotY: Math.PI, color: '#e07a3f', expression: 'sad', visible: true, scale: 0.95, badge: null }, 0.3 + i * 0.08));
        hero.setTarget({ x: 4.6, z: 2.6, y: 0, rotY: -0.6, color: GOLD, expression: 'worried', visible: true, scale: 1, badge: null });
        break;
      }
      case 'consequences': {
        this.setCamera(V(0.6, 2.4, 6.6), V(0, 1.6, 0), 0.22);
        hero.setTarget({ x: 0, z: 0, y: 0, rotY: 0, color: GREY, expression: 'sad', visible: true, scale: 1, badge: null });
        const spots = this.ring(crowd.length, 6.5, 0, -1, Math.PI * 0.6, Math.PI * 0.8);
        crowd.forEach((c, i) => c.setTarget({ ...spots[i], y: 0, rotY: Math.atan2(-spots[i].x, -spots[i].z) + Math.PI, color: '#3a4260', expression: 'neutral', visible: true, scale: 1, badge: null }));
        bullies.forEach((b) => b.setTarget({ visible: false }));
        this.phonesOn = true;
        this.rimTeal.position.set(0, 3.5, -2.5);
        break;
      }
      case 'levels':
      case 'university': {
        if (key === 'university' && step === 1) { this.#arenaView('p2'); break; }
        const tier = key === 'levels' ? 0 : 1;
        this.tiers.forEach((t, i) => { t.glow = i === tier ? 1 : 0.18; });
        this.tierLabelsOn = true;
        if (tier === 0) this.setCamera(V(PYRAMID.x + 0.5, 4.4, 17.5), V(PYRAMID.x + 0.8, 1.6, 0), 0.2);
        else this.setCamera(V(PYRAMID.x + 1.5, 7, 14.5), V(PYRAMID.x + 1.2, 2.2, 0), 0.2);
        this.rimTeal.position.set(PYRAMID.x - 3, 4, 6);
        this.rimGold.position.set(PYRAMID.x + 3, 4, 4);
        this.#stageIdle();
        break;
      }
      case 'students': {
        this.setCamera(V(0, 9.2, 9.6), V(0, 0.6, -0.3), 0.2);
        hero.setTarget({ x: 0, z: 0, y: 0, rotY: 0, color: GREY, expression: 'sad', visible: true, scale: 1, badge: null });
        bullies.forEach((b, i) => b.setTarget({ x: -0.9 + i * 0.9, z: -1.2, y: 0, rotY: 0, color: BULLY, expression: 'smirk', visible: true, scale: 1.05, badge: null }));
        const far = this.ring(crowd.length, 4.4, 0, 0, Math.PI * 0.3, Math.PI * 1.4);
        const near = this.ring(crowd.length, 2.2, 0, 0, Math.PI * 0.3, Math.PI * 1.4);
        crowd.forEach((c, i) => {
          c.setTarget({ ...far[i], y: 0, rotY: Math.atan2(far[i].x, far[i].z), color: GREY, expression: 'neutral', visible: true, scale: 1, badge: null, snap: false });
          // One by one they turn round, step in and light up.
          c.setTarget({ rotY: Math.atan2(-far[i].x, -far[i].z), expression: 'determined' }, 1.2 + i * 0.45);
          c.setTarget({ ...near[i], color: TEAL }, 1.5 + i * 0.45);
        });
        const after = 1.8 + crowd.length * 0.45;
        bullies.forEach((b, i) => b.setTarget({ x: -5 + i * 0.6, z: -4.5, expression: 'worried', scale: 0.9, color: '#8a4a5a' }, after + i * 0.15));
        hero.setTarget({ expression: 'neutral', color: '#b39a4a' }, after + 0.4);
        this.rimTeal.position.set(0, 3, 3);
        break;
      }
      case 'finale': {
        this.setCamera(V(0, 7, 14), V(0, 0.9, -1.2), 0);
        this.orbit = 0.08;
        const all = [hero, ...crowd, ...bullies];
        const spots = this.ring(all.length, 3.2, 0, 0, Math.PI);
        all.forEach((c, i) => {
          const color = c === hero ? GOLD : PALETTE[i % PALETTE.length];
          c.setTarget({ ...spots[i], y: 0, rotY: Math.atan2(-spots[i].x, -spots[i].z), color, expression: 'happy', visible: true, scale: 1, badge: null }, i * 0.06);
        });
        this.rimGold.position.set(0, 3, 0);
        break;
      }
      case 'sources':
      default: {
        this.setCamera(V(0, 20, 24), V(0, 0, -4), 0.2);
        this.orbit = 0.04;
        const all = [hero, ...crowd, ...bullies];
        const spots = this.ring(all.length, 3.2, 0, 0, Math.PI);
        all.forEach((c, i) => c.setTarget({ ...spots[i], y: 0, rotY: Math.atan2(-spots[i].x, -spots[i].z), expression: 'happy', visible: true, badge: null }));
      }
    }
  }

  #stageIdle() {
    // While the camera is elsewhere, keep the cast in a calm, neutral ring.
    const all = [this.hero, ...this.crowd, ...this.bullies];
    const spots = this.ring(all.length, 3.2, 0, 0, Math.PI);
    all.forEach((c, i) => c.setTarget({ ...spots[i], y: 0, visible: true, badge: null }));
  }

  #arenaView(pollId) {
    this.setCamera(new THREE.Vector3(ARENA.x, 10, 18.5), new THREE.Vector3(ARENA.x, 0.2, -0.8), 0.23);
    this.rimTeal.position.set(ARENA.x - 4, 4, 4);
    this.rimGold.position.set(ARENA.x + 4, 4, 4);
    this.showArena(pollId);
    this.#stageIdle();
  }

  showArena(pollId) {
    this.arenaPoll = pollId;
    for (const [pid, pads] of Object.entries(this.pads)) pads.forEach((p) => { p.holder.visible = pid === pollId; });
    for (const [pid, figs] of Object.entries(this.voteFigures)) {
      for (const c of figs.values()) c.setTarget({ visible: pid === pollId });
    }
  }

  // Add a figure for every vote we have not seen yet. Never invents votes.
  syncVotes(votesByPoll) {
    for (const [pollId, votes] of Object.entries(votesByPoll)) {
      const figs = this.voteFigures[pollId];
      if (!figs) continue;
      const live = new Set(votes.map((v) => v.voterId));
      for (const [id, c] of figs) {
        if (!live.has(id)) { this.scene.remove(c.group); figs.delete(id); } // votes were reset
      }
      const perOption = {};
      for (const v of votes) {
        perOption[v.optionId] = (perOption[v.optionId] || 0) + 1;
        const idx = perOption[v.optionId] - 1;
        const pad = this.pads[pollId].find((p) => p.option.id === v.optionId);
        if (!pad) continue;
        const pos = this.#padSlot(pad.x, idx);
        let c = figs.get(v.voterId);
        if (!c) {
          const option = POLLS[pollId].options.find((o) => o.id === v.optionId);
          const mood = v.optionId === 'silent' || v.optionId === 'no' ? 'neutral' : 'happy';
          c = new Character({ color: option.color, scale: 0.42, x: ARENA.x + pos.x, z: pos.z, expression: mood });
          this.scene.add(c.group);
          figs.set(v.voterId, c);
          c.setTarget({ x: ARENA.x + pos.x, z: pos.z, y: 0.12, rotY: 0, visible: this.arenaPoll === pollId, scale: 0.42, drop: true, snap: true }, Math.random() * 0.4);
        } else {
          c.setTarget({ x: ARENA.x + pos.x, z: pos.z });
        }
      }
    }
  }

  #padSlot(padX, idx) {
    // Fill the pad front-to-back in rows of 5, then spill backwards.
    const perRow = 4;
    const row = Math.floor(idx / perRow);
    const col = idx % perRow;
    const spacing = 0.58;
    return { x: padX + (col - (perRow - 1) / 2) * spacing, z: 0.85 - row * spacing };
  }

  padLabelPositions(pollId) {
    return (this.pads[pollId] || []).map((p) => ({ option: p.option, pos: new THREE.Vector3(ARENA.x + p.x, 0.2, 2.1) }));
  }

  // ---------- frame loop ----------

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, behind: p.z > 1 };
  }

  update(dt, time, render = true) {
    const k = ease(dt * 1.6);
    const sway = new THREE.Vector3(Math.sin(time * 0.3) * 0.25, Math.sin(time * 0.23) * 0.12, 0);
    const want = this.camPos.clone().add(sway);
    if (this.orbit) {
      const a = time * this.orbit;
      const rel = this.camPos.clone().sub(this.camLook);
      want.copy(this.camLook).add(rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(a) * 0.35));
    }
    this.camera.position.lerp(want, k);
    this.lookNow.lerp(this.camLook, k);
    this.camera.lookAt(this.lookNow);

    this.offset += (this.offsetTarget - this.offset) * k;
    const w = this.width; const h = this.height;
    this.camera.setViewOffset(w, h, -this.offset * w, 0, w, h);

    this.sun.position.copy(this.lookNow).add(new THREE.Vector3(7, 14, 9));
    this.sun.target.position.copy(this.lookNow);

    this.pedestal.position.y += (this.pedestalY - this.pedestal.position.y) * ease(dt * 3);
    this.platform.position.y += (this.platformY - this.platform.position.y) * ease(dt * 3);

    for (const t of this.tiers) t.ring.material.opacity += (t.glow - t.ring.material.opacity) * ease(dt * 3);
    this.stageRing.material.opacity = 0.35 + Math.sin(time * 1.5) * 0.1;

    for (const [i, ph] of this.phones.entries()) {
      const d = ph.userData;
      d.s += ((this.phonesOn ? 1 : 0) - d.s) * ease(dt * 3);
      ph.scale.setScalar(Math.max(d.s, 0.0001));
      ph.visible = d.s > 0.01;
      const a = d.angle + time * 0.35;
      ph.position.set(Math.sin(a) * 2.1, d.h + Math.sin(time * 1.3 + i) * 0.12, Math.cos(a) * 2.1 - 0.3);
      ph.lookAt(this.camera.position);
    }

    this.dust.rotation.y = time * 0.01;
    for (const c of this.everyone) c.update(dt, time);
    for (const c of this.topStudents) c.update(dt, time);
    for (const figs of Object.values(this.voteFigures)) for (const c of figs.values()) c.update(dt, time);

    if (render) this.renderer.render(this.scene, this.camera);
  }
}
