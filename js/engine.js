// Heads-up No-Limit Hold'em hand engine. Pure rules, no UI.
// io.event(type, state) and io.act(p, view) are async hooks supplied by the caller.
import { evalHand, best5, handName } from './cards.js';
import { headsUpEquity } from './equity.js';

// Recursive Poker rule: no blinds. Every hand each player antes a % of their own stack
// (dead money, never refunded). The minimum bet is the smaller of the two antes.
// Ramp schedules (handNo starts at 0):
//   'step1'  +1% every hand            1,2,3,…,10
//   'step2'  +1% every 2 hands         1,1,2,2,…,10
//   'hybrid' slow then fast            1,1,2,2,3,3,4,4,5,5,6,7,8,9,10
export const ANTE_MAX = 10;
export let ANTE_MODE = 'hybrid';
export const setAnteMode = (m) => { ANTE_MODE = m; };
export function antePct(handNo) {
  let p;
  if (ANTE_MODE === 'step1') p = 1 + handNo;
  else if (ANTE_MODE === 'step2') p = 1 + Math.floor(handNo / 2);
  else p = handNo < 10 ? 1 + Math.floor(handNo / 2) : 6 + (handNo - 10);
  return Math.min(ANTE_MAX, p);
}
export function forcedBets(stacks, handNo) {
  const r = antePct(handNo) / 100;
  const ante = stacks.map((s) => Math.min(s, Math.max(1, Math.round(s * r))));
  return { sb: 0, bb: Math.min(...ante), ante, pct: antePct(handNo) };
}

export async function playHand({ stacks, button, sb, bb, ante = 0, deck, io }) {
  const S = {
    stacks: stacks.slice(), button, sb, bb, ante, board: [], hole: [[], []],
    pot: 0, bets: [0, 0], contrib: [0, 0], street: 0, folded: -1, log: [], allIn: false, allInEq: null,
  };
  let di = 0;
  const draw = () => deck[di++];
  S.hole[0] = [draw(), draw()];
  S.hole[1] = [draw(), draw()];
  const bbP = 1 - button;

  await io.event('start', S);
  if (ante) {
    // Antes are dead money: straight into the pot, unequal amounts are not refunded.
    for (const p of [0, 1]) put(S, p, Math.min(ante[p], S.stacks[p]));
    await io.event('blinds', S);
    S.pot += S.bets[0] + S.bets[1];
    S.bets = [0, 0];
    await io.event('collect', S);
  } else {
    put(S, button, Math.min(sb, S.stacks[button]));
    put(S, bbP, Math.min(bb, S.stacks[bbP]));
    await io.event('blinds', S);
  }
  await io.event('deal', S);
  // With antes only, nobody has bet yet: the non-button player acts first, as on later streets.
  if (!(ante && (S.stacks[0] === 0 || S.stacks[1] === 0))) await round(S, ante ? bbP : button, io);

  for (let st = 1; st <= 3 && S.folded < 0; st++) {
    await collect(S, io);
    if (S.stacks[0] === 0 || S.stacks[1] === 0) break;
    S.street = st;
    const n = st === 1 ? 3 : 1;
    for (let i = 0; i < n; i++) S.board.push(draw());
    await io.event('board', S);
    await round(S, bbP, io);
  }
  await collect(S, io);

  const result = { winner: -1, pot: S.pot, folded: S.folded, showdown: false, scores: null, names: null, best: null };
  if (S.folded >= 0) {
    result.winner = 1 - S.folded;
    S.stacks[result.winner] += S.pot;
  } else {
    if (S.board.length < 5) {
      S.allIn = true;
      S.allInEq = headsUpEquity(S.hole[0], S.hole[1], S.board);
      await io.event('reveal', S);
      while (S.board.length < 5) {
        const n = S.board.length === 0 ? 3 : 1;
        for (let i = 0; i < n; i++) S.board.push(draw());
        S.street = S.board.length === 3 ? 1 : S.board.length === 4 ? 2 : 3;
        S.eq = headsUpEquity(S.hole[0], S.hole[1], S.board);
        await io.event('runout', S);
      }
    }
    const sc = [0, 1].map((p) => evalHand([...S.hole[p], ...S.board]));
    result.showdown = true;
    result.scores = sc;
    result.names = sc.map(handName);
    result.best = [0, 1].map((p) => best5([...S.hole[p], ...S.board]));
    if (sc[0] === sc[1]) {
      const half = Math.floor(S.pot / 2);
      S.stacks[button] += half;
      S.stacks[bbP] += S.pot - half;
    } else {
      result.winner = sc[0] > sc[1] ? 0 : 1;
      S.stacks[result.winner] += S.pot;
    }
  }
  result.stacks = S.stacks.slice();
  result.hole = S.hole; result.board = S.board; result.log = S.log;
  result.allIn = S.allIn; result.allInEq = S.allInEq; result.contrib = S.contrib.slice();
  S.result = result;
  await io.event('result', S);
  return result;
}

