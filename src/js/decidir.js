/* ---------- Decidir: acomodar los planes, solo en computador ----------
   Tablero para probar otra forma de repartir el ingreso: se mueve cada rubro del plan que usas o de un borrador y se ve al lado
   qué cambia frente al que usas y frente a lo que de verdad gastas (DC_N periodos cerrados).
   Mover un rubro nunca cambia el plan: los valores viven en DC hasta guardarlos. Reutiliza el estado y las cuentas de
   reacomodar.js (ajPoner, ajSum, ajSugerido) y las acciones de Mis planes (planVer, planDuplicar). Sin IA ni cambios de base. */
const DC_N = 6;
let DC = {}; /* por plan: { pl, base, amt, comp, R }, como AJ */
/* lo que no se ha guardado sobrevive a una recarga de la página (la app se recarga sola al publicar una versión) */
try { DC = JSON.parse(sessionStorage.getItem('caudal.decidir')) || {}; } catch (_) {}
const dcGuardaPrueba = () => { try { sessionStorage.setItem('caudal.decidir', JSON.stringify(Object.fromEntries(Object.entries(DC).map(([k, d]) => [k, { base:d.base, amt:d.amt, comp:d.comp }])))); } catch (_) {} };

/* el estado de un plan. Si un rubro cambió por otro lado (otro dispositivo, su hoja), toma el valor nuevo y conserva el resto */
function dcEstado(pl){
  const v = DC[pl.id] || { base:{}, amt:{} }, p = period(0), base = {}, amt = {};
  for (const i of pl.items) { base[i.id] = i.amount || 0; amt[i.id] = v.base[i.id] === base[i.id] && i.id in v.amt ? v.amt[i.id] : base[i.id]; }
  return DC[pl.id] = { pl, base, amt, comp:v.comp in base ? v.comp : null, R:planReal(pl, p) };
}
/* los planes que se pueden acomodar: el que usas, el que viene y los borradores (los anteriores siguen en Mis planes) */
const dcPlanes = () => { const o = { activo:0, proxima:1, borrador:2 }; return (S.plans || []).filter(v => planEstado(v) in o).sort((a, b) => o[planEstado(a)] - o[planEstado(b)]); };
const dcActual = () => { const l = dcPlanes(); return l.find(v => v.id === ui.dc) || l[0] || null; };
const dcTocados = d => d.pl.items.filter(i => d.amt[i.id] !== d.base[i.id]);
/* contra qué debe cuadrar: el plan que usas conserva su total; uno que aún no rige puede repartir todo su ingreso */
const dcMeta = d => planEstado(d.pl) === 'activo' ? Object.values(d.base).reduce((a, v) => a + v, 0) : d.pl.income;

/* lo que de verdad pasó en cada rubro en los últimos periodos cerrados. El primero de la historia se salta si empezó a medias */
function dcHistoria(pl){
  const ini = S.transactions.reduce((m, t) => t.date < m ? t.date : m, '9999'), h = [];
  for (let o = 1; o <= DC_N; o++) { const q = period(-o); if (q.s < ini) break; h.unshift({ q, r:planReal(pl, q).r }); }
  return h;
}
const dcProm = (h, id) => h.length ? h.reduce((a, x) => a + x.r[id], 0) / h.length : 0;
/* tope de la barra de un rubro: el doble de lo más grande entre lo que usas, lo usual y lo que pruebas. No cambia mientras la mueves */
const dcTope = (d, i, prom) => { const m = Math.max(d.base[i.id], d.amt[i.id], prom, 25000) * 2, paso = m > 1e6 ? 1e5 : 2e4; return Math.ceil(m / paso) * paso; };

