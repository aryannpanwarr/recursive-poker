// The duel table: renders engine events with animation and collects the player's actions.
import { evalHand, handName, holeName } from './cards.js';
import { QUIRKS, KIND_INFO } from './genome.js';
import { settings, sfx, haptic, wait, shake, tweenNumber, confetti } from './fx.js';
import { $, $$, h, fmt, pct, cardEl, flyIn, flyChips, chipHTML } from './ui.js';


export class Table {
  constructor(root, game) {
    this.root = root;
    this.game = game;
    this.io = {
      event: (type, S) => this.onEvent(type, S),
      act: (p, view) => (p === 0 ? this.playerAct(view) : this.botAct(view)),
    };
    this.build();
  }

  build() {
    this.root.innerHTML = `
      <div class="tbar">
        <button class="icon-btn" data-k="menu" aria-label="Menu">☰</button>
        <div class="blinds num"></div>
        <button class="icon-btn" data-k="ranks" aria-label="Hand rankings">🂡</button>
      </div>
      <div class="seat opp">
        <div class="avatar"><span class="em"></span></div>
        <div class="who">
          <div class="name"><span class="nm"></span><span class="tag"></span></div>
          <div class="stack num">${chipHTML('gold')}<span class="v">0</span></div>
          <div class="notes"></div>
        </div>
        <div class="eqbadge num" data-eq="1"></div>
        <div class="hole" data-h="1"></div>
        <div class="bubble"></div>
        <div class="tell"></div>
      </div>
      <div class="felt">
        <div class="dealer opp">D</div>
        <div class="betspot"><div class="bet empty num" data-b="1">${chipHTML()}<span class="v"></span></div></div>
        <div class="pot empty num">${chipHTML('gold')}<span><span class="lbl">POT </span><span class="v">0</span></span></div>
        <div class="board">${'<div class="slot"></div>'.repeat(5)}</div>
        <div class="betspot"><div class="bet empty num" data-b="0">${chipHTML('blue')}<span class="v"></span></div></div>
        <div class="banner"><div class="big"></div><div class="small"></div></div>
        <div class="flash">ALL IN</div>
        <div class="raise-sheet">
          <div class="rs-top"><div class="rs-amount num"><small>RAISE TO</small><span class="v">0</span></div>
          <input type="range" min="0" max="100" step="1" value="0"></div>
          <div class="presets"></div>
        </div>
      </div>
      <div class="seat me">
        <div class="me-row">
          <div class="hole" data-h="0"></div>
          <div class="me-info">
            <div class="eqbadge num" data-eq="0"></div>
            <div class="handname"></div>
            <div class="stack num">${chipHTML('blue')}<span class="v">0</span></div>
          </div>
        </div>
      </div>
      <div class="actions waiting">
        <div class="act-row">
          <button class="act fold" data-a="fold">Fold</button>
          <button class="act call" data-a="call">Check</button>
          <button class="act raise" data-a="raise">Raise</button>
        </div>
        <div class="wait-note"></div>
      </div>`;
    const r = this.root;
    this.el = {
      blinds: $('.blinds', r), avatar: $('.opp .avatar', r), em: $('.opp .em', r), nm: $('.opp .nm', r), tag: $('.opp .tag', r),
      oppStack: $('.opp .stack .v', r), oppStackBox: $('.opp .stack', r), notes: $('.opp .notes', r),
      hole: [$('[data-h="0"]', r), $('[data-h="1"]', r)], eq: [$('[data-eq="0"]', r), $('[data-eq="1"]', r)],
      bubble: $('.bubble', r), tell: $('.tell', r), felt: $('.felt', r), dealer: $('.dealer', r),
      bet: [$('[data-b="0"]', r), $('[data-b="1"]', r)], pot: $('.pot', r), potV: $('.pot .v', r),
      slots: $$('.slot', r), banner: $('.banner', r), flash: $('.flash', r),
      myStack: $('.me .stack .v', r), myStackBox: $('.me .stack', r), handname: $('.handname', r),
      actions: $('.actions', r), waitNote: $('.wait-note', r), sheet: $('.raise-sheet', r), rsV: $('.rs-amount .v', r),
      rsLbl: $('.rs-amount small', r), presets: $('.presets', r), slider: $('input[type=range]', r),
      bFold: $('[data-a="fold"]', r), bCall: $('[data-a="call"]', r), bRaise: $('[data-a="raise"]', r),
    };
    this.shown = { stacks: [0, 0], bets: [0, 0], pot: 0 };
    $('[data-k="menu"]', r).onclick = () => this.game.openMenu();
    $('[data-k="ranks"]', r).onclick = () => this.game.openRankings();
    this.wireActions();
    // Tap anywhere on the table to hurry the end-of-hand pause.
    r.addEventListener('pointerdown', (e) => { if (this._skip && !e.target.closest('button')) this._skip(); });
  }

