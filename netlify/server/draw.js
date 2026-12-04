import crypto from "node:crypto";

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Computes a server-side Secret Santa derangement respecting bidirectional exclusions.
 * Returns a map { [giverId]: receiverId } or null if no valid draw exists.
 */
export function computeDerangement(memberIds, exclusions = []) {
  const n = memberIds.length;
  if (n < 2) return null;

  const blocked = new Map();
  for (const id of memberIds) {
    blocked.set(id, new Set([id]));
  }
  for (const ex of exclusions) {
    if (blocked.has(ex.a) && blocked.has(ex.b)) {
      blocked.get(ex.a).add(ex.b);
      blocked.get(ex.b).add(ex.a);
    }
  }

  // Build randomized candidate lists per giver and sort most-constrained first
  const candidates = new Map();
  for (const id of memberIds) {
    const allowed = memberIds.filter((other) => !blocked.get(id).has(other));
    if (allowed.length === 0) return null;
    candidates.set(id, shuffle(allowed));
  }

  const order = [...memberIds].sort(
    (a, b) => candidates.get(a).length - candidates.get(b).length
  );

  const assignment = {};
  const usedReceivers = new Set();

  function backtrack(idx) {
    if (idx === order.length) return true;
    const giver = order[idx];
    for (const receiver of candidates.get(giver)) {
      if (usedReceivers.has(receiver)) continue;
      assignment[giver] = receiver;
      usedReceivers.add(receiver);
      if (backtrack(idx + 1)) return true;
      usedReceivers.delete(receiver);
      delete assignment[giver];
    }
    return false;
  }

  if (!backtrack(0)) return null;
  return assignment;
}
