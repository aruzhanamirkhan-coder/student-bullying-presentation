// Low-poly scenery built only from three.js primitives and canvas textures
// (no external models or images, so the slides also work offline):
// the KazNU-style main building and its campus behind the main stage.

import * as THREE from '../vendor/three.module.js';

const GOLD = '#fec50c';
const TEAL = '#2ec4b6';

function canvasTexture(w, h, draw, { repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 4;
  return tex;
}

const cache = new Map();
function once(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

// ---------- textures ----------

// Kazakh "ram's horn" (қошқар мүйіз) motif, repeated vertically.
function ornamentTexture(repeatY = 1) {
  return canvasTexture(64, 128, (g, w, h) => {
    g.fillStyle = '#b8860b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffe08a';
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (const cy of [32, 96]) {
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(32, cy + 22);
        g.bezierCurveTo(32, cy, 32 + s * 26, cy - 22, 32 + s * 22, cy - 4);
        g.bezierCurveTo(32 + s * 19, cy + 8, 32 + s * 8, cy + 2, 32 + s * 12, cy - 6);
        g.stroke();
      }
    }
    g.fillStyle = '#ffe08a';
    g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
  }, { repeat: [1, repeatY] });
}

// The main building's front: a deep grid of sun-shade cells, some windows lit.
// Returns { map, emissiveMap } so only the lit windows glow.
function facadeTextures(cols, rows) {
  const cw = 32; const ch = 24;
  const W = cols * cw; const H = rows * ch;
  const lit = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) lit.push(Math.random() < 0.42);
  const paint = (glowOnly) => canvasTexture(W, H, (g) => {
    g.fillStyle = glowOnly ? '#000' : '#cfd6e6';
    g.fillRect(0, 0, W, H);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw; const y = r * ch;
        const on = lit[r * cols + c];
        if (!glowOnly) { g.fillStyle = '#28304d'; g.fillRect(x + 4, y + 3, cw - 8, ch - 6); }
        if (on) { g.fillStyle = (r * 7 + c) % 5 === 0 ? '#ffd36b' : '#ffe9b0'; g.fillRect(x + 7, y + 6, cw - 14, ch - 11); }
        else if (!glowOnly) { g.fillStyle = '#141a33'; g.fillRect(x + 7, y + 6, cw - 14, ch - 11); }
      }
    }
  });
  return { map: paint(false), emissiveMap: paint(true) };
}

function windowRowsTextures(cols, rows, wall = '#c3cadb') {
  const cw = 24; const ch = 28;
  const W = cols * cw; const H = rows * ch;
  const lit = [];
  for (let i = 0; i < cols * rows; i++) lit.push(Math.random() < 0.4);
  const paint = (glowOnly) => canvasTexture(W, H, (g) => {
    g.fillStyle = glowOnly ? '#000' : wall;
    g.fillRect(0, 0, W, H);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const on = lit[r * cols + c];
        if (on) g.fillStyle = '#ffe3a1';
        else if (glowOnly) continue;
        else g.fillStyle = '#1a2140';
        g.fillRect(c * cw + 4, r * ch + 7, cw - 8, ch - 12);
      }
    }
  });
  return { map: paint(false), emissiveMap: paint(true) };
}

function signTexture(lines, color = '#7cc4ff') {
  return canvasTexture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 18;
    const size = lines.length > 1 ? 86 : 150;
    g.font = `800 ${size}px Inter, Arial, sans-serif`;
    lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (size * 1.15), w - 30));
  });
}

function kzFlagTexture() {
  return canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#00afca';
    g.fillRect(0, 0, w, h);
    // national ornament along the hoist
    g.fillStyle = '#fec50c';
    for (let y = 6; y < h; y += 20) {
      g.beginPath(); g.arc(14, y + 6, 5, 0, Math.PI * 2); g.fill();
      g.fillRect(12, y, 4, 16);
    }
    // sun with rays
    const cx = w * 0.56; const cy = h * 0.42;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a - 0.05) * 24, cy + Math.sin(a - 0.05) * 24);
      g.lineTo(cx + Math.cos(a) * 36, cy + Math.sin(a) * 36);
      g.lineTo(cx + Math.cos(a + 0.05) * 24, cy + Math.sin(a + 0.05) * 24);
      g.fill();
    }
    g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.fill();
    // stylised eagle: a shallow pair of wings under the sun
    g.beginPath();
    g.moveTo(cx, cy + 40);
    g.quadraticCurveTo(cx - 30, cy + 30, cx - 58, cy + 44);
    g.quadraticCurveTo(cx - 30, cy + 46, cx, cy + 52);
    g.quadraticCurveTo(cx + 30, cy + 46, cx + 58, cy + 44);
    g.quadraticCurveTo(cx + 30, cy + 30, cx, cy + 40);
    g.fill();
  });
}

