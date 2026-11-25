import { evalHand, handName, best5, cardName } from '../js/cards.js';
import { headsUpEquity } from '../js/equity.js';
const R = '23456789TJQKA', S = 'shdc';
const c = (s) => s.split(' ').map((t) => R.indexOf(t[0]) * 4 + S.indexOf(t[1]));
const cases = [
  ['As Ks Qs Js Ts 2d 3c', 'Royal Flush'], ['5h 4h 3h 2h Ah Kd Kc', 'Straight Flush, Five high'],
  ['9s 9h 9d 9c 2s 3s 4d', 'Four Nines'], ['Ks Kh Kd 7c 7s 2d 3c', 'Full House, Kings full of Sevens'],
  ['Ks Kh Kd 7c 7s 7d 3c', 'Full House, Kings full of Sevens'], ['As 9s 7s 4s 2s Kd Kc', 'Flush, Ace high'],
  ['As 2d 3c 4h 5s 9d Kc', 'Straight, Five high'], ['Ts Jd Qc Kh As 2d 2c', 'Straight, Ace high'],
  ['7s 7d 7c 2h 4s 9d Kc', 'Three Sevens'], ['Ks Kd 7c 7h 4s 4d 2c', 'Two Pair, Kings & Sevens'],
  ['Qs Qd 7c 2h 4s 9d Kc', 'Pair of Queens'], ['As 3d 7c 9h Js 4d 2c', 'Ace high'],
];
let bad = 0;
for (const [h, want] of cases) { const got = handName(evalHand(c(h))); if (got !== want) { bad++; console.log('FAIL', h, got, '!=', want); } }
// kicker ordering
if (!(evalHand(c('As Ad Kc 7h 4s 3d 2c')) > evalHand(c('As Ad Qc Jh 9s 3d 2c')))) { bad++; console.log('FAIL kicker'); }
console.log('best5', best5(c('Ks Kh Kd 7c 7s 2d 3c')).map(cardName).join(' '));
const [e] = headsUpEquity(c('As Ah'), c('Kd Kc'), []);
console.log('AA vs KK ≈ 0.82:', e.toFixed(3), ' flop exact:', headsUpEquity(c('Ah Kh'), c('Qs Qd'), c('2h 7h 9c'))[0].toFixed(3));
console.log(bad ? `${bad} failures` : 'all evaluator tests pass');
