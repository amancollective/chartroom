import { parseCSV } from './lib/csv.js';
import { FIELDS, findHeader, guessColumns, importRows, mergeFills } from './lib/importer.js';
import { buildTrades } from './lib/trades.js';
import { summary, equityCurve, breakdown, daily, filterTrades, rMultiple, GROUPS, BREAKEVEN } from './lib/stats.js';
import { equityChart, barChart, esc } from './lib/chart.js';
import * as fmt from './lib/format.js';
import * as store from './lib/store.js';
import { demoJournal } from './lib/demo.js';

// Like replaceChildren, but skips null and false, which replaceChildren would show as text.
const fillIn = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

let journal = store.load(localStorage);
let trades = [];
let filters = {};
let view = 'review';
let groupBy = 'tag';
let calMonth = null;

function commit(next, { rebuild = true } = {}) {
  journal = next;
  try { store.save(localStorage, journal); } catch {
    toastBackup('This browser’s storage is full. Save a backup, then remove some old trades.');
  }
  if (rebuild) trades = buildTrades(journal.fills);
  render();
}

const cur = () => journal.settings.currency;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fresh = (next) => { filters = {}; calMonth = null; commit(next); };
const resultClass = (n) => (n > BREAKEVEN ? 'up' : n < -BREAKEVEN ? 'down' : '');

// ---------- Navigation ----------

function show(name) {
  view = name;
  for (const b of $$('.tabs button')) {
    if (b.dataset.view === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  for (const s of $$('.view')) s.hidden = s.id !== `view-${name}`;
  render();
  if (location.hash.slice(1) !== name) history.replaceState(null, '', `#${name}`);
}

$$('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
$$('[data-go]').forEach((b) => b.addEventListener('click', () => show(b.dataset.go)));

// ---------- Filters ----------

function renderFilters() {
  const symbols = [...new Set(trades.map((t) => t.symbol))].sort();
  const tags = store.allTags(journal);
  for (const form of $$('[data-filters]')) {
    fillIn(form, 
      h('label', {}, 'From', h('input', { type: 'date', name: 'from', value: filters.from || '' })),
      h('label', {}, 'To', h('input', { type: 'date', name: 'to', value: filters.to || '' })),
      h('label', {}, 'Symbol', h('select', { name: 'symbol' }, h('option', { value: '' }, 'All'),
        symbols.map((s) => h('option', { value: s, selected: filters.symbol === s }, s)))),
      h('label', {}, 'Tag', h('select', { name: 'tag' }, h('option', { value: '' }, 'All'),
        tags.map((s) => h('option', { value: s, selected: filters.tag === s }, s)),
        h('option', { value: '__none', selected: filters.tag === '__none' }, 'No tag'))),
      h('label', {}, 'Side', h('select', { name: 'side' }, h('option', { value: '' }, 'Both'),
        h('option', { value: 'long', selected: filters.side === 'long' }, 'Long'),
        h('option', { value: 'short', selected: filters.side === 'short' }, 'Short'))),
      h('label', {}, 'Result', h('select', { name: 'result' }, h('option', { value: '' }, 'All'),
        h('option', { value: 'win', selected: filters.result === 'win' }, 'Winners'),
        h('option', { value: 'loss', selected: filters.result === 'loss' }, 'Losers'),
        h('option', { value: 'open', selected: filters.result === 'open' }, 'Still open'))),
      Object.values(filters).some(Boolean) ? h('button', { type: 'button', class: 'link', onclick: () => { filters = {}; render(); } }, 'Clear filters') : null,
    );
    form.onchange = (e) => { filters = { ...filters, [e.target.name]: e.target.value }; render(); };
    form.onsubmit = (e) => e.preventDefault();
  }
}

const filtered = () => filterTrades(trades, filters, journal.notes);

// ---------- Review ----------

function tile(k, v, cls = '', s = '') {
  return h('div', { class: 'tile' }, h('p', { class: 'k' }, k), h('p', { class: `v ${cls}` }, v), s ? h('p', { class: 's' }, s) : null);
}

function renderReview() {
  const empty = !journal.fills.length;
  $('#review-empty').hidden = !empty;
  $('#review-body').hidden = empty;
  if (empty) return;
  const list = filtered();
  const s = summary(list, journal.notes);
  const c = cur();
  fillIn($('#tiles'), 
    tile('Net result', fmt.money(s.net, c), resultClass(s.net), `after ${fmt.money(s.fees, c, { sign: false })} fees`),
    tile('Trades', String(s.trades), '', `${s.wins} won · ${s.losses} lost${s.breakeven ? ` · ${s.breakeven} even` : ''}`),
    tile('Win rate', s.trades ? fmt.percent(s.winRate) : '—'),
    tile('Profit factor', s.trades ? fmt.ratio(s.profitFactor) : '—', '', 'won ÷ lost'),
    tile('Average per trade', fmt.money(s.expectancy, c), resultClass(s.expectancy)),
    tile('Average win / loss', `${fmt.money(s.avgWin, c)} / ${fmt.money(s.avgLoss, c)}`, '', s.payoff ? `wins are ${s.payoff.toFixed(1)}× losses` : ''),
    tile('Biggest drop', fmt.money(s.maxDrawdown, c), s.maxDrawdown < 0 ? 'down' : '', 'from a high point'),
    tile('Streaks', `${s.longestWinStreak} W · ${s.longestLossStreak} L`, '', 'longest in a row'),
    tile('Time held', `${fmt.duration(s.avgHoldWin)} / ${fmt.duration(s.avgHoldLoss)}`, '', 'winners / losers'),
    s.withRisk ? tile('Average R', `${s.avgR >= 0 ? '+' : '−'}${Math.abs(s.avgR).toFixed(2)}R`, resultClass(s.avgR), `${s.withRisk} trades with risk noted`) : null,
  );
  $('#equity').innerHTML = equityChart(equityCurve(list), { currency: c });

  const sel = $('#group-by');
  if (!sel.options.length) {
    for (const [k, g] of Object.entries(GROUPS)) sel.append(h('option', { value: k }, g.label));
    sel.onchange = () => { groupBy = sel.value; renderReview(); };
  }
  sel.value = groupBy;
  const rows = breakdown(list, groupBy, journal.notes);
  $('#bars').innerHTML = barChart(rows.slice(0, 24), { currency: c });
  fillIn($('#group-table'), 
    h('thead', {}, h('tr', {}, h('th', {}, GROUPS[groupBy].label), h('th', { class: 'num' }, 'Trades'), h('th', { class: 'num' }, 'Win rate'),
      h('th', { class: 'num' }, 'Per trade'), h('th', { class: 'num' }, 'Profit factor'), h('th', { class: 'num' }, 'Net'))),
    h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.key), h('td', { class: 'num' }, String(r.trades)), h('td', { class: 'num' }, fmt.percent(r.winRate)),
      h('td', { class: `num ${resultClass(r.expectancy)}` }, fmt.money(r.expectancy, c)), h('td', { class: 'num' }, fmt.ratio(r.profitFactor)),
      h('td', { class: `num ${resultClass(r.net)}` }, fmt.money(r.net, c))))),
  );
  renderCalendar(list);
}

