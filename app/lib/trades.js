// Pairs fills into round-trip trades. A trade starts when a position opens
// from flat and ends when it is flat again, so scaling in and out stays one
// trade. A fill that flips a position from long to short closes one trade
// and opens the next with what is left.

const EPS = 1e-9;
const round = (n, d = 6) => Math.round(n * 10 ** d) / 10 ** d;

function seconds(a, b) {
  return Math.round((Date.parse(b + 'Z') - Date.parse(a + 'Z')) / 1000);
}

export function buildTrades(fills) {
  const sorted = fills.map((f, i) => ({ ...f, _i: i }))
    .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a._i - b._i));
  const open = new Map(); // account|symbol -> trade being built
  const done = [];
  const seenIds = new Map();

  const start = (f) => ({
    symbol: f.symbol, account: f.account || '', side: f.side > 0 ? 'long' : 'short',
    entryTime: f.time, exitTime: null, multiplier: f.multiplier || 1,
    position: 0, maxPosition: 0, bought: 0, boughtValue: 0, sold: 0, soldValue: 0,
    fees: 0, fills: [],
  });

  const apply = (t, f, qty, fees) => {
    t.position += f.side * qty;
    if (f.side > 0) { t.bought += qty; t.boughtValue += qty * f.price; } else { t.sold += qty; t.soldValue += qty * f.price; }
    t.fees += fees;
    t.maxPosition = Math.max(t.maxPosition, Math.abs(t.position));
    t.fills.push({ time: f.time, side: f.side, qty: round(qty), price: f.price, fees: round(fees) });
  };

  const finish = (t) => {
    const m = t.multiplier;
    const long = t.side === 'long';
    const entryQty = long ? t.bought : t.sold, exitQty = long ? t.sold : t.bought;
    const entryValue = long ? t.boughtValue : t.soldValue, exitValue = long ? t.soldValue : t.boughtValue;
    const gross = (t.soldValue - t.boughtValue) * m;
    const key = `${t.account}|${t.symbol}|${t.entryTime}`;
    const n = (seenIds.get(key) || 0) + 1; seenIds.set(key, n);
    return {
      id: `${key}|${n}`,
      symbol: t.symbol, account: t.account, side: t.side,
      qty: round(entryQty), maxPosition: round(t.maxPosition),
      entryTime: t.entryTime, exitTime: t.exitTime,
      entryPrice: round(entryValue / entryQty, 8),
      exitPrice: t.exitTime ? round(exitValue / exitQty, 8) : null,
      gross: t.exitTime ? round(gross, 6) : null,
      fees: round(t.fees, 6),
      net: t.exitTime ? round(gross - t.fees, 6) : null,
      holdSeconds: t.exitTime ? seconds(t.entryTime, t.exitTime) : null,
      open: !t.exitTime,
      openQty: t.exitTime ? 0 : round(Math.abs(t.position)),
      multiplier: m,
      fills: t.fills,
    };
  };

  for (const f of sorted) {
    const k = `${f.account || ''}|${f.symbol}`;
    let qty = f.qty, feesLeft = f.fees || 0;
    let t = open.get(k);
    if (!t) {
      t = start(f); open.set(k, t);
      apply(t, f, qty, feesLeft); continue;
    }
    const pos = t.position;
    const closing = Math.sign(pos) !== f.side;
    if (!closing) { apply(t, f, qty, feesLeft); continue; }
    const closeQty = Math.min(qty, Math.abs(pos));
    const closeFees = feesLeft * (closeQty / qty);
    apply(t, f, closeQty, closeFees);
    if (Math.abs(t.position) < EPS) {
      t.position = 0; t.exitTime = f.time;
      done.push(finish(t)); open.delete(k);
      const rest = qty - closeQty;
      if (rest > EPS) {
        const n = start(f); open.set(k, n);
        apply(n, f, rest, feesLeft - closeFees);
      }
    }
  }
  for (const t of open.values()) done.push(finish(t));
  return done.sort((a, b) => (a.entryTime < b.entryTime ? -1 : a.entryTime > b.entryTime ? 1 : 0));
}
