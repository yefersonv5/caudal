/* ---------- plan del mes: el presupuesto como fuente única ---------- */
const CLS = [['Ahorro', 'var(--teal)'], ['Esenciales', 'var(--lila)'], ['No esenciales', 'var(--coral)']];
const isGastoItem = i => (i.cats || []).length > 0;
/* pago fijo: se paga de una vez (cadenas, recibos), no se reparte día a día en el mes */
const billCats = () => new Set((S.bills || []).filter(b => b.active !== false).map(b => b.categoryId));
const isFijo = i => isGastoItem(i) && (i.fijo === true || (i.fijo !== false && ((i.every || 1) > 1 || (i.cats || []).some(c => billCats().has(c)))));
function varBudget(pl, p){ return pl.items.filter(i => isGastoItem(i) && !isFijo(i)).reduce((a, i) => a + itemBudget(pl, i, p), 0); }
/* un pago fijo (servicio, cadena) cuenta como pagado en cuanto se registra un pago que cubra al menos la mitad:
   los servicios cambian de valor cada mes y casi nunca coinciden con lo presupuestado */
const fijoPaid = (s, b) => s > 0 && s >= b * 0.5;
function fijoState(s, b){ return fijoPaid(s, b) ? ['pos', 'Pagado ✓'] : s > 0 ? ['', 'Faltan ' + money(b - s)] : ['', 'Por pagar ' + money(b)]; }
S.plans = S.plans || [];

/* borrador: plan que no rige hasta que lo uses (columna plans.borrador). Con guardado además (plans.guardado) ya no es una prueba:
   es un plan que él dejó listo para más adelante. Todo lo que ignora borradores ignora también los guardados */
const esBorrador = pl => !!(pl && pl.borrador);
function planFor(p){
  const ps = (S.plans || []).filter(x => x.start <= p.e && !esBorrador(x)).sort((a, b) => b.start.localeCompare(a.start));
  return ps[0] || null;
}
function itemOfCat(pl, catId){
  if (!pl || !catId) return null;
  const exact = pl.items.find(i => (i.cats || []).includes(catId)); if (exact) return exact;
  const c = cat(catId); if (!c || !c.parentId) return null;
  return pl.items.find(i => (i.cats || []).includes(c.parentId)) || null;
}
/* rubros que se pagan cada N meses (ej. agua bimensual): se aparta cada mes y el tope del periodo
   suma lo apartado y no usado en los N-1 periodos anteriores */
const prevPeriod = p => periodFor(iso(new Date(parseISO(p.s).getTime() - 864e5)));
function itemSpentIn(pl, i, p){
  let s = 0;
  for (const t of S.transactions) if (inP(t, p)) {
    if (isGastoItem(i)) { if ((t.type === 'gasto' || t.type === 'transferencia') && itemOfCat(pl, t.categoryId) === i) s += enRubro(t, pl, p); }
    else if (t.type === 'transferencia' && t.toAccountId === i.acc && t.accountId !== i.acc) s += t.amount;
  }
  return s;
}
function itemBudget(pl, i, p){
  const n = Math.max(1, Math.min(12, i.every || 1)); let b = i.amount || 0;
  if (n === 1) return b;
  let q = p;
  for (let k = 1; k < n; k++) { q = prevPeriod(q); if (q.e < pl.start) break; const s = itemSpentIn(pl, i, q); if (s >= (i.amount || 0) * 0.5 && s > 0) break; b += Math.max(0, (i.amount || 0) - s); }
  return b;
}
/* rubros que se pagan cada 2 o más meses (como el agua): el recibo nunca se marca como exceso */
const quietItem = i => !!i && (i.every || 1) > 1;
const everyTxt = n => n === 2 ? 'cada 2 meses' : n === 3 ? 'cada 3 meses' : n > 1 ? 'cada ' + n + ' meses' : 'mensual';
function planTotal(pl){ return pl.items.reduce((a, i) => a + i.amount, 0); }
const savedAccs = pl => new Set(pl.items.filter(i => !isGastoItem(i) && i.acc).map(i => i.acc).concat(pl.surplus ? [pl.surplus] : []));
/* gasto pagado desde un bolsillo de ahorro (directo o con tarjeta): no descuenta del presupuesto, sin importar su categoría.
   Vale solo para gastos desde AHORRO_DESDE: los de antes se siguen contando como siempre, para no cambiar periodos ni cuentas
   ya revisadas. Un pago fijo (recibo, cadena) sí cuenta: si no, saldría por pagar. No mira si la cuenta está oculta, para que
   esconder un bolsillo no cambie lo gastado */
const AHORRO_DESDE = '2026-12-27';
const deAhorro = (id, pl) => { const a = accById(id); return !!a && !esDeuda(a) && !isCard(a) && a.id !== pl.from && (/ahorro/i.test(a.group || '') || savedAccs(pl).has(id)); };
const saleDeAhorro = (t, pl) => deAhorro(t.fund || (deudaOrigen(t) || t).accountId, pl);
/* sin rubro y pagado con un ahorro: no es Fuera del plan. Desde el periodo del 18 dic 2026 vale cualquier bolsillo de ahorro (Navidad);
   antes, solo los del plan y Excedentes, para no cambiar periodos ya revisados */
const FUERA_DESDE = '2026-12-18';
const fueraConAhorro = (t, pl, saved) => t.date >= FUERA_DESDE ? saleDeAhorro(t, pl) : saved.has(t.fund || t.accountId);
const pagaAhorro = (t, pl, it) => !!it && t.type === 'gasto' && t.date >= AHORRO_DESDE && !isFijo(it) && saleDeAhorro(t, pl);

/* lo real del periodo contra el plan */
function planReal(pl, p){
  const r = {}; pl.items.forEach(i => r[i.id] = 0);
  let out = 0, fromSaved = 0, inc = 0, exc = 0; const outCats = {}, saved = savedAccs(pl);
  for (const t of S.transactions) {
    if (!inP(t, p)) continue;
    if (t.type === 'ingreso') inc += t.amount;
    else if (t.type === 'gasto') {
      if (pagaExc(t, pl, p)) { exc += t.amount; continue; } /* pagado con Excedentes: no gasta del plan */
      if (yaDescontado(t)) continue; /* asumiste un préstamo que su rubro ya había descontado */
      const it = itemOfCat(pl, t.categoryId);
      if (it && !pagaAhorro(t, pl, it)) r[it.id] += t.amount;
      else if (it || fueraConAhorro(t, pl, saved)) fromSaved += t.amount;
      else { out += t.amount; const pc = parentOf(cat(t.categoryId)); const k = pc ? pc.id : '_'; outCats[k] = (outCats[k] || 0) + t.amount; }
    } else if (t.type === 'transferencia') {
      const pr = prestamoEnPeriodo(t, p), ir = pr && itemOfCat(pl, t.categoryId); /* préstamo: cuenta en el rubro de donde salió */
      if (ir) { r[ir.id] += pr; continue; }
      if (fueraDelPlan(t)) continue; /* lo que sobró del periodo anterior o llegó aparte no es el ahorro de este mes */
      const it = pl.items.find(i => !isGastoItem(i) && i.acc === t.toAccountId && t.accountId !== i.acc);
      if (it) r[it.id] += t.amount;
    }
  }
  return { r, out, outCats, fromSaved, inc, exc };
}

