// The pop-out for Listen. The Listen window owns the settings; this edits a copy and sends it over.
import { LIVE_LOOKS, LOOKS } from '../looks/index.js';
import { PALETTES } from '../core/style.js';
import { slider, chooser, lookControls } from './controls.js';

const $ = (id) => document.getElementById(id);
const palettes = Object.values(PALETTES);
let view = null;

const send = () => window.sp.tellListen({ set: view });

function render() {
  const look = LOOKS[view.look], basics = $('basics');
  basics.replaceChildren();
  chooser(basics, 'Look', LIVE_LOOKS.map((l) => l.name), LIVE_LOOKS.findIndex((l) => l.id === view.look), (k) => { view.look = LIVE_LOOKS[k].id; send(); render(); });
  chooser(basics, 'Palette', palettes.map((p) => p.label), palettes.findIndex((p) => p.id === view.palette), (k) => { view.palette = palettes[k].id; send(); });
  slider(basics, 'Brush', 0.3, 3, 0.05, view.brush, (v) => { view.brush = v; send(); });
  slider(basics, 'Motion', 0.2, 3, 0.05, view.motion, (v) => { view.motion = v; send(); });
  slider(basics, 'Density', 0.3, 2, 0.05, view.density, (v) => { view.density = v; send(); });

  $('videoBox').hidden = !look.needsVideo;
  $('paramsHead').hidden = !look.params?.length;
  $('paramsTitle').textContent = `${look.name} settings`;
  const host = $('params');
  host.replaceChildren();
  lookControls(host, look, (view.params[look.id] ??= {}), render, send);
}

$('reset').onclick = () => { delete view.params[view.look]; send(); render(); };
$('chooseVideo').onclick = async () => {
  const file = await window.sp.pickVideo();
  if (file) window.sp.tellListen({ video: file });
};

window.sp.onListen((m) => {
  if (m.state) { view = m.state; render(); }
  if (m.note !== undefined) $('videoNote').textContent = m.note;
});
window.sp.tellListen({ ask: true });
