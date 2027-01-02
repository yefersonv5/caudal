/* Vistas: render general, filas de movimientos e Inicio (celular y tablero de computador). */
/* repinta al abrir o guardar una carpeta (data-ctaver, data-budver) o un grupo de cuentas (data-ctatog) sin que la pantalla
   salte: lo tocado queda a la misma altura. Si su pestaña ya había quedado arriba, fuera de la vista, la deja bajo la cabecera.
   Con debajo (se tocó más abajo y su pestaña no se ve), lo que queda quieto es lo que está debajo de ella.
   Lo que cambió crece o se recoge con suavidad */
function renderFijo(attr, id, debajo){
  const cajas = () => new Map([...document.querySelectorAll('[' + attr + ']')].map(e => { const el = e.closest('.folder,.ctag'), r = el.getBoundingClientRect();
    return [e.getAttribute(attr), { el, y:r.top, h:r.height, on:e.getAttribute('aria-expanded') === 'true' }]; }));
  const antes = cajas(), a = antes.get(id); render(); const ya = cajas(), z = ya.get(id);
  if (!a || !z) return;
  if (debajo && a.y < 0) return window.scrollBy(0, z.y + z.h - a.y - a.h);
  window.scrollBy(0, z.y - (a.y < 0 ? 90 : a.y));
  if (SIN_MOV.matches || !z.el.animate) return;
  /* una que se guarda arriba de la tocada cambia de una vez: animarla empujaría la pantalla */
  for (const [k, c] of ya) { const v = antes.get(k); if (v && v.on !== c.on && c.y >= z.y - 1) animarCaja(c, v); }
}
/* la carpeta abierta (de Cuentas o de Rubros, en Plan) se guarda al tocar cualquier parte de la página que no haga algo:
   dentro o fuera de ella. Los botones, campos y gráficas siguen con lo suyo */
document.addEventListener('click', e => {
  const b = document.querySelector('.cta.on [data-ctaver], .bfol.on [data-budver]');
  if (!b || !e.target.closest('#app') || e.target.closest('button, a, input, select, textarea, label, summary, [role="button"], [data-kind], [data-cid]')) return;
  const cta = 'ctaver' in b.dataset, r = b.closest('.folder').getBoundingClientRect(), id = cta ? b.dataset.ctaver : b.dataset.budver;
  if (cta) ui.cta = ''; else ui.bud = '';
  renderFijo(cta ? 'data-ctaver' : 'data-budver', id, e.clientY > r.bottom);
});
function animarCaja(c, v){
  const o = { duration:400, easing:CURVA }, el = c.el, f = v.el.cloneNode(true);
  /* encima, cómo se veía antes, que se desvanece */
  f.querySelectorAll('.fantasma').forEach(n => n.remove());
  for (const n of [f, ...f.querySelectorAll('*')]) for (const t of [...n.attributes]) if (/^(data-|id$|aria-)/.test(t.name)) n.removeAttribute(t.name);
  f.classList.add('fantasma'); f.classList.remove('moviendo'); f.setAttribute('aria-hidden', 'true'); f.inert = true; el.append(f); el.classList.add('moviendo');
  f.animate([{ opacity:1 }, { opacity:0 }], { duration:240, easing:'ease-out', fill:'forwards' });
  /* al abrir crece la altura; al guardar se recoge el espacio de abajo, para que el nombre no se mueva */
  const pb = parseFloat(getComputedStyle(el).paddingBottom);
  const m = c.on ? el.animate([{ height:v.h + 'px' }, { height:c.h + 'px' }], o) : el.animate([{ paddingBottom:pb + Math.max(0, v.h - c.h) + 'px' }, { paddingBottom:pb + 'px' }], o);
  m.onfinish = m.oncancel = () => { f.remove(); el.classList.remove('moviendo'); };
}
/* lo que hay en pantalla (en computador, lo que va bajo la cabecera) entra con suavidad al cambiar de pestaña, vista, sección de Ajustes o periodo;
   nunca al repintar lo mismo (guardar, filtrar, sincronizar) */