/* lo que queda por gastar del plan en el periodo: presupuesto de los rubros de gasto menos lo gastado en ellos.
   Lo que te pasas en un rubro se descuenta del total, salvo en los recibos de cada 2 o más meses,
   que nunca cuentan como exceso. Inicio y Plan muestran este mismo número. */
function planQueda(pl, p, R){
  return pl.items.filter(isGastoItem).reduce((a, i) => { const b = itemBudget(pl, i, p), s = R.r[i.id] || 0; return a + b - (quietItem(i) ? Math.min(s, b) : s); }, 0);
}

/* repartir el sueldo: cuánto debe salir de la cuenta del sueldo hacia cada cuenta.
   El sobrante del periodo anterior que llega a una cuenta no cuenta como parte del reparto del mes. */
/* traslados que no son el ahorro del mes: el reparto del sobrante (src 'sobrante') y lo que llegó aparte del sueldo,
   como la prima o lo que el sueldo trajo de más (src 'extra', desde el Día de pago) */
const fueraDelPlan = t => t.src === 'sobrante' || t.src === 'extra';
function planDests(pl, p){
  const m = {};
  for (const i of pl.items) if (i.acc && i.acc !== pl.from) { const d = m[i.acc] = m[i.acc] || { acc:i.acc, amount:0, names:[] }; d.amount += i.amount; d.names.push(i.name); }
  for (const d of Object.values(m)) d.done = S.transactions.filter(t => t.type === 'transferencia' && !fueraDelPlan(t) && t.toAccountId === d.acc && t.accountId !== d.acc && inP(t, p)).reduce((a, t) => a + t.amount, 0);
  return Object.values(m).sort((a, b) => b.amount - a.amount);
}
const accShort = id => { const a = accById(id); if (!a) return 'Sin cuenta'; const m = a.name.match(/^\(([^)]+)\)/), n = m ? m[1].replace(/[^\p{L}\p{N} ]/gu, '').trim() : a.name;
  const ma = a.parentAcc && accById(a.parentAcc); return ma ? ma.name + ' · ' + n : n; }; /* una subcuenta lleva el nombre de su cuenta */

function vPlan(p){
  const pl = planFor(p);
  let out = '<div class="hello"><h1>Tu plan</h1><p>Lo que planeaste contra lo que pasó, del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + '</p></div>';
  const metas = metasCard();
  if (!pl) {
    const has = Object.keys(S.budgets || {}).length;
    return out + '<section class="card glow"><h2 style="margin:0;font-size:17px;font-weight:500">Arma tu plan del mes</h2><p class="insight">Define cuánto entra y a dónde va cada peso: lo que gastas por categoría y lo que guardas en tus cuentas de ahorro. Caudal lo compara con lo que registras y te arma el reparto del día de pago.</p>' +
      '<button class="btn" data-pnew>' + (has ? 'Crear plan desde mis presupuestos' : 'Crear mi plan') + '</button></section>' + metas;
  }
  const R = planReal(pl, p), N = daysIn(p), ti = todayIdx(p), today = iso(new Date());
  const isCur = today >= p.s && today <= p.e, el = isCur ? (ti + 1) / N : 1;
  const total = planTotal(pl);
  const left = planQueda(pl, p, R);
  const free = pl.income - total, prox = planesOrden().find(v => v.start > p.e) || null; /* el plan que viene, si ya lo programaste */

  /* arriba, el plan que usas: tocarlo abre Mis planes (sus características, borradores y cambiar de plan) */
  const nPl = (S.plans || []).length;
  out += '<button class="card pswitch" type="button" data-pvers><span class="ico" aria-hidden="true">📋</span><span class="nm"><small>' + (isCur ? 'Plan que usas' : 'Plan de ese periodo') + '</small><b>' + esc(pl.name || 'Plan') + '</b>' +
    (isCur && prox ? '<small>Desde el ' + fechaLarga(prox.start) + ': ' + esc(prox.name || 'Plan') + '</small>' : '') + '</span><span class="pill">' + (nPl > 1 ? 'Mis planes' : 'Ver') + '</span></button>';
  /* resumen: lo que queda por gastar y, debajo, ingreso, lo que ha entrado y lo que no tiene destino */
  out += '<section class="card glow"><div class="card-h"><span class="label">' + (isCur ? 'Te queda por gastar' : 'Quedó sin gastar') + '</span><button class="pill solid" data-pedit>Editar</button></div>' +
    '<div class="big num ' + (left < 0 ? 'neg' : '') + '">' + (left < 0 ? '<small>−</small>' : '') + '<small>$</small>' + nf.format(Math.abs(left)) + '</div>' +
    '<div class="stats3"><div><span>Ingreso</span><b class="num">' + money(pl.income) + '</b></div><div><span>Ha entrado</span><b class="num ' + (R.inc >= pl.income ? 'pos' : '') + '">' + money(R.inc) + '</b></div>' +
    '<div><span>' + (free >= 0 ? 'Sin asignar' : 'Asignas de más') + '</span><b class="num ' + (free < 0 ? 'neg' : '') + '">' + money(Math.abs(free)) + '</b></div></div></section>';

  out += repartirCard(pl, p, R, isCur);
  /* rubros */
  out += '<section class="card p-rub"><div class="card-h"><h2>Rubros</h2><div class="pills">' + (isCur ? '<button class="pill solid" data-preac>Reacomodar</button>' : '') + '<button class="pill" data-padd>Agregar</button></div></div>';
  for (const [k, col] of CLS.concat([['_otros', PAL.gris]])) {
    const its = pl.items.filter(i => k === '_otros' ? !CLS.some(c => c[0] === i.cls) : i.cls === k); if (!its.length) continue;
    out += '<div><div class="pgroup"><i style="background:' + col + '"></i>' + (k === '_otros' ? 'Otros' : k) + '<span class="num">' + money(its.reduce((a, i) => a + i.amount, 0)) + '</span></div><div class="ctas-l">' +
      its.map((i, n) => carpetaRubro(pl, i, p, R, n, true)).join('') + '</div></div>';
  }
  out += '</section>';
  out += excCard(pl, p, R);
  out += fueraPlanCard(R);
  return out + metas;
}

/* gastos que ningún rubro cubre y lo pagado con ahorros */
function fueraPlanCard(R){
  if (!(R.out > 0 || R.fromSaved > 0)) return '';
  const rows = Object.entries(R.outCats).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return '<section class="card"><div class="card-h"><h2>Fuera del plan</h2><span class="aside num">' + money(R.out) + '</span></div>' +
      '<p class="insight">' + (R.out > 0 ? 'Gastos en categorías que ningún rubro cubre.' : 'Todo tu gasto cae dentro de algún rubro.') + (R.fromSaved > 0 ? ' Además pagaste <b>' + money(R.fromSaved) + '</b> con tus ahorros.' : '') + '</p>' +
      (rows.length ? '<div>' + rows.map(([id, v]) => { const c = cat(id); return '<div class="set"><div class="t"><b>' + esc(c ? c.emoji + ' ' + c.name : 'Sin categoría') + '</b></div><span class="num">' + money(v) + '</span></div>'; }).join('') + '</div>' : '') + '</section>';
}

