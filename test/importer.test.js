import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV, detectSeparator } from '../app/lib/csv.js';
import { importRows, guessColumns, parseNumber, parseDate, parseTime, parseSide, mergeFills, findHeader } from '../app/lib/importer.js';
import { fixture } from './helpers.js';

test('reads quoted CSV with commas, doubled quotes and line breaks inside quotes', () => {
  const rows = parseCSV('a,b,c\n"1,5","say ""hi""","two\nlines"\r\n');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['1,5', 'say "hi"', 'two\nlines']]);
  assert.equal(detectSeparator('a;b;c\n1;2;3'), ';');
  assert.equal(detectSeparator('a\tb\n1\t2'), '\t');
});

test('reads numbers the way brokers write them', () => {
  assert.equal(parseNumber('$1,234.50'), 1234.5);
  assert.equal(parseNumber('(12.00)'), -12);
  assert.equal(parseNumber('-$3.10'), -3.1);
  assert.equal(parseNumber('180,50'), 180.5);
  assert.equal(parseNumber('1.234,56'), 1234.56);
  assert.equal(parseNumber('1,234'), 1234);
  assert.equal(parseNumber('2.5e-3'), 0.0025);
  assert.ok(Number.isNaN(parseNumber('')));
  assert.ok(Number.isNaN(parseNumber('n/a')));
});

test('reads dates and times in common layouts', () => {
  assert.equal(parseDate('2026-03-05'), '2026-03-05');
  assert.equal(parseDate('20260305 09:31:00'), '2026-03-05');
  assert.equal(parseDate('03/05/2026'), '2026-03-05');
  assert.equal(parseDate('03/05/2026', 'dmy'), '2026-05-03');
  assert.equal(parseDate('25/03/2026'), '2026-03-25', 'a day over 12 settles the order');
  assert.equal(parseDate('5-Mar-2026'), '2026-03-05');
  assert.equal(parseDate('Mar 5, 2026'), '2026-03-05');
  assert.equal(parseDate('02/30/2026'), null);
  assert.equal(parseTime('9:31 PM'), '21:31:00');
  assert.equal(parseTime('12:05:09 am'), '00:05:09');
  assert.equal(parseTime('2026-03-05T14:02:11.500Z'), '14:02:11');
});

test('reads buy and sell words', () => {
  for (const w of ['Buy', 'BOT', 'Buy to Cover', 'BTO', 'Bought', 'You Bought']) assert.equal(parseSide(w), 1, w);
  for (const w of ['Sell', 'SLD', 'Sell Short', 'STC', 'Sold', 'SS']) assert.equal(parseSide(w), -1, w);
  assert.equal(parseSide('Dividend'), 0);
});

test('imports a plain file with separate date and time columns', () => {
  const r = importRows(parseCSV(fixture('generic.csv')));
  assert.deepEqual(r.missing, []);
  assert.equal(r.fills.length, 5);
  assert.deepEqual(r.fills[0], { time: '2026-03-02T09:31:05', symbol: 'AAPL', side: 1, qty: 100, price: 180, fees: 1, multiplier: 1 });
  assert.equal(r.fills[3].side, -1);
  assert.equal(r.fills[4].side, 1);
});

test('imports a statement with a title row, signed quantities and negative fees', () => {
  const rows = parseCSV(fixture('ibkr-style.csv'));
  assert.equal(findHeader(rows), 0);
  const r = importRows(rows, { multipliers: { ES: 50 } });
  assert.equal(r.fills.length, 3);
  assert.deepEqual(r.fills[1], { time: '2026-03-03T09:52:30', symbol: 'ES', side: -1, qty: 3, price: 5104.5, fees: 6.3, multiplier: 50, account: 'U0000000' });
});

test('skips rows that aren’t trades and says why', () => {
  const rows = parseCSV(fixture('schwab-style.csv'));
  assert.equal(findHeader(rows), 1);
  const r = importRows(rows);
  assert.equal(r.fills.length, 2);
  assert.equal(r.fills[0].time, '2026-03-04T00:00:00');
  assert.equal(r.fills[1].fees, 0.05);
  assert.deepEqual(r.skipped, [{ line: 5, reason: 'No quantity' }]);
});

test('says which columns it couldn’t find, and imports once they are chosen', () => {
  const rows = parseCSV(fixture('semicolon-comma.csv'));
  const first = importRows(rows);
  assert.ok(first.missing.includes('Quantity'));
  assert.equal(first.fills.length, 0);
  const map = { datetime: 0, symbol: 1, side: 2, qty: 3, price: 4, fees: 5 };
  // The side words are German, so the file is read as signed quantities:
  // every row looks like a buy. Choosing no side column shows that clearly.
  const r = importRows(rows, { map: { ...map, side: undefined }, order: 'dmy' });
  assert.equal(r.fills.length, 2);
  assert.deepEqual(r.fills[0], { time: '2026-03-05T15:01:00', symbol: 'SAP', side: 1, qty: 10, price: 180.5, fees: 1, multiplier: 1 });
  const strict = importRows(rows, { map, order: 'dmy' });
  assert.equal(strict.fills.length, 0);
  assert.match(strict.skipped[0].reason, /Not a buy or sell: "Kauf"/);
});

test('guesses columns by name', () => {
  assert.deepEqual(guessColumns(['Filled Time', 'Symbol', 'Side', 'Filled Qty', 'Avg Price', 'Fee']),
    { datetime: 0, symbol: 1, side: 2, qty: 3, price: 4, fees: 5 });
  assert.deepEqual(guessColumns(['Time', 'Ticker', 'Qty', 'Price']), { datetime: 0, symbol: 1, qty: 2, price: 3 });
});

test('importing the same file twice adds nothing the second time', () => {
  const { fills } = importRows(parseCSV(fixture('generic.csv')));
  const once = mergeFills([], fills);
  assert.equal(once.added, 5);
  const twice = mergeFills(once.fills, fills);
  assert.equal(twice.added, 0);
  assert.equal(twice.duplicates, 5);
  assert.equal(twice.fills.length, 5);
});

test('two real fills at the same second and price both count', () => {
  const f = { time: '2026-03-02T09:31:05', symbol: 'AAPL', side: 1, qty: 50, price: 180, fees: 0, multiplier: 1 };
  const a = mergeFills([], [f, { ...f }]);
  assert.equal(a.added, 2);
  const b = mergeFills(a.fills, [f, { ...f }, { ...f }]);
  assert.equal(b.added, 1, 'a later file with one more of them adds just that one');
});
