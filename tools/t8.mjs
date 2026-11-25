// Force outcomes to check K.O., ladder progress, boss gear shift and quirk reveal UI.
export default async (b) => {
  await b.go('http://127.0.0.1:8077/'); await b.ev(`localStorage.setItem('allin-descent.v2', JSON.stringify({meta:{seenHelp:true,runs:1}}))`); await b.go('http://127.0.0.1:8077/');
  await b.click('[data-k="new"]'); await b.sleep(600); await b.click('[data-k="fight"]'); await b.sleep(400); await b.click('#splash'); await b.sleep(900);
  await b.ev('__game.run.match.stacks=[1990,10]');
  const step = async (n) => { for (let i = 0; i < n; i++) { await b.sleep(300); const w = await b.ev(`document.querySelector('#table .actions').classList.contains('waiting')`); if (!w) await b.click('#table [data-a="call"]'); } };
  for (let i = 0; i < 40; i++) { await step(1); const sp = await b.ev(`document.querySelector('#splash.show .sp-big')?.textContent`); if (sp === 'K.O.') { await b.sleep(300); await b.shot('60-ko'); break; } }
  await b.sleep(2200); await b.shot('61-ladder-after');
  // jump to boss: idx 3
  await b.ev(`(()=>{const r=__game.run; r.idx=3; r.match=null; localStorage.setItem('allin-descent.v2', JSON.stringify({meta:__game.meta, run:r}));})()`);
  await b.go('http://127.0.0.1:8077/'); await b.click('[data-k="cont"]'); await b.sleep(500); await b.click('[data-k="fight"]'); await b.sleep(900); await b.shot('62-boss-vs');
  await b.click('#splash'); await b.sleep(900);
  await b.ev('__game.run.match.stacks=[2100,800]; __game.game.reveal(3, __dbg.makeOpponent(__game.run.seed,3).quirks[0])');
  await b.sleep(500); await b.shot('63-reveal');
  for (let i = 0; i < 40; i++) { await step(1); const f = await b.ev(`getComputedStyle(document.querySelector('#table .flash')).opacity`); if (+f > 0.5) { await b.shot('64-gearshift'); break; } }
  await b.sleep(1500); await step(3); await b.shot('65-boss-phase2');
};