function renderCalendar(list) {
  const days = daily(list);
  const keys = Object.keys(days).sort();
  if (!calMonth || !keys.some((k) => k.startsWith(calMonth))) calMonth = (keys[keys.length - 1] || new Date().toISOString()).slice(0, 7);
  const [y, m] = calMonth.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // weeks start on Monday
  const monthNet = keys.filter((k) => k.startsWith(calMonth)).reduce((s, k) => s + days[k].net, 0);
  $('#cal-title').textContent = `${fmt.monthName(calMonth)}: ${fmt.money(Math.round(monthNet * 100) / 100, cur())}`;
  const cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('div', { class: 'dow' }, d));
  for (let i = 0; i < offset; i++) cells.push(h('div', { class: 'day blank', 'aria-hidden': 'true' }));
  for (let d = 1; d <= daysIn; d++) {
    const key = `${calMonth}-${String(d).padStart(2, '0')}`;
    const v = days[key];
    cells.push(h('div', { class: `day ${v ? (v.net > BREAKEVEN ? 'win' : v.net < -BREAKEVEN ? 'loss' : '') : ''}` },
      h('span', { class: 'n' }, String(d)),
      v ? h('span', { class: `p ${resultClass(v.net)}`, title: `${v.trades} trade${v.trades === 1 ? '' : 's'}` }, fmt.money(v.net, cur()).replace(/\.\d\d$/, '')) : null));
  }
  fillIn($('#calendar'), ...cells);
  const step = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); calMonth = d.toISOString().slice(0, 7); renderCalendar(list); };
  $('#cal-prev').onclick = () => step(-1);
  $('#cal-next').onclick = () => step(1);
}

// ---------- Trades ----------

