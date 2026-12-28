/* ---------- Decidir: la mesa de pruebas del presupuesto, solo en computador ----------
   Aquí se sienta Yeferson cuando el plan no le está funcionando: pone el ingreso que va a repartir y juega con los rubros hasta que
   el presupuesto quede funcional. El total nunca pasa del ingreso: lo que se le baja a un rubro queda por repartir y lo que se le sube
   sale de ahí y luego de los rubros sin candado (dcSacar). Al lado se ve qué cambia frente al plan que usa y frente a lo que de
   verdad gasta (DC_N periodos cerrados).
   Probar nunca cambia un plan: los valores viven en DC hasta guardarlos. Reutiliza cuentas de reacomodar.js (ajSum, ajUsado,
   ajSugerido) y las acciones de Mis planes (planVer, planDuplicar). Sin IA ni cambios de base. */
const DC_N = 6;
/* por plan: base y amt (valor guardado y de prueba de cada rubro), incB e inc (lo mismo del ingreso), cand (candados que él cambió)
   y comp, con qué se compensa: '' los demás en proporción, 'yo' nadie, o el id de un rubro */
let DC = {};
/* lo que no se ha guardado sobrevive a una recarga de la página (la app se recarga sola al publicar una versión) */
try { DC = JSON.parse(sessionStorage.getItem('caudal.decidir')) || {}; } catch (_) {}
const dcGuardaPrueba = () => { try { sessionStorage.setItem('caudal.decidir', JSON.stringify(Object.fromEntries(Object.entries(DC).map(([k, d]) => [k, { base:d.base, amt:d.amt, incB:d.incB, inc:d.inc, cand:d.cand, comp:d.comp }])))); } catch (_) {} };

/* el estado de un plan. Si un rubro cambió por otro lado (otro dispositivo, su hoja), toma el valor nuevo y conserva el resto */
function dcEstado(pl){
  const v = DC[pl.id] || { base:{}, amt:{} }, p = period(0), base = {}, amt = {};
  for (const i of pl.items) { base[i.id] = i.amount || 0; amt[i.id] = v.base[i.id] === base[i.id] && i.id in v.amt ? v.amt[i.id] : base[i.id]; }
  const incB = pl.income || 0, inc = v.incB === incB ? v.inc : incB;
  return DC[pl.id] = { pl, base, amt, incB, inc, cand:v.cand || {}, comp:v.comp === 'yo' || v.comp in base ? v.comp : '', R:planReal(pl, p) };
}
/* los planes que se pueden acomodar: el que usas, el que viene, los guardados y los borradores (los anteriores siguen en Mis planes) */
const dcPlanes = () => { const o = { activo:0, proxima:1, guardado:2, borrador:3 }; return (S.plans || []).filter(v => planEstado(v) in o).sort((a, b) => o[planEstado(a)] - o[planEstado(b)]); };
const dcActual = () => { const l = dcPlanes(); return l.find(v => v.id === ui.dc) || l[0] || null; };
const dcCambios = d => d.pl.items.filter(i => d.amt[i.id] !== d.base[i.id]).length + (d.inc !== d.incB ? 1 : 0);
/* lo que falta por repartir del ingreso; negativo si se pasa */
const dcLibre = d => d.inc - ajSum(d);
/* ahorro es lo que él clasificó así, cadenas incluidas; el resto son sus presupuestos */
const dcAhorro = i => !isGastoItem(i) || i.cls === 'Ahorro';
/* con candado un rubro no cambia solo, pero se puede mover a mano. Empiezan así los ahorros y los pagos fijos */
const dcCandado = (d, i) => i.id in d.cand ? d.cand[i.id] : dcAhorro(i) || isFijo(i);