function repartirCard(pl, p, R, isCur){
  const ds = planDests(pl, p); if (!ds.length) return '';
  const pend = ds.filter(d => d.done < d.amount), si = isCur ? sobranteInfo() : null, left = si && si.cerca ? si.left : 0;
  if (!pend.length && left < 1000) return ''; /* todo repartido: no ocupa espacio (el Día de pago sigue en Inicio) */
  /* el sobrante solo se ofrece en los primeros 5 días del periodo: es lo que quedó del periodo anterior */
  let h = '<section class="card"><div class="card-h"><h2>Repartir el sueldo</h2>' + (isCur && todayIdx(p) <= 7 ? '<button class="pill" data-dpopen>Día de pago</button>' : isCur ? '<button class="pill" data-dpadelantar>¿Te pagaron antes?</button>' : '<span class="aside">desde ' + esc(accShort(pl.from)) + '</span>') + '</div>' +
    '<p class="insight">' + (pend.length ? (isCur ? 'Mueve cada parte a su cuenta. Un toque y queda registrada la transferencia.' : 'Esto quedó sin mover en ese periodo.') : '<b>Todo repartido.</b> Cada cuenta recibió lo de su plan.') + '</p><div>';
  for (const d of ds) {
    const ok = d.done >= d.amount, falta = d.amount - d.done;
    h += '<div class="prep' + (ok ? ' ok' : '') + '"><div class="rmain"><b>' + esc(accShort(d.acc)) + '</b><span>' + esc(d.names.join(', ') === accShort(d.acc) ? 'Ahorro del mes' : d.names.join(', ')) + '</span></div><div class="ramt num"><span>' + money(d.amount) + '</span>' + (d.done && !ok ? '<small>faltan ' + money(falta) + '</small>' : '') + '</div>' +
      (ok ? '<span class="pchk" aria-label="Hecho">✓</span>' : isCur && pl.from ? '<button class="pill solid" data-prep="' + esc(d.acc) + '">Mover</button>' : '') + '</div>';
  }
  if (left >= 1000) h += '<div class="prep"><div class="rmain"><b>Sobrante</b><span>Lo que quedó del periodo anterior: ' + esc(sobFuentes(si)) + '</span></div><div class="ramt num"><span>' + money(left) + '</span></div><button class="pill solid" data-sobra>Repartir</button></div>';
  h += '</div>';
  if (isCur && pl.from && pend.length > 1) h += '<button class="btn block" data-prepall>Mover todo · ' + money(pend.reduce((a, d) => a + d.amount - d.done, 0)) + '</button>';
  return h + '</section>';
}

function planMove(pl, acc, amount, note){
  if (!pl.from || !amount) return;
  S.transactions.push({ id:uid(), type:'transferencia', amount:Math.round(amount), date:iso(new Date()), ts:Date.now(), accountId:pl.from, toAccountId:acc, note, src:'plan' });
}
/* mueve lo que falta del reparto del sueldo (a una cuenta o a todas); devuelve cuántas transferencias registró */
function planRepartir(pl, p, acc){
  const ds = planDests(pl, p).filter(x => x.done < x.amount && (!acc || x.acc === acc));
  ds.forEach(x => planMove(pl, x.acc, x.amount - x.done, 'Plan: ' + x.names.join(', ')));
  return ds.length;
}

/* ----- editar plan y rubros ----- */
let PF = null, IF = null;
function newPlan(fromBudgets){
  const p = period(0), sal = S.categories.find(c => c.type === 'ingreso' && !c.parentId && /salari|sueldo|n[oó]mina/i.test(c.name));
  const from = (() => { const t = S.transactions.find(x => x.type === 'ingreso' && sal && x.categoryId === sal.id); return t ? t.accountId : lastAccount(); })();
  const pl = { id:uid(), name:'Plan ' + p.start.getFullYear(), income:(sal && S.budgets[sal.id]) || 0, start:p.s, from, surplus:null, items:[] };
  if (fromBudgets) for (const [id, v] of Object.entries(S.budgets || {})) { const c = cat(id); if (!c || c.type !== 'gasto') continue;
    pl.items.push({ id:uid(), name:c.name, amount:v, cls:'Esenciales', cats:[id], acc:from }); }
  return pl;
}
/* hoja del plan: primero los rubros (lo que más se ajusta); ingreso, cuentas y Excedentes plegados;
   al final su nombre y desde cuándo rige */
function planSheet(pl){
  PF = pl;
  ajIniciar(pl);
  let h = '<div class="sheet-h"><b id="sheet-title">' + esc(pl.name || 'Tu plan') + (esBorrador(pl) ? ' <span class="vchip ' + PL_CHIP[planEstado(pl)][0] + '">' + PL_CHIP[planEstado(pl)][1] + '</span>' : '') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    ajBloque() +
    '<details class="fold"><summary>Ingreso, cuentas y Excedentes<span class="num">' + money(pl.income) + '</span></summary><div class="form">' +
    '<div class="field"><label class="label" for="p-inc">Ingreso mensual</label><input class="inp num" id="p-inc" inputmode="numeric" value="' + (pl.income ? nf.format(pl.income) : '') + '" placeholder="0"></div>' +
    '<div class="field"><label class="label" for="p-from">Cuenta donde llega el sueldo</label><select class="inp" id="p-from">' + accOptions(pl.from, 'Elige una cuenta') + '</select></div>' +
    '<div class="field"><label class="label" for="p-sur">Cuenta para lo que sobre</label><select class="inp" id="p-sur">' + accOptions(pl.surplus, 'Ninguna') + '</select></div>' + excAjustes(pl) + '</div></details>' +
    /* nombre del plan y desde cuándo rige; los demás planes y los borradores viven en Plan › Mis planes */
    '<details class="fold"><summary>Nombre' + (esBorrador(pl) ? '' : ' y fecha') + '<span>' + esc(pl.name || 'Plan') + '</span></summary><div class="form">' +
      '<div class="field"><label class="label" for="p-name">Nombre del plan</label><input class="inp" id="p-name" value="' + esc(pl.name || '') + '" autocomplete="off"></div>' +
      (esBorrador(pl) ? '' : '<div class="field"><label class="label" for="p-start">Rige desde</label><input class="inp" type="date" id="p-start" value="' + esc(pl.start) + '"></div>') + '</div></details>' +
    '<button class="btn ghost block" type="button" data-pvers>Mis planes</button>' +
    '<button class="btn block" type="button" id="p-listo" data-close>Listo</button></div>';
  openSheet(h); ajRefresh();
}
/* ----- Mis planes: el que usas (activo), el que viene si lo programaste, los guardados para más adelante, los borradores para experimentar
   y los anteriores. Un plan rige desde su fecha hasta que empieza el siguiente; los periodos pasados se siguen
   comparando con el que tenían. Usar un borrador lo saca de borradores; usar uno anterior crea una copia. ----- */
