/* ---------- Tablero: las pestañas en computador ----------
   Todas comparten la misma cuadrícula: el título con sus acciones (tbCab), cuatro cifras en carpetas (tbCifras) y filas de
   tarjetas de igual alto (tbFila). Lo que no cabe en una tarjeta queda tras "Ver más" (tbAjustar): ninguna crece más que sus vecinas ni se desliza por dentro.
   Aquí solo se organiza; los cálculos y las gráficas son los del celular. Las usa render() en inicio.js.
   Decidir (decidir.js) y Ajustes (ajustes.js) ya traen sus dos paneles y usan los mismos estilos (sección 9 de styles.css) */
const tbCab = (titulo, acciones, sub) => '<div class="hello con"><div><h1>' + titulo + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (acciones ? '<div class="tb-acc">' + acciones + '</div>' : '') + '</div>';
/* cifra clave en su carpeta: nombre, valor y una línea de contexto; con attrs se puede tocar */
function tbCifra(color, nombre, valor, sub, attrs){
  const tag = attrs ? 'button' : 'div';
  return '<' + tag + (attrs ? ' type="button" ' + attrs : '') + ' class="folder tile c-' + color + '"><span class="fn">' + nombre + '</span><b class="num">' + valor + '</b><span class="fn num">' + (sub || '&nbsp;') + '</span>' + (attrs ? '<span class="tgo">' + CHEV + '</span>' : '') + '</' + tag + '>';
}
const tbCifras = l => '<div class="tiles tb-k">' + l.join('') + '</div>';
/* fila de tarjetas de igual alto; las vacías no ocupan lugar. cls: 'dos-uno' (la primera al doble) o 'libre' (el alto de la más alta) */
const tbFila = (l, cls) => { l = l.filter(Boolean); return l.length ? '<div class="tb-f n' + l.length + (cls ? ' ' + cls : '') + '">' + l.join('') + '</div>' : ''; };
/* varias tarjetas pequeñas como secciones de una sola */
const tbJunta = (titulo, lado, partes, vacio) => { const h = partes.filter(Boolean).join('');
  return '<section class="card tb-j"><div class="card-h"><h2>' + titulo + '</h2>' + (lado || '') + '</div>' + (h ? '<div class="tb-js">' + h + '</div>' : '<div class="empty">' + vacio + '</div>') + '</section>'; };
/* un tema de Por atender en su propio bloque, con el ícono que lleva en la bandeja del celular (ATEN_ICO); en naranja si algo venció */
const tbAviso = (k, h, vencio) => h ? '<div class="tb-av"><span class="tb-avi' + (vencio ? ' ya' : '') + '" aria-hidden="true">' + ATEN_ICO[k] + '</span>' + h + '</div>' : '';
const tbVs = (v, antes) => { if (!antes) return ''; const d = Math.round((v - antes) / antes * 100); return d ? (d > 0 ? '↑ ' : '↓ ') + Math.abs(d) + '% frente al anterior' : 'igual al anterior'; };
/* un rubro en una fila: nombre, lo que queda, la barra y el porcentaje. Tocarlo abre su detalle a la derecha */
function tbRubro(pl, i, p, R){
  const e = rubroEstado(pl, i, p, R, true);
  return '<button type="button" class="tb-r" ' + (e.g ? 'data-pbud="' : 'data-pitem="') + esc(i.id) + '"><span class="ico sm" aria-hidden="true">' + esc(e.ico) + '</span><span class="nm">' + esc(partirEmoji(i.name).name) + '</span><span class="am num ' + e.cls + '">' + e.msg + '</span>' + rubroBarra(e) + '</button>';
}

