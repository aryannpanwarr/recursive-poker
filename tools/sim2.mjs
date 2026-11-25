import { playHand } from '../js/engine.js';
import { Bot, newModel, updateModel } from '../js/bot.js';
import { makeOpponent, LADDER } from '../js/genome.js';
import { shuffle, mulberry32 } from '../js/rng.js';
import { freshDeck } from '../js/cards.js';
// Baseline "decent human": a fixed balanced genome, no quirks, no adaptation.
const base = { idx: -1, kind: 'reg', quirks: [], lines: {}, phases: [{ loose: .65, agg: .55, bluff: .15, sticky: .02, trap: .08, cbet: .6, size: .65, sizeVar: .1, threeBet: .1, shoveBB: 12, adapt: 0, err: .06, tiltRes: 1 }] };
const MULTS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48];
const byIdx = LADDER.map(() => ({ w: 0, n: 0, hands: 0 }));
const arch = {}, tagCount = {}, quirkCount = {};
const RUNS = +(process.argv[2] || 25), MATCHES = 6;
for (let r = 0; r < RUNS; r++) for (let idx = 0; idx < LADDER.length; idx++) {
  const opp = makeOpponent(1000 + r, idx);
  arch[opp.archLabel] = (arch[opp.archLabel] || 0) + 1;
  for (const q of opp.quirks) quirkCount[q] = (quirkCount[q] || 0) + 1;
  for (let m = 0; m < MATCHES; m++) {
    const me = new Bot(base), bot = new Bot(opp);
    const models = [newModel(), newModel()];
    let stacks = [opp.stack, opp.stack], button = m % 2, h = 0;
    while (stacks[0] > 0 && stacks[1] > 0 && h < 300) {
      const bb = Math.round(opp.bb * MULTS[Math.min(11, Math.floor(h / opp.per))]);
      if (opp.phases.length > 1) { const frac = stacks[1] / opp.stack; const want = frac < 0.33 && opp.phases.length > 2 ? 2 : frac < 0.6 ? 1 : 0; if (want > bot.phase) bot.setPhase(want); }
      const io = { event: async () => {}, act: async (p, v) => (p === 0 ? me : bot).decide(v, models[1 - p]) };
      const start = stacks.slice();
      const res = await playHand({ stacks, button, sb: Math.round(bb / 2), bb, deck: shuffle(freshDeck(), mulberry32(r * 1e6 + idx * 1e4 + m * 100 + h)), io });
      if (res.stacks[0] + res.stacks[1] !== start[0] + start[1]) throw new Error('chips');
      updateModel(models[0], res.log, 0); updateModel(models[1], res.log, 1);
      bot.afterHand(res, start);
      stacks = res.stacks; button ^= 1; h++;
    }
    for (const t of bot.tags) tagCount[t] = (tagCount[t] || 0) + 1;
    const b = byIdx[idx]; b.n++; b.hands += h; if (stacks[1] > 0) b.w++;
  }
}
console.log('opponent win rate vs baseline, by ladder slot:');
console.log(byIdx.map((b, i) => `${i + 1}:${LADDER[i]} ${(b.w / b.n * 100).toFixed(0)}% (${(b.hands / b.n).toFixed(0)}h)`).join('\n'));
console.log('archetypes', arch);
console.log('quirks rolled', quirkCount);
console.log('quirk tags seen (matches where revealed-ish)', tagCount);