const planesOrden = () => (S.plans || []).filter(x => !esBorrador(x)).sort((a, b) => a.start.localeCompare(b.start));
const fechaLarga = ds => fmtShort(parseISO(ds)) + ' ' + ds.slice(0, 4);
const diaAntes = ds => iso(new Date(parseISO(ds).getTime() - 864e5));
const proxInicio = () => iso(new Date(parseISO(period(0).e).getTime() + 864e5));
function planEstado(v){ const p0 = period(0); return esBorrador(v) ? (v.guardado ? 'guardado' : 'borrador') : v === planFor(p0) ? 'activo' : v.start > p0.e ? 'proxima' : 'anterior'; }
const PL_CHIP = { activo:['on', 'Activo'], proxima:['next', 'Próximo'], guardado:['', 'Guardado'], borrador:['draft', 'Borrador'], anterior:['', 'Anterior'] };
function planFila(v){
  const [c, t] = PL_CHIP[planEstado(v)], vs = planesOrden(), sig = vs[vs.indexOf(v) + 1];
  const sub = esBorrador(v) ? plural(v.items.length, 'rubro', 'rubros') + (v.guardado ? ' · listo para usar' : ' · sin usar') : 'Desde el ' + fechaLarga(v.start) + (sig ? ' hasta el ' + fechaLarga(diaAntes(sig.start)) : '');
  return '<button class="acc ver" type="button" data-pver="' + esc(v.id) + '"><span class="nm">' + esc(v.name || 'Plan') + ' <span class="vchip ' + c + '">' + t + '</span><small>' + sub + '</small></span><span class="am num">' + money(planTotal(v)) + '</span></button>';
}
function misPlanes(){
  const todos = S.plans || [], est = v => planEstado(v), lista = l => '<section class="card" style="padding:4px 16px">' + l.map(planFila).join('') + '</section>';
  const usa = todos.filter(v => ['activo', 'proxima'].includes(est(v))).sort((a, b) => a.start.localeCompare(b.start)), gua = todos.filter(v => est(v) === 'guardado'), bor = todos.filter(v => est(v) === 'borrador'), ant = planesOrden().filter(v => est(v) === 'anterior').reverse();
  pintarHoja('<div class="sheet-h"><b id="sheet-title">Mis planes</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    lista(usa) +
    (gua.length ? '<span class="label">Guardados para más adelante</span>' + lista(gua) : '') +
    '<span class="label">Borradores</span>' + (bor.length ? lista(bor) : '<p class="note" style="padding:0;margin:-6px 0 0">Prueba otra forma de repartir tu plata sin tocar la que usas. Cuando te convenza, la usas desde el próximo periodo.</p>') +
    '<button class="btn ghost block" type="button" data-pnuevo>+ Nuevo borrador</button>' +
    (ant.length ? '<details class="fold"><summary>Planes anteriores<span>' + ant.length + '</span></summary><section class="card" style="padding:4px 16px;margin-top:8px">' + ant.map(planFila).join('') + '</section></details>' : '') + '</div>');
}
/* detalle de un plan: sus características (a dónde va el ingreso) y, si no es el que usas, cómo te iría con él */
function planVer(id){
  const v = (S.plans || []).find(x => x.id === id); if (!v) return misPlanes();
  const p0 = period(0), act = planFor(p0), est = planEstado(v), tot = planTotal(v), [c, t] = PL_CHIP[est];
  const segs = CLS.map(([k, col]) => ({ name:k, color:col, v:v.items.filter(i => i.cls === k).reduce((a, i) => a + i.amount, 0) })).filter(x => x.v > 0);
  if (v.income > tot) segs.push({ name:'Sin asignar', color:PAL.gris, v:v.income - tot });
  let h = '<div class="sheet-h"><b id="sheet-title">' + esc(v.name || 'Plan') + ' <span class="vchip ' + c + '">' + t + '</span></b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">';
  if (act && v !== act) {
    const q = planQueda(v, p0, planReal(v, p0)), qa = planQueda(act, p0, planReal(act, p0));
    const cambios = v.items.map(i => { const o = act.items.find(x => x.name === i.name); return { n:i.name, a:o ? o.amount : 0, b:i.amount }; }).filter(x => x.a !== x.b)
      .concat(act.items.filter(o => !v.items.some(i => i.name === o.name)).map(o => ({ n:o.name, a:o.amount, b:0 })));
    h += '<section class="card" style="padding:14px 16px"><span class="label">Si lo usaras este periodo</span><div class="tile-v num' + (q < 0 ? ' neg' : '') + '">' + money(q) + '</div><span class="tile-s">por gastar, frente a ' + money(qa) + ' con el que usas</span>' +
      (cambios.length ? '<div class="pgroup" style="padding-top:10px">Lo que cambia</div>' + cambios.slice(0, 10).map(x => '<div class="set"><div class="t"><b>' + esc(x.n) + '</b><span>' + (x.a ? money(x.a) : 'Nuevo') + ' → ' + (x.b ? money(x.b) : 'Lo quitas') + '</span></div><span class="num ' + (x.b > x.a ? 'neg' : 'pos') + '">' + (x.b > x.a ? '+' : '−') + money(Math.abs(x.b - x.a)) + '</span></div>').join('') : '<p class="note" style="padding:0;margin:8px 0 0">Igual al que usas.</p>') + '</section>';
    if (est !== 'activo') h += '<button class="btn accent block" type="button" data-pusar="' + esc(v.id) + '" data-desde="prox">Usar desde el próximo periodo</button>';
  }
  h += '<section class="card" style="padding:14px 16px"><span class="label">A dónde va tu ingreso de ' + money(v.income) + '</span>' +
    '<div class="flowbar" aria-hidden="true">' + segs.map(x => '<i style="width:' + (x.v / Math.max(v.income, tot, 1) * 100).toFixed(1) + '%;background:' + x.color + '"></i>').join('') + '</div><div class="plegend">' +
    segs.map(x => '<div><i style="background:' + x.color + '"></i><span class="nm">' + esc(x.name) + '</span><span class="num">' + money(x.v) + '</span><span class="pc num">' + Math.round(x.v / (v.income || tot || 1) * 100) + '%</span></div>').join('') + '</div>' +
    '<p class="note" style="padding:0;margin:0">' + plural(v.items.length, 'rubro', 'rubros') + (esBorrador(v) ? ' · sin usar' : ' · desde el ' + fechaLarga(v.start)) + '</p></section>';
  h += '<button class="btn block' + (est === 'activo' ? ' accent' : ' ghost') + '" type="button" data-pedit="' + esc(v.id) + '">' + (est === 'activo' ? 'Editar rubros' : 'Ver y editar rubros') + '</button>';
  const mas = [];
  if (est === 'borrador') mas.push('<button class="pill" type="button" data-pguardar="' + esc(v.id) + '">Guardar como plan</button>');
  if (est !== 'activo') mas.push('<button class="pill" type="button" data-pusar="' + esc(v.id) + '" data-desde="este">Usar desde este periodo</button>');
  mas.push('<button class="pill" type="button" data-pdup="' + esc(v.id) + '">Duplicar como borrador</button>');
  if (est !== 'activo') mas.push('<button class="pill" type="button" data-pborrar="' + esc(v.id) + '">Eliminar</button>');
  pintarHoja(h + '<div class="pills" style="justify-content:center">' + mas.join('') + '</div></div>');
}
/* primer número libre: al eliminar borradores no se repiten nombres */
function borradorNombre(){ let n = 1; while (S.plans.some(v => v.name === 'Borrador ' + n)) n++; return 'Borrador ' + n; }
/* copia de un plan como borrador nuevo */
function planDuplicar(v, nombre){
  const pl = { ...JSON.parse(JSON.stringify(v)), id:uid(), name:nombre, start:period(0).s };
  pl.borrador = true; delete pl.guardado; pl.items.forEach(i => i.id = uid()); S.plans.push(pl); return pl;
}
/* ponerle nombre a lo que se guarda. o = { nombre, borr, hecho(nombre, esPlan) }; con borr también se puede dejar como borrador */
let PG = null;
function planGuardarHoja(o){
  PG = o; const propio = o.nombre && !/^Borrador \d+$/.test(o.nombre), f = parseISO(proxInicio());
  openSheet('<div class="sheet-h"><b id="sheet-title">Guardar como plan</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="pgf">' +
    '<div class="field"><label class="label" for="pg-n">Nombre</label><input class="inp" id="pg-n" autocomplete="off" maxlength="60" value="' + esc(propio ? o.nombre : 'Plan ' + MESL[f.getMonth()] + ' ' + f.getFullYear()) + '"></div>' +
    '<p class="note" style="padding:0">Queda guardado para más adelante y no cambia el plan que usas. Cuando llegue el momento, lo abres y tocas Usar.</p>' +
    '<button class="btn accent block" type="submit">Guardar como plan</button>' + (o.borr ? '<button class="btn ghost block" type="submit" data-pgborr>Dejarlo como borrador</button>' : '') + '</form>');
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'pgf') return; e.preventDefault();
  const o = PG, plan = !(e.submitter && e.submitter.dataset.pgborr !== undefined), n = $('#pg-n').value.trim(); if (!o) return;
  if (plan && !n) return toast('Escribe un nombre');
  PG = null; closeSheet(); o.hecho(n, plan);
});
/* usar un plan desde este periodo o el próximo. Si otro plan ya empezaba ese mismo día, pasa a guardados.
   Un borrador o un guardado se usa tal cual; uno que ya rigió antes se copia, para no cambiar los periodos pasados. */