function tbInicio(p){
  const m = mesDatos(p), pl = planFor(p), ahorro = Math.min(mesAhorro(p), Math.max(0, m.queda));
  let x = null; try { x = ui.offset ? null : alcanzaDatos(); } catch (_) {} /* igual que alcanzaFila: si falla, no impide abrir */
  const k4 = x ? tbCifra(x.margen < 0 ? 'main' : 'gray2', '¿Me alcanza?', (x.margen < 0 ? '−' : '') + money(Math.abs(x.margen)), x.margen < 0 ? 'No, te faltan' : 'Sí, te sobran', 'data-alcanza')
    : tbCifra('gray2', 'Ahorraste', money(ahorro), m.inc ? pctDe(ahorro, m.inc) + '% de lo que entró' : '', 'data-mesver="queda"');
  let bud = '';
  if (pl) { const R = planReal(pl, p), pct = i => (R.r[i.id] || 0) / (itemBudget(pl, i, p) || 1);
    /* primero lo que más se ha usado; los pagos fijos ya hechos van al final */
    const l = pl.items.filter(isGastoItem).map(i => ({ i, v:pct(i), fin:isFijo(i) && fijoPaid(R.r[i.id] || 0, itemBudget(pl, i, p)) })).sort((a, b) => a.fin - b.fin || b.v - a.v);
    bud = '<section class="card"><div class="card-h"><h2>Tus presupuestos</h2><button class="pill" data-go="plan">Plan</button></div><div>' + l.map(z => tbRubro(pl, z.i, p, R)).join('') + '</div></section>'; }
  const atender = tbJunta('Por atender', '',
    [tbAviso('inbox', inboxCard()), tbAviso('pend', pendingCard()), tbAviso('moves', movesCard()), tbAviso('aviso', iaBanner() || diaPagoBanner() || interesesBanner() || aiNudges()), tbAviso('aviso', recapAviso()), tbAviso('sem', semanasCard()),
      tbAviso('bill', billsCard(), billList().some(x => !x.c.cy.paid && x.c.state === 'vencida')), tbAviso('prox', upcomingCard()), tbAviso('deuda', deudasInicio(p))], 'Todo al día: no hay nada pendiente.');
  return tbCab('Hola' + (userName() ? ', ' + esc(userName()) : ''), smartPill()) + offlineBanner() +
    (!S.demo ? '' : '<div class="banner"><span><b>Datos de ejemplo.</b> Tus categorías y cuentas con movimientos ficticios.</span><button class="btn sm" data-go="ajustes" data-sec="datos">Importar mi respaldo</button></div>') +
    tbCifras([tbCifra('gray', 'Entró', money(m.inc), tbVs(m.inc, m.antes.inc), 'data-mesver="ingreso"'), tbCifra('gray', 'Salió', money(m.exp), tbVs(m.exp, m.antes.exp), 'data-mesver="gasto"'),
      tbCifra(m.queda < 0 ? 'main' : 'hero', m.queda < 0 ? 'Gastaste de más' : m.actual ? 'Te queda' : 'Te quedó', money(Math.abs(m.queda)), m.actual ? 'día ' + (m.ti + 1) + ' de ' + m.N : 'periodo cerrado', 'data-mesver="queda"'), k4]) +
    tbFila([mesCard(p), bud, atender]) +
    tbFila([movsDesk(p, S.transactions.filter(t => inP(t, p) && !hiddenTx(t))), cuentasMini(p, 8)], 'dos-uno movs');
}

function tbPlan(p){
  const pl = planFor(p); if (!pl) return vPlan(p);
  const R = planReal(pl, p), today = iso(new Date()), cur = today >= p.s && today <= p.e, left = planQueda(pl, p, R), libre = pl.income - planTotal(pl), prox = planesOrden().find(v => v.start > p.e);
  const clase = (k, its) => its.length ? '<section class="card"><div class="card-h"><h2>' + k + '</h2><span class="aside num">' + money(its.reduce((a, i) => a + i.amount, 0)) + '</span></div><div class="tb-rs" style="--n:' + Math.min(its.length, 3) + '">' + its.map(i => tbRubro(pl, i, p, R)).join('') + '</div></section>' : '';
  return tbCab('Plan', '<button class="pill" data-pvers>' + esc(pl.name || 'Plan') + ' · Mis planes</button><button class="pill" data-pedit>Editar</button><button class="pill" data-padd>+ Rubro</button>' + (cur ? '<button class="pill solid" data-go="decidir">Acomodar en Decidir</button>' : ''),
      cur && prox ? 'Desde el ' + fechaLarga(prox.start) + ': ' + esc(prox.name || 'Plan') : '') + planVistas() +
    tbCifras([tbCifra(left < 0 ? 'main' : 'hero', cur ? 'Te queda por gastar' : 'Quedó sin gastar', signo(left), cur ? 'día ' + (todayIdx(p) + 1) + ' de ' + daysIn(p) : 'periodo cerrado'), tbCifra('gray', 'Ingreso del plan', money(pl.income), 'cada mes'),
      tbCifra('gray', 'Ha entrado', money(R.inc), pl.income ? pctDe(R.inc, pl.income) + '% de lo planeado' : ''), tbCifra(libre < 0 ? 'main' : 'gray2', libre < 0 ? 'Asignas de más' : 'Sin asignar', money(Math.abs(libre)), libre ? (libre < 0 ? 'supera tu ingreso' : 'aún sin destino') : 'todo tiene destino')]) +
    /* cada clasificación a lo ancho, como los grupos de Cuentas: se ven todos sus rubros sin una columna más larga que otra */
    CLS.map(([k]) => clase(k, pl.items.filter(i => i.cls === k))).join('') + clase('Otros', pl.items.filter(i => !CLS.some(c => c[0] === i.cls))) +
    tbFila([repartirCard(pl, p, R, cur) || tbJunta('Repartir el sueldo', '', [], 'Todo repartido: cada cuenta recibió lo de su plan.'),
      tbJunta('Fuera del plan', '<span class="aside num">' + money(R.out) + '</span>', [fueraPlanCard(R), excCard(pl, p, R)], 'Todo tu gasto cae dentro de algún rubro.'), metasCard()], 'baja');
}

