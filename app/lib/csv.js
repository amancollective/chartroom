// Reads CSV text into rows of cells. Handles quotes, doubled quotes,
// line breaks inside quotes, a byte order mark, and comma, semicolon,
// tab or pipe separators.

const SEPARATORS = [',', ';', '\t', '|'];

export function detectSeparator(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let best = ',', bestScore = -1;
  for (const sep of SEPARATORS) {
    const counts = lines.map((l) => splitLine(l, sep).length);
    if (!counts.length || counts[0] < 2) continue;
    const same = counts.filter((c) => c === counts[0]).length;
    const score = same * 100 + counts[0];
    if (score > bestScore) { best = sep; bestScore = score; }
  }
  return best;
}

function splitLine(line, sep) {
  // Rough split that respects quotes, for detection only.
  const out = []; let cur = '', q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === sep && !q) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parseCSV(text, sep) {
  text = String(text).replace(/^\uFEFF/, '');
  sep = sep || detectSeparator(text);
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { q = true; cell = ''; }
    else if (ch === sep) { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}
