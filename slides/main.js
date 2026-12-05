import { World } from './world.js';
import { SLIDES } from './content.js';
import { POLLS } from '../shared/polls.js';
import { connectPollSession, readParams } from '../shared/connect.js';

const PUBLIC_BASE = 'https://aruzhanamirkhan-coder.github.io/student-bullying-presentation/';

const params = readParams();
const panel = document.getElementById('panel');
const shade = document.getElementById('shade');
const labelsEl = document.getElementById('labels');
const qrTitle = document.getElementById('qr-title');
const speakerEl = document.getElementById('speaker');
const statusEl = document.getElementById('status');
const progressEl = document.getElementById('progress');

const world = new World(document.getElementById('stage'));

// Flatten slides into navigable positions (slide, step).
const positions = [];
SLIDES.forEach((slide, si) => (slide.steps || [{}]).forEach((step, pi) => positions.push({ si, pi, slide, step })));

let index = 0;
let session = null;
let snapshot = null;

// ---------- QR ----------

function voteUrl() {
  const base = new URLSearchParams(location.search).get('local') === '1' ? new URL('../', location.href).href : PUBLIC_BASE;
  return `${base}vote/?s=${encodeURIComponent(params.sessionId)}`;
}

function drawQR(canvas, text) {
  if (typeof window.qrcode !== 'function') return;
  const qr = window.qrcode(0, 'L');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const cell = 8;
  const margin = 2;
  canvas.width = canvas.height = (n + margin * 2) * cell;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#0a0f1f';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) g.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
  }
}

drawQR(document.getElementById('qr-big'), voteUrl());

// ---------- panel rendering ----------

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);

function pollPanel(pollId, kicker) {
  const poll = POLLS[pollId];
  if (!session) {
    return `<div class="kicker">${kicker.replace(' · Тікелей эфир', '')}</div>
      <div class="poll-q">${poll.question}</div>
      <ul class="opts-plain">${poll.options.map((o) => `<li>${o.label}</li>`).join('')}</ul>
      <div class="hands">✋ Қол көтеріңіздер!</div>`;
  }
  return `<div class="kicker">${kicker}</div>
    <div class="poll-q">${poll.question}</div>
    <div class="poll-row">
      <div class="qr-card"><canvas data-qr></canvas></div>
      <div class="poll-meta"><span class="total" data-total>0</span>дауыс<br>Телефоныңызға қараңыз — немесе QR-кодты сканерлеңіз</div>
    </div>
    <div class="results">${poll.options.map((o) => `
      <div class="res" data-opt="${o.id}">
        <div class="lbl"><span class="dot" style="background:${o.color}"></span>${o.label}</div>
        <div class="pct" data-pct>0%</div>
        <div class="track"><div class="fill" style="background:${o.color}"></div></div>
      </div>`).join('')}</div>`;
}

function slidePanel(slide) {
  const parts = [`<div class="kicker">${slide.kicker}</div>`, `<h2>${slide.title}</h2>`];
  if (slide.bullets) parts.push(`<ul class="bullets">${slide.bullets.map((b, i) => `<li style="animation-delay:${0.15 + i * 0.12}s">${b}</li>`).join('')}</ul>`);
  if (slide.chart) {
    parts.push(`<div class="chart"><div class="cap">${slide.chart.caption}</div>${slide.chart.rows.map((r) => `
      <div class="bar"><span>${r.label}</span><div class="track"><div class="fill" data-w="${r.value}"></div></div><span class="num">${r.value}%</span></div>`).join('')}</div>`);
  }
  if (slide.big) parts.push(`<div class="big"><span class="value">${slide.big.value}</span><span class="caption">${slide.big.caption}</span></div>`);
  if (slide.quote) parts.push(`<div class="quote">${slide.quote}</div>`);
  if (slide.note) parts.push(`<div class="note">${slide.note}</div>`);
  if (slide.source) parts.push(`<div class="source">${slide.source}</div>`);
  return parts.join('');
}

function titlePanel(slide) {
  return `<div class="kicker">${slide.kicker}</div><h1>${slide.title}</h1><div class="subtitle">${slide.subtitle}</div>`;
}

function finalePanel(slide) {
  return `<div><div class="kicker">${slide.kicker}</div><h2 style="margin-top:1.2vh">${slide.title}</h2></div>
    <div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:2.4vh">
      <div class="pillars">${slide.pillars.map((p, i) => `<div class="pillar" style="animation-delay:${0.4 + i * 0.25}s"><div class="l">${p.label}</div><div class="t">${p.text}</div></div>`).join('')}</div>
      <div class="thanks">${slide.thanks}</div>
    </div>`;
}

