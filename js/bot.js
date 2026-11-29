// Genome-driven poker brain. Same equity engine for everyone; the genome and quirks decide
// how each opponent turns equity into actions. Decisions are probabilistic (sigmoid-smoothed
// thresholds), so the same spot can go different ways.
import { handPct, equityVsRange } from './equity.js';
import { gauss } from './rng.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rand = (a, b) => a + Math.random() * (b - a);
const sig = (x) => 1 / (1 + Math.exp(-x));
const soft = (margin, width = 0.035) => Math.random() < sig(margin / width);

export class Bot {
  constructor(opp, state = {}) {
    this.opp = opp;
    this.quirks = new Set(opp.quirks);
    this.phase = state.phase || 0;
    this.tilt = state.tilt || 0;
    this.g = { ...opp.phases[this.phase] };
    this.tags = [];
    this.intent = null;
    this.strength = 0.5;
    this.flags = {};
  }
  q(k) { return this.quirks.has(k); }
  setPhase(i) { this.phase = i; this.g = { ...this.opp.phases[i] }; }
  state() { return { phase: this.phase, tilt: this.tilt }; }

  line(kind) {
    const l = this.opp.lines?.[kind];
    if (!l || Math.random() > (kind === 'raise' ? 0.2 : 0.14)) return null;
    return l[(Math.random() * l.length) | 0];
  }

  // Current traits after tilt and mirroring.
  traits(model) {
    const g = { ...this.g };
    const t = this.tilt * (this.q('tilter') ? 2 : 0.6);
    if (t > 0) {
      g.loose = Math.min(0.98, g.loose + 0.2 * t); g.agg = Math.min(0.98, g.agg + 0.2 * t);
      g.bluff = Math.min(0.6, g.bluff + 0.16 * t); g.err += 0.03 * t; g.sticky += 0.06 * t;
    }
    if (this.q('mimic') && model && model.hands >= 4) {
      const pAgg = clamp((model.aggro - 0.4) / 2, 0, 1);
      g.agg = g.agg * 0.4 + pAgg * 0.6;
      g.bluff = clamp(g.bluff * 0.4 + pAgg * 0.35 * 0.6, 0.02, 0.5);
    }
    return g;
  }

  // Called by the match after each hand.
  afterHand(res, startStacks) {
    this.tilt *= 0.65;
    if (this.tilt < 0.05) this.tilt = 0;
    const total = startStacks[0] + startStacks[1];
    const lost = startStacks[1] - res.stacks[1];
    if (lost > total * 0.18 && (res.showdown || res.allIn)) this.tilt += lost / total * 3 * (1.2 - this.g.tiltRes);
    this.tilt = Math.min(this.tilt, 1.6);
    if (this.q('tilter') && this.tilt > 0.7) this.tags.push('tilter');
    // Showdown reveals of hidden habits.
    if (res.showdown) {
      if (this.flags.slowplayed && this.q('sandbag')) this.tags.push('sandbag');
      if (this.flags.heroCalled && this.q('herocall')) this.tags.push('herocall');
      this.showdowns = (this.showdowns || 0) + 1;
      if (this.showdowns >= 3 && (this.q('honest') || this.q('reverse'))) this.tags.push(this.q('honest') ? 'honest' : 'reverse');
    }
    this.flags = {};
  }

  thinkTime(view, act) {
    let ms = rand(260, 620);
    const heavy = view.toCall > view.pot * 0.45 || act.type === 'raise';
    if (heavy) ms += rand(150, 420);
    if (this.q('honest')) ms = 220 + this.strength * 1300 + rand(0, 150);
    if (this.q('reverse')) ms = 220 + (1 - this.strength) * 1300 + rand(0, 150);
    return ms;
  }