  // ---- setup ----
  mount(opp, match, bot) {
    this.node = opp; this.duel = match; this.bot = bot;
    this.el.em.textContent = opp.emoji;
    this.el.nm.textContent = opp.name;
    this.el.tag.textContent = opp.kind === 'reg' ? '' : KIND_INFO[opp.kind].label;
    this.el.tag.className = `tag ${opp.kind}`;
    this.el.tag.style.display = opp.kind === 'reg' ? 'none' : '';
    this.el.avatar.classList.toggle('boss', opp.kind === 'boss' || opp.kind === 'final');
    this.renderNotes();
    this.setMood();
    this.setStack(0, match.stacks[0], false); this.setStack(1, match.stacks[1], false);
    this.clearTable();
  }

  clearTable() {
    for (const hEl of this.el.hole) hEl.innerHTML = '';
    for (const s of this.el.slots) s.innerHTML = '';
    for (const e of this.el.eq) { e.className = 'eqbadge num'; e.textContent = ''; }
    this.setBet(0, 0); this.setBet(1, 0); this.setPot(0);
    this.el.banner.classList.remove('show');
    this.root.classList.remove('allin-mode');
    this.el.handname.textContent = '';
    this.el.tell.classList.remove('show');
    this.cards = { hole: [[], []], board: [] };
  }

  setStack(p, v, anim = true) {
    const el = p === 0 ? this.el.myStack : this.el.oppStack;
    tweenNumber(el, anim ? this.shown.stacks[p] : v, v, 420, fmt);
    this.shown.stacks[p] = v;
  }
  setBet(p, v) {
    const b = this.el.bet[p];
    b.classList.toggle('empty', !v);
    if (v) tweenNumber($('.v', b), this.shown.bets[p] || 0, v, 300, fmt);
    this.shown.bets[p] = v;
  }
  setPot(v) {
    this.el.pot.classList.toggle('empty', !v);
    tweenNumber(this.el.potV, this.shown.pot, v, 380, fmt);
    this.shown.pot = v;
  }
  seatEl(p) { return p === 0 ? this.el.myStackBox : this.el.avatar; }
  deckRect() {
    const r = this.el.felt.getBoundingClientRect();
    return new DOMRect(r.left + r.width / 2 - 20, r.top + r.height * 0.18, 40, 56);
  }

  bubble(text, { talk = false, ms = 1300 } = {}) {
    const b = this.el.bubble;
    b.textContent = text;
    b.classList.toggle('talk', talk);
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(this._bt);
    this._bt = setTimeout(() => b.classList.remove('show'), ms);
  }

  updateBlinds(S) {
    const d = this.duel;
    this.el.blinds.innerHTML = S.ante
      ? `Antes: you <b>${fmt(S.ante[0])}</b> · ${this.node.name.split(' ')[0]} <b>${fmt(S.ante[1])}</b><br><span class="up">10% of each stack · Hand ${d.handNo + 1}</span>`
      : `Blinds <b>${fmt(S.sb)}/${fmt(S.bb)}</b> · Hand ${d.handNo + 1}<br><span class="up">10% antes from next hand</span>`;
  }