function uniFlagTexture() {
  return canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#1f5fbf';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(w * 0.5, h * 0.5, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1f5fbf';
    g.beginPath(); g.arc(w * 0.5, h * 0.5, 24, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fec50c';
    g.beginPath(); g.arc(w * 0.5, h * 0.5, 12, 0, Math.PI * 2); g.fill();
  });
}

function haloTexture() {
  return canvasTexture(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,220,150,0.9)');
    grd.addColorStop(0.3, 'rgba(255,200,120,0.35)');
    grd.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

// ---------- shared materials ----------

const M = {
  stone: () => once('stone', () => new THREE.MeshStandardMaterial({ color: '#cfd6e6', roughness: 0.75 })),
  white: () => once('white', () => new THREE.MeshStandardMaterial({ color: '#e7ecf7', roughness: 0.6 })),
  dark: () => once('dark', () => new THREE.MeshStandardMaterial({ color: '#1a2140', roughness: 0.8 })),
  gold: () => once('gold', () => new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.3, emissive: GOLD, emissiveIntensity: 0.2 })),
  glass: () => once('glass', () => new THREE.MeshStandardMaterial({ color: '#2b3a6b', emissive: '#ffd58a', emissiveIntensity: 0.55, roughness: 0.3 })),
  teal: () => once('teal', () => new THREE.MeshStandardMaterial({ color: TEAL, roughness: 0.5, emissive: TEAL, emissiveIntensity: 0.15 })),
  pole: () => once('pole', () => new THREE.MeshStandardMaterial({ color: '#c9d0e0', metalness: 0.7, roughness: 0.3 })),
  pine: () => once('pine', () => new THREE.MeshStandardMaterial({ color: '#1f5c58', roughness: 0.9, flatShading: true })),
  pine2: () => once('pine2', () => new THREE.MeshStandardMaterial({ color: '#246b62', roughness: 0.9, flatShading: true })),
  trunk: () => once('trunk', () => new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 1 })),
  plaza: () => once('plaza', () => new THREE.MeshStandardMaterial({ color: '#232c4f', roughness: 0.95 })),
  lamp: () => once('lamp', () => new THREE.MeshBasicMaterial({ color: '#ffe2a6' })),
  ornament: (ry) => once(`orn${ry}`, () => {
    const t = ornamentTexture(ry);
    return new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18, roughness: 0.5, metalness: 0.3 });
  }),
};

const box = (w, h, d, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
};

const cyl = (rt, rb, h, seg, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  return m;
};

function shadows(group, cast = true, receive = true) {
  group.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } });
  return group;
}

// ---------- reusable pieces ----------

export function spruce(h = 2.4) {
  const g = new THREE.Group();
  const trunk = cyl(0.08 * h / 2.4, 0.1 * h / 2.4, h * 0.2, 6, M.trunk(), 0, h * 0.1, 0);
  g.add(trunk);
  const mats = [M.pine(), M.pine2(), M.pine()];
  [0.42, 0.33, 0.24].forEach((r, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * h, h * 0.42, 7), mats[i]);
    cone.position.y = h * (0.32 + i * 0.22);
    g.add(cone);
  });
  return g;
}

function lamp(h = 2) {
  const g = new THREE.Group();
  g.add(cyl(0.04, 0.06, h, 6, M.pole(), 0, h / 2, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), M.lamp());
  head.position.y = h + 0.08;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: once('halo', haloTexture), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.1);
  halo.position.y = h + 0.08;
  g.add(head, halo);
  return g;
}

