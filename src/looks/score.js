// Ink Score: the song as a print that scrolls past a playhead. Notes and drums land as wet
// ink on a mirrored spectrum, dry into thin traces, and what's coming waits ahead as dots.
// Inks multiply on light pages, as in print, and add up like light on dark ones.
import { rgba, hash2, num, flag } from '../core/style.js';
import { NB } from '../core/analysis.js';

const TAU = Math.PI * 2;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const rgbOf = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const isLight = (c) => { const [r, g, b] = rgbOf(c); return r * 0.3 + g * 0.59 + b * 0.11 > 128; };
const settle = (age, time) => 1 - Math.exp(-Math.max(0, age) / time);

// Index of the first item at or after t.
function firstAt(list, t) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t < t) lo = m + 1; else hi = m; }
  return lo;
}
function between(list, a, b) {
  const out = [];
  for (let k = firstAt(list, a); k < list.length && list[k].t <= b; k++) out.push(list[k]);
  return out;
}

let pad = null;

// The wet part: the spectrum mirrored about the centre line, thick at the playhead and thinning
// into the past. Worked out on a small field, so its cost doesn't grow with the export size.
function bleed(g, s, head, pps, mid, reach) {
  const { A, t, box, pal, p } = s;
  const scale = 200 / Math.max(box.w, box.h);
  const w = Math.max(20, Math.round(box.w * scale)), h = Math.max(20, Math.round(box.h * scale));
  if (!pad || pad.width !== w || pad.height !== h) pad = new OffscreenCanvas(w, h);
  const pg = pad.getContext('2d'), img = pg.createImageData(w, h), d = img.data;
  const wetInks = [rgbOf(pal.colors[0]), rgbOf(pal.colors[1]), rgbOf(pal.fg)];
  const above = [rgbOf(pal.colors[3]), rgbOf(pal.colors[4])], below = [rgbOf(pal.colors[1]), rgbOf(pal.colors[0])];
  const hx = (head - box.x) * scale, cy = (mid - box.y) * scale, half = reach * scale * 1.12;
  const wide = 200 * 0.055 * p.bleed;
  // The spectrum at a moment, by distance from the centre line, softened over time and pitch.
  const rows = Math.ceil(half * 1.05) + 1, bands = new Float32Array(NB);
  const profile = (time, spread, out) => {
    bands.fill(0);
    for (let k = -2; k <= 2; k++) {
      const f = A.idx(Math.max(0, Math.min(t, time + k * spread))) * NB;
      for (let b = 0; b < NB; b++) bands[b] += A.f.bands[f + b] / 5;
    }
    for (let y = 0; y < rows; y++) {
      const c = Math.min(1, y / half) * (NB - 1);
      let sum = 0, weight = 0;
      for (let b = Math.max(0, Math.floor(c) - 3); b <= Math.min(NB - 1, Math.floor(c) + 4); b++) {
        const q = Math.exp(-((b - c) ** 2) / 3.5);
        sum += bands[b] * q; weight += q;
      }
      out[y] = (sum / weight) ** 2 * clamp((1.05 - y / half) * 5);
    }
    return out;
  };
  const now = profile(t, 0.008, new Float32Array(rows)), then = new Float32Array(rows);
  for (let px = 0; px < w; px++) {
    const dx = px + 0.5 - hx, past = -dx / scale / pps;
    if (past > t || dx > wide * 9) continue;
    const comb = 1 + 0.16 * Math.cos(px * 2.1);
    if (dx < 0) profile(t - past, 0.05, then);
    for (let py = 0; py < h; py++) {
      const y = Math.round(Math.abs(py + 0.5 - cy));
      if (y >= rows) continue;
      const e = now[y], girth = wide * (0.18 + 1.2 * e);
      const wet = (e * 2.4 * Math.exp(-((dx / girth) ** 2)) + (dx > 0 ? 0.4 * e * Math.exp(-dx / (girth * 1.2)) : 0)) * comb;
      const dry = dx < 0 ? then[y] * p.bleed * 0.75 * Math.exp(-past * 0.35) * (1 - Math.exp(dx / wide)) * comb : 0;
      const wetA = 1 - Math.exp(-wet * 2), dryA = 1 - Math.exp(-dry), alpha = wetA + dryA * (1 - wetA);
      if (alpha < 0.004) continue;
      // Thin ink shows the first colour, thicker the second, and the thickest is nearly black.
      const c = clamp(wet * 0.8) * 2, k = Math.min(1, Math.floor(c)), q = c - k, o = (py * w + px) * 4;
      const pair = py + 0.5 < cy ? above : below, m = Math.min(1, (y / half) * 1.4);
      for (let n = 0; n < 3; n++) {
        const wetC = wetInks[k][n] + (wetInks[k + 1][n] - wetInks[k][n]) * q, dryC = pair[0][n] + (pair[1][n] - pair[0][n]) * m;
        d[o + n] = (wetC * wetA + dryC * dryA * (1 - wetA)) / alpha;
      }
      d[o + 3] = 255 * alpha;
    }
  }
  pg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(pad, box.x, box.y, box.w, box.h);
}