  decide(v, rawModel) {
    this.intent = null;
    const model = rawModel ? modelStats(rawModel) : null;
    const g = this.traits(model);
    let act = v.street === 0 ? this.preflop(v, g, model) : this.postflop(v, g, model);
    if (act.type === 'raise') {
      if (!v.canRaise) act = v.canCheck ? { type: 'check' } : { type: 'call' };
      else {
        act.to = Math.round(clamp(act.to, v.minTo, v.maxTo));
        if (act.to >= v.maxTo * 0.72) act.to = v.maxTo;
      }
    }
    if (act.type === 'fold' && v.canCheck) act = { type: 'check' };
    if (act.type === 'check' && !v.canCheck) act = { type: 'fold' };
    if (act.type === 'call' && v.canCheck) act = { type: 'check' };
    this.tagAction(v, act);
    return act;
  }

  tagAction(v, act) {
    const mine = v.log.filter((a) => a.p === v.me);
    const effBB = Math.min(v.myStack + v.myBet, v.oppStack + v.oppBet) / v.bb;
    if (v.street === 0) {
      if (act.type === 'call' && !v.canCheck && v.log.every((a) => a.p === v.me)) this.tags.push('limper');
      if (act.type === 'raise' && act.to === v.minTo && act.to < v.maxTo) this.tags.push('minraise');
      if (act.type === 'raise' && act.to === v.maxTo && effBB > 14) this.tags.push('shover');
      return;
    }
    const street = v.log.filter((a) => a.street === v.street);
    const iCheckedThisStreet = street.some((a) => a.p === v.me && a.type === 'check');
    if (act.type === 'raise' && v.toCall > 0 && iCheckedThisStreet) this.tags.push('checkraise');
    if (act.type === 'raise' && v.street === 3 && act.to - v.oppBet > v.pot * 1.15) this.tags.push('overbet');
    if (act.type === 'raise' && v.toCall === 0 && !v.button && street.length === 0) {
      const prev = v.log.filter((a) => a.street === v.street - 1 && (a.type === 'bet' || a.type === 'raise')).at(-1);
      if (prev && prev.p !== v.me) this.tags.push('donk');
    }
    if (act.type === 'raise' && v.street === 3 && v.toCall === 0) {
      const betStreets = new Set(mine.filter((a) => a.street > 0 && (a.type === 'bet' || a.type === 'raise')).map((a) => a.street));
      if (betStreets.has(1) && betStreets.has(2)) this.tags.push('barrel');
    }
    if (act.type === 'fold' && v.street === 3 && v.toCall > 0.55 * (v.pot - v.toCall)) this.tags.push('rivernit');
  }

  playerRange(v, model, g) {
    const pre = v.log.filter((a) => a.street === 0 && a.p !== v.me);
    const raises = pre.filter((a) => a.type === 'raise').length;
    const vpip = model?.vpipRate ?? 0.6;
    const widen = clamp(1 + (vpip / 0.6 - 1) * g.adapt, 0.6, 1.6);
    let top = 1;
    if (raises >= 2) top = 0.16; else if (raises === 1) top = 0.5; else if (pre.some((a) => a.type === 'call')) top = 0.8;
    return clamp(top * widen, 0.06, 1);
  }

