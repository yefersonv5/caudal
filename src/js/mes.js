/* El mes en tres carpetas (Inicio): lo que entró y lo que salió en gris, y lo que queda en la carpeta principal.
   Tocar una abre su detalle (mesSheet). Debajo, Cómo va el mes (mesCard): el medio círculo con el avance de los presupuestos (rueda.js)
   y lo que deja gastar el plan. */
const pctDe = (v, base) => base > 0 ? Math.round(v / base * 100) : 0;
const ICO = d => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICO_BILLETERA = ICO('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>');
/* carpeta: el ícono en un círculo, la cifra grande y su nombre; con attrs se puede tocar y lleva una flecha */
function carpeta(color, icono, valor, nombre, attrs){
  const tag = attrs ? 'button' : 'div';
  return '<' + tag + (attrs ? ' type="button" ' + attrs : '') + ' class="folder tile c-' + color + '"><span class="fico">' + icono + '</span>' + (attrs ? '<span class="tgo">' + CHEV + '</span>' : '') + '<b class="num">' + valor + '</b><span class="fn">' + nombre + '</span></' + tag + '>';
}
const signo = v => (v < 0 ? '−' : '') + money(Math.abs(v));
const esAhorroAcc = a => !!a && !a.hidden && !esDeuda(a) && !isCard(a) && (!!a.apart || /ahorro/i.test(a.group || ''));
/* lo que pasaste de tus cuentas a las de ahorro en el periodo (entre cuentas de ahorro no cuenta) */
function mesAhorro(p){
  let v = 0;
  for (const t of S.transactions) if (t.type === 'transferencia' && !t.pending && inP(t, p)) {
    const a = accById(t.accountId), b = accById(t.toAccountId); if (esDeuda(a) || esDeuda(b)) continue;
    v += (esAhorroAcc(b) ? t.amount : 0) - (esAhorroAcc(a) ? t.amount : 0);
  }
  return Math.max(0, v);
}
/* todo lo que se dice del periodo sale de aquí, para que Inicio, su detalle y Análisis nunca se contradigan */
function mesDatos(p){
  const { inc, exp } = totals(p), today = iso(new Date()), actual = today >= p.s && today <= p.e;
  const N = daysIn(p), ti = todayIdx(p), pp = period(ui.offset - 1);
  /* el periodo anterior, hasta el mismo día */
  const antes = totals({ ...pp, e:actual ? iso(new Date(pp.start.getFullYear(), pp.start.getMonth(), pp.start.getDate() + ti)) : pp.e });
  return { p, inc, exp, queda:inc - exp, actual, N, ti, dias:N - ti, pct:pctDe(exp, inc), antes };
}
const vsAntes = (v, antes, actual) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100);
  return (Math.abs(d) < 1 ? 'igual que' : Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que') + ' el periodo anterior' + (actual ? ' a hoy' : ''); };
function mesTiles(p){
  const m = mesDatos(p);
  return '<section class="mes"><div class="tiles">' +
    carpeta('gray', tipoIcono('ingreso', 20), money(m.inc), 'Entró', 'data-mesver="ingreso"') +
    carpeta('gray', tipoIcono('gasto', 20), money(m.exp), 'Salió', 'data-mesver="gasto"') +
    carpeta((m.queda >= 0 ? 'hero' : 'main') + ' wide', ICO_BILLETERA, money(Math.abs(m.queda)), m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : m.inc ? 'Gastaste de más' : 'Gastado sin ingresos registrados', 'data-mesver="queda"') +
    '</div></section>';
}
/* renglón de detalle: nombre a la izquierda y valor a la derecha, siempre en una línea */
const dato = (n, v, cls) => '<div class="dato"><span>' + n + '</span><b class="num ' + (cls || '') + '">' + v + '</b></div>';
/* renglón de categoría con su barra: lo usan En qué se va y el detalle de Entró y Salió */
function catFila(id, v, total, extra, tipo){
  const c = cat(id), x = total ? v / total : 0;
  return '<button type="button" class="catrow ' + tipo + '" ' + (tipo === 'gasto' ? 'data-cid="' + esc(id) + '"' : 'data-buscar="cat:' + esc(id) + '"') + '><span class="fico">' + esc(c && c.emoji ? c.emoji : '•') + '</span><span class="nm"><span class="l1"><b>' + esc(c ? c.name : 'Sin categoría') + '</b><b class="num">' + money(v) + '</b></span>' +
    '<i class="cbar"><i style="width:' + Math.max(2, x * 100).toFixed(1) + '%"></i></i><small>' + (x < .005 ? '<1' : Math.round(x * 100)) + '%' + (extra ? ' · ' + extra : '') + '</small></span></button>';
}
function mesSheet(k){
  const p = period(ui.offset), m = mesDatos(p), cab = (t, v, cls, s) => '<div class="sheet-h"><b id="sheet-title">' + t + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form"><section class="card glow"><span class="label">' + esc(pLabel(p)) + '</span><div class="tile-v num ' + cls + '">' + v + '</div>' + (s ? '<span class="tile-s">' + s + '</span>' : '') + '</section>';
  if (k === 'queda') {
    /* de lo que queda, cuánto ya pasaste a tus ahorros y cuánto te deja gastar el plan */
    const pl = planFor(p), R = pl ? planReal(pl, p) : null, ahorro = Math.min(mesAhorro(p), Math.max(0, m.queda)), pc = v => m.inc ? pctDe(v, m.inc) + '% de lo que entró' : '';
    const libre = pl ? planQueda(pl, p, R) : 0, fijos = pl ? pl.items.filter(i => isFijo(i) && !fijoPaid(R.r[i.id] || 0, itemBudget(pl, i, p))).map(i => ({ n:i.name, f:itemBudget(pl, i, p) - (R.r[i.id] || 0) })).filter(x => x.f > 0) : [];
    return openSheet(cab(m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : 'Gastaste de más', money(Math.abs(m.queda)), m.queda >= 0 ? 'que' : 'warn', m.queda > 0 ? pc(m.queda) : '') +
      '<div class="datos">' + dato('Entró', money(m.inc, true), 'pos') + dato('Salió', signo(-m.exp), 'gas') + (m.queda > 0 ? dato('Pasaste a tus ahorros', money(ahorro)) + dato('Se mantiene en tus cuentas', money(m.queda - ahorro)) : '') + '</div>' +
      (pl && m.actual ? '<div class="field"><span class="label">Según tu plan</span><div>' + dato('Puedes gastar', signo(libre), libre < 0 ? 'neg' : '') + dato('Para el cierre', plural(m.dias, 'día', 'días')) +
        (R.out > 0 ? dato('Gastado fuera del plan', money(R.out), 'warn') : '') + (R.fromSaved > 0 ? dato('Pagado con tus ahorros', money(R.fromSaved)) : '') + '</div>' +
        (fijos.length ? '<p class="note" style="padding:0">Incluye ' + money(fijos.reduce((a, x) => a + x.f, 0)) + ' de pagos fijos por hacer (' + esc(fijos.map(x => x.n).join(', ')) + ').</p>' : '') + '</div>' : '') +
      '<button class="btn ghost block" type="button" data-mesan>Ver cómo va el periodo</button></div>');
  }
  const gasto = k === 'gasto', l = S.transactions.filter(t => t.type === k && inP(t, p));
  const total = gasto ? m.exp : m.inc, porCat = {}, porDia = {};
  for (const t of l) { const c = parentOf(cat(t.categoryId)), id = c ? c.id : '_'; porCat[id] = (porCat[id] || 0) + t.amount; porDia[t.date] = (porDia[t.date] || 0) + t.amount; }
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]), dia = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0], max = l.slice().sort((a, b) => b.amount - a.amount)[0];
  let h = cab(gasto ? 'Salió' : 'Entró', money(total), gasto ? 'gas' : 'pos', plural(l.length, gasto ? 'gasto' : 'ingreso', gasto ? 'gastos' : 'ingresos') + (vsAntes(total, gasto ? m.antes.exp : m.antes.inc, m.actual) ? ' · ' + vsAntes(total, gasto ? m.antes.exp : m.antes.inc, m.actual) : ''));
  if (!l.length) return openSheet(h + '<div class="empty">' + (gasto ? 'Sin gastos' : 'Sin ingresos') + ' en este periodo.</div></div>');
  h += '<div class="datos">' + (gasto ? dato('Promedio por día', money(total / (m.ti + 1))) + dato('Día de más gasto: ' + fmtShort(parseISO(dia[0])), money(dia[1])) : '') + dato((gasto ? 'Gasto' : 'Ingreso') + ' más grande: ' + esc(max.note || 'sin comentario'), money(max.amount)) + '</div>' +
    '<div class="field"><span class="label">' + (gasto ? 'En lo que más gastaste' : 'De dónde entró') + '</span><div data-kind="tree">' + cats.slice(0, gasto ? 3 : 8).map(([id, v]) => catFila(id, v, total, '', k)).join('') + '</div></div>' +
    '<button class="btn block" type="button" data-mesmov="' + k + '">Ver ' + (l.length === 1 ? 'el movimiento' : 'los ' + l.length + ' movimientos') + '</button></div>';
  openSheet(h);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-mesver],[data-mesan],[data-mesmov]'); if (!b) return; const d = b.dataset;
  if (d.mesver) return mesSheet(d.mesver);
  /* cierra la hoja y va a Análisis, o a los movimientos de Inicio ya filtrados por tipo */
  closeSheet();
  if (d.mesan !== undefined) { ui.view = 'analisis'; render(); return scrollTo(0, 0); }
  ui.view = 'inicio'; ui.txf = d.mesmov; ui.allTx = true; render(); setTimeout(() => { const m = $('#movs'); if (m) m.scrollIntoView(); }, 60);
});
/* arco de medio círculo con puntas redondas, como los anillos de iOS: used es la parte gastada (0 a 1).
   Naranja lo que salió y gris lo que queda; un punto oscuro marca dónde vas */
