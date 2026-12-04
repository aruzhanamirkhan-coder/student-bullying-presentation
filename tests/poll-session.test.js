import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPollSession } from '../shared/poll-session.js';

function latest(session) {
  let snap;
  session.subscribe((s) => { snap = s; });
  return () => snap;
}

test('counts votes per option for the active poll', async () => {
  const s = createMemoryPollSession();
  const snap = latest(s);
  await s.setActivePoll('p1');
  await s.submitVote('p1', 'silent', 'a');
  await s.submitVote('p1', 'silent', 'b');
  await s.submitVote('p1', 'acted', 'c');
  assert.deepEqual(snap().counts.p1, { none: 0, acted: 1, silent: 2, unaware: 0 });
  assert.equal(snap().totals.p1, 3);
});

test('keeps votes in arrival order', async () => {
  const s = createMemoryPollSession();
  const snap = latest(s);
  await s.setActivePoll('p2');
  await s.submitVote('p2', 'no', 'zed');
  await s.submitVote('p2', 'yes', 'amy');
  assert.deepEqual(snap().votes.p2.map((v) => v.voterId), ['zed', 'amy']);
});

test('the same device can vote only once per poll', async () => {
  const s = createMemoryPollSession();
  const snap = latest(s);
  await s.setActivePoll('p1');
  assert.deepEqual(await s.submitVote('p1', 'none', 'a'), { ok: true });
  assert.deepEqual(await s.submitVote('p1', 'acted', 'a'), { ok: false, reason: 'duplicate' });
  assert.equal(snap().counts.p1.none, 1);
  assert.equal(snap().counts.p1.acted, 0);
});

test('rejects unknown options and unknown polls', async () => {
  const s = createMemoryPollSession();
  await s.setActivePoll('p1');
  assert.equal((await s.submitVote('p1', 'yes', 'a')).reason, 'invalid');
  assert.equal((await s.submitVote('p9', 'none', 'a')).reason, 'invalid');
});

test('rejects votes when the poll is not active', async () => {
  const s = createMemoryPollSession();
  const snap = latest(s);
  assert.equal((await s.submitVote('p1', 'none', 'a')).reason, 'inactive');
  await s.setActivePoll('p2');
  assert.equal((await s.submitVote('p1', 'none', 'a')).reason, 'inactive');
  await s.setActivePoll(null);
  assert.equal((await s.submitVote('p2', 'yes', 'a')).reason, 'inactive');
  assert.equal(snap().totals.p1 + snap().totals.p2, 0);
});

test('changing the active poll reaches every subscriber', async () => {
  const s = createMemoryPollSession();
  const seenA = [];
  const seenB = [];
  s.subscribe((snap) => seenA.push(snap.activePoll));
  s.subscribe((snap) => seenB.push(snap.activePoll));
  await s.setActivePoll('p1');
  await s.setActivePoll(null);
  assert.deepEqual(seenA, [null, 'p1', null]);
  assert.deepEqual(seenB, [null, 'p1', null]);
});

test('votes survive switching polls and reset clears them', async () => {
  const s = createMemoryPollSession();
  const snap = latest(s);
  await s.setActivePoll('p1');
  await s.submitVote('p1', 'none', 'a');
  await s.setActivePoll('p2');
  await s.submitVote('p2', 'yes', 'a');
  assert.equal(snap().totals.p1, 1);
  assert.equal(snap().totals.p2, 1);
  await s.resetVotes();
  assert.equal(snap().totals.p1, 0);
  assert.equal(snap().totals.p2, 0);
});
