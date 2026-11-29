// Evolutionary search for the strongest genome under the Recursive Poker ante rules.
// Fitness = chips won per hand, as % of starting stack, vs a fixed field of generated
// opponents. Duplicate dealing (same cards, seats swapped) cancels most card luck.
// Each hand samples a hand number (so the ante % follows the real schedule) and a stack split.
// Usage: node tools/evolve-ante.mjs GENS SEED
import { playHand, forcedBets } from '../js/engine.js';
import { Bot, newModel, updateModel } from '../js/bot.js';
import { makeOpponent } from '../js/genome.js';
import { shuffle, mulberry32 } from '../js/rng.js';
import { freshDeck } from '../js/cards.js';
const KEYS = { loose: [.2, .98], agg: [.1, .98], bluff: [0, .5], sticky: [-.08, .15], trap: [0, .35], cbet: [0, 1], size: [.3, 1.3], threeBet: [.02, .4] };
const clamp = (x, [a, b]) => Math.max(a, Math.min(b, x));
const FIELD = [];
for (let i = 0; FIELD.length < 16; i++) FIELD.push(makeOpponent(777 + i, [0, 1, 2, 3, 4, 6, 9, 11][i % 8]));
const mk = (g) => ({ idx: -1, kind: 'boss', quirks: [], lines: {}, phases: [{ sizeVar: .1, adapt: .8, err: .02, tiltRes: 1, shoveBB: 12, ...g }] });
const SPLITS = [[1000, 1000], [700, 1300], [1300, 700], [450, 1550], [1550, 450]];
export async function fitness(g, hands = 40, seed = 1) {
  let won = 0, n = 0;
  for (let f = 0; f < FIELD.length; f++) {
    const models = [newModel(), newModel()];
    const me = new Bot(mk(g)), op = new Bot(FIELD[f]);
    for (let h = 0; h < hands; h++) {
      const rng = mulberry32(seed * 1e6 + f * 1e4 + h);
      const handNo = Math.floor(rng() * 18);
      const split = SPLITS[Math.floor(rng() * SPLITS.length)];
      const deck = shuffle(freshDeck(), rng);
      for (const seat of [0, 1]) {
        const bots = seat === 0 ? [me, op] : [op, me];
        const stacks = seat === 0 ? split.slice() : [split[1], split[0]];
        const io = { event: async () => {}, act: async (p, v) => bots[p].decide(v, models[bots[p] === me ? 1 : 0]) };
        const r = await playHand({ stacks, button: h % 2, ...forcedBets(stacks, handNo), deck, io });
        won += (r.stacks[seat] - stacks[seat]) / 1000; n++;
        updateModel(models[1], r.log, 1 - seat);
      }
    }
  }
  return won / n * 100; // % of a 1000 stack won per hand
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const GENS = +(process.argv[2] || 8), SEED = +(process.argv[3] || 1);
  let s = SEED; const rnd = (a, b) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); };
  let pop = Array.from({ length: 14 }, () => Object.fromEntries(Object.entries(KEYS).map(([k, r]) => [k, rnd(...r)])));
  pop.push({ loose: .85, agg: .45, bluff: .14, sticky: -.06, trap: .2, cbet: .5, size: 1.05, threeBet: .33 }); // old blind-game optimum
  let best = null;
  for (let gen = 0; gen < GENS; gen++) {
    const scored = [];
    for (const g of pop) scored.push({ g, f: await fitness(g, 30, SEED * 100 + gen + 1) });
    scored.sort((a, b) => b.f - a.f);
    best = scored[0];
    console.log(`gen ${gen}: best ${best.f.toFixed(2)}  median ${scored[7].f.toFixed(2)}  `, JSON.stringify(Object.fromEntries(Object.entries(best.g).map(([k, v]) => [k, +v.toFixed(3)]))));
    const elite = scored.slice(0, 5).map((x) => x.g);
    pop = [...elite];
    while (pop.length < 15) {
      const a = elite[Math.floor(rnd(0, elite.length))], b = elite[Math.floor(rnd(0, elite.length))];
      const child = {};
      for (const [k, r] of Object.entries(KEYS)) {
        let v = rnd(0, 1) < 0.5 ? a[k] : b[k];
        if (rnd(0, 1) < 0.4) v += (rnd(0, 1) - 0.5) * (r[1] - r[0]) * 0.25;
        child[k] = clamp(v, r);
      }
      pop.push(child);
    }
  }
  console.log('FINAL', (await fitness(best.g, 80, 4242)).toFixed(2), JSON.stringify(best.g));
}