function planUsar(v, desde){
  const ini = desde === 'este' ? period(0).s : proxInicio();
  for (const o of S.plans) if (o !== v && !esBorrador(o) && o.start === ini) o.borrador = o.guardado = true;
  let pl = v;
  if (esBorrador(v)) { delete v.borrador; delete v.guardado; v.start = ini; }
  else if (v.start !== ini) { pl = planDuplicar(v, v.name); delete pl.borrador; pl.start = ini; }
  /* lo programado más adelante que este vuelve a guardados, para que no lo tape */
  for (const o of S.plans) if (o !== pl && !esBorrador(o) && o.start > ini) o.borrador = o.guardado = true;
  save(); render(); toast('«' + (pl.name || 'Plan') + '» rige desde el ' + fechaLarga(ini), 3000); misPlanes();
}

/* ----- hoja de un rubro: arriba lo esencial (para qué es, nombre, valor y qué gastos cuentan); lo demás plegado ----- */
/* rubro de la versión donde ya cuenta una categoría, sin contar el que se edita */
const rubroDeCat = (pl, cid, sinId) => pl.items.find(i => i.id !== sinId && (i.cats || []).includes(cid)) || null;
/* categoría de gasto que se llama como el rubro ("GYM 💪" encuentra "GYM") */
const catPorNombre = name => { const n = norm(name); return n ? S.categories.find(c => c.type === 'gasto' && !c.hidden && norm(c.name) === n) || null : null; };
/* separa el emoji del nombre para crear la categoría: "GYM 💪" da "GYM" y 💪 */
const EMOJI = /\p{Extended_Pictographic}️?/gu;
const partirEmoji = t => ({ name: t.replace(EMOJI, '').replace(/\s+/g, ' ').trim() || t, emoji: (t.match(EMOJI) || ['•'])[0] });

/* i: rubro a editar; pre: datos para uno nuevo ({ name, cats, back }), back = categoría a la que se vuelve al guardar */
function itemSheet(i, pre){
  const pl = PF || planFor(period(ui.offset)); if (!pl) return;
  PF = pl;
  IF = i ? JSON.parse(JSON.stringify(i)) : { id:null, name:'', amount:0, cls:'Esenciales', cats:[], acc:pl.from, every:1, ...(pre || {}) };
  IF._g = IF.id ? isGastoItem(IF) : true; IF._touched = !!(IF.cats || []).length;
  const g = IF._g, fijo = isFijo({ ...IF, cats:['x'] });
  const accF = '<div class="field" id="i-accf"><label class="label" for="i-acc" id="i-acc-l">' + (g ? 'Dónde vive esta plata' : 'Cuenta de ahorro') + '</label><select class="inp" id="i-acc">' + accOptions(IF.acc, 'Sin cuenta') + '</select></div>';
  const h = '<div class="sheet-h"><b id="sheet-title">' + (IF.id ? esc(IF.name) : 'Nuevo rubro') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="pitemf" novalidate>' +
    '<div class="seg" role="group" aria-label="Para qué es"><button type="button" data-pkind="g" aria-pressed="' + g + '">Para gastar</button><button type="button" data-pkind="a" aria-pressed="' + !g + '">Para ahorrar</button></div>' +
    '<div class="field"><label class="label" for="i-name">Nombre</label><input class="inp" id="i-name" value="' + esc(IF.name) + '" placeholder="Ej. GYM, Mercado, Ahorro moto" autocomplete="off"></div>' +
    '<div class="field"><label class="label" for="i-amt">Valor mensual</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="i-amt" inputmode="numeric" class="num" value="' + (IF.amount ? nf.format(IF.amount) : '') + '" placeholder="0" style="font-size:28px"></div></div>' +
    '<div class="field" id="i-cats"' + (g ? '' : ' hidden') + '><span class="label">¿Qué gastos cuentan aquí?</span><div id="i-catbox">' + itemCats() + '</div></div>' +
    '<div class="field"><span class="label">Clasificación</span><div class="chips">' + CLS.map(([k]) => '<button type="button" class="chip" data-pcls="' + k + '" aria-pressed="' + (IF.cls === k) + '">' + k + '</button>').join('') + '</div></div>' +
    (g ? '' : accF) +
    '<details class="fold" id="i-mas"><summary>Más opciones<span>' + esc(everyTxt(IF.every || 1)) + (g && fijo ? ' · pago fijo' : '') + '</span></summary><div class="form" id="i-masb">' +
    '<div class="field"><span class="label">Se paga</span><div class="chips">' + [[1,'Cada mes'],[2,'Cada 2 meses'],[3,'Cada 3 meses']].map(([n, l]) => '<button type="button" class="chip" data-pevery="' + n + '" aria-pressed="' + ((IF.every || 1) === n) + '">' + l + '</button>').join('') + '</div><span class="tile-s">El valor mensual es lo que apartas cada mes. Si se paga cada 2 meses, el tope del mes del pago suma lo apartado.</span></div>' +
    '<div class="field" id="i-fijo"' + (g ? '' : ' hidden') + '><span class="label">Cómo se gasta</span><div class="chips"><button type="button" class="chip" data-pfijo="0" aria-pressed="' + !fijo + '">Poco a poco en el mes</button><button type="button" class="chip" data-pfijo="1" aria-pressed="' + fijo + '">De una vez (pago fijo)</button></div><span class="tile-s">Los pagos fijos (cadenas, recibos) se muestran aparte en Inicio hasta que los pagues.</span></div>' +
    (g ? accF : '') + '</div></details>' +
    '<div class="err" id="i-err"></div><button class="btn block" type="submit">' + (IF.id ? 'Guardar rubro' : 'Agregar rubro') + '</button>' +
    (IF.id ? '<button class="btn ghost block" type="button" id="i-del">Eliminar rubro</button>' : '') + '</form>';
  openSheet(h);
}