function mesArco(used){
  const f = Math.max(0, Math.min(1, used)), ex = 150 - 120 * Math.cos(Math.PI * f), ey = 140 - 120 * Math.sin(Math.PI * f), d = 'M30 140A120 120 0 0 1 270 140';
  const arco = (st, extra) => '<path d="' + d + '" fill="none" style="stroke:' + st + '" stroke-width="20" stroke-linecap="round"' + (extra || '') + '/>';
  return '<svg viewBox="0 0 300 150" aria-hidden="true">' + arco('var(--track)') + (f < 1 ? arco('var(--lila)') : '') +
    (f > 0 ? arco('var(--coral)', ' pathLength="100" stroke-dasharray="' + (f * 100).toFixed(2) + ' 100"') : '') +
    (f > 0 && f < 1 ? '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="5" style="fill:var(--on-c)"/>' : '') + '</svg>';
}
/* en el tablero, debajo de la rueda: lo que ella no dice (cuánto llevas frente a hoy, los fijos, lo que va fuera del plan y el cierre).
   Con la fila cerrada van de a dos; abierta, uno por línea, y así la tarjeta llena el mismo alto que sus vecinas */
function mesHechos(pl, p, R, total, actual){
  const fijos = pl.items.filter(i => isGastoItem(i) && isFijo(i)).map(i => ({ n:partirEmoji(i.name).name, s:R.r[i.id] || 0, b:itemBudget(pl, i, p) })), faltan = fijos.filter(x => !fijoPaid(x.s, x.b) && x.b > x.s);
  const suma = (l, f) => l.reduce((a, x) => a + f(x), 0), dias = daysIn(p) - todayIdx(p);
  const h = [[actual ? 'Llevas en total' : 'Gastaste en total', money(total.s), actual && total.h != null ? 'ideal a hoy ' + money(redondo(total.h * total.b)) : 'de ' + money(total.b)],
    actual ? ['Fijos por pagar', money(suma(faltan, x => x.b - x.s)), faltan.length ? esc(faltan.map(x => x.n).join(', ')) : fijos.length ? 'ya están todos' : 'tu plan no tiene'] : ['Pagos fijos', money(suma(fijos, x => x.s)), plural(fijos.filter(x => x.s > 0).length, 'pagado', 'pagados')],
    ['Fuera del plan', money(R.out), R.out > 0 ? 'sin presupuesto' : 'nada por fuera', R.out > 0],
    actual ? ['Para el cierre', plural(dias, 'día', 'días'), 'cierra el ' + fmtShort(p.end)] : ['Con tus ahorros', money(R.fromSaved), 'no descuenta del plan']];
  return '<div class="mes-h">' + h.map(([n, v, s, ojo]) => '<div><span>' + n + '</span><b class="num' + (ojo ? ' warn' : '') + '">' + v + '</b><small title="' + s + '">' + s + '</small></div>').join('') + '</div>';
}
function mesCard(p){
  const d = mesDatos(p), today = iso(new Date()), isCurrent = today >= p.s && today <= p.e, N = daysIn(p), ti = todayIdx(p), budget = expenseBudgetTotal(p);
  const pl = planFor(p), R = pl ? planReal(pl, p) : null;
  const left = budget <= 0 ? 0 : pl ? planQueda(pl, p, R) : budget - dailyExp(p, true).reduce((a, v) => a + v, 0);
  /* qué mide el arco: el avance de los presupuestos; sin presupuesto, la parte de lo que entró que ya salió */
  const modo = budget > 0 ? 'presupuesto' : d.inc > 0 ? 'ingresos' : null;
  const usado = modo === 'presupuesto' ? (budget - left) / budget : modo === 'ingresos' ? d.exp / d.inc : 0, pct = Math.round(usado * 100);
  /* con presupuestos el estado compara con el día, como cada rubro (rubroEstado): lo variable contra lo que tocaría hoy; los pagos fijos
     no cuentan en el ritmo porque se pagan de una vez. Cerrado, solo importa si se cumplió */
  const vari = pl ? varBudget(pl, p) : budget, sv = pl ? pl.items.filter(i => isGastoItem(i) && !isFijo(i)).reduce((a, i) => a + (R.r[i.id] || 0), 0) : budget - left;
  const est = !modo ? ['', ''] : modo === 'presupuesto' ? (left < 0 ? ['mal', 'Te pasaste'] : !isCurrent ? ['bien', 'Cumpliste'] : sv > vari * (ti + 1) / N * 1.1 ? ['ojo', 'Vas rápido'] : ['bien', 'Equilibrado']) : pct <= 60 ? ['bien', 'Equilibrado'] : pct <= 85 ? ['ojo', 'Alto'] : pct <= 100 ? ['mal', 'Muy alto'] : ['mal', 'Te pasaste'];
  let h = '<section class="card mes-c"><div class="card-h"><h2>Cómo va el mes</h2><span class="pill">' + (isCurrent ? 'Día ' + (ti + 1) + ' de ' + N : 'Cerrado') + '</span></div>';
  if (pl && modo === 'presupuesto') {
    const caras = ruedaCaras(pl, p, R, budget, left, est); h += ruedaHtml(caras);
    if (isDesk()) return h + mesHechos(pl, p, R, caras[0], isCurrent) + '</section>';
  }
  else if (modo) { const sobra = usado > 1, big = sobra ? Math.max(1, pct - 100) : 100 - pct, [de, sob] = modo === 'ingresos' ? ['de lo que entró', 'más de lo que entró'] : ['del presupuesto', 'sobre el presupuesto']; /* cortos: deben caber dentro del arco a 320 px */
    h += '<div class="mes-g">' + mesArco(usado) + '<div class="gv"><span class="pct num">' + big + '%</span><span class="cs">' + (sobra ? sob : de + (isCurrent ? ' te queda' : ' te quedó')) + '</span><em class="est ' + est[0] + '">' + est[1] + '</em></div></div>'; }
  else h += '<p class="insight" style="margin:0">Cuando tengas un plan o registres ingresos, aquí verás cuánto te queda.</p>';
  /* lo que queda para gastar según tu plan, con lo que falta por pagar de fijos */
  if (budget > 0 && isCurrent) {
    const daysLeft = N - ti;
    const fx = !pl ? [] : pl.items.filter(i => isFijo(i) && !fijoPaid(R.r[i.id] || 0, itemBudget(pl, i, p))).map(i => ({ i, f:Math.max(0, itemBudget(pl, i, p) - (R.r[i.id] || 0)) })).filter(x => x.f > 0);
    const fijoLeft = fx.reduce((a, x) => a + x.f, 0);
    h += '<div class="mes-queda"><span>Puedes gastar según tu plan</span><b class="num' + (left < 0 ? ' neg' : '') + '">' + (left < 0 ? '−' : '') + money(Math.abs(left)) + '</b><small>' + daysLeft + (daysLeft === 1 ? ' día' : ' días') + ' para el cierre</small></div>' +
      (fijoLeft > 0 ? '<p class="note" style="padding:0;margin:0">Incluye ' + money(fijoLeft) + ' de pagos fijos por hacer (' + esc(fx.map(x => x.i.name).join(', ')) + ').</p>' : '') +
      (R && (R.out > 0 || R.fromSaved > 0) ? '<p class="note" style="padding:0;margin:0">' + (R.out > 0 ? 'Fuera del plan: <b class="warn">' + money(R.out) + '</b>' : '') + (R.out > 0 && R.fromSaved > 0 ? ' · ' : '') + (R.fromSaved > 0 ? 'pagado con tus ahorros: ' + money(R.fromSaved) : '') + '</p>' : '');
  }
  return h + '</section>';
}
