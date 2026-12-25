/* LogicLab simulation core. Pure functions and a small circuit model.
 * Kept independent of the DOM so the same code can run in browser and Node.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LogicLab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const TYPES = Object.freeze({ INPUT: 0, OUTPUT: 1, AND: 2, OR: 2, NOT: 1, XOR: 2, NAND: 2, NOR: 2, XNOR: 2 });
  const GATES = Object.keys(TYPES).filter(t => !['INPUT', 'OUTPUT'].includes(t));
  const MAX_INPUTS = 8;
  const WIDTH = 1000, HEIGHT = 620, NODE_W = 128, NODE_H = 88;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function evaluateGate(type, values) {
    if (!GATES.includes(type) || values.length !== TYPES[type]) throw new Error('Invalid gate or input count.');
    if (values.some(v => v !== 0 && v !== 1)) return null;
    const [a, b] = values;
    switch (type) {
      case 'AND': return a & b;
      case 'OR': return a | b;
      case 'NOT': return 1 - a;
      case 'XOR': return a ^ b;
      case 'NAND': return 1 - (a & b);
      case 'NOR': return 1 - (a | b);
      case 'XNOR': return 1 - (a ^ b);
    }
  }

  class Circuit {
    constructor() { this.nodes = []; this.wires = []; this.nextId = 1; }
    node(id) { return this.nodes.find(n => n.id === id); }
    add(type, x = 40, y = 40, label) {
      if (!Object.hasOwn(TYPES, type)) throw new Error('Unknown component.');
      const count = this.nodes.filter(n => n.type === type).length;
      if (type === 'INPUT' && count >= MAX_INPUTS) throw new Error('Maximum 8 inputs.');
      const id = 'n' + this.nextId++;
      const prefix = type === 'INPUT' ? 'I' : type === 'OUTPUT' ? 'Y' : type;
      let index = count + 1;
      while (this.nodes.some(n => n.label === prefix + index)) index++;
      const n = { id, type, x: 0, y: 0, label: label || prefix + index, value: 0 };
      this.nodes.push(n); this.move(id, x, y);
      return n;
    }
    move(id, x, y) {
      const n = this.node(id);
      if (!n || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid position.');
      n.x = clamp(x, 12, WIDTH - NODE_W - 12);
      n.y = clamp(y, 12, HEIGHT - NODE_H - 12);
    }
    toggle(id) {
      const n = this.node(id);
      if (!n || n.type !== 'INPUT') throw new Error('Only switches can be toggled.');
      n.value = 1 - n.value;
    }
    connect(from, to, port) {
      const source = this.node(from), target = this.node(to);
      if (!source || !target || source.type === 'OUTPUT' || !Number.isInteger(port) ||
          port < 0 || port >= TYPES[target.type]) throw new Error('Connect an output to a valid input.');
      if (from === to) throw new Error('Feedback loops are not supported.');
      // One driver per input. Replacing a wire is atomic if it would make a cycle.
      const candidate = this.wires.filter(w => !(w.to === to && w.port === port));
      const visited = new Set();
      const reaches = (id) => {
        if (id === from) return true;
        if (visited.has(id)) return false;
        visited.add(id);
        return candidate.filter(w => w.from === id).some(w => reaches(w.to));
      };
      if (reaches(to)) throw new Error('Feedback loops are not supported in combinational circuits.');
      candidate.push({ from, to, port });
      this.wires = candidate;
    }
    disconnect(to, port) { this.wires = this.wires.filter(w => !(w.to === to && w.port === port)); }
    remove(id) {
      this.nodes = this.nodes.filter(n => n.id !== id);
      this.wires = this.wires.filter(w => w.from !== id && w.to !== id);
    }
    evaluate(overrides = {}) {
      const values = {};
      const read = id => {
        if (Object.hasOwn(values, id)) return values[id];
        const node = this.node(id);
        if (!node) return null;
        if (node.type === 'INPUT') return values[id] = Object.hasOwn(overrides, id) ? overrides[id] : node.value;
        const inputs = Array.from({ length: TYPES[node.type] }, (_, port) => {
          const wire = this.wires.find(w => w.to === id && w.port === port);
          return wire ? read(wire.from) : null;
        });
        return values[id] = node.type === 'OUTPUT' ? inputs[0] : evaluateGate(node.type, inputs);
      };
      this.nodes.forEach(n => read(n.id));
      return values;
    }
    truthTable() {
      const inputs = this.nodes.filter(n => n.type === 'INPUT');
      const outputs = this.nodes.filter(n => n.type === 'OUTPUT');
      const rows = Array.from({ length: 2 ** inputs.length }, (_, i) => {
        const bits = inputs.map((_, j) => (i >> (inputs.length - j - 1)) & 1);
        const overrides = Object.fromEntries(inputs.map((n, j) => [n.id, bits[j]]));
        const values = this.evaluate(overrides);
        return { bits, outputs: outputs.map(n => values[n.id]) };
      });
      return { inputs, outputs, rows };
    }
    toJSON() { return { version: 1, nodes: this.nodes.map(n => ({...n})), wires: this.wires.map(w => ({...w})) }; }
    static fromJSON(data) {
      if (data?.version !== 1 || !Array.isArray(data.nodes) || !Array.isArray(data.wires) || data.nodes.length > 200 || data.wires.length > 400) throw new Error('Invalid circuit file.');
      const circuit = new Circuit();
      const ids = new Map();
      for (const n of data.nodes) {
        if (typeof n.id !== 'string' || ids.has(n.id) || typeof n.label !== 'string' || n.label.length > 24 ||
            !Number.isFinite(n.x) || !Number.isFinite(n.y) || ![0, 1].includes(n.value)) throw new Error('Invalid component.');
        const added = circuit.add(n.type, n.x, n.y, n.label);
        added.value = n.value; ids.set(n.id, added.id);
      }
      for (const w of data.wires) {
        if (!ids.has(w.from) || !ids.has(w.to)) throw new Error('Invalid wire.');
        if (circuit.wires.some(existing => existing.to === ids.get(w.to) && existing.port === w.port)) throw new Error('Multiple drivers.');
        circuit.connect(ids.get(w.from), ids.get(w.to), w.port);
      }
      return circuit;
    }
  }

  function example(name = 'half-adder') {
    const c = new Circuit();
    const a = c.add('INPUT', 60, 110, 'A');
    const b = c.add('INPUT', 60, 305, 'B');
    if (name === 'half-adder') {
      const sum = c.add('XOR', 350, 100, 'XOR');
      const carry = c.add('AND', 350, 315, 'AND');
      const s = c.add('OUTPUT', 625, 100, 'SUM');
      const k = c.add('OUTPUT', 625, 315, 'CARRY');
      for (const g of [sum, carry]) { c.connect(a.id, g.id, 0); c.connect(b.id, g.id, 1); }
      c.connect(sum.id, s.id, 0); c.connect(carry.id, k.id, 0);
    } else {
      const g = c.add('AND', 350, 205, 'AND');
      const out = c.add('OUTPUT', 625, 205, 'Y');
      c.connect(a.id, g.id, 0); c.connect(b.id, g.id, 1); c.connect(g.id, out.id, 0);
    }
    return c;
  }
  return { TYPES, GATES, MAX_INPUTS, WIDTH, HEIGHT, NODE_W, NODE_H, evaluateGate, Circuit, example };
});