/* selector de categorías del rubro: sugerencia por el nombre, chips y avisos de las que vienen de otro rubro */
function itemCats(){
  const pl = PF, sel = new Set(IF.cats), name = IF.name.trim(), igual = catPorNombre(name);
  /* avisos arriba, a la vista: categorías elegidas que hoy cuentan en otro rubro */
  const avisos = IF.cats.map(cid => { const o = rubroDeCat(pl, cid, IF.id), c = cat(cid); if (!o || !c) return '';
    return o.cats.length > 1 ? c.name + ' sale del rubro ' + o.name + ' y pasa a este.' : c.name + ' ya es la única categoría del rubro ' + o.name + '. Quítala de aquí o cámbiala allá.'; }).filter(Boolean);
  let h = avisos.length ? '<p class="note warn" style="padding:0;margin:0 0 8px">' + avisos.map(esc).join('<br>') + '</p>' : '';
  if (name && !igual && !IF.newCat) h += '<button type="button" class="pill solid" data-pnewcat="1">+ Crear categoría «' + esc(partirEmoji(name).name) + '»</button>';
  else if (igual && !sel.has(igual.id)) h += '<button type="button" class="pill solid" data-pcat="' + esc(igual.id) + '">Usar ' + esc(igual.emoji + ' ' + igual.name) + '</button>';
  if (IF.newCat) h += '<div class="chips" style="margin-bottom:8px"><button type="button" class="chip" data-pnewcat="0" aria-pressed="true">' + esc(partirEmoji(name).emoji + ' ' + partirEmoji(name).name) + '<span class="chip-en">nueva</span></button></div>';
  if (h) h = '<div style="margin-bottom:10px">' + h + '</div>';
  const chip = (c, sub) => { const otro = rubroDeCat(pl, c.id, IF.id);
    return '<button type="button" class="chip' + (sub ? ' sub' : '') + '" data-pcat="' + esc(c.id) + '" aria-pressed="' + sel.has(c.id) + '">' + esc(sub ? c.name : c.emoji + ' ' + c.name) + (otro ? '<span class="chip-en">en ' + esc(otro.name) + '</span>' : '') + '</button>'; };
  h += S.categories.filter(c => !c.parentId && c.type === 'gasto' && (!c.hidden || sel.has(c.id))).map(p0 =>
    '<div class="chips" style="margin-bottom:8px">' + chip(p0) + S.categories.filter(c => c.parentId === p0.id && (!c.hidden || sel.has(c.id))).map(s => chip(s, true)).join('') + '</div>').join('');
  return h;
}
const itemCatsRefresh = () => { const box = $('#i-catbox'); if (box) box.innerHTML = itemCats(); };

function readItem(){
  IF.name = $('#i-name').value.trim(); IF.amount = leerPesos($('#i-amt').value); IF.acc = $('#i-acc').value || null;
  if (!IF._g) { IF.cats = []; IF.newCat = false; }
  const bloquea = IF.cats.find(cid => { const o = rubroDeCat(PF, cid, IF.id); return o && o.cats.length === 1; });
  return !IF.name ? 'Escribe un nombre.' : !IF.amount ? 'Escribe el valor mensual.' : IF._g && !IF.cats.length && !IF.newCat ? 'Elige al menos una categoría o crea una nueva.' : bloquea ? cat(bloquea).name + ' ya cuenta en otro rubro: quítala de aquí.' : !IF._g && !IF.acc ? 'Elige la cuenta de ahorro.' : '';
}

document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  const d = el.dataset;
  if (d.pnew !== undefined) { const pl = newPlan(Object.keys(S.budgets || {}).length > 0); (S.plans = S.plans || []).push(pl); save(); render(); return planSheet(pl); }
  if (d.pedit !== undefined) { const pl = d.pedit ? S.plans.find(x => x.id === d.pedit) : planFor(period(ui.offset)); if (pl) planSheet(pl); return; }
  if (d.pvers !== undefined) return misPlanes();
  if (d.pver) return planVer(d.pver);
  if (d.pnuevo !== undefined) { const act = planFor(period(0)); if (!act) return;
    const pl = planDuplicar(act, borradorNombre()); save(); render(); toast('Borrador creado: cámbialo sin miedo'); return planSheet(pl); }
  if (d.pdup) { const v = S.plans.find(x => x.id === d.pdup); if (!v) return; const pl = planDuplicar(v, (v.name || 'Plan') + ' (copia)'); save(); render(); toast('Copia guardada en borradores'); return planVer(pl.id); }
  if (d.pguardar) { const v = S.plans.find(x => x.id === d.pguardar); if (!v) return;
    return planGuardarHoja({ nombre:v.name, hecho:n => { v.name = n; v.guardado = true; save(); render(); toast('«' + n + '» quedó guardado'); planVer(v.id); } }); }
  if (d.pusar) { const v = S.plans.find(x => x.id === d.pusar); if (v) planUsar(v, d.desde); return; }
  if (d.pborrar) { const v = S.plans.find(x => x.id === d.pborrar); if (!v) return;
    if (!el._arm) { el._arm = true; el.textContent = 'Toca otra vez para eliminar'; el.classList.add('danger'); return; }
    S.plans = S.plans.filter(x => x !== v); save(); render(); toast('Plan eliminado'); return misPlanes(); }
  if (d.pitem) { const pl = (PF && PF.items.some(i => i.id === d.pitem)) ? PF : planFor(period(ui.offset)); if (!pl) return; PF = pl; return itemSheet(pl.items.find(i => i.id === d.pitem)); }
  if (d.padd !== undefined) { if (!PF) PF = planFor(period(ui.offset)); return itemSheet(null); }
  if (d.prep || d.prepall !== undefined || d.pexc) {
    const p = period(ui.offset), pl = planFor(p); if (!pl || !pl.from) return toast('Elige la cuenta donde llega el sueldo');
    if (d.pexc) { planMove(pl, pl.surplus, +d.pexc, 'Sobrante del plan'); save(); render(); return toast('Sobrante movido a ' + accShort(pl.surplus)); }
    const n = planRepartir(pl, p, d.prepall !== undefined ? null : d.prep);
    save(); render(); return toast(n === 1 ? 'Movido' : n + ' transferencias registradas', 2600);
  }
  if (d.pcls && IF) { IF.cls = d.pcls; document.querySelectorAll('[data-pcls]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  if (d.pkind && IF) { IF._g = d.pkind === 'g'; document.querySelectorAll('[data-pkind]').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#i-cats').hidden = !IF._g; $('#i-fijo').hidden = !IF._g;
    /* la cuenta es esencial en un ahorro, así que sale de Más opciones; en un gasto vuelve a quedar plegada */
    $('#i-acc-l').textContent = IF._g ? 'Dónde vive esta plata' : 'Cuenta de ahorro'; if (IF._g) $('#i-masb').append($('#i-accf')); else $('#i-mas').before($('#i-accf')); return; }
  if (d.pfijo !== undefined && IF) { IF.fijo = d.pfijo === '1'; document.querySelectorAll('[data-pfijo]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  if (d.pevery && IF) { IF.every = +d.pevery; document.querySelectorAll('[data-pevery]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  if (d.pcat && IF) { IF._touched = true; IF.cats = IF.cats.includes(d.pcat) ? IF.cats.filter(x => x !== d.pcat) : [...IF.cats, d.pcat]; return itemCatsRefresh(); }
  if (d.pnewcat && IF) { IF._touched = true; IF.newCat = d.pnewcat === '1'; return itemCatsRefresh(); }
  if (el.id === 'i-del' && IF && PF) { if (!IF._arm) { IF._arm = true; el.textContent = 'Toca otra vez para eliminar'; el.className = 'btn danger block'; return; }
    PF.items = PF.items.filter(i => i.id !== IF.id); save(); const pl = PF; IF = null; render(); toast('Rubro eliminado'); return planSheet(pl); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'pitemf') return; e.preventDefault();
  const err = readItem(); if (err) { $('#i-err').textContent = err; return; }
  if (IF.newCat) { const n = partirEmoji(IF.name), c = { id:uid(), name:n.name, emoji:n.emoji, type:'gasto', parentId:null, order:999, hidden:false };
    S.categories.push(c); IF.cats = [...IF.cats, c.id]; if (c.emoji === '•') catEmojiIA({ [c.id]:'•' }); }
  const it = { id:IF.id || uid(), name:IF.name, amount:IF.amount, cls:IF.cls, cats:IF.cats, acc:IF.acc }; if ((IF.every || 1) > 1) it.every = IF.every; if (typeof IF.fijo === 'boolean') it.fijo = IF.fijo;
  /* una categoría cuenta en un solo rubro: si venía de otro, sale de allá */
  for (const o of PF.items) if (o.id !== it.id) o.cats = (o.cats || []).filter(cid => !it.cats.includes(cid));
  const k = PF.items.findIndex(i => i.id === it.id); if (k >= 0) PF.items[k] = it; else PF.items.push(it);
  const pl = PF, isNew = k < 0, back = IF.back; save(); IF = null; render(); toast(isNew ? 'Rubro agregado' : 'Rubro guardado');
  if (back && cat(back)) { PF = null; catForm(cat(back)); } else planSheet(pl);
}, true);
document.addEventListener('input', e => { const t = e.target; if (t.id === 'i-amt' || t.id === 'p-inc') { pesosCampo(t); }
  /* al escribir el nombre: si hay una categoría que se llama igual se elige sola, mientras no se hayan tocado las categorías */
  if (t.id === 'i-name' && IF) { IF.name = t.value; const igual = catPorNombre(t.value);
    if (!IF._touched) { IF.cats = igual ? [igual.id] : []; IF.newCat = false; } else if (igual) IF.newCat = false;
    itemCatsRefresh(); } });
