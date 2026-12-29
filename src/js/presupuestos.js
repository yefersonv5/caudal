/* Presupuestos: cómo va cada rubro (carpetas de Inicio y de Plan) y el aviso de cuánto queda al registrar. */
/* porcentaje gastado de un presupuesto: píldora al comienzo de la línea de abajo, del color del estado */
const pctPill = (s, b, cls) => b > 0 ? '<span class="bpct num' + (cls ? ' ' + cls : '') + '">' + Math.round(s / b * 100) + '%</span>' : '';

/* ----- un rubro como carpeta: Tus presupuestos (Inicio) y Rubros (Plan) -----
   Apiladas como las de Cuentas, en tres grises que se alternan; al tocar una se abre en su sitio (ui.bud, una a la vez).
   Guardada: ícono, nombre, lo que queda, la barra y el porcentaje. El gris solo distingue la carpeta; el estado va en la barra y el texto.
   enPlan: también los ahorros, con la cuenta donde vive la plata y el botón para editar el rubro */
const budMovs = (pl, it, p) => S.transactions.filter(t => (t.type === 'gasto' || t.type === 'transferencia') && inP(t, p) && itemOfCat(pl, t.categoryId) === it && enRubro(t, pl, p) > 0);
/* cómo va un rubro: lo usado, el tope, a cuánto debería ir hoy y su mensaje; lo comparten la carpeta y el tablero de computador */
function rubroEstado(pl, i, p, R, enPlan){
  const N = daysIn(p), ti = todayIdx(p), today = iso(new Date()), isCur = today >= p.s && today <= p.e, el = isCur ? (ti + 1) / N : 1, daysLeft = isCur ? N - ti : 0;
  const s = R.r[i.id] || 0, b = itemBudget(pl, i, p), left = b - s, mx = Math.max(b, s, 1) * 1.04, ideal = b * el, g = isGastoItem(i), fx = isFijo(i), c0 = g ? cat(i.cats[0]) : null, ico = g ? (c0 && c0.emoji) || '•' : '💰';
  let cls = '', msg;
  if (!g) { msg = s >= b ? 'Guardado ✓' : (s > 0 ? 'Faltan ' : 'Por guardar ') + money(left); cls = s >= b ? 'pos' : ''; }
  else if (enPlan ? !fx && s > b : s > b * 1.02 && !quietItem(i)) { cls = 'neg'; msg = 'Te pasaste ' + money(s - b); }
  else if (fx) [cls, msg] = fijoState(s, b);
  else { msg = 'Quedan ' + money(Math.max(0, left)); if (isCur && s > ideal * 1.1 && s > 0) { cls = 'warn'; msg = msg.replace('Quedan', 'Rápido, quedan'); } }
  return { s, b, left, mx, ideal, g, fx, ico, cls, msg, isCur, daysLeft };
}
/* su barra: lo usado, el tope, el punto donde debería ir hoy y el porcentaje */
const rubroBarra = e => '<span class="bfol-b"><span class="btrack"><span class="fill ' + (e.cls === 'pos' ? '' : e.cls) + '" style="width:' + (e.s / e.mx * 100).toFixed(1) + '%"></span><span class="cap" style="left:calc(' + (e.b / e.mx * 100).toFixed(1) + '% - 1px)"></span>' + (e.isCur && e.g && !e.fx ? '<span class="pace" style="left:' + (e.ideal / e.mx * 100).toFixed(1) + '%"></span>' : '') + '</span>' + pctPill(e.s, e.b, e.cls) + '</span>';
function carpetaRubro(pl, i, p, R, n, enPlan){
  const e = rubroEstado(pl, i, p, R, enPlan), { s, b, left, ideal, g, fx, cls, msg, isCur, daysLeft } = e;
  const cab = '<span class="bfol-h"><span class="fico" aria-hidden="true">' + esc(e.ico) + '</span><span class="cta-n">' + esc(partirEmoji(i.name).name) + '</span><span class="am num ' + cls + '">' + msg.replace(/^([^$]+) (\$.+)$/, '<small>$1</small>$2') + '</span></span>' + rubroBarra(e);
  if (ui.bud !== i.id) return '<button type="button" class="folder bfol k' + (n % 3 + 1) + '" data-budver="' + esc(i.id) + '" aria-expanded="false">' + cab + '</button>';
  const ult = (g ? budMovs(pl, i, p) : S.transactions.filter(t => t.type === 'transferencia' && !fueraDelPlan(t) && inP(t, p) && t.toAccountId === i.acc && t.accountId !== i.acc))
    .sort((x, y) => y.date.localeCompare(x.date) || (y.ts || 0) - (x.ts || 0));
  return '<section class="folder bfol on"><button type="button" class="bfol-c" data-budver="' + esc(i.id) + '" aria-expanded="true">' + cab + '</button>' +
    '<div class="cta-d">' + dato(g ? 'Llevas' : 'Guardado', money(s) + ' de ' + money(b)) +
      (fx ? dato('Tipo', 'Pago fijo') : isCur && g ? dato('A hoy deberías ir en', money(ideal)) + (!enPlan && daysLeft && left > 0 ? dato('Te alcanza para', money(left / daysLeft) + ' por día') : '') : '') +
      (enPlan ? (quietItem(i) ? dato('Se paga ' + everyTxt(i.every), money(i.amount) + ' al mes') : '') + dato(g ? 'Sale de' : 'Va a', esc(accShort(i.acc))) : '') + '</div>' +
    (ult.length ? '<div class="cta-d"><span class="cta-s">Lo último</span>' + ult.slice(0, 3).map(t => dato(esc(g ? txCells(t).desc : t.note || 'Transferencia') + ' · ' + fmtShort(parseISO(t.date)), money(g ? enRubro(t, pl, p) : t.amount))).join('') + '</div>' : '') +
    '<div class="cta-b">' + (g ? '<button type="button" class="btn sm" data-pbud="' + esc(i.id) + '">' + (ult.length ? 'Ver ' + plural(ult.length, 'gasto', 'gastos') : 'Ver detalle') + '</button>' : '') +
      (enPlan ? '<button type="button" class="btn sm' + (g ? ' sec' : '') + '" data-pitem="' + esc(i.id) + '">Editar rubro</button>' : '<button type="button" class="btn sm sec" data-pitemgo="' + esc(i.id) + '">Editar en el plan</button>') + '</div></section>';
}
function budCard(p){
  const pl = planFor(p); if (!pl) return '';
  const gasto = pl.items.filter(isGastoItem); if (!gasto.length) return '';
  const R = planReal(pl, p), today = iso(new Date()), isCur = today >= p.s && today <= p.e;
  const rows = gasto.map(i => { const b = itemBudget(pl, i, p), s = R.r[i.id] || 0; return { i, b, s, pct:b ? s / b : (s ? 9 : 0) }; })
    .sort((x, y) => (y.s > y.b && !quietItem(y.i)) - (x.s > x.b && !quietItem(x.i)) || y.pct - x.pct);
  const open = ui.budAll, show = open ? rows : rows.slice(0, 4);
  let h = '<section class="card"><div class="card-h"><h2>Tus presupuestos</h2><button class="pill" data-go="plan">Plan</button></div>' +
    (isCur ? '<p class="note" style="padding:0;margin:-4px 0 6px">▾ dónde deberías ir hoy · │ tope</p>' : '') + '<div class="ctas-l">';
  h += show.map(({ i }, n) => carpetaRubro(pl, i, p, R, n)).join('');
  h += '</div>';
  if (rows.length > 4) h += '<button class="btn ghost block" data-budall>' + (open ? 'Ver menos' : 'Ver los ' + rows.length + ' presupuestos') + '</button>';
  return h + '</section>';
}
function budSheet(id){
  const p = period(ui.offset), pl = planFor(p), it = pl && pl.items.find(i => i.id === id); if (!it) return;
  const list = budMovs(pl, it, p);
  const s = list.reduce((a, t) => a + enRubro(t, pl, p), 0), b = itemBudget(pl, it, p), q = quietItem(it);
  let h = '<div class="sheet-h"><b id="sheet-title">' + esc(it.name) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (q ? 'Se paga ' + everyTxt(it.every) + ' con lo apartado' : s > b ? 'Te pasaste' : 'Te queda') + '</span><div class="tile-v num ' + (s > b && !q ? 'neg' : '') + '">' + (q ? (s > 0 ? 'Pagado ✓' : 'Apartas ' + money(it.amount) + ' al mes') : money(Math.abs(b - s))) + '</div><span class="tile-s">Llevas ' + money(s) + ' de ' + money(b) + ' en ' + list.length + (list.length === 1 ? ' gasto' : ' gastos') + '</span></section>';
  h += list.length ? '<div>' + list.map(txRow).join('') + '</div>' : '<div class="empty">Sin gastos en este presupuesto.</div>';
  h += '<button class="btn ghost block" type="button" data-pitemgo="' + esc(it.id) + '">Editar en el plan</button></div>';
  openSheet(h);
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  if (el.dataset.pbud) { e.stopPropagation(); return budSheet(el.dataset.pbud); }
  if (el.dataset.budver) { e.stopPropagation(); ui.bud = ui.bud === el.dataset.budver ? '' : el.dataset.budver; return renderFijo('data-budver', el.dataset.budver); }
  if (el.dataset.budall !== undefined) { e.stopPropagation(); ui.budAll = !ui.budAll; return render(); }
  /* en computador se edita ahí mismo, en el panel */
  if (el.dataset.pitemgo && isDesk()) { e.stopPropagation(); PF = planFor(period(ui.offset)); return itemSheet(PF.items.find(i => i.id === el.dataset.pitemgo)); }
  if (el.dataset.pitemgo) { e.stopPropagation(); closeSheet(); go('plan'); /* deja a la vista la carpeta de ese rubro, abierta */
    ui.bud = el.dataset.pitemgo; render(); const f = document.querySelector('.bfol.on'); if (f) scrollBy(0, f.getBoundingClientRect().top - 110); return; }
}, true);

