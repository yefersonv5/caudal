/* Buscar movimientos en toda la historia (no solo el periodo): por tipo, periodo o fechas, categoría (o subcategoría), cuenta
   y lo que diga la nota. Todo se combina: por ejemplo Transporte en noviembre. El resultado se ve por fecha o junto por
   periodo, categoría o nota, con lo que suma cada grupo. Solo lee.
   BQ = { q, tipo, per:''|número (0 es el actual, -1 el anterior…)|'fechas', desde, hasta, cat, cuenta, ver, lim } */
let BQ = null;
const BQ_CERO = { q:'', tipo:'', per:'', desde:'', hasta:'', cat:'', cuenta:'', lim:60 };
const BQ_VER = [['fecha', 'Fecha'], ['periodo', 'Periodo'], ['cat', 'Categoría'], ['nota', 'Nota']];
const bqTexto = t => {
  const c = cat(t.categoryId), pc = c ? parentOf(c) : null;
  return normP([t.note, c && c.name, pc && pc.name, accShort(t.accountId), t.toAccountId ? accShort(t.toAccountId) : '', TIPOS[t.type] ? TIPOS[t.type].corto : ''].filter(Boolean).join(' '));
};
/* los periodos desde el primer movimiento hasta el actual (o el que se está mirando), del más nuevo al más viejo */
function bqPeriodos(){
  const ini = S.transactions.reduce((m, t) => t.date < m ? t.date : m, iso(new Date())), out = [];
  for (let o = Math.max(0, ui.offset); o > -240; o--) { const p = period(o); out.push({ o, p }); if (p.s <= ini && o <= Math.min(0, ui.offset)) break; }
  return out;
}
/* de qué fecha a qué fecha se busca; null si es en todas */
function bqRango(){
  if (BQ.per === '') return null;
  if (BQ.per !== 'fechas') return period(+BQ.per);
  const s = BQ.desde || '0000', e = BQ.hasta || '9999'; return s <= e ? { s, e } : { s:e, e:s };
}
function bqResultados(){
  const q = normP(BQ.q), palabras = q.split(' ').filter(Boolean), num = q.replace(/[.$\s]/g, ''), r = bqRango();
  const ctas = BQ.cuenta ? [BQ.cuenta, ...S.accounts.filter(a => a.parentAcc === BQ.cuenta).map(a => a.id)] : null; /* una cuenta busca también en sus bolsillos */
  return S.transactions.filter(t => {
    if (hiddenTx(t) || (r && !inP(t, r)) || (BQ.tipo && t.type !== BQ.tipo)) return false;
    if (BQ.cat && t.categoryId !== BQ.cat && catParentOf(t.categoryId) !== BQ.cat) return false;
    if (ctas && !ctas.includes(t.accountId) && !ctas.includes(t.toAccountId)) return false;
    if (!palabras.length) return true;
    const x = bqTexto(t); return palabras.every(w => x.includes(w)) || (/^\d{3,}$/.test(num) && String(t.amount).includes(num));
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
}
/* al escribir: las categorías y cuentas que se llaman así, para fijarlas con un toque */
function bqSugerencias(){
  const q = normP(BQ.q); if (q.length < 2) return [];
  return (BQ.cat ? [] : S.categories.filter(c => !c.hidden && normP(c.name).includes(q)).map(c => ({ k:'cat', v:c.id, txt:c.name })))
    .concat(BQ.cuenta ? [] : S.accounts.filter(a => !a.hidden && !esDeuda(a) && normP(a.name).includes(q)).map(a => ({ k:'cuenta', v:a.id, txt:accShort(a.id) }))).slice(0, 4);
}
const bqHayFiltro = () => !!(BQ.q.trim() || BQ.tipo || BQ.per !== '' || BQ.cat || BQ.cuenta);
function buscarSheet(ini){
  BQ = { ...BQ_CERO, ver:'fecha', ...(ini || {}) };
  openSheet('<div class="sheet-h"><b id="sheet-title">Buscar movimientos</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form bq" id="bq"></div>');
  bqDibujar(); if (!ini) setTimeout(() => { const i = $('#bq-q'); if (i) i.focus(); }, 280);
}
/* el formulario completo (al abrir, al limpiar y al fijar un filtro); al escribir solo se repinta el resultado, para no perder el teclado */
function bqDibujar(){
  const box = $('#bq'); if (!box) return;
  const op = (v, t, sel) => '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(t) + '</option>';
  const sel = (id, l, opts) => '<label class="bqf"><span class="label">' + l + '</span><select class="inp" data-bqsel="' + id + '">' + opts + '</select></label>';
  const fecha = (id, l) => '<label class="bqf"><span class="label">' + l + '</span><input class="inp" type="date" data-bqsel="' + id + '" value="' + esc(BQ[id]) + '"></label>';
  const pers = bqPeriodos().map(({ o, p }) => op(o, o === 0 ? 'Este periodo' : o === -1 ? 'El anterior' : pLabel(p) + (o < -10 ? ' ' + p.start.getFullYear() : ''), BQ.per)).join('');
  const cats = k => S.categories.filter(c => c.type === k && !c.parentId && (!c.hidden || c.id === BQ.cat)).map(c => op(c.id, c.name, BQ.cat) +
    S.categories.filter(s => s.parentId === c.id && (!s.hidden || s.id === BQ.cat)).map(s => op(s.id, '   ' + c.name + ' · ' + s.name, BQ.cat)).join('')).join('');
  box.innerHTML = '<input class="inp" id="bq-q" type="search" autocomplete="off" placeholder="Nota, categoría, cuenta o valor" aria-label="Buscar" value="' + esc(BQ.q) + '">' +
    '<div class="pills tipos">' + [['', 'Todo'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos'], ['transferencia', 'Transferencias']].map(([k, l]) => '<button type="button" class="pill" data-bqtipo="' + k + '">' + l + '</button>').join('') + '</div>' +
    '<div class="bqs">' + sel('per', 'Periodo', op('', 'Todos', BQ.per) + pers + op('fechas', 'Elegir fechas…', BQ.per)) +
    sel('cat', 'Categoría', op('', 'Todas', BQ.cat) + '<optgroup label="Gastos">' + cats('gasto') + '</optgroup><optgroup label="Ingresos">' + cats('ingreso') + '</optgroup>') +
    sel('cuenta', 'Cuenta', op('', 'Todas', BQ.cuenta) + cuentasOrden().concat(S.accounts.filter(a => a.hidden && !esDeuda(a))).map(a => op(a.id, accShort(a.id) + (a.hidden ? ' (oculta)' : ''), BQ.cuenta)).join('')) +
    sel('ver', 'Ver por', BQ_VER.map(([k, n]) => op(k, n, BQ.ver)).join('')) + '</div>' +
    '<div class="two" id="bq-fechas">' + fecha('desde', 'Desde') + fecha('hasta', 'Hasta') + '</div><div id="bq-res" class="form"></div>';
  bqPintar();
}
/* lo que suma una lista: gastos, ingresos y transferencias, solo lo que haya */
const bqSuma = l => [['gasto', 'gas', 'Gastos', '−'], ['ingreso', 'pos', 'Ingresos', '+'], ['transferencia', '', 'Transferencias', '']]
  .map(([k, c, n, g]) => ({ c, n, g, v:l.reduce((a, t) => a + (t.type === k ? t.amount : 0), 0) })).filter(x => x.v);
function bqGrupos(l){
  const g = new Map(), pers = BQ.ver === 'periodo' ? bqPeriodos() : [], sinCat = t => t.type === 'transferencia' ? ['_t', 'Transferencias'] : t.type === 'ajuste' ? ['_a', 'Ajustes'] : ['_', 'Sin categoría'];
  const clave = { periodo:t => { const x = pers.find(x => inP(t, x.p)); return x ? [x.p.s, (x.o === 0 ? 'Este periodo · ' : '') + pLabel(x.p)] : ['9', 'Más adelante']; },
    /* con una categoría elegida, el resultado se junta por sus subcategorías */
    cat:t => { const c = BQ.cat ? cat(t.categoryId) : parentOf(cat(t.categoryId)); return c ? [c.id, c.name] : sinCat(t); },
    nota:t => t.note ? [normP(t.note), t.note.trim()] : ['_', 'Sin nota'] }[BQ.ver];
  for (const t of l) { const [k, n] = clave(t), x = g.get(k) || { k, n, l:[], v:0 }; x.l.push(t); x.v += Math.abs(t.amount); g.set(k, x); }
  return [...g.values()].sort((a, b) => BQ.ver === 'periodo' ? b.k.localeCompare(a.k) : b.v - a.v);
}
function bqLista(l){
  let ult = '', h = '';
  for (const t of l) { if (t.date !== ult) { const d = parseISO(t.date); h += '<div class="bq-d">' + DIAL[d.getDay()].slice(0, 3) + ' ' + fmtShort(d) + ' ' + d.getFullYear() + '</div>'; ult = t.date; } h += txRow(t); }
  return h;
}
function bqPintar(){
  const box = $('#bq-res'); if (!box || !BQ) return;
  document.querySelectorAll('#bq [data-bqsel]').forEach(s => s.classList.toggle('on', !!s.value && s.dataset.bqsel !== 'ver'));
  document.querySelectorAll('#bq [data-bqtipo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.bqtipo === BQ.tipo));
  $('#bq-fechas').hidden = BQ.per !== 'fechas';
  const sug = BQ.sug = bqSugerencias();
  let h = sug.length ? '<div class="chips">' + sug.map((x, i) => '<button type="button" class="chip" data-bqs="' + i + '">Solo ' + esc(x.txt) + '</button>').join('') + '</div>' : '';
  if (!bqHayFiltro()) { box.innerHTML = '<p class="note" style="padding:0">Escribe algo o elige un filtro. Busca en todos tus movimientos, no solo en este periodo.</p>'; return; }
  const l = bqResultados(), mas = n => n > BQ.lim ? '<button type="button" class="btn ghost block" data-bqmas>Ver más (' + (n - BQ.lim) + ')</button>' : '';
  h += '<section class="card"><div class="card-h"><h2>' + plural(l.length, 'movimiento', 'movimientos') + '</h2><button type="button" class="pill" data-bqx>Limpiar</button></div>' +
    (l.length ? '<div>' + bqSuma(l).map(x => dato(x.n, x.g + money(x.v), x.c)).join('') + '</div>' : '') + '</section>';
  if (!l.length) h += '<div class="empty">Nada coincide. Prueba con otro periodo o quita un filtro.</div>';
  else if (BQ.ver === 'fecha') h += '<div>' + bqLista(l.slice(0, BQ.lim)) + '</div>' + mas(l.length);
  else { BQ.gr = bqGrupos(l);
    h += '<div class="bqg">' + BQ.gr.slice(0, BQ.lim).map((g, i) => '<details data-bqgr="' + i + '"><summary><span class="t"><b>' + esc(g.n) + '</b><small>' + plural(g.l.length, 'movimiento', 'movimientos') + '</small></span><span class="v">' +
      bqSuma(g.l).map(x => '<b class="num ' + x.c + '">' + x.g + money(x.v) + '</b>').join('') + '</span></summary></details>').join('') + '</div>' + mas(BQ.gr.length); }
  box.innerHTML = h;
}
/* los movimientos de un grupo se dibujan al abrirlo */
document.addEventListener('toggle', e => { const d = e.target; if (!BQ || !BQ.gr || !d.dataset || d.dataset.bqgr === undefined || !d.open || d.children.length > 1) return;
  const g = BQ.gr[+d.dataset.bqgr]; if (g) d.insertAdjacentHTML('beforeend', '<div>' + bqLista(g.l) + '</div>'); }, true);
document.addEventListener('input', e => { if (e.target.id === 'bq-q' && BQ) { BQ.q = e.target.value; BQ.lim = 60; bqPintar(); } });
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.bqsel; if (!k || !BQ) return; BQ[k] = e.target.value; BQ.lim = 60; bqPintar(); });
document.addEventListener('click', e => {
  const el = e.target.closest('[data-buscar],[data-bqs],[data-bqx],[data-bqmas],[data-bqtipo]'); if (!el) return;
  e.stopPropagation(); const d = el.dataset;
  if (d.buscar !== undefined) return buscarSheet(d.buscar.startsWith('cat:') ? { cat:d.buscar.slice(4), per:ui.offset } : null); /* cat:id busca esa categoría en el periodo que se está mirando */
  if (!BQ) return;
  if (d.bqs !== undefined) { const s = BQ.sug[+d.bqs]; if (!s) return; BQ[s.k] = s.v; BQ.q = ''; return bqDibujar(); }
  if (d.bqx !== undefined) { Object.assign(BQ, BQ_CERO); return bqDibujar(); }
  if (d.bqtipo !== undefined) { BQ.tipo = d.bqtipo; BQ.lim = 60; return bqPintar(); }
  if (d.bqmas !== undefined) { BQ.lim += 100; return bqPintar(); }
}, true);
