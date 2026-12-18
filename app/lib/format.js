// Formats numbers, money and times for people to read. Profit and loss always
// carry a + or − sign, so colour is never the only clue.

export function money(n, cur = '$', { sign = true } = {}) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const abs = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const s = n > 0.004 ? '+' : n < -0.004 ? '−' : '';
  return (sign ? s : n < -0.004 ? '−' : '') + cur + abs;
}

export function price(n) {
  if (n === null || n === undefined) return '—';
  const d = Math.abs(n) >= 1000 ? 2 : Math.abs(n) >= 1 ? 2 : 4;
  const s = n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: Math.max(d, 6) });
  return s;
}

export function qty(n) { return n.toLocaleString('en-US', { maximumFractionDigits: 8 }); }

export function percent(x) { return `${Math.round(x * 1000) / 10}%`; }

export function ratio(x) {
  if (x === null || x === undefined || Number.isNaN(x)) return '—';
  if (x === Infinity) return 'No losses';
  return x.toFixed(2);
}

export function duration(s) {
  if (s === null || s === undefined) return '—';
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60 ? `${s % 60}s` : ''}`.trim();
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  const d = Math.floor(s / 86400);
  return `${d} day${d === 1 ? '' : 's'}`;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function date(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${+d} ${MON[+m - 1]} ${y}`;
}
export function dateTime(iso) { return `${date(iso)}, ${iso.slice(11, 16)}`; }
export function monthName(ym) { const [y, m] = ym.split('-'); return `${MON[+m - 1]} ${y}`; }
