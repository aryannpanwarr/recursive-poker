import { freshDeck } from './cards.js';
import { playHand } from './engine.js';
import { Bot, newModel, updateModel } from './bot.js';
import { makeOpponent, LADDER, KIND_INFO, QUIRKS, PHASE_TEXT } from './genome.js';
import { mulberry32, hashSeed, shuffle } from './rng.js';
import { newRun, loadAll, saveAll, defaultMeta, MAX_LIVES } from './run.js';
import { settings, PACES, sfx, haptic, unlockAudio, wait, confetti, shake } from './fx.js';
import { $, $$, fmt, cardEl, toast, openSheet, wireTapFeedback, showScreen } from './ui.js';
import { Table } from './table.js';

const store = loadAll();
const meta = Object.assign(defaultMeta(), store.meta || {});
let run = store.run || null;
settings.sound = meta.sound;
settings.haptics = meta.haptics;
settings.pace = meta.pace ?? 1;
const paceName = () => (PACES.find((p) => p[1] === settings.pace) || PACES[1])[0];
function cyclePace() {
  const i = PACES.findIndex((p) => p[1] === settings.pace);
  settings.pace = meta.pace = PACES[(i + 1) % PACES.length][1]; save();
  haptic('tap');
  return `⏱ Speed: ${paceName()}`;
}
const save = () => saveAll({ meta, run });

const MULTS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96];
const N = LADDER.length;
const hearts = (n) => `${'❤️'.repeat(n)}${'🖤'.repeat(Math.max(0, MAX_LIVES - n))}`;

const game = {
  get run() { return run; },
  revealed: (idx) => run?.revealed[idx] || [],
  reveal(idx, k) {
    const list = (run.revealed[idx] ||= []);
    if (list.includes(k)) return;
    list.push(k); save();
    const q = QUIRKS[k];
    toast(`🔍 Read: ${q.icon} <b>${q.name}</b> · ${q.hint}`, 3200);
    sfx.reveal(); haptic('level');
    table.renderNotes();
  },
  openMenu, openRankings,
};
const table = new Table($('#table'), game);

// ================= splash: a full-screen moment, tap to skip =================
function splash({ big, title = '', sub = '', cls = '', ms = 1800 }) {
  const el = $('#splash');
  el.className = `splash show ${cls}`;
  el.innerHTML = `<div class="sp-big">${big}</div><div class="sp-title">${title}</div><div class="sp-sub">${sub}</div>`;
  return new Promise((res) => {
    const t0 = performance.now();
    const done = () => { clearTimeout(timer); el.onpointerdown = null; document.removeEventListener('keydown', key); el.classList.remove('show'); setTimeout(res, 160); };
    const key = (e) => { if (e.key === ' ' || e.key === 'Enter') done(); };
    const timer = setTimeout(done, ms);
    el.onpointerdown = () => { if (performance.now() - t0 > 300) done(); };
    document.addEventListener('keydown', key);
  });
}

