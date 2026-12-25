/* DOM controller: translates user gestures to operations on the pure model. */
'use strict';
const { Circuit, TYPES, GATES, example, NODE_W, NODE_H } = window.LogicLab;
const $ = id => document.getElementById(id);
const svgNS = 'http://www.w3.org/2000/svg';
const symbols = { INPUT: 'IN', OUTPUT: 'OUT', AND: '&', OR: '≥1', NOT: '¬', XOR: '=1', NAND: '¬&', NOR: '¬≥1', XNOR: '¬=1' };
const descriptions = { INPUT: 'Toggle switch', OUTPUT: 'Signal probe', AND: 'Conjunction', OR: 'Disjunction', NOT: 'Inverter', XOR: 'Exclusive OR', NAND: 'Negated AND', NOR: 'Negated OR', XNOR: 'Equivalence' };
const STORAGE_KEY = 'logiclab-circuit-v1';
let circuit = example(), title = 'Half adder', selected = null, pending = null, drag = null;

function element(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function status(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ title, circuit: circuit.toJSON() })); }
  catch { /* A private browsing context may disable storage. */ }
}
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) { circuit = Circuit.fromJSON(saved.circuit); title = String(saved.title || 'My circuit'); status('Restored local circuit.'); }
  } catch { status('Could not restore the circuit; loaded the half adder.'); }
}
function signalClass(v) { return v === 1 ? 'high' : v === 0 ? 'low' : 'unknown'; }
function signalText(v) { return v === 0 || v === 1 ? String(v) : '?'; }
function boardPoint(e) {
  const rect = $('canvas').getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}
