export default async (b) => {
  await b.go('http://127.0.0.1:8077/'); await b.ev(`localStorage.setItem('allin-descent.v2', JSON.stringify({meta:{seenHelp:true,runs:1}}))`); await b.go('http://127.0.0.1:8077/');
  await b.click('[data-k="new"]'); await b.sleep(500);
  await b.ev(`(()=>{const r=__game.run; r.idx=3; r.match={stacks:[2200,800],handNo:2,button:0,model:{hands:0,vpip:0,pfr:0,foldedPre:0,facedPreRaise:0,br:0,calls:0,faced:0,folds:0},bot:{phase:0,tilt:0}}; localStorage.setItem('allin-descent.v2', JSON.stringify({meta:__game.meta, run:r}));})()`);
  await b.go('http://127.0.0.1:8077/'); await b.click('[data-k="cont"]');
  for (let i = 0; i < 12; i++) { await b.sleep(150); const f = await b.ev(`getComputedStyle(document.querySelector('#table .flash')).opacity`); if (+f > 0.6) { await b.shot('66-gearshift'); break; } }
  await b.sleep(1500);
  console.log('phase now', await b.ev('__game.run.match.bot.phase'), await b.ev(`document.querySelector('#table .avatar').className`));
};
