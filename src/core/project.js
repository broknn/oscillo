// A project is one song's work: the setup a preset keeps, plus the title, the typed tempo and
// links to the track, video and pictures. Files can come from someone else, so opening one
// rebuilds it field by field, as share codes do.
import { cleanShared } from './sharecode.js';

export const PROJECT_VERSION = 1;
const EXPORT = { length: ['15', '30', 'full'], res: ['HD', '4K'], fps: ['30', '60'], start: ['best', 'head'] };

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const link = (v) => (isObject(v) && typeof v.path === 'string' && v.path ? { path: v.path, name: text(v.name, 200) } : null);

export function makeProject({ setup, title, track, video, image, images, output, at }) {
  return {
    app: 'oscillo', version: PROJECT_VERSION, setup, title, at,
    files: { track: track ?? null, video: video ?? null, image: image ?? null, images: images ?? [] },
    output,
  };
}

export function cleanProject(raw, known, defaults) {
  if (!isObject(raw) || raw.app !== 'oscillo') throw new Error('This is not an Oscillo project');
  if (raw.version > PROJECT_VERSION) throw new Error('This project was made by a newer Oscillo');
  const files = isObject(raw.files) ? raw.files : {}, output = isObject(raw.output) ? raw.output : {};
  const t = isObject(files.track) ? files.track : null;
  let track = link(t);
  if (t?.demo) track = { demo: true, name: 'Demo beat' };
  if (track && t.bpm >= 30 && t.bpm <= 300) track.bpm = t.bpm;
  const out = {};
  for (const [id, options] of Object.entries(EXPORT)) if (options.includes(output[id])) out[id] = output[id];
  return {
    setup: cleanShared(raw.setup, known, defaults),
    title: text(raw.title, 300),
    at: Number.isFinite(raw.at) && raw.at > 0 ? raw.at : 0,
    files: { track, video: link(files.video), image: link(files.image), images: (Array.isArray(files.images) ? files.images : []).map(link).filter(Boolean).slice(0, 200) },
    output: out,
  };
}

// What counts as a change worth saving. Where the playhead is doesn't, nor do settings
// groups that were only looked at.
export function projectKey(project) {
  const { at, ...kept } = JSON.parse(JSON.stringify(project));
  for (const group of [kept.setup.scene.params, kept.setup.scene.cellOpts]) {
    for (const id of Object.keys(group)) if (!Object.keys(group[id]).length) delete group[id];
  }
  return JSON.stringify(kept);
}