function portY(type, port) { return TYPES[type] === 2 ? (port === 0 ? 28 : 60) : NODE_H / 2; }
function point(n, output, port = 0) { return { x: n.x + (output ? NODE_W : 0), y: n.y + (output ? NODE_H / 2 : portY(n.type, port)) }; }
function pathBetween(a, b) {
  const offset = Math.max(50, Math.abs(b.x - a.x) * .45);
  return `M ${a.x} ${a.y} C ${a.x + offset} ${a.y}, ${b.x - offset} ${b.y}, ${b.x} ${b.y}`;
}
function svgPath(d, className) {
  const p = document.createElementNS(svgNS, 'path');
  p.setAttribute('d', d); p.setAttribute('class', className);
  return p;
}
function drawWires(values = circuit.evaluate(), cursor = null) {
  const host = $('wires'); host.replaceChildren();
  for (const w of circuit.wires) {
    const isSelected = selected?.kind === 'wire' && selected.to === w.to && selected.port === w.port;
    const d = pathBetween(point(circuit.node(w.from), true), point(circuit.node(w.to), false, w.port));
    host.append(svgPath(d, 'wire-visible wire-' + signalClass(values[w.from]) + (isSelected ? ' wire-selected' : '')));
    const hit = svgPath(d, 'wire-target');
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('role', 'button');
    hit.setAttribute('aria-label', 'Wire from ' + circuit.node(w.from).label + ' to ' + circuit.node(w.to).label + ' input ' + (w.port + 1));
    const selectWire = e => { e.stopPropagation(); selected = { kind: 'wire', to: w.to, port: w.port }; pending = null; render(); };
    hit.addEventListener('click', selectWire);
    hit.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectWire(e); } });
    host.append(hit);
  }
  if (pending && cursor && circuit.node(pending)) host.append(svgPath(pathBetween(point(circuit.node(pending), true), cursor), 'preview-wire'));
}
function makePort(n, output, port, value) {
  const p = element('button', 'port ' + (output ? 'out' : 'in') + ' ' + signalClass(value) + (output && n.id === pending ? ' pending' : ''));
  p.type = 'button'; p.dataset.node = n.id; p.dataset.port = String(port); p.dataset.direction = output ? 'out' : 'in';
  p.style.top = (output ? NODE_H / 2 : portY(n.type, port)) + 'px';
  p.setAttribute('aria-label', n.label + (output ? ' output' : ' input ' + (port + 1)));
  p.title = p.getAttribute('aria-label');
  p.addEventListener('pointerdown', e => {
    e.stopPropagation();
    if (e.button !== 0 || !output) return;
    e.preventDefault();
    pending = n.id; selected = null;
    status('Connect ' + n.label + ' to an input port. Press Escape to cancel.');
    // Document listeners keep the gesture alive even when leaving the port.
    drag = { kind: 'wire', pointerId: e.pointerId };
    p.classList.add('pending');
    drawWires(undefined, boardPoint(e));
  });
  p.addEventListener('click', e => {
    e.stopPropagation();
    // Keyboard activation (detail = 0) uses the same click-to-connect flow.
    if (output) { if (e.detail === 0) startWire(n.id); }
    else if (pending) finishWire(n.id, port);
    else status('Choose an output port first.');
  });
  return p;
}
function startWire(id) {
  pending = id; selected = null; status('Choose an input port. Press Escape to cancel.'); render();
  document.querySelector('.port.in')?.focus();
}
function finishWire(id, port) {
  if (!pending) return;
  try {
    circuit.connect(pending, id, port);
    pending = null; status('Connected.'); save(); render();
  } catch (e) { status(e.message, true); }
}
function drawNodes(values) {
  const host = $('nodes'); host.replaceChildren();
  for (const n of circuit.nodes) {
    const item = element('div', 'node' + (selected?.kind === 'node' && selected.id === n.id ? ' selected' : ''));
    item.dataset.type = n.type; item.dataset.id = n.id;
    item.style.left = n.x + 'px'; item.style.top = n.y + 'px';
    item.tabIndex = 0; item.setAttribute('aria-label', n.label + ' ' + n.type + ' component');
    item.append(element('div', 'node-name', n.label));
    if (GATES.includes(n.type)) item.append(element('div', 'node-symbol', symbols[n.type]));
    const value = values[n.id];
    const valueEl = element(n.type === 'INPUT' ? 'button' : 'div', 'node-value ' + signalClass(value) + (n.type === 'INPUT' ? ' switch' : ''), signalText(value));
    if (n.type === 'INPUT') {
      valueEl.setAttribute('aria-label', 'Toggle ' + n.label);
      valueEl.setAttribute('aria-pressed', String(n.value === 1));
      valueEl.addEventListener('pointerdown', e => e.stopPropagation());
      valueEl.addEventListener('click', e => {
        e.stopPropagation(); circuit.toggle(n.id); status(n.label + ' = ' + n.value); save(); render();
        if (e.detail === 0) document.querySelector(`[data-id="${n.id}"] .switch`)?.focus();
      });
    }
    item.append(valueEl);
    for (let i = 0; i < TYPES[n.type]; i++) {
      const w = circuit.wires.find(w => w.to === n.id && w.port === i);
      item.append(makePort(n, false, i, w ? values[w.from] : null));
    }
    if (n.type !== 'OUTPUT') item.append(makePort(n, true, 0, value));
    item.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.stopPropagation(); e.preventDefault();
      selected = { kind: 'node', id: n.id }; pending = null;
      const p = boardPoint(e);
      drag = { kind: 'node', id: n.id, pointerId: e.pointerId, dx: p.x - n.x, dy: p.y - n.y };
      document.querySelectorAll('.node.selected').forEach(el => el.classList.remove('selected'));
      item.classList.add('selected'); updateInspector(); drawWires(values);
    });
    item.addEventListener('keydown', e => {
      if (e.target !== item) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selected = {kind:'node',id:n.id}; pending = null; render(); document.querySelector(`[data-id="${n.id}"]`)?.focus(); }
    });
    host.append(item);
  }
}
function updateInspector() {
  const panel = $('selection'); panel.replaceChildren();
  $('delete-button').disabled = !selected;
  if (!selected) { panel.textContent = 'Select a component or wire to inspect it.'; return; }
  if (selected.kind === 'wire') {
    const w = circuit.wires.find(w => w.to === selected.to && w.port === selected.port);
    if (!w) return;
    panel.append(element('strong', '', circuit.node(w.from).label + ' → ' + circuit.node(w.to).label), element('p', 'hint', 'Input port ' + (w.port + 1) + '. Delete selected to disconnect.'));
  } else {
    const n = circuit.node(selected.id); if (!n) return;
    panel.append(element('strong', '', n.type + ' · ' + descriptions[n.type]));
    const label = element('label', '', 'Component label'); label.htmlFor = 'node-label';
    const input = element('input'); input.id = 'node-label'; input.maxLength = 24; input.value = n.label;
    input.addEventListener('change', () => { n.label = input.value.trim() || n.label; save(); render(); });
    panel.append(label, input);
  }
}
function drawResults(values) {
  const signals = $('signals'); signals.replaceChildren();
  const io = circuit.nodes.filter(n => n.type === 'INPUT' || n.type === 'OUTPUT');
  for (const n of io) {
    const row = element('div', 'signal'), label = element('div', '', n.label);
    label.append(element('small', '', n.type === 'INPUT' ? 'INPUT' : 'OUTPUT'));
    row.append(label, element('span', 'signal-value ' + signalClass(values[n.id]), signalText(values[n.id]))); signals.append(row);
  }
  if (!io.length) signals.append(element('p', 'hint', 'Add a switch or output probe to monitor signals.'));
  const host = $('truth-table'); host.replaceChildren();
  const { inputs, outputs, rows } = circuit.truthTable();
  if (!outputs.length) { host.append(element('p', 'hint', 'Add an output probe to generate the truth table.')); return; }
  const table = element('table'), thead = element('thead'), head = element('tr'), body = element('tbody');
  [...inputs, ...outputs].forEach(n => {
    const th = element('th', n.type === 'OUTPUT' ? 'output' : '', n.label); th.scope = 'col'; head.append(th);
  });
  thead.append(head); table.append(thead);
  for (const row of rows) {
    const active = row.bits.every((b, i) => b === inputs[i].value);
    const tr = element('tr', active ? 'active' : '');
    if (active) tr.setAttribute('aria-current', 'true');
    row.bits.forEach(b => tr.append(element('td', '', b)));
    row.outputs.forEach(v => tr.append(element('td', 'output', signalText(v))));
    body.append(tr);
  }
  table.append(body); host.append(table);
}
function render() {
  const values = circuit.evaluate();
  $('circuit-title').textContent = title;
  drawNodes(values); drawWires(values); drawResults(values); updateInspector();
  $('counts').textContent = circuit.nodes.length + ' components · ' + circuit.wires.length + ' wires';
}
function add(type, coords) {
  try {
    if (circuit.nodes.length >= 200) throw new Error('Maximum 200 components.');
    const scroll = $('canvas-scroll');
    // Prefer a free slot in the visible area, then scan the whole canvas.
    const slots = [];
    for (let y = 28; y < 510; y += 112) {
      for (let x = 28; x < 850; x += 168) slots.push({ x, y });
    }
    const inside = p => p.x >= scroll.scrollLeft && p.y >= scroll.scrollTop &&
      p.x + NODE_W <= scroll.scrollLeft + scroll.clientWidth &&
      p.y + NODE_H <= scroll.scrollTop + scroll.clientHeight;
    const free = p => !circuit.nodes.some(n => p.x < n.x + NODE_W + 15 &&
      p.x + NODE_W + 15 > n.x && p.y < n.y + NODE_H + 15 && p.y + NODE_H + 15 > n.y);
    const spot = coords || slots.find(p => inside(p) && free(p)) || slots.find(free) || {x: 28, y: 28};
    const n = circuit.add(type, spot.x, spot.y);
    selected = { kind:'node', id:n.id }; pending = null;
    title = 'My circuit'; status('Added ' + n.label + '.'); save(); render();
    if (!coords && !inside(spot)) [...$('nodes').children].find(el => el.dataset.id === n.id)?.scrollIntoView({block:'nearest',inline:'nearest'});
  } catch (e) { status(e.message, true); }
}
function removeSelected() {
  if (!selected) return;
  if (selected.kind === 'node') circuit.remove(selected.id);
  else circuit.disconnect(selected.to, selected.port);
  selected = null; pending = null; status('Removed selection.'); save(); render();
}
for (const type of Object.keys(TYPES)) {
  const button = element('button', 'component');
  button.type = 'button'; button.draggable = true; button.dataset.type = type;
  const info = element('span'); info.append(element('strong', '', type), element('small', '', descriptions[type]));
  button.append(element('span', 'mini', symbols[type]), info);
  button.addEventListener('click', () => add(type));
  button.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', type); e.dataTransfer.effectAllowed = 'copy'; });
  $(GATES.includes(type) ? 'gate-palette' : 'io-palette').append(button);
}
$('canvas').addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
$('canvas').addEventListener('drop', e => {
  e.preventDefault();
  const type = e.dataTransfer.getData('text/plain');
  if (Object.hasOwn(TYPES, type)) { const p = boardPoint(e); add(type, { x: p.x - NODE_W/2, y: p.y - NODE_H/2 }); }
});
$('canvas').addEventListener('click', e => {
  if (e.target === $('canvas') || e.target === $('nodes') || e.target === $('wires')) { selected = null; pending = null; render(); }
});
document.addEventListener('pointermove', e => {
  if (!drag || drag.pointerId !== e.pointerId) return;
  const p = boardPoint(e);
  if (drag.kind === 'wire') { drawWires(undefined, p); return; }
  circuit.move(drag.id, p.x - drag.dx, p.y - drag.dy);
  const n = circuit.node(drag.id), el = document.querySelector(`[data-id="${n.id}"]`);
  if (el) { el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; }
  drawWires();
});
document.addEventListener('pointerup', e => {
  if (!drag || drag.pointerId !== e.pointerId) return;
  const current = drag; drag = null;
  if (current.kind === 'wire') {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.port.in');
    if (target) finishWire(target.dataset.node, Number(target.dataset.port));
    else drawWires();
  } else { save(); }
});
document.addEventListener('pointercancel', () => { drag = null; pending = null; save(); render(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { pending = null; selected = null; drag = null; status('Selection cleared.'); render(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && !e.target.matches('input,textarea,select') && selected) { e.preventDefault(); removeSelected(); }
});
$('delete-button').addEventListener('click', removeSelected);
$('clear-button').addEventListener('click', () => {
  if (circuit.nodes.length && !confirm('Clear the current circuit?')) return;
  circuit = new Circuit(); title = 'Untitled circuit'; selected = null; pending = null; status('Empty circuit. Add components from the palette.'); save(); render();
});
$('example').addEventListener('change', e => {
  if (!e.target.value) return;
  circuit = example(e.target.value); title = e.target.value === 'half-adder' ? 'Half adder' : 'AND gate';
  e.target.value = ''; selected = null; pending = null; status('Example loaded.'); save(); render();
});
$('export-button').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(circuit.toJSON(), null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob), a = element('a');
  a.href = url; a.download = 'logiclab-circuit.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  status('Circuit exported.');
});
$('import-button').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    if (file.size > 200000) throw new Error('Circuit file is too large.');
    const imported = Circuit.fromJSON(JSON.parse(await file.text()));
    circuit = imported; title = 'Imported circuit'; selected = null; pending = null; save(); render(); status('Circuit imported.');
  } catch (err) { status('Import failed: ' + err.message, true); }
  e.target.value = '';
});
restore(); render();
