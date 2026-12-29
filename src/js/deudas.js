/* Deudas: dos cuentas fijas en el grupo "Deudas", sin personas.
   Por pagar: lo que te prestaron o alguien pagó por ti. Su saldo es negativo y resta de tu disponible.
   Por cobrar: lo que prestaste. Está apartada: no suma a tu disponible hasta que te paguen.
   Cada deuda es un movimiento (un gasto en Por pagar o una transferencia a Por cobrar) y sus pagos son
   transferencias con src 'deuda' y auto = id de la deuda, para saber cuánto falta de cada una.
   Lo que te debían y al final decides pagar tú es un gasto en Por cobrar con src 'asumida' y el mismo auto. */
const DEUDA = { pagar:{ name:'Por pagar', orden:900 }, cobrar:{ name:'Por cobrar', orden:901 } };
const esDeuda = a => !!(a && a.debt);
/* lo que salda una deuda: un pago o lo que asumiste tú */
const saldaDeuda = x => !!x.auto && ((x.type === 'transferencia' && x.src === 'deuda') || (x.type === 'gasto' && x.src === 'asumida'));
const deudaAcc = k => S.accounts.find(a => a.debt === k) || null;
function deudaCrear(k){
  let a = deudaAcc(k); if (a) return a;
  a = { id:uid(), name:DEUDA[k].name, group:'Deudas', order:DEUDA[k].orden, hidden:false, debt:k };
  if (k === 'cobrar') a.apart = true;
  S.accounts.push(a); return a;
}
/* disponible: cuentas visibles que no están apartadas (Por cobrar lo está; Por pagar resta con su saldo negativo) */
const dispTotal = b => S.accounts.filter(a => !a.hidden && !a.apart).reduce((s, a) => s + (b[a.id] || 0), 0);
/* lo que debes: ya está comprometido aunque la plata siga en tu cuenta */
const debesTotal = b => { const P = deudaAcc('pagar'); return P ? Math.max(0, -(b[P.id] || 0)) : 0; };

/* todas las deudas con sus abonos (de la más antigua a la más reciente); las abiertas son las que tienen saldo */
function deudasTodas(){
  const P = deudaAcc('pagar'), C = deudaAcc('cobrar'); if (!P && !C) return [];
  const abonos = {};
  for (const x of S.transactions) if (saldaDeuda(x)) (abonos[x.auto] = abonos[x.auto] || []).push(x);
  const out = [];
  for (const t of S.transactions) {
    const k = P && t.type === 'gasto' && t.accountId === P.id ? 'pagar' : C && t.type === 'transferencia' && t.toAccountId === C.id && t.src !== 'deuda' ? 'cobrar' : null;
    if (!k) continue;
    const ab = (abonos[t.id] || []).sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts), pagado = ab.reduce((a, x) => a + x.amount, 0), asumido = ab.reduce((a, x) => a + (x.src === 'asumida' ? x.amount : 0), 0);
    out.push({ t, k, abonos:ab, pagado, asumido, falta:Math.max(0, t.amount - pagado) });
  }
  return out.sort((a, b) => a.t.date.localeCompare(b.t.date));
}
/* pagos que no corresponden a ninguna deuda (la borraron) o que pasan de lo que se debía: no se esconden, se revisan en Deudas */
function deudaSobrantes(){
  const l = deudasTodas(), ids = new Set(l.map(x => x.t.id)), out = [];
  for (const x of S.transactions) if (saldaDeuda(x) && !ids.has(x.auto)) out.push({ x, v:x.amount, suelto:true });
  for (const d of l) if (d.pagado > d.t.amount) out.push({ x:d.abonos[d.abonos.length - 1], v:d.pagado - d.t.amount });
  return out;
}
/* al editar en el formulario una deuda que ya tiene abonos: no puede dejar de ser deuda ni valer menos de lo abonado */
function deudaCambioErr(monto){
  if (F.ajena && F.ajena.ps.some(p => p.abonos && (!F.ajena.on || p.monto < p.abonos))) return 'Una parte de este gasto compartido ya tiene abonos o la asumiste tú: no puede quedar por debajo de eso.';
  const d = F.id && deudasTodas().find(x => x.t.id === F.id); if (!d || !d.abonos.length) return '';
  const sigue = d.k === 'pagar' ? F.type === 'gasto' && F.accountId === d.t.accountId : F.type === 'transferencia' && F.toAccountId === d.t.toAccountId;
  if (!sigue) return 'Esta deuda ya tiene abonos por ' + money(d.pagado) + '. Elimínalos primero en Cuentas › Deudas.';
  return monto < d.pagado && monto < d.t.amount ? 'Ya tiene abonos por ' + money(d.pagado) + ': el valor no puede ser menor.' : '';
}
/* la deuda con abonos que se iría al eliminar lo que está abierto en el formulario (las partes ajenas se van con sus cobros) */
const deudaConAbonos = () => deudasTodas().find(x => x.abonos.length && x.t.src !== 'ajena' && (x.t.id === F.id || (F.grp && x.t.grp === F.grp)));
const deudasAbiertas = () => deudasTodas().filter(x => x.falta > 0);
const deudaNombre = t => t.note || (t.type === 'gasto' ? catPath(t.categoryId) : 'Préstamo');

/* ----- un préstamo descuenta del presupuesto del rubro de donde salió (su categoryId apunta al rubro).
   Si te pagan dentro del mismo periodo, el rubro recupera lo que te devolvieron. ----- */
const esPrestamo = t => t.type === 'transferencia' && t.src !== 'deuda' && esDeuda(accById(t.toAccountId)) && accById(t.toAccountId).debt === 'cobrar';
function prestamoEnPeriodo(t, p){
  if (!t.categoryId || !esPrestamo(t) || !inP(t, p)) return 0;
  const devuelto = S.transactions.filter(x => saldaDeuda(x) && x.auto === t.id && inP(x, p)).reduce((a, x) => a + x.amount, 0);
  return Math.max(0, t.amount - devuelto);
}
/* un préstamo que asumiste en un periodo posterior: su rubro ya lo descontó cuando prestaste, no se descuenta dos veces */
const deudaOrigen = t => t.src === 'asumida' ? S.transactions.find(y => y.id === t.auto) : null;
function yaDescontado(t){
  const d = deudaOrigen(t); if (!d || !d.categoryId) return false;
  const q = periodFor(d.date); return !inP(t, q) && !!itemOfCat(planFor(q), d.categoryId);
}
/* cuánto cuenta un movimiento en el rubro que le corresponde: gastos (salvo los pagados con Excedentes o desde un ahorro) y préstamos */
function enRubro(t, pl, p){
  if (t.type === 'gasto') return yaDescontado(t) || pagaExc(t, pl, p) || pagaAhorro(t, pl, itemOfCat(pl, t.categoryId)) ? 0 : t.amount;
  return prestamoEnPeriodo(t, p);
}

