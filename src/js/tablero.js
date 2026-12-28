/* ---------- Tablero: las pestañas en computador ----------
   Todas comparten la misma cuadrícula: el título con sus acciones (tbCab), cuatro cifras en carpetas (tbCifras) y filas de
   tarjetas de igual alto (tbFila). Lo que no cabe en una tarjeta se desliza por dentro: ninguna crece más que sus vecinas.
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
    [inboxCard(), pendingCard(), movesCard(), iaBanner() || diaPagoBanner() || interesesBanner() || cuadreReminder() || aiNudges(), billsCard(), upcomingCard(), deudasInicio(p)], 'Todo al día: no hay nada pendiente.');
  return tbCab('Hola' + (userName() ? ', ' + esc(userName()) : ''), smartPill()) + offlineBanner() +
    (!S.demo ? '' : '<div class="banner"><span><b>Datos de ejemplo.</b> Tus categorías y cuentas con movimientos ficticios.</span><button class="btn sm" data-go="ajustes" data-sec="datos">Importar mi respaldo</button></div>') +
    tbCifras([tbCifra('gray', 'Entró', money(m.inc), tbVs(m.inc, m.antes.inc), 'data-mesver="ingreso"'), tbCifra('gray', 'Salió', money(m.exp), tbVs(m.exp, m.antes.exp), 'data-mesver="gasto"'),
      tbCifra(m.queda < 0 ? 'main' : 'hero', m.queda < 0 ? 'Gastaste de más' : m.actual ? 'Te queda' : 'Te quedó', money(Math.abs(m.queda)), m.actual ? 'día ' + (m.ti + 1) + ' de ' + m.N : 'periodo cerrado', 'data-mesver="queda"'), k4]) +
    tbFila([mesCard(p), bud, atender]) +
    tbFila([movsDesk(p, S.transactions.filter(t => inP(t, p) && !hiddenTx(t))), cuentasMini(p, 8)], 'dos-uno');
}

function tbPlan(p){
  const pl = planFor(p); if (!pl) return vPlan(p);
  const R = planReal(pl, p), today = iso(new Date()), cur = today >= p.s && today <= p.e, left = planQueda(pl, p, R), libre = pl.income - planTotal(pl), prox = planesOrden().find(v => v.start > p.e);
  const clase = (k, its) => its.length ? '<section class="card"><div class="card-h"><h2>' + k + '</h2><span class="aside num">' + money(its.reduce((a, i) => a + i.amount, 0)) + '</span></div><div>' + its.map(i => tbRubro(pl, i, p, R)).join('') + '</div></section>' : '';
  return tbCab('Plan', '<button class="pill" data-pvers>' + esc(pl.name || 'Plan') + ' · Mis planes</button><button class="pill" data-pedit>Editar</button><button class="pill" data-padd>+ Rubro</button>' + (cur ? '<button class="pill solid" data-go="decidir">Acomodar en Decidir</button>' : ''),
      cur && prox ? 'Desde el ' + fechaLarga(prox.start) + ': ' + esc(prox.name || 'Plan') : '') +
    tbCifras([tbCifra(left < 0 ? 'main' : 'hero', cur ? 'Te queda por gastar' : 'Quedó sin gastar', signo(left), cur ? 'día ' + (todayIdx(p) + 1) + ' de ' + daysIn(p) : 'periodo cerrado'), tbCifra('gray', 'Ingreso del plan', money(pl.income), 'cada mes'),
      tbCifra('gray', 'Ha entrado', money(R.inc), pl.income ? pctDe(R.inc, pl.income) + '% de lo planeado' : ''), tbCifra(libre < 0 ? 'main' : 'gray2', libre < 0 ? 'Asignas de más' : 'Sin asignar', money(Math.abs(libre)), libre ? (libre < 0 ? 'supera tu ingreso' : 'aún sin destino') : 'todo tiene destino')]) +
    tbFila([...CLS.map(([k]) => clase(k, pl.items.filter(i => i.cls === k))), clase('Otros', pl.items.filter(i => !CLS.some(c => c[0] === i.cls)))]) +
    tbFila([repartirCard(pl, p, R, cur) || tbJunta('Repartir el sueldo', '', [], 'Todo repartido: cada cuenta recibió lo de su plan.'),
      tbJunta('Fuera del plan', '<span class="aside num">' + money(R.out) + '</span>', [fueraPlanCard(R), excCard(pl, p, R)], 'Todo tu gasto cae dentro de algún rubro.'), metasCard()], 'baja');
}

/* Análisis se reparte en tres vistas para no cargar la pantalla ni el menú: el periodo, la historia y los movimientos */
const TB_ANALISIS = { periodo:['Periodo', tbPeriodo], historia:['Mes a mes', tbHistoria], movs:['Movimientos', () => tbFila([xExplorer()], 'larga lista')] };
function tbAnalisis(p){
  const v = TB_ANALISIS[ui.anv] ? ui.anv : 'periodo';
  return tbCab('Análisis', Object.entries(TB_ANALISIS).map(([k, [n]]) => '<button type="button" class="pill' + (k === v ? ' solid' : '') + '" data-anv="' + k + '" aria-pressed="' + (k === v) + '">' + n + '</button>').join('')) + TB_ANALISIS[v][1](p);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-anv]'); if (b) { ui.anv = b.dataset.anv; window.scrollTo(0, 0); render(); } });