/* saca plata de varios rubros según su tamaño, en miles; el redondeo lo asume el más grande. Devuelve cuánto alcanzó a sacar */
function dcSacar(amt, ids, falta){
  const l = ids.filter(k => amt[k] > 0).sort((a, b) => amt[b] - amt[a]), tot = l.reduce((a, k) => a + amt[k], 0), saca = Math.min(falta, tot);
  let r = saca; const quita = (k, v) => { v = Math.min(v, amt[k], r); amt[k] -= v; r -= v; };
  for (const [k, v] of l.map(k => [k, Math.round(saca * amt[k] / tot / 1000) * 1000])) quita(k, v);
  l.forEach(k => quita(k, r));
  return saca;
}
/* de dónde sale lo que falta al subir un rubro (menos) o al bajar el ingreso */
const dcFuentes = (d, menos) => d.comp === 'yo' ? [] : d.comp ? [d.comp].filter(k => k !== menos) : d.pl.items.filter(i => i.id !== menos && !dcCandado(d, i)).map(i => i.id);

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
  const head = tbCab('Decidir', '', 'Juega con los números: nada cambia hasta que lo guardes');
  if (!pl) return head + '<section class="card"><div class="empty"><span>Primero necesitas un plan.</span><button class="btn sm" data-go="plan">Ir a Plan</button></div></section>';
  const d = dcEstado(pl), h = dcHistoria(pl); DH = { h, act };
  const tabs = '<div class="dc-tabs" role="group" aria-label="Plan que acomodas">' + dcPlanes().map(v => { const [c, t] = PL_CHIP[planEstado(v)], x = DC[v.id];
      return '<span class="dc-tab"><button type="button" data-dcver="' + esc(v.id) + '" aria-pressed="' + (v === pl) + '"><b>' + esc(v.name || 'Plan') + '</b><span class="vchip ' + c + '">' + t + '</span><i class="dc-sin"' + (x && x.pl && dcCambios(x) ? '' : ' hidden') + ' title="Tiene cambios sin guardar"></i></button>' +
        (esBorrador(v) ? '<button type="button" class="dc-x" data-dcborrar="' + esc(v.id) + '" aria-label="Eliminar ' + esc(v.name || 'borrador') + '" title="Eliminar">✕</button>' : '') + '</span>'; }).join('') +
    '<button type="button" data-dcnuevo>+ Nuevo borrador</button></div>';
  let filas = '';
  for (const [k, col] of CLS.concat([['_otros', PAL.gris]])) {
    const its = pl.items.filter(i => k === '_otros' ? !CLS.some(c => c[0] === i.cls) : i.cls === k); if (!its.length) continue;
    filas += '<div class="pgroup"><i style="background:' + col + '"></i>' + (k === '_otros' ? 'Otros' : k) + '<span class="num" data-dcg="' + esc(k) + '"></span></div>' + its.map(i => dcFila(d, i, h, act)).join('');
  }
  const quitados = act && act !== pl ? act.items.filter(o => !pl.items.some(i => i.name === o.name)) : [];
  return head + tabs + '<div class="tiles tb-k" id="dc-kpi">' + dcIngreso(d) + '</div><div class="dc-main"><section class="card dc-rub" id="dc-rub"><div class="card-h"><h2>Rubros</h2>' +
      '<label class="dc-comp">Compensar con<select class="inp" id="dc-comp"><option value="">Los demás</option><option value="yo"' + (d.comp === 'yo' ? ' selected' : '') + '>Lo cuadro yo</option>' + pl.items.map(i => '<option value="' + esc(i.id) + '"' + (d.comp === i.id ? ' selected' : '') + '>' + esc(partirEmoji(i.name).name) + '</option>').join('') + '</select></label>' +
      '<button class="pill" type="button" data-pedit="' + esc(pl.id) + '">Nombre y rubros</button></div>' +
    '<div class="dc-r dc-h"><span></span><span></span><span></span><span title="Promedio de tus últimos periodos cerrados">' + (h.length ? '<i></i>Usual' : '') + '</span><span>' + (act === pl ? 'Hoy' : 'El que usas') + '</span><span>' + (act === pl ? 'Prueba' : 'Este plan') + '</span></div>' + filas +
    (quitados.length ? '<p class="note">No están en este plan: ' + quitados.map(o => esc(partirEmoji(o.name).name) + ' (' + money(o.amount) + ')').join(', ') + '.</p>' : '') +
    '<div class="dc-bar" id="dc-bar" aria-live="polite"></div></section><aside class="dc-lado" id="dc-lado"></aside></div>';
}
/* el ingreso se escribe en su propia carpeta: es lo que se reparte. Se dibuja una sola vez para no perder el campo */
const dcIngreso = d => '<label class="folder tile c-gray dc-ing"><span class="fn">Ingreso para repartir</span><span class="dc-v"><span>$</span><input inputmode="numeric" class="num" id="dc-inc" value="' + nf.format(d.inc) + '" aria-label="Ingreso para repartir"></span><span class="fn num" id="dc-incs"></span></label>';
const DC_CAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>',
  DC_SUELTO = DC_CAND.replace('0V11"', '-.6"');
