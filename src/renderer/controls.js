// Setting controls, shared by the main window and the Listen settings window.
export function slider(host, label, min, max, step, value, onInput) {
  const row = document.createElement('label'); row.className = 'slider';
  const s = document.createElement('span'); s.textContent = label;
  const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = value;
  const o = document.createElement('output'); o.textContent = value;
  r.oninput = () => { o.textContent = r.value; onInput(parseFloat(r.value)); };
  row.append(s, r, o);
  host.append(row);
}

export function chooser(host, label, options, value, onChange) {
  const row = document.createElement('label'); row.className = 'slider picker';
  const s = document.createElement('span'); s.textContent = label;
  const list = document.createElement('select');
  options.forEach((text, k) => list.append(new Option(text, k)));
  list.value = value;
  list.onchange = () => onChange(Number(list.value));
  row.append(s, list);
  host.append(row);
}

export function toggle(host, label, value, onChange) {
  const row = document.createElement('label'); row.className = 'check';
  const box = document.createElement('input'); box.type = 'checkbox'; box.checked = !!value;
  box.onchange = () => onChange(box.checked ? 1 : 0);
  row.append(box, label);
  host.append(row);
}

function pickList(host, param, value, onChange, redraw) {
  const wrap = document.createElement('div'); wrap.className = 'picklist';
  const head = document.createElement('div'); head.className = 'pickhead';
  const name = document.createElement('span'); name.textContent = param.label;
  const every = param.options.map((_, k) => k);
  const quick = (text, list) => {
    const b = document.createElement('button');
    b.className = 'ghost'; b.textContent = text;
    b.onclick = (e) => { e.preventDefault(); onChange(list); redraw(); };
    return b;
  };
  head.append(name, quick('All', every), quick('None', []));
  const grid = document.createElement('div'); grid.className = 'pickgrid';
  const chosen = new Set(value);
  param.options.forEach((text, k) => {
    const row = document.createElement('label'); row.className = 'check';
    const box = document.createElement('input'); box.type = 'checkbox'; box.checked = chosen.has(k);
    box.dataset.pick = k;
    box.onchange = () => {
      if (box.checked) chosen.add(k); else chosen.delete(k);
      onChange(every.filter((i) => chosen.has(i)));
    };
    row.append(box, text);
    grid.append(row);
  });
  wrap.append(head, grid);
  host.append(wrap);
}

// A look's settings, editing `vals`. `redraw` rebuilds the list when a setting can show or hide others.
export function lookControls(host, look, vals, redraw, changed = () => {}) {
  const set = (id, v) => { vals[id] = v; changed(); };
  const on = (key) => vals[key] ?? look.params.find((q) => q.id === key)?.def;
  // A setting shows when its parent does and the parent has the right value.
  const shown = (q) => {
    if (!q.when) return true;
    const parent = look.params.find((o) => o.id === q.when);
    return (q.is === undefined ? !!on(q.when) : on(q.when) === q.is) && shown(parent);
  };
  for (const p of look.params ?? []) {
    if (!shown(p)) continue;
    const value = vals[p.id] ?? p.def;
    if (p.type === 'toggle') toggle(host, p.label, value, (v) => { set(p.id, v); redraw(); });
    else if (p.type === 'choice') chooser(host, p.label, p.options, value, (v) => { set(p.id, v); redraw(); });
    else if (p.type === 'picks') pickList(host, p, value, (v) => set(p.id, v), redraw);
    else slider(host, p.label, p.min, p.max, p.step, value, (v) => set(p.id, v));
  }
}
