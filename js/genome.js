// Procedural opponents. Every opponent is a "genome": continuous play-style traits plus
// discrete quirks, rolled on the spot from the run seed. No two runs meet the same players.
import { mulberry32, hashSeed, gauss } from './rng.js';

// The run: match after match until the final boss.
export const LADDER = ['reg', 'reg', 'elite', 'boss', 'reg', 'reg', 'elite', 'boss', 'reg', 'elite', 'elite', 'final'];
export const YOU_STACK = 1000;
export const KIND_INFO = {
  // You always start with YOU_STACK; the opponent's stack is its "HP" (the difficulty lever).
  reg: { label: 'Challenger', stack: 1000, bb: 20, per: 6 },
  elite: { label: 'Elite', stack: 1200, bb: 20, per: 7 },
  boss: { label: 'Boss', stack: 1500, bb: 20, per: 7 },
  final: { label: 'Final Boss', stack: 2400, bb: 20, per: 8 },
};

export const QUIRKS = {
  checkraise: { name: 'Check-Raiser', icon: '🪤', hint: 'Checks strong hands, then raises you' },
  overbet:    { name: 'Overbettor', icon: '💣', hint: 'Huge river bets with the nuts or nothing' },
  limper:     { name: 'Limper', icon: '🐌', hint: 'Just calls preflop instead of raising' },
  minraise:   { name: 'Min-Raiser', icon: '🤏', hint: 'Loves the smallest possible raise' },
  shover:     { name: 'Shover', icon: '🚀', hint: 'Moves all-in preflop early and often' },
  herocall:   { name: 'Hero Caller', icon: '🦸', hint: 'Calls rivers with weak hands' },
  rivernit:   { name: 'River Nit', icon: '🫣', hint: 'Folds to big river bets' },
  sandbag:    { name: 'Sandbagger', icon: '🐍', hint: 'Slowplays monster hands' },
  barrel:     { name: 'Barreler', icon: '🔫', hint: 'Keeps firing on every street' },
  donk:       { name: 'Leader', icon: '🏹', hint: 'Bets into you first, out of position' },
  tilter:     { name: 'Tilter', icon: '🌋', hint: 'Goes wild after losing a big pot' },
  honest:     { name: 'Slow When Strong', icon: '⏳', hint: 'Thinks longer with good hands' },
  reverse:    { name: 'Fast When Strong', icon: '⚡', hint: 'Acts instantly with good hands' },
  mimic:      { name: 'Mirror', icon: '🪞', hint: 'Copies how aggressive you are' },
};
const EXCLUSIVE = [['honest', 'reverse'], ['herocall', 'rivernit'], ['limper', 'minraise']];

const ARCH = {
  maniac:   { label: 'Maniac', emoji: ['🔥', '🌋', '🤪', '💥', '🎰'], epithet: ['the Inferno', 'Wildfire', 'the Gambler', 'No-Brakes', 'the Firestarter'], lines: { raise: ['PAY ME', 'you scared?', 'hahaha', 'all day'], win: ['EZ', 'again!'], lose: ['run it back!!'] } },
  lag:      { label: 'Loose-Aggressive', emoji: ['🐯', '🦂', '🐍', '⚡', '🐺'], epithet: ['the Storm', 'Hurricane', 'the Hunter', 'Pressure'], lines: { raise: ['your move.', 'too slow'], win: ['thanks.'], lose: ['lucky.'] } },
  tag:      { label: 'Tight-Aggressive', emoji: ['🦈', '🦅', '🎯', '🐆'], epithet: ['the Surgeon', 'Sharp', 'the Blade', 'Clockwork'], lines: { raise: ['I have it.', 'priced in.'], win: ['as planned.'], lose: ['variance.'] } },
  nit:      { label: 'Nit', emoji: ['🪨', '🧊', '🐢', '🗿'], epithet: ['the Vault', 'Ironclad', 'the Wall', 'Granite'], lines: { raise: ['…', 'finally.'], win: ['patience.'], lose: ['hm.'] } },
  station:  { label: 'Calling Station', emoji: ['🐟', '🐡', '🦭', '🐙', '🐸'], epithet: ['the Sponge', 'Never-Fold', 'Sticky', 'the Curious'], lines: { raise: ['ooh!', 'why not'], call: ['gotta see it', 'can’t fold now'], win: ['knew it!'], lose: ['aw man'] } },
  passive:  { label: 'Passive', emoji: ['🐑', '🦥', '🐼', '🐨'], epithet: ['the Gentle', 'Softy', 'the Polite'], lines: { call: ['sure.', 'ok ok'], win: ['oh nice'], lose: ['fair enough'] } },
  trapper:  { label: 'Patient Trapper', emoji: ['🕷️', '🐊', '🦎', '🕸️'], epithet: ['the Spider', 'Quiet', 'the Patient'], lines: { call: ['mm-hm.'], win: ['gotcha.'], lose: ['next time.'] } },
  balanced: { label: 'Balanced', emoji: ['🦉', '🎭', '🃏', '🕴️'], epithet: ['the Ghost', 'the Mirror', 'the Enigma', 'Even'], lines: { raise: ['interesting.'], win: ['good hand.'], lose: ['well played.'] } },
};
const FIRST = ['Mara', 'Dex', 'Lou', 'Ivo', 'Juno', 'Rook', 'Tess', 'Vik', 'Nell', 'Otto', 'Sly', 'Pip', 'Remy', 'Zara', 'Cass', 'Bram', 'Kit', 'Odile', 'Fenn', 'Gus', 'Hale', 'Inez', 'Jax', 'Lark', 'Moss', 'Nico', 'Quill', 'Rhea', 'Soren', 'Tuck', 'Uma', 'Wren', 'Yara', 'Zed', 'Bea', 'Cyrus', 'Dorian', 'Esme', 'Flint', 'Greer'];
const BOSS_TITLES = ['Baron', 'Countess', 'Madame', 'Lord', 'Duchess', 'The Elder', 'Magistrate', 'Admiral'];
const BOSS_EMOJI = ['👑', '🐉', '😈', '🧛', '🦹', '🐲', '🧙'];

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;