  preflop(v, g, model) {
    const p = handPct(...v.hole) + gauss() * g.err * 0.5;
    this.strength = 1 - clamp(p, 0, 1);
    const bb = v.bb;
    const effBB = Math.min(v.myStack + v.myBet, v.oppStack + v.oppBet) / bb;
    const oppRaises = v.log.filter((a) => a.street === 0 && a.p !== v.me && a.type === 'raise').length;
    const foldAdj = model ? clamp(1 + g.adapt * (model.foldPre - 0.4) * 1.4, 0.7, 1.5) : 1;
    const shoveBB = this.q('shover') ? Math.max(g.shoveBB, 22) : g.shoveBB;
    if (v.ante) return this.antePreflop(v, g, model, p, oppRaises, foldAdj);

    if (effBB <= shoveBB) {
      if (oppRaises === 0) {
        const pushTop = clamp(((4 + 4 * g.agg + 3 * g.loose) / effBB) * foldAdj * (this.q('shover') ? 1.4 : 1), 0.08, 1);
        if (soft(pushTop - p)) { this.intent = p > 0.55 ? 'bluff' : 'value'; return { type: 'raise', to: v.maxTo }; }
        if (v.canCheck) return { type: 'check' };
        if (g.loose > 0.75 && Math.random() < 0.35) return { type: 'call' };
        return { type: 'fold' };
      }
      const odds = v.toCall / (v.pot + v.toCall);
      const pAgg = model ? model.aggro : 1;
      const range = clamp(((5 + 3 * Math.min(pAgg, 2)) / effBB), 0.12, 1);
      const eq = equityVsRange(v.hole, [], range, 260) + gauss() * g.err * 0.6;
      this.strength = eq;
      if (eq + g.sticky * 0.6 > odds) return p < 0.06 && v.canRaise ? { type: 'raise', to: v.maxTo } : { type: 'call' };
      return { type: 'fold' };
    }

    if (oppRaises === 0) {
      if (!v.canCheck) { // small blind, first in
        if (soft(g.loose * foldAdj - p)) {
          if (this.q('limper') && Math.random() < 0.65) return { type: 'call' };
          if (p > 0.55) this.intent = 'bluff';
          const to = this.q('minraise') && Math.random() < 0.7 ? v.minTo : bb * (2 + g.size * 1.6 + Math.random() * 0.5);
          return { type: 'raise', to };
        }
        if (Math.random() < (g.loose > 0.8 ? 0.25 : 0.04)) return { type: 'call' };
        return { type: 'fold' };
      }
      // big blind facing a limp
      if (soft(0.15 + g.threeBet * 0.6 - p) || (Math.random() < g.bluff * 0.3 && p < 0.75)) return { type: 'raise', to: bb * (3 + g.size * 2) };
      return { type: 'check' };
    }

    // facing a raise
    const facingBB = v.oppBet / bb;
    const sizeF = clamp(3 / facingBB, 0.25, 1);
    const reraiseTop = g.threeBet * (oppRaises >= 2 ? 0.35 : 1) * foldAdj;
    const defendTop = (g.loose * 0.88 * sizeF + g.sticky * 0.3) * (oppRaises >= 2 ? 0.45 : 1);
    if (soft(reraiseTop - p, 0.02) || (oppRaises < 2 && Math.random() < g.bluff * 0.22 && p < 0.7)) {
      this.intent = p > reraiseTop ? 'bluff' : 'value';
      if (this.q('shover') && effBB < 28) return { type: 'raise', to: v.maxTo };
      return { type: 'raise', to: this.q('minraise') && Math.random() < 0.6 ? v.minTo : v.oppBet * (2.6 + g.size * 0.8) };
    }
    if (soft(defendTop - p)) return { type: 'call' };
    return { type: 'fold' };
  }

  // Ante mode (no blinds, 10% antes): dead money is big, so open wide, size off the pot,
  // and defend by equity vs the bettor's range against the price.
  antePreflop(v, g, model, p, oppRaises, foldAdj) {
    const pot = v.pot;
    const spr = Math.min(v.myStack, v.oppStack + v.oppBet) / pot;
    if (oppRaises === 0) {
      const openTop = clamp((0.3 + g.loose * 0.45 + g.agg * 0.15) * foldAdj + (v.button ? 0.08 : 0), 0.15, 0.95);
      if (soft(openTop - p, 0.03) || (Math.random() < g.bluff * 0.5 && p < 0.85)) {
        this.intent = p > openTop ? 'bluff' : p < 0.15 ? 'value' : null;
        if (this.q('shover') && Math.random() < 0.5) return { type: 'raise', to: v.maxTo };
        if (this.q('limper') && Math.random() < 0.6) return { type: 'check' };
        const f = this.q('minraise') && Math.random() < 0.7 ? 0 : 0.45 + g.size * 0.35 + Math.random() * 0.25;
        return { type: 'raise', to: Math.max(v.minTo, pot * f) };
      }
      return { type: 'check' };
    }
    const odds = v.toCall / (pot + v.toCall);
    const pfr = model ? model.pfrRate : 0.45;
    let range = clamp(pfr * 1.1, 0.25, 0.9) * (oppRaises >= 2 ? 0.4 : 1);
    if (v.oppStack === 0) range *= 0.8; // all-ins are a bit stronger than opens
    const eq = equityVsRange(v.hole, [], clamp(range, 0.08, 1), 260) + gauss() * g.err * 0.6;
    this.strength = eq;
    const valueEq = 0.6 - g.threeBet * 0.12 + (oppRaises >= 2 ? 0.06 : 0);
    if (v.canRaise && (soft(eq - valueEq, 0.02) || (oppRaises < 2 && Math.random() < g.bluff * 0.25 && eq > 0.38))) {
      this.intent = eq > valueEq ? 'value' : 'bluff';
      if (spr < 2.5 || this.q('shover')) return { type: 'raise', to: v.maxTo };
      return { type: 'raise', to: v.oppBet * (2.4 + g.size * 0.6) };
    }
    if (eq + g.sticky * 0.5 + (g.loose - 0.6) * 0.04 > odds) return { type: 'call' };
    return { type: 'fold' };
  }

