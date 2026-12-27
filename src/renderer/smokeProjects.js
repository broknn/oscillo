// Projects through the app's own code: save, change everything, open, compare.
export async function testProjects({ app, file, fail, report, wait }) {
  const { state } = app, sc = state.scene, says = () => document.getElementById('projectNote').textContent;
  const name = () => document.getElementById('projectName').textContent;
  const click = (id, v) => document.querySelector(`#${id} [data-v="${v}"]`).click();
  const loaded = async () => { while (!state.cur?.A) await wait(100); };
  if (!state.tracks.some((t) => t.demo)) await app.loadDemo();
  await loaded();

  // A real song on disk, apart from the demo beat, which has no lasting file.
  const plain = (p) => p?.replaceAll('\\', '/');
  const song = file('project song.wav'), rate = 48000, n = rate * 6, wav = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => [...s].forEach((c, i) => wav.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
  wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); str(36, 'data'); wav.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) wav.setInt16(44 + i * 2, Math.sin(i * 0.05) * 9000 * Math.exp(-(i % 24000) / 6000), true);
  await window.sp.write(song, new Uint8Array(wav.buffer));
  const picture = file('project picture.png');
  const c = new OffscreenCanvas(60, 40), x = c.getContext('2d');
  x.fillStyle = '#c33'; x.fillRect(0, 0, 60, 40);
  await window.sp.write(picture, new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()));

  app.addFiles([song]);
  const item = state.tracks.at(-1);
  while (!item.A && item.status !== 'failed') await wait(50);
  await app.selectTrack(item);
  await app.setVideo(await window.sp.smokeVideo());
  await app.addImages([await window.sp.readPicture(picture)]);
  click('mode', 'single');
  sc.look = 'score'; sc.palette = 'litmus'; sc.title = 'Kept title'; sc.params.score = { span: 3 };
  app.setTempo(97); click('xFormat', '9:16'); click('xLength', '30'); app.seek(2.5);

  const saved = await app.saveProject({ to: file('test.oscillo') });
  if (!saved || app.projectChanged()) fail('project did not save cleanly');
  sc.title = 'Changed';
  if (!app.projectChanged()) fail('a change was not noticed');
  await wait(1200);
  if (!name().includes('unsaved')) fail(`unsaved changes not shown: ${name()}`);
  sc.title = 'Kept title';

  // Another song in the list is not a change to this project.
  await app.selectTrack(state.tracks.find((t) => t.demo));
  if (app.projectChanged()) fail('choosing another song marked the project as changed');

  await app.newProject();
  if (state.project || sc.video || sc.images.length || sc.title || sc.palette !== 'carbon') fail('New did not start clean');
  item.bpm = undefined; item.A?.setTempo(120);

  if (!await app.openProject(saved)) fail(`project did not open: ${says()}`);
  const got = {
    look: sc.look, palette: sc.palette, title: sc.title, box: document.getElementById('title').value, span: sc.params.score?.span, song: plain(state.cur?.path) === plain(song),
    bpm: Math.round(state.cur?.A?.bpm), video: sc.video?.name, pictures: sc.images.length, shape: state.aspect, length: document.querySelector('#xLength .on').dataset.v, t: state.t,
  };
  const want = { look: 'score', palette: 'litmus', title: 'Kept title', box: 'Kept title', span: 3, song: true, bpm: 97, video: 'test-footage.mp4', pictures: 1, shape: '9:16', length: '30', t: 2.5 };
  report.steps.project = got;
  for (const key of Object.keys(want)) if (got[key] !== want[key]) fail(`project lost ${key}: ${got[key]} instead of ${want[key]}`);
  if (app.projectChanged()) fail('a project just opened counts as changed');
  await wait(300);
  const recent = [...document.querySelectorAll('#recentList .open')].map((b) => b.firstChild.textContent);
  if (recent[0] !== 'test') fail(`recent list wrong: ${recent}`);
  // A hidden window draws only now and then, so wait for it.
  for (let k = 0; k < 2; k++) await new Promise(requestAnimationFrame);
  // The panels and the picture have to follow, not only the state behind them.
  const heading = document.getElementById('lookParamsTitle').textContent, view = document.getElementById('stage');
  if (!heading.startsWith('Ink Score') || name() !== 'test') fail(`panels are behind the project: ${heading}, ${name()}`);
  const page = new OffscreenCanvas(view.width, view.height), pg = page.getContext('2d');
  app.stage.render(pg, page.width, page.height, state.cur.A, state.t, sc);
  const [now, due] = [view.getContext('2d'), pg].map((g) => g.getImageData(0, 0, page.width, page.height).data);
  let off = 0;
  for (let i = 0; i < due.length; i++) if (Math.abs(now[i] - due[i]) > 8) off++;
  report.steps.projectPicture = { off, of: due.length };
  if (off > due.length * 0.001) fail(`the picture is behind the project: ${off} values differ`);
  await window.sp.smokeCapture('ui-project.png', 'main');

  // A song that has gone: the rest opens, saving keeps the link, and it can be found again.
  const text = JSON.parse(await (await fetch(`file:///${saved.replace(/\\/g, '/')}`)).text());
  text.files.track.path = file('nowhere.wav'); text.files.track.near = 'nowhere.wav';
  const broken = file('broken.oscillo');
  await window.sp.write(broken, JSON.stringify(text));
  await app.openProject(broken);
  if (state.cur || !says().includes('project song') || document.getElementById('findTrack').hidden || sc.look !== 'score' || !sc.video) fail(`missing song handled wrongly: ${says()}`);
  await app.saveProject();
  const again = await window.sp.readProject(broken);
  if (!again.project.files.track?.path.endsWith('nowhere.wav')) fail('saving lost the link to the missing song');
  await app.findTrack(song);
  if (plain(state.cur?.path) !== plain(song) || !app.projectChanged()) fail('the missing song could not be found again');

  await window.sp.write(broken, 'not a project');
  const before = state.project;
  if (await app.openProject(broken) || state.project !== before || !says().includes('damaged')) fail(`damaged project handled wrongly: ${says()}`);
  await app.newProject();
}