/* ----- lo que pagaste con la tarjeta por otra persona (préstamo o parte ajena de un gasto) -----
   La tarjeta se paga desde su bolsillo (GTC), así que lo que te devuelvan debe terminar ahí. Si el cobro llega
   a otra cuenta, queda un traslado en Por mover hacia ese bolsillo, igual que una compra que se paga con otro. */
const tcDeDeuda = t => { const c = t && t.type === 'transferencia' && t.src !== 'deuda' ? cardOf(t.accountId) : null; return c && cardPocket(c) ? c : null; };
const deudaDeCobro = x => x && x.src === 'deuda' && x.auto ? S.transactions.find(y => y.id === x.auto) : null;
/* lo que aún te deben de compras hechas con esa tarjeta */
const teDebenTc = c => deudasAbiertas().filter(x => x.k === 'cobrar' && (tcDeDeuda(x.t) || {}).id === c.id).reduce((s, x) => s + x.falta, 0);
/* deja al día el traslado pendiente de un cobro (x: transferencia src 'deuda'). Con nuevo lo crea si falta (cobros
   nuevos o cuando cambias su cuenta); si no, solo actualiza o quita el que ya existe, para no llenar Por mover con
   cobros viejos que ya moviste en Lulo. */
function syncCobroTc(x, nuevo){
  const ex = S.transactions.find(y => y.type === 'transferencia' && y.pending && y.auto === x.id);
  const d = deudaDeCobro(x), c = tcDeDeuda(d), pk = c && cardPocket(c), dest = accById(x.toAccountId);
  if (!pk || x.toAccountId === pk || !dest || esDeuda(dest) || isCard(dest)) { if (ex) S.transactions = S.transactions.filter(y => y !== ex); return; }
  const note = 'Para la tarjeta: te pagaron ' + deudaNombre(d).replace(/^Parte de otra persona( \d+ de \d+)?: /, '');
  if (ex) { if (movOmitido(ex) && ex.accountId !== x.toAccountId) ex.src = 'tarjeta'; /* otra cuenta: vuelve a avisar */
    Object.assign(ex, { amount:x.amount, accountId:x.toAccountId, toAccountId:pk, note }); return; }
  if (nuevo) S.transactions.push({ id:uid(), type:'transferencia', amount:x.amount, date:x.date, ts:Date.now(), accountId:x.toAccountId, toAccountId:pk, note, src:'tarjeta', auto:x.id, pending:true });
}
/* traslados pendientes cuyo movimiento de origen ya no existe (por ejemplo, un cobro que se borró con su gasto) */
function limpiarMovHuerfanos(){
  const ids = new Set(S.transactions.map(y => y.id));
  S.transactions = S.transactions.filter(y => !(y.type === 'transferencia' && y.pending && y.auto && (y.src === 'tarjeta' || movOmitido(y)) && !ids.has(y.auto)));
}
/* en el formulario de préstamo hecho con la tarjeta: a dónde debe llegar lo que te devuelvan */
function deudaTcNota(){
  const c = F.type === 'transferencia' ? cardOf(F.accountId) : null, pk = c && cardPocket(c); if (!pk) return '';
  return '<p class="note" style="padding:0;margin:0">Lo pagaste con la tarjeta, que se paga desde ' + esc(accShort(pk)) + '. Cuando te devuelvan, Caudal te propone ' + esc(accShort(pk)) + '; si llega a otra cuenta, te queda en Por mover. Si al cierre no te han pagado, sale de ' + esc(accShort(pk)) + ' igual: el presupuesto que elijas es el que lo cubre mientras tanto.</p>';
}

/* filas de deudas abiertas con su botón de pago (Cuentas e Inicio) */
const deudaFilas = ab => '<div>' + ab.map(({ t, k, falta, pagado }) =>
  '<div class="set deuda"><button class="t" data-dver="' + esc(t.id) + '"><b>' + esc(deudaNombre(t)) + '</b><span>' + (k === 'pagar' ? 'Debes' : 'Te deben') + ' · ' + fmtShort(parseISO(t.date)) + (pagado ? ' · van ' + money(pagado) + ' de ' + money(t.amount) : '') + '</span></button>' +
  '<span class="num">' + money(falta) + '</span><button class="pill solid" data-dpay="' + esc(t.id) + '">' + (k === 'pagar' ? 'Pagar' : 'Me pagó') + '</button></div>').join('') + '</div>';

/* ----- tarjeta en Inicio, encima del saldo: revisar deudas antes del cierre del periodo.
   Sale siempre que haya deudas abiertas; sin deudas, solo en los últimos 5 días como confirmación. ----- */
function deudasInicio(p){
  if (!deudaAcc('pagar') && !deudaAcc('cobrar')) return '';
  const ab = deudasAbiertas(), today = iso(new Date());
  const faltan = today >= p.s && today <= p.e ? Math.round((parseISO(p.e) - parseISO(today)) / 864e5) + 1 : null, cierre = faltan !== null && faltan <= 5;
  if (!ab.length) return cierre ? '<div class="banner"><span><b>Sin deudas abiertas.</b> Llegas al cierre del periodo sin deber ni que te deban.</span></div>' : '';
  const debes = ab.filter(x => x.k === 'pagar').reduce((a, x) => a + x.falta, 0), teDeben = ab.filter(x => x.k === 'cobrar').reduce((a, x) => a + x.falta, 0);
  return '<section class="card"><div class="card-h"><h2>Revisa tus deudas</h2><span class="aside">' + (cierre ? '<b class="warn">' + (faltan === 1 ? 'Hoy cierra el periodo' : 'Faltan ' + faltan + ' días para el cierre') + '</b>' : ab.length + (ab.length === 1 ? ' abierta' : ' abiertas')) + '</span></div>' +
    '<div class="stats3 two-col"><div><span>Debes</span><b class="num' + (debes ? ' neg' : '') + '">' + money(debes) + '</b></div><div><span>Te deben</span><b class="num">' + money(teDeben) + '</b></div></div>' +
    '<p class="note" style="padding:0">' + (cierre ? 'Págalas o cóbralas antes del cierre para que el sobrante del periodo sea real.' : 'Lo que debes ya está descontado; lo que te deben no suma hasta que te paguen.') + '</p>' +
    '<button class="btn ghost block" data-go="cuentas">Ver el detalle y registrar abonos</button></section>';
}