/* Análisis: cada vista mira un solo lapso (el periodo, el último año o los movimientos uno a uno) y adentro cada apartado
   (apartado, en analisis.js) junta las gráficas que responden una misma pregunta. Una gráfica nueva entra en el apartado que le toca, nunca suelta */
const TB_ANALISIS = { periodo:['Periodo', tbPeriodo], historia:['Último año', tbHistoria], movs:['Movimientos', () => tbFila([xExplorer()], 'larga lista')] };
function tbAnalisis(p){
  const v = TB_ANALISIS[ui.anv] ? ui.anv : 'periodo';
  return tbCab('Análisis', Object.entries(TB_ANALISIS).map(([k, [n]]) => '<button type="button" class="pill' + (k === v ? ' solid' : '') + '" data-anv="' + k + '" aria-pressed="' + (k === v) + '">' + n + '</button>').join('')) + TB_ANALISIS[v][1](p);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-anv]'); if (!b) return; ui.anv = b.dataset.anv; go('analisis'); });
function tbPeriodo(p){
  const m = mesDatos(p), ahorro = Math.min(mesAhorro(p), Math.max(0, m.queda)), top = Object.entries(spentByParent(p, 'gasto')).sort((a, b) => b[1].total - a[1].total)[0], c = top && cat(top[0]);
  const de = v => m.inc ? pctDe(v, m.inc) + '% de lo que entró' : '';
  return tbCifras([tbCifra('main', 'Gastaste', money(m.exp), tbVs(m.exp, m.antes.exp) || de(m.exp), 'data-mesver="gasto"'), tbCifra('hero', 'Ahorraste', money(ahorro), de(ahorro), 'data-mesver="queda"'),
      tbCifra('gray2', m.queda < 0 ? 'Faltó' : 'Se mantiene', money(Math.abs(m.queda - ahorro)), de(Math.abs(m.queda - ahorro)), 'data-mesver="queda"'),
      tbCifra('gray', 'En lo que más gastas', c ? esc(c.name) : 'Sin gastos', top ? money(top[1].total) + ' · ' + pctDe(top[1].total, m.exp) + '%' : '')]) +
    apartado(...AP.vas(p), tbFila([mismoDiaCard(p), chartRitmo(p)], 'alta uno-dos')) +
    apartado(...AP.va(), tbFila([chartCategorias(p), cuidaCard(p)], 'dos-uno mapa')) +
    apartado(...AP.dias(), tbFila([chartCalendario(p), diasCaros(p, 6)], 'dias')) +
    (planFor(p) ? '' : apartado('Presupuestos', '¿Cuánto le queda a cada uno?', tbFila([chartPresupuestos(p)], 'libre')));
}

