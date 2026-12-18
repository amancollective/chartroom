import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../app/lib/store.js';
import { demoJournal } from '../app/lib/demo.js';
import { buildTrades } from '../app/lib/trades.js';
import { equityChart, barChart, ticks } from '../app/lib/chart.js';
import { money, duration } from '../app/lib/format.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('a backup restores exactly what was saved', () => {
  let j = store.validate(demoJournal());
  j = store.setNote(j, 'x', { note: 'hello', tags: ['A', 'A', ' B '], risk: 50 });
  const back = store.fromBackup(store.toBackup(j));
  assert.deepEqual(back.fills, j.fills);
  assert.deepEqual(back.notes.x, { note: 'hello', tags: ['A', 'B'], risk: 50 });
});

test('a broken or foreign file is refused with a plain message', () => {
  assert.throws(() => store.fromBackup('not json'), /isn’t a Chartroom backup/);
  assert.throws(() => store.fromBackup('{"a":1}'), /isn’t a Chartroom backup/);
  assert.throws(() => store.fromBackup('{"version":99,"fills":[]}'), /newer Chartroom/);
});

test('bad fills in a backup are dropped, good ones kept', () => {
  const j = store.fromBackup(JSON.stringify({ version: 1, fills: [
    { time: '2026-03-02T10:00:00', symbol: 'aapl', side: 1, qty: 1, price: 10 },
    { time: 'yesterday', symbol: 'X', side: 1, qty: 1, price: 10 },
    { time: '2026-03-02T10:00:00', symbol: 'X', side: 2, qty: 1, price: 10 },
  ] }));
  assert.equal(j.fills.length, 1);
  assert.equal(j.fills[0].symbol, 'AAPL');
});

test('saves to and loads from browser storage', () => {
  const s = memory();
  assert.equal(store.load(s).fills.length, 0);
  const j = store.validate(demoJournal());
  store.save(s, j);
  assert.equal(store.load(s).fills.length, j.fills.length);
  store.clear(s);
  assert.equal(store.load(s).fills.length, 0);
});

test('clearing a note removes it', () => {
  let j = store.setNote(store.emptyJournal(), 'x', { note: 'a' });
  j = store.setNote(j, 'x', { note: '' });
  assert.equal(j.notes.x, undefined);
});

test('a contract size changes results for that symbol', () => {
  let j = { ...store.emptyJournal(), fills: [
    { time: '2026-03-02T10:00:00', symbol: 'ES', side: 1, qty: 1, price: 5000, fees: 0, multiplier: 1 },
    { time: '2026-03-02T10:10:00', symbol: 'ES', side: -1, qty: 1, price: 5002, fees: 0, multiplier: 1 },
  ] };
  assert.equal(buildTrades(j.fills)[0].net, 2);
  j = store.setMultiplier(j, 'es', 50);
  assert.equal(buildTrades(j.fills)[0].net, 100);
  assert.deepEqual(j.settings.multipliers, { ES: 50 });
});

test('every sample trade closes and has a tag', () => {
  const j = demoJournal();
  const t = buildTrades(j.fills);
  assert.equal(t.length, 120);
  assert.ok(t.every((x) => !x.open && j.notes[x.id]?.tags?.length));
});

test('charts are valid SVG and escape labels', () => {
  const svg = barChart([{ key: '<b>', net: 5 }, { key: 'x', net: -3 }]);
  assert.match(svg, /^<svg[^>]+viewBox/);
  assert.ok(svg.includes('&lt;b&gt;'));
  assert.ok(!svg.includes('<b>'));
  assert.match(equityChart([{ time: '2026-03-02T10:00:00', value: 10 }, { time: '2026-03-03T10:00:00', value: -5 }]), /clip-path="url\(#eq-down\)"/);
  assert.deepEqual(ticks(-130, 410), [-200, 0, 200, 400, 600]);
});

test('money always shows its sign', () => {
  assert.equal(money(1234.5), '+$1,234.50');
  assert.equal(money(-3), '−$3.00');
  assert.equal(money(0), '$0.00');
  assert.equal(money(-3, '€', { sign: false }), '−€3.00');
  assert.equal(duration(3725), '1h 2m');
});
