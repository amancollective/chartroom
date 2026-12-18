import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summary, equityCurve, breakdown, daily, filterTrades } from '../app/lib/stats.js';

const t = (n, net, extra = {}) => ({
  id: `t${n}`, symbol: extra.symbol || 'AAPL', side: extra.side || 'long', open: false, net, fees: 1,
  entryTime: extra.entry || `2026-03-0${n}T10:00:00`, exitTime: `2026-03-0${n}T10:30:00`, holdSeconds: extra.hold ?? 1800,
});

const trades = [t(2, 100), t(3, -50), t(4, 0), t(5, 200), t(6, -100)];

test('summary figures, checked by hand', () => {
  const s = summary(trades);
  assert.equal(s.trades, 5);
  assert.equal(s.wins, 2);
  assert.equal(s.losses, 2);
  assert.equal(s.breakeven, 1);
  assert.equal(s.winRate, 0.5, 'break-even trades don’t count either way');
  assert.equal(s.net, 150);
  assert.equal(s.grossProfit, 300);
  assert.equal(s.grossLoss, -150);
  assert.equal(s.profitFactor, 2);
  assert.equal(s.avgWin, 150);
  assert.equal(s.avgLoss, -75);
  assert.equal(s.payoff, 2);
  assert.equal(s.expectancy, 30);
  // Running total: 100, 50, 50, 250, 150. Worst fall from a high: 250 to 150.
  assert.equal(s.maxDrawdown, -100);
  assert.equal(s.largestWin, 200);
  assert.equal(s.largestLoss, -100);
  assert.equal(s.fees, 5);
});

test('profit factor with no losses, and an empty journal', () => {
  assert.equal(summary([t(2, 10)]).profitFactor, Infinity);
  const e = summary([]);
  assert.equal(e.trades, 0);
  assert.equal(e.winRate, 0);
  assert.equal(e.profitFactor, 0);
});

test('streaks', () => {
  const s = summary([t(1, 5), t(2, 5), t(3, 5), t(4, -1), t(5, -1), t(6, 5)]);
  assert.equal(s.longestWinStreak, 3);
  assert.equal(s.longestLossStreak, 2);
});

test('R multiples use the risk you noted', () => {
  const notes = { t2: { risk: 50 }, t3: { risk: 25 } };
  const s = summary(trades, notes);
  assert.equal(s.withRisk, 2);
  assert.equal(s.avgR, 0, '+2R and −2R average to zero');
});

test('open trades are left out of results', () => {
  const s = summary([...trades, { ...t(7, null), open: true }]);
  assert.equal(s.trades, 5);
});

test('equity curve runs in exit order', () => {
  assert.deepEqual(equityCurve(trades).map((p) => p.value), [100, 50, 50, 250, 150]);
});

test('breakdown by tag counts a trade under each of its tags', () => {
  const notes = { t2: { tags: ['Breakout', 'A+'] }, t5: { tags: ['Breakout'] } };
  const rows = breakdown(trades, 'tag', notes);
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(by.Breakout.trades, 2);
  assert.equal(by.Breakout.net, 300);
  assert.equal(by['A+'].net, 100);
  assert.equal(by['No tag'].trades, 3);
  assert.equal(by['No tag'].net, -150);
});

test('breakdown by weekday keeps the days in order', () => {
  // 2 March 2026 is a Monday.
  const rows = breakdown(trades, 'weekday');
  assert.deepEqual(rows.map((r) => r.key), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
});

test('breakdown by time held', () => {
  const rows = breakdown([t(2, 10, { hold: 30 }), t(3, 10, { hold: 7200 })], 'hold');
  assert.deepEqual(rows.map((r) => r.key), ['Under a minute', '1 to 4 hours']);
});

test('daily totals for the calendar', () => {
  assert.deepEqual(daily(trades)['2026-03-05'], { net: 200, trades: 1 });
});

test('filters', () => {
  const notes = { t2: { tags: ['Breakout'] } };
  assert.equal(filterTrades(trades, { from: '2026-03-04' }).length, 3);
  assert.equal(filterTrades(trades, { result: 'win' }).length, 2);
  assert.equal(filterTrades(trades, { tag: 'Breakout' }, notes).length, 1);
  assert.equal(filterTrades(trades, { tag: '__none' }, notes).length, 4);
});
