/* ---------- plan del mes: el presupuesto como fuente única ---------- */
const CLS = [['Ahorro', 'var(--teal)'], ['Esenciales', 'var(--lila)'], ['No esenciales', 'var(--coral)']];
/* ¿el rubro es de esa clasificación? '_otros' junta los que no tienen ninguna */
const esDeClase = (i, k) => k === '_otros' ? !CLS.some(c => c[0] === i.cls) : i.cls === k;
/* rubros del plan agrupados por clasificación, sin los grupos vacíos */
const rubrosPorClase = pl => CLS.concat([['_otros', PAL.gris]]).map(([k, col]) => ({ k, col, nombre:k === '_otros' ? 'Otros' : k, its:pl.items.filter(i => esDeClase(i, k)) })).filter(g => g.its.length);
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
const pagaAhorro = (t, pl, it) => !!it && t.type === 'gasto' && t.date >= AHORRO_DESDE && !isFijo(it) && deAhorro(t.fund || (deudaOrigen(t) || t).accountId, pl);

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
      else if (it || saved.has(t.fund || t.accountId)) fromSaved += t.amount;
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
  let out = '<div class="hello"><h1>Tu plan</h1><p>Lo que planeaste contra lo que pasó, del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + '</p></div>' + planVistas();
  const metas = metasCard();
  if (!pl) {
    const has = Object.keys(S.budgets || {}).length;
    return out + '<section class="card glow"><h2 style="margin:0;font-size:17px;font-weight:500">Arma tu plan del mes</h2><p class="insight">Define cuánto entra y a dónde va cada peso: lo que gastas por categoría y lo que guardas en tus cuentas de ahorro. Caudal lo compara con lo que registras y te arma el reparto del día de pago.</p>' +
      '<button class="btn" data-pnew>' + (has ? 'Crear plan desde mis presupuestos' : 'Crear mi plan') + '</button></section>' + metas;
  }
  const R = planReal(pl, p), today = iso(new Date());
  const isCur = today >= p.s && today <= p.e;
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
  for (const { nombre, col, its } of rubrosPorClase(pl)) {
    out += '<div><div class="pgroup"><i style="background:' + col + '"></i>' + nombre + '<span class="num">' + money(its.reduce((a, i) => a + i.amount, 0)) + '</span></div><div class="ctas-l">' +
      its.map((i, n) => carpetaRubro(pl, i, p, R, n)).join('') + '</div></div>';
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