function tbHistoria(){
  /* promedios de los periodos cerrados con ingresos: los mismos que muestran las gráficas */
  const ts = []; for (let o = xCuantos() - 1; o >= 0; o--) { const q = period(ui.offset - o), t = totals(q); if (t.inc && q.e < iso(new Date())) ts.push(t); }
  const prom = f => ts.length ? ts.reduce((a, t) => a + f(t), 0) / ts.length : 0, b = balances(), pat = S.accounts.filter(a => !a.hidden).reduce((s, a) => s + (b[a.id] || 0), 0), sub = ts.length ? 'promedio de ' + plural(ts.length, 'periodo', 'periodos') : 'sin periodos cerrados';
  const e = prom(t => t.inc), g = prom(t => t.exp);
  return tbCifras([tbCifra('hero', 'Patrimonio hoy', signo(pat), 'ya descontadas tus deudas'), tbCifra('gray', 'Entra al mes', money(e), sub), tbCifra('gray', 'Sale al mes', money(g), sub), tbCifra(e < g ? 'main' : 'gray2', e < g ? 'Falta al mes' : 'Queda al mes', money(Math.abs(e - g)), e ? pctDe(Math.abs(e - g), e) + '% de lo que entra' : sub)]) +
    apartado('Categorías', '¿Cómo cambia lo que gastas en cada una?', tbFila([xMonthly()], 'larga')) + apartado('Lo que te queda', '¿Cuánto sobra cada mes?', tbFila([quedaCard()], 'ancha')) +
    apartado('Patrimonio', '¿Está creciendo y en qué cuentas?', tbFila([patrimonioCard()], 'ancha') + tbFila([xWorth()], 'larga partida')) + (c => c ? tbFila([c], 'libre') : '')(recapCard());
}

function tbCuentas(){
  const b = balances(), d = dispDatos(b), C = deudaAcc('cobrar'), debes = debesTotal(b), teDeben = C ? Math.max(0, b[C.id] || 0) : 0, tcs = S.accounts.filter(a => isCard(a) && !a.hidden), tc = tcs.reduce((s, a) => s - (b[a.id] || 0), 0);
  const { n, html } = cuentasCarpetas(b);
  return tbCab('Cuentas', '<button type="button" class="btn sm" data-newacc>+ Nueva</button>') +
    tbCifras([tbCifra('gray', 'Patrimonio', signo(d.patrimonio), plural(n, 'cuenta activa', 'cuentas activas')), tbCifra('hero', 'Disponible', signo(d.total), d.marcadas + ' de ' + d.todas + ' cuentas suman'),
      tbCifra(tc > 0 ? 'main' : 'gray', 'Debes en tarjetas', money(Math.max(0, tc)), tcs.length ? plural(tcs.length, 'tarjeta', 'tarjetas') : 'sin tarjetas'), tbCifra('gray2', 'Te deben', money(teDeben), debes ? 'y debes ' + money(debes) : 'no debes nada', 'data-dhoja')]) +
    tbFila([dispDetalle(b), cardSummary() ? '<div class="tb-pila">' + cardSummary() + '</div>' : '', '<div class="tb-pila">' + cuadrarFila() + deudasCard() + '</div>'], 'libre') + html;
}

/* la conversación a la izquierda, suelta en la página como en el celular; a la derecha lo de hoy, siempre a la vista */
function tbAsistente(){
  const lado = '<aside class="tb-lado">' + paraHoyCard() + aiCard() + '</aside>', con = aiOn() && !S.demo;
  return tbCab('Asistente') + '<div class="tb-as">' + (con ? chatCard() : '<section class="card"><div class="card-h"><h2>Conversa</h2></div><div class="empty">La conversación funciona cuando inicias sesión con tu cuenta. Tus datos de ejemplo no se le envían.</div></section>') + lado + '</div>';
}
/* solo se mueve la página, nunca una tarjeta por dentro (Yeferson lo pidió: en el portátil el panel táctil se quedaba en los
   recuadros). Cada tarjeta muestra las filas completas que le caben; "Ver más" abre toda su fila, y todas siguen parejas */