export function archetypeOf(g) {
  if (g.loose > 0.78 && g.agg > 0.72 && g.bluff > 0.28) return 'maniac';
  if (g.loose > 0.62 && g.agg > 0.58) return 'lag';
  if (g.loose <= 0.62 && g.loose > 0.38 && g.agg > 0.58) return 'tag';
  if (g.loose <= 0.38 && g.agg > 0.45) return 'nit';
  if (g.loose <= 0.38) return 'nit';
  if (g.loose > 0.62 && g.agg < 0.4) return 'station';
  if (g.agg < 0.4) return 'passive';
  return 'balanced';
}

// Strongest genome found by self-play evolution (tools/evolve.mjs + tools/compare.mjs):
// +59 bb/100 vs a field of random opponents. Bosses are built around it, elites near it.
const OPTIMUM = { loose: 0.85, agg: 0.45, bluff: 0.14, sticky: -0.06, trap: 0.2, cbet: 0.5, size: 1.05, threeBet: 0.33, shoveBB: 16 };

function sampleGenome(rng, kind, t) {
  const R = () => rng();
  const G = (c, s) => c + gauss(rng) * s;
  const O = OPTIMUM;
  // Regulars: pushed toward extremes, so they're readable and exploitable.
  const extreme = () => { const u = R(); return u < 0.5 ? Math.pow(2 * u, 1.7) / 2 : 1 - Math.pow(2 * (1 - u), 1.7) / 2; };
  if (kind === 'reg') {
    const loose = lerp(0.18, 0.96, extreme()), agg = lerp(0.1, 0.95, extreme());
    return {
      loose, agg,
      bluff: clamp(agg * 0.34 + (R() - 0.45) * 0.24, 0.02, 0.5),
      sticky: clamp((1 - agg) * 0.22 * R() - 0.02 + (loose > 0.7 ? 0.05 : 0), -0.06, 0.22),
      trap: R() * 0.28, cbet: lerp(0.2, 1, R()), size: lerp(0.38, 1.05, R()), sizeVar: R() * 0.25,
      threeBet: clamp(loose * agg * lerp(0.12, 0.34, R()), 0.03, 0.3), shoveBB: lerp(8, 16, R()),
      adapt: t * R() * 0.6, err: lerp(0.13, 0.05, t) * lerp(0.8, 1.2, R()), tiltRes: R(),
    };
  }
  // Pros: sampled around the optimum. Elites wander further from it than bosses do.
  const spread = kind === 'elite' ? 1 : kind === 'boss' ? 0.55 : 0.35;
  return {
    loose: clamp(G(O.loose - 0.05, 0.1 * spread), 0.45, 0.95),
    agg: clamp(G(O.agg + 0.05, 0.14 * spread), 0.3, 0.85),
    bluff: clamp(G(O.bluff, 0.06 * spread), 0.04, 0.35),
    sticky: clamp(G(O.sticky, 0.03 * spread), -0.08, 0.04),
    trap: clamp(G(O.trap, 0.07 * spread), 0.05, 0.35),
    cbet: clamp(G(O.cbet, 0.2 * spread), 0.1, 1),
    size: clamp(G(O.size, 0.15 * spread), 0.55, 1.3),
    sizeVar: R() * 0.2,
    threeBet: clamp(G(O.threeBet - 0.04, 0.06 * spread), 0.12, 0.35),
    shoveBB: clamp(G(O.shoveBB, 2.5 * spread), 9, 20),
    adapt: kind === 'elite' ? lerp(0.35, 0.75, R()) : lerp(0.75, 1, R()),
    err: kind === 'elite' ? lerp(0.07, 0.03, t) : kind === 'boss' ? lerp(0.035, 0.02, t) : 0.012,
    tiltRes: kind === 'elite' ? R() : lerp(0.6, 1, R()),
  };
}

