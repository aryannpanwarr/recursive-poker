// Evolutionary search for the strongest genome under this bot brain.
// Fitness = chips won per hand (in bb) vs a fixed field of random opponents, duplicate-dealt.
import { playHand } from '../js/engine.js';
import { Bot, newModel, updateModel } from '../js/bot.js';
import { makeOpponent } from '../js/genome.js';
import { shuffle, mulberry32 } from '../js/rng.js';
import { freshDeck } from '../js/cards.js';
const KEYS = { loose: [.2, .98], agg: [.1, .98], bluff: [0, .5], sticky: [-.08, .15], trap: [0, .35], cbet: [0, 1], size: [.3, 1.2], threeBet: [.02, .35], shoveBB: [6, 20] };
const clamp = (x, [a, b]) => Math.max(a, Math.min(b, x));
const FIELD = [];
for (let i = 0; FIELD.length < 16; i++) { const o = makeOpponent(777 + i, i % 3 === 0 ? 2 : 1); FIELD.push(o); }
const mk = (g) => ({ idx: -1, kind: 'boss', quirks: [], lines: {}, phases: [{ sizeVar: .1, adapt: .8, err: .02, tiltRes: 1, ...g }] });
async function fitness(g, hands = 60, seed = 1) {
  let won = 0, n = 0;
  for (let f = 0; f < FIELD.length; f++) {
    const models = [newModel(), newModel()];
    const me = new Bot(mk(g)), op = new Bot(FIELD[f]);
    for (let h = 0; h < hands; h++) {
      const depth = [25, 40, 60, 100][h % 4] * 20;
      const deck = shuffle(freshDeck(), mulberry32(seed * 1e6 + f * 1e4 + h));
      for (const seat of [0, 1]) { // duplicate: same cards, swap seats
        const bots = seat === 0 ? [me, op] : [op, me];
        const io = { event: async () => {}, act: async (p, v) => bots[p].decide(v, models[bots[p] === me ? 1 : 0]) };
        const r = await playHand({ stacks: [depth, depth], button: h % 2, sb: 10, bb: 20, deck, io });
        const mySeat = seat === 0 ? 0 : 1;
        won += (r.stacks[mySeat] - depth) / 20; n++;
        updateModel(models[1], r.log, 1 - mySeat); // what "me" learns about the opponent
      }
    }
  }
  return won / n * 100; // bb per 100 hands
}
const rnd = (a, b) => a + Math.random() * (b - a);
let pop = Array.from({ length: 14 }, () => Object.fromEntries(Object.entries(KEYS).map(([k, r]) => [k, rnd(...r)])));
pop.push({ loose: .74, agg: .68, bluff: .23, sticky: 0, trap: .1, cbet: .6, size: .7, threeBet: .15, shoveBB: 12 });
const GENS = +(process.argv[2] || 8);
let best = null;
for (let gen = 0; gen < GENS; gen++) {
  const scored = [];
  for (const g of pop) scored.push({ g, f: await fitness(g, 40, gen + 1) });
  scored.sort((a, b) => b.f - a.f);
  best = scored[0];
  console.log(`gen ${gen}: best ${best.f.toFixed(1)} bb/100  median ${scored[7].f.toFixed(1)}  `, JSON.stringify(Object.fromEntries(Object.entries(best.g).map(([k, v]) => [k, +v.toFixed(3)]))));
  const elite = scored.slice(0, 5).map((s) => s.g);
  pop = [...elite];
  while (pop.length < 15) {
    const a = elite[(Math.random() * elite.length) | 0], b = elite[(Math.random() * elite.length) | 0];
    const child = {};
    for (const [k, r] of Object.entries(KEYS)) {
      let v = Math.random() < 0.5 ? a[k] : b[k];
      if (Math.random() < 0.4) v += (Math.random() - 0.5) * (r[1] - r[0]) * 0.25;
      child[k] = clamp(v, r);
    }
    pop.push(child);
  }
}
console.log('FINAL check (more hands):', (await fitness(best.g, 120, 99)).toFixed(1), 'bb/100');
console.log(JSON.stringify(best.g));
