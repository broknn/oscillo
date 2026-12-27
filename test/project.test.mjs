// Project files: saving, moving the folder, missing media, hostile files and the recent list.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { makeProject, cleanProject, projectKey } from '../src/core/project.js';
import { capturePreset } from '../src/core/presets.js';
import { defaultScene } from '../src/core/stage.js';
import { LOOKS } from '../src/looks/index.js';

const disk = createRequire(import.meta.url)('../src/main/projects.js');
let fails = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  ${detail}`); if (!ok) fails++; };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oscillo-project-'));
try {
  const a = path.join(root, 'a'), b = path.join(root, 'b');
  fs.mkdirSync(a);
  const song = path.join(a, 'song.wav'), pic = path.join(a, 'pic.png');
  fs.writeFileSync(song, 'x'); fs.writeFileSync(pic, 'x');
  const scene = { ...defaultScene(), look: 'score', palette: 'litmus', params: { score: { span: 3 } } };
  const setup = capturePreset('', scene, '9:16');
  const project = makeProject({
    setup, title: 'My song', at: 12.5, track: { path: song, name: 'song', bpm: 140 },
    video: { path: path.join(root, 'gone.mp4'), name: 'gone.mp4' }, images: [{ path: pic, name: 'pic.png' }], output: { length: '30', fps: '30', res: 'HD', start: 'best' },
  });
  const file = path.join(a, 'song.oscillo');
  disk.saveProject(file, project);
  const back = disk.readProject(file), clean = cleanProject(back.project, LOOKS, defaultScene());
  check('setup, title and tempo come back', clean.setup.scene.look === 'score' && clean.setup.scene.params.score.span === 3 && clean.setup.aspect === '9:16' && clean.title === 'My song' && clean.files.track.bpm === 140 && clean.at === 12.5);
  check('export choices come back', clean.output.length === '30' && clean.output.fps === '30');
  check('missing media is named', back.missing.length === 1 && back.missing[0].endsWith('gone.mp4'), back.missing.join());
  check('saving leaves the project alone', !('near' in project.files.track));

  fs.renameSync(a, b);
  const moved = disk.readProject(path.join(b, 'song.oscillo'));
  check('a moved folder still finds its song', moved.project.files.track.path === path.join(b, 'song.wav') && moved.missing.length === 1);

  const wrong = path.join(b, 'wrong.oscillo');
  fs.writeFileSync(path.join(b, 'notes.txt'), 'x');
  for (const bad of ['https://example.com/a.mp3', 'concat:a.mp3|b.mp3', path.join(b, 'notes.txt')]) {
    fs.writeFileSync(wrong, JSON.stringify({ ...project, files: { track: { path: bad } } }));
    check('only media files on disk are opened', disk.readProject(wrong).missing.length === 1, bad.slice(0, 24));
  }
  fs.writeFileSync(wrong, '{ nope');
  check('damaged files are refused', throws(() => disk.readProject(wrong)));
  fs.writeFileSync(wrong, 'null');
  check('empty files are refused', throws(() => cleanProject(disk.readProject(wrong).project, LOOKS, defaultScene())));
  check('newer files are refused', throws(() => cleanProject({ ...project, version: 99 }, LOOKS, defaultScene())));
  const demo = cleanProject(makeProject({ setup, title: '', track: { demo: true, path: 'x' } }), LOOKS, defaultScene());
  check('the demo beat needs no file', demo.files.track.demo && !demo.files.track.path);

  const looked = JSON.parse(JSON.stringify(project));
  looked.at = 3; looked.setup.scene.params.scope = {};
  check('looking around is not a change', projectKey(looked) === projectKey(project));
  looked.title = 'Other';
  check('a new title is a change', projectKey(looked) !== projectKey(project));

  const store = path.join(root, 'recent.json');
  check('no recent list yet', disk.readRecent(store).length === 0);
  for (let k = 0; k < 15; k++) disk.addRecent(store, path.join(root, `p${k}.oscillo`), 'song');
  disk.addRecent(store, path.join(root, 'P9.oscillo'), 'song');
  const recent = disk.readRecent(store);
  check('recent list is short, newest first, no repeats', recent.length === 12 && recent[0].name === 'P9' && recent.filter((r) => /p9\./i.test(r.path)).length === 1);
  disk.dropRecent(store, recent[0].path);
  check('recent entries can be removed', disk.readRecent(store).length === 11);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