// A boss's later phase: a deliberate change of gears so the player has to re-read them.
function shiftGears(rng, g, mode) {
  const s = { ...g };
  // Shifts keep the boss's strengths (sizing, discipline) and change what you have to read.
  if (mode === 'aggro') { s.agg = clamp(g.agg + 0.15, 0, 0.9); s.bluff = clamp(g.bluff + 0.07, 0, 0.32); s.size = clamp(g.size + 0.15, 0.5, 1.4); }
  if (mode === 'trap') { s.loose = clamp(g.loose - 0.12, 0.4, 1); s.trap = clamp(g.trap + 0.12, 0, 0.4); s.bluff = clamp(g.bluff - 0.05, 0.04, 1); s.sticky = g.sticky + 0.02; }
  if (mode === 'shove') { s.shoveBB = Math.max(g.shoveBB, 20); s.agg = clamp(g.agg + 0.08, 0, 0.9); }
  return s;
}
export const PHASE_TEXT = { aggro: 'turns up the pressure', trap: 'tightens up and sets traps', shove: 'starts shoving' };

const LEAKY = ['limper', 'minraise', 'herocall', 'rivernit', 'tilter']; // habits that cost chips
function pickQuirks(rng, n, g, kind) {
  const weights = {
    checkraise: 1 + g.agg, overbet: 0.5 + g.bluff * 2, limper: g.agg < 0.5 ? 1.5 : 0.3, minraise: 0.7, shover: 0.5 + g.agg,
    herocall: g.sticky > 0.05 ? 1.8 : 0.6, rivernit: g.loose < 0.5 ? 1.4 : 0.5, sandbag: 0.6 + g.trap * 2, barrel: g.agg > 0.6 ? 1.5 : 0.4,
    donk: 0.6, tilter: 1 - g.tiltRes * 0.6, honest: 0.8, reverse: 0.8, mimic: 0.5 + g.adapt,
  };
  const out = [];
  while (out.length < n) {
    const pool = Object.entries(weights).filter(([k]) => !out.includes(k) && !(kind === 'final' && LEAKY.includes(k)) && !(kind === 'boss' && LEAKY.includes(k) && k !== 'tilter') && !EXCLUSIVE.some((pair) => pair.includes(k) && pair.some((x) => out.includes(x))));
    const total = pool.reduce((a, [, w]) => a + w, 0);
    let r = rng() * total;
    for (const [k, w] of pool) { r -= w; if (r <= 0) { out.push(k); break; } }
  }
  return out;
}

const pickR = (rng, arr) => arr[Math.floor(rng() * arr.length)];

export function makeOpponent(runSeed, idx) {
  const kind = LADDER[idx];
  const t = idx / (LADDER.length - 1);
  const rng = mulberry32(hashSeed(runSeed, 'opp', idx));
  const g = sampleGenome(rng, kind, t);
  let arch = archetypeOf(g);
  if (kind !== 'reg' && (arch === 'station' || arch === 'passive' || g.agg < 0.45)) arch = 'trapper';
  const A = ARCH[arch];
  const nQuirks = kind === 'reg' ? (t < 0.3 ? 1 : 2) : kind === 'final' ? 3 : 2;
  const quirks = pickQuirks(rng, nQuirks, g, kind);
  const phases = [g];
  const phaseModes = [];
  if (kind === 'boss' || kind === 'final') {
    const modes = ['aggro', 'trap', 'shove'].sort(() => rng() - 0.5);
    const count = kind === 'final' ? 2 : 1;
    for (let i = 0; i < count; i++) { phaseModes.push(modes[i]); phases.push(shiftGears(rng, g, modes[i])); }
  }
  let name, emoji;
  const first = pickR(rng, FIRST);
  if (kind === 'final') { name = 'The House'; emoji = '🎩'; }
  else if (kind === 'boss') { name = `${pickR(rng, BOSS_TITLES)} ${first}`; emoji = pickR(rng, BOSS_EMOJI); }
  else { name = `${first} ${pickR(rng, A.epithet)}`; emoji = pickR(rng, A.emoji); }
  const K = KIND_INFO[kind];
  return {
    idx, kind, name, emoji, arch, archLabel: A.label, lines: A.lines,
    quirks, phases, phaseModes, stack: K.stack, bb: K.bb, per: K.per,
  };
}
