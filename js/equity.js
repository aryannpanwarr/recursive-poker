import { evalHand } from './cards.js';
import { PCT, EQ } from './preflop-data.js';

export function classKey(a, b) {
  let r1 = a >> 2, r2 = b >> 2;
  if (r1 < r2) [r1, r2] = [r2, r1];
  if (r1 === r2) return r1 * 13 + r2;
  return (a & 3) === (b & 3) ? r1 * 13 + r2 : r2 * 13 + r1;
}
// 0 = best hand (AA) .. 1 = worst (72o)
export const handPct = (a, b) => PCT[classKey(a, b)];
export const preflopEq = (a, b) => EQ[classKey(a, b)];

const rnd = (n) => (Math.random() * n) | 0;

// Equity of `hole` vs an opponent holding a hand from the top `rangeTop` fraction.
export function equityVsRange(hole, board, rangeTop = 1, iters = 400) {
  const used = new Set([...hole, ...board]);
  const deck = [];
  for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  const D = deck.length;
  let score = 0;
  const b = new Array(5);
  for (let i = 0; i < iters; i++) {
    let o1, o2, tries = 0;
    do {
      const i1 = rnd(D); let i2 = rnd(D - 1); if (i2 >= i1) i2++;
      o1 = deck[i1]; o2 = deck[i2]; tries++;
    } while (rangeTop < 1 && handPct(o1, o2) > rangeTop && tries < 40);
    for (let k = 0; k < board.length; k++) b[k] = board[k];
    let n = board.length;
    while (n < 5) {
      const c = deck[rnd(D)];
      if (c === o1 || c === o2) continue;
      let dup = false; for (let k = board.length; k < n; k++) if (b[k] === c) { dup = true; break; }
      if (!dup) b[n++] = c;
    }
    const me = evalHand([hole[0], hole[1], ...b]), op = evalHand([o1, o2, ...b]);
    score += me > op ? 1 : me === op ? 0.5 : 0;
  }
  return score / iters;
}

// Equity of two known hands. Exact from the flop on, Monte Carlo preflop.
export function headsUpEquity(h0, h1, board) {
  const used = new Set([...h0, ...h1, ...board]);
  const deck = [];
  for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
  let s0 = 0, n = 0;
  const tally = (bd) => {
    const a = evalHand([...h0, ...bd]), b = evalHand([...h1, ...bd]);
    s0 += a > b ? 1 : a === b ? 0.5 : 0; n++;
  };
  const need = 5 - board.length;
  if (need === 0) tally(board);
  else if (need === 1) for (const c of deck) tally([...board, c]);
  else if (need === 2) {
    for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) tally([...board, deck[i], deck[j]]);
  } else {
    const d = deck.slice();
    for (let it = 0; it < 4000; it++) {
      for (let k = 0; k < need; k++) { const j = k + rnd(d.length - k); [d[k], d[j]] = [d[j], d[k]]; }
      tally([...board, ...d.slice(0, need)]);
    }
  }
  const e = s0 / n;
  return [e, 1 - e];
}
