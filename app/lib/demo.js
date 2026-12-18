// Made-up trades for trying Chartroom without your own data. The numbers are
// random but repeatable, so the demo looks the same every time.

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

const SYMBOLS = [['AAPL', 190], ['NVDA', 120], ['TSLA', 240], ['AMD', 160], ['SPY', 520], ['MSFT', 420]];
const SETUPS = ['Breakout', 'Pullback', 'Opening range', 'Reversal'];
const pad = (n) => String(n).padStart(2, '0');

export function demoJournal(seed = 7) {
  const r = rng(seed);
  const fills = [], notes = {}, risks = [];
  const start = Date.UTC(2026, 8, 1);
  let day = 0, made = 0;
  while (made < 120) {
    const d = new Date(start + day * 86400000); day++;
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const perDay = 1 + Math.floor(r() * 3);
    let cursor = 9 * 60 + 35;
    for (let k = 0; k < perDay && made < 120; k++, made++) {
      const [sym, base] = SYMBOLS[Math.floor(r() * SYMBOLS.length)];
      const setup = SETUPS[Math.floor(r() * SETUPS.length)];
      const edge = { Breakout: 0.12, Pullback: 0.06, 'Opening range': -0.04, Reversal: -0.2 }[setup];
      const side = r() < 0.7 ? 1 : -1;
      const qty = [50, 100, 100, 200][Math.floor(r() * 4)];
      const entry = Math.round(base * (0.95 + r() * 0.1) * 100) / 100;
      const stop = base * 0.004;
      const win = r() < 0.48 + edge;
      const move = win ? stop * (0.6 + r() * 1.6) : -stop * (0.5 + r() * 0.7);
      const exit = Math.round((entry + side * move) * 100) / 100;
      const hold = 2 + Math.floor(r() * 70);
      const at = cursor + Math.floor(r() * 50);
      cursor = at + hold + 5;
      const t1 = `${d.toISOString().slice(0, 10)}T${pad(Math.floor(at / 60))}:${pad(at % 60)}:${pad(Math.floor(r() * 60))}`;
      const end = new Date(Date.parse(t1 + 'Z') + hold * 60000).toISOString().slice(0, 19);
      const fee = Math.round(qty * 0.005 * 100) / 100;
      if (r() < 0.25) {
        const half = qty / 2;
        const mid = new Date(Date.parse(t1 + 'Z') + Math.floor(hold / 2) * 60000).toISOString().slice(0, 19);
        const midPx = Math.round((entry + side * move * 0.6) * 100) / 100;
        fills.push({ time: t1, symbol: sym, side, qty, price: entry, fees: fee, multiplier: 1 });
        fills.push({ time: mid, symbol: sym, side: -side, qty: half, price: midPx, fees: fee / 2, multiplier: 1 });
        fills.push({ time: end, symbol: sym, side: -side, qty: half, price: exit, fees: fee / 2, multiplier: 1 });
      } else {
        fills.push({ time: t1, symbol: sym, side, qty, price: entry, fees: fee, multiplier: 1 });
        fills.push({ time: end, symbol: sym, side: -side, qty, price: exit, fees: fee, multiplier: 1 });
      }
      risks.push({ key: `|${sym}|${t1}|1`, setup, risk: Math.round(stop * qty) });
    }
  }
  for (const x of risks) notes[x.key] = { tags: [x.setup], risk: x.risk };
  const first = Object.keys(notes)[3];
  notes[first].note = 'Waited for the retest instead of chasing. Good patience.';
  return { version: 1, fills, notes, settings: { currency: '$', order: 'mdy', multipliers: {} }, imports: [{ name: 'Sample trades', at: '2026-12-01T00:00:00Z', added: fills.length }], demo: true };
}