document.addEventListener('change', e => {
  const t = e.target; if (!PF || !/^p-(name|inc|start|from|sur)$/.test(t.id)) return;
  if (t.id === 'p-name') PF.name = t.value.trim() || 'Plan';
  if (t.id === 'p-inc') PF.income = leerPesos(t.value);
  if (t.id === 'p-start' && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) PF.start = t.value;
  if (t.id === 'p-from') PF.from = t.value || null;
  if (t.id === 'p-sur') PF.surplus = t.value || null;
  save(); render();
});

/* proyección de cierre del periodo: los rubros de gasto frecuente (3 o más movimientos) siguen su ritmo;
   los de pago puntual (servicios, cuotas) se cuentan por su valor de plan o lo ya pagado si fue más */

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

/* ----- repartir lo que sobró del mes: a Excedentes o entre los bolsillos de ahorro.
   Con la regla de Excedentes activa (excedentes.js) la hoja llega ya repartida: parte a Excedentes hasta su techo,
   el resto al ahorro general, y lo que Excedentes tenga por encima del techo también pasa al ahorro general.
   El aviso solo sale en los primeros 5 días del periodo nuevo, es decir, después de que llega el sueldo:
   antes de eso el periodo sigue abierto y lo que "sobra" todavía se puede gastar. ----- */
let SOB = null;
const esEfectivo = id => /efectivo/i.test((accById(id) || {}).group || '');
/* cuenta de paso (grupo "Cuenta de paso", como GTC2): solo apoya traslados entre bolsillos y debe quedar vacía al cierre */
const esPaso = a => !!a && /de paso/i.test(a.group || '');
/* El sobrante se mide con los saldos del último día del periodo anterior, así no importa a qué cuenta llegue el sueldo:
   lo que tenían la cuenta del sueldo, el bolsillo que paga la tarjeta y el efectivo, menos lo que se debía en la tarjeta
   y a otras personas. Los cuadres hechos hoy sobre la tarjeta corrigen el pasado, así que también cuentan. */
