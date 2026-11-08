// Listen has no whole track to find bars in, so it builds them as the kicks arrive.
import { LiveAnalysis } from '../src/core/live.js';
import { barAt, chopAt } from '../src/core/chop.js';
import { SR, FR } from '../src/core/analysis.js';

let fails = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  ${detail}`); if (!ok) fails++; };

function kicks(seconds, bpm, phase) {
  const x = new Float32Array(seconds * SR), beat = 60 / bpm;
  for (let k = 0; phase + k * beat < seconds; k++) {
    const at = Math.round((phase + k * beat) * SR);
    for (let i = 0; i < 0.12 * SR && at + i < x.length; i++) x[at + i] = 0.8 * Math.sin((2 * Math.PI * 55 * i) / SR) * Math.exp(-i / (0.03 * SR));
  }
  return x;
}

const bpm = 128, beat = 60 / bpm, phase = 0.23, sound = kicks(70, bpm, phase);
const A = new LiveAnalysis();
const indexes = [];
for (let p = 0; p + 1024 <= sound.length; p += 1024) {
  const chunk = sound.subarray(p, p + 1024);
  A.push(chunk, chunk);
  indexes.push(barAt(A, A.time).index);
}

const d = A.downbeats, gaps = d.slice(1).map((v, k) => v - d[k]);
const settled = gaps.slice(6);
check('bars arrive', d.length > 20, `${d.length} bars`);
check('tempo read', Math.abs(A.bpm - bpm) <= 2, `${A.bpm} BPM`);
check('bars are four beats long', settled.every((v) => Math.abs(v - beat * 4) < 0.14), `${Math.min(...settled).toFixed(3)} to ${Math.max(...settled).toFixed(3)} s, want ${(beat * 4).toFixed(3)}`);

const firstKick = A.byType.kick.at(-1).t;
const offBeat = (v) => { const x = (v - firstKick) / beat; return Math.abs(x - Math.round(x)) * beat; };
const late = d.slice(-10).map(offBeat);
check('bars land on the kicks', late.every((v) => v < 0.05), late.map((v) => v.toFixed(3)).join(' '));

const after = indexes.slice(Math.round((30 * SR) / 1024));
check('bar count only moves forward', after.every((v, k) => k === 0 || v >= after[k - 1]));
check('bar count keeps moving, or Mix would stall', after.at(-1) - after[0] > 10, `${after[0]} to ${after.at(-1)}`);

{
  const fresh = new LiveAnalysis();
  const bar = barAt(fresh, 3);
  check('before any bars, a default grid', bar.len === 2 && bar.index === 1);
  check('chop works with nothing heard', Number.isFinite(chopAt(fresh, 0, { time: 7, gate: 2 }).time));
}
void FR;

console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