function dcFila(d, i, h, act){
  const g = isGastoItem(i), e = partirEmoji(i.name), prom = dcProm(h, i.id), tope = dcTope(d, i, prom), u = ajUsado(i, d);
  const o = act === d.pl ? { amount:d.base[i.id] } : act && act.items.find(x => x.name === i.name), id = esc(i.id), nm = esc(e.name);
  return '<div class="dc-r" data-dcrow="' + id + '" data-usa="' + (o ? o.amount || 0 : 0) + '"><button type="button" class="dc-n" data-dcrubro="' + id + '" title="Editar ' + nm + '"><span class="ico sm">' + esc(e.emoji === '•' && !g ? '💰' : e.emoji) + '</span><span><b>' + nm + '</b><small class="num">' + (g ? 'Llevas ' : 'Van ') + money(u) + '</small></span></button>' +
    '<button type="button" class="dc-c" data-dccand="' + id + '"></button><span class="dc-s"><input type="range" min="0" max="' + tope + '" step="' + (tope > 4e5 ? 10000 : 5000) + '" data-dcran="' + id + '" aria-label="Mover ' + nm + '">' + (h.length ? '<i style="--x:' + (prom / tope).toFixed(4) + '"></i>' : '') + '</span>' +
    (h.length ? '<button type="button" class="num muted dc-u" data-dcusual="' + id + '" title="Probar con lo usual">' + money(Math.round(prom / 1000) * 1000) + '</button>' : '<span></span>') + '<span class="num muted">' + (o ? money(o.amount || 0) : 'Nuevo') + '</span>' +
    '<span class="dc-v"><span>$</span><input inputmode="numeric" class="num" data-dcamt="' + id + '" aria-label="Valor de ' + nm + '"></span><small class="dc-d num" data-dcd></small></div>';
}