let DH = null; /* historia y plan de comparación de lo que está en pantalla */
function vDecidir(){
  const act = planFor(period(0)), pl = dcActual();
  const head = '<div class="hello"><h1>Decidir</h1><p>Mueve tu plan y mira qué cambia. Nada se guarda hasta que tú lo digas.</p></div>';
  if (!pl) return head + '<section class="card"><div class="empty"><span>Primero necesitas un plan.</span><button class="btn sm" data-go="plan">Ir a Plan</button></div></section>';
  const d = dcEstado(pl), h = dcHistoria(pl); DH = { h, act };
  const tabs = '<div class="dc-tabs" role="group" aria-label="Plan que acomodas">' + dcPlanes().map(v => { const [c, t] = PL_CHIP[planEstado(v)], x = DC[v.id];
      return '<button type="button" data-dcver="' + esc(v.id) + '" aria-pressed="' + (v === pl) + '"><b>' + esc(v.name || 'Plan') + '</b><span class="vchip ' + c + '">' + t + '</span><i class="dc-sin"' + (x && v.items.some(i => i.id in x.amt && x.amt[i.id] !== x.base[i.id]) ? '' : ' hidden') + ' title="Tiene cambios sin guardar"></i></button>'; }).join('') +
    '<button type="button" data-dcnuevo>+ Nuevo borrador</button></div>';
  let filas = '';
  for (const [k, col] of CLS.concat([['_otros', PAL.gris]])) {
    const its = pl.items.filter(i => k === '_otros' ? !CLS.some(c => c[0] === i.cls) : i.cls === k); if (!its.length) continue;
    filas += '<div class="pgroup"><i style="background:' + col + '"></i>' + (k === '_otros' ? 'Otros' : k) + '<span class="num" data-dcg="' + esc(k) + '"></span></div>' + its.map(i => dcFila(d, i, h, act)).join('');
  }
  const quitados = act && act !== pl ? act.items.filter(o => !pl.items.some(i => i.name === o.name)) : [];
  return head + tabs + '<div class="tiles dc-kpi" id="dc-kpi"></div><div class="dc-main"><section class="card dc-rub"><div class="card-h"><h2>Rubros</h2>' +
      '<label class="dc-comp">Compensar con<select class="inp" id="dc-comp"><option value="">Lo cuadro yo</option>' + pl.items.map(i => '<option value="' + esc(i.id) + '"' + (d.comp === i.id ? ' selected' : '') + '>' + esc(partirEmoji(i.name).name) + '</option>').join('') + '</select></label>' +
      '<button class="pill" type="button" data-pedit="' + esc(pl.id) + '">Ingreso, nombre y rubros</button></div>' +
    '<div class="dc-r dc-h"><span></span><span></span><span title="Promedio de tus últimos periodos cerrados">' + (h.length ? '<i></i>Usual' : '') + '</span><span>' + (act === pl ? 'Hoy' : 'El que usas') + '</span><span>' + (act === pl ? 'Prueba' : 'Este plan') + '</span></div>' + filas +
    (quitados.length ? '<p class="note">No están en este plan: ' + quitados.map(o => esc(partirEmoji(o.name).name) + ' (' + money(o.amount) + ')').join(', ') + '.</p>' : '') +
    '<div class="dc-bar" id="dc-bar" aria-live="polite"></div></section><aside class="dc-lado" id="dc-lado"></aside></div>';
}
function dcFila(d, i, h, act){
  const g = isGastoItem(i), e = partirEmoji(i.name), prom = dcProm(h, i.id), tope = dcTope(d, i, prom), u = ajUsado(i, d);
  const o = act === d.pl ? { amount:d.base[i.id] } : act && act.items.find(x => x.name === i.name), id = esc(i.id), nm = esc(e.name);
  return '<div class="dc-r" data-dcrow="' + id + '" data-usa="' + (o ? o.amount || 0 : 0) + '"><button type="button" class="dc-n" data-dcrubro="' + id + '" title="Editar ' + nm + '"><span class="ico sm">' + esc(e.emoji === '•' && !g ? '💰' : e.emoji) + '</span><span><b>' + nm + '</b><small class="num">' + (g ? 'Llevas ' : 'Van ') + money(u) + '</small></span></button>' +
    '<span class="dc-s"><input type="range" min="0" max="' + tope + '" step="' + (tope > 4e5 ? 10000 : 5000) + '" data-dcran="' + id + '" aria-label="Mover ' + nm + '">' + (h.length ? '<i style="--x:' + (prom / tope).toFixed(4) + '"></i>' : '') + '</span>' +
    '<span class="num muted">' + (h.length ? money(Math.round(prom / 1000) * 1000) : '') + '</span><span class="num muted">' + (o ? money(o.amount || 0) : 'Nuevo') + '</span>' +
    '<span class="dc-v"><span>$</span><input inputmode="numeric" class="num" data-dcamt="' + id + '" aria-label="Valor de ' + nm + '"></span><small class="dc-d num" data-dcd></small></div>';
}

