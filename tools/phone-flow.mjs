export default async (a) => {
  const scr = () => a.ev(`document.querySelector('.screen.active').id + (document.querySelector('#sheet').classList.contains('open')?'+sheet':'')`);
  console.log('resume state', await scr(), await a.ev(`__game.run?.idx`));
  await a.click('[data-k=cont]'); await a.sleep(600); console.log('after continue (title)', await scr());
  await a.click('[data-k=go]'); await a.sleep(500); console.log('splash shown', await a.ev(`document.querySelector('#splash').className`));
  await a.click('#splash'); await a.sleep(1500); console.log('after VS', await scr(), 'idx', await a.ev(`__game.run.idx`));
  // back button: table -> pause menu -> close
  console.log('back1', await a.ev(`__onBack()`), await scr()); await a.sleep(500);
  console.log('back2', await a.ev(`__onBack()`), await scr()); await a.sleep(500);
  // speed: open menu and cycle to Slow, time a bot think
  await a.ev(`__onBack()`); await a.sleep(500);
  for (let i = 0; i < 3; i++) { await a.click('#sheet [data-k=pace]'); await a.sleep(150); }
  console.log('pace', await a.ev(`document.querySelector('#sheet [data-k=pace]').textContent + ' meta=' + __game.meta.pace`));
  await a.ev(`__onBack()`); await a.sleep(400);
  // lose match -> next screen -> End game
  await a.ev(`(()=>{const r=__game.run; r.match.stacks=[0, 2000]; __dbg.endMatch(__dbg.makeOpponent(r.seed,r.idx)); })()`);
  await a.sleep(5500); console.log('after loss', await scr(), await a.ev(`__game.run.lives + ' ' + document.querySelector('.nx-k').textContent`));
  await a.click('[data-k=end]'); await a.sleep(800); console.log('after end game', await scr(), await a.ev(`document.querySelector('#end h2').textContent + ' | ' + document.querySelector('#end .page-sub').textContent + ' run=' + JSON.stringify(__game.run)`));
  await a.click('#end [data-k=title]'); await a.sleep(600); console.log('title back', await scr(), 'back at title ->', await a.ev(`__onBack()`));
};
