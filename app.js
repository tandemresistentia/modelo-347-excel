const $ = s => document.querySelector(s);
$('#ok').addEventListener('change', e => { $('#go').disabled = !e.target.checked; });
$('#go').disabled = !$('#ok').checked;
let urls = [];
$('#f').addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.target, out = $('#out'), file = form.elements.file.files[0];
  out.textContent = '';
  if (!$('#ok').checked) return;
  const say = (tag, t, cls) => { const e = document.createElement(tag); e.textContent = t; if (cls) e.className = cls; out.append(e); return e; };
  try {
    const buf = await file.arrayBuffer();
    let rows;
    if (/\.xlsx$/i.test(file.name)) rows = await M347.xlsx(buf);
    else { let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('windows-1252').decode(buf); } rows = M347.csv(s); }
    const filer = Object.fromEntries(['nif', 'name', 'year', 'phone', 'contact', 'id'].map(n => [n, form.elements[n].value.trim()]));
    filer.nif = filer.nif.toUpperCase().replace(/[\s.\-]/g, '');
    const r = M347.build(filer, rows);
    const list = say('ul', '');
    for (const [items, cls, label] of [[r.errors, 'e', 'Error: '], [r.warnings, 'w', 'Aviso: ']]) for (const m of items) { const li = document.createElement('li'); li.className = cls; li.textContent = label + m; list.append(li); }
    if (!r.file) { say('p', r.errors.length ? 'No se ha creado el fichero.' : 'Nadie supera 3.005,06 €: no hay nada que declarar.'); return; }
    say('p', `${r.count} registros. Importe total: ${(r.total / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })}. Compárelo con su contabilidad.`);
    urls.forEach(URL.revokeObjectURL); urls = [];
    const link = (label, name, content) => {
      const a = say('a', label); a.download = name;
      urls.push(a.href = URL.createObjectURL(new Blob([M347.bytes(content)], { type: 'application/octet-stream' })));
    };
    say('h3', 'Compruébelo en la Agencia Tributaria');
    say('p', 'El fichero de prueba lleva como máximo 3 registros. Impórtelo y pulse «Validar». NO LO PRESENTE: es una prueba. La Agencia Tributaria no ha revisado esta herramienta y no hemos probado el fichero en su Sede.', 'e');
    link('Descargar fichero de PRUEBA', `PRUEBA-NO-PRESENTAR_${filer.year}_${filer.nif}.347`, M347.sample(r.file));
  } catch (e) { say('p', 'No se ha podido leer la hoja: ' + e.message, 'e'); }
});