function tbPeriodo(p){
  const m = mesDatos(p), ahorro = Math.min(mesAhorro(p), Math.max(0, m.queda)), top = Object.entries(spentByParent(p, 'gasto')).sort((a, b) => b[1].total - a[1].total)[0], c = top && cat(top[0]);
  const de = v => m.inc ? pctDe(v, m.inc) + '% de lo que entró' : '';
  return tbCifras([tbCifra('main', 'Gastaste', money(m.exp), tbVs(m.exp, m.antes.exp) || de(m.exp), 'data-mesver="gasto"'), tbCifra('hero', 'Ahorraste', money(ahorro), de(ahorro), 'data-mesver="queda"'),
      tbCifra('gray2', m.queda < 0 ? 'Faltó' : 'Se mantiene', money(Math.abs(m.queda - ahorro)), de(Math.abs(m.queda - ahorro)), 'data-mesver="queda"'),
      tbCifra('gray', 'En lo que más gastas', c ? esc(c.name) : 'Sin gastos', top ? money(top[1].total) + ' · ' + pctDe(top[1].total, m.exp) + '%' : '')]) +
    tbFila([chartRitmo(p), mismoDiaCard(p), chartCalendario(p)], 'alta') + tbFila([chartCategorias(p), chartPeriodos()], 'dos-uno mapa') + (planFor(p) ? '' : tbFila([chartPresupuestos(p)], 'libre'));
}

function tbHistoria(){
  /* promedios de los periodos cerrados con ingresos, hasta seis */
  const ts = []; for (let o = 1; o <= 6; o++) { const t = totals(period(ui.offset - o)); if (t.inc) ts.push(t); }
  const prom = f => ts.length ? ts.reduce((a, t) => a + f(t), 0) / ts.length : 0, b = balances(), pat = S.accounts.filter(a => !a.hidden).reduce((s, a) => s + (b[a.id] || 0), 0), sub = ts.length ? 'promedio de ' + plural(ts.length, 'periodo', 'periodos') : 'sin periodos cerrados';
  const e = prom(t => t.inc), g = prom(t => t.exp);
  return tbCifras([tbCifra('hero', 'Patrimonio hoy', signo(pat), 'ya descontadas tus deudas'), tbCifra('gray', 'Entra al mes', money(e), sub), tbCifra('gray', 'Sale al mes', money(g), sub), tbCifra(e < g ? 'main' : 'gray2', e < g ? 'Falta al mes' : 'Queda al mes', money(Math.abs(e - g)), e ? pctDe(Math.abs(e - g), e) + '% de lo que entra' : sub)]) +
    tbFila([xMonthly()], 'larga') + tbFila([xWorth()], 'larga partida');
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
/* al repintar la misma pestaña, cada tarjeta queda deslizada donde estaba. Devuelve la función que lo restaura */
const TB_DESLIZA = '.tb-f .card, .tb-f .card > div, .setmenu, .dc-lado > .card';
function tbPosicion(){
  const antes = isDesk() && document.querySelector('.view.v-' + ui.view) ? [...document.querySelectorAll(TB_DESLIZA)].map(e => e.scrollTop) : [];
  if (!antes.some(Boolean)) return () => {};
  return () => { const l = document.querySelectorAll(TB_DESLIZA); if (l.length === antes.length) antes.forEach((y, i) => { if (y) l[i].scrollTop = y; }); };
}
const TABLERO = { inicio:tbInicio, analisis:tbAnalisis, plan:tbPlan, asistente:tbAsistente, cuentas:tbCuentas };