/* ----- en Cuentas: una sola fila con lo que debes y te deben; el detalle se abre en su hoja ----- */
function deudasCard(){
  const P = deudaAcc('pagar'), C = deudaAcc('cobrar'); if (!P && !C) return '';
  const B = balances(), n = deudasAbiertas().length, rev = deudaSobrantes().length, debes = debesTotal(B), teDeben = C ? Math.max(0, B[C.id] || 0) : 0;
  return '<button class="card cqrow" type="button" data-dhoja><span class="ico" aria-hidden="true">🤝</span><span class="nm"><b>Deudas</b><small>' +
    (n ? plural(n, 'abierta', 'abiertas') : 'Sin deudas abiertas') + (rev ? ' · ' + plural(rev, 'pago por revisar', 'pagos por revisar') : '') + '</small></span>' +
    (n ? '<span class="dmini num"><span>Debes <b' + (debes ? ' class="neg"' : '') + '>' + money(debes) + '</b></span><span>Te deben <b>' + money(teDeben) + '</b></span></span>' : '') +
    '<span class="chev" aria-hidden="true">›</span></button>';
}
const cobroTxt = (v, asumido) => (asumido < v ? 'Te pagaron ' + money(v - asumido) : '') + (asumido ? (asumido < v ? ' y asumiste ' : 'Lo asumiste tú: ') + money(asumido) : '');
function deudasHoja(){
  const C = deudaAcc('cobrar'), B = balances(), ab = deudasAbiertas(), debes = debesTotal(B), teDeben = C ? Math.max(0, B[C.id] || 0) : 0;
  let h = '<div class="sheet-h"><b id="sheet-title">Deudas</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<div class="stats3 two-col"><div><span>Debes</span><b class="num' + (debes ? ' neg' : '') + '">' + money(debes) + '</b></div><div><span>Te deben</span><b class="num">' + money(teDeben) + '</b></div></div>';
  for (const [k, tit] of [['pagar', 'Lo que debes'], ['cobrar', 'Lo que te deben']]) { const l = ab.filter(x => x.k === k); if (l.length) h += '<div><div class="pgroup">' + tit + '<span class="num">' + l.length + '</span></div>' + deudaFilas(l) + '</div>'; }
  if (!ab.length) h += '<p class="insight">No tienes deudas abiertas.</p>';
  const sob = deudaSobrantes();
  if (sob.length) h += '<div><div class="pgroup">Pagos por revisar<span class="num">' + sob.length + '</span></div><p class="note" style="padding:0">Su deuda ya no existe o pagan más de lo que se debía. Tócalos para verlos y, con Editar, corregirlos o eliminarlos; al eliminar uno, cambia el saldo de su cuenta.</p>' +
    sob.map(({ x, v, suelto }) => '<div class="set deuda"><button class="t" data-tx="' + esc(x.id) + '"><b>' + esc(x.note || 'Pago') + '</b><span>' + fmtShort(parseISO(x.date)) + ' · ' + (suelto ? 'sin deuda' : 'pasa por ' + money(v)) + '</span></button><span class="num">' + money(x.amount) + '</span></div>').join('') + '</div>';
  const sal = deudasTodas().filter(x => !x.falta).reverse();
  if (sal.length) { const ver = ui.dsal ? sal : sal.slice(0, 3);
    h += '<div><div class="pgroup">Saldadas<span class="num">' + sal.length + '</span></div>' + ver.map(({ t, k, abonos, asumido }) =>
      '<div class="set deuda"><button class="t" data-dver="' + esc(t.id) + '"><b>' + esc(deudaNombre(t)) + '</b><span>' + (k === 'pagar' ? 'Pagaste ' + money(t.amount) : cobroTxt(t.amount, asumido)) + (abonos.length ? ' · saldada el ' + fmtShort(parseISO(abonos[abonos.length - 1].date)) + (abonos.length > 1 ? ' en ' + abonos.length + ' abonos' : '') : '') + '</span></button><span class="pos">✓</span></div>').join('') + '</div>' +
      (sal.length > 3 ? '<button class="btn ghost block" data-dsal>' + (ui.dsal ? 'Ver menos' : 'Ver las ' + sal.length + ' saldadas') + '</button>' : ''); }
  pintarHoja(h + '<button class="btn block" type="button" data-dnueva>+ Presté o pagué por alguien</button><p class="note" style="padding:0">Lo que debes ya está descontado de tu disponible; lo que te deben no suma hasta que te paguen. Si otra persona pagó por ti, regístralo como gasto con "¿Lo pagó otra persona?".</p></div>');
}

/* ----- hoja de Por pagar o Por cobrar: cada concepto por separado, con su propio pago ----- */
function deudaCuentaSheet(k){
  const pagar = k === 'pagar', todas = deudasTodas().filter(x => x.k === k), ab = todas.filter(x => x.falta), sal = todas.filter(x => !x.falta).reverse();
  const h = '<div class="sheet-h"><b id="sheet-title">' + DEUDA[k].name + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (pagar ? 'Debes en total' : 'Te deben en total') + '</span><div class="tile-v num">' + money(ab.reduce((a, x) => a + x.falta, 0)) + '</div>' +
    '<span class="tile-s">' + (ab.length ? ab.length + (ab.length === 1 ? ' concepto abierto' : ' conceptos abiertos') + '. Cada uno se ' + (pagar ? 'paga' : 'cobra') + ' por separado, completo o por abonos.' : 'No hay conceptos abiertos.') + '</span></section>' +
    (ab.length ? deudaFilas(ab) : '') +
    (sal.length ? '<div class="pgroup">Saldadas<span class="num">' + sal.length + '</span></div><div>' + sal.slice(0, 10).map(({ t }) => '<div class="set deuda"><button class="t" data-dver="' + esc(t.id) + '"><b>' + esc(deudaNombre(t)) + '</b><span>' + money(t.amount) + ' · ' + fmtShort(parseISO(t.date)) + '</span></button><span class="pos">✓</span></div>').join('') + '</div>' : '') +
    '<p class="note" style="padding:0">Para sumar un concepto nuevo, regístralo ' + (pagar ? 'como gasto con "¿Lo pagó otra persona?"' : 'desde Deudas, con "Presté o pagué por alguien",') + ' y ponle el concepto en la nota.</p></div>';
  pintarHoja(h);
}

