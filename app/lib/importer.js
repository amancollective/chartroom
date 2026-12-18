// Recognises the columns in a broker's export and reads them into fills:
// one buy or sell each, with a time, symbol, quantity, price and fees.

export const FIELDS = [
  { key: 'symbol', label: 'Symbol', need: true },
  { key: 'side', label: 'Buy or sell', need: false },
  { key: 'qty', label: 'Quantity', need: true },
  { key: 'price', label: 'Price', need: true },
  { key: 'datetime', label: 'Date and time', need: false },
  { key: 'date', label: 'Date', need: false },
  { key: 'time', label: 'Time', need: false },
  { key: 'fees', label: 'Fees', need: false },
  { key: 'commission', label: 'Commission', need: false },
  { key: 'account', label: 'Account', need: false },
];

const NAMES = {
  symbol: ['symbol', 'ticker', 'instrument', 'contract', 'underlying', 'security', 'stock', 'asset', 'pair', 'product'],
  side: ['side', 'action', 'buy/sell', 'b/s', 'direction', 'type', 'transaction type', 'trans type', 'order side', 'trade type', 'buy sell'],
  qty: ['quantity', 'qty', 'shares', 'size', 'volume', 'units', 'contracts', 'filled qty', 'filled quantity', 'exec qty', 'fill qty', 'lots'],
  price: ['price', 'fill price', 'avg price', 'average price', 'exec price', 'execution price', 'trade price', 'avg fill price', 't. price', 'filled price'],
  datetime: ['date/time', 'datetime', 'date time', 'time stamp', 'timestamp', 'execution time', 'exec time', 'fill time', 'filled time', 'trade time', 'transaction time', 'executed at', 'created at', 'time (utc)'],
  date: ['date', 'trade date', 'transaction date', 'execution date', 'activity date', 'run date'],
  time: ['time', 'trade time of day', 'exec time of day'],
  fees: ['fees', 'fee', 'reg fees', 'regulatory fees', 'exchange fees', 'charges', 'costs'],
  commission: ['commission', 'commissions', 'fees & comm', 'fees & commissions', 'fees and commissions', 'commissions & fees', 'comm & fees', 'comm', 'comm/fee', 'commission/fees', 'ib commission', 'brokerage'],
  account: ['account', 'account id', 'acct', 'account number', 'portfolio'],
};

const norm = (s) => String(s).toLowerCase().replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim();

function matchField(header) {
  const h = norm(header);
  // Exact names first, then names contained in the header.
  for (const [key, names] of Object.entries(NAMES)) if (names.includes(h)) return { key, exact: true };
  for (const [key, names] of Object.entries(NAMES)) {
    for (const n of names) if (n.length > 4 && h.includes(n)) return { key, exact: false };
  }
  return null;
}

// The header row is the first row, within the first 30, where at least three
// cells look like column names we know. Brokers often put a title above it.
export function findHeader(rows) {
  let best = 0, bestScore = 0;
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const score = rows[i].filter((c) => matchField(c)).length;
    if (score > bestScore) { best = i; bestScore = score; }
    if (score >= 4) break;
  }
  return best;
}

// Returns { field: columnIndex } for the columns we recognise.
export function guessColumns(header) {
  const map = {};
  const taken = new Set();
  for (const exactPass of [true, false]) {
    header.forEach((h, i) => {
      if (taken.has(i)) return;
      const m = matchField(h);
      if (!m || m.exact !== exactPass || m.key in map) return;
      map[m.key] = i; taken.add(i);
    });
  }
  // "Time" alone with no date column usually holds both.
  if (map.time !== undefined && map.date === undefined && map.datetime === undefined) {
    map.datetime = map.time; delete map.time;
  }
  if (map.datetime !== undefined && map.date !== undefined && map.time === undefined) {
    // Keep both; the date-time column wins when it has a full date.
  }
  return map;
}

export function parseNumber(value) {
  if (value === undefined || value === null) return NaN;
  let s = String(value).trim();
  if (!s) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/[\s$€£¥₹]|USD|EUR|GBP|INR/gi, '');
  if (s.endsWith('-')) { neg = !neg; s = s.slice(0, -1); }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
  else if (s.startsWith('+')) s = s.slice(1);
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s) || /^\d+,\d{1,2}$/.test(s) && !/^\d{1,3},\d{3}$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }
  if (!/^\d*\.?\d+(e[+-]?\d+)?$/i.test(s)) return NaN;
  const n = Number(s);
  return neg ? -n : n;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');

function validDate(y, m, d) {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

// Reads a date in common broker layouts. order is 'mdy' or 'dmy' for
// slashed dates like 03/05/2024.
export function parseDate(value, order = 'mdy') {
  const s = String(value || '').trim();
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return validDate(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})(?:\D|$)/))) return validDate(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    const [a, b, y] = [+m[1], +m[2], +m[3]];
    if (a > 12) return validDate(y, b, a);
    if (b > 12) return validDate(y, a, b);
    return order === 'dmy' ? validDate(y, b, a) : validDate(y, a, b);
  }
  if ((m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[a-z]*[-\s,]+(\d{2,4})/))) {
    const mo = MONTHS[m[2].toLowerCase()]; if (mo) return validDate(+m[3], mo, +m[1]);
  }
  if ((m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/))) {
    const mo = MONTHS[m[1].toLowerCase()]; if (mo) return validDate(+m[3], mo, +m[2]);
  }
  return null;
}