function sourcesPanel(slide) {
  return `<div class="kicker">${slide.kicker}</div><ol>${slide.list.map((s) => `<li>${s}</li>`).join('')}</ol>`;
}

function renderPanel(pos) {
  const { slide, step } = pos;
  panel.className = '';
  let html;
  if (step.poll) html = pollPanel(step.poll, step.kicker);
  else if (slide.layout === 'title') { panel.classList.add('title'); html = titlePanel(slide); }
  else if (slide.layout === 'finale') { panel.classList.add('finale'); html = finalePanel(slide); }
  else if (slide.layout === 'sources') { panel.classList.add('sources'); html = sourcesPanel(slide); }
  else html = slidePanel(slide);
  panel.innerHTML = html;
  panel.querySelectorAll('canvas[data-qr]').forEach((c) => drawQR(c, voteUrl()));
  setTimeout(() => panel.querySelectorAll('.chart .fill').forEach((f, i) => setTimeout(() => { f.style.width = `${f.dataset.w}%`; }, i * 350)), 400);
  shade.classList.toggle('light', slide.layout === 'finale');
  shade.classList.toggle('dark', slide.layout === 'sources');
  updatePollPanel();
}

function updatePollPanel() {
  const { step } = positions[index];
  if (!step.poll || !snapshot) return;
  const pollId = step.poll;
  const total = snapshot.totals[pollId];
  const totalEl = panel.querySelector('[data-total]');
  if (totalEl) totalEl.textContent = total;
  for (const o of POLLS[pollId].options) {
    const row = panel.querySelector(`[data-opt="${o.id}"]`);
    if (!row) continue;
    const p = pct(snapshot.counts[pollId][o.id], total);
    row.querySelector('[data-pct]').textContent = `${p}%`;
    row.querySelector('.fill').style.width = `${p}%`;
  }
}

// ---------- 3D labels ----------

let labelItems = [];

function buildLabels(pos) {
  labelsEl.innerHTML = '';
  labelItems = [];
  const { slide, step } = pos;
  if ((slide.scene === 'levels' || slide.scene === 'university') && !step.poll) {
    const active = slide.scene === 'levels' ? 0 : 1;
    world.tierLabels.forEach((text, i) => {
      const el = document.createElement('div');
      el.className = `tag${i === active ? ' on' : ''}`;
      el.textContent = text;
      labelsEl.appendChild(el);
      labelItems.push({ el, pos: world.tierLabelPos[i] });
    });
  }
  if (step.poll && session) {
    for (const { option, pos: p } of world.padLabelPositions(step.poll)) {
      const el = document.createElement('div');
      el.className = 'tag pad';
      el.innerHTML = `<span class="n" data-n>0</span>${option.label}`;
      el.style.borderColor = option.color;
      el.dataset.opt = option.id;
      labelsEl.appendChild(el);
      labelItems.push({ el, pos: p });
    }
    updatePadLabels();
  }
}

function updatePadLabels() {
  const { step } = positions[index];
  if (!step.poll || !snapshot) return;
  labelsEl.querySelectorAll('[data-opt]').forEach((el) => {
    el.querySelector('[data-n]').textContent = snapshot.counts[step.poll][el.dataset.opt];
  });
}

function placeLabels() {
  for (const { el, pos } of labelItems) {
    const p = world.project(pos);
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.opacity = p.behind ? 0 : 1;
  }
}

// ---------- navigation ----------

function goTo(i, { instant = false } = {}) {
  index = Math.max(0, Math.min(positions.length - 1, i));
  const pos = positions[index];
  history.replaceState(null, '', `#${pos.si + 1}.${pos.pi}`);
  world.show(pos.slide.scene, pos.pi);
  if (!session && pos.step.poll) world.showArena(null); // no empty vote pads without live polls
  qrTitle.classList.toggle('hidden', !(pos.slide.layout === 'title' && session));
  if (pos.slide.qrNote) qrTitle.querySelector('p').textContent = pos.slide.qrNote;
  speakerEl.textContent = pos.slide.speaker ? `${pos.slide.speaker}-баяндамашы` : '';
  progressEl.style.width = `${((index + 1) / positions.length) * 100}%`;

  const swap = () => { renderPanel(pos); buildLabels(pos); panel.classList.remove('out'); };
  if (instant) swap();
  else { panel.classList.add('out'); setTimeout(swap, 260); }

  if (session && session.setActivePoll) {
    session.setActivePoll(pos.step.poll || null).catch((err) => console.warn('setActivePoll failed', err));
  }
}

