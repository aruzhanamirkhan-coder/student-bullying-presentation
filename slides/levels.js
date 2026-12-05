// The "levels of solutions" pyramid in a clean, minimal style: three stacked
// glassy tiers with glowing edges and one large line icon + label per tier
// (State, University, Students). Built from primitives and canvas textures only.

import * as THREE from '../vendor/three.module.js';

export const LEVELS = [
  { r: 11, h: 0.7, label: 'Мемлекет', color: '#fec50c', icon: 'dome' },
  { r: 7.6, h: 0.7, label: 'Университет', color: '#2ec4b6', icon: 'cap' },
  { r: 4.4, h: 0.7, label: 'Студенттер', color: '#c4b5fd', icon: 'people' },
];
export const levelTopY = (i) => LEVELS.slice(0, i + 1).reduce((s, t) => s + t.h, 0);

function drawIcon(g, kind) {
  g.beginPath();
  if (kind === 'dome') {
    // parliament: steps, columns, entablature, dome and spire
    g.moveTo(96, 400); g.lineTo(416, 400);
    g.moveTo(116, 374); g.lineTo(396, 374);
    for (let i = 0; i < 6; i++) { const x = 146 + i * 44; g.moveTo(x, 360); g.lineTo(x, 252); }
    g.moveTo(116, 240); g.lineTo(396, 240);
    g.moveTo(136, 220); g.lineTo(376, 220);
    g.moveTo(166, 220); g.arc(256, 220, 90, Math.PI, 0);
    g.moveTo(256, 130); g.lineTo(256, 78);
    g.moveTo(268, 70); g.arc(256, 70, 12, 0, Math.PI * 2);
  } else if (kind === 'cap') {
    // graduation cap with tassel
    g.moveTo(256, 120); g.lineTo(446, 210); g.lineTo(256, 300); g.lineTo(66, 210); g.closePath();
    g.moveTo(146, 250); g.lineTo(146, 330);
    g.quadraticCurveTo(256, 400, 366, 330); g.lineTo(366, 250);
    g.moveTo(446, 210); g.lineTo(446, 330);
    g.moveTo(458, 344); g.arc(446, 344, 12, 0, Math.PI * 2);
  } else {
    // three people, the middle one in front
    const person = (cx, cy, s) => {
      g.moveTo(cx + 34 * s, cy); g.arc(cx, cy, 34 * s, 0, Math.PI * 2);
      g.moveTo(cx - 70 * s, cy + 150 * s);
      g.quadraticCurveTo(cx - 70 * s, cy + 56 * s, cx, cy + 56 * s);
      g.quadraticCurveTo(cx + 70 * s, cy + 56 * s, cx + 70 * s, cy + 150 * s);
    };
    person(150, 190, 0.8);
    person(362, 190, 0.8);
    person(256, 170, 1.05);
  }
}

function iconTexture({ icon, label, color }) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // soft halo
  const halo = g.createRadialGradient(256, 250, 20, 256, 250, 240);
  halo.addColorStop(0, `${color}33`);
  halo.addColorStop(1, `${color}00`);
  g.fillStyle = halo;
  g.fillRect(0, 0, 512, 512);
  // glowing stroke, then a crisp white core
  g.strokeStyle = color; g.lineWidth = 26; g.shadowColor = color; g.shadowBlur = 40;
  drawIcon(g, icon); g.stroke();
  g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = 9;
  drawIcon(g, icon); g.stroke();
  g.font = '700 64px Inter, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillStyle = '#ffffff';
  g.shadowColor = 'rgba(10,15,31,0.9)'; g.shadowBlur = 16;
  g.fillText(label, 256, 560, 500);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Icon positions (local to the pyramid): floating over the front of each tier.
const ICON_SPOTS = [
  new THREE.Vector3(4.4, levelTopY(0) + 1.45, 8.2),
  new THREE.Vector3(-1.0, levelTopY(1) + 1.35, 5.9),
  new THREE.Vector3(0, levelTopY(2) + 3.6, -1.6),
];

export function buildLevels() {
  const group = new THREE.Group();
  const tiers = LEVELS.map((t, i) => {
    const y0 = levelTopY(i) - t.h;
    const glass = new THREE.MeshStandardMaterial({ color: '#24346e', roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0.72, emissive: '#18245a', emissiveIntensity: 0.6 });
    const top = new THREE.MeshStandardMaterial({ color: '#1c2858', roughness: 0.75, metalness: 0.05, emissive: '#121a3e', emissiveIntensity: 0.5 });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(t.r, t.r, t.h, 72), [glass, top, glass]);
    mesh.position.y = y0 + t.h / 2;
    mesh.receiveShadow = true;
    const edgeMat = new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.3 });
    const edge = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.05, 6, 160), edgeMat);
    edge.rotation.x = Math.PI / 2;
    edge.position.y = y0 + t.h;
    const base = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.025, 6, 160), edgeMat);
    base.rotation.x = Math.PI / 2;
    base.position.y = y0 + 0.02;
    // a faint inner ring on the top surface
    const inner = new THREE.Mesh(new THREE.RingGeometry(t.r - 0.55, t.r - 0.5, 128), new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = y0 + t.h + 0.01;
    group.add(mesh, edge, base, inner);

    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(t), transparent: true, depthWrite: false, fog: false }));
    icon.position.copy(ICON_SPOTS[i]);
    icon.userData.base = ICON_SPOTS[i].y;
    group.add(icon);
    return { edgeMat, inner, icon, glow: 0.3, size: 1 };
  });
  return { group, tiers };
}

// Ease glow/size towards each tier's targets; call every frame.
export function updateLevels(tiers, dt, time) {
  const k = 1 - Math.exp(-dt * 3);
  tiers.forEach((t, i) => {
    t.edgeMat.opacity += (t.glow - t.edgeMat.opacity) * k;
    t.inner.material.opacity = t.edgeMat.opacity * 0.4;
    const want = t.glow > 0.6 ? 1 : 0.4;
    t.icon.material.opacity += (want - t.icon.material.opacity) * k;
    const s = (i === 0 ? 2.6 : i === 1 ? 2.3 : 2.1) * (t.glow > 0.6 ? 1.12 : 0.9);
    t.size += (s - t.size) * k;
    t.icon.scale.set(t.size, t.size * 1.25, 1);
    t.icon.position.y = t.icon.userData.base + Math.sin(time * 1.2 + i) * 0.08;
  });
}