  postflop(v, g, model) {
    const range = this.playerRange(v, model, g);
    const raw = equityVsRange(v.hole, v.board, range, 320);
    const street = v.log.filter((a) => a.street === v.street);
    const pAggStreet = street.filter((a) => a.p !== v.me && (a.type === 'bet' || a.type === 'raise')).length;
    const pAggHand = v.log.filter((a) => a.street > 0 && a.p !== v.me && (a.type === 'bet' || a.type === 'raise')).length;
    // How much the player's bets mean. Adaptive bots learn it; others assume a normal amount.
    const learned = model ? clamp(model.aggro / (model.aggro + 2.2), 0.12, 0.6) : 0.3;
    const bluffiness = 0.3 + (learned - 0.3) * g.adapt;
    let eq = raw - pAggStreet * 0.09 * (1 - bluffiness * 1.4) - (pAggHand - pAggStreet) * 0.035;
    eq += gauss() * g.err;
    this.strength = clamp(raw, 0, 1);

    const pot = v.pot, river = v.street === 3;
    const pre = v.log.filter((a) => a.street === 0 && a.type === 'raise');
    const wasPFA = pre.at(-1)?.p === v.me;
    const betPrev = v.log.some((a) => a.street === v.street - 1 && a.p === v.me && (a.type === 'bet' || a.type === 'raise'));
    const inPos = v.button;
    const first = street.length === 0;
    const fold = model ? model.foldToBet : 0.4;
    const foldAdj = clamp(1 + g.adapt * (fold - 0.4) * 1.6, 0.4, 1.9);
    const stationAdj = model && model.foldToBet < 0.25 ? g.adapt * 0.06 : 0;

    const sizeFor = (strong) => {
      let f = g.size + (Math.random() - 0.5) * g.sizeVar + (strong ? (eq - 0.65) * 0.25 : 0);
      if (river && this.q('overbet') && (eq > 0.8 || !strong) && Math.random() < 0.7) f = rand(1.3, 2.0);
      return clamp(f, 0.25, 2.2);
    };

    if (v.toCall === 0) {
      const V = 0.6 - 0.12 * g.agg - stationAdj;
      if (soft(eq - V, 0.03)) {
        if (this.q('sandbag') && eq > 0.82 && !river && Math.random() < 0.7) { this.flags.slowplayed = true; return { type: 'check' }; }
        if (Math.random() < g.trap * (river ? 0.15 : 1)) { this.flags.slowplayed = eq > 0.8; return { type: 'check' }; }
        if (this.q('checkraise') && !inPos && first && !river && Math.random() < 0.55) { this.flags.plannedCR = true; return { type: 'check' }; }
        this.intent = raw > 0.72 ? 'value' : null;
        return { type: 'raise', to: pot * sizeFor(true) };
      }
      let bluffP = g.bluff * foldAdj * (river ? 0.8 : 1);
      if (wasPFA && v.street === 1) bluffP *= 1 + g.cbet;
      if (betPrev) bluffP *= this.q('barrel') ? 2.6 : 0.8;
      if (inPos && !first) bluffP *= 1.3;
      if (this.q('donk') && !inPos && first && !wasPFA && eq > 0.3) bluffP += 0.35;
      if (eq > 0.42) bluffP *= 0.4; // has showdown value: prefer checking
      if (model && model.foldToBet < 0.25) bluffP *= 1 - g.adapt * 0.7;
      if (Math.random() < bluffP) { this.intent = 'bluff'; return { type: 'raise', to: pot * sizeFor(false) }; }
      return { type: 'check' };
    }

    const odds = v.toCall / (v.pot + v.toCall);
    const R = 0.8 - 0.1 * g.agg;
    const checkedHere = street.some((a) => a.p === v.me && a.type === 'check');
    if (v.canRaise && checkedHere && this.q('checkraise') && (eq > R - 0.1 || Math.random() < g.bluff * 0.5)) {
      this.intent = eq > R - 0.1 ? 'value' : 'bluff';
      return { type: 'raise', to: v.oppBet + (pot + v.toCall) * rand(0.7, 1.1) };
    }
    if (v.canRaise && soft(eq - R, 0.03) && Math.random() < g.agg * 0.85) {
      if (this.q('sandbag') && !river && Math.random() < 0.6) { this.flags.slowplayed = true; return { type: 'call' }; }
      this.intent = 'value';
      const to = this.q('minraise') && Math.random() < 0.5 ? v.minTo : v.oppBet + (pot + v.toCall) * rand(0.6, 1);
      return { type: 'raise', to };
    }
    let need = odds + 0.01 - g.sticky;
    if (river && this.q('herocall')) need -= 0.12;
    if (river && this.q('rivernit') && v.toCall >= 0.55 * (pot - v.toCall)) need += 0.13;
    need -= g.adapt * (bluffiness - 0.3) * 0.3;
    if (eq > need) {
      if (river && raw < 0.4) this.flags.heroCalled = true;
      return { type: 'call' };
    }
    if (v.canRaise && !river && Math.random() < g.bluff * 0.12) {
      this.intent = 'bluff';
      return { type: 'raise', to: v.oppBet + (pot + v.toCall) * rand(0.7, 1) };
    }
    return { type: 'fold' };
  }
}

