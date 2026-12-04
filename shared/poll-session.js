// The poll session: the single seam between the slideshow / voting page and
// whatever stores the votes. Every backend exposes the same interface:
//
//   subscribe(callback) -> unsubscribe
//       callback(snapshot) where snapshot = {
//         activePoll: 'p1' | 'p2' | null,
//         votes:  { p1: [{ voterId, optionId }], p2: [...] },   // arrival order
//         counts: { p1: { none: 0, ... }, p2: { yes: 0, ... } },
//         totals: { p1: 0, p2: 0 },
//       }
//   setActivePoll(pollId | null) -> Promise<void>        (presenter only)
//   submitVote(pollId, optionId, voterId?) -> Promise<{ ok, reason? }>
//       reason: 'invalid' | 'inactive' | 'duplicate' | 'error'
//   resetVotes() -> Promise<void>                        (presenter only)
//   mode: 'memory' | 'firebase'

import { POLLS, POLL_IDS, isValidVote } from './polls.js';

// Build a snapshot from raw state: { activePoll, votes: { pollId: { voterId: optionId } } }.
// `order` keeps arrival order per poll so new votes can be animated in sequence.
export function buildSnapshot(activePoll, rawVotes, order = {}) {
  const votes = {};
  const counts = {};
  const totals = {};
  for (const pollId of POLL_IDS) {
    const byVoter = (rawVotes && rawVotes[pollId]) || {};
    const known = (order[pollId] || []).filter((id) => id in byVoter);
    const rest = Object.keys(byVoter).filter((id) => !known.includes(id));
    const ids = [...known, ...rest];
    votes[pollId] = ids
      .map((voterId) => ({ voterId, optionId: byVoter[voterId] }))
      .filter((v) => isValidVote(pollId, v.optionId));
    counts[pollId] = Object.fromEntries(POLLS[pollId].options.map((o) => [o.id, 0]));
    for (const v of votes[pollId]) counts[pollId][v.optionId] += 1;
    totals[pollId] = votes[pollId].length;
  }
  return { activePoll: activePoll || null, votes, counts, totals };
}

// Decide whether a vote may be stored. Mirrors firebase/database.rules.json.
export function checkVote(state, pollId, optionId, voterId) {
  if (!isValidVote(pollId, optionId) || !voterId) return { ok: false, reason: 'invalid' };
  if (state.activePoll !== pollId) return { ok: false, reason: 'inactive' };
  if (state.votes[pollId] && voterId in state.votes[pollId]) return { ok: false, reason: 'duplicate' };
  return { ok: true };
}

// In-memory backend: used by the tests and by the slideshow's demo mode.
export function createMemoryPollSession() {
  const state = { activePoll: null, votes: {} };
  const order = {};
  const listeners = new Set();

  const emit = () => {
    const snap = buildSnapshot(state.activePoll, state.votes, order);
    for (const fn of listeners) fn(snap);
  };

  return {
    mode: 'memory',
    subscribe(fn) {
      listeners.add(fn);
      fn(buildSnapshot(state.activePoll, state.votes, order));
      return () => listeners.delete(fn);
    },
    async setActivePoll(pollId) {
      if (pollId !== null && !POLLS[pollId]) throw new Error(`Unknown poll: ${pollId}`);
      state.activePoll = pollId;
      emit();
    },
    async submitVote(pollId, optionId, voterId) {
      const verdict = checkVote(state, pollId, optionId, voterId);
      if (!verdict.ok) return verdict;
      state.votes[pollId] = { ...(state.votes[pollId] || {}), [voterId]: optionId };
      order[pollId] = [...(order[pollId] || []), voterId];
      emit();
      return { ok: true };
    },
    async resetVotes() {
      state.votes = {};
      for (const k of Object.keys(order)) delete order[k];
      emit();
    },
  };
}