function put(S, p, amt) {
  S.stacks[p] -= amt; S.bets[p] += amt; S.contrib[p] += amt;
}

async function collect(S, io) {
  if (S.bets[0] === 0 && S.bets[1] === 0) return;
  // Return any uncalled part of a bet.
  const hi = S.bets[0] > S.bets[1] ? 0 : 1, lo = 1 - hi;
  const excess = S.bets[hi] - S.bets[lo];
  if (excess > 0) {
    S.bets[hi] -= excess; S.stacks[hi] += excess; S.contrib[hi] -= excess;
    await io.event('refund', { ...S, refund: { p: hi, amt: excess } });
  }
  S.pot += S.bets[0] + S.bets[1];
  S.bets = [0, 0];
  await io.event('collect', S);
}

export function legalFor(S, p, cur, minInc) {
  const o = 1 - p;
  const toCall = Math.max(0, cur - S.bets[p]);
  const stack = S.stacks[p];
  const maxTo = Math.min(S.bets[p] + stack, S.bets[o] + S.stacks[o]);
  const canRaise = stack > toCall && S.stacks[o] > 0 && maxTo > cur;
  const minTo = Math.min(cur + minInc, maxTo);
  return { toCall, callAmt: Math.min(toCall, stack), canCheck: toCall === 0, canRaise, minTo, maxTo };
}

async function round(S, first, io) {
  let cur = Math.max(S.bets[0], S.bets[1]);
  let minInc = S.bb;
  const acted = [false, false];
  let p = first;
  for (let guard = 0; guard < 200; guard++) {
    const o = 1 - p;
    const toCall = cur - S.bets[p];
    if (S.stacks[p] > 0 && (toCall > 0 || (!acted[p] && S.stacks[o] > 0))) {
      const legal = legalFor(S, p, cur, minInc);
      const view = {
        me: p, hole: S.hole[p], board: S.board.slice(), street: S.street,
        pot: S.pot + S.bets[0] + S.bets[1], myBet: S.bets[p], oppBet: S.bets[o],
        myStack: S.stacks[p], oppStack: S.stacks[o], bb: S.bb, sb: S.sb, ante: S.ante, button: S.button === p,
        log: S.log, ...legal,
      };
      const a = (await io.act(p, view, S)) || { type: 'fold' };
      let entry;
      if (a.type === 'fold' && !legal.canCheck) {
        S.folded = p;
        entry = { p, street: S.street, type: 'fold' };
      } else if (a.type === 'raise' && legal.canRaise) {
        const to = Math.max(legal.minTo, Math.min(legal.maxTo, Math.round(a.to)));
        const inc = to - cur;
        put(S, p, to - S.bets[p]);
        if (inc >= minInc) minInc = inc;
        const type = cur === 0 ? 'bet' : 'raise';
        cur = to;
        acted[0] = acted[1] = false;
        entry = { p, street: S.street, type, to, amt: to, allIn: S.stacks[p] === 0 };
      } else if (toCall > 0) {
        const amt = Math.min(toCall, S.stacks[p]);
        put(S, p, amt);
        entry = { p, street: S.street, type: 'call', amt, allIn: S.stacks[p] === 0 };
      } else {
        entry = { p, street: S.street, type: 'check' };
      }
      S.log.push(entry);
      await io.event('action', { ...S, action: entry });
      if (S.folded >= 0) return;
    }
    acted[p] = true;
    const lo = S.bets[0] < S.bets[1] ? 0 : 1;
    if (acted[0] && acted[1] && (S.bets[0] === S.bets[1] || S.stacks[lo] === 0)) return;
    p = o;
  }
  throw new Error('betting round did not terminate');
}