// What the bot learns about the player from hand logs. Plain data so it saves to JSON.
export const newModel = () => ({ hands: 0, vpip: 0, pfr: 0, foldedPre: 0, facedPreRaise: 0, br: 0, calls: 0, faced: 0, folds: 0 });
export function modelStats(m) {
  return {
    hands: m.hands,
    vpipRate: m.hands < 4 ? 0.6 : m.vpip / m.hands,
    pfrRate: m.hands < 4 ? 0.3 : m.pfr / m.hands,
    aggro: m.br + m.calls < 4 ? 1 : (m.br + 0.5) / (m.calls + 1),
    foldToBet: m.faced < 3 ? 0.4 : m.folds / m.faced,
    foldPre: m.facedPreRaise < 3 ? 0.4 : m.foldedPre / m.facedPreRaise,
  };
}
export function updateModel(m, log, p) {
  m.hands++;
  const mine = log.filter((a) => a.p === p);
  if (mine.some((a) => a.street === 0 && (a.type === 'call' || a.type === 'raise'))) m.vpip++;
  if (mine.some((a) => a.street === 0 && a.type === 'raise')) m.pfr++;
  for (let i = 0; i < log.length; i++) {
    const a = log[i];
    if (a.p === p || (a.type !== 'bet' && a.type !== 'raise')) continue;
    const resp = log.slice(i + 1).find((x) => x.p === p);
    if (!resp) continue;
    if (a.street === 0) { m.facedPreRaise++; if (resp.type === 'fold') m.foldedPre++; }
    else { m.faced++; if (resp.type === 'fold') m.folds++; }
  }
  for (const a of mine) if (a.street > 0) { if (a.type === 'bet' || a.type === 'raise') m.br++; else if (a.type === 'call') m.calls++; }
}