const TB_FILAS = '.tb-f:not(.libre):not(.larga),.dc-lado', tbClave = i => ui.view + (ui.view === 'analisis' ? ui.anv || '' : '') + i;
ui.tbv = ui.tbv || {}; /* fila abierta → la tarjeta donde se tocó, que lleva el "Ver menos" */
/* esconde desde el final lo que pasa del límite; una lista o una sección se recorta por dentro. Las gráficas nunca se quitan. Devuelve cuántas filas quitó */
function tbCorta(el, lim){
  const l = [...el.children].map(e => ({ e, r:e.getBoundingClientRect() })).filter(x => x.r.height && !x.e.matches('.chart,.legend,.cifras,.card-h,.tb-avi')), fuera = l.filter(x => x.r.bottom > lim);
  let n = 0;
  for (const { e, r } of fuera) {
    if (r.top < lim - 40 && e.matches('div:not([class]),section,.minis,.tb-js,.tb-av,#mtbody')) { const k = tbCorta(e, lim); n += k; if (k && [...e.children].some(x => x.offsetHeight && !x.matches('.tb-no,.card-h,.tb-avi'))) continue; n -= k; }
    e.classList.add('tb-no'); n++;
  }
  return n;
}
function tbAjustar(){
  ritmoAjustar();
  if (!isDesk()) return;
  anchasAjustar();
  document.querySelectorAll('.tb-no').forEach(e => e.classList.remove('tb-no')); document.querySelectorAll('.tb-corta').forEach(c => { c.classList.remove('tb-corta'); c.style.minHeight = ''; }); document.querySelectorAll('.tb-mas').forEach(e => e.remove());
  document.querySelectorAll(TB_FILAS).forEach((f, i) => {
    const k = tbClave(i), abierta = k in ui.tbv, cs = [...f.children].filter(c => c.matches('.card')).slice(0, f.matches('.dc-lado') ? 1 : 9);
    f.classList.toggle('abierta', abierta);
    const boton = (c, t, d) => c.insertAdjacentHTML('beforeend', '<button type="button" class="tb-mas" ' + d + '>' + t + '</button>');
    if (abierta) { const c = cs[ui.tbv[k]] || cs[0]; if (c) boton(c, 'Ver menos', 'data-tbmenos="' + k + '"'); return; }
    cs.forEach((c, j) => {
      if (c.matches('.mes-c')) return; /* es una gráfica con sus cifras */
      const caja = c.getBoundingClientRect(), lim = caja.bottom - parseFloat(getComputedStyle(c).paddingBottom);
      if (![...c.children].some(e => { const r = e.getBoundingClientRect(); return r.height && r.bottom > lim + 2; })) return;
      const n = tbCorta(c, lim - 36), movs = c.id === 'movs' && !ui.txq; if (!n) return;
      c.classList.add('tb-corta'); c.style.minHeight = caja.height + 'px'; /* conserva el alto que tenía sin recortar */
      const temas = c.querySelectorAll('.tb-av.tb-no').length; /* Por atender: cuántos temas quedaron sin verse */
      boton(c, movs ? 'Ver los ' + MV.txs.length + ' en Análisis' : temas ? 'Ver ' + plural(temas, 'tema más', 'temas más') : c.matches('.tb-j') ? 'Ver todo' : 'Ver ' + n + ' más', movs ? 'data-tbmovs' : 'data-tbmas="' + k + '" data-j="' + j + '"');
    });
  });
}
/* "Ver más" y "Ver menos": la fila se descubre y lo de abajo se corre a la par, desde donde estaba (antes: su alto anterior) */
function tbCorrer(f, antes){
  const dif = f.offsetHeight - antes; if (!dif || SIN_MOV.matches || !f.animate) return;
  const o = { duration:400, easing:CURVA };
  if (dif > 0) f.animate([{ clipPath:'inset(0 0 ' + dif + 'px 0)' }, { clipPath:'inset(0)' }], o);
  for (let n = f.nextElementSibling; n; n = n.nextElementSibling) n.animate([{ transform:'translateY(' + -dif + 'px)' }, { transform:'none' }], o);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.tb-mas'); if (!b) return; const d = b.dataset, f = b.closest(TB_FILAS);
  if (d.tbmovs !== undefined) { ui.xf = { ...xDefaults(), from:MV.p.s, to:MV.p.e, type:ui.txf && ui.txf !== 'todos' ? ui.txf : '', acc:ui.accFilter || '' }; ui.anv = 'movs'; return go('analisis'); }
  if (d.tbmas) ui.tbv[d.tbmas] = +d.j; else delete ui.tbv[d.tbmenos];
  const antes = f.offsetHeight; tbAjustar(); if (f.getBoundingClientRect().top < 64) f.scrollIntoView({ block:'start' }); tbCorrer(f, antes);
});
{ let t = 0; window.addEventListener('resize', () => { cancelAnimationFrame(t); t = requestAnimationFrame(tbAjustar); }); }
if (document.fonts) document.fonts.ready.then(() => tbAjustar());
const TABLERO = { inicio:tbInicio, analisis:tbAnalisis, plan:tbPlan, asistente:tbAsistente, cuentas:tbCuentas };