function sobranteInfo(){
  const p = period(0), pl = planFor(p); if (!pl || !pl.from) return null;
  const cerca = todayIdx(p) <= 5;
  const since = iso(new Date(Date.now() - 10 * 864e5));
  if (S.transactions.some(t => t.src === 'sobrante' && t.date >= since)) return null;
  const Bp = balances(iso(dayBefore(p.start))), B = balances();
  const cards = S.accounts.filter(a => a.card && accById(a.card.pocket));
  const ids = new Set([pl.from, ...cards.map(a => a.card.pocket)]);
  for (const a of S.accounts) if (!a.hidden && !a.apart && esEfectivo(a.id)) ids.add(a.id);
  const v = {}; ids.forEach(id => v[id] = Bp[id] || 0);
  /* traslados por mover hacia el bolsillo de la tarjeta: esa plata ya es suya */
  for (const t of S.transactions) if (t.pending && t.type === 'transferencia' && !movOmitido(t) && ids.has(t.toAccountId) && t.date <= p.s) v[t.toAccountId] += t.amount;
  for (const c of cards) {
    const aj = S.transactions.filter(t => t.type === 'ajuste' && t.accountId === c.id && inP(t, p)).reduce((a, t) => a + t.amount, 0);
    v[c.card.pocket] -= Math.max(0, -((Bp[c.id] || 0) + aj));
  }
  v[pl.from] -= debesTotal(B);
  /* primero el efectivo, para que quede en cero; nunca más de lo que la cuenta tiene hoy */
  const orden = [...ids].sort((x, y) => esEfectivo(y) - esEfectivo(x));
  let neto = Math.floor(orden.reduce((a, id) => a + v[id], 0) / 1000) * 1000;
  const fuentes = [];
  for (const id of orden) { const x = Math.min(neto, Math.max(0, v[id]), Math.max(0, B[id] || 0)); if (x > 0) { fuentes.push({ acc:id, v:x }); neto -= x; } }
  const left = fuentes.reduce((a, f) => a + f.v, 0);
  const regla = excOn(p) && pl.surplus ? excReparto(pl, left) : null;
  return { pl, p, left, fuentes, cerca, regla, exceso:regla ? regla.exceso : 0 };
}
/* "Wallet $126.000 · GTC $300.000" */
const sobFuentes = s => s.fuentes.map(f => accShort(f.acc) + ' ' + money(f.v)).join(' · ');
function sobranteOpen(){
  const s = sobranteInfo(); if (!s) return toast('Ya repartiste el sobrante de este periodo');
  const ah = s.regla ? excRule().ahorro : null, top = a => (a.id === s.pl.surplus) * 2 + (a.id === ah);
  const dests = S.accounts.filter(a => !a.hidden && !isCard(a) && a.id !== s.pl.from && (/ahorro/i.test(a.group || '') || a.id === s.pl.surplus || a.id === ah));
  dests.sort((a, b) => top(b) - top(a));
  SOB = { ...s, dests, amt:{} }; sobRegla();
  sobDraw();
}
/* deja la hoja como dice la regla (o todo a Excedentes si la regla no aplica) */
function sobRegla(){
  for (const a of SOB.dests) SOB.amt[a.id] = 0;
  if (!SOB.regla) { SOB.amt[SOB.pl.surplus || SOB.dests[0].id] = SOB.left; return; }
  SOB.amt[SOB.pl.surplus] = SOB.regla.aExc; SOB.amt[excRule().ahorro] = SOB.regla.aAhorro;
}
function sobDraw(){
  const used = Object.values(SOB.amt).reduce((a, v) => a + v, 0), rest = SOB.left - used, r = SOB.regla && excRule();
  let h = '<div class="sheet-h"><b id="sheet-title">Repartir lo que sobró</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form sob">' +
    '<section class="card glow" style="padding:16px"><span class="label">Sobrante del periodo</span><div class="tile-v num">' + money(SOB.left) + '</div><span class="tile-s">' + esc(sobFuentes(SOB)) + '. Lo que tenías al cierre, ya descontado lo que debías en la tarjeta.</span></section>' +
    (r ? '<p class="insight">Regla: ' + r.pct + '% a ' + esc(accShort(SOB.pl.surplus)) + ' sin pasar su techo de ' + money(r.techo) + ' (hoy tiene ' + money(SOB.regla.bal) + '); el resto a ' + esc(accShort(r.ahorro)) + '.</p>' : '') +
    '<div class="pills"><button class="pill" data-sobq="exc">' + (r ? 'Aplicar la regla' : 'Todo a ' + esc(accShort(SOB.pl.surplus || SOB.dests[0].id))) + '</button><button class="pill" data-sobq="igual">Repartir igual</button></div>';
  h += SOB.dests.map(a => '<div class="set"><div class="t"><b>' + esc(accShort(a.id)) + '</b><span>Tiene ' + money(balances()[a.id] || 0) + (a.apart ? ' · apartada' : '') + '</span></div><div class="rv-amt" style="max-width:150px"><span>$</span><input inputmode="numeric" class="num" data-sobacc="' + esc(a.id) + '" value="' + (SOB.amt[a.id] ? nf.format(SOB.amt[a.id]) : '') + '" placeholder="0"></div></div>').join('');
  if (SOB.exceso) h += '<div class="set"><div class="t"><b>Techo de ' + esc(accShort(SOB.pl.surplus)) + '</b><span>Lo que pasa del techo va a ' + esc(accShort(r.ahorro)) + '</span></div><span class="num">' + money(SOB.exceso) + '</span></div>';
  h += '<p class="note" style="padding:0" id="sob-rest">' + (rest === 0 ? 'Todo asignado.' : rest > 0 ? 'Sin asignar: ' + money(rest) + ' (se queda en ' + esc(accShort(SOB.pl.from)) + ').' : 'Te pasas por ' + money(-rest) + '.') + '</p>' +
    '<button class="btn accent block" data-sobgo' + (rest < 0 || !(used + SOB.exceso) ? ' disabled' : '') + '>Mover ' + money(used + SOB.exceso) + '</button>' +
    '<p class="note" style="padding:0">Se registran como transferencias desde ' + esc(accShort(SOB.pl.from)) + '. ' + (SOB.fuentes.some(f => esEfectivo(f.acc)) ? 'El efectivo se queda contigo para el mes nuevo: su valor sale de ' + esc(accShort(SOB.pl.from)) + '. ' : '') + 'Haz lo mismo en Lulo.</p></div>';
  pintarHoja(h);
}
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.sobacc; if (!k || !SOB) return;
  const v = leerPesos(e.target.value); SOB.amt[k] = v; e.target.value = v ? nf.format(v) : '';
  const used = Object.values(SOB.amt).reduce((a, x) => a + x, 0), rest = SOB.left - used, r = $('#sob-rest'), b = document.querySelector('[data-sobgo]');
  if (r) r.textContent = rest === 0 ? 'Todo asignado.' : rest > 0 ? 'Sin asignar: ' + money(rest) + ' (se queda en ' + accShort(SOB.pl.from) + ').' : 'Te pasas por ' + money(-rest) + '.';
  if (b) { b.disabled = rest < 0 || !(used + SOB.exceso); b.textContent = 'Mover ' + money(used + SOB.exceso); }
});
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.sobra !== undefined) { e.stopPropagation(); return sobranteOpen(); }
  if (!SOB || !el.closest('.sob')) return;
  if (d.sobq) { e.stopPropagation(); const ids = SOB.dests.filter(a => !a.apart).map(a => a.id);
    if (d.sobq === 'exc') sobRegla();
    else { for (const k in SOB.amt) SOB.amt[k] = 0; const each = Math.floor(SOB.left / ids.length / 1000) * 1000; ids.forEach(k => SOB.amt[k] = each); SOB.amt[ids[0]] += SOB.left - each * ids.length; }
    return sobDraw(); }
  if (d.sobgo !== undefined) { e.stopPropagation(); let n = 0;
    const mov = (from, to, v, note) => { S.transactions.push({ id:uid(), type:'transferencia', amount:v, date:iso(new Date()), ts:Date.now() + n, accountId:from, toAccountId:to, note, src:'sobrante' }); n++; };
    /* cada destino se llena desde las fuentes en orden. El efectivo no se puede consignar fácil: se queda en la billetera
       para el mes nuevo y su valor se repone desde la cuenta del sueldo, con una nota que lo deja claro */
    const fu = SOB.fuentes.map(f => ({ ...f }));
    for (let [acc, v] of Object.entries(SOB.amt)) for (const f of fu) { if (v <= 0) break; const x = Math.min(v, f.v); if (x <= 0) continue;
      const cash = esEfectivo(f.acc);
      mov(cash ? SOB.pl.from : f.acc, acc, x, cash ? 'Sobrante en efectivo de ' + accShort(f.acc) + ', repuesto desde ' + accShort(SOB.pl.from) : 'Sobrante del periodo'); f.v -= x; v -= x; }
    if (SOB.exceso) mov(SOB.pl.surplus, excRule().ahorro, SOB.exceso, 'Excedentes por encima del techo');
    sortTx(S); save(); SOB = null; closeSheet(); render(); dpVolver(); return toast(n === 1 ? 'Sobrante guardado' : 'Sobrante repartido en ' + n + ' bolsillos'); }
}, true);
