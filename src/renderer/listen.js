import { LiveAnalysis } from '../core/live.js';
import { Stage, defaultScene } from '../core/stage.js';
import { LIVE_LOOKS } from '../looks/index.js';
import { PALETTES } from '../core/style.js';
import { SR } from '../core/analysis.js';
import { VideoSource } from './video.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c'), g = canvas.getContext('2d');
const A = new LiveAnalysis();
const stage = new Stage();
const scene = { ...defaultScene(), look: 'spectrum', chrome: false, readouts: false, title: 'Listening' };
const SLIDERS = ['brush', 'motion', 'density'];
let pinned = true, videoFile = '', videoNote = 'No video chosen.', videoJob = 0, videoBusy = false;

for (const l of LIVE_LOOKS) $('look').add(new Option(l.name, l.id));
for (const p of Object.values(PALETTES)) $('palette').add(new Option(p.label, p.id));

const usable = (id) => LIVE_LOOKS.some((l) => l.id === id);
function adopt(s) {
  if (usable(s.look)) scene.look = s.look;
  if (PALETTES[s.palette]) scene.palette = s.palette;
  for (const k of SLIDERS) if (Number.isFinite(s[k])) scene[k] = s[k];
  if (s.params && typeof s.params === 'object') scene.params = s.params;
}
const shared = () => ({ look: scene.look, palette: scene.palette, brush: scene.brush, motion: scene.motion, density: scene.density, params: scene.params });

try {
  const saved = JSON.parse(localStorage.getItem('listen') ?? '{}');
  adopt(saved);
  if (saved.pinned === false) pinned = false;
  if (typeof saved.videoFile === 'string') videoFile = saved.videoFile;
} catch { /* the defaults are fine */ }

const remember = () => { try { localStorage.setItem('listen', JSON.stringify({ ...shared(), pinned, videoFile })); } catch {} };
const showBar = () => { $('look').value = scene.look; $('palette').value = scene.palette; };
const tellState = () => window.sp.tellListen({ state: shared(), note: videoNote });
const setNote = (note) => { videoNote = note; window.sp.tellListen({ note }); };

async function loadVideo(file) {
  const job = ++videoJob, name = file.split(/[\\/]/).pop();
  videoBusy = true;
  setNote(`Preparing ${name}`);
  try {
    const info = await window.sp.prepareVideo(file);
    const source = await new VideoSource(info).open();
    if (job !== videoJob) { source.close(); window.sp.dropVideo(info.dir); return; }
    const old = scene.video;
    scene.video = source;
    if (old) { old.close(); window.sp.dropVideo(old.dir); }
    videoFile = file;
    scene.look = 'video';
    videoNote = name;
    videoBusy = false;
    showBar();
    remember();
    tellState();
  } catch (e) {
    if (job !== videoJob) return;
    console.error(e);
    videoFile = '';
    videoBusy = false;
    remember();
    setNote(`Couldn't read ${name}.`);
  }
}

// The frames are only made when the Video look wants them, because that takes a while.
const wakeVideo = () => { if (scene.look === 'video' && !scene.video && videoFile && !videoBusy) loadVideo(videoFile); };

showBar();
wakeVideo();
$('look').onchange = (e) => { scene.look = e.target.value; remember(); tellState(); wakeVideo(); };
$('palette').onchange = (e) => { scene.palette = e.target.value; remember(); tellState(); };
$('settings').onclick = () => window.sp.openListenSettings();
$('close').onclick = () => window.sp.closeListen();
const showPin = () => {
  $('pin').classList.toggle('on', pinned);
  $('pin').title = pinned ? 'Always on top: on' : 'Always on top: off';
  window.sp.pinListen(pinned);
};
$('pin').onclick = () => { pinned = !pinned; showPin(); remember(); };
showPin();

window.sp.onListen((m) => {
  if (m.ask) tellState();
  if (m.set) { adopt(m.set); showBar(); remember(); wakeVideo(); }
  if (m.video) loadVideo(m.video);
});
window.sp.onVideoProgress((frames) => {
  if (videoBusy) setNote(`Preparing ${videoFile ? videoFile.split(/[\\/]/).pop() : 'video'}: ${frames} frames`);
});
addEventListener('pagehide', () => { if (scene.video) window.sp.dropVideo(scene.video.dir); });

let heard = 0;

async function start() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  const tracks = stream.getAudioTracks();
  if (!tracks.length) throw new Error('No system audio was offered');
  const ctx = new AudioContext({ sampleRate: SR });
  const src = ctx.createMediaStreamSource(new MediaStream(tracks));
  const proc = ctx.createScriptProcessor(1024, 2, 2);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
  proc.onaudioprocess = (e) => {
    const l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1);
    for (let i = 0; i < l.length; i += 16) if (Math.abs(l[i]) > 1e-4) { heard = performance.now(); break; }
    A.push(l, r);
  };
  await ctx.resume();
  window.__listen = { A, ctx, heardAt: () => heard };
}

function draw() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  stage.lookAhead(A, A.time, scene);
  stage.render(g, w, h, A, A.time, scene);
  $('msg').style.display = performance.now() - heard < 3000 ? 'none' : 'flex';
  const m = A.f.loudM[A.n - 1];
  $('readout').textContent = `${A.bpm ? `${A.bpm} BPM  ` : ''}${A.key ? `${A.key.name}  ` : ''}${m > -70 ? `${m.toFixed(1)} LUFS` : ''}`;
}

function frame() {
  requestAnimationFrame(frame);
  draw();
}

window.__listenView = { A, scene, stage, draw, canvas };
start().catch((e) => { $('msg').textContent = `Could not capture sound: ${e.message}`; heard = -1e9; window.__listenError = e.message; });
requestAnimationFrame(frame);