/* actualiza cifras y gráficas sin redibujar las filas, para no soltar la barra ni el campo donde se escribe */
function dcRefresh(){
  const pl = dcActual(), d = pl && DC[pl.id]; if (!d || !DH || !$('#dc-kpi')) return;
  const foco = document.activeElement, de = (f, m) => pl.items.filter(f).reduce((a, i) => a + m[i.id], 0), ga = i => !dcAhorro(i);
  $('#dc-rub').classList.toggle('sincand', !!d.comp);
  for (const i of pl.items) {
    const row = document.querySelector('[data-dcrow="' + CSS.escape(i.id) + '"]'); if (!row) continue;
    const v = d.amt[i.id], dif = v - row.dataset.usa, ran = row.querySelector('[data-dcran]'), inp = row.querySelector('[data-dcamt]');
    if (ran !== foco || +ran.value !== v) ran.value = v;
    ran.style.setProperty('--p', Math.min(100, v / ran.max * 100) + '%'); ran.setAttribute('aria-valuetext', money(v));
    if (inp !== foco) inp.value = nf.format(v);
    row.classList.toggle('on', v !== d.base[i.id]); row.classList.toggle('comp', d.comp === i.id);
    const c = row.querySelector('[data-dccand]'), fijo = dcCandado(d, i);
    if (c.getAttribute('aria-pressed') !== String(fijo)) { c.setAttribute('aria-pressed', fijo); c.innerHTML = fijo ? DC_CAND : DC_SUELTO; c.title = fijo ? 'Con candado: no cambia solo' : 'Sin candado: se ajusta cuando subes otro';
      c.setAttribute('aria-label', 'Candado de ' + partirEmoji(i.name).name); }
    row.querySelector('[data-dcd]').textContent = dif ? money(dif, true) : '';
  }
  document.querySelectorAll('[data-dcg]').forEach(el => { const k = el.dataset.dcg; el.textContent = money(de(i => k === '_otros' ? !CLS.some(c => c[0] === i.cls) : i.cls === k, d.amt)); });
  /* arriba, la cuenta completa: ingreso − ahorro − presupuestos = por repartir, frente al plan que usas */
  const act = DH.act, usa = f => act ? act.items.filter(f).reduce((a, i) => a + (i.amount || 0), 0) : 0, gas = de(ga, d.amt), aho = de(dcAhorro, d.amt), libre = dcLibre(d);
  const cmp = x => !x ? 'igual al plan que usas' : (x > 0 ? '↑ ' : '↓ ') + money(Math.abs(x)) + ' frente al que usas', pct = v => d.inc ? pctDe(v, d.inc) + '% · ' : '';
  const kpi = $('#dc-kpi'), inc = $('#dc-inc'); if (inc !== foco) inc.value = nf.format(d.inc);
  $('#dc-incs').textContent = cmp(d.inc - (act ? act.income : d.inc));
  while (kpi.children[1]) kpi.children[1].remove();
  kpi.insertAdjacentHTML('beforeend', tbCifra('gray', '− Ahorro', money(aho), pct(aho) + cmp(aho - usa(dcAhorro))) + tbCifra('gray', '− Presupuestos', money(gas), pct(gas) + cmp(gas - usa(ga))) +
    tbCifra(libre < 0 ? 'main' : 'hero', libre < 0 ? '= Te pasas' : '= Por repartir', money(Math.abs(libre)), libre < 0 ? 'supera tu ingreso' : libre ? 'aún sin destino' : 'todo tiene destino'));
  $('#dc-bar').innerHTML = dcBarra(d);
  const sin = document.querySelector('[data-dcver="' + CSS.escape(pl.id) + '"] .dc-sin'); if (sin) sin.hidden = !dcCambios(d);
  $('#dc-lado').innerHTML = dcRealista(d) + dcPeriodos(d, gas) + dcAnual(aho, usa(dcAhorro), act === pl);
  tbAjustar();
}
/* a qué rubro llevar o de cuál sacar la diferencia: el que más holgura tiene sobre lo que sueles gastar */
const dcSugerido = (dif, d) => ajSugerido(dif, DH.h.length ? { ...d, R:{ r:Object.fromEntries(d.pl.items.map(i => [i.id, dcProm(DH.h, i.id)])) } } : d);
/* la barra de abajo: si cuadra, qué se puede hacer con lo que probaste */
function dcBarra(d){
  const pl = d.pl, n = dcCambios(d), act = planEstado(pl) === 'activo', dif = dcLibre(d), s = dif > 0 ? dcSugerido(dif, d) : null;
  const est = !dif ? 'Cuadrado ✓' : dif < 0 ? 'Te pasas ' + money(-dif) : 'Por repartir ' + money(dif);
  const sub = d.tope ? 'No hay más de dónde sacar: baja otro rubro' + (d.comp ? '' : ' o quita un candado') : n ? plural(n, 'cambio', 'cambios') + ' sin guardar' : act ? 'Mueve un rubro para probar' : 'Sin cambios';
  return '<div class="dc-est"><b class="num ' + (dif < 0 ? 'neg' : '') + '">' + est + '</b><span>' + sub + '</span></div>' +
    (s ? '<button class="pill" type="button" data-dccuadrar="' + esc(s.id) + '">Llevarlo a ' + esc(partirEmoji(s.name).name) + '</button>' : dif < 0 && dcFuentes(d).some(k => d.amt[k] > 0) ? '<button class="pill" type="button" data-dcajustar>Ajustar al ingreso</button>' : '') + '<span class="dc-acc">' +
    (n ? '<button class="btn ghost sm" type="button" data-dcdeshacer>Descartar prueba</button>' : '') +
    (act ? (n ? '<button class="btn ghost sm" type="button" data-dcaplicar>Cambiar mi plan</button><button class="btn sm" type="button" data-dccomo>Guardar</button>' : '')
      : (planEstado(pl) === 'borrador' ? '<button class="btn ghost sm" type="button" data-dccomo>Guardar como plan</button>' : '') + (n ? '<button class="btn sm" type="button" data-dcguardar>Guardar</button>' : '<button class="btn sm" type="button" data-pver="' + esc(pl.id) + '">Usar este plan</button>')) + '</span>';
}
/* ¿Es realista?: en cuántos de los últimos periodos el gasto cupo en lo que pones ahora. Primero lo más difícil */
function dcRealista(d){
  const h = DH.h, t = '<section class="card"><div class="card-h"><h2>¿Es realista?</h2><span class="aside">' + (h.length ? plural(h.length, 'periodo cerrado', 'periodos cerrados') : '') + '</span></div>';
  if (!h.length) return t + '<p class="insight">Cuando cierres tu primer periodo completo, aquí verás si cada rubro alcanza.</p></section>';
  const l = d.pl.items.filter(i => !dcAhorro(i) && !quietItem(i)).map(i => { const v = d.amt[i.id], ok = h.map(x => x.r[i.id] <= v); return { i, v, ok, n:ok.filter(Boolean).length, prom:dcProm(h, i.id) }; });
  const dif = l.filter(x => x.n < h.length).sort((a, b) => a.n - b.n || (b.prom - b.v) - (a.prom - a.v)), bien = l.length - dif.length;
  return t + dif.slice(0, 6).map(x => { const f = Math.round((x.prom - x.v) / (x.prom || 1) * 100);
      return '<div class="dc-re"><b>' + esc(partirEmoji(x.i.name).name) + '</b><span class="dc-pt" aria-hidden="true">' + x.ok.map(o => '<i class="' + (o ? 'ok' : '') + '"></i>').join('') + '</span><span class="num">alcanzó ' + x.n + ' de ' + h.length + '</span><small class="num">' + (f > 0 ? 'pide gastar ' + f + '% menos de lo usual' : f < 0 ? -f + '% por encima de lo usual' : 'igual a lo usual') + '</small></div>'; }).join('') +
    (bien ? '<p class="note">' + (dif.length ? plural(bien, 'rubro más alcanzó', 'rubros más alcanzaron') + ' siempre.' : 'Todos los rubros habrían alcanzado siempre.') + '</p>' : '') + '</section>';
}
/* lo que gastaste en estos rubros cada periodo, con la línea de lo que pone este plan */
function dcPeriodos(d, gas){
  const h = DH.h; if (!h.length) return '';
  const its = d.pl.items.filter(i => !dcAhorro(i)), v = h.map(x => its.reduce((a, i) => a + x.r[i.id], 0)), mx = Math.max(gas, ...v, 1) * 1.12, W = 340, H = 150, b = H - 20, y = n => b - n / mx * (b - 4), w = W / v.length, bw = Math.min(40, w - 12);
  const cupo = v.filter(n => n <= gas).length;
  return '<section class="card"><div class="card-h"><h2>Con este plan</h2><span class="aside num">' + (cupo === v.length ? 'habría alcanzado siempre' : 'habría alcanzado ' + cupo + ' de ' + v.length) + '</span></div>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gasto de los últimos periodos frente a ' + money(gas) + '">' +
    v.map((n, k) => { const x = w * k + (w - bw) / 2, c = n > gas ? PAL.coral : PAL.medio;
      return '<path d="M' + x + ' ' + b + 'V' + (y(n) + 5) + 'q0-5 5-5h' + (bw - 10) + 'q5 0 5 5V' + b + 'z" fill="' + c + '"/><text class="num" x="' + (x + bw / 2) + '" y="' + (b - 8) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + sobre(c) + '">' + short(n) + '</text><text x="' + (x + bw / 2) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="11" fill="' + PAL.gris + '">' + MES[h[k].q.end.getMonth()] + '</text>'; }).join('') +
    '<line x1="0" x2="' + W + '" y1="' + y(gas) + '" y2="' + y(gas) + '" stroke="' + PAL.tinta + '" stroke-width="1.6" stroke-dasharray="4 4"/></svg><div class="dc-ley"><span><i class="ln"></i>Presupuestos ' + short(gas) + '</span><span><i></i>Se pasó</span></div></section>';
}
/* lo que guardarías en un año con este plan y con el que usas */
function dcAnual(a, u, mismo){
  const mx = Math.max(a, u, 1), dif = (a - u) * 12, f = (n, v, c) => '<div class="dc-an"><span>' + n + '</span><b class="num">' + money(v * 12) + '</b><i><u style="width:' + v / mx * 100 + '%;background:var(--' + c + ')"></u></i></div>';
  return '<section class="card"><div class="card-h"><h2>Ahorro en un año</h2><span class="aside num">' + (dif ? money(dif, true) : 'igual') + '</span></div>' + f(mismo ? 'Con tu prueba' : 'Con este plan', a, 'main') + f(mismo ? 'Como está hoy' : 'Con el que usas', u, 'k2') + '</section>';
}

/* un gesto (arrastrar la barra o escribir en un campo) se calcula siempre desde como estaba todo al empezar: así, si te pasas y
   te devuelves, los demás rubros también vuelven. Termina al soltar la barra o salir del campo */
let DG = null;
function dcMover(id, v){
  const pl = dcActual(), d = pl && DC[pl.id]; if (!d || !(id in d.amt)) return;
  if (!DG || DG.d !== d || DG.id !== id) DG = { d, id, amt:{ ...d.amt } };
  const amt = { ...DG.amt }, sube = Math.max(0, Math.round(v)) - amt[id]; amt[id] += sube; d.tope = false;
  if (d.comp in amt && d.comp !== id && sube < 0) amt[d.comp] -= sube;
  else if (sube > 0 && d.comp !== 'yo') {
    /* con un rubro elegido sale siempre de él; si no, primero de lo que está por repartir */
    const pide = d.comp && d.comp !== id ? sube : Math.min(sube, ajSum({ amt }) - d.inc);
    if (pide > 0) { const falta = pide - dcSacar(amt, dcFuentes(d, id), pide); if (falta > 0) { amt[id] -= falta; d.tope = true; } }
  }
  d.amt = amt; dcListo();
}
function dcListo(){ dcGuardaPrueba(); dcRefresh(); }
document.addEventListener('input', e => { const x = e.target.dataset || {};
  if (x.dcran) dcMover(x.dcran, +e.target.value); else if (x.dcamt) dcMover(x.dcamt, pesosCampo(e.target)); else if (e.target.id === 'dc-inc') pesosCampo(e.target); });
/* al salir, el campo muestra lo que quedó (0 si estaba vacío, o menos si no alcanzó). Sin repintar: cambiaría el botón que se está tocando y se perdería el toque */
document.addEventListener('focusout', e => { const x = e.target.dataset; if (!x || !x.dcamt) return; const pl = dcActual(), d = pl && DC[pl.id]; DG = null; if (d) e.target.value = nf.format(d.amt[x.dcamt] || 0); });
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.dcran) { DG = null; return; }
  if (t.id !== 'dc-comp' && t.id !== 'dc-inc') return; const d = DC[dcActual().id]; d.tope = false;
  if (t.id === 'dc-comp') d.comp = t.value;
  /* al terminar de escribir el ingreso: si baja, los rubros sin candado se ajustan; si sube, queda por repartir */
  else { const v = leerPesos(t.value); if (v) { const baja = v < d.inc; d.inc = v; if (baja) dcAjustar(d); } t.value = nf.format(d.inc);
    /* si salió del campo tocando un botón de la barra, repintar ya se comería ese toque */
    dcGuardaPrueba(); setTimeout(dcRefresh, 250); return; }
  dcListo(); });
