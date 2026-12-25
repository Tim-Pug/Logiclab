const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateGate, Circuit, example, WIDTH, NODE_W } = require('../src/logic.js');

const expected = {
  AND: [0,0,0,1], OR: [0,1,1,1], XOR: [0,1,1,0],
  NAND: [1,1,1,0], NOR: [1,0,0,0], XNOR: [1,0,0,1]
};
for (const [type, outputs] of Object.entries(expected)) {
  test(type + ' truth table', () => {
    assert.deepEqual([[0,0],[0,1],[1,0],[1,1]].map(bits => evaluateGate(type, bits)), outputs);
  });
}
test('NOT truth table', () => { assert.equal(evaluateGate('NOT',[0]),1); assert.equal(evaluateGate('NOT',[1]),0); });
test('unconnected gate inputs stay unknown', () => { assert.equal(evaluateGate('AND',[0,null]),null); assert.equal(evaluateGate('NOT',[null]),null); });
test('invalid gate arity is rejected', () => assert.throws(() => evaluateGate('AND',[1])));
test('half adder table and live signal', () => {
  const c = example();
  assert.deepEqual(c.truthTable().rows.map(r => r.outputs), [[0,0],[1,0],[1,0],[0,1]]);
  c.toggle(c.nodes[0].id); c.toggle(c.nodes[1].id);
  const values = c.evaluate();
  assert.equal(values[c.nodes.find(n => n.label === 'SUM').id],0);
  assert.equal(values[c.nodes.find(n => n.label === 'CARRY').id],1);
  c.truthTable();
  assert.equal(c.nodes[0].value, 1, 'truth table must not mutate current inputs');
});
test('fan-out and cascaded gates', () => {
  const c = new Circuit(), a = c.add('INPUT'), n = c.add('NOT'), o1 = c.add('OUTPUT'), o2 = c.add('OUTPUT');
  c.connect(a.id,n.id,0); c.connect(n.id,o1.id,0); c.connect(n.id,o2.id,0);
  assert.equal(c.evaluate()[o1.id],1); assert.equal(c.evaluate()[o2.id],1);
  c.toggle(a.id); assert.equal(c.evaluate()[o2.id],0);
});
test('replacement keeps only one driver per input', () => {
  const c = new Circuit(), a = c.add('INPUT'), b = c.add('INPUT'), y = c.add('OUTPUT');
  c.connect(a.id,y.id,0); c.toggle(b.id); c.connect(b.id,y.id,0);
  assert.equal(c.wires.length,1); assert.equal(c.evaluate()[y.id],1);
});
test('cycle rejection is atomic', () => {
  const c = new Circuit(), a = c.add('INPUT'), x = c.add('NOT'), y = c.add('NOT');
  c.connect(a.id,x.id,0); c.connect(x.id,y.id,0);
  assert.throws(() => c.connect(y.id,x.id,0), /Feedback/);
  assert.throws(() => c.connect(x.id,x.id,0), /Feedback/);
  assert.equal(c.wires.length,2); assert.equal(c.evaluate()[y.id],0);
});
test('invalid port directions are rejected', () => {
  const c = new Circuit(), a = c.add('INPUT'), y = c.add('OUTPUT');
  assert.throws(() => c.connect(y.id,a.id,0)); assert.throws(() => c.connect(a.id,y.id,1));
});
test('remove and disconnect update signals', () => {
  const c = example(), a = c.nodes[0], sum = c.nodes.find(n => n.label === 'SUM');
  c.remove(a.id); assert.equal(c.wires.length,4); assert.equal(c.evaluate()[sum.id],null);
  c.disconnect(sum.id,0); assert.equal(c.wires.length,3);
});
test('empty circuit has one empty input assignment', () => assert.deepEqual(new Circuit().truthTable().rows,[{bits:[],outputs:[]}]));
test('position is clamped', () => {
  const c = new Circuit(), a = c.add('INPUT',-100,9999);
  c.move(a.id,9999,-1); assert.equal(a.x,WIDTH-NODE_W-12); assert.equal(a.y,12);
});
test('8 inputs produce at most 256 rows', () => {
  const c = new Circuit(); for (let i=0;i<8;i++) c.add('INPUT');
  assert.equal(c.truthTable().rows.length,256); assert.throws(() => c.add('INPUT'),/Maximum/);
});
test('round trip preserves logic, labels and positions', () => {
  const c = example(); c.toggle(c.nodes[1].id);
  const r = Circuit.fromJSON(JSON.parse(JSON.stringify(c.toJSON())));
  assert.deepEqual(r.toJSON(),c.toJSON()); assert.deepEqual(r.evaluate(),c.evaluate());
});
test('import rejects broken or cyclic circuits', () => {
  assert.throws(() => Circuit.fromJSON({version:2,nodes:[],wires:[]}));
  const c = example().toJSON(); c.wires.push({from:'missing',to:c.nodes[0].id,port:0});
  assert.throws(() => Circuit.fromJSON(c));
  const d = new Circuit(), a = d.add('NOT'), b = d.add('NOT');
  d.connect(a.id,b.id,0);
  const json = d.toJSON(); json.wires.push({from:b.id,to:a.id,port:0});
  assert.throws(() => Circuit.fromJSON(json), /Feedback/);
});
