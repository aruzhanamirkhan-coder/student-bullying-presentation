// A soft, toy-like student figure with a simple face (eyes + mouth) whose
// expression, colour, position and visibility tween towards a target state.

import * as THREE from '../vendor/three.module.js';

const FACE_COLOR = 0x141824;
const shared = {
  body: new THREE.CapsuleGeometry(0.38, 0.55, 8, 20),
  head: new THREE.SphereGeometry(0.37, 32, 24),
  eye: new THREE.SphereGeometry(0.058, 16, 12),
  glint: new THREE.SphereGeometry(0.02, 8, 6),
  arc: new THREE.TorusGeometry(0.095, 0.024, 8, 24, Math.PI),
  smallArc: new THREE.TorusGeometry(0.07, 0.022, 8, 20, Math.PI),
  line: new THREE.CapsuleGeometry(0.02, 0.1, 4, 8),
  brow: new THREE.CapsuleGeometry(0.016, 0.09, 4, 8),
  cheek: new THREE.CircleGeometry(0.055, 20),
  faceMat: new THREE.MeshStandardMaterial({ color: FACE_COLOR, roughness: 0.4 }),
  glintMat: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  cheekMat: new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.55 }),
};

const badgeCache = new Map();
function badgeTexture(text) {
  if (badgeCache.has(text)) return badgeCache.get(text);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(238,242,255,0.95)';
  g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#141824';
  g.font = 'bold 80px Inter, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  badgeCache.set(text, tex);
  return tex;
}