/* ----- detalle de una deuda: concepto, abonos con fecha y cuenta, y lo que falta ----- */
function deudaVerSheet(id){
  const it = deudasTodas().find(x => x.t.id === id); if (!it) return;
  const { t, k, abonos, pagado, asumido, falta } = it, pagar = k === 'pagar';
  const h = '<div class="sheet-h"><b id="sheet-title">' + esc(deudaNombre(t)) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (falta ? (pagar ? 'Te falta pagar' : 'Te falta recibir') : 'Saldada ✓') + '</span><div class="tile-v num">' + money(falta || t.amount) + '</div>' +
    '<span class="tile-s">' + (pagar ? 'Deuda' : 'Préstamo') + ' de ' + money(t.amount) + ' del ' + fmtShort(parseISO(t.date)) + (pagado > asumido ? ' · abonado ' + money(pagado - asumido) : '') + (asumido ? ' · asumiste ' + money(asumido) : '') + '</span></section>' +
    '<div><span class="label">Abonos</span>' + (abonos.length ? abonos.map(x => x.src === 'asumida' ? '<div class="set"><div class="t"><b class="num">' + money(x.amount) + '</b><span>' + fmtShort(parseISO(x.date)) + ' · lo asumiste tú, en ' + esc(catPath(x.categoryId)) + '</span></div><button class="pill" type="button" data-daquita="' + esc(x.id) + '">Deshacer</button></div>' : '<div class="set"><div class="t"><b class="num">' + money(x.amount) + '</b><span>' + fmtShort(parseISO(x.date)) + ' · ' + (pagar ? 'desde ' : 'a ') + esc(accShort(pagar ? x.accountId : x.toAccountId)) + '</span></div><button class="pill" data-txedit="' + esc(x.id) + '">Editar</button></div>').join('') : '<p class="note" style="padding:0">Aún no hay abonos.</p>') + '</div>' +
    (falta ? '<button class="btn accent block" data-dpay="' + esc(t.id) + '">' + (pagar ? 'Registrar un pago' : 'Registrar lo que te pagaron') + '</button>' + (pagar ? '' : '<button class="btn ghost block" type="button" data-dasum="' + esc(t.id) + '">Al final lo pago yo</button>') : '') +
    '<button class="btn ghost block" type="button" data-txedit="' + esc(t.id) + '">Editar ' + (t.src === 'ajena' ? 'el gasto' : pagar ? 'la deuda' : 'el préstamo') + '</button>' +
    '<p class="note" style="padding:0">Puedes pagar el total o abonar por partes; cada abono queda aquí con su fecha.' + (abonos.length && t.src !== 'ajena' ? ' Para eliminarla, elimina primero sus abonos.' : '') + '</p></div>';
  pintarHoja(h);
}

/* ----- pagar una deuda o registrar que te pagaron (completo, por abonos o repartido en varias cuentas) -----
   DP.filas = [{ acc, monto }]: con una sola fila se usa el valor grande y los botones de cuenta; con varias
   ("una parte por Nequi y otra en efectivo") cada fila lleva su cuenta y su valor y se guarda como un abono propio. */
