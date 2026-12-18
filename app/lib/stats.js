// Statistics on closed trades. Every function takes the list of trades and
// the journal's notes (tags and risk) and returns plain numbers.

const sum = (a) => a.reduce((s, x) => s + x, 0);
const r2 = (n) => Math.round(n * 100) / 100;
export const BREAKEVEN = 0.005;

export function closed(trades) { return trades.filter((t) => !t.open && t.net !== null); }

export function rMultiple(trade, notes = {}) {
  const risk = notes[trade.id]?.risk;
  return risk > 0 ? trade.net / risk : null;
}

export function summary(trades, notes = {}) {
  const list = closed(trades).slice().sort((a, b) => (a.exitTime < b.exitTime ? -1 : 1));
  const nets = list.map((t) => t.net);
  const wins = list.filter((t) => t.net > BREAKEVEN);
  const losses = list.filter((t) => t.net < -BREAKEVEN);
  const grossProfit = sum(wins.map((t) => t.net));
  const grossLoss = sum(losses.map((t) => t.net));
  const net = sum(nets);
  let peak = 0, equity = 0, maxDrawdown = 0;
  let run = 0, bestRun = 0, worstRun = 0;
  for (const t of list) {
    equity += t.net;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.min(maxDrawdown, equity - peak);
    if (t.net > BREAKEVEN) run = run > 0 ? run + 1 : 1;
    else if (t.net < -BREAKEVEN) run = run < 0 ? run - 1 : -1;
    else run = 0;
    bestRun = Math.max(bestRun, run); worstRun = Math.min(worstRun, run);
  }
  const avg = (a) => (a.length ? sum(a) / a.length : 0);
  const rs = list.map((t) => rMultiple(t, notes)).filter((r) => r !== null);
  const decided = wins.length + losses.length;
  return {
    trades: list.length,
    wins: wins.length,
    losses: losses.length,
    breakeven: list.length - decided,
    winRate: decided ? wins.length / decided : 0,
    net: r2(net),
    grossProfit: r2(grossProfit),
    grossLoss: r2(grossLoss),
    fees: r2(sum(list.map((t) => t.fees))),
    profitFactor: grossLoss ? grossProfit / -grossLoss : (grossProfit ? Infinity : 0),
    avgWin: r2(avg(wins.map((t) => t.net))),
    avgLoss: r2(avg(losses.map((t) => t.net))),
    payoff: losses.length && wins.length ? avg(wins.map((t) => t.net)) / -avg(losses.map((t) => t.net)) : null,
    expectancy: r2(list.length ? net / list.length : 0),
    largestWin: r2(wins.length ? Math.max(...wins.map((t) => t.net)) : 0),
    largestLoss: r2(losses.length ? Math.min(...losses.map((t) => t.net)) : 0),
    maxDrawdown: r2(maxDrawdown),
    longestWinStreak: bestRun,
    longestLossStreak: -worstRun,
    avgHoldWin: Math.round(avg(wins.map((t) => t.holdSeconds))),
    avgHoldLoss: Math.round(avg(losses.map((t) => t.holdSeconds))),
    avgR: rs.length ? avg(rs) : null,
    withRisk: rs.length,
  };
}

// The running total after each closed trade, in exit order.
export function equityCurve(trades) {
  let total = 0;
  return closed(trades).slice().sort((a, b) => (a.exitTime < b.exitTime ? -1 : 1))
    .map((t) => ({ time: t.exitTime, value: r2((total += t.net)), net: t.net, id: t.id }));
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HOLD = [[60, 'Under a minute'], [300, '1 to 5 minutes'], [1800, '5 to 30 minutes'], [3600, '30 to 60 minutes'], [14400, '1 to 4 hours'], [86400, '4 to 24 hours'], [604800, '1 to 7 days'], [Infinity, 'Over a week']];

export const GROUPS = {
  tag: { label: 'Tag', keys: (t, notes) => { const tags = notes[t.id]?.tags || []; return tags.length ? tags : ['No tag']; } },
  symbol: { label: 'Symbol', keys: (t) => [t.symbol] },
  side: { label: 'Long or short', keys: (t) => [t.side === 'long' ? 'Long' : 'Short'] },
  weekday: { label: 'Day of the week', keys: (t) => [DAYS[new Date(t.entryTime.slice(0, 10) + 'T00:00:00Z').getUTCDay()]], order: DAYS },
  hour: { label: 'Hour of entry', keys: (t) => [`${t.entryTime.slice(11, 13)}:00`] },
  hold: { label: 'Time held', keys: (t) => [HOLD.find(([s]) => t.holdSeconds < s)[1]], order: HOLD.map((h) => h[1]) },
  month: { label: 'Month', keys: (t) => [t.exitTime.slice(0, 7)] },
};

// Splits trades into groups and gives each its own numbers. A trade with two
// tags counts once under each.
export function breakdown(trades, by, notes = {}) {
  const g = GROUPS[by];
  const buckets = new Map();
  for (const t of closed(trades)) {
    for (const k of g.keys(t, notes)) {
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(t);
    }
  }
  const rows = [...buckets].map(([key, list]) => {
    const s = summary(list, notes);
    return { key, trades: s.trades, net: s.net, winRate: s.winRate, expectancy: s.expectancy, profitFactor: s.profitFactor };
  });
  if (g.order) rows.sort((a, b) => g.order.indexOf(a.key) - g.order.indexOf(b.key));
  else if (by === 'hour' || by === 'month') rows.sort((a, b) => (a.key < b.key ? -1 : 1));
  else rows.sort((a, b) => b.net - a.net);
  return rows;
}

// Net result for each day a trade closed, for the calendar.
export function daily(trades) {
  const days = {};
  for (const t of closed(trades)) {
    const d = t.exitTime.slice(0, 10);
    days[d] ||= { net: 0, trades: 0 };
    days[d].net = r2(days[d].net + t.net);
    days[d].trades++;
  }
  return days;
}

// Narrows trades by date range (on entry date), symbol, tag, side and result.
export function filterTrades(trades, f = {}, notes = {}) {
  return trades.filter((t) => {
    const d = t.entryTime.slice(0, 10);
    if (f.from && d < f.from) return false;
    if (f.to && d > f.to) return false;
    if (f.symbol && t.symbol !== f.symbol) return false;
    if (f.side && t.side !== f.side) return false;
    if (f.tag) {
      const tags = notes[t.id]?.tags || [];
      if (f.tag === '__none' ? tags.length : !tags.includes(f.tag)) return false;
    }
    if (f.result === 'win' && !(t.net > BREAKEVEN)) return false;
    if (f.result === 'loss' && !(t.net < -BREAKEVEN)) return false;
    if (f.result === 'open' && !t.open) return false;
    return true;
  });
}