const shortestAngle = (from, to) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export class Character {
  constructor({ color = '#9fb4d8', scale = 1, x = 0, z = 0, expression = 'neutral' } = {}) {
    this.group = new THREE.Group();
    this.inner = new THREE.Group(); // bob / squash happen here
    this.group.add(this.inner);

    this.material = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.02 });
    const body = new THREE.Mesh(shared.body, this.material);
    body.position.y = 0.66;
    const head = new THREE.Mesh(shared.head, this.material);
    head.position.y = 1.6;
    body.castShadow = head.castShadow = true;
    this.inner.add(body, head);

    this.face = new THREE.Group();
    this.face.position.set(0, 1.6, 0);
    this.inner.add(this.face);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(shared.eye, shared.faceMat);
      eye.position.set(0.125 * sx, 0.06, 0.33);
      const glint = new THREE.Mesh(shared.glint, shared.glintMat);
      glint.position.set(0.125 * sx + 0.02, 0.085, 0.385);
      this.face.add(eye, glint);
    }
    this.eyes = this.face.children.filter((m) => m.geometry === shared.eye);

    this.mouths = {
      smile: this.#mouth(shared.arc, Math.PI, 0, -0.09),
      frown: this.#mouth(shared.smallArc, 0, 0, -0.14),
      smirk: this.#mouth(shared.smallArc, Math.PI + 0.45, 0.04, -0.1),
      line: this.#mouth(shared.line, Math.PI / 2, 0, -0.11),
    };
    this.brows = [-1, 1].map((sx) => {
      const b = new THREE.Mesh(shared.brow, shared.faceMat);
      b.position.set(0.13 * sx, 0.19, 0.33);
      b.rotation.z = Math.PI / 2;
      this.face.add(b);
      return b;
    });
    this.cheeks = [-1, 1].map((sx) => {
      const ch = new THREE.Mesh(shared.cheek, shared.cheekMat);
      ch.position.set(0.21 * sx, -0.05, 0.31);
      ch.rotation.y = 0.5 * sx;
      this.face.add(ch);
      return ch;
    });

    this.badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture('?'), transparent: true, depthWrite: false }));
    this.badge.position.y = 2.45;
    this.badge.scale.setScalar(0.0001);
    this.inner.add(this.badge);
    this.badgeScale = 0;

    this.group.position.set(x, 0, z);
    this.group.scale.setScalar(scale);
    this.scaleNow = scale;
    this.colorTarget = new THREE.Color(color);
    this.target = { x, z, y: 0, rotY: 0, scale, visible: true, badge: null };
    this.pending = [];
    this.vy = 0;
    this.airborne = false;
    this.phase = Math.random() * Math.PI * 2;
    this.squash = 0;
    this.setExpression(expression);
  }

  #mouth(geometry, rotZ, x, y) {
    const m = new THREE.Mesh(geometry, shared.faceMat);
    m.rotation.z = rotZ;
    m.position.set(x, y, 0.345);
    m.visible = false;
    this.face.add(m);
    return m;
  }

  setExpression(expr) {
    if (expr === this.expression) return;
    this.expression = expr;
    const mouth = { happy: 'smile', neutral: 'line', sad: 'frown', smirk: 'smirk', worried: 'frown', determined: 'line' }[expr] || 'line';
    for (const [k, m] of Object.entries(this.mouths)) m.visible = k === mouth;
    const showBrows = expr === 'sad' || expr === 'worried' || expr === 'smirk' || expr === 'determined';
    this.brows.forEach((b, i) => {
      b.visible = showBrows;
      const s = i === 0 ? -1 : 1;
      if (expr === 'sad' || expr === 'worried') b.rotation.z = Math.PI / 2 - 0.35 * s;
      else if (expr === 'determined') b.rotation.z = Math.PI / 2 + 0.3 * s;
      else if (expr === 'smirk') { b.rotation.z = Math.PI / 2 + (i === 0 ? 0.25 : -0.1); b.position.y = i === 0 ? 0.21 : 0.18; }
    });
    this.cheeks.forEach((c) => { c.visible = expr === 'happy'; });
    this.eyes.forEach((e) => { e.scale.set(1, expr === 'smirk' ? 0.6 : 1, 1); });
    this.squash = 1; // a little bounce whenever the mood changes
  }

  // Queue a change. `delay` is in seconds; `drop` makes the figure fall from the sky.
  setTarget(t, delay = 0) {
    const apply = () => {
      const far = !t.drop && (t.x !== undefined || t.z !== undefined)
        && Math.hypot((t.x ?? this.target.x) - this.group.position.x, (t.z ?? this.target.z) - this.group.position.z) > 12;
      Object.assign(this.target, t);
      if (far) {
        // Jumping between distant scenes: pop in at the new spot instead of walking there.
        this.group.position.set(this.target.x, this.target.y, this.target.z);
        this.group.rotation.y = this.target.rotY;
        this.scaleNow = 0.0001;
      }
      if (t.color) this.colorTarget.set(t.color);
      if (t.expression) this.setExpression(t.expression);
      if (t.drop) {
        this.group.position.set(t.x ?? this.target.x, 9 + Math.random() * 3, t.z ?? this.target.z);
        this.vy = 0;
        this.airborne = true;
      }
      if (t.snap) {
        this.group.position.x = this.target.x;
        this.group.position.z = this.target.z;
        this.group.rotation.y = this.target.rotY;
      }
    };
    if (delay <= 0) apply();
    else this.pending.push({ at: delay, apply });
  }

  clearPending() { this.pending = []; }

  faceTowards(x, z) {
    return Math.atan2(x - this.target.x, z - this.target.z);
  }

  update(dt, time) {
    if (this.pending.length) {
      for (const p of this.pending) p.at -= dt;
      const due = this.pending.filter((p) => p.at <= 0);
      this.pending = this.pending.filter((p) => p.at > 0);
      due.forEach((p) => p.apply());
    }
    const g = this.group;
    const tg = this.target;
    const k = 1 - Math.exp(-dt * 3.2);

    const dx = tg.x - g.position.x;
    const dz = tg.z - g.position.z;
    const dist = Math.hypot(dx, dz);
    g.position.x += dx * k;
    g.position.z += dz * k;

    if (this.airborne) {
      this.vy -= 30 * dt;
      g.position.y += this.vy * dt;
      if (g.position.y <= tg.y) {
        g.position.y = tg.y;
        if (this.vy < -4) { this.vy = -this.vy * 0.3; this.squash = 1; } else { this.vy = 0; this.airborne = false; }
      }
    } else {
      g.position.y += (tg.y - g.position.y) * k;
    }

    // Turn to face the walking direction while moving, otherwise the target angle.
    const wantRot = dist > 0.35 ? Math.atan2(dx, dz) : tg.rotY;
    g.rotation.y += shortestAngle(g.rotation.y, wantRot) * (1 - Math.exp(-dt * 6));

    const wantScale = tg.visible ? tg.scale : 0;
    this.scaleNow += (wantScale - this.scaleNow) * (1 - Math.exp(-dt * 5));
    g.scale.setScalar(Math.max(this.scaleNow, 0.0001));
    g.visible = this.scaleNow > 0.01;

    this.material.color.lerp(this.colorTarget, 1 - Math.exp(-dt * 2.5));

    // Walking bob, idle breathing, mood squash.
    const walking = dist > 0.08 && !this.airborne;
    const t = time * (walking ? 11 : 2) + this.phase;
    this.inner.position.y = walking ? Math.abs(Math.sin(t)) * 0.12 : 0;
    this.inner.rotation.z = walking ? Math.sin(t) * 0.06 : 0;
    this.squash *= Math.exp(-dt * 6);
    const breathe = 1 + Math.sin(t) * 0.012;
    const sq = Math.sin(this.squash * Math.PI) * 0.12;
    this.inner.scale.set(1 + sq, breathe - sq, 1 + sq);
    const sad = this.expression === 'sad' || this.expression === 'worried';
    this.face.rotation.x += ((sad ? 0.18 : 0) - this.face.rotation.x) * k;

    const wantBadge = tg.badge ? 0.55 : 0;
    if (tg.badge && this.badge.material.map !== badgeTexture(tg.badge)) {
      this.badge.material.map = badgeTexture(tg.badge);
      this.badge.material.needsUpdate = true;
    }
    this.badgeScale += (wantBadge - this.badgeScale) * k;
    this.badge.scale.setScalar(Math.max(this.badgeScale, 0.0001));
    this.badge.position.y = 2.45 + Math.sin(time * 2.5 + this.phase) * 0.06;
  }
}