// ================= title =================
function showTitle() {
  const el = $('#title');
  el.innerHTML = `
    <div class="logo"><h1>ALL IN</h1><div class="sub">DESCENT</div></div>
    <div class="fan"></div>
    <div class="title-actions">
      ${run ? `<button class="btn gold wide" data-k="cont">Continue · Match ${run.idx + 1}/${N} · ${hearts(run.lives)}</button>` : ''}
      <button class="btn ${run ? '' : 'gold'} wide" data-k="new">New Run</button>
      <div class="title-row">
        <button class="btn small" data-k="help">How to play</button>
        <button class="btn small" data-k="ranks">Hand rankings</button>
      </div>
      <div class="title-row">
        <button class="btn small ghost" data-k="sound">${settings.sound ? '🔊 Sound' : '🔇 Muted'}</button>
        <button class="btn small ghost" data-k="haptics">${settings.haptics ? '📳 Haptics' : '📴 No haptics'}</button>
      </div>
      <div class="title-row"><button class="btn small ghost wide" data-k="pace">⏱ Speed: ${paceName()}</button></div>
      <div class="title-stats">${meta.runs ? `Runs ${meta.runs} · Wins ${meta.wins} · Best: match ${Math.min(meta.best + 1, N)}/${N} · Biggest pot ${fmt(meta.biggestPot)}` : `${N} opponents, new ones every run · beat The House`}</div>
    </div>`;
  const fanEl = $('.fan', el);
  fanEl.innerHTML = '<div class="glow"></div>';
  [48, 44, 40, 36, 32].forEach((c, i) => {
    const ce = cardEl(c, { up: true });
    const r = (i - 2) * 13;
    ce.style.rotate = `${r}deg`;
    ce.style.translate = `${(i - 2) * 30}px ${Math.abs(r) * 0.9}px`;
    ce.style.animationDelay = `${0.15 + i * 0.08}s`;
    fanEl.appendChild(ce);
  });
  el.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k) return;
    if (k === 'cont') resume();
    if (k === 'new') {
      if (run) confirmSheet('Abandon your current run?', 'You’ll start again from the first opponent.', 'Abandon & start new', startRun);
      else startRun();
    }
    if (k === 'help') openHelp();
    if (k === 'ranks') openRankings();
    if (k === 'sound') { settings.sound = meta.sound = !settings.sound; save(); showTitle(); }
    if (k === 'haptics') { settings.haptics = meta.haptics = !settings.haptics; save(); haptic('win'); showTitle(); }
    if (k === 'pace') { cyclePace(); showTitle(); }
  };
  showScreen('title');
}

function confirmSheet(title, body, yes, onYes) {
  const s = openSheet(`
    <div class="page-h">${title}</div><div class="page-sub">${body}</div>
    <div class="foot"><button class="btn" data-k="no">Cancel</button><button class="btn gold" data-k="yes">${yes}</button></div>`);
  s.el.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'no') s.close();
    if (k === 'yes') { s.close(); onYes(); }
  };
}

function openHelp(onClose) {
  openSheet(`<div class="scroll help">
    <div class="page-h">How to play</div>
    <p><b>Pure heads-up No-Limit Hold’em.</b> Normal deck, normal rules, nothing changes the cards.</p>
    <p><b>${N} opponents, match after match.</b> Bust one, the next sits down. Challengers, elites, two bosses, and The House last. After every match: continue or end the game.</p>
    <p><b>Every run is new.</b> Each opponent is generated on the spot with their own style: how loose, how aggressive, how often they bluff, how they size bets.</p>
    <p><b>Read them.</b> Every opponent has hidden habits (❔). Some check-raise, some can’t fold a river, some think longer when they’re strong. Catch a habit in play and it’s revealed.</p>
    <p><b>Bosses change gears</b> once you take a chunk of their stack. Re-read them.</p>
    <p><b>Lives:</b> you have ${MAX_LIVES} ❤️. Lose a match and you lose a life, then face that opponent again, and they remember how you play. Beat a boss to win a life back.</p>
    <p><b>Speed:</b> too fast? Change ⏱ Speed in the menu (☰) or on the title screen.</p>
    <p><b>Keys:</b> F fold, C check/call, R raise, Enter confirm. Tap the table to skip a pause.</p>
  </div><div class="foot"><button class="btn gold" onclick="document.getElementById('veil').click()">Let’s go</button></div>`, { onClose });
  meta.seenHelp = true; save();
}

function openRankings() {
  const ex = [
    ['As Ks Qs Js Ts', 'Royal Flush'], ['9h 8h 7h 6h 5h', 'Straight Flush'], ['Qc Qd Qh Qs 4d', 'Four of a Kind'],
    ['Kh Kd Kc 7s 7h', 'Full House'], ['Ad Jd 8d 5d 2d', 'Flush'], ['Ts 9d 8c 7h 6s', 'Straight'],
    ['8s 8h 8d Kc 3s', 'Three of a Kind'], ['Jh Jc 4s 4d Ac', 'Two Pair'], ['Ah Ad 9c 6s 2h', 'Pair'], ['Ks Jd 8h 5c 3s', 'High Card'],
  ];
  const R = '23456789TJQKA', S = 'shdc';
  const toC = (t) => R.indexOf(t[0]) * 4 + S.indexOf(t[1]);
  const s = openSheet(`<div class="page-h">Hand rankings</div><div class="page-sub">Best at the top. You use your best 5 of 7 cards.</div>
    <div class="scroll ranks">${ex.map(([cs, nm], i) => `<div class="row"><span class="n">${i + 1}</span><div class="cards" data-cs="${cs}"></div><span class="nm">${nm}</span></div>`).join('')}</div>`);
  $$('.cards', s.el).forEach((d) => d.dataset.cs.split(' ').forEach((t) => d.appendChild(cardEl(toC(t), { up: true }))));
}

