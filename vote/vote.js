import { POLLS } from '../shared/polls.js';
import { connectPollSession, readParams } from '../shared/connect.js';

const app = document.getElementById('app');
const statusEl = document.getElementById('status');
const dot = document.getElementById('dot');

// Small friendly face that matches the 3D characters on the big screen.
function face(mood = 'happy', color = '#2ec4b6') {
  const mouth = {
    happy: 'M30 52 Q42 62 54 52',
    wait: 'M33 55 L51 55',
    sad: 'M30 58 Q42 49 54 58',
  }[mood];
  return `<svg class="face" viewBox="0 0 84 84" aria-hidden="true">
    <circle cx="42" cy="42" r="38" fill="${color}"/>
    <circle cx="31" cy="38" r="4.5" fill="#0a0f1f"/><circle cx="53" cy="38" r="4.5" fill="#0a0f1f"/>
    <path d="${mouth}" stroke="#0a0f1f" stroke-width="4" fill="none" stroke-linecap="round"/>
  </svg>`;
}

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function render(html) { app.innerHTML = html; }

function showOffline() {
  dot.classList.remove('live');
  statusEl.textContent = 'Байланыс жоқ';
  render(`${face('sad', '#6b7280')}
    <h1>Байланыс орнатылмады</h1>
    <p class="sub">Интернетті тексеріп, бетті жаңартыңыз. Болмаса — сұраққа қол көтеріп жауап беріңіз.</p>`);
}

function showWaiting() {
  render(`${face('wait', '#9fb4d8')}
    <h1>Келесі сұрақты күтіңіз</h1>
    <p class="sub">Бетті жаппаңыз — сұрақ осында өзі шығады.</p>`);
}

function showVoted(pollId, optionId) {
  const opt = POLLS[pollId].options.find((o) => o.id === optionId);
  render(`<div class="done">
    ${face('happy', opt ? opt.color : '#2ec4b6')}
    <div class="check">✓</div>
    <h1>Дауысыңыз есептелді!</h1>
    ${opt ? `<span class="chip">${escapeHtml(opt.label)}</span>` : ''}
    <p class="sub" style="margin-top:18px">Экранға қараңыз — сіздің кейіпкеріңіз сонда.</p>
  </div>`);
}

function showQuestion(session, pollId) {
  const poll = POLLS[pollId];
  render(`${face('happy')}
    <h1>${escapeHtml(poll.question)}</h1>
    <div class="options">
      ${poll.options.map((o) => `<button class="opt" style="--c:${o.color}" data-id="${o.id}">${escapeHtml(o.label)}</button>`).join('')}
    </div>`);
  app.querySelectorAll('button.opt').forEach((btn) => {
    btn.addEventListener('click', async () => {
      app.querySelectorAll('button.opt').forEach((b) => { b.disabled = true; });
      const optionId = btn.dataset.id;
      const res = await session.submitVote(pollId, optionId);
      if (res.ok || res.reason === 'duplicate') {
        rememberVote(pollId, res.ok ? optionId : (session.myVote && session.myVote(pollId)));
        showVoted(pollId, res.ok ? optionId : session.myVote && session.myVote(pollId));
      } else if (res.reason === 'inactive') {
        showWaiting();
      } else {
        app.querySelectorAll('button.opt').forEach((b) => { b.disabled = false; });
      }
    });
  });
}

const VOTED_KEY = 'bullying-poll-votes';
function rememberVote(pollId, optionId) {
  try {
    const all = JSON.parse(localStorage.getItem(VOTED_KEY) || '{}');
    all[`${params.sessionId}:${pollId}`] = optionId;
    localStorage.setItem(VOTED_KEY, JSON.stringify(all));
  } catch { /* storage unavailable: the server still enforces one vote */ }
}

const params = readParams();

if (params.demo) {
  statusEl.textContent = 'Демо';
  render(`${face('wait', '#9fb4d8')}<h1>Демо-режим</h1><p class="sub">Бұл бет тек нақты сауалнамада жұмыс істейді.</p>`);
} else {
  const session = await connectPollSession({ sessionId: params.sessionId });
  if (!session) {
    showOffline();
  } else {
    dot.classList.add('live');
    statusEl.textContent = 'Тікелей эфир';
    let shown = null;
    session.subscribe((snap) => {
      const pollId = snap.activePoll;
      const mine = pollId && session.myVote ? session.myVote(pollId) : null;
      const key = `${pollId}:${mine || ''}`;
      if (key === shown) return; // avoid re-rendering on every incoming vote
      shown = key;
      if (!pollId) showWaiting();
      else if (mine) showVoted(pollId, mine);
      else showQuestion(session, pollId);
    });
  }
}