function flag(texture, poleH = 5.5, w = 1.7, h = 0.9) {
  const g = new THREE.Group();
  g.add(cyl(0.04, 0.06, poleH, 8, M.pole(), 0, poleH / 2, 0));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), M.gold());
  knob.position.y = poleH + 0.06;
  g.add(knob);
  const geo = new THREE.PlaneGeometry(w, h, 10, 2);
  geo.translate(w / 2, 0, 0);
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0.12 }));
  cloth.position.set(0.05, poleH - h / 2 - 0.1, 0);
  cloth.userData.base = Float32Array.from(geo.attributes.position.array);
  cloth.userData.w = w;
  g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

// Gently ripple flag cloths; call every frame.
export function waveFlags(flags, time) {
  for (const f of flags) {
    const cloth = f.userData.cloth;
    const pos = cloth.geometry.attributes.position;
    const base = cloth.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const k = x / cloth.userData.w;
      pos.array[i * 3 + 2] = Math.sin(x * 3.2 - time * 3 + f.userData.phase) * 0.12 * k;
    }
    pos.needsUpdate = true;
  }
}

// The KazNU main building: a tall white slab whose front is a grid of
// sun-shade cells, gold ornament bands on the corners and crown, a glowing
// name sign on the roof, low wings, and a glass entrance with a canopy.
export function kaznuMainBuilding({ detail = 1 } = {}) {
  const g = new THREE.Group();
  const W = 5.2; const H = 15; const D = 3.4;

  const front = facadeTextures(10, 30);
  const frontMat = new THREE.MeshStandardMaterial({ map: front.map, emissive: '#ffffff', emissiveMap: front.emissiveMap, emissiveIntensity: 0.9, roughness: 0.8 });
  const side = windowRowsTextures(5, 30, '#d3d9e7');
  const sideMat = new THREE.MeshStandardMaterial({ map: side.map, emissive: '#ffffff', emissiveMap: side.emissiveMap, emissiveIntensity: 0.8, roughness: 0.8 });
  const stone = M.stone();
  const tower = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [sideMat, sideMat, stone, stone, frontMat, stone]);
  tower.position.y = H / 2;
  g.add(tower);

  // crown: plain band with three gold rosettes
  const crown = box(W + 0.1, 1.3, D + 0.1, M.white(), 0, H + 0.1, 0);
  g.add(crown);
  for (const x of [-1.4, 0, 1.4]) {
    const ros = new THREE.Mesh(new THREE.CircleGeometry(0.42, 6), M.ornament(1));
    ros.position.set(x, H + 0.12, D / 2 + 0.07);
    ros.rotation.z = Math.PI / 6;
    g.add(ros);
  }
  // vertical ornament bands on the front corners
  for (const sx of [-1, 1]) {
    g.add(box(0.42, H - 0.4, 0.12, M.ornament(18), sx * (W / 2 - 0.21), H / 2 - 0.1, D / 2 + 0.06));
  }
  // name sign on the roof
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), new THREE.MeshBasicMaterial({ map: signTexture(['ӘЛ-ФАРАБИ АТЫНДАҒЫ', 'ҚАЗАҚ ҰЛТТЫҚ УНИВЕРСИТЕТІ']), transparent: true, depthWrite: false }));
  sign.position.set(0, H + 1.5, 0.6);
  g.add(sign);
  g.add(box(4.6, 0.08, 0.08, M.pole(), 0, H + 0.82, 0.6));

  // low wings
  const wingL = windowRowsTextures(16, 4);
  const wingLMat = new THREE.MeshStandardMaterial({ map: wingL.map, emissive: '#ffffff', emissiveMap: wingL.emissiveMap, emissiveIntensity: 0.8, roughness: 0.85 });
  const wl = new THREE.Mesh(new THREE.BoxGeometry(8, 4.2, 3.4), [stone, stone, stone, stone, wingLMat, stone]);
  wl.position.set(-W / 2 - 4, 2.1, 0.9);
  g.add(wl);
  g.add(box(8.05, 0.45, 0.12, M.ornament(1), -W / 2 - 4, 4.0, 2.66));
  const wingR = windowRowsTextures(18, 5);
  const wingRMat = new THREE.MeshStandardMaterial({ map: wingR.map, emissive: '#ffffff', emissiveMap: wingR.emissiveMap, emissiveIntensity: 0.8, roughness: 0.85 });
  const wr = new THREE.Mesh(new THREE.BoxGeometry(9, 4.4, 3), [stone, stone, stone, stone, wingRMat, stone]);
  wr.position.set(W / 2 + 5, 2.2, -1.6);
  g.add(wr);

  // glass entrance pavilion with canopy, columns and a small teal roof
  const plinth = 0.42;
  g.add(box(3.4, 1.3, 1.5, M.glass(), 0, plinth + 0.65, D / 2 + 0.75));
  g.add(box(4.2, 0.16, 2.6, M.white(), 0, plinth + 1.42, D / 2 + 1.2));
  for (const x of [-1.8, -0.6, 0.6, 1.8]) g.add(cyl(0.07, 0.07, 1.34, 8, M.white(), x, plinth + 0.67, D / 2 + 2.35));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.55, 4), M.teal());
  roof.position.set(0, plinth + 1.78, D / 2 + 1.2);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  // steps down to the plaza
  [[6.4, 0.14, 4.4], [5.8, 0.28, 3.9], [5.2, 0.42, 3.4]].forEach(([w, h, d]) => {
    g.add(box(w, h, d, M.stone(), 0, h / 2, D / 2 + d / 2));
  });

  if (detail > 0) shadows(g, true, true);
  return g;
}

