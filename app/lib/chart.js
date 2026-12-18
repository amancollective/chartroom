// Draws charts as SVG text. No libraries: the shapes are simple and this
// keeps the app small and private.

import { money, date } from './format.js';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const fx = (n) => Math.round(n * 10) / 10;

// Rounds a range out to tidy tick values.
export function ticks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v / step) * step);
  return out;
}

// The equity curve: the running total after each trade, green above zero and
// red below.
export function equityChart(points, { width = 720, height = 260, currency = '$' } = {}) {
  const left = 72, right = 12, top = 12, bottom = 30;
  const w = width - left - right, h = height - top - bottom;
  if (!points.length) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="No closed trades yet"></svg>`;
  const vals = [0, ...points.map((p) => p.value)];
  const t = ticks(Math.min(...vals), Math.max(...vals));
  const lo = t[0], hi = t[t.length - 1];
  const x = (i) => left + (points.length === 1 ? w : (i / points.length) * w);
  const y = (v) => top + h - ((v - lo) / (hi - lo)) * h;
  const pts = [[x(0), y(0)], ...points.map((p, i) => [x(i + 1), y(p.value)])];
  const line = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${fx(a)} ${fx(b)}`).join('');
  const zero = fx(y(0));
  const area = `${line}L${fx(pts[pts.length - 1][0])} ${zero}L${fx(pts[0][0])} ${zero}Z`;
  const last = points[points.length - 1];
  const grid = t.map((v) => `<line x1="${left}" x2="${left + w}" y1="${fx(y(v))}" y2="${fx(y(v))}" class="grid${v === 0 ? ' zero' : ''}"/><text x="${left - 8}" y="${fx(y(v)) + 4}" class="axis" text-anchor="end">${esc(money(v, currency, { sign: false }).replace(/\.00$/, ''))}</text>`).join('');
  const label = `Equity curve: ${points.length} trades from ${date(points[0].time)} to ${date(last.time)}, ending at ${money(last.value, currency)}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" class="chart">
<defs><clipPath id="eq-up"><rect x="0" y="0" width="${width}" height="${zero}"/></clipPath><clipPath id="eq-down"><rect x="0" y="${zero}" width="${width}" height="${height}"/></clipPath></defs>
${grid}
<path d="${area}" class="area up" clip-path="url(#eq-up)"/><path d="${area}" class="area down" clip-path="url(#eq-down)"/>
<path d="${line}" class="line up" clip-path="url(#eq-up)"/><path d="${line}" class="line down" clip-path="url(#eq-down)"/>
<text x="${left}" y="${height - 8}" class="axis">${esc(date(points[0].time))}</text>
<text x="${left + w}" y="${height - 8}" class="axis" text-anchor="end">${esc(date(last.time))}</text>
</svg>`;
}

// Horizontal bars around a zero line, one for each group.
export function barChart(rows, { width = 720, currency = '$', value = 'net' } = {}) {
  const rowH = 30, labelW = 150, valueW = 110, pad = 8;
  const height = rows.length * rowH + pad * 2;
  if (!rows.length) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 40" role="img" aria-label="Nothing to show"></svg>`;
  const max = Math.max(...rows.map((r) => Math.abs(r[value])), 0.01);
  const anyNeg = rows.some((r) => r[value] < 0), anyPos = rows.some((r) => r[value] > 0);
  const plotL = labelW, plotW = width - labelW - valueW;
  const zeroX = anyNeg && anyPos ? plotL + plotW / 2 : anyNeg ? plotL + plotW : plotL;
  const scale = (anyNeg && anyPos ? plotW / 2 : plotW) / max;
  const bars = rows.map((r, i) => {
    const v = r[value];
    const y = pad + i * rowH;
    const len = Math.max(Math.abs(v) * scale, v ? 2 : 0);
    const x0 = v < 0 ? zeroX - len : zeroX;
    return `<g><text x="${labelW - 10}" y="${y + 19}" class="label" text-anchor="end">${esc(r.key)}</text>`
      + `<rect x="${fx(x0)}" y="${y + 6}" width="${fx(len)}" height="${rowH - 12}" rx="3" class="${v < 0 ? 'down' : 'up'}"/>`
      + `<text x="${width - 4}" y="${y + 19}" class="value" text-anchor="end">${esc(money(v, currency))}</text></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Net result by group" class="chart bars">
<line x1="${fx(zeroX)}" x2="${fx(zeroX)}" y1="${pad / 2}" y2="${height - pad / 2}" class="grid zero"/>${bars}</svg>`;
}
