// The journal: fills, and your notes on each trade (tags, a note, and the
// amount you risked). It lives in this browser's storage, and can be saved to
// a backup file and restored from one.

export const VERSION = 1;
const KEY = 'chartroom.journal';

export function emptyJournal() {
  return { version: VERSION, fills: [], notes: {}, settings: { currency: '$', order: 'mdy', multipliers: {} }, imports: [] };
}

function cleanNote(n) {
  const out = {};
  if (typeof n?.note === 'string' && n.note.trim()) out.note = n.note.slice(0, 20000);
  if (Array.isArray(n?.tags)) {
    const tags = [...new Set(n.tags.map((t) => String(t).trim().slice(0, 40)).filter(Boolean))];
    if (tags.length) out.tags = tags;
  }
  const risk = Number(n?.risk);
  if (Number.isFinite(risk) && risk > 0) out.risk = risk;
  return out;
}

const isFill = (f) => f && typeof f.symbol === 'string' && typeof f.time === 'string'
  && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(f.time)
  && (f.side === 1 || f.side === -1) && f.qty > 0 && f.price > 0;

// Checks a journal read from storage or a backup file, keeping what is valid.
export function validate(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.fills)) throw new Error('This isn’t a Chartroom backup file.');
  if (data.version > VERSION) throw new Error('This backup is from a newer Chartroom. Update Chartroom and try again.');
  const j = emptyJournal();
  j.fills = data.fills.filter(isFill).map((f) => ({
    time: f.time, symbol: f.symbol.toUpperCase().slice(0, 40), side: f.side, qty: Number(f.qty), price: Number(f.price),
    fees: Number(f.fees) >= 0 ? Number(f.fees) : 0, multiplier: Number(f.multiplier) > 0 ? Number(f.multiplier) : 1,
    ...(f.account ? { account: String(f.account).slice(0, 60) } : {}),
  }));
  for (const [id, n] of Object.entries(data.notes || {})) {
    const c = cleanNote(n); if (Object.keys(c).length) j.notes[String(id)] = c;
  }
  const s = data.settings || {};
  if (typeof s.currency === 'string') j.settings.currency = s.currency.slice(0, 4);
  if (s.order === 'dmy' || s.order === 'mdy') j.settings.order = s.order;
  for (const [sym, m] of Object.entries(s.multipliers || {})) if (Number(m) > 0) j.settings.multipliers[sym.toUpperCase()] = Number(m);
  if (data.demo === true) j.demo = true;
  if (Array.isArray(data.imports)) j.imports = data.imports.slice(-200).map((i) => ({ name: String(i.name || '').slice(0, 200), at: String(i.at || ''), added: Number(i.added) || 0 }));
  return j;
}

export function setNote(journal, id, patch) {
  const next = cleanNote({ ...journal.notes[id], ...patch });
  const notes = { ...journal.notes };
  if (Object.keys(next).length) notes[id] = next; else delete notes[id];
  return { ...journal, notes };
}

export function allTags(journal) {
  const s = new Set();
  for (const n of Object.values(journal.notes)) for (const t of n.tags || []) s.add(t);
  return [...s].sort((a, b) => a.localeCompare(b));
}

// Applies contract sizes to fills, for futures and options.
export function setMultiplier(journal, symbol, value) {
  const sym = symbol.toUpperCase();
  const m = Number(value) > 0 ? Number(value) : 1;
  const multipliers = { ...journal.settings.multipliers };
  if (m === 1) delete multipliers[sym]; else multipliers[sym] = m;
  return {
    ...journal,
    settings: { ...journal.settings, multipliers },
    fills: journal.fills.map((f) => (f.symbol === sym ? { ...f, multiplier: m } : f)),
  };
}

export function toBackup(journal) {
  return JSON.stringify({ app: 'chartroom', ...journal, savedAt: new Date().toISOString() }, null, 1);
}

export function fromBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('This isn’t a Chartroom backup file.'); }
  return validate(data);
}

export function load(storage) {
  try {
    const raw = storage.getItem(KEY);
    return raw ? validate(JSON.parse(raw)) : emptyJournal();
  } catch { return emptyJournal(); }
}

export function save(storage, journal) {
  storage.setItem(KEY, JSON.stringify(journal));
}

export function clear(storage) { storage.removeItem(KEY); }