function openMenu() {
  const s = openSheet(`
    <div class="page-h">Paused</div>
    <div class="grid1" style="margin:10px 0">
      <button class="btn wide" data-k="ranks">🂡 Hand rankings</button>
      <button class="btn wide" data-k="help">❔ How to play</button>
      <button class="btn wide" data-k="sound">${settings.sound ? '🔊 Sound on' : '🔇 Sound off'}</button>
      <button class="btn wide" data-k="haptics">${settings.haptics ? '📳 Haptics on' : '📴 Haptics off'}</button>
      <button class="btn wide" data-k="pace">⏱ Speed: ${paceName()}</button>
      <button class="btn wide" data-k="quit">↩ Save & quit to title</button>
      <button class="btn wide ghost" data-k="abandon" style="color:var(--red)">Abandon run</button>
    </div>
    <button class="btn gold wide" data-k="close">Resume</button>`);
  s.el.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (!k) return;
    if (k === 'close') s.close();
    if (k === 'ranks') openRankings();
    if (k === 'help') openHelp();
    if (k === 'sound') { settings.sound = meta.sound = !settings.sound; save(); e.target.closest('button').textContent = settings.sound ? '🔊 Sound on' : '🔇 Sound off'; }
    if (k === 'haptics') { settings.haptics = meta.haptics = !settings.haptics; save(); haptic('win'); e.target.closest('button').textContent = settings.haptics ? '📳 Haptics on' : '📴 Haptics off'; }
    if (k === 'pace') e.target.closest('button').textContent = cyclePace();
    if (k === 'quit') { save(); location.reload(); }
    if (k === 'abandon') confirmSheet('Abandon this run?', 'It counts as a loss.', 'Abandon', () => { run = null; save(); location.reload(); });
  };
}

// ================= run flow =================
function startRun() {
  run = newRun();
  meta.runs++;
  save();
  if (!meta.seenHelp) return openHelp(() => intro(makeOpponent(run.seed, run.idx)));
  intro(makeOpponent(run.seed, run.idx));
}

function resume() {
  if (!run) return showTitle();
  if (run.match) return playMatch();
  showNext();
}

// Between matches: exactly two choices, End game or Continue.
function showNext(lost = false) {
  const el = $('#ladder');
  const cur = makeOpponent(run.seed, run.idx);
  const tries = run.attempts[run.idx] || 0;
  const label = tries ? `Rematch #${tries}` : cur.kind === 'reg' ? 'Next up' : KIND_INFO[cur.kind].label;
  el.innerHTML = `
    <div class="mhead">
      <div class="act-t"><div class="k">Match ${run.idx + 1} of ${N}</div><div class="v">${run.stats.wins} busted</div></div>
      <div class="lives">${hearts(run.lives)}</div>
    </div>
    <div class="nx">
      <div class="nx-k ${cur.kind}">${label}</div>
      <div class="nx-face">${cur.emoji}</div>
      <div class="nx-n">${cur.name}</div>
      <div class="nx-d">${cur.archLabel} · ${fmt(cur.stack / cur.bb)} big blinds deep</div>
      ${lost ? `<div class="nx-d">${cur.name.split(' ').at(-1)} remembers how you play.</div>` : ''}
    </div>
    <div class="nx-actions">
      <button class="btn wide" data-k="end">End game</button>
      <button class="btn gold wide" data-k="go">Continue ▶</button>
    </div>`;
  showScreen('ladder');
  el.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'go') { el.onclick = null; intro(cur); }
    if (k === 'end') { el.onclick = null; walkAway(); }
  };
}

