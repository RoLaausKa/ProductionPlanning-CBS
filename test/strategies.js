/* Plays every round with simple strategies: node test/strategies.js */
const assert = require('assert');
const E = require('../engine.js');
const { MODEL, ROUNDS } = require('../model.js');

function play(round, { rule, lead, extra = [], choice = 0 }) {
  const s = E.create(round, 1);
  for (const m of MODEL.stations) E.setRule(s, m.id, rule);
  for (const id of extra) E.setExtra(s, id, true);
  while (!s.over) {
    if (s.pending !== null) E.decide(s, choice);
    for (const w of s.wos) if (w.state === 'planned') {
      const o = E.order(s, w.no);
      if (o.due - s.t <= lead || w.replacement) E.release(s, w.id);
    }
    const inside = s.wos.filter(w => w.state === 'queued' || w.state === 'running').length;
    const listed = Object.values(s.stations).reduce((n, m) => n + m.queue.length + (m.cur ? 1 : 0), 0);
    assert.equal(inside, listed, 'every released work order is at exactly one station');
    E.step(s);
  }
  return s;
}
const table = [];
for (const round of Object.keys(ROUNDS)) for (const [name, p] of Object.entries({
  'release all, FIFO': { rule: 'fifo', lead: 1e9 },
  'release all, EDD': { rule: 'edd', lead: 1e9 },
  'release all, SPT': { rule: 'spt', lead: 1e9 },
  'release 2 days before, EDD': { rule: 'edd', lead: 960 },
  'release 1.5 days before, EDD': { rule: 'edd', lead: 720 },
  'release 1 day before, EDD': { rule: 'edd', lead: 480 },
  '2 days, EDD, extra at mill': { rule: 'edd', lead: 960, extra: ['MILL'] },
  '2 days, EDD, pay for express': { rule: 'edd', lead: 960, choice: 1 },
  'nothing released': { rule: 'edd', lead: -1e9 },
})) {
  const s = play(round, p), k = E.kpis(s);
  assert.deepEqual(E.kpis(play(round, p)), k, 'same decisions, same result');
  assert.equal(E.readCode(E.resultCode(s)).result, Math.round(k.result));
  assert.ok(Object.values(k.util).every((u, i) => u + Object.values(k.setup)[i] <= 1.0001));
  table.push({ round, name, onTime: `${k.onTime}/${k.total}`, shipped: k.shipped, tp: E.dur(k.throughput || 0), wip: +k.avgWip.toFixed(1), result: Math.round(k.result), mill: Math.round(100 * (k.util.MILL + k.setup.MILL)) + '%', lathe: Math.round(100 * (k.util.LATHE + k.setup.LATHE)) + '%', end: E.clock(s.t, true) });
}
assert.equal(E.readCode('PPS-abc'), null);
console.table(table);