let DP = null;
function deudaPagarSheet(id){
  const it = deudasAbiertas().find(x => x.t.id === id); if (!it) return toast('Esa deuda ya está saldada');
  const pl = planFor(period(0)), tc = it.k === 'cobrar' && tcDeDeuda(it.t), pref = tc ? cardPocket(tc) : (pl && pl.from) || lastAccount();
  DP = { it, filas:[{ acc:accById(pref) && !esDeuda(accById(pref)) ? pref : null, monto:it.falta }] };
  deudaPagarDraw();
}
const dpOpts = () => S.accounts.filter(a => !a.hidden && !esDeuda(a) && !isCard(a));
const dpSuma = () => DP.filas.reduce((s, f) => s + (f.monto || 0), 0);
/* lee del formulario los valores escritos antes de volver a pintarlo */
function dpSync(){ document.querySelectorAll('[data-dpm]').forEach(i => { const f = DP.filas[+i.dataset.dpm]; if (f) f.monto = leerPesos(i.value); }); }
function dpNota(){
  const s = dpSuma(), falta = DP.it.falta;
  return s > falta ? '<b class="neg">Suman ' + money(s) + ': es más de lo que falta (' + money(falta) + ').</b>' : 'Suman <b>' + money(s) + '</b> de ' + money(falta) + (s < falta ? '; lo demás queda pendiente.' : '.');
}
function deudaPagarDraw(){
  const { it, filas } = DP, pagar = it.k === 'pagar', opts = dpOpts();
  let h = '<div class="sheet-h"><b id="sheet-title">' + (pagar ? 'Pagar deuda' : 'Te pagaron') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form dpay">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + esc(deudaNombre(it.t)) + '</span><div class="tile-v num">' + money(it.falta) + '</div><span class="tile-s">' + (pagar ? 'Te falta pagar' : 'Te falta recibir') + (it.pagado ? ' · ya van ' + money(it.pagado) + ' de ' + money(it.t.amount) : '') + '</span></section>'
  const tc = !pagar && tcDeDeuda(it.t);
  if (tc) h += '<p class="note" style="padding:0;margin:0">Lo pagaste con ' + esc(accShort(tc.id)) + ': lo que te devuelvan va a ' + esc(accShort(cardPocket(tc))) + ' para pagarla. Si te llega a otra cuenta, te queda en Por mover.</p>';
  if (filas.length === 1) { const f = filas[0];
    h += '<div class="field"><label class="label" for="dp-amt">Valor</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="dp-amt" data-dpm="0" inputmode="numeric" class="num" value="' + (f.monto ? nf.format(f.monto) : '') + '" style="font-size:28px"></div></div>' +
      '<div class="field"><span class="label">' + (pagar ? 'Sale de' : 'Llega a') + '</span><div class="cgrid">' + opts.map(a => '<button type="button" class="ctile sm" data-dpacc="' + esc(a.id) + '" aria-pressed="' + (f.acc === a.id) + '"><span class="nm">' + esc(accShort(a.id)) + '</span></button>').join('') + '</div>' +
      '<button type="button" class="xtog" data-dpmas>+ ' + (pagar ? 'Lo pagaste desde varias cuentas' : 'Te pagaron en varias cuentas') + '</button></div>';
  } else {
    h += '<div class="field ajena"><span class="label">' + (pagar ? 'Sale de varias cuentas' : 'Llega a varias cuentas') + '</span>' +
      filas.map((f, i) => '<div class="ajp"><div class="lrow dpf"><select class="inp" data-dpsel="' + i + '" aria-label="Cuenta ' + (i + 1) + '">' + (f.acc ? '' : '<option value="">Elige la cuenta…</option>') +
        opts.map(a => '<option value="' + esc(a.id) + '"' + (f.acc === a.id ? ' selected' : '') + '>' + esc(accShort(a.id)) + '</option>').join('') + '</select>' +
        '<input class="inp num" data-dpm="' + i + '" inputmode="numeric" autocomplete="off" placeholder="$ 0" aria-label="Valor en la cuenta ' + (i + 1) + '" value="' + (f.monto ? nf.format(f.monto) : '') + '">' +
        '<button type="button" class="x" data-dpquita="' + i + '" aria-label="Quitar la cuenta ' + (i + 1) + '">✕</button></div></div>').join('') +
      '<button type="button" class="xtog" data-dpmas>+ Otra cuenta</button><p class="note" id="dp-sum" style="padding:0;margin:0">' + dpNota() + '</p></div>';
  }
  pintarHoja(h + '<div class="err" id="dp-err"></div><button class="btn accent block" type="button" data-dpgo>Registrar</button>' + (pagar ? '' : '<button class="btn ghost block" type="button" data-dasum="' + esc(it.t.id) + '">No me va a pagar: lo pago yo</button>') + '</div>');
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.dpay) { e.stopPropagation(); return deudaPagarSheet(d.dpay); }
  if (d.dver) { e.stopPropagation(); return deudaVerSheet(d.dver); }
  if (d.dsal !== undefined) { e.stopPropagation(); ui.dsal = !ui.dsal; return deudasHoja(); }
  if (d.dhoja !== undefined) { e.stopPropagation(); return deudasHoja(); }
  if (d.dasum) { e.stopPropagation(); return asumirSheet(d.dasum); }
  if (d.daquita) { e.stopPropagation(); const x = S.transactions.find(y => y.id === d.daquita); if (!x) return;
    S.transactions = S.transactions.filter(y => y !== x); save(); render(); deudaVerSheet(x.auto); return toast('Deshecho: te lo vuelven a deber'); }
  if (d.dnueva !== undefined) { e.stopPropagation(); closeSheet(); txForm(null, 'transferencia'); F.toAccountId = deudaCrear('cobrar').id; F.parent = ultimoRubroPrestamo(); return drawForm(); }
  if (DA && el.closest('.dasum')) {
    if (d.k === 'da') { e.stopPropagation(); asumirLeer(); gridTap(DA, d); return asumirDraw(); }
    if (d.dago !== undefined) { e.stopPropagation(); return asumirGuardar(); }
  }
  if (!DP || !el.closest('.dpay')) return;
  const F0 = DP.filas;
  if (d.dpacc) { e.stopPropagation(); dpSync(); F0[0].acc = d.dpacc; return deudaPagarDraw(); }
  /* otra cuenta: al pasar de una a dos con el valor completo, lo parte en dos mitades (la primera con el
     sobrante del redondeo); después propone lo que falta por repartir o queda vacía para escribir */
  if (d.dpmas !== undefined) { e.stopPropagation(); dpSync();
    if (F0.length === 1 && F0[0].monto === DP.it.falta) { const m = Math.floor(DP.it.falta / 2); F0[0].monto -= m; F0.push({ acc:null, monto:m }); }
    else F0.push({ acc:null, monto:Math.max(0, DP.it.falta - dpSuma()) });
    deudaPagarDraw();
    const v = document.querySelector('[data-dpm="' + (F0.length - 1) + '"]'); if (v && !F0[F0.length - 1].monto) v.focus(); return; }
  if (d.dpquita !== undefined) { e.stopPropagation(); dpSync(); F0.splice(+d.dpquita, 1); return deudaPagarDraw(); }
  if (d.dpgo !== undefined) { e.stopPropagation(); dpSync();
    const { it } = DP, v = dpSuma(), err = m => { $('#dp-err').textContent = m; };
    if (F0.some(f => !f.monto)) return err(F0.length > 1 ? 'Escribe el valor de cada cuenta o quítala.' : 'Escribe el valor.');
    if (v > it.falta) return err('Es más de lo que falta (' + money(it.falta) + ').');
    if (F0.some(f => !f.acc)) return err(F0.length > 1 ? 'Elige la cuenta de cada valor.' : 'Elige la cuenta.');
    const corto = it.k === 'pagar' && saldoCorto(F0.map(f => ({ type:'gasto', amount:f.monto, accountId:f.acc })));
    if (corto && DP.saldoOk !== corto.firma) { DP.saldoOk = corto.firma; el.textContent = 'Guardar de todos modos'; return err(saldoTxt(corto)); }
    const D = deudaAcc(it.k), pagar = it.k === 'pagar', hoy = iso(new Date()), ts = Date.now();
    F0.forEach((f, i) => { const x = { id:uid(), type:'transferencia', amount:f.monto, date:hoy, ts:ts + i, accountId:pagar ? f.acc : D.id, toAccountId:pagar ? D.id : f.acc,
      note:(pagar ? 'Pago de deuda' : 'Te pagaron') + ': ' + deudaNombre(it.t), src:'deuda', auto:it.t.id };
      S.transactions.push(x); if (!pagar) syncCobroTc(x, true); });
    sortTx(S); save(); DP = null; closeSheet(); render(); dpVolver();
    return toast(v === it.falta ? (pagar ? 'Deuda pagada' : 'Préstamo saldado') : 'Abono registrado · faltan ' + money(it.falta - v)); }
}, true);
document.addEventListener('change', e => { const s = e.target.closest('[data-dpsel]'); if (s && DP) { const f = DP.filas[+s.dataset.dpsel]; if (f) f.acc = s.value || null; } });
document.addEventListener('input', e => {
  const t = e.target; if (!DP || t.dataset.dpm === undefined) return;
  pesosCampo(t); const f = DP.filas[+t.dataset.dpm]; if (f) f.monto = leerPesos(t.value);
  const n = $('#dp-sum'); if (n) n.innerHTML = dpNota(); $('#dp-err').textContent = '';
});

/* ----- "Al final lo pago yo": lo que te debían (todo o una parte) pasa a ser gasto tuyo -----
   Queda como gasto con fecha de hoy que sale de Por cobrar: no mueve plata de tus cuentas, porque ya la habías puesto.
   DA = { it, monto, parent, sub, open, expand } */
