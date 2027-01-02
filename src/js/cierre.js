/* ---------- Cierre del periodo, sin IA (2 ene 2027, pedido de Yeferson: que Caudal dependa menos de la IA) ----------
   Cómo le fue en el periodo que acaba de cerrar: lo que entró y salió, los presupuestos que se pasaron y los que sobraron, y qué
   ajustar del plan. Se calcula al abrirlo con las mismas cuentas de Plan (planReal, itemBudget); no guarda nada hasta Aplicar.
   Los cierres viejos que escribió la IA se siguen abriendo desde los análisis guardados (CIE.ia). */
let CIE = null;
/* lo gastado y el tope del mismo rubro, por nombre, en los últimos tres periodos cerrados */
const cierreRubro = (i, RP) => RP.map(({ p, q, R }) => { const it = q.items.find(y => y.name === i.name), b = it ? itemBudget(q, it, p) : 0; return b ? { s:R.r[it.id] || 0, b } : null; }).filter(Boolean);
/* rubros del plan que se pasaron o se quedaron cortos en 2 de los 3: el valor propuesto es el del medio, redondeado hacia arriba */
function cierreAjustes(RP){
  const pl = planFor(period(0)); if (!pl || RP.length < 2) return [];
  return pl.items.filter(i => isGastoItem(i) && (i.every || 1) === 1 && i.cls !== 'Ahorro').map(i => {
    const r = cierreRubro(i, RP), pasa = r.filter(x => x.s > x.b * 1.05).length, sobra = r.filter(x => x.s > 0 && x.s < x.b * .7).length, nuevo = Math.ceil(centro(r.map(x => x.s)) / 1e4) * 1e4;
    if (pasa >= 2 && nuevo > i.amount * 1.05) return { item:i, nuevo, razon:'Se pasó en ' + pasa + ' de los últimos ' + r.length + ' periodos' };
    if (sobra >= 2 && nuevo < i.amount * .95) return { item:i, nuevo, razon:'Sobró en ' + sobra + ' de los últimos ' + r.length + ' periodos' };
    return null; }).filter(Boolean).sort((a, b) => Math.abs(b.nuevo - b.item.amount) - Math.abs(a.nuevo - a.item.amount)).slice(0, 4);
}
function cierreTexto(p, pl, R){
  const suma = q => { let e = 0, s = 0; for (const t of S.transactions) if (inP(t, q)) { if (t.type === 'ingreso') e += t.amount; else if (t.type === 'gasto') s += t.amount; } return { e, s }; };
  const a = suma(p), b = suma(period(-2)), d = a.s - b.s, L = ['**Cómo te fue**', 'Entraron ' + money(a.e) + ' y gastaste ' + money(a.s) + (a.e >= a.s ? '. Te quedaron ' : '. Te faltaron ') + money(Math.abs(a.e - a.s)) + '.'];
  if (b.s) L.push(Math.abs(d) < b.s * .02 ? 'Gastaste casi lo mismo que en el periodo anterior.' : 'Gastaste ' + money(Math.abs(d)) + (d > 0 ? ' más' : ' menos') + ' que en el periodo anterior.');
  const lista = (t, l) => { if (l.length) L.push('', '**' + t + '**', ...l.map(x => '- ' + x)); };
  if (pl) {
    const it = pl.items.filter(isGastoItem).map(i => ({ i, b:itemBudget(pl, i, p), s:R.r[i.id] || 0 })), n = x => partirEmoji(x.i.name).name, tope = it.reduce((x, y) => x + y.b, 0), gasto = it.reduce((x, y) => x + y.s, 0);
    if (tope) L.push('De tus presupuestos usaste ' + money(gasto) + ' de ' + money(tope) + ', el ' + Math.round(gasto / tope * 100) + ' %.');
    const fuera = Object.entries(R.outCats).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k, v]) => (k === '_' ? 'Sin categoría' : (cat(k) || { name:'Otra' }).name) + ' ' + money(v));
    lista('Lo que se salió', it.filter(x => x.s > x.b && !quietItem(x.i)).sort((x, y) => (y.s - y.b) - (x.s - x.b)).slice(0, 4).map(x => n(x) + ': te pasaste ' + money(x.s - x.b)).concat(R.out ? ['Fuera del plan: ' + money(R.out) + ' (' + fuera.join(', ') + ')'] : []));
    const ah = planDests(pl, p), todo = ah.length && ah.every(x => x.done >= x.amount);
    lista('Lo que salió bien', (todo ? ['Pasaste todo lo que planeaste ahorrar: ' + money(ah.reduce((x, y) => x + y.amount, 0))] : []).concat(it.filter(x => x.s > 0 && x.s < x.b && !isFijo(x.i)).sort((x, y) => (y.b - y.s) - (x.b - x.s)).slice(0, 3).map(x => n(x) + ': te sobraron ' + money(x.b - x.s))));
  } else {
    const c = {}; for (const t of S.transactions) if (t.type === 'gasto' && inP(t, p)) { const k = (parentOf(cat(t.categoryId)) || { name:'Sin categoría' }).name; c[k] = (c[k] || 0) + t.amount; }
    lista('En qué se fue más', Object.entries(c).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => k + ': ' + money(v)));
  }
  return L.join('\n');
}
function cierreRun(){
  const p = period(-1), pl = planFor(p), RP = [-1, -2, -3].map(period).map(q => { const x = planFor(q); return x && S.transactions.some(t => t.type === 'gasto' && inP(t, q)) ? { p:q, q:x, R:planReal(x, q) } : null; }).filter(Boolean);
  CIE = { p, texto:cierreTexto(p, pl, pl && planReal(pl, p)), ajustes:cierreAjustes(RP) };
  lsSet('cierre', p.s); cierreDraw();
}
/* solo los cierres viejos, hechos con IA, quedan guardados: los de ahora se calculan al abrirlos */
function cierreGuardar(){ if (CIE && CIE.ia) iaGuardar('cierre-' + CIE.p.s, 'cierre', { ps:CIE.p.s, pe:CIE.p.e, texto:CIE.texto, ajustes:CIE.ajustes.map(({ itemId, nuevo, razon, done }) => ({ itemId, nuevo, razon, done:!!done })) }, CIE.p.s); }
/* arma CIE desde un cierre guardado: los ajustes se vuelven a enlazar con los rubros del plan de ese periodo */
function cierreCargar(row){
  const d = row.data || {}, p = { s:d.ps, e:d.pe, start:parseISO(d.ps), end:parseISO(d.pe) }, pl = planFor(p);
  CIE = { ia:true, p, texto:d.texto || '', ajustes:(d.ajustes || []).map(a => ({ ...a, item:pl && pl.items.find(i => i.id === a.itemId) })).filter(a => a.item) };
}
function cierreDraw(){
  let h = '<div class="sheet-h"><b id="sheet-title">Cierre: ' + fmtShort(CIE.p.start) + ' al ' + fmtShort(CIE.p.end) + '</b>' + ttsBtn('cie', CIE.texto) + '<button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">';
  h += '<div class="answer" style="margin:0;white-space:pre-wrap">' + mdLite(CIE.texto) + '</div>';
  if (CIE.ajustes.length) {
    h += '<section class="card" style="padding:16px"><h2 style="margin:0 0 4px;font-size:15px">Ajustes sugeridos al plan</h2><p class="note" style="padding:0">Se aplican desde este periodo; los anteriores no cambian. Si subes uno, mira en Plan de dónde sale.</p>';
    CIE.ajustes.forEach((a, i) => { h += '<div class="set"><div class="t"><b>' + esc(a.item.name) + ': ' + money(a.item.amount) + ' → ' + money(a.nuevo) + '</b><span>' + esc(a.razon || '') + '</span></div>' +
      (a.done ? '<span class="pos">Aplicado ✓</span>' : '<button class="btn sm" type="button" data-cieapply="' + i + '">Aplicar</button>') + '</div>'; });
    h += '</section>';
  }
  h += '<p class="note" style="padding:0">Vuelve a verlo cuando quieras en Asistente › Cierre del periodo.</p></div>';
  pintarHoja(h, $('#sheet').scrollTop);
}
/* aplica el ajuste en la versión del plan vigente desde este periodo (la crea si hace falta) */
function cierreApply(i){
  const a = CIE.ajustes[i]; if (!a || a.done) return;
  const p0 = period(0); let pl = planFor(p0); if (!pl) return;
  if (pl.start < p0.s) {
    const old = pl; pl = JSON.parse(JSON.stringify(old)); pl.id = uid(); pl.start = p0.s; pl.name = 'Plan ' + MESL[p0.start.getMonth()] + ' ' + p0.start.getFullYear();
    const map = {}; pl.items.forEach(it => { const n = uid(); map[it.id] = n; it.id = n; });
    S.plans.push(pl); CIE.ajustes.forEach(x => { if (map[x.item.id]) x.itemNew = map[x.item.id]; });
  }
  const it = pl.items.find(x => x.id === (a.itemNew || a.item.id) || x.name === a.item.name); if (!it) return toast('No encontré ese rubro en el plan');
  it.amount = a.nuevo; a.done = true;
  CIE.ajustes.forEach(x => { if (!x.itemNew) { const m = pl.items.find(y => y.name === x.item.name); if (m) x.itemNew = m.id; } });
  cierreGuardar(); save(); render(); cierreDraw(); toast('Plan actualizado');
}
