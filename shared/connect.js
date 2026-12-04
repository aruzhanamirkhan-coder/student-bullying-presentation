// Picks the poll backend for a page.
//   ?demo=1            -> in-memory session (clearly labelled demo, never for the lecture)
//   Firebase config    -> live session
//   no config/offline  -> null (polls fall back to "raise your hands")

import { FIREBASE_CONFIG } from './firebase-config.js';
import { createMemoryPollSession } from './poll-session.js';

export const DEFAULT_SESSION = 'lecture';

export function readParams() {
  const p = new URLSearchParams(location.search);
  return {
    sessionId: (p.get('s') || DEFAULT_SESSION).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || DEFAULT_SESSION,
    demo: p.get('demo') === '1',
  };
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

export async function connectPollSession({ sessionId, demo, claimOwner = false }) {
  if (demo) return createMemoryPollSession();
  if (!FIREBASE_CONFIG) return null;
  try {
    const { createFirebasePollSession } = await import('./firebase-session.js');
    return await withTimeout(createFirebasePollSession(FIREBASE_CONFIG, sessionId, { claimOwner }), 10000);
  } catch (err) {
    console.warn('Live polls unavailable:', err);
    return null;
  }
}