const score = {
  id: 'score', name: 'Ink Score', group: 'Organic', kind: 'instant', svg: false, offline: true,
  desc: 'Notes and drums land as wet ink on a scrolling score; best on light pages',
  params: [
    num('span', 'Seconds shown', 2, 16, 0.5, 5), num('head', 'Playhead', 0.15, 0.85, 0.01, 0.55), num('height', 'Height', 0.3, 1, 0.01, 0.72),
    num('size', 'Circle size', 0.3, 2.5, 0.05, 1), num('bleed', 'Bleed', 0, 2.5, 0.05, 1), num('line', 'Line', 0.4, 3, 0.05, 1),
    flag('traces', 'Traces'), flag('rings', 'Kick rings'), flag('sprouts', 'Snare sprouts'), flag('ahead', 'Notes to come'),
  ],
  draw(g, s) {
    const { A, t, box, pal, u, p, seed } = s;
    const notes = A.notes ?? [];
    const pps = box.w / p.span, head = box.x + box.w * p.head, mid = box.y + box.h / 2;
    const reach = (box.h * p.height) / 2, thin = Math.max(0.6, u * 1.5 * p.line * s.brush);
    const xAt = (time) => head + (time - t) * pps;
    const oldest = t - (head - box.x) / pps, newest = t + (box.x + box.w - head) / pps;
    let lo = A.noteLo, hi = A.noteHi;
    if (lo === undefined && notes.length) {
      lo = A.noteLo = notes.reduce((m, n) => Math.min(m, n.pitch), 127);
      hi = A.noteHi = notes.reduce((m, n) => Math.max(m, n.pitch), 0);
    }
    const lift = (n) => (n.pitch - lo + 0.5) / Math.max(12, hi - lo + 1);
    const yAt = (n) => mid - (lift(n) * 2 - 1) * reach * 0.8;
    const inkOf = (n) => pal.colors[Math.min(4, Math.floor(clamp(lift(n) * 0.85 + 0.15 * hash2(n.pitch, 3, seed)) * 5))];
    const leaf = pal.colors[1];
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    const ring = (x, y, r, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
    const line = (x0, y0, x1, y1, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    // A stain, soft at the rim.
    const stain = (x, y, r, c, a) => {
      if (r < 0.5 || a < 0.01) return;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, rgba(c, a)); grad.addColorStop(0.62, rgba(c, a * 0.72)); grad.addColorStop(1, rgba(c, 0));
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };

    g.save();
    g.globalCompositeOperation = isLight(pal.bg) ? 'multiply' : 'screen';
    g.lineCap = 'round'; g.lineJoin = 'round';

    if (p.bleed > 0) bleed(g, s, head, pps, mid, reach);

    // The centre line, printed as far as the song has got, and the playhead's hairline.
    const start = Math.max(box.x, xAt(0));
    line(start, mid, head, mid, rgba(pal.fg, 0.8), thin * 1.5);
    const hair = g.createLinearGradient(0, mid - reach * 1.35, 0, mid + reach * 1.35);
    hair.addColorStop(0, rgba(leaf, 0)); hair.addColorStop(0.2, rgba(leaf, 0.8)); hair.addColorStop(0.5, rgba(pal.fg, 1));
    hair.addColorStop(0.8, rgba(leaf, 0.8)); hair.addColorStop(1, rgba(leaf, 0));
    g.fillStyle = hair;
    g.fillRect(head - thin / 2, mid - reach * 1.35, thin, reach * 2.7);

    if (p.rings) for (const h of between(A.byType.kick, t - 2.2, t)) {
      const age = t - h.t, x = xAt(h.t), fade = 1 - age / 2.2;
      const r = u * 230 * p.size * (0.4 + 0.6 * h.strength) * (0.25 + 0.75 * settle(age, 0.16));
      stain(x, mid, u * 95 * p.size * (0.6 + 0.4 * settle(age, 0.05)), leaf, 0.75 * h.strength * fade);
      ring(x, mid, r, rgba(leaf, 0.85 * fade), thin * (1 + 5 * Math.exp(-age * 5)));
      dot(x, mid, thin * 2.4, rgba(pal.fg, 0.9));
    }

    if (p.sprouts) for (const h of between(A.byType.snare, oldest - 1, t)) {
      const age = t - h.t, x = xAt(h.t), grow = settle(age, 0.09), key = Math.round(h.t * 100);
      const tall = reach * (0.62 + 0.4 * hash2(key, 1, seed)) * (0.7 + 0.3 * h.strength), lean = u * (50 + 70 * hash2(key, 2, seed)) * p.size;
      for (const side of [-1, 1]) {
        const nx = x + lean * grow, ny = mid + side * tall * grow;
        g.strokeStyle = rgba(leaf, 0.85); g.lineWidth = thin * 1.5;
        g.beginPath(); g.moveTo(x, mid); g.quadraticCurveTo(x, mid + side * tall * grow * 0.75, nx, ny); g.stroke();
        const r = u * 30 * p.size * grow * (0.6 + 0.4 * h.strength);
        stain(nx, ny, r * 1.6, leaf, 0.8 * (0.35 + 0.65 * Math.exp(-age * 0.8)));
        ring(nx, ny, r, rgba(leaf, 0.8), thin);
        dot(nx, ny, thin * 1.8, pal.fg);
        const twig = settle(age - 0.07, 0.1);
        for (let k = 0; k < 3 && twig > 0; k++) {
          const a = side * (0.35 + k * 0.42 + 0.3 * hash2(key, 5 + k, seed)), l = r * (1.7 + 0.9 * hash2(key, 9 + k, seed)) * twig;
          const ex = nx + Math.cos(a) * l, ey = ny + Math.sin(a) * l;
          line(nx, ny, ex, ey, rgba(leaf, 0.9), thin * 1.6);
          dot(ex, ey, thin * 2.6, leaf);
        }
      }
    }

    // Notes in the order they were played, each joined to the one before by a square trace.
    let prev = null;
    for (let k = firstAt(notes, oldest - 8); k < notes.length && notes[k].t <= t; k++) {
      const n = notes[k], age = t - n.t, x = xAt(n.t), y = yAt(n), end = Math.min(head, xAt(n.t + n.dur));
      const c = inkOf(n), r = u * (18 + 46 * n.vel) * p.size * (0.7 + 0.6 * hash2(k, 7, seed));
      if (p.traces && prev && n.t - prev.t < 1.2) {
        const drawn = settle(age, 0.05);
        g.strokeStyle = rgba(pal.fg, 0.6); g.lineWidth = thin * 0.8;
        g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(x, prev.y); g.lineTo(x, prev.y + (y - prev.y) * drawn); g.stroke();
      }
      prev = { t: n.t, x, y };
      if (Math.max(end, x + r * 2) < box.x) continue;
      const crowd = firstAt(notes, n.t + 0.5) - firstAt(notes, n.t - 0.5), ease = Math.min(1, Math.sqrt(8 / Math.max(1, crowd)));
      const wet = Math.exp(-age * 1.1), open = settle(age, 0.07);
      stain(x, y, r * 1.9 * (0.5 + 0.5 * open), c, (0.42 + 0.5 * wet) * ease);
      line(x, y, end, y, rgba(c, 0.35), thin * (5 + 7 * wet));
      line(x, y, end, y, rgba(pal.fg, 0.85), thin * 1.3);
      ring(x, y, r * open, rgba(c, 0.95), thin * (1.2 + 2.5 * wet));
      dot(x, y, thin * 2.8, pal.fg);
      dot(end, y, thin * 1.7, pal.fg);
      // A note still sounding throws a row of drying spots off the playhead.
      if (n.t + n.dur > t || age < 0.12) for (let m = 1; m <= 6; m++) {
        for (const side of [-1, 1]) dot(head + side * m * u * 17, y, thin * (3.4 - m * 0.42), rgba(pal.colors[0], 0.75 / Math.sqrt(m)));
      }
    }

    if (p.ahead) {
      const nearness = (time) => 0.35 + 0.65 * (1 - (time - t) / Math.max(0.01, newest - t));
      for (const n of between(notes, t, newest)) dot(xAt(n.t), yAt(n), thin * (1.3 + n.vel), rgba(pal.fg, nearness(n.t)));
      for (const h of between(A.hits, t, newest)) {
        const x = xAt(h.t), c = rgba(h.type === 'kick' ? pal.fg : pal.colors[0], nearness(h.t));
        if (h.type === 'kick') dot(x, mid, thin * 2, c);
        else for (const side of [-1, 1]) dot(x, mid + side * reach * (h.type === 'snare' ? 0.62 : 0.9), thin * 1.3, c);
      }
    }
    g.restore();
  },
};

export default [score];