let vistaPintada = '';
function vistaEntra(){
  const k = [ui.view, ui.view === 'analisis' ? ui.anv || 'periodo' : '', ui.view === 'ajustes' ? ui.setSec || 'general' : '', enRecibos(), ui.offset].join('|'), nueva = vistaPintada && k !== vistaPintada; vistaPintada = k;
  if (nueva) $('#main .view').classList.add(isDesk() ? 'entra' : 'llega');
}
let diaPintado = ''; /* el día de lo que está en pantalla: si cambia, pull() repinta aunque no haya datos nuevos */
function render(){
  diaPintado = iso(new Date()); gestoVolver(ui.view === 'ajustes');
  if (billsAutoMatch()) setTimeout(save, 0);
  eyeSync();
  /* mientras llegan tus datos de la nube no se muestra nada que se pueda tocar ni registrar */
  document.body.classList.toggle('cargando', !!S.cargando);
  if (S.cargando) { $('#main').innerHTML = vCargando(); cloudIcon(); return; }
  const p = period(ui.offset);
  $('#plabel').textContent = pLabel(p);
  document.querySelectorAll('button[data-v]').forEach(b => b.dataset.v === ui.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  { const n = $('.nav-in'), i = ['inicio', 'analisis', 'cuentas', 'plan'].indexOf(ui.view); n.classList.toggle('sin', i < 0); if (i >= 0) n.style.setProperty('--i', i); } /* la píldora de la barra se desliza a la sección elegida */
  $('#pnav').style.visibility = (enRecibos() || ui.view === 'cuentas' || ui.view === 'ajustes' || ui.view === 'asistente' || ui.view === 'decidir' || (ui.view === 'analisis' && ui.anv === 'movs' && isDesk())) ? 'hidden' : 'visible';
  if (ui.view === 'decidir' && !isDesk()) ui.view = 'plan';
  /* en computador cada pestaña tiene su tablero (tablero.js). Una vista que ya no existe (como Personas) abre Inicio */
  const VISTAS = { inicio:vInicio, analisis:vAnalisis, plan:vPlan, asistente:vAsistente, decidir:vDecidir, cuentas:vCuentas, ajustes:vAjustes, ...(isDesk() ? TABLERO : {}) };
  if (!VISTAS[ui.view]) ui.view = 'inicio';
  tipHide();
  $('#main').innerHTML = '<div class="view v-' + ui.view + (isDesk() ? ' tb' : '') + '">' + (enRecibos() ? vRecibos() : VISTAS[ui.view](p)) + '</div>';
  if (ui.view === 'decidir') dcRefresh();
  tbAjustar(); vistaEntra(); atenderAlDia();
  cloudIcon();
  { const ss = document.getElementById('sidesync'); if (ss) { ss.textContent = ss.title = syncText(); ss.dataset.st = syncState; } }
  if (ui.view === 'ajustes' && ui.setFocus) { const i = document.getElementById('setq'); if (i) { i.focus(); const n = i.value.length; try { i.setSelectionRange(n, n); } catch (_) {} } }
  const pt = document.getElementById('ptitle'); if (pt) pt.textContent = { inicio:'Inicio', analisis:'Análisis', plan:'Plan', decidir:'Decidir', cuentas:'Cuentas', ajustes:'Ajustes' }[ui.view] || '';
}

/* pantalla de carga: la marca y un aviso. Si en 8 segundos no llegan los datos (sin internet o la nube
   no responde), ofrece reintentar; tus datos siguen en la nube */
let CARGA = { desde:0, t:null };
function vCargando(){
  if (!CARGA.desde) CARGA.desde = Date.now();
  const lento = Date.now() - CARGA.desde > 8000;
  if (!lento && !CARGA.t) CARGA.t = setTimeout(() => { CARGA.t = null; if (S.cargando) render(); }, 8100);
  return '<div class="view"><div class="cargando">' + $('.top .mark').outerHTML +
    (lento ? '<b>No pudimos traer tus datos</b><p class="insight">Están a salvo en tu nube. Revisa tu conexión y vuelve a intentar.</p><button class="btn" type="button" data-reintentar>Reintentar</button>'
      : '<b>Trayendo tus datos</b><p class="insight">Un momento…</p><span class="giro" aria-hidden="true"></span>') + '</div></div>';
}
document.addEventListener('click', e => { if (!e.target.closest('[data-reintentar]')) return; CARGA.desde = 0; render(); reintentarSesion(); pull(); });

/* insignia de repetir en la esquina del círculo: movimientos que se registran solos cada mes */
const REPITE = '<i class="rep" aria-label="Se repite"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg></i>';
const LUPA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
/* marcas junto al nombre: por mover, omitido, por confirmar o parte de un movimiento dividido */
const txMarcas = t => (t.pending ? '<em class="tagp">' + (t.type === 'transferencia' ? (movOmitido(t) ? 'omitido' : 'por mover') : 'por confirmar') + '</em>' : '') + (t.grp ? '<em class="tagd">÷ dividido</em>' : '');
function txRow(t){
  let icon, title, sub, amt; const cls = tipoCls(t.type);
  const a = accById(t.accountId);
  if (t.type === 'transferencia') {
    const b = accById(t.toAccountId);
    icon = '<div class="ico t-transferencia"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h12l-3-3M17 17H5l3 3"/></svg></div>';
    title = 'Transferencia'; sub = (a ? a.name : '?') + ' → ' + (b ? b.name : '?'); amt = money(t.amount);
  } else if (t.type === 'ajuste') {
    icon = '<div class="ico">±</div>'; title = t.src === 'cuadre' ? 'Cuadre de cuenta' : 'Ajuste de saldo'; sub = a ? a.name : ''; amt = money(t.amount, true);
  } else {
    const c = cat(t.categoryId), pc = parentOf(c);
    icon = '<div class="ico t-' + t.type + '">' + esc((c && c.emoji) || (pc && pc.emoji) || '•') + '</div>';
    title = c ? (c.parentId && pc ? pc.name + ' · ' + c.name : c.name) : 'Sin categoría';
    sub = (a ? a.name : '') + (t.fund ? ' · se paga con ' + accShort(t.fund) : '');
    amt = t.type === 'ingreso' ? money(t.amount, true) : money(-t.amount);
  }
  const note = t.note && t.type !== 'ajuste' ? t.note : '';
  if (t.src === 'programado') icon = icon.replace('</div>', REPITE + '</div>'); /* lo registró un pago programado */
  /* lo que fue en blanco y su categoría debajo; a la derecha el valor en su color y la cuenta */
  return '<button class="row" data-tx="' + esc(t.id) + '">' + icon + '<div class="rmain"><b>' + esc(note || title) + txMarcas(t) + '</b><span>' + esc(note ? title : sub) + '</span></div>' +
    '<div class="ramt num"><span class="' + cls + '">' + amt + '</span>' + (note && sub ? '<small>' + esc(sub) + '</small>' : '') + '</div></button>';
}


/* las n cuentas con más saldo y lo que se movió en cada una este periodo */
function cuentasMini(p, n){
  const b = balances(), top = S.accounts.filter(a => !a.hidden && !esDeuda(a)).sort((x, y) => (b[y.id] || 0) - (b[x.id] || 0)).slice(0, n);
  return !top.length ? '' : '<section class="card"><div class="card-h"><h2>Tus cuentas</h2><button class="pill" data-go="cuentas">Ver todas</button></div><div class="minis">' +
    top.map(a => { const mv = S.transactions.filter(t => inP(t, p)).reduce((s, t) => s + (t.accountId === a.id ? (t.type === 'ingreso' || t.type === 'ajuste' ? t.amount : -t.amount) : 0) + (t.toAccountId === a.id ? t.amount : 0), 0);
      return '<button class="mini" data-accsheet="' + esc(a.id) + '"><b class="num">' + money(b[a.id] || 0) + '</b><span class="sub num ' + (mv > 0 ? 'pos' : mv < 0 ? 'neg' : '') + '">' + (mv ? money(mv, true) + ' este periodo' : 'Sin movimiento') + '</span><span class="nm">' + esc(a.name) + '</span><span class="sub">' + esc(a.group) + '</span></button>'; }).join('') + '</div></section>';
}
function vInicio(p){
  const today = iso(new Date());
  const head = '<div class="hello con"><div><h1>Hola' + (userName() ? ', ' + esc(userName()) : '') + '</h1><p>Así va tu dinero del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + '</p></div>' + atenderBoton() + '</div>';
  let out = '';
  const demo = offlineBanner() + (!S.demo ? '' : '<div class="banner"><span><b>Datos de ejemplo.</b> Tus categorías y cuentas con movimientos ficticios.</span><button class="btn sm" data-go="ajustes" data-sec="datos">Importar mi respaldo</button></div>');
  const hero = mesCard(p) + alcanzaFila() + deudasInicio(p); /* las deudas van justo después del saldo */
  /* Inicio va ligero: cómo voy, si me alcanza y lo último. Los avisos van en la campana (atender.js), los presupuestos en la rueda y las cuentas en su sección */
  let txs = S.transactions.filter(t => inP(t, p) && !hiddenTx(t));
  const f = ui.txf || 'todos';
  out += '<section class="card" id="movs"><div class="card-h"><h2>Movimientos</h2><span class="aside">' + txs.length + ' en el periodo</span></div>' +
    '<div class="busca"><button type="button" class="busca-t" data-buscar>' + LUPA + '<span>Buscar por nota, categoría o cuenta</span></button></div>';
  /* el filtro por tipo solo llega desde el detalle de Entró o Salió */
  if (f !== 'todos') { txs = txs.filter(t => t.type === f); out += '<div class="filter">Solo ' + { gasto:'gastos', ingreso:'ingresos', transferencia:'transferencias' }[f] + '<button data-txf="todos" aria-label="Quitar filtro">✕</button></div>'; }
  if (ui.accFilter) { const a = accById(ui.accFilter); txs = txs.filter(t => t.accountId === ui.accFilter || t.toAccountId === ui.accFilter);
    out += '<div class="filter">Solo ' + esc(a ? a.name : 'cuenta') + '<button data-clearf aria-label="Quitar filtro">✕</button></div>'; }
  const totalTx = txs.length, cut = !ui.allTx && totalTx > 5;
  if (cut) txs = txs.filter(t => t.src !== 'gmf').slice(0, 5); /* el 4x1000 no ocupa puesto entre los últimos */
  if (!txs.length) out += '<div class="empty"><span>No hay movimientos aquí.</span><button class="btn sm ghost" data-add>Registrar uno</button></div>';
  const days = {};
  for (const t of txs) (days[t.date] = days[t.date] || []).push(t);
  out += '<div>';
  for (const d of Object.keys(days).sort().reverse()) {
    const list = days[d]; const dt = parseISO(d);
    const net = list.reduce((a, t) => a + (t.type === 'gasto' ? -t.amount : t.type === 'ingreso' ? t.amount : 0), 0);
    const lbl = (d === today ? 'Hoy, ' : DIAL[dt.getDay()] + ' ') + dt.getDate() + ' de ' + MESL[dt.getMonth()];
    out += '<section class="day"><div class="dayh"><span class="d">' + lbl + '</span>' + (net ? '<span class="n num">' + money(net, true) + '</span>' : '') + '</div>' + list.map(txRow).join('') + '</section>';
  }
  out += '</div>';
  if (cut) out += '<button class="btn ghost block" data-alltx>Ver los ' + totalTx + ' movimientos</button>';
  else if (ui.allTx && totalTx > 5) out += '<button class="btn ghost block" data-alltx>Mostrar menos</button>';
  return head + smartPill() + demo + mesTiles(p) + hero + out + '</section>';
}

/* ---------- movimientos en tabla (computador) ---------- */
function txCells(t){
  const a = accById(t.accountId), nm = id => { const z = accById(id); return z ? accShort(z.id) : '?'; };
  if (t.type === 'transferencia') return { ico:'⇄', desc:t.note || 'Transferencia', cat:'Transferencia', acc:nm(t.accountId) + ' → ' + nm(t.toAccountId), amt:money(t.amount) };
  if (t.type === 'ajuste') return { ico:'±', desc:t.src === 'cuadre' ? 'Cuadre de cuenta' : t.note === 'Saldo inicial' ? 'Saldo inicial' : 'Ajuste de saldo', cat:'Ajuste', acc:a ? accShort(a.id) : '', amt:money(t.amount, true) };
  const c = cat(t.categoryId), pc = parentOf(c);
  return { ico:(c && c.emoji) || (pc && pc.emoji) || '•', desc:t.note || (c ? c.name : 'Sin categoría'), cat:c ? (c.parentId && pc ? pc.name + ' › ' + c.name : c.name) : 'Sin categoría',
    acc:(a ? accShort(a.id) : '') + (t.fund ? ' · con ' + accShort(t.fund) : ''), amt:t.type === 'ingreso' ? money(t.amount, true) : money(-t.amount) };
}
function txTRow(t, day){
  const x = txCells(t);
  return '<button class="trow' + (day ? ' newday' : '') + '" data-tx="' + esc(t.id) + '"><span class="tday">' + esc(day || '') + '</span><span class="td1"><span class="ico sm t-' + t.type + '">' + esc(x.ico) + '</span><span class="tdesc">' + esc(x.desc) +
    txMarcas(t) + '</span></span>' +
    '<span class="tc">' + esc(x.cat) + '</span><span class="tc">' + esc(x.acc) + '</span><span class="tv num ' + tipoCls(t.type) + '">' + x.amt + '</span></button>';
}
function txMatch(t, q){
  if (!q) return true; const x = txCells(t), d = q.replace(/[.$\s]/g, '');
  return (x.desc + ' ' + x.cat + ' ' + x.acc).toLowerCase().includes(q) || (/^\d+$/.test(d) && String(t.amount).includes(d));
}
function movsBody(p, txs){
  const q = (ui.txq || '').trim().toLowerCase(), today = iso(new Date());
  let list = txs.filter(t => txMatch(t, q));
  const total = list.length, lim = ui.allTx ? 1e9 : 25; list = list.slice(0, lim);
  if (!list.length) return '<div class="empty"><span>' + (q ? 'Nada coincide con "' + esc(q) + '".' : 'No hay movimientos aquí.') + '</span>' + (q ? '' : '<button class="btn sm ghost" data-add>Registrar uno</button>') + '</div>';
  let h = '', last = '';
  for (const t of list) { const dt = parseISO(t.date), lbl = t.date === today ? 'Hoy' : DIAL[dt.getDay()].slice(0, 3) + ' ' + dt.getDate() + ' ' + MES[dt.getMonth()];
    h += txTRow(t, t.date === last ? '' : lbl); last = t.date; }
  if (total > lim) h += '<button class="btn ghost block" data-alltx style="margin-top:12px">Ver los ' + total + ' movimientos</button>';
  return h;
}
function movsDesk(p, txs){
  const f = ui.txf || 'todos';
  if (f !== 'todos') txs = txs.filter(t => t.type === f);
  let filt = '';
  if (ui.accFilter) { const a = accById(ui.accFilter); txs = txs.filter(t => t.accountId === ui.accFilter || t.toAccountId === ui.accFilter);
    filt = '<div class="filter">Solo ' + esc(a ? a.name : 'cuenta') + '<button data-clearf aria-label="Quitar filtro">✕</button></div>'; }
  MV = { p, txs };
  return '<section class="card mcard" id="movs"><div class="card-h"><h2>Movimientos</h2><span class="aside">' + txs.length + ' en el periodo</span></div>' +
    '<div class="mtools"><div class="pills">' + filtroTipos('data-txf', 'todos', f) + '</div>' +
    '<label class="msearch"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="txq" placeholder="Buscar nota, categoría, cuenta o valor" autocomplete="off" value="' + esc(ui.txq || '') + '"></label></div>' + filt +
    '<div class="mt-h"><span>Fecha</span><span>Descripción</span><span>Categoría</span><span>Cuenta</span><span style="text-align:right">Valor</span></div><div id="mtbody">' + movsBody(p, txs) + '</div></section>';
}
let MV = null;
document.addEventListener('input', e => { if (e.target.id !== 'txq' || !MV) return; ui.txq = e.target.value; const b = document.getElementById('mtbody'); if (b) { b.innerHTML = movsBody(MV.p, MV.txs); tbAjustar(); } });
DESK_MQ.addEventListener ? DESK_MQ.addEventListener('change', () => render()) : DESK_MQ.addListener(() => render());
/* con una hoja abierta la página está quieta y scrollY da 0: la cabecera conserva su fondo */
window.addEventListener('scroll', () => { const c = document.body.classList; if (!c.contains('lock')) c.toggle('scrolled', window.scrollY > 40); }, { passive:true });
