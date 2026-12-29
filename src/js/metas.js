/* Metas de ahorro: estado de cada una, lo que lee el asistente, la tarjeta en Plan y su hoja. */
const metasList = () => (S.settings && Array.isArray(S.settings.metas)) ? S.settings.metas : [];
function accNetIn(id, p){ let v = 0; for (const t of S.transactions) if (inP(t, p) && !t.pending) {
  if (t.toAccountId === id) v += t.amount; if (t.accountId === id) v += t.type === 'ingreso' || t.type === 'ajuste' ? t.amount : -t.amount; } return v; }
function metaState(m){
  const B = balances(), saldo = m.acc ? Math.max(0, B[m.acc] || 0) : (+m.ahorrado || 0), falta = Math.max(0, (+m.monto || 0) - saldo);
  let meses = null; if (m.fecha) { const [y, mo] = m.fecha.split('-').map(Number), n = new Date(); meses = Math.max(1, (y - n.getFullYear()) * 12 + (mo - 1 - n.getMonth()) + (n.getDate() < 20 ? 1 : 0)); }
  const porMes = meses ? falta / meses : null;
  const aporte = m.acc ? [-1, -2, -3].map(k => accNetIn(m.acc, period(k))).reduce((a, v) => a + v, 0) / 3 : null;
  const pct = m.monto ? Math.min(1, saldo / m.monto) : 0;
  const estado = !falta ? 'lista' : porMes == null || aporte == null ? '' : aporte >= porMes * 0.95 ? 'al día' : 'atrasada';
  return { saldo, falta, meses, porMes, aporte, pct, estado };
}
function metasBlock(){
  const ms = metasList(); if (!ms.length) return '';
  return '\n## Sus metas (lo que más le importa lograr con su plata)\n' + ms.map(m => { const x = metaState(m);
    return '- ' + m.name + ': meta ' + COP(m.monto) + (m.fecha ? ' para ' + m.fecha : '') + '. Tiene ' + COP(x.saldo) + (m.acc ? ' en ' + accShort(m.acc) : '') + ', le faltan ' + COP(x.falta) +
      (x.porMes != null ? '; necesita apartar ' + COP(x.porMes) + ' por mes durante ' + x.meses + ' meses' : '') + (x.aporte != null ? '; viene aportando ~' + COP(x.aporte) + ' por periodo (promedio de los 3 últimos)' : '') + (x.estado ? ' → ' + x.estado.toUpperCase() : '') + '.'; }).join('\n') + '\n';
}

/* ----- metas: tarjeta en Plan y hoja para crear o editar ----- */
function metasCard(){
  const ms = metasList();
  let h = '<section class="card"><div class="card-h"><h2>Tus metas</h2><button class="pill" data-metanew>Nueva</button></div>';
  if (!ms.length) return h + '<p class="insight">Pon lo que quieres lograr (la moto, un viaje, un fondo para la mudanza) con su monto y fecha. El asistente calcula cuánto apartar cada mes y te avisa si vas atrasado.</p></section>';
  h += ms.map(m => { const x = metaState(m);
    return '<button class="goal" data-metaed="' + esc(m.id) + '"><div class="goal-h"><b>' + esc(m.name) + '</b><span class="num">' + money(x.saldo) + ' de ' + money(m.monto) + '</span></div>' +
      '<div class="btrack"><div class="fill" style="width:' + (x.pct * 100).toFixed(1) + '%"></div></div>' +
      '<span class="goal-s">' + (x.estado === 'lista' ? '<b class="pos">¡Lista!</b>' : (x.porMes != null ? 'Aparta ' + money(x.porMes) + ' al mes' + (m.fecha ? ' hasta ' + MES[+m.fecha.slice(5) - 1] + ' ' + m.fecha.slice(0, 4) : '') : 'Faltan ' + money(x.falta)) +
      (x.estado ? ' · <b class="' + (x.estado === 'al día' ? 'pos' : 'warn') + '">' + x.estado + '</b>' : '')) + '</span></button>'; }).join('');
  return h + '</section>';
}
let MF = null;
function metaSheet(m){
  MF = m ? { ...m } : { id:uid(), name:'', monto:0, fecha:'', acc:'', ahorrado:0, nueva:true };
  const accs = S.accounts.filter(a => !a.hidden && !isCard(a));
  openSheet('<div class="sheet-h"><b id="sheet-title">' + (MF.nueva ? 'Nueva meta' : 'Editar meta') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="metaf" novalidate>' +
    '<div class="field"><label class="label" for="m-name">Qué quieres lograr</label><input class="inp" id="m-name" value="' + esc(MF.name) + '" placeholder="Ej. Moto nueva" autocomplete="off"></div>' +
    '<div class="two"><div class="field"><label class="label" for="m-monto">Cuánto necesitas</label><input class="inp num" id="m-monto" inputmode="numeric" value="' + (MF.monto ? nf.format(MF.monto) : '') + '" placeholder="0"></div>' +
    '<div class="field"><label class="label" for="m-fecha">Para cuándo</label><input class="inp" type="month" id="m-fecha" value="' + esc(MF.fecha || '') + '"></div></div>' +
    '<div class="field"><label class="label" for="m-acc">Dónde la ahorras</label><select class="inp" id="m-acc"><option value="">No tiene cuenta propia</option>' + accs.map(a => '<option value="' + esc(a.id) + '"' + (MF.acc === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>' +
    '<span class="tile-s">Si eliges un bolsillo, el avance es su saldo.</span></div>' +
    '<div class="field" id="m-ah-f"' + (MF.acc ? ' hidden' : '') + '><label class="label" for="m-ah">Lo que ya tienes ahorrado</label><input class="inp num" id="m-ah" inputmode="numeric" value="' + (MF.ahorrado ? nf.format(MF.ahorrado) : '') + '" placeholder="0"></div>' +
    '<div class="err" id="m-err"></div><button class="btn accent block" type="submit">Guardar meta</button>' + (MF.nueva ? '' : '<button class="btn ghost block" type="button" data-metadel>Eliminar meta</button>') + '</form>');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-metanew],[data-metaed],[data-metadel]'); if (!b) return; e.stopPropagation();
  if (b.dataset.metanew !== undefined) return metaSheet(null);
  if (b.dataset.metaed) return metaSheet(metasList().find(m => m.id === b.dataset.metaed));
  if (b.dataset.metadel !== undefined && MF) { S.settings.metas = metasList().filter(m => m.id !== MF.id); save(); closeSheet(); render(); toast('Meta eliminada'); }
}, true);
document.addEventListener('change', e => { if (e.target.id === 'm-acc') { const f = $('#m-ah-f'); if (f) f.hidden = !!e.target.value; } });
document.addEventListener('input', e => { if (e.target.id === 'm-monto' || e.target.id === 'm-ah') pesosCampo(e.target); });
document.addEventListener('submit', e => {
  if (e.target.id !== 'metaf' || !MF) return; e.preventDefault(); e.stopPropagation();
  const num = id => leerPesos($('#' + id).value);
  const m = { id:MF.id, name:$('#m-name').value.trim(), monto:num('m-monto'), fecha:$('#m-fecha').value || '', acc:$('#m-acc').value || '', ahorrado:num('m-ah') };
  if (!m.name) return $('#m-err').textContent = 'Ponle un nombre.';
  if (!m.monto) return $('#m-err').textContent = 'Escribe cuánto necesitas.';
  if (m.acc) delete m.ahorrado;
  const list = metasList().filter(x => x.id !== m.id); list.push(m); S.settings.metas = list; save(); closeSheet(); render(); toast('Meta guardada');
}, true);