const dcAjustar = d => { const f = -dcLibre(d); if (f > 0) d.tope = dcSacar(d.amt, dcFuentes(d), f) < f && d.comp !== 'yo'; };
document.addEventListener('click', e => {
  const el = e.target.closest('button'), x = el && el.dataset; if (!x || !el.closest('.v-decidir')) return;
  if (x.dcver) { ui.dc = x.dcver; return render(); }
  if (x.dcborrar) {
    if (!el._arm) { el._arm = true; el.textContent = '¿Eliminar?'; el.classList.add('arm'); setTimeout(() => { el._arm = false; el.textContent = '✕'; el.classList.remove('arm'); }, 4000); return; }
    const v = S.plans.find(p => p.id === x.dcborrar); if (!esBorrador(v)) return; /* nunca un plan que rige */
    S.plans = S.plans.filter(p => p !== v); delete DC[v.id]; if (ui.dc === v.id) ui.dc = null;
    dcGuardaPrueba(); save(); render(); return toast('«' + (v.name || 'Borrador') + '» eliminado', 2600); }
  const pl = dcActual(), d = pl && DC[pl.id]; if (!d) return;
  if (x.dcrubro) { PF = pl; return itemSheet(pl.items.find(i => i.id === x.dcrubro)); }
  if (x.dccand) { d.cand[x.dccand] = !dcCandado(d, pl.items.find(i => i.id === x.dccand)); d.tope = false; return dcListo(); }
  if (x.dcusual) { DG = null; dcMover(x.dcusual, Math.round(dcProm(DH.h, x.dcusual) / 1000) * 1000); DG = null; return; }
  if (x.dccuadrar) { d.amt[x.dccuadrar] += dcLibre(d); d.tope = false; return dcListo(); }
  if (x.dcajustar !== undefined) { dcAjustar(d); return dcListo(); }
  const limpia = () => { d.amt = { ...d.base }; d.inc = d.incB; d.tope = false; };
  if (x.dcdeshacer !== undefined) { limpia(); return dcListo(); }
  /* un borrador (o plan guardado) nuevo sale de lo que hay en pantalla; el plan de donde salió queda como estaba */
  const nuevo = (nombre, plan) => { const amt = pl.items.map(i => d.amt[i.id]), b = planDuplicar(pl, nombre); if (plan) b.guardado = true;
    b.income = d.inc; b.items.forEach((i, k) => i.amount = amt[k]); limpia(); ui.dc = b.id; dcGuardaPrueba(); save(); render(); return toast('«' + b.name + '» guardado. Tu plan sigue igual', 2800); };
  if (x.dcnuevo !== undefined) return nuevo(borradorNombre());
  /* dejarlo listo para más adelante: un borrador se vuelve plan guardado; desde otro plan se crea aparte */
  if (x.dccomo !== undefined) {
    if (dcLibre(d) < 0) return toast('Te pasas de tu ingreso: ajusta la diferencia', 3200);
    return planGuardarHoja(esBorrador(pl) ? { nombre:pl.name, hecho:n => { pl.name = n; pl.guardado = true; dcEscribir(d, '«' + n + '» quedó guardado'); } }
      : { borr:true, hecho:(n, plan) => nuevo(plan ? n : borradorNombre(), plan) }); }
  if (x.dcguardar !== undefined) return dcEscribir(d, 'Cambios guardados');
  /* cambiar el plan que usas: todo el ingreso debe quedar con destino (o tan suelto como estaba) y se confirma con un segundo toque */
  if (x.dcaplicar !== undefined) { const libre = dcLibre(d);
    if (libre < 0) return toast('Te pasas de tu ingreso: ajusta la diferencia', 3200);
    if (libre && libre !== d.incB - ajSum({ amt:d.base })) return toast('Dale destino a lo que está por repartir', 3200);
    if (!el._arm) { el._arm = true; el.textContent = 'Toca otra vez para cambiarlo'; return; }
    return dcEscribir(d, 'Tu plan quedó con los nuevos valores'); }
});
function dcEscribir(d, msg){ d.pl.income = d.inc; d.pl.items.forEach(i => i.amount = d.amt[i.id]); dcGuardaPrueba(); save(); render(); toast(msg, 2600); }
