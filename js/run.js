// Run state: one straight ladder of matches, lives, saving.
import { LADDER } from './genome.js';

export const START_LIVES = 3;
export const MAX_LIVES = 3;

export function newRun(seed = (Math.random() * 2 ** 32) >>> 0) {
  return {
    seed, idx: 0, lives: START_LIVES, match: null,
    revealed: {},   // opponent idx -> quirk keys the player has discovered
    memory: {},     // opponent idx -> what that opponent learned about you (survives rematches)
    attempts: {},   // opponent idx -> tries
    stats: { hands: 0, handsWon: 0, wins: 0, losses: 0, biggestPot: 0, allInsWon: 0, startedAt: Date.now() },
  };
}
export const runLength = () => LADDER.length;

const KEY = 'allin-descent.v2';
export function loadAll() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
export function saveAll(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
}
export const defaultMeta = () => ({ runs: 0, wins: 0, best: 0, hands: 0, biggestPot: 0, sound: true, haptics: true, pace: 1, seenHelp: false });
