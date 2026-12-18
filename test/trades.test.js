import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTrades } from '../app/lib/trades.js';
import { importRows } from '../app/lib/importer.js';
import { parseCSV } from '../app/lib/csv.js';
import { fixture, fill, near } from './helpers.js';

test('scaling out of a long stays one trade', () => {
  const [aapl, tsla] = buildTrades(importRows(parseCSV(fixture('generic.csv'))).fills);
  // Bought 100 at 180.00, sold 50 at 181.00 and 50 at 182.00: 50 + 100 = 150 gross, 2.00 fees.
  assert.equal(aapl.side, 'long');
  assert.equal(aapl.qty, 100);
  assert.equal(aapl.entryPrice, 180);
  assert.equal(aapl.exitPrice, 181.5);
  assert.equal(aapl.gross, 150);
  assert.equal(aapl.fees, 2);
  assert.equal(aapl.net, 148);
  assert.equal(aapl.holdSeconds, 30 * 60 + 55);
  assert.equal(aapl.fills.length, 3);
  // Shorted 20 at 250.00, covered at 252.50: −50 gross, 2.00 fees.
  assert.equal(tsla.side, 'short');
  assert.equal(tsla.net, -52);
});

test('a fill that flips the position closes one trade and opens the next', () => {
  const { fills } = importRows(parseCSV(fixture('ibkr-style.csv')), { multipliers: { ES: 50 } });
  const [long, short] = buildTrades(fills);
  // Long 2 from 5100.25 to 5104.50 at 50 a point: 4.25 × 2 × 50 = 425.
  // Fees: 4.20, plus two thirds of 6.30 = 4.20, so 8.40.
  assert.equal(long.side, 'long');
  assert.equal(long.gross, 425);
  assert.ok(near(long.fees, 8.4));
  assert.ok(near(long.net, 416.6));
  // Short 1 from 5104.50 to 5101.00: 3.50 × 50 = 175. Fees: 2.10 + 2.10.
  assert.equal(short.side, 'short');
  assert.equal(short.entryTime, '2026-03-03T09:52:30');
  assert.equal(short.gross, 175);
  assert.ok(near(short.net, 170.8));
});

test('a position that is still open is marked open with no result', () => {
  const t = buildTrades([fill('2026-03-02T10:00:00', 'AMD', 1, 30, 100), fill('2026-03-02T11:00:00', 'AMD', -1, 10, 101)]);
  assert.equal(t.length, 1);
  assert.equal(t[0].open, true);
  assert.equal(t[0].openQty, 20);
  assert.equal(t[0].net, null);
});

test('adding to a losing short averages the entry', () => {
  const t = buildTrades([
    fill('2026-03-02T10:00:00', 'X', -1, 100, 10),
    fill('2026-03-02T10:05:00', 'X', -1, 100, 11),
    fill('2026-03-02T10:30:00', 'X', 1, 200, 10.25),
  ]);
  // Sold 100 at 10 and 100 at 11 (2,100), bought 200 back at 10.25 (2,050): +50.
  assert.equal(t[0].entryPrice, 10.5);
  assert.equal(t[0].maxPosition, 200);
  assert.equal(t[0].net, 50);
});

test('the same symbol in two accounts is kept apart', () => {
  const a = { ...fill('2026-03-02T10:00:00', 'X', 1, 1, 10), account: 'A' };
  const b = { ...fill('2026-03-02T10:01:00', 'X', -1, 1, 12), account: 'B' };
  const t = buildTrades([a, b]);
  assert.equal(t.length, 2);
  assert.ok(t.every((x) => x.open));
});

test('trade ids stay the same when the same fills are read again', () => {
  const { fills } = importRows(parseCSV(fixture('generic.csv')));
  assert.deepEqual(buildTrades(fills).map((t) => t.id), buildTrades([...fills].reverse()).map((t) => t.id));
  assert.equal(buildTrades(fills)[0].id, '|AAPL|2026-03-02T09:31:05|1');
});

test('fractional quantities close cleanly', () => {
  const t = buildTrades([
    fill('2026-03-02T10:00:00', 'BTC-USD', 1, 0.1, 60000),
    fill('2026-03-02T10:00:01', 'BTC-USD', 1, 0.2, 60000),
    fill('2026-03-02T11:00:00', 'BTC-USD', -1, 0.3, 61000),
  ]);
  assert.equal(t.length, 1);
  assert.equal(t[0].open, false);
  assert.ok(near(t[0].net, 300));
});