function renderTrades() {
  const list = filtered().slice().reverse();
  const c = cur();
  $('#trade-count').textContent = journal.fills.length
    ? `${list.length} trade${list.length === 1 ? '' : 's'}. Select one to add tags, a note or the amount you risked.`
    : 'No trades yet. Import a file to get started.';
  const shown = list.slice(0, 1000);
  fillIn($('#trade-table'), 
    h('thead', {}, h('tr', {}, ['Opened', 'Symbol', 'Side', 'Qty', 'Entry', 'Exit', 'Held', 'Net', 'R', 'Tags'].map((t, i) => h('th', { class: [3, 4, 5, 7, 8].includes(i) ? 'num' : '' }, t)))),
    h('tbody', {}, shown.map((t) => {
      const r = rMultiple(t, journal.notes);
      const n = journal.notes[t.id] || {};
      const row = h('tr', { tabindex: '0', 'aria-label': `${t.symbol} ${t.side} opened ${fmt.dateTime(t.entryTime)}` },
        h('td', {}, fmt.dateTime(t.entryTime)),
        h('td', {}, t.symbol),
        h('td', {}, h('span', { class: `pill ${t.open ? 'open' : t.side}` }, t.open ? `Open ${t.side}` : t.side === 'long' ? 'Long' : 'Short')),
        h('td', { class: 'num' }, fmt.qty(t.qty)),
        h('td', { class: 'num' }, fmt.price(t.entryPrice)),
        h('td', { class: 'num' }, fmt.price(t.exitPrice)),
        h('td', {}, fmt.duration(t.holdSeconds)),
        h('td', { class: `num ${resultClass(t.net)}` }, fmt.money(t.net, c)),
        h('td', { class: 'num' }, r === null ? '' : `${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}R`),
        h('td', {}, (n.tags || []).map((g) => h('span', { class: 'chip' }, g)), n.note ? h('span', { class: 'chip', title: 'Has a note' }, '✎') : null));
      row.addEventListener('click', () => openTrade(t));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTrade(t); } });
      return row;
    })),
  );
  if (list.length > shown.length) $('#trade-count').textContent += ` Showing the latest 1,000; narrow the dates to see older ones.`;
}

