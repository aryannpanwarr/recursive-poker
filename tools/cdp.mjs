// Tiny Chromium DevTools driver for screenshots + scripted play. Usage: node tools/cdp.mjs script.mjs
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const OUT = process.env.OUT || '.';
const W = +(process.env.W || 412), H = +(process.env.H || 892);
const chrome = spawn('chromium', ['--headless=new', '--remote-debugging-port=9333', `--window-size=${W},${H}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--user-data-dir=/tmp/claude-1000/cdp-profile', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const logs = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value ?? a.description).join(' '));
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
const api = {
  send, logs,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  async go(url) { await send('Page.navigate', { url }); await api.sleep(1200); },
  async ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) logs.push('EVAL ERR: ' + JSON.stringify(r.result.exceptionDetails.exception?.description)); return r.result?.result?.value; },
  async shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64')); },
  async click(sel) { return api.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return 'missing'; e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); e.click(); return 'ok'})()`); },
};
try { const mod = await import(new URL(process.argv[2], 'file://' + process.cwd() + '/').href); await mod.default(api); }
catch (e) { console.log('SCRIPT ERROR', e); }
finally { console.log(logs.join('\n') || '(no console output)'); chrome.kill(); process.exit(0); }