let DA = null;
function asumirSheet(id){
  const it = deudasAbiertas().find(x => x.t.id === id && x.k === 'cobrar'); if (!it) return toast('Esa deuda ya está saldada');
  /* propone la categoría del préstamo o la del gasto compartido */
  const g = it.t.src === 'ajena' && S.transactions.find(y => y.grp === it.t.grp && y.type === 'gasto'), c = cat(it.t.categoryId || (g && g.categoryId));
  DA = { it, monto:it.falta, parent:c ? c.parentId || c.id : null, sub:c && c.parentId ? c.id : null, open:!c, expand:null };
  asumirDraw();
}
const asumirLeer = () => { const i = $('#da-amt'); if (i) DA.monto = leerPesos(i.value); };
const asumirTx = () => ({ id:uid(), type:'gasto', amount:DA.monto, date:iso(new Date()), ts:Date.now(), accountId:deudaAcc('cobrar').id, categoryId:DA.sub || DA.parent,
  note:deudaNombre(DA.it.t).replace(/^Parte de otra persona( \d+ de \d+)?: /, ''), src:'asumida', auto:DA.it.t.id });
/* qué le pasa a tu presupuesto al asumirlo */
function asumirNota(){
  const base = 'No sale más plata de tus cuentas: ya la habías puesto. '; if (!DA.parent) return base;
  const t = asumirTx(), p = periodFor(t.date), pl = planFor(p), it = itemOfCat(pl, t.categoryId), o = DA.it.t; if (!pl) return base;
  if (yaDescontado(t)) return base + 'Tu presupuesto lo descontó cuando lo prestaste, así que no se descuenta otra vez.';
  if (!it) return base + 'Esa categoría no está en tu plan: sale como gasto fuera del plan.';
  if (pagaAhorro(t, pl, it)) return base + 'Salió de ' + esc(accShort(o.accountId)) + ': no se descuenta de ' + esc(it.name) + '.';
  return base + (inP(o, p) && itemOfCat(pl, o.categoryId) === it ? 'Ya estaba descontado de ' + esc(it.name) + ' y así se queda.' : 'Se descuenta de ' + esc(it.name) + '.');
}
function asumirDraw(){
  const { it, monto } = DA;
  pintarHoja('<div class="sheet-h"><b id="sheet-title">Al final lo pago yo</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form dasum">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + esc(deudaNombre(it.t)) + '</span><div class="tile-v num">' + money(it.falta) + '</div><span class="tile-s">Te falta recibir</span></section>' +
    '<div class="field"><label class="label" for="da-amt">Cuánto asumes</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="da-amt" inputmode="numeric" class="num" value="' + (monto ? nf.format(monto) : '') + '" style="font-size:28px"></div></div>' +
    '<div class="field"><span class="label">Categoría del gasto</span>' + gridPicker('gasto', DA.parent, DA.sub, DA.open || !DA.parent, DA.expand, 'da') + '</div>' +
    '<p class="note" style="padding:0;margin:0">' + asumirNota() + '</p><div class="err" id="da-err"></div><button class="btn accent block" type="button" data-dago>Pasarlo a gasto mío</button></div>');
}
function asumirGuardar(){
  asumirLeer(); const { it, monto } = DA, err = m => { $('#da-err').textContent = m; };
  if (!monto) return err('Escribe el valor.');
  if (monto > it.falta) return err('Es más de lo que falta (' + money(it.falta) + ').');
  if (!DA.parent) return err('Elige una categoría.');
  S.transactions.push(asumirTx()); sortTx(S); save(); DA = null; closeSheet(); render(); dpVolver();
  toast(monto === it.falta ? 'Listo: ya no te lo deben, quedó como gasto tuyo' : 'Asumiste ' + money(monto) + ' · te deben ' + money(it.falta - monto), 3000);
}
document.addEventListener('input', e => { if (e.target.id === 'da-amt' && DA) { pesosCampo(e.target); DA.monto = leerPesos(e.target.value); $('#da-err').textContent = ''; } });

/* en el formulario de préstamo: de qué presupuesto sale (se guarda como la categoría del rubro) */
function deudaRubro(){
  const pl = planFor(periodFor(F.date || iso(new Date()))); if (!pl) return '';
  const its = pl.items.filter(i => isGastoItem(i) && !isFijo(i)); if (!its.length) return '';
  const sel = F.parent ? itemOfCat(pl, F.sub || F.parent) : null;
  return '<div class="field"><span class="label">¿De qué presupuesto sale?</span><div class="chips">' +
    its.map(i => '<button type="button" class="chip" data-frub="' + esc(i.id) + '" aria-pressed="' + (sel === i) + '">' + esc(i.name) + '</button>').join('') +
    '<button type="button" class="chip" data-frub="" aria-pressed="' + (!!F.rubNo) + '">Ninguno</button></div>' +
    '<span class="tile-s">Mientras esté prestado, lo descuenta de ese presupuesto. Si te pagan en este mismo periodo, lo recupera.</span></div>';
}
/* último rubro usado en un préstamo, para proponerlo de una vez */
const ultimoRubroPrestamo = () => { const t = S.transactions.find(x => esPrestamo(x) && x.categoryId); return t ? t.categoryId : null; };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-frub]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  const pl = planFor(periodFor(F.date || iso(new Date()))), it = pl && pl.items.find(i => i.id === el.dataset.frub);
  F.parent = it ? it.cats[0] : null; F.sub = null; F.rubNo = !it; drawForm();
}, true);

/* ----- en el formulario: "Lo pagó otra persona" (gasto) y "Es un préstamo" (transferencia) ----- */
/* a la vista debajo de la cuenta, no en Más opciones: Yeferson la busca al momento de registrar */
const porOtroBtn = () => F.grp || F.splitMode || (F.ajena && F.ajena.on) || esDeuda(accById(F.accountId)) ? '' : '<button type="button" class="pill pendt" data-fpor>🤝 ¿Lo pagaste por otra persona? Te lo debe</button>';
function deudaToggle(){
  if (F.type === 'gasto') { const on = esDeuda(accById(F.accountId));
    return '<button type="button" class="pill pendt" data-fdeuda aria-pressed="' + on + '">' + (on ? '🤝 Lo pagó otra persona: queda en Por pagar' : '🤝 ¿Lo pagó otra persona? Regístralo como deuda') + '</button>'; }
  if (F.type === 'transferencia') { const on = esDeuda(accById(F.toAccountId));
    return '<button type="button" class="pill pendt" data-fdeuda aria-pressed="' + on + '">' + (on ? '🤝 Es un préstamo: queda en Por cobrar' : '🤝 ¿Es un préstamo? Regístralo para que te paguen') + '</button>'; }
  return '';
}
const deudaNota = () => '<p class="note" style="padding:0;margin:0">' + (F.type === 'gasto'
  ? 'Cuenta en tu presupuesto desde hoy y resta de tu disponible. Cuando le pases la plata, págala en Cuentas › Deudas.'
  : 'Sale de tu cuenta y queda en Deudas para que no se te olvide. Ahí marcas cuando te paguen, o que al final lo pagas tú.') + '</p>';