// Background campus behind the main stage: main building, plaza, flags,
// an alley of spruces with lamps leading towards the stage.
export function buildCampus() {
  const campus = new THREE.Group();
  const main = kaznuMainBuilding();
  campus.add(main);

  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(26, 12), M.plaza());
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.012, 8);
  plaza.receiveShadow = true;
  campus.add(plaza);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 9), M.plaza());
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.014, 17);
  campus.add(path);

  // flags in front of the right wing: university, Kazakhstan, university
  const flags = [];
  [[uniFlagTexture, 6.6], [kzFlagTexture, 7.6], [uniFlagTexture, 8.6]].forEach(([tex, x], i) => {
    const f = flag(once(tex.name, tex), i === 1 ? 6.4 : 5.6);
    f.position.set(x, 0, 4.2 + i * 0.5);
    f.rotation.y = -0.35;
    f.userData.phase = i * 1.3;
    campus.add(f);
    flags.push(f);
  });

  // alley: spruces and lamps on both sides of the path
  for (let i = 0; i < 4; i++) {
    const z = 11 + i * 2.4;
    for (const sx of [-1, 1]) {
      const t = spruce(2.6 + ((i + (sx > 0 ? 1 : 0)) % 2) * 0.5);
      t.position.set(sx * 3.4, 0, z);
      campus.add(t);
      const l = lamp(2);
      l.position.set(sx * 2.2, 0, z + 1.2);
      campus.add(l);
    }
  }
  // spruces framing the building, like on the real campus
  [[-12.5, 4.5, 3.2], [-10.5, 6.5, 2.6], [12.5, 3.5, 3], [11, 6.5, 2.4], [-15, 2, 3.6], [15.5, 1, 3.4], [-6.5, 8.5, 2.2], [6, 9.5, 2.2]].forEach(([x, z, h]) => {
    const t = spruce(h);
    t.position.set(x, 0, z);
    campus.add(t);
  });
  // two background blocks for depth
  const back = windowRowsTextures(12, 6);
  const backMat = new THREE.MeshStandardMaterial({ map: back.map, emissive: '#ffffff', emissiveMap: back.emissiveMap, emissiveIntensity: 0.6, roughness: 0.9, color: '#9aa4c0' });
  const stone = M.stone();
  [[-17, -6, 7, 5.5], [18, -7, 7, 6]].forEach(([x, z, w, h]) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 3), [stone, stone, stone, stone, backMat, stone]);
    b.position.set(x, h / 2, z);
    campus.add(b);
  });

  campus.traverse((m) => { if (m.isMesh && !m.material.transparent) m.castShadow = m.receiveShadow = m.receiveShadow || m.castShadow; });
  return { group: campus, flags };
}
