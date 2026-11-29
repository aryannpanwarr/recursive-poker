// Plays a few hands of the ante game on the phone, sampling state each hand.
export default async (a) => {
  await a.ev(`(()=>{const k='allin-descent.v2'; const d=JSON.parse(localStorage.getItem(k)||'{}'); d.meta=d.meta||{}; d.run=null; d.meta={...(d.meta||{}), seenHelp:true}; localStorage.setItem(k, JSON.stringify(d)); location.reload()})()`);
  await a.sleep(1500);
  await a.click('[data-k=new]'); await a.sleep(500); await a.click('#splash'); await a.sleep(1200);
  const t0 = Date.now(); let lastHand = -1, acts = 0;
  while (Date.now() - t0 < 60000) {
    const st = await a.ev(`(()=>{const r=__game.run; if(!r||!r.match) return {s:'nomatch'}; const w=document.querySelector('.actions'); return {s: w&&!w.classList.contains('waiting')?'turn':'wait', h: r.match.handNo, stacks: r.match.stacks, blinds: document.querySelector('.blinds').innerText.replace(/\\n/g,' | '), pot: document.querySelector('.pot')?.innerText}})()`);
    if (st.s === 'nomatch') { console.log('match over'); break; }
    if (st.h !== lastHand) { lastHand = st.h; console.log(JSON.stringify(st)); if (st.h === 1 || st.h === 3) { await a.sleep(1200); await a.shot('ante-h' + st.h); } }
    if (st.s === 'turn') {
      acts++;
      // mix it up: sometimes open the raise sheet and bet the default
      if (acts % 3 === 0 && await a.ev(`!document.querySelector('[data-a=raise]').disabled`)) {
        await a.click('[data-a=raise]'); await a.sleep(400);
        if (acts === 3) await a.shot('ante-raise');
        await a.click('[data-a=raise]');
      } else await a.click('[data-a=call]');
    }
    await a.sleep(300);
  }
  console.log(await a.ev(`JSON.stringify({screen: document.querySelector('.screen.active').id, idx: __game.run?.idx, lives: __game.run?.lives})`));
};