/* actualiza cifras y gráficas sin redibujar las filas, para no soltar la barra ni el campo donde se escribe */
function dcRefresh(){
  const pl = dcActual(), d = pl && DC[pl.id]; if (!d || !DH || !$('#dc-kpi')) return;
  const foco = document.activeElement, de = (f, m) => pl.items.filter(f).reduce((a, i) => a + m[i.id], 0), ah = i => !isGastoItem(i);
  for (const i of pl.items) {
    const row = document.querySelector('[data-dcrow="' + CSS.escape(i.id) + '"]'); if (!row) continue;
    const v = d.amt[i.id], dif = v - row.dataset.usa, ran = row.querySelector('[data-dcran]'), inp = row.querySelector('[data-dcamt]');
    if (ran !== foco || +ran.value !== v) ran.value = v;
    ran.style.setProperty('--p', Math.min(100, v / ran.max * 100) + '%'); ran.setAttribute('aria-valuetext', money(v));
    if (inp !== foco) inp.value = nf.format(v);
    row.classList.toggle('on', v !== d.base[i.id]); row.classList.toggle('comp', d.comp === i.id);
    row.querySelector('[data-dcd]').textContent = dif ? money(dif, true) : '';
  }
  document.querySelectorAll('[data-dcg]').forEach(el => { const k = el.dataset.dcg; el.textContent = money(de(i => k === '_otros' ? !CLS.some(c => c[0] === i.cls) : i.cls === k, d.amt)); });
  /* arriba: a dónde va el ingreso, frente al plan que usas */
  const act = DH.act, usa = f => act ? act.items.filter(f).reduce((a, i) => a + (i.amount || 0), 0) : 0, gas = de(isGastoItem, d.amt), aho = de(ah, d.amt), libre = pl.income - gas - aho;
  const cmp = x => !x ? 'igual al plan que usas' : (x > 0 ? '↑ ' : '↓ ') + money(Math.abs(x)) + ' frente al que usas';
  const kpi = (c, v, n, s) => '<div class="folder tile c-' + c + '"><span class="fn">' + n + '</span><b class="num">' + v + '</b><span class="fn num">' + s + '</span></div>';
  $('#dc-kpi').innerHTML = kpi('gray', money(pl.income), 'Ingreso del plan', cmp(pl.income - (act ? act.income : pl.income))) + kpi('gray', money(gas), 'Para gastar', cmp(gas - usa(isGastoItem))) +
    kpi('hero', money(aho), 'Para ahorrar', cmp(aho - usa(ah))) + kpi(libre < 0 ? 'main' : 'gray2', money(Math.abs(libre)), libre < 0 ? 'Asignas de más' : 'Sin asignar', libre ? (libre < 0 ? 'supera tu ingreso' : 'aún sin destino') : 'todo tiene destino');
  $('#dc-bar').innerHTML = dcBarra(d);
  const sin = document.querySelector('[data-dcver="' + CSS.escape(pl.id) + '"] .dc-sin'); if (sin) sin.hidden = !dcTocados(d).length;
  $('#dc-lado').innerHTML = dcRealista(d) + dcPeriodos(d, gas) + dcAnual(aho, usa(ah), act === pl);
}
/* a qué rubro llevar o de cuál sacar la diferencia: el que más holgura tiene sobre lo que sueles gastar */
const dcSugerido = (dif, d) => ajSugerido(dif, DH.h.length ? { ...d, R:{ r:Object.fromEntries(d.pl.items.map(i => [i.id, dcProm(DH.h, i.id)])) } } : d);
/* la barra de abajo: si cuadra, qué se puede hacer con lo que probaste */
function dcBarra(d){
  const pl = d.pl, n = dcTocados(d).length, act = planEstado(pl) === 'activo', dif = dcMeta(d) - ajSum(d), s = dif && !d.comp && (n || !act) ? dcSugerido(dif, d) : null;
  const est = !dif ? (n ? 'Cuadrado ✓' : act ? 'Este es el plan que usas' : 'Todo tu ingreso tiene destino') : dif < 0 ? 'Te pasas ' + money(-dif) : (act ? 'Te sobran ' : 'Sin asignar ') + money(dif);
  return '<div class="dc-est"><b class="num ' + (dif < 0 ? 'neg' : '') + '">' + est + '</b><span>' + (n ? plural(n, 'cambio', 'cambios') + ' sin guardar' : act ? 'Mueve un rubro para probar' : 'Sin cambios') + '</span></div>' +
    (s ? '<button class="pill" type="button" data-dccuadrar="' + esc(s.id) + '">' + (dif < 0 ? 'Sacarlo de ' : 'Llevarlo a ') + esc(partirEmoji(s.name).name) + '</button>' : '') + '<span class="dc-acc">' +
    (n ? '<button class="btn ghost sm" type="button" data-dcdeshacer>Deshacer</button>' : '') +
    (act ? (n ? '<button class="btn ghost sm" type="button" data-dcaplicar>Cambiar mi plan</button><button class="btn sm" type="button" data-dcnuevo>Guardar como borrador</button>' : '')
      : (n ? '<button class="btn sm" type="button" data-dcguardar>Guardar</button>' : '<button class="btn sm" type="button" data-pver="' + esc(pl.id) + '">Usar o comparar</button>')) + '</span>';
}
/* ¿Es realista?: en cuántos de los últimos periodos el gasto cupo en lo que pones ahora. Primero lo más difícil */
function dcRealista(d){
  const h = DH.h, t = '<section class="card"><div class="card-h"><h2>¿Es realista?</h2><span class="aside">' + (h.length ? plural(h.length, 'periodo cerrado', 'periodos cerrados') : '') + '</span></div>';
  if (!h.length) return t + '<p class="insight">Cuando cierres tu primer periodo completo, aquí verás si cada rubro alcanza.</p></section>';
  const l = d.pl.items.filter(i => isGastoItem(i) && !quietItem(i)).map(i => { const v = d.amt[i.id], ok = h.map(x => x.r[i.id] <= v); return { i, v, ok, n:ok.filter(Boolean).length, prom:dcProm(h, i.id) }; });
  const dif = l.filter(x => x.n < h.length).sort((a, b) => a.n - b.n || (b.prom - b.v) - (a.prom - a.v)), bien = l.length - dif.length;
  return t + dif.slice(0, 6).map(x => { const f = Math.round((x.prom - x.v) / (x.prom || 1) * 100);
      return '<div class="dc-re"><b>' + esc(partirEmoji(x.i.name).name) + '</b><span class="dc-pt" aria-hidden="true">' + x.ok.map(o => '<i class="' + (o ? 'ok' : '') + '"></i>').join('') + '</span><span class="num">alcanzó ' + x.n + ' de ' + h.length + '</span><small class="num">' + (f > 0 ? 'pide gastar ' + f + '% menos de lo usual' : f < 0 ? -f + '% por encima de lo usual' : 'igual a lo usual') + '</small></div>'; }).join('') +
    (bien ? '<p class="note">' + (dif.length ? plural(bien, 'rubro más alcanzó', 'rubros más alcanzaron') + ' siempre.' : 'Todos los rubros habrían alcanzado siempre.') + '</p>' : '') + '</section>';
}
/* lo que gastaste en estos rubros cada periodo, con la línea de lo que pone este plan */
function dcPeriodos(d, gas){
  const h = DH.h; if (!h.length) return '';
  const its = d.pl.items.filter(isGastoItem), v = h.map(x => its.reduce((a, i) => a + x.r[i.id], 0)), mx = Math.max(gas, ...v, 1) * 1.12, W = 340, H = 150, b = H - 20, y = n => b - n / mx * (b - 4), w = W / v.length, bw = Math.min(40, w - 12);
  const cupo = v.filter(n => n <= gas).length;
  return '<section class="card"><div class="card-h"><h2>Con este plan</h2><span class="aside num">' + (cupo === v.length ? 'habría alcanzado siempre' : 'habría alcanzado ' + cupo + ' de ' + v.length) + '</span></div>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gasto de los últimos periodos frente a ' + money(gas) + '">' +
    v.map((n, k) => { const x = w * k + (w - bw) / 2, c = n > gas ? PAL.coral : PAL.medio;
      return '<path d="M' + x + ' ' + b + 'V' + (y(n) + 5) + 'q0-5 5-5h' + (bw - 10) + 'q5 0 5 5V' + b + 'z" fill="' + c + '"/><text class="num" x="' + (x + bw / 2) + '" y="' + (b - 8) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + sobre(c) + '">' + short(n) + '</text><text x="' + (x + bw / 2) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="11" fill="' + PAL.gris + '">' + MES[h[k].q.start.getMonth()] + '</text>'; }).join('') +
    '<line x1="0" x2="' + W + '" y1="' + y(gas) + '" y2="' + y(gas) + '" stroke="' + PAL.tinta + '" stroke-width="1.6" stroke-dasharray="4 4"/></svg><div class="dc-ley"><span><i class="ln"></i>Para gastar ' + short(gas) + '</span><span><i></i>Se pasó</span></div></section>';
}
/* lo que guardarías en un año con este plan y con el que usas */
function dcAnual(a, u, mismo){
  const mx = Math.max(a, u, 1), dif = (a - u) * 12, f = (n, v, c) => '<div class="dc-an"><span>' + n + '</span><b class="num">' + money(v * 12) + '</b><i><u style="width:' + v / mx * 100 + '%;background:var(--' + c + ')"></u></i></div>';
  return '<section class="card"><div class="card-h"><h2>Ahorro en un año</h2><span class="aside num">' + (dif ? money(dif, true) : 'igual') + '</span></div>' + f(mismo ? 'Con tu prueba' : 'Con este plan', a, 'main') + f(mismo ? 'Como está hoy' : 'Con el que usas', u, 'k2') + '</section>';
}

function dcMover(id, v){ const pl = dcActual(), d = pl && DC[pl.id]; if (!d || !(id in d.amt)) return; ajPoner(id, v, d); dcGuardaPrueba(); dcRefresh(); }
document.addEventListener('input', e => { const x = e.target.dataset || {};
  if (x.dcran) dcMover(x.dcran, +e.target.value); else if (x.dcamt) dcMover(x.dcamt, pesosCampo(e.target)); });
/* un campo que quedó vacío vuelve a mostrar 0. Sin repintar: cambiaría el botón que se está tocando y se perdería el toque */
document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.dcamt && !e.target.value) e.target.value = '0'; });
document.addEventListener('change', e => { if (e.target.id !== 'dc-comp') return; const d = DC[dcActual().id];
  d.comp = e.target.value || null; if (d.comp && dcTocados(d).length) d.amt[d.comp] = Math.max(0, d.amt[d.comp] + dcMeta(d) - ajSum(d));
  dcGuardaPrueba(); dcRefresh(); });