const next = () => goTo(index + 1);
const prev = () => goTo(index - 1);

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (['ArrowRight', 'PageDown', ' ', 'Enter', 'ArrowDown'].includes(e.key)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'PageUp', 'Backspace', 'ArrowUp'].includes(e.key)) { e.preventDefault(); prev(); }
  else if (e.key === 'Home') goTo(0);
  else if (e.key === 'End') goTo(positions.length - 1);
  else if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
  } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') document.body.classList.toggle('show-help');
  else if (e.key === 'R' && e.shiftKey && session) {
    // Clears rehearsal votes. Only the presenter laptop is allowed to do this.
    if (window.confirm('Удалить ВСЕ голоса этой сессии? Это нельзя отменить.')) session.resetVotes();
  } else if ((e.key === 'v' || e.key === 'V' || e.key === 'м' || e.key === 'М') && params.demo && session) {
    const pollId = positions[index].step.poll;
    if (pollId) {
      const opts = POLLS[pollId].options;
      session.submitVote(pollId, opts[Math.floor(Math.random() * opts.length)].id, `demo-${Math.random().toString(36).slice(2)}`);
    }
  }
});
window.addEventListener('click', (e) => { if (e.button === 0) next(); });
window.addEventListener('contextmenu', (e) => { e.preventDefault(); prev(); });
window.addEventListener('resize', () => world.resize());

let idleTimer;
window.addEventListener('mousemove', () => {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 2500);
});

// ---------- start ----------

function startFromHash() {
  const m = location.hash.match(/^#(\d+)\.(\d+)$/);
  if (!m) return 0;
  const found = positions.findIndex((p) => p.si === Number(m[1]) - 1 && p.pi === Number(m[2]));
  return found >= 0 ? found : 0;
}

goTo(startFromHash(), { instant: true });

let last = performance.now();
let simTime = last / 1000;
// ?ff=N fast-forwards N seconds of animation (used for screenshots / PDF export).
function fastForward(seconds) {
  for (let i = 0; i < seconds * 30; i++) { simTime += 1 / 30; world.update(1 / 30, simTime, false); }
}
const ff = Number(new URLSearchParams(location.search).get('ff')) || 0;
if (ff) fastForward(ff);
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  simTime += dt;
  world.update(dt, simTime);
  placeLabels();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Connect polls in the background so the slideshow never waits on the network.
statusEl.textContent = '';
// Only a laptop opened with ?present=1 may claim and steer the polls.
const presenter = new URLSearchParams(location.search).get('present') === '1';
// ?clean=1 hides the status pill (used for the PDF backup).
if (new URLSearchParams(location.search).get('clean') === '1') statusEl.style.visibility = 'hidden';
connectPollSession({ sessionId: params.sessionId, demo: params.demo, claimOwner: presenter }).then((s) => {
  session = s;
  if (!s) {
    statusEl.className = 'warn';
    statusEl.textContent = '⚠ сауалнама офлайн';
  } else if (s.mode === 'memory') {
    statusEl.className = 'warn';
    statusEl.textContent = 'ДЕМО-РЕЖИМ · V — тест дауыс';
  } else if (!presenter) {
    statusEl.className = '';
    statusEl.textContent = 'қарау режимі';
  } else if (!s.isOwner) {
    statusEl.className = 'warn';
    statusEl.textContent = `⚠ «${params.sessionId}» басқа құрылғыда — ?s= өзгертіңіз`;
  } else {
    statusEl.className = 'live';
    statusEl.textContent = params.sessionId === 'lecture' ? 'тікелей' : `тікелей · ${params.sessionId}`;
  }
  if (s && s.mode === 'memory') {
    // Demo only: ?fill=N adds N random votes per poll to preview the results scene.
    const fill = Math.min(Number(new URLSearchParams(location.search).get('fill')) || 0, 60);
    (async () => {
      for (const pollId of Object.keys(POLLS)) {
        await s.setActivePoll(pollId);
        const opts = POLLS[pollId].options;
        for (let i = 0; i < fill; i++) await s.submitVote(pollId, opts[Math.floor(Math.random() * opts.length)].id, `demo-${pollId}-${i}`);
      }
      await s.setActivePoll(positions[index].step.poll || null);
    })();
  }
  if (s) {
    s.subscribe((snap) => {
      snapshot = snap;
      world.syncVotes(snap.votes);
      updatePollPanel();
      updatePadLabels();
    });
  }
  goTo(index, { instant: true }); // re-render with or without live polls
  if (ff) setTimeout(() => fastForward(ff), 50);
});