  renderNotes() {
    const opp = this.node, seen = this.game.revealed(opp.idx);
    const chips = opp.quirks.map((k) => seen.includes(k)
      ? `<span class="qchip on" title="${QUIRKS[k].hint}">${QUIRKS[k].icon} ${QUIRKS[k].name}</span>`
      : '<span class="qchip">❔ ???</span>').join('');
    this.el.notes.innerHTML = `<span class="qchip arch">${opp.archLabel}</span>` + chips;
  }
  setMood() {
    const b = this.bot;
    this.el.avatar.classList.toggle('tilted', !!b && b.tilt > 0.55);
    this.el.avatar.classList.toggle('phase', !!b && b.phase > 0);
  }
  checkReveals() {
    const b = this.bot;
    if (!b.tags.length) return;
    const tags = b.tags.splice(0);
    for (const k of tags) if (b.quirks.has(k)) this.game.reveal(this.node.idx, k);
  }
  async phaseShift(text) {
    const f = this.el.flash;
    f.textContent = 'GEAR SHIFT';
    f.classList.add('phase');
    sfx.phase(); haptic('allin');
    shake(this.root, 6);
    this.setMood();
    this.bubble(text, { talk: true, ms: 2200 });
    await f.animate(
      [{ opacity: 0, transform: 'scale(1.8)' }, { opacity: 1, transform: 'scale(1)', offset: 0.3 }, { opacity: 1, offset: 0.8 }, { opacity: 0, transform: 'scale(.95)' }],
      { duration: 1300, easing: 'cubic-bezier(.2,.8,.2,1)' },
    ).finished.catch(() => {});
    f.classList.remove('phase');
    f.textContent = 'ALL IN';
  }

  updateHandInfo(S) {
    const hole = S.hole[0];
    this.el.handname.textContent = S.board.length ? handName(evalHand([...hole, ...S.board])) : holeName(hole);
  }

  // ---- engine events ----
  async onEvent(type, S) {
    const E = this.el;
    switch (type) {
      case 'start': {
        this.clearTable();
        this.S = S;
        E.dealer.className = `dealer ${S.button === 0 ? 'me' : 'opp'}`;
        this.setStack(0, S.stacks[0], false); this.setStack(1, S.stacks[1], false);
        this.updateBlinds(S);
        this.renderNotes();
        this.setMood();
        break;
      }
      case 'blinds': {
        sfx.chip(2);
        await Promise.all([0, 1].map((p) => flyChips(this.seatEl(p), E.bet[p], { n: 1, dur: 240 })));
        for (const p of [0, 1]) { this.setBet(p, S.bets[p]); this.setStack(p, S.stacks[p]); }
        break;
      }
      case 'deal': {
        const deck = this.deckRect();
        const order = S.button === 0 ? [1, 0, 1, 0] : [0, 1, 0, 1];
        const counts = [0, 0];
        const flights = [];
        for (let i = 0; i < 4; i++) {
          const p = order[i], c = S.hole[p][counts[p]++];
          const el = cardEl(c, { size: p === 0 ? 'lg' : 'sm' });
          E.hole[p].appendChild(el);
          this.cards.hole[p].push(el);
          sfx.card();
          flights.push(flyIn(el, deck, { dur: 280, rot: p === 0 ? -25 : 25 }));
          await wait(65);
        }
        await Promise.all(flights);
        haptic('deal');
        this.cards.hole[0].forEach((el, i) => setTimeout(() => { el.classList.add('up'); sfx.flip(); }, i * 110));
        await wait(180);
        this.updateHandInfo(S);
        break;
      }
      case 'action': {
        const a = S.action, p = a.p;
        if (p === 1) {
          const label = a.type === 'fold' ? 'Fold' : a.type === 'check' ? 'Check'
            : a.allIn ? 'All-in!' : a.type === 'call' ? `Call ${fmt(a.amt)}` : a.type === 'bet' ? `Bet ${fmt(a.to)}` : `Raise to ${fmt(a.to)}`;
          this.bubble(label);
          E.avatar.classList.remove('hit'); void E.avatar.offsetWidth; E.avatar.classList.add('hit');
        }
        if (a.type === 'fold') {
          sfx.fold(); haptic('fold');
          this.cards.hole[p].forEach((el) => el.classList.add(p === 1 ? 'gone' : 'dim'));
          await wait(220);
        } else if (a.type === 'check') {
          sfx.check(); haptic('check');
          await wait(p === 1 ? 260 : 120);
        } else {
          const big = a.allIn;
          sfx.chip(big ? 5 : a.type === 'call' ? 2 : 3);
          haptic(big ? 'allin' : a.type === 'call' ? 'chip' : 'raise');
          await flyChips(this.seatEl(p), E.bet[p], { n: big ? 5 : 3, dur: 340, cls: p === 0 ? 'blue' : '' });
          this.setBet(p, S.bets[p]); this.setStack(p, S.stacks[p]);
          if (big) await this.flashAllIn();
          else await wait(p === 1 ? 200 : 80);
        }
        if (p === 1) this.checkReveals();
        if (p === 1 && a.type !== 'fold' && a.type !== 'check') {
          const ln = this.bot.line(a.type === 'call' ? 'call' : 'raise');
          if (ln) setTimeout(() => this.bubble(ln, { talk: true, ms: 1600 }), 900);
        }
        break;
      }
      case 'refund': {
        const { p, amt } = S.refund;
        await flyChips(E.bet[p], this.seatEl(p), { n: 2, dur: 320 });
        this.setBet(p, S.bets[p]); this.setStack(p, S.stacks[p]);
        if (amt) await wait(60);
        break;
      }
      case 'collect': {
        sfx.chip(3);
        await Promise.all([0, 1].filter((p) => this.shown.bets[p]).map((p) => flyChips(E.bet[p], E.pot, { n: 3, dur: 320, cls: p === 0 ? 'blue' : '' })));
        this.setBet(0, 0); this.setBet(1, 0);
        this.setPot(S.pot);
        await wait(80);
        break;
      }
      case 'board': {
        await this.dealBoard(S, false);
        this.updateHandInfo(S);
        break;
      }
      case 'reveal': {
        this.root.classList.add('allin-mode');
        this.cards.hole[1].forEach((el, i) => setTimeout(() => { el.classList.add('up'); sfx.flip(); }, i * 140));
        sfx.riser(); haptic('allin');
        await wait(500);
        this.showEq(S.allInEq);
        await wait(800);
        break;
      }
      case 'runout': {
        const river = S.board.length === 5;
        sfx.heart(); haptic('heart');
        await wait(river ? 700 : 350);
        await this.dealBoard(S, river);
        this.showEq(S.eq);
        this.el.handname.textContent = handName(evalHand([...S.hole[0], ...S.board]));
        await wait(river ? 500 : 750);
        break;
      }
      case 'result': await this.showResult(S); break;
    }
  }