document.addEventListener('click', e => {
  const el = e.target.closest('button'), x = el && el.dataset; if (!x || !el.closest('.v-decidir')) return;
  if (x.dcver) { ui.dc = x.dcver; return render(); }
  const pl = dcActual(), d = pl && DC[pl.id]; if (!d) return;
  if (x.dcrubro) { PF = pl; return itemSheet(pl.items.find(i => i.id === x.dcrubro)); }
  if (x.dccuadrar) return dcMover(x.dccuadrar, d.amt[x.dccuadrar] + dcMeta(d) - ajSum(d));
  if (x.dcdeshacer !== undefined) { d.amt = { ...d.base }; dcGuardaPrueba(); return dcRefresh(); }
  /* un borrador nuevo sale de lo que hay en pantalla; el plan de donde salió queda como estaba */
  if (x.dcnuevo !== undefined) { const amt = pl.items.map(i => d.amt[i.id]), b = planDuplicar(pl, 'Borrador ' + (S.plans.filter(esBorrador).length + 1));
    b.items.forEach((i, k) => i.amount = amt[k]); d.amt = { ...d.base }; ui.dc = b.id; dcGuardaPrueba(); save(); render(); return toast('«' + b.name + '» guardado. Tu plan sigue igual', 2800); }
  if (x.dcguardar !== undefined) return dcEscribir(d, 'Borrador guardado');
  /* cambiar el plan que usas: el total debe quedar igual, como en Reacomodar, y se confirma con un segundo toque */
  if (x.dcaplicar !== undefined) {
    if (dcMeta(d) !== ajSum(d)) return toast('El total de tu plan debe quedar igual: cuadra la diferencia', 3200);
    if (!el._arm) { el._arm = true; el.textContent = 'Toca otra vez para cambiarlo'; return; }
    return dcEscribir(d, 'Tu plan quedó con los nuevos valores'); }
});
function dcEscribir(d, msg){ d.pl.items.forEach(i => i.amount = d.amt[i.id]); dcGuardaPrueba(); save(); render(); toast(msg, 2600); }
