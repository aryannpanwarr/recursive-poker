export default async (b) => {
  await b.go('http://127.0.0.1:8077/'); await b.ev('localStorage.clear()'); await b.go('http://127.0.0.1:8077/');
  await b.click('[data-k="new"]'); await b.sleep(900); await b.shot('50-help');
  await b.click('#veil'); await b.sleep(500); await b.shot('51-ladder');
  await b.click('[data-k="fight"]'); await b.sleep(700); await b.shot('52-vs');
  await b.sleep(2600);
  let shots = 0;
  for (let i = 0; i < 400; i++) {
    await b.sleep(300);
    const st = await b.ev(`(()=>({scr:document.querySelector('.screen.active')?.id, w:document.querySelector('#table .actions').classList.contains('waiting'), sp:document.querySelector('#splash.show .sp-big')?.textContent, toast:document.querySelector('#toast.show')?.textContent, idx:__game.run?.idx}))()`);
    if (st.toast && /Read/.test(st.toast) && shots < 3) { await b.shot('55-reveal-' + shots++); }
    if (st.sp) { await b.shot('56-splash-' + st.idx); await b.sleep(400); if (st.idx >= 1) break; continue; }
    if (st.scr === 'ladder') { await b.click('[data-k="fight"]'); continue; }
    if (i === 12) await b.shot('53-table');
    if (st.scr === 'table' && !st.w) await b.click(Math.random() < 0.25 ? '#table [data-a="fold"]' : '#table [data-a="call"]');
  }
  console.log(JSON.stringify(await b.ev('({idx:__game.run?.idx, lives:__game.run?.lives, rev:__game.run?.revealed, stats:__game.run?.stats})')));
};
