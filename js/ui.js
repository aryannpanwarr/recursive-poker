import { rankOf, suitOf, rankLabel, SUIT_SYM, isRed } from './cards.js';
import { sfx, haptic } from './fx.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const pct = (x) => `${Math.round(x * 100)}%`;
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const chipHTML = (cls = '') => `<span class="chip ${cls}"></span>`;

export function frontHTML(c) {
  const s = SUIT_SYM[suitOf(c)];
  return `<span class="r">${rankLabel(rankOf(c))}</span><span class="s">${s}</span><span class="pip">${s}</span>`;
}
export function cardEl(c, { up = false, size = '' } = {}) {
  const el = document.createElement('div');
  el.className = `card ${size} ${up ? 'up' : ''}`;
  el.dataset.c = c;
  el.innerHTML = `<div class="inner"><div class="face front ${isRed(c) ? 'red' : ''}">${frontHTML(c)}</div><div class="face back"></div></div>`;
  return el;
}

const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

// Animate an element (already in its final place) in from a point.
export function flyIn(el, fromRect, { dur = 380, delay = 0, rot = -18, scale = 0.6 } = {}) {
  const to = center(el.getBoundingClientRect()), from = center(fromRect);
  return el.animate(
    [{ translate: `${from.x - to.x}px ${from.y - to.y}px`, rotate: `${rot}deg`, scale, opacity: 0.2 }, { translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 }],
    { duration: dur, delay, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' },
  ).finished.catch(() => {});
}

// Fly a few chips from one element to another.
export function flyChips(fromEl, toEl, { n = 3, dur = 420, cls = '' } = {}) {
  if (!fromEl || !toEl) return Promise.resolve();
  const a = center(fromEl.getBoundingClientRect()), b = center(toEl.getBoundingClientRect());
  let last;
  for (let i = 0; i < n; i++) {
    const c = h(`<span class="chip chip-fly ${cls}"></span>`);
    document.body.appendChild(c);
    const jx = (Math.random() - 0.5) * 14, jy = (Math.random() - 0.5) * 10;
    last = c.animate(
      [{ transform: `translate(${a.x - 10 + jx}px, ${a.y - 10 + jy}px) scale(.8)`, opacity: 0 },
       { opacity: 1, offset: 0.15 },
       { transform: `translate(${b.x - 10 + jx / 2}px, ${b.y - 10 + jy / 2}px) scale(1)`, opacity: 1 }],
      { duration: dur, delay: i * 45, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' },
    );
    last.finished.then(() => c.remove()).catch(() => c.remove());
  }
  return last.finished.catch(() => {});
}

// ---- toast ----
let toastTimer;
export function toast(msg, ms = 1800) {
  const t = $('#toast');
  t.innerHTML = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---- bottom sheet ----
let sheetClose = null;
export function openSheet(html, { locked = false, onClose } = {}) {
  const veil = $('#veil'), sheet = $('#sheet');
  sheet.innerHTML = `<div class="grab"></div>${html}`;
  requestAnimationFrame(() => { veil.classList.add('open'); sheet.classList.add('open'); });
  sfx.whoosh();
  const close = () => {
    veil.classList.remove('open'); sheet.classList.remove('open');
    veil.onclick = null; sheetClose = null;
    onClose?.();
  };
  veil.onclick = locked ? null : () => { haptic('tap'); close(); };
  sheetClose = close;
  return { el: sheet, close };
}
export const closeSheet = () => sheetClose?.();

// Tap feedback for every button.
export function wireTapFeedback(root) {
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) { haptic('tap'); sfx.tap(); }
  }, { passive: true });
}

export function showScreen(id) {
  for (const s of $$('.screen')) s.classList.toggle('active', s.id === id);
}