/* ----- al registrar: cuánto queda en ese presupuesto antes de guardar ----- */
/* lo que de verdad cuenta en el presupuesto: el total sin las otras partes, lo de Excedentes ni la parte de otra persona */
const tuParte = () => Math.max(0, Math.abs(F.amount || 0) - partsSum() - excMonto() - ajenaMonto());
/* de lo que se está registrando, cuánto descuenta del rubro y cuánto sale de un ahorro. Cada parte de un gasto dividido
   cuenta por aparte, según con qué cuenta o bolsillo se paga */
function formRubro(pl, it){
  const r = { plan:0, ahorro:0, de:new Set() }, date = F.date || iso(new Date());
  const suma = (acc, fund, v) => { const f = cardOf(acc) ? fund || null : null;
    if (pagaAhorro({ type:'gasto', date, accountId:acc, fund:f }, pl, it)) { r.ahorro += v; r.de.add(f || acc); } else r.plan += v; };
  suma(F.accountId, F.fund, tuParte());
  for (const p of F.parts || []) if (itemOfCat(pl, p.cat) === it) suma(p.acc, p.fund, p.amount || 0);
  return r;
}
function formBud(){
  if (!F || F.type !== 'gasto' || !(F.sub || F.parent)) return '';
  const caja = h => '<div class="fbud" id="f-bud">' + h + '</div>';
  const cid = F.sub || F.parent, p = periodFor(F.date || iso(new Date())), pl = planFor(p), it = pl && itemOfCat(pl, cid);
  if (it && quietItem(it)) return caja('<span>' + esc(it.name) + ': se paga ' + everyTxt(it.every) + ' con lo que apartas, no cuenta como exceso</span>');
  if (pl && pl.surplus && excOn(p) && excTodo(pl)) return caja('<span>Se paga con Excedentes: no se descuenta del presupuesto</span>');
  /* lo ya gastado, sin este gasto ni sus otras partes */
  const otro = t => t.id !== F.id && !(F.grp && t.grp === F.grp && t.type === 'gasto') && inP(t, p);
  if (it) {
    const r = formRubro(pl, it), de = [...r.de].map(accShort).join(' y ');
    if (r.de.size && !r.plan) return caja('<span>Sale de ' + esc(de) + ': no se descuenta de ' + esc(it.name) + '</span>');
    const s = S.transactions.reduce((a, t) => a + ((t.type === 'gasto' || t.type === 'transferencia') && otro(t) && itemOfCat(pl, t.categoryId) === it ? enRubro(t, pl, p) : 0), 0);
    return caja(fbudTxt(it.name, itemBudget(pl, it, p) - s, r.plan) + (r.ahorro ? '<br><span>Descuenta <b>' + money(r.plan) + '</b>; ' + money(r.ahorro) + ' salen de ' + esc(de) + '</span>' : ''));
  }
  const pc = parentOf(cat(cid)), b = pc && (S.budgets || {})[pc.id]; if (!b) return pl ? caja('<span>Fuera del plan</span>') : '';
  const s = S.transactions.reduce((a, t) => a + (t.type === 'gasto' && otro(t) && parentOf(cat(t.categoryId)) === pc ? t.amount : 0), 0);
  return caja(fbudTxt(pc.name, b - s, tuParte()));
}
function fbudTxt(name, left, amt){
  if (!amt) return left >= 0 ? '<span>' + esc(name) + ': te quedan <b>' + money(left) + '</b></span>' : '<span>' + esc(name) + ': ya te pasaste <b class="neg">' + money(-left) + '</b></span>';
  const after = left - amt;
  return after >= 0 ? '<span>' + esc(name) + ': después de este gasto te quedan <b>' + money(after) + '</b></span>' : '<span>' + esc(name) + ': con este gasto te pasas <b class="neg">' + money(-after) + '</b></span>';
}
/* el aviso se rehace al escribir un valor o cambiar con qué se paga una parte (eventos.js) */
const fbudRefrescar = () => { const fb = $('#f-bud'); if (fb) fb.outerHTML = formBud(); };
/* al escribir un valor en el registro: lo que falta por repartir, el resumen por cuenta y el aviso del presupuesto */
function formRefrescar(){
  const r = $('#f-rest'); if (r) r.innerHTML = splitMainTxt();
  const xr = $('#f-xres'); if (xr) xr.innerHTML = splitCuentas();
  fbudRefrescar();
}