document.addEventListener('click', e => {
  const el = e.target.closest('[data-fdeuda]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  if (F.type === 'gasto') {
    if (esDeuda(accById(F.accountId))) F.accountId = F.prevAcc || lastAccount();
    else { F.prevAcc = F.accountId; F.accountId = deudaCrear('pagar').id; F.fund = null; F.excPct = 0; }
  } else if (F.type === 'transferencia') {
    const on = !esDeuda(accById(F.toAccountId));
    F.toAccountId = on ? deudaCrear('cobrar').id : null; F.parent = on ? ultimoRubroPrestamo() : null; F.sub = null; F.rubNo = false;
  }
  drawForm();
}, true);

/* pagaste algo que era todo de otra persona: el gasto se vuelve préstamo sin perder lo escrito; si su categoría está en
   un presupuesto que se puede elegir, sale de ahí */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-fpor]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  const pl = planFor(periodFor(F.date)), it = itemOfCat(pl, F.sub || F.parent);
  F.type = 'transferencia'; F.toAccountId = deudaCrear('cobrar').id; F.parts = []; F.splitMode = null; F.ajena = null; F.fund = null; F.excPct = 0; F.pending = false;
  if (!it || isFijo(it)) F.parent = ultimoRubroPrestamo();
  F.sub = null; F.rubNo = false; drawForm();
}, true);

/* ----- gasto compartido: pagaste el total, pero una parte era de una o varias personas -----
   El gasto queda solo con tu parte. Cada parte ajena es una transferencia propia de la misma cuenta hacia
   Por cobrar, sin categoría: nunca toca tu presupuesto y cada una se cobra por separado (una por Nequi,
   otra en efectivo). Si ya te la devolvieron, el cobro se registra de una vez y queda saldada.
   Se reconocen por src 'ajena' y el mismo grp del gasto.
   F.ajena = { on, igual, ps:[{ id, monto, devuelto, acc, pagoId, abonos }] }: con igual, el total se reparte
   en partes iguales entre todos (tú incluido) y lo que sobra del redondeo queda en tu parte. */
const AJ_MAX = 9; /* hasta 10 personas contándote */
const ajenaMonto = () => F && F.ajena && F.ajena.on ? F.ajena.ps.reduce((s, p) => s + (p.monto || 0), 0) : 0;
/* dónde suele llegar lo que te devuelven: al bolsillo que paga la tarjeta, o a la misma cuenta del gasto */
const ajenaCuentaPago = accId => { const c = cardOf(accId); return c ? cardPocket(c) : esDeuda(accById(accId)) ? null : accId; };
function ponTx(x){ const j = S.transactions.findIndex(y => y.id === x.id); if (j >= 0) S.transactions[j] = x; else S.transactions.push(x); }
/* en partes iguales, cada persona lleva total / personas redondeado hacia abajo */
function ajenaIgual(total){
  const a = F && F.ajena; if (!a || !a.on || !a.igual) return;
  const c = Math.floor(total / (a.ps.length + 1)); a.ps.forEach(p => { p.monto = c; });
}
/* lee del formulario los valores que escribiste para cada persona */
function ajenaSync(){ document.querySelectorAll('[data-ajm]').forEach(i => { const p = F.ajena && F.ajena.ps[+i.dataset.ajm]; if (p) p.monto = leerPesos(i.value); }); }
/* guarda las partes ajenas de un gasto ya armado (t trae su grp). Las que ya no están se borran con sus cobros.
   grpViejo: el grp que tenía el gasto al abrirlo, por si al editar quedó sin grupo. */
