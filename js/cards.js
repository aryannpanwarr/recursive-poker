// Cards are ints 0..51: rank = c >> 2 (0 = deuce .. 12 = ace), suit = c & 3.
export const RANKS = '23456789TJQKA';
export const SUIT_SYM = ['♠', '♥', '♦', '♣'];
export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;
export const isRed = (c) => (c & 3) === 1 || (c & 3) === 2;
export const rankLabel = (r) => (r === 8 ? '10' : RANKS[r]);
export const cardName = (c) => rankLabel(rankOf(c)) + SUIT_SYM[suitOf(c)];
export const freshDeck = () => Array.from({ length: 52 }, (_, i) => i);

const B = 16 ** 5;
function straightHigh(mask) {
  for (let h = 12; h >= 4; h--) { const m = 0x1f << (h - 4); if ((mask & m) === m) return h; }
  return (mask & 0x100f) === 0x100f ? 3 : -1; // wheel
}
function pack(cat, ranks) {
  let v = cat;
  for (let i = 0; i < 5; i++) v = v * 16 + ((ranks[i] ?? -1) + 1);
  return v;
}
function topBits(mask, n) { const o = []; for (let r = 12; r >= 0 && o.length < n; r--) if (mask & (1 << r)) o.push(r); return o; }
function kick(rc, ex, n) { const o = []; for (let r = 12; r >= 0 && o.length < n; r--) if (rc[r] > 0 && !ex.includes(r)) o.push(r); return o; }

// Score of the best 5-card hand among 5..7 cards. Higher is better.
export function evalHand(cards) {
  const rc = new Array(13).fill(0), sm = [0, 0, 0, 0], sc = [0, 0, 0, 0];
  let all = 0;
  for (const c of cards) { const r = c >> 2, s = c & 3; rc[r]++; sm[s] |= 1 << r; sc[s]++; all |= 1 << r; }
  let fs = -1;
  for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
  if (fs >= 0) { const sh = straightHigh(sm[fs]); if (sh >= 0) return pack(8, [sh]); }
  let quad = -1; const trips = [], pairs = [];
  for (let r = 12; r >= 0; r--) {
    if (rc[r] === 4) quad = r; else if (rc[r] === 3) trips.push(r); else if (rc[r] === 2) pairs.push(r);
  }
  if (quad >= 0) return pack(7, [quad, kick(rc, [quad], 1)[0]]);
  if (trips.length && (trips.length > 1 || pairs.length)) {
    const p = trips.length > 1 ? Math.max(trips[1], pairs[0] ?? -1) : pairs[0];
    return pack(6, [trips[0], p]);
  }
  if (fs >= 0) return pack(5, topBits(sm[fs], 5));
  const sh = straightHigh(all);
  if (sh >= 0) return pack(4, [sh]);
  if (trips.length) return pack(3, [trips[0], ...kick(rc, [trips[0]], 2)]);
  if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], ...kick(rc, [pairs[0], pairs[1]], 1)]);
  if (pairs.length) return pack(1, [pairs[0], ...kick(rc, [pairs[0]], 3)]);
  return pack(0, kick(rc, [], 5));
}

export const category = (score) => Math.floor(score / B);
const digit = (score, i) => (Math.floor(score / 16 ** (4 - i)) % 16) - 1;
const PLURAL = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
const SINGLE = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];
export const CATEGORY_NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];

export function handName(score) {
  const c = category(score), a = digit(score, 0), b = digit(score, 1);
  switch (c) {
    case 0: return `${SINGLE[a]} high`;
    case 1: return `Pair of ${PLURAL[a]}`;
    case 2: return `Two Pair, ${PLURAL[a]} & ${PLURAL[b]}`;
    case 3: return `Three ${PLURAL[a]}`;
    case 4: return `Straight, ${SINGLE[a]} high`;
    case 5: return `Flush, ${SINGLE[a]} high`;
    case 6: return `Full House, ${PLURAL[a]} full of ${PLURAL[b]}`;
    case 7: return `Four ${PLURAL[a]}`;
    case 8: return a === 12 ? 'Royal Flush' : `Straight Flush, ${SINGLE[a]} high`;
  }
  return '';
}

export function holeName([x, y]) {
  let a = rankOf(x), b = rankOf(y);
  if (a < b) [a, b] = [b, a];
  if (a === b) return `Pocket ${PLURAL[a]}`;
  return `${rankLabel(a)}-${rankLabel(b)} ${suitOf(x) === suitOf(y) ? 'suited' : 'offsuit'}`;
}

// The 5 cards that make the best hand (for showdown highlights).
export function best5(cards) {
  let best = -1, bestSet = cards.slice(0, 5);
  const n = cards.length;
  const rec = (start, chosen) => {
    if (chosen.length === 5) {
      const s = evalHand(chosen);
      if (s > best) { best = s; bestSet = chosen.slice(); }
      return;
    }
    for (let i = start; i < n; i++) { chosen.push(cards[i]); rec(i + 1, chosen); chosen.pop(); }
  };
  rec(0, []);
  return bestSet;
}
