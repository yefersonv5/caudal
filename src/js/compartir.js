/* Deudas en la hoja de registro: préstamos, lo que pagó o pagaste por otra persona y el gasto compartido. */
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
  formRefrescar();
});