function ajenaGuardar(t, a, keep, grpViejo){
  const g = grpViejo || t.grp, ps = a && a.on ? a.ps.filter(p => p.monto) : [], quedan = new Set();
  const antes = g ? S.transactions.filter(y => y.grp === g && y.src === 'ajena').map(y => y.id) : [];
  ps.forEach((p, i) => {
    const x = { id:p.id || uid(), type:'transferencia', amount:p.monto, date:t.date, ts:t.ts, accountId:t.accountId, toAccountId:deudaCrear('cobrar').id,
      note:'Parte de otra persona' + (ps.length > 1 ? ' ' + (i + 1) + ' de ' + ps.length : '') + (t.note ? ': ' + t.note : ''), src:'ajena', grp:t.grp };
    ponTx(x); quedan.add(x.id); if (keep) keep.add(x.id);
    if (p.abonos) return; /* con abonos parciales el cobro se maneja en Cuentas › Deudas */
    if (p.devuelto && p.acc) { const viejo = p.pagoId && S.transactions.find(y => y.id === p.pagoId);
      const y = { id:p.pagoId || uid(), type:'transferencia', amount:p.monto, date:t.date, ts:t.ts + 1, accountId:x.toAccountId, toAccountId:p.acc, note:'Te pagaron: ' + x.note, src:'deuda', auto:x.id };
      ponTx(y); syncCobroTc(y, !viejo || viejo.toAccountId !== p.acc); }
    else if (p.pagoId) S.transactions = S.transactions.filter(y => y.id !== p.pagoId);
  });
  const fuera = new Set(antes.filter(id => !quedan.has(id)));
  if (fuera.size) S.transactions = S.transactions.filter(y => !fuera.has(y.id) && !(saldaDeuda(y) && fuera.has(y.auto)));
  limpiarMovHuerfanos();
}
/* al abrir un gasto guardado: suma las partes ajenas al total y recupera quién ya te pagó */
function ajenaCargar(t){
  const xs = t.grp ? S.transactions.filter(y => y.grp === t.grp && y.src === 'ajena') : []; if (!xs.length) return;
  xs.sort((a, b) => (a.note || '').localeCompare(b.note || '', 'es', { numeric:true }));
  const ps = xs.map(x => {
    const pagos = S.transactions.filter(y => saldaDeuda(y) && y.auto === x.id), uno = pagos.length === 1 && pagos[0].src === 'deuda' && pagos[0].amount === x.amount ? pagos[0] : null;
    return { id:x.id, monto:x.amount, devuelto:!!uno, acc:uno ? uno.toAccountId : null, pagoId:uno ? uno.id : null, abonos:uno ? 0 : pagos.reduce((s, y) => s + y.amount, 0) };
  });
  /* sigue en partes iguales si todos llevan lo mismo (tu parte puede tener el sobrante del redondeo) */
  const vs = ps.map(p => p.monto).concat(F.amount);
  F.ajena = { on:true, igual:Math.max(...vs) - Math.min(...vs) <= vs.length, ps };
  F.amount += ps.reduce((s, p) => s + p.monto, 0);
}
function ajenaNota(total){
  const a = F.ajena, aj = ajenaMonto(), mio = total - aj, k = a.ps.length;
  if (a.ps.some(p => !p.monto)) return k === 1 ? 'Escribe cuánto era de la otra persona.' : 'Escribe cuánto le toca a cada persona.';
  if (mio <= 0) return '<b class="neg">Las partes de los demás no pueden ser todo el gasto.</b> Si todo era de otra persona, quita esto y usa "¿Lo pagaste por otra persona?".';
  const dev = a.ps.filter(p => p.devuelto && !p.abonos).length;
  return 'Tu parte: <b>' + money(mio) + '</b>. Los ' + money(aj) + (k > 1 ? ' de las otras ' + k + ' personas' : '') +
    (dev === k ? ' quedan cobrados de una vez.' : dev ? ': lo que ya te pagaron queda cobrado y el resto en Por cobrar.' : ' quedan en Por cobrar hasta que te paguen.') +
    ' No tocan tu presupuesto.' + (cardOf(F.accountId) ? ' La tarjeta queda con el total de ' + money(total) + '.' : '');
}
function ajenaField(){
  const a = F.ajena;
  if (!a || !a.on) return '<button type="button" class="pill pendt" data-faj="on" aria-pressed="false">🤝 ¿Lo compartiste? Una parte es de otras personas</button>';
  const opts = S.accounts.filter(x => !x.hidden && !esDeuda(x) && !isCard(x)), n = a.ps.length + 1, quitable = a.ps.some(p => !p.abonos) && a.ps.length > 1;
  let h = '<div class="field ajena"><button type="button" class="pill pendt" data-faj="on" aria-pressed="true">🤝 Compartido con otras personas</button>' +
    '<div class="lrow"><span class="label">Entre cuántos, contándote</span><div class="ajn"><button type="button" class="pill" data-faj="menos" aria-label="Una persona menos"' + (quitable ? '' : ' disabled') + '>−</button>' +
    '<b class="num">' + n + '</b><button type="button" class="pill" data-faj="mas" aria-label="Una persona más"' + (a.ps.length < AJ_MAX ? '' : ' disabled') + '>+</button></div></div>';
  a.ps.forEach((p, i) => {
    const quien = a.ps.length > 1 ? 'Otra persona ' + (i + 1) : 'La otra persona';
    h += '<div class="ajp"><div class="lrow"><label class="label" for="f-aj' + i + '">' + quien + '</label>' +
      '<input id="f-aj' + i + '" data-ajm="' + i + '" class="inp num" inputmode="numeric" autocomplete="off" placeholder="$ 0" value="' + (p.monto ? nf.format(p.monto) : '') + '"></div>' +
      (p.abonos ? '<p class="note" style="padding:0;margin:0">' + (p.abonos < p.monto ? 'Ya van ' + money(p.abonos) + '; lo que falta se cobra' : 'Ya está saldada; el detalle está') + ' en Cuentas › Deudas.</p>'
        : '<div class="lrow"><button type="button" class="pill pendt" data-faj="dev" data-i="' + i + '" aria-pressed="' + !!p.devuelto + '">' + (p.devuelto ? '✓ Ya te pagó en' : '¿Ya te pagó?') + '</button>' +
          (p.devuelto ? '<select class="inp" data-aja="' + i + '" aria-label="Cuenta donde te pagó ' + quien.toLowerCase() + '">' + (p.acc ? '' : '<option value="">Elige…</option>') + opts.map(x => '<option value="' + esc(x.id) + '"' + (p.acc === x.id ? ' selected' : '') + '>' + esc(accShort(x.id)) + '</option>').join('') + '</select>' : '') + '</div>') + '</div>';
  });
  return h + (a.igual || a.ps.length < 2 ? '' : '<button type="button" class="xtog" data-faj="igual">÷ Repartir en partes iguales</button>') +
    '<p class="note" id="f-ajn" style="padding:0;margin:0">' + ajenaNota(Math.abs(F.amount)) + '</p></div>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-faj]'); if (!el || !F) return; e.stopPropagation(); syncForm();
  const a = F.ajena = F.ajena || { on:false, igual:true, ps:[] }, k = el.dataset.faj;
  if (k === 'on') { a.on = !a.on; if (a.on && !a.ps.length) { a.ps = [{ monto:0 }]; a.igual = true; } }
  else if (k === 'mas' && a.ps.length < AJ_MAX) a.ps.push({ monto:0 });
  else if (k === 'menos') { const j = a.ps.map(p => !p.abonos).lastIndexOf(true); if (j >= 0 && a.ps.length > 1) a.ps.splice(j, 1); }
  else if (k === 'igual') a.igual = true;
  else if (k === 'dev') { const p = a.ps[+el.dataset.i]; if (p) { p.devuelto = !p.devuelto; if (p.devuelto && !p.acc) p.acc = ajenaCuentaPago(F.accountId); } }
  /* con partes iguales y el total escrito, se reparte solo; si no, el cursor va a la primera parte vacía */
  drawForm(); if (a.on) setTimeout(() => { const i = document.querySelector('[data-ajm][value=""]'); if (i && !a.igual) i.focus(); }, 50);
}, true);
document.addEventListener('change', e => { const s = e.target.closest('[data-aja]'); if (s && F && F.ajena) { const p = F.ajena.ps[+s.dataset.aja]; if (p) p.acc = s.value || null; } });
document.addEventListener('input', e => {
  const t = e.target; if (!F || !F.ajena || !F.ajena.on || (t.id !== 'f-amt' && t.dataset.ajm === undefined)) return;
  const a = F.ajena, total = leerPesos($('#f-amt').value);
  if (t.dataset.ajm !== undefined) { pesosCampo(t); a.ps[+t.dataset.ajm].monto = leerPesos(t.value); a.igual = false; }
  else { ajenaIgual(total); if (a.igual) a.ps.forEach((p, i) => { const el = document.querySelector('[data-ajm="' + i + '"]'); if (el) el.value = p.monto ? nf.format(p.monto) : ''; }); }
  const box = $('#f-ajn'); if (box) box.innerHTML = ajenaNota(total);
  if (t.dataset.ajm === undefined) return; /* con el total, lo demás lo refresca eventos.js */
  const r = $('#f-rest'); if (r) r.innerHTML = splitMainTxt();
  const xr = $('#f-xres'); if (xr) xr.innerHTML = splitCuentas();
  fbudRefrescar();
});
