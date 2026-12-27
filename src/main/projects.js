// Project files on disk, and the list of recent ones. Media is linked, not copied: each link
// is kept both relative to the project and in full, so a moved folder still opens.
const fs = require('node:fs');
const path = require('node:path');

const MAX_FILE = 8 << 20, MAX_RECENT = 12;
const AUDIO = ['mp3', 'wav', 'aiff', 'aif', 'flac', 'm4a', 'ogg', 'opus', 'aac'];
const VIDEO = ['mp4', 'mov', 'm4v', 'mkv', 'webm', 'avi'];
const PICTURE = ['png', 'jpg', 'jpeg', 'webp', 'bmp'];

function writeJson(file, value) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function eachLink(files, fn) {
  if (!isObject(files)) return;
  // A video's own sound can be the track.
  if (isObject(files.track)) fn(files.track, [...AUDIO, ...VIDEO]);
  if (isObject(files.video)) fn(files.video, VIDEO);
  if (isObject(files.image)) fn(files.image, PICTURE);
  if (Array.isArray(files.images)) for (const it of files.images) if (isObject(it)) fn(it, PICTURE);
}

function saveProject(file, project) {
  const copy = JSON.parse(JSON.stringify(project)), dir = path.dirname(file);
  eachLink(copy.files, (it) => { if (it.path) it.near = path.relative(dir, it.path); });
  writeJson(file, copy);
}

// Links come back with a full path that exists, or marked missing. Only plain media files on
// disk count, because these paths go to FFmpeg, which would also accept addresses.
function readProject(file) {
  if (fs.statSync(file).size > MAX_FILE) throw new Error('This file is too large to be a project');
  let project;
  try { project = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw new Error('This project file is damaged'); }
  const dir = path.dirname(file), missing = [];
  eachLink(project?.files, (it, types) => {
    if (it.demo) return;
    const tries = [typeof it.near === 'string' && it.near && path.resolve(dir, it.near), it.path];
    const found = tries.find((f) => typeof f === 'string' && path.isAbsolute(f)
      && types.includes(path.extname(f).slice(1).toLowerCase()) && fs.existsSync(f) && fs.statSync(f).isFile());
    delete it.near;
    if (found) it.path = found;
    else if (typeof it.path === 'string') missing.push(it.path);
  });
  return { project, missing };
}

const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

function readRecent(store) {
  let list = [];
  try { list = JSON.parse(fs.readFileSync(store, 'utf8')); } catch { /* none yet */ }
  if (!Array.isArray(list)) return [];
  return list.filter((r) => isObject(r) && typeof r.path === 'string').slice(0, MAX_RECENT);
}

function addRecent(store, file, track) {
  const entry = { path: file, name: path.basename(file, path.extname(file)), track: track ?? '', at: Date.now() };
  writeJson(store, [entry, ...readRecent(store).filter((r) => !same(r.path, file))].slice(0, MAX_RECENT));
}

const dropRecent = (store, file) => writeJson(store, readRecent(store).filter((r) => !same(r.path, file)));

const isPicture = (f) => PICTURE.includes(path.extname(String(f)).slice(1).toLowerCase());

module.exports = { isPicture, saveProject, readProject, readRecent, addRecent, dropRecent };