  async dealBoard(S, slow) {
    const deck = this.deckRect();
    const start = this.cards.board.length;
    const flights = [];
    for (let i = start; i < S.board.length; i++) {
      const el = cardEl(S.board[i]);
      if (slow) el.classList.add('slow');
      this.el.slots[i].appendChild(el);
      this.cards.board.push(el);
      sfx.card();
      flights.push(flyIn(el, deck, { dur: 270, rot: 0, scale: 0.7 }));
      await wait(55);
    }
    await Promise.all(flights);
    for (let i = start; i < S.board.length; i++) {
      this.cards.board[i].classList.add('up'); sfx.flip();
      await wait(slow ? 0 : 80);
    }
    haptic('flip');
    await wait(slow ? 1100 : 180);
  }

  showEq(eq) {
    if (!eq) return;
    for (const p of [0, 1]) {
      const e = this.el.eq[p];
      e.textContent = pct(eq[p]);
      e.className = `eqbadge num show ${eq[p] > eq[1 - p] ? 'lead' : eq[p] < eq[1 - p] ? 'trail' : ''}`;
    }
  }

  async flashAllIn() {
    const f = this.el.flash;
    await f.animate(
      [{ opacity: 0, transform: 'scale(2.2)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 1, transform: 'scale(1.04)', offset: 0.75 }, { opacity: 0, transform: 'scale(.9)' }],
      { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' },
    ).finished.catch(() => {});
  }

  async showResult(S) {
    const R = S.result, E = this.el;
    const name = this.node.name;
    if (R.showdown && !S.allIn) {
      this.cards.hole[1].forEach((el, i) => setTimeout(() => { el.classList.add('up'); sfx.flip(); }, i * 130));
      await wait(550);
    }
    if (R.showdown) {
      const winners = R.winner === -1 ? [0, 1] : [R.winner];
      const bestSet = new Set(winners.flatMap((p) => R.best[p]));
      const all = [...this.cards.hole[0], ...this.cards.hole[1], ...this.cards.board];
      for (const el of all) {
        const c = +el.dataset.c;
        const mine = this.cards.hole[0].includes(el), theirs = this.cards.hole[1].includes(el);
        const owner = mine ? 0 : theirs ? 1 : -1;
        const inBest = bestSet.has(c) && (owner === -1 || winners.includes(owner));
        el.classList.toggle('win', inBest);
        el.classList.toggle('dim', !inBest);
      }
    }

    const won = R.winner === 0, split = R.winner === -1;
    const big = R.pot >= (this.duel.stacks[0] + this.duel.stacks[1]) * 0.45;
    E.banner.querySelector('.big').className = `big ${won ? 'good' : split ? '' : 'bad'}`;
    E.banner.querySelector('.big').textContent = split ? `Split pot · ${fmt(R.pot / 2)} each`
      : won ? `You win ${fmt(R.pot)}` : `${name} wins ${fmt(R.pot)}`;
    E.banner.querySelector('.small').textContent = R.showdown
      ? (split ? R.names[0] : R.names[R.winner])
      : won ? `${name} folded` : 'You folded';
    E.banner.classList.add('show');

    if (won || split) { sfx.win(big); haptic(big ? 'bigwin' : 'win'); }
    else if (R.showdown || R.allIn) { sfx.lose(); haptic('lose'); }
    if (won && big) { confetti(140, 0.5); shake(this.root, 7); }
    else if (!won && !split && big) shake(this.root, 5);

    await wait(300);
    const dest = split ? [0, 1] : [R.winner];
    sfx.chip(4);
    await Promise.all(dest.map((p) => flyChips(E.pot, this.seatEl(p), { n: big ? 7 : 4, dur: 420, cls: 'gold' })));
    this.setPot(0);
    this.setStack(0, R.stacks[0]); this.setStack(1, R.stacks[1]);
    if (R.showdown || R.allIn) {
      const ln = this.bot.line(R.winner === 1 ? 'win' : 'lose');
      if (ln) this.bubble(ln, { talk: true, ms: 1500 });
    }
    this.checkReveals();
    await this.pause(R.showdown ? 1700 : 750);
    E.banner.classList.remove('show');
    this.root.classList.remove('allin-mode');
    const leaving = [...this.cards.hole[0], ...this.cards.hole[1], ...this.cards.board];
    leaving.forEach((el) => el.classList.add('gone'));
    await wait(200);
  }

  pause(ms) {
    return new Promise((res) => {
      const t0 = performance.now();
      const done = () => { clearTimeout(timer); this._skip = null; res(); };
      const timer = setTimeout(done, ms * settings.pace);
      this._skip = () => { if (performance.now() - t0 > 350) done(); };
    });
  }

  // ---- bot turn ----
  async botAct(view) {
    this.setWaiting(`${this.node.name} is thinking…`);
    this.el.avatar.classList.add('thinking');
    const t0 = performance.now();
    const decision = this.bot.decide(view, this.duel.model);
    const think = this.bot.thinkTime(view, decision);
    await wait(Math.max(0, think - (performance.now() - t0)));
    this.el.avatar.classList.remove('thinking');
    this.setWaiting();
    return decision;
  }

  // ---- player turn ----
  setWaiting(note) {
    const a = this.el.actions;
    a.classList.add('waiting');
    a.classList.toggle('show-note', !!note);
    this.el.waitNote.textContent = note || '';
    this.closeRaise();
  }

  playerAct(view) {
    this.view = view;
    this.el.actions.classList.remove('waiting', 'show-note');
    haptic('tick');
    this.renderButtons(view);
    return new Promise((res) => { this._resolve = (a) => { this._resolve = null; this.setWaiting(); res(a); }; });
  }

  renderButtons(view) {
    const E = this.el;
    E.bFold.disabled = view.canCheck;
    E.bCall.innerHTML = view.canCheck ? 'Check'
      : view.callAmt >= view.myStack ? `All-in<small>${fmt(view.callAmt)}</small>` : `Call<small>${fmt(view.callAmt)}</small>`;
    E.bRaise.disabled = !view.canRaise;
    const allinOnly = view.canRaise && view.minTo >= view.maxTo;
    const verb = (view.street > 0 || view.ante) && view.oppBet === 0 ? 'Bet' : 'Raise';
    E.bRaise.innerHTML = allinOnly ? `All-in<small>${fmt(view.maxTo)}</small>` : verb;
    E.bRaise.classList.toggle('allin', allinOnly);
  }

  wireActions() {
    const E = this.el;
    E.bFold.onclick = () => this._resolve?.({ type: 'fold' });
    E.bCall.onclick = () => {
      if (!this._resolve) return;
      if (E.sheet.classList.contains('open')) { this.closeRaise(); return; }
      this._resolve(this.view.canCheck ? { type: 'check' } : { type: 'call' });
    };
    E.bRaise.onclick = () => {
      if (!this._resolve) return;
      if (E.sheet.classList.contains('open')) { this._resolve({ type: 'raise', to: this.raiseTo }); return; }
      this.openRaise();
    };
    E.slider.addEventListener('input', () => {
      const v = this.view; if (!v) return;
      const k = +E.slider.value / 100;
      let to = v.minTo + (v.maxTo - v.minTo) * k * k; // finer control at the small end
      const step = Math.max(1, v.sb);
      to = k >= 0.999 ? v.maxTo : Math.max(v.minTo, Math.round(to / step) * step);
      this.setRaise(Math.min(v.maxTo, to), null);
      E.slider.style.setProperty('--p', `${E.slider.value}%`);
    });
    document.addEventListener('keydown', (e) => {
      if (!this.root.classList.contains('active') || !this._resolve) return;
      const k = e.key.toLowerCase();
      if (k === 'f' && !E.bFold.disabled) E.bFold.click();
      else if (k === 'c' || k === 'x' || k === ' ') { e.preventDefault(); E.bCall.click(); }
      else if (k === 'r' || k === 'b' || k === 'enter') { if (!E.bRaise.disabled) E.bRaise.click(); }
      else if (k === 'escape') this.closeRaise();
    });
  }

  presetList(v) {
    const pot = v.pot, list = [];
    if (v.street === 0 && !v.ante && v.oppBet <= v.bb) {
      for (const m of [2.5, 3, 4]) list.push([`${m}×`, v.bb * m]);
      list.push(['Pot', v.oppBet + pot + v.toCall]);
    } else {
      list.push(['Min', v.minTo]);
      for (const [l, f] of [['½', 0.5], ['¾', 0.75], ['Pot', 1]]) list.push([l, v.oppBet + (pot + v.toCall) * f]);
    }
    list.push(['All-in', v.maxTo]);
    return list.map(([l, to]) => [l, Math.round(Math.max(v.minTo, Math.min(v.maxTo, to)))]);
  }

  openRaise() {
    const v = this.view, E = this.el;
    const presets = this.presetList(v);
    E.presets.innerHTML = presets.map(([l, to], i) => `<button class="preset" data-i="${i}">${l}</button>`).join('');
    $$('.preset', E.presets).forEach((b) => (b.onclick = () => { this.setRaise(presets[+b.dataset.i][1], b); this.syncSlider(); haptic('tick'); sfx.tick(); }));
    E.rsLbl.textContent = (v.street > 0 || v.ante) && v.oppBet === 0 ? 'BET' : 'RAISE TO';
    const def = presets.find(([l]) => l === '¾' || l === '2.5×') || presets[0];
    this.setRaise(def[1], E.presets.children[presets.indexOf(def)]);
    this.syncSlider();
    E.sheet.classList.add('open');
    E.bCall.innerHTML = 'Back';
    E.bFold.disabled = true;
  }
  closeRaise() {
    const E = this.el;
    if (!E.sheet.classList.contains('open')) return;
    E.sheet.classList.remove('open');
    this.raiseTo = null;
    if (this._resolve && this.view) this.renderButtons(this.view);
  }
  setRaise(to, presetBtn) {
    const v = this.view, E = this.el;
    if (to !== this.raiseTo && this.raiseTo != null) { sfx.tick(); haptic('tick'); }
    this.raiseTo = to;
    tweenNumber(E.rsV, +E.rsV.textContent.replace(/,/g, '') || 0, to, 160, fmt);
    const allin = to >= v.maxTo;
    E.bRaise.innerHTML = allin ? `All-in<small>${fmt(to)}</small>` : `${(v.street > 0 || v.ante) && v.oppBet === 0 ? 'Bet' : 'Raise to'}<small>${fmt(to)}</small>`;
    E.bRaise.classList.toggle('allin', allin);
    $$('.preset', E.presets).forEach((b) => b.classList.toggle('on', b === presetBtn));
  }
  syncSlider() {
    const v = this.view, E = this.el;
    const span = v.maxTo - v.minTo;
    const k = span > 0 ? Math.sqrt((this.raiseTo - v.minTo) / span) : 1;
    E.slider.value = Math.round(k * 100);
    E.slider.style.setProperty('--p', `${k * 100}%`);
  }
}