// Reads a time of day, with optional seconds and AM/PM. Ignores any time zone.
export function parseTime(value) {
  const s = String(value || '');
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap]\.?m\.?)?/i);
  if (!m) return null;
  let h = +m[1];
  const ap = m[4] && m[4][0].toLowerCase();
  if (ap === 'p' && h < 12) h += 12;
  if (ap === 'a' && h === 12) h = 0;
  if (h > 23 || +m[2] > 59) return null;
  return `${pad(h)}:${m[2]}:${m[3] || '00'}`;
}

// Turns a buy/sell cell into +1 or -1, or 0 if it can't tell.
export function parseSide(value) {
  const s = norm(value);
  if (!s) return 0;
  if (/^(b|buy|bot|bought|long|bto|btc|buy to open|buy to close|buy to cover|cover|buytocover|buy open|buy close|purchase|you bought)\b/.test(s)) return 1;
  if (/^(s|sell|sld|sold|short|sto|stc|sell to open|sell to close|sell short|ss|sellshort|sell open|sell close|sale|you sold)\b/.test(s)) return -1;
  if (/\bbuy|bought\b/.test(s)) return 1;
  if (/\bsell|sold|short\b/.test(s)) return -1;
  return 0;
}

function cell(row, i) { return i === undefined ? '' : (row[i] ?? ''); }

// Reads fills from rows below the header. Returns the fills and the rows it
// skipped, each with a reason a person can act on.
export function readFills(rows, map, { order = 'mdy', multipliers = {} } = {}) {
  const fills = [], skipped = [];
  rows.forEach((row, n) => {
    const line = n + 1;
    if (row.every((c) => !String(c).trim())) return;
    const symbol = String(cell(row, map.symbol)).trim().toUpperCase();
    if (!symbol) { skipped.push({ line, reason: 'No symbol' }); return; }
    let qty = parseNumber(cell(row, map.qty));
    const price = Math.abs(parseNumber(cell(row, map.price)));
    if (!Number.isFinite(qty) || qty === 0) { skipped.push({ line, reason: 'No quantity' }); return; }
    if (!Number.isFinite(price) || price === 0) { skipped.push({ line, reason: 'No price' }); return; }
    let side = map.side !== undefined ? parseSide(cell(row, map.side)) : 0;
    if (!side) {
      if (map.side !== undefined && String(cell(row, map.side)).trim()) {
        skipped.push({ line, reason: `Not a buy or sell: "${String(cell(row, map.side)).trim()}"` }); return;
      }
      if (map.side === undefined || !String(cell(row, map.side)).trim()) side = qty < 0 ? -1 : 1;
    }
    qty = Math.abs(qty);
    let date = null, time = null;
    if (map.datetime !== undefined) {
      const raw = cell(row, map.datetime);
      date = parseDate(raw, order); time = parseTime(raw.replace(/^\S+/, ''));
      if (!time && date) time = parseTime(raw);
    }
    if (!date && map.date !== undefined) date = parseDate(cell(row, map.date), order);
    if (!time && map.time !== undefined) time = parseTime(cell(row, map.time));
    if (!time && map.date !== undefined) time = parseTime(String(cell(row, map.date)).replace(/^\S+/, ''));
    if (!date) { skipped.push({ line, reason: 'No date we could read' }); return; }
    let fees = 0;
    for (const k of ['fees', 'commission']) {
      const v = parseNumber(cell(row, map[k]));
      if (Number.isFinite(v)) fees += Math.abs(v);
    }
    const account = String(cell(row, map.account)).trim();
    fills.push({
      time: `${date}T${time || '00:00:00'}`,
      symbol, side, qty, price,
      fees: Math.round(fees * 1e6) / 1e6,
      multiplier: multipliers[symbol] || 1,
      ...(account ? { account } : {}),
    });
  });
  return { fills, skipped };
}

// The whole import in one step: rows in, fills out, using our best guess of
// the columns unless a mapping is given.
export function importRows(rows, opts = {}) {
  const h = findHeader(rows);
  const header = rows[h] || [];
  const map = opts.map || guessColumns(header);
  const missing = FIELDS.filter((f) => f.need && map[f.key] === undefined).map((f) => f.label);
  if (map.datetime === undefined && map.date === undefined) missing.push('Date');
  if (missing.length) return { header, map, missing, fills: [], skipped: [] };
  const { fills, skipped } = readFills(rows.slice(h + 1), map, opts);
  skipped.forEach((s) => { s.line += h + 1; });
  return { header, map, missing, fills, skipped };
}

const fillKey = (f) => [f.account || '', f.symbol, f.time, f.side, f.qty, f.price].join('|');

// Adds new fills to existing ones without doubling up when the same file, or
// an overlapping one, is imported twice. Identical fills are counted, so two
// real partial fills at the same second and price both survive.
export function mergeFills(existing, incoming) {
  const have = new Map();
  for (const f of existing) have.set(fillKey(f), (have.get(fillKey(f)) || 0) + 1);
  const seen = new Map();
  const added = [];
  let duplicates = 0;
  for (const f of incoming) {
    const k = fillKey(f);
    const n = (seen.get(k) || 0) + 1; seen.set(k, n);
    if (n <= (have.get(k) || 0)) duplicates++;
    else added.push(f);
  }
  const all = existing.concat(added).sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
  return { fills: all, added: added.length, duplicates };
}
