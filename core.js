// Modelo 347 file builder. No dependencies; runs in the browser and in Node. Nothing is sent anywhere.
(() => {
const LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';
function validNif(v) {
  if (/^\d{8}[A-Z]$/.test(v)) return v[8] === LETTERS[+v.slice(0, 8) % 23];
  if (/^[XYZ]\d{7}[A-Z]$/.test(v)) return v[8] === LETTERS[+('XYZ'.indexOf(v[0]) + v.slice(1, 8)) % 23];
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) {
    let s = 0;
    for (let i = 0; i < 7; i++) { const d = +v[i + 1]; s += i % 2 ? d : Math.floor(d * 2 / 10) + (d * 2) % 10; }
    const c = (10 - s % 10) % 10, letter = 'JABCDEFGHI'[c];
    if ('PQRSNW'.includes(v[0])) return v[8] === letter;
    if ('ABEH'.includes(v[0])) return v[8] === String(c);
    return v[8] === String(c) || v[8] === letter;
  }
  return false;
}
const nif = v => String(v ?? '').toUpperCase().replace(/[\s.\-]/g, '').replace(/^\d{1,7}(?=[A-Z]$)/, d => d.padStart(8, '0'));
// Upper case without accents, keeping Ñ and Ç; anything outside the file's character set becomes a space.
const text = v => String(v ?? '').toUpperCase().replace(/Ñ/g, '\u0001').replace(/Ç/g, '\u0002').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\u0001/g, 'Ñ').replace(/\u0002/g, 'Ç').replace(/[^A-Z0-9ÑÇ .,&'\-\/()ºª]/g, ' ').replace(/\s+/g, ' ').trim();
// Amount in cents, or null. Accepts 1.234,56 / 1234,56 / 1234.56 and spreadsheet numbers.
function cents(v) {
  if (typeof v === 'number') return Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? Math.round(v * 100) : null;
  let s = String(v ?? '').replace(/[\s€]/g, '');
  if (s === '') return 0;
  if (/^-?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^-?\d+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
const A = (v, n) => String(v ?? '').slice(0, n).padEnd(n);
const N = (v, n) => { const s = String(v); if (s.length > n) throw new Error('Number too large'); return s.padStart(n, '0'); };
const S = c => (c < 0 ? 'N' : ' ') + N(Math.abs(c), 15);
const PROVINCES = v => /^\d{2}$/.test(v) && +v >= 1 && +v <= 52;
const COLS = { nif: ['nif'], name: ['nombre', 'razon social'], prov: ['provincia'], key: ['clave'], t1: ['t1'], t2: ['t2'], t3: ['t3'], t4: ['t4'], cash: ['metalico'], rent: ['alquiler local'], rev: ['inversion sujeto pasivo'] };
const norm = h => String(h ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

function build(filer, rows) {
  const errors = [], warnings = [], head = (rows[0] || []).map(norm), col = {};
  const fail = () => ({ file: '', errors, warnings, count: 0, total: 0 });
  for (const [k, names] of Object.entries(COLS)) col[k] = head.findIndex(h => names.includes(h));
  const missing = Object.keys(COLS).filter(k => !['cash', 'rent', 'rev'].includes(k) && col[k] < 0).map(k => COLS[k][0]);
  if (missing.length) errors.push('Falta la columna: ' + missing.join(', '));
  head.forEach((h, i) => { if (h && !Object.values(col).includes(i) && rows.slice(1).some(r => String(r[i] ?? '').trim())) errors.push(`La columna "${rows[0][i]}" no está admitida. Quítela o presente la declaración por otra vía.`); });
  const me = nif(filer.nif);
  if (!validNif(me)) errors.push('El NIF del declarante no es válido.');
  if (!text(filer.name)) errors.push('Falta el nombre del declarante.');
  if (!/^\d{9}$/.test(filer.phone || '')) errors.push('El teléfono de contacto debe tener 9 cifras.');
  if (!text(filer.contact)) errors.push('Falta la persona de contacto.');
  if (!/^347\d{10}$/.test(filer.id || '')) errors.push('El número de declaración debe tener 13 cifras y empezar por 347.');
  if (!/^20\d\d$/.test(String(filer.year))) errors.push('El ejercicio no es válido.');
  if (errors.length) return fail();

  const parties = new Map();
  rows.slice(1).forEach((r, i) => {
    if (!r.some(c => String(c ?? '').trim())) return;
    const bad = m => errors.push(`Fila ${i + 2}: ${m}`);
    const id = nif(r[col.nif]), name = text(r[col.name]), key = String(r[col.key] ?? '').trim().toUpperCase();
    let prov = String(r[col.prov] ?? '').trim(); if (/^\d$/.test(prov)) prov = '0' + prov;
    if (!validNif(id)) bad(`el NIF "${id}" no es válido.`);
    if (!name) bad('falta el Nombre.');
    if (!PROVINCES(prov)) bad(`la Provincia "${prov}" debe ser un código de 01 a 52. No se admiten extranjeros.`);
    if (key !== 'A' && key !== 'B') bad(`la Clave "${key}" debe ser A (compras) o B (ventas). No se admiten otras.`);
    const amounts = ['t1', 't2', 't3', 't4', 'cash'].map(k => col[k] < 0 ? 0 : cents(r[col[k]]));
    amounts.forEach((a, j) => { if (a === null) bad(`"${r[col[['t1', 't2', 't3', 't4', 'cash'][j]]]}" no es un importe válido (máximo 2 decimales).`); });
    const [rent, rev] = ['rent', 'rev'].map(k => {
      const v = col[k] < 0 ? '' : String(r[col[k]] ?? '').trim().toUpperCase();
      if (v && v !== 'X') bad(`"${head[col[k]]}" debe estar vacío o ser X.`);
      return v === 'X';
    });
    if (rent && key === 'B') bad('el alquiler como arrendador exige los datos del inmueble, que esta herramienta no genera.');
    if (rev && key === 'B') bad('Inversión sujeto pasivo solo va con Clave A (usted es el destinatario).');
    if (!amounts.includes(null) && amounts[4] && key === 'A') bad('Metálico es efectivo cobrado por usted: solo va con Clave B.');
    if (amounts.includes(null)) return;
    const k = id + key + rent + rev, p = parties.get(k);
    if (!p) parties.set(k, { id, name, prov, key, rent, rev, q: amounts.slice(0, 4), cash: amounts[4] });
    else {
      if (p.prov !== prov) bad(`${id} tiene dos provincias distintas.`);
      amounts.slice(0, 4).forEach((a, j) => p.q[j] += a); p.cash += amounts[4];
      warnings.push(`La fila ${i + 2} se ha sumado a la anterior de ${id} (${key}).`);
    }
  });
  if (errors.length) return fail();

  // The 3,005.06 limit and the cash limit apply to the party and key as a whole, across its separate records.
  const groups = new Map();
  for (const p of parties.values()) {
    p.year = p.q.reduce((a, b) => a + b, 0);
    const k = p.id + p.key; groups.set(k, [...(groups.get(k) || []), p]);
  }
  const kept = [];
  for (const g of groups.values()) {
    const [first] = g;
    if (Math.abs(g.reduce((t, p) => t + p.year, 0)) <= 300506) { warnings.push(`${first.id} (${first.key}) queda fuera: el total del año no supera 3.005,06 €.`); continue; }
    const cash = g.reduce((t, p) => t + p.cash, 0);
    if (cash && cash <= 600000) warnings.push(`${first.id}: el metálico no supera 6.000 € y no se declara.`);
    g.forEach((p, i) => p.cash = i === 0 && cash > 600000 ? cash : 0);
    kept.push(...g);
  }
  const total = kept.reduce((t, p) => t + p.year, 0), year = String(filer.year);
  const header = '1347' + year + A(me, 9) + A(text(filer.name), 40) + 'T' + A(filer.phone, 9) + A(text(filer.contact), 40) + filer.id + '  ' + '0'.repeat(13)
    + N(kept.length, 9) + S(total) + N(0, 9) + S(0) + ' '.repeat(315);
  const detail = kept.map(p => '2347' + year + A(me, 9) + A(p.id, 9) + ' '.repeat(9) + A(p.name, 40) + 'D' + p.prov + '  ' + ' ' + p.key + S(p.year) + ' ' + (p.rent ? 'X' : ' ')
    + N(Math.max(p.cash, 0), 15) + S(0) + (p.cash > 0 ? year : '0000') + p.q.map(q => S(q) + S(0)).join('') + ' '.repeat(17) + ' ' + (p.rev ? 'X' : ' ') + ' ' + S(0) + '000000' + ' '.repeat(195));
  return { file: kept.length ? [header, ...detail].join('\r\n') + '\r\n' : '', errors, warnings, count: kept.length, total };
}

// A trial file: the first records only, with the filer record's count and totals recalculated to match.
function sample(file, n = 3) {
  const [head, ...all] = file.split('\r\n').filter(Boolean), d = all.slice(0, n);
  const total = d.reduce((t, l) => t + (l[82] === 'N' ? -1 : 1) * Number(l.slice(83, 98)), 0);
  return [head.slice(0, 135) + N(d.length, 9) + S(total) + head.slice(160), ...d].join('\r\n') + '\r\n';
}

const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);

function csv(s) {
  s = s.replace(/^\uFEFF/, '');
  const first = s.split('\n')[0], sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"' && s[i + 1] === '"') { cell += c; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || rows.at(-1).length) rows.at(-1).push(cell); else rows.pop();
  return rows;
}

// First sheet of an .xlsx file.
async function xlsx(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength), files = {};
  let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('No es un fichero .xlsx.');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), l = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n));
    const start = l + 30 + v.getUint16(l + 26, true) + v.getUint16(l + 28, true);
    files[name] = { method, data: b.subarray(start, start + size) };
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const read = async name => {
    const f = files[name]; if (!f) return '';
    return new Response(f.method ? new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([f.data])).text();
  };
  const un = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
  const texts = s => un([...s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m => m[1]).join(''));
  const shared = [...(await read('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const sheet = await read(Object.keys(files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0]);
  const rows = [];
  for (const m of sheet.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const [, letters, row, attrs, inner = ''] = m, col = [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
    const type = attrs.match(/\bt="(\w+)"/)?.[1], val = inner.match(/<v>([^<]*)<\/v>/)?.[1];
    (rows[row - 1] ||= [])[col] = type === 's' ? shared[+val] : type === 'inlineStr' ? texts(inner) : type === 'str' ? un(val ?? '') : val === undefined ? '' : Number(val);
  }
  const width = Math.max(0, ...rows.filter(Boolean).map(r => r.length));
  return Array.from(rows, r => Array.from({ length: width }, (_, i) => r?.[i] ?? ''));
}
globalThis.M347 = { build, sample, bytes, csv, xlsx, validNif, cents };
})();