function openTrade(t) {
  const c = cur();
  const dlg = $('#trade-dialog');
  const note = journal.notes[t.id] || {};
  $('#td-title').textContent = `${t.symbol} ${t.side}, ${fmt.date(t.entryTime)}`;
  const saved = h('p', { class: 'saved', role: 'status', 'aria-live': 'polite' });
  const save = (patch) => {
    commit(store.setNote(journal, t.id, patch), { rebuild: false });
    saved.textContent = 'Saved';
    setTimeout(() => { saved.textContent = ''; }, 1500);
  };
  const tagInput = h('input', { list: 'tag-list', value: (note.tags || []).join(', '), placeholder: 'Breakout, A+ setup' });
  tagInput.addEventListener('change', () => save({ tags: tagInput.value.split(',').map((s) => s.trim()).filter(Boolean) }));
  const risk = h('input', { type: 'number', min: '0', step: 'any', value: note.risk || '', placeholder: '100' });
  risk.addEventListener('change', () => save({ risk: Number(risk.value) || null }));
  const text = h('textarea', { placeholder: 'Why you took it, how you managed it, what you’d do again.' }, note.note || '');
  text.addEventListener('change', () => save({ note: text.value }));
  const r = rMultiple(t, journal.notes);
  fillIn($('#td-body'), 
    h('dl', { class: 'facts' },
      [['Result', t.open ? 'Still open' : fmt.money(t.net, c)], ['Gross', fmt.money(t.gross, c)], ['Fees', fmt.money(t.fees, c, { sign: false })],
        ['Quantity', fmt.qty(t.qty)], ['Entry', fmt.price(t.entryPrice)], ['Exit', fmt.price(t.exitPrice)],
        ['Opened', fmt.dateTime(t.entryTime)], ['Closed', t.exitTime ? fmt.dateTime(t.exitTime) : '—'], ['Held', fmt.duration(t.holdSeconds)],
        ...(r !== null ? [['R multiple', `${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(2)}R`]] : []),
        ...(t.multiplier !== 1 ? [['Multiplier', String(t.multiplier)]] : []),
        ...(t.account ? [['Account', t.account]] : [])]
        .map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    h('label', {}, 'Tags, separated by commas', tagInput),
    h('datalist', { id: 'tag-list' }, store.allTags(journal).map((g) => h('option', { value: g }))),
    h('label', {}, `Amount you risked (${c}), for R multiples`, risk),
    h('label', {}, 'Note', text),
    saved,
    h('details', {}, h('summary', {}, `${t.fills.length} fills`),
      h('table', { class: 'table' }, h('tbody', {}, t.fills.map((f) => h('tr', {},
        h('td', {}, fmt.dateTime(f.time)), h('td', {}, f.side > 0 ? 'Buy' : 'Sell'), h('td', { class: 'num' }, fmt.qty(f.qty)),
        h('td', { class: 'num' }, fmt.price(f.price)), h('td', { class: 'num' }, fmt.money(f.fees, c, { sign: false }))))))),
  );
  dlg.onclose = () => render();
  dlg.showModal();
}
$('#td-close').addEventListener('click', () => $('#trade-dialog').close());

// ---------- Import ----------

let pending = null;

async function readFiles(files) {
  const file = files[0];
  if (!file) return;
  const text = await file.text();
  const rows = parseCSV(text);
  fillIn($('#import-result'));
  if (rows.length < 2) {
    fillIn($('#import-result'), h('p', { class: 'note bad' }, `${file.name} doesn’t look like a CSV file with trades in it. Download your trade history as CSV and try again.`));
    return;
  }
  const headerRow = findHeader(rows);
  pending = { name: file.name, rows, headerRow, map: guessColumns(rows[headerRow]), order: journal.settings.order };
  renderMapper();
}

function renderMapper() {
  const box = $('#mapper');
  if (!pending) { box.hidden = true; return; }
  const { rows, headerRow, map } = pending;
  const header = rows[headerRow];
  const result = importRows(rows, { map, order: pending.order, multipliers: journal.settings.multipliers });
  const field = (f) => h('label', {}, `${f.label}${f.need ? '' : ' (optional)'}`,
    h('select', { 'data-key': f.key },
      h('option', { value: '' }, 'Not in this file'),
      header.map((col, i) => h('option', { value: String(i), selected: map[f.key] === i }, col || `Column ${i + 1}`))));
  const preview = result.fills.slice(0, 5);
  const btn = h('button', { type: 'button', class: 'btn', disabled: !result.fills.length }, result.fills.length ? `Import ${result.fills.length} fills` : 'Import');
  btn.addEventListener('click', () => doImport(result.fills));
  box.hidden = false;
  fillIn(box, h('div', { class: 'card mapper' },
    h('h2', {}, `Check the columns in ${pending.name}`),
    h('p', { class: 'muted' }, 'Chartroom picked these by their names. Change any that are wrong; the preview below updates as you go.'),
    h('div', { class: 'grid' }, FIELDS.map(field),
      h('label', {}, 'Dates like 03/05 mean', h('select', { id: 'map-order' },
        h('option', { value: 'mdy', selected: pending.order === 'mdy' }, 'March 5'), h('option', { value: 'dmy', selected: pending.order === 'dmy' }, '3 May')))),
    result.missing.length ? h('p', { class: 'note warn' }, `Choose the column for: ${result.missing.join(', ')}.`) : null,
    preview.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, ['Time', 'Symbol', 'Side', 'Qty', 'Price', 'Fees'].map((t) => h('th', {}, t)))),
      h('tbody', {}, preview.map((f) => h('tr', {}, h('td', {}, fmt.dateTime(f.time)), h('td', {}, f.symbol), h('td', {}, f.side > 0 ? 'Buy' : 'Sell'),
        h('td', { class: 'num' }, fmt.qty(f.qty)), h('td', { class: 'num' }, fmt.price(f.price)), h('td', { class: 'num' }, fmt.money(f.fees, cur(), { sign: false }))))))) : null,
    result.skipped.length ? h('p', { class: 'note warn' }, `${result.skipped.length} row${result.skipped.length === 1 ? '' : 's'} will be skipped: `,
      summarizeSkipped(result.skipped)) : null,
    h('div', { class: 'row' }, btn, h('button', { type: 'button', class: 'btn ghost', onclick: () => { pending = null; renderMapper(); } }, 'Cancel')),
  ));
  box.onchange = (e) => {
    if (e.target.id === 'map-order') pending.order = e.target.value;
    else if (e.target.dataset.key) {
      const k = e.target.dataset.key;
      if (e.target.value === '') delete pending.map[k]; else pending.map[k] = Number(e.target.value);
    }
    renderMapper();
  };
}

function summarizeSkipped(list) {
  const by = new Map();
  for (const s of list) { if (!by.has(s.reason)) by.set(s.reason, []); by.get(s.reason).push(s.line); }
  return [...by].map(([reason, lines]) => `${reason} (line${lines.length === 1 ? '' : 's'} ${lines.slice(0, 5).join(', ')}${lines.length > 5 ? ' and more' : ''})`).join('; ') + '.';
}

