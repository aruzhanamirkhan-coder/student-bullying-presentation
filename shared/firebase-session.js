// Firebase Realtime Database backend for the poll session (same interface as
// createMemoryPollSession). Voters and the presenter sign in anonymously; the
// anonymous user id is the voter id, so one browser = one vote per poll.

import { POLLS, isValidVote } from './polls.js';
import { buildSnapshot } from './poll-session.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

export async function createFirebasePollSession(config, sessionId, { claimOwner = false } = {}) {
  const [{ initializeApp }, authMod, dbMod] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-database.js`),
  ]);
  const { getAuth, signInAnonymously } = authMod;
  const { getDatabase, ref, onValue, set, remove, get } = dbMod;

  const app = initializeApp(config, `poll-${sessionId}`);
  const auth = getAuth(app);
  const { user } = await signInAnonymously(auth);
  const uid = user.uid;
  const db = getDatabase(app);
  const root = `sessions/${sessionId}`;

  let isOwner = false;
  if (claimOwner) {
    const ownerSnap = await get(ref(db, `${root}/owner`));
    if (!ownerSnap.exists()) {
      try {
        await set(ref(db, `${root}/owner`), uid);
        isOwner = true;
      } catch {
        isOwner = false; // someone claimed it a moment earlier
      }
    } else {
      isOwner = ownerSnap.val() === uid;
    }
  }

  let lastRaw = { activePoll: null, votes: {} };
  const order = {};

  const toSnapshot = (raw) => {
    for (const pollId of Object.keys(POLLS)) {
      const ids = Object.keys((raw.votes && raw.votes[pollId]) || {});
      const seen = order[pollId] || [];
      order[pollId] = [...seen.filter((id) => ids.includes(id)), ...ids.filter((id) => !seen.includes(id))];
    }
    return buildSnapshot(raw.activePoll, raw.votes, order);
  };

  return {
    mode: 'firebase',
    uid,
    isOwner,
    subscribe(fn) {
      return onValue(ref(db, root), (snap) => {
        const val = snap.val() || {};
        lastRaw = { activePoll: val.activePoll || null, votes: val.votes || {} };
        fn(toSnapshot(lastRaw));
      });
    },
    async setActivePoll(pollId) {
      if (!isOwner) return;
      if (pollId === null) await remove(ref(db, `${root}/activePoll`));
      else await set(ref(db, `${root}/activePoll`), pollId);
    },
    async submitVote(pollId, optionId) {
      if (!isValidVote(pollId, optionId)) return { ok: false, reason: 'invalid' };
      if (lastRaw.votes[pollId] && uid in lastRaw.votes[pollId]) return { ok: false, reason: 'duplicate' };
      if (lastRaw.activePoll !== pollId) return { ok: false, reason: 'inactive' };
      try {
        await set(ref(db, `${root}/votes/${pollId}/${uid}`), optionId);
        return { ok: true };
      } catch {
        // The rules refused it: either already voted or the poll just closed.
        const mine = await get(ref(db, `${root}/votes/${pollId}/${uid}`)).catch(() => null);
        return { ok: false, reason: mine && mine.exists() ? 'duplicate' : 'inactive' };
      }
    },
    myVote(pollId) {
      return (lastRaw.votes[pollId] && lastRaw.votes[pollId][uid]) || null;
    },
    async resetVotes() {
      if (!isOwner) return;
      await remove(ref(db, `${root}/votes`));
    },
  };
}