async function intro(opp) {
  const tries = run.attempts[opp.idx] || 0;
  const seen = game.revealed(opp.idx);
  const quirkHTML = opp.quirks.map((k) => seen.includes(k) ? `<span class="qchip on">${QUIRKS[k].icon} ${QUIRKS[k].name}</span>` : '<span class="qchip">❔ ???</span>').join('');
  const big = opp.kind === 'boss' || opp.kind === 'final';
  sfx.whoosh();
  if (big) { sfx.phase(); haptic('allin'); } else haptic('raise');
  await splash({
    cls: `vs-splash ${opp.kind}`,
    big: `<span class="vs-em">${opp.emoji}</span>`,
    title: `<div class="vs-kind">${opp.kind === 'reg' ? `Match ${opp.idx + 1}` : KIND_INFO[opp.kind].label}</div>${opp.name}`,
    sub: `<div class="vs-arch">${opp.archLabel}</div><div class="vs-q">${quirkHTML}</div>
      <div class="vs-meta">${fmt(opp.stack)} chips each · blinds ${opp.bb / 2}/${opp.bb}, up every ${opp.per} hands${tries ? ` · rematch #${tries}` : ''}</div>
      <div class="vs-tap">tap to start</div>`,
    ms: big ? 3200 : 2300,
  });
  startMatch(opp);
}

function startMatch(opp) {
  run.match = {
    stacks: [opp.stack, opp.stack], handNo: 0, button: Math.random() < 0.5 ? 0 : 1,
    model: run.memory[opp.idx] || newModel(), bot: { phase: 0, tilt: 0 },
  };
  save();
  playMatch();
}

async function playMatch() {
  const m = run.match;
  const opp = makeOpponent(run.seed, run.idx);
  const bot = new Bot(opp, m.bot);
  table.mount(opp, m, bot);
  showScreen('table');
  await wait(300);
  const attempt = run.attempts[opp.idx] || 0;
  while (m.stacks[0] > 0 && m.stacks[1] > 0) {
    const level = Math.floor(m.handNo / opp.per);
    const bb = Math.round(opp.bb * MULTS[Math.min(level, MULTS.length - 1)]), sb = Math.round(bb / 2);
    if (m.handNo > 0 && m.handNo % opp.per === 0) { toast(`⏫ Blinds up · ${fmt(sb)}/${fmt(bb)}`); sfx.level(); haptic('level'); }
    // Bosses change gears when they drop under 60% (and the final boss again under 34%) of their stack.
    if (opp.phases.length > 1) {
      const frac = m.stacks[1] / opp.stack;
      const want = opp.phases.length > 2 && frac < 0.34 ? 2 : frac < 0.6 ? 1 : 0;
      if (want > bot.phase) {
        bot.setPhase(want);
        m.bot = bot.state(); save();
        await table.phaseShift(`${opp.name.split(' ').at(-1)} ${PHASE_TEXT[opp.phaseModes[want - 1]]}…`);
      }
    }
    m.bot = bot.state();
    save();
    const deck = shuffle(freshDeck(), mulberry32(hashSeed(run.seed, run.idx, attempt, m.handNo)));
    const start = m.stacks.slice();
    const res = await playHand({ stacks: m.stacks, button: m.button, sb, bb, deck, io: table.io });
    updateModel(m.model, res.log, 0);
    run.memory[opp.idx] = m.model;
    bot.afterHand(res, start);
    table.checkReveals();
    table.setMood();
    run.stats.hands++; meta.hands++;
    if (res.winner === 0) {
      run.stats.handsWon++;
      run.stats.biggestPot = Math.max(run.stats.biggestPot, res.pot);
      meta.biggestPot = Math.max(meta.biggestPot, res.pot);
      if (res.allIn) run.stats.allInsWon++;
    }
    m.stacks = res.stacks; m.handNo++; m.button ^= 1;
  }
  await endMatch(opp);
}

async function endMatch(opp) {
  const m = run.match;
  const won = m.stacks[0] > 0;
  run.match = null;
  if (won) {
    run.stats.wins++;
    const gained = opp.kind === 'boss' && run.lives < MAX_LIVES;
    if (gained) run.lives++;
    run.idx++;
    meta.best = Math.max(meta.best, run.idx);
    save();
    sfx.ko(); haptic('bigwin'); confetti(opp.kind === 'reg' ? 110 : 240, 0.4); shake($('#app'), 9);
    await splash({ cls: 'ko', big: 'K.O.', title: `${opp.emoji} ${opp.name}`, sub: `busted in ${m.handNo} hands${gained ? ' · <b>+1 ❤️</b>' : ''}`, ms: 1900 });
    if (run.idx >= N) return victory();
    return showNext();
  }
  run.lives--;
  run.attempts[opp.idx] = (run.attempts[opp.idx] || 0) + 1;
  run.stats.losses++;
  save();
  sfx.lose(); haptic('lose'); shake($('#app'), 6);
  await splash({ cls: 'bust', big: '💔', title: 'Busted', sub: run.lives > 0 ? `${hearts(run.lives)}<br>${opp.name} remembers how you play.` : 'No lives left.', ms: 2200 });
  if (run.lives <= 0) return gameOver(opp);
  showNext(true);
}

// ================= endings =================
function endScreen({ emoji, title, sub, good }) {
  const st = run.stats;
  const mins = Math.max(1, Math.round((Date.now() - st.startedAt) / 60000));
  const el = $('#end');
  el.innerHTML = `<div class="endcard"><div class="em">${emoji}</div><h2>${title}</h2><div class="page-sub">${sub}</div>
    <div class="stats">
      <div class="kv"><span class="k">Reached</span><span class="v">Match ${Math.min(run.idx + 1, N)} of ${N}</span></div>
      <div class="kv"><span class="k">Matches won</span><span class="v num">${st.wins} / ${st.wins + st.losses}</span></div>
      <div class="kv"><span class="k">Hands won</span><span class="v num">${st.handsWon} / ${st.hands}</span></div>
      <div class="kv"><span class="k">All-ins won</span><span class="v num">${st.allInsWon}</span></div>
      <div class="kv"><span class="k">Biggest pot</span><span class="v num">${fmt(st.biggestPot)}</span></div>
      <div class="kv"><span class="k">Time</span><span class="v num">${mins} min</span></div>
    </div></div>
    <div class="foot"><button class="btn" data-k="title">Title</button><button class="btn gold" data-k="new">New run</button></div>`;
  el.onclick = (e) => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'title') showTitle();
    if (k === 'new') startRun();
  };
  run = null; save();
  showScreen('end');
  if (good) { confetti(260, 0.3); setTimeout(() => confetti(200, 0.4), 700); }
}
function gameOver(opp) {
  endScreen({ emoji: '💸', title: 'Run over', sub: `${opp.emoji} ${opp.name} ended it.` });
}
function walkAway() {
  endScreen({ emoji: '🏳️', title: 'Game over', sub: `You walked away after ${run.stats.wins} ${run.stats.wins === 1 ? 'opponent' : 'opponents'}.` });
}
function victory() {
  meta.wins++; sfx.win(true); haptic('bigwin');
  endScreen({ emoji: '👑', title: 'You beat The House', sub: `All ${N}, busted.`, good: true });
}

// ================= boot =================
wireTapFeedback(document.body);
document.addEventListener('pointerdown', unlockAudio, { once: true });
document.addEventListener('keydown', unlockAudio, { once: true });
showTitle();
// Android back button (APK wrapper): close a sheet, else pause, else leave to title; false = minimise app.
window.__onBack = () => {
  if ($('#sheet').classList.contains('open')) { $('#veil').click(); return true; }
  const cur = $('.screen.active')?.id;
  if (cur === 'table') { openMenu(); return true; }
  if (cur && cur !== 'title') { showTitle(); return true; }
  return false;
};
if (!window.AndroidHaptics && 'serviceWorker' in navigator && window.isSecureContext && location.hostname !== 'localhost') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.__game = { get run() { return run; }, meta, game };
window.__dbg = { showNext, endMatch, gameOver, victory, makeOpponent };