function doImport(fills) {
  const base = journal.demo ? store.emptyJournal() : journal;
  if (journal.demo) base.settings = { ...journal.settings };
  const { fills: all, added, duplicates } = mergeFills(base.fills, fills);
  const next = { ...base, fills: all, demo: undefined, settings: { ...base.settings, order: pending.order }, imports: [...base.imports, { name: pending.name, at: new Date().toISOString(), added }] };
  delete next.demo;
  const name = pending.name;
  pending = null;
  fresh(next);
  const t = buildTrades(all);
  fillIn($('#import-result'), h('p', { class: 'note' },
    `Added ${added} fill${added === 1 ? '' : 's'} from ${name}`, duplicates ? `, skipping ${duplicates} already in your journal` : '',
    `. You now have ${plural(t.filter((x) => !x.open).length, 'closed trade')}`, t.some((x) => x.open) ? ` and ${t.filter((x) => x.open).length} still open` : '', '. ',
    h('button', { type: 'button', class: 'link', onclick: () => show('review') }, 'See your review')));
}

const drop = $('#drop');
$('#choose').addEventListener('click', (e) => { e.stopPropagation(); $('#pick').click(); });
drop.addEventListener('click', () => $('#pick').click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pick').click(); } });
$('#pick').addEventListener('change', (e) => { readFiles(e.target.files); e.target.value = ''; });
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); readFiles(e.dataTransfer.files); });

// ---------- Settings ----------

function toastBackup(msg) { $('#backup-status').textContent = msg; }

function renderSettings() {
  $('#set-currency').value = journal.settings.currency;
  $('#set-order').value = journal.settings.order;
  const m = journal.settings.multipliers;
  fillIn($('#mults'), ...(Object.keys(m).length ? Object.entries(m).map(([s, v]) => h('li', {}, h('strong', {}, s), `× ${v}`,
    h('button', { type: 'button', class: 'link', onclick: () => commit(store.setMultiplier(journal, s, 1)) }, `Remove ${s}`)))
    : [h('li', { class: 'muted' }, 'None yet. Shares and crypto don’t need one.')]));
  fillIn($('#imports'), ...(journal.imports.length ? journal.imports.slice().reverse().map((i) => h('li', {},
    h('span', {}, i.name), h('span', { class: 'muted' }, `${i.added} fills${i.at ? `, ${fmt.date(i.at)}` : ''}`)))
    : [h('li', { class: 'muted' }, 'Nothing imported yet.')]));
}

$('#set-currency').addEventListener('change', (e) => commit({ ...journal, settings: { ...journal.settings, currency: e.target.value.trim() || '$' } }, { rebuild: false }));
$('#set-order').addEventListener('change', (e) => commit({ ...journal, settings: { ...journal.settings, order: e.target.value } }, { rebuild: false }));
$('#mult-form').addEventListener('submit', (e) => {
  e.preventDefault();
  commit(store.setMultiplier(journal, $('#mult-sym').value.trim(), $('#mult-val').value));
  $('#mult-sym').value = ''; $('#mult-val').value = '';
});
$('#backup').addEventListener('click', () => {
  const blob = new Blob([store.toBackup(journal)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `chartroom-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toastBackup('Backup saved to your downloads.');
});
$('#restore-btn').addEventListener('click', () => $('#restore').click());
$('#restore').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const next = store.fromBackup(await f.text());
    fresh(next);
    toastBackup(`Restored ${next.fills.length} fills and ${Object.keys(next.notes).length} notes from ${f.name}.`);
  } catch (err) { toastBackup(err.message); }
});
$('#wipe').addEventListener('click', () => { $('#wipe').hidden = true; $('#wipe-confirm').hidden = false; });
$('#wipe-no').addEventListener('click', () => { $('#wipe').hidden = false; $('#wipe-confirm').hidden = true; });
$('#wipe-yes').addEventListener('click', () => {
  store.clear(localStorage);
  $('#wipe').hidden = false; $('#wipe-confirm').hidden = true;
  fresh(store.emptyJournal());
  toastBackup('Your journal is empty.');
});

$('#load-demo').addEventListener('click', () => fresh(store.validate(demoJournal())));
$('#clear-demo').addEventListener('click', () => fresh(store.emptyJournal()));

// ---------- Render ----------

function render() {
  $('#demo-banner').hidden = !journal.demo;
  renderFilters();
  if (view === 'review') renderReview();
  if (view === 'trades') renderTrades();
  if (view === 'import') renderMapper();
  if (view === 'settings') renderSettings();
}

trades = buildTrades(journal.fills);
window.addEventListener('storage', (e) => { if (e.key === 'chartroom.journal') { journal = store.load(localStorage); trades = buildTrades(journal.fills); render(); } });
const start = location.hash.slice(1);
show(['review', 'trades', 'import', 'settings'].includes(start) ? start : 'review');
