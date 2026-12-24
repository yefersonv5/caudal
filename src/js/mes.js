/* El mes en tres carpetas (Inicio): lo que entró (verde), lo que salió (coral) y lo que queda (lila).
   Tocar una abre su detalle (mesSheet). El círculo con el porcentaje y si el periodo va bien o mal vive en Análisis (mesCirculo). */
const pctDe = (v, base) => base > 0 ? Math.round(v / base * 100) : 0;
const ICO = d => '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICO_BILLETERA = ICO('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>');
/* carpeta: el ícono en un círculo negro, la cifra grande y su nombre; con attrs se puede tocar y lleva una flecha */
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
/* cómo va: compara lo gastado con los días que han pasado (la misma cuenta del ritmo ideal) */
function mesEstado(m){
  if (!m.inc) return { k:'', t:'Sin ingresos', d:m.exp ? 'Registra lo que entró para saber cómo vas.' : 'Aún no hay movimientos en este periodo.' };
  if (m.exp > m.inc) return { k:'mal', t:m.actual ? 'Vas mal' : 'Cerró mal', d:(m.actual ? 'Llevas ' : 'Gastaste ') + '<b>' + money(m.exp - m.inc) + '</b> más de lo que entró.' };
  if (!m.actual) return { k:'bien', t:'Cerró bien', d:'Te quedó el <b>' + (100 - m.pct) + '%</b> de lo que entró.' };
  const dia = Math.round((m.ti + 1) / m.N * 100);
  return m.exp - m.inc * (m.ti + 1) / m.N > m.inc * .02
    ? { k:'ojo', t:'Con cuidado', d:'Va el ' + dia + '% de los días y ya gastaste el <b>' + m.pct + '%</b>.' }
    : { k:'bien', t:'Vas bien', d:'Va el ' + dia + '% de los días y has gastado el <b>' + m.pct + '%</b>.' };
}
const vsAntes = (v, antes, actual) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100);
  return (Math.abs(d) < 1 ? 'igual que' : Math.abs(d) + '% ' + (d > 0 ? 'más' : 'menos') + ' que') + ' el periodo anterior' + (actual ? ' a hoy' : ''); };
function mesTiles(p){
  const m = mesDatos(p);
  return '<section class="mes"><div class="tiles">' +
    carpeta('green', tipoIcono('ingreso', 20), money(m.inc), 'Entró', 'data-mesver="ingreso"') +
    carpeta('coral', tipoIcono('gasto', 20), money(m.exp), 'Salió', 'data-mesver="gasto"') +
    carpeta((m.queda >= 0 ? 'lila' : 'ambar') + ' wide', ICO_BILLETERA, money(Math.abs(m.queda)), m.queda >= 0 ? (m.actual ? 'Te queda' : 'Te quedó') : m.inc ? 'Gastaste de más' : 'Gastado sin ingresos registrados', 'data-mesver="queda"') +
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
      '<div>' + dato('Entró', money(m.inc, true), 'pos') + dato('Salió', signo(-m.exp), 'gas') + (m.queda > 0 ? dato('Pasaste a tus ahorros', money(ahorro)) + dato('Se mantiene en tus cuentas', money(m.queda - ahorro)) : '') + '</div>' +
      (pl && m.actual ? '<div class="field"><span class="label">Según tu plan</span><div>' + dato('Te queda para gastar', signo(libre), libre < 0 ? 'neg' : '') + dato('Para el cierre', plural(m.dias, 'día', 'días')) +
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
  h += '<div>' + (gasto ? dato('Promedio por día', money(total / (m.ti + 1))) + dato('Día de más gasto: ' + fmtShort(parseISO(dia[0])), money(dia[1])) : '') + dato((gasto ? 'Gasto' : 'Ingreso') + ' más grande: ' + esc(max.note || 'sin comentario'), money(max.amount)) + '</div>' +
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
/* el círculo del periodo (Análisis): dos anillos a la misma escala. Afuera lo que entró (verde); adentro lo que salió
   (rojo) y lo que queda (lila). Si salió más de lo que entró, al anillo de afuera le falta un pedazo: es lo que faltó (ámbar). */
function mesCirculo(p){
  const m = mesDatos(p), e = mesEstado(m), tope = Math.max(m.inc, m.exp), vs = vsAntes(m.exp, m.antes.exp, m.actual);
  /* tramo de un anillo de a hasta b (de 0 a 1), con puntas redondas; deja aire entre tramos sin cambiar la proporción a la vista */
  const anillo = (r, g, tramos) => { const L = 2 * Math.PI * r, l = tramos.filter(t => t.v > 0), aire = l.length > 1 ? (g + 5) / L : 0; let a = 0;
    return '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + PAL.velo(.07) + '" stroke-width="' + g + '"/>' + l.map(({ v, c }) => { const x = v / tope, largo = Math.max(.001, x - aire), ini = a + (x - largo) / 2; a += x;
      return l.length > 1 ? '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + g + '" stroke-linecap="round" stroke-dasharray="' + (largo * L).toFixed(1) + ' ' + L.toFixed(1) + '" transform="rotate(' + (ini * 360 - 90).toFixed(1) + ' 100 100)"/>' : '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="' + g + '"/>'; }).join(''); };
  const dat = (k, cls, n, v, x) => '<button type="button" class="c-' + cls + '" data-mesver="' + k + '"><span>' + n + '</span><b class="num">' + v + '</b><small>' + x + '</small></button>';
  const pc = v => m.inc ? pctDe(v, m.inc) + '%' : '–', sobra = m.queda >= 0;
  return '<section class="card circ"><div class="card-h"><h2>Cómo va el periodo</h2><em class="est ' + e.k + '">' + e.t + '</em></div>' +
    '<svg viewBox="0 0 200 200" role="img" aria-label="' + (m.inc ? 'Salió el ' + m.pct + '% de lo que entró' : 'Sin ingresos en el periodo') + '">' +
    anillo(90, 9, [{ v:m.inc, c:PAL.verde }, { v:sobra ? 0 : -m.queda, c:PAL.ambar }]) + anillo(70, 19, [{ v:m.exp, c:PAL.coral }, { v:sobra ? m.queda : 0, c:PAL.lila }]) +
    '<text x="100" y="' + (m.inc ? 108 : 112) + '" text-anchor="middle" class="cp">' + (m.inc ? m.pct + '%' : '–') + '</text>' + (m.inc ? '<text x="100" y="126" text-anchor="middle" class="cs">gastado</text>' : '') + '</svg>' +
    '<div class="circ-l">' + dat('ingreso', 'green', 'Entró', money(m.inc), m.inc ? '100%' : '–') + dat('gasto', 'coral', 'Salió', money(m.exp), pc(m.exp)) + dat('queda', sobra ? 'lila' : 'ambar', sobra ? 'Queda' : 'Faltó', money(Math.abs(m.queda)), pc(Math.abs(m.queda))) + '</div>' +
    '<p class="insight">' + e.d + (vs ? ' Gasto: ' + vs + '.' : '') + '</p></section>';
}
