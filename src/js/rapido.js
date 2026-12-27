/* Registrar un gasto sin escribir la clave: solo en la app del celular y desde la pantalla de la clave (clave.js).
   Es un formulario corto y propio a propósito: el normal muestra saldos, presupuestos y gastos anteriores.
   Aquí solo se ven los nombres de tus categorías y cuentas, y nada de lo registrado. */
let QR = null;
/* la pantalla de la clave se dibuja al arrancar, antes de llegar a este módulo: por eso son function y no const.
   Apagado en Ajustes › Seguridad, o sin datos propios todavía: no se ofrece */
function rapidoOn(){ return pinCel() && lsGet('rapido') !== 'no'; }
function rapidoPuede(){ return rapidoOn() && !S.cargando && !S.demo && S.accounts.length > 0; }
function rapidoAbrir(){
  if (!rapidoPuede()) return;
  QR = { amount:0, note:'', accountId:lastAccount(), parent:null, sub:null, open:true, expand:null, err:'' };
  pinMostrar('rapido'); $('#q-amt').focus();
}
function rapidoVista(){
  const cuentas = cuentasElegibles(balances(), QR.accountId).filter(a => !a.hidden && !esDeuda(a));
  return '<form class="form qr t-gasto" id="qr" novalidate><div class="sheet-h"><b class="ttl">' + TIPOS.gasto.nuevo + '</b>' +
    '<button class="x" type="button" data-pk="volver" aria-label="Volver a la clave">✕</button></div>' +
    '<div class="amount"><span>' + TIPOS.gasto.signo + '$</span><input id="q-amt" class="num" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (QR.amount ? nf.format(QR.amount) : '') + '" aria-label="Valor"></div>' +
    '<div class="field"><span class="label">Categoría</span>' + gridPicker('gasto', QR.parent, QR.sub, QR.open, QR.expand, 'qr') + '</div>' +
    '<div class="field"><span class="label">Cuenta</span><div class="cgrid">' + cuentas.map(a => '<button type="button" class="ctile sm acct" data-qacc="' + esc(a.id) + '" aria-pressed="' + (a.id === QR.accountId) + '"><span class="nm">' + esc(accShort(a.id)) + '</span></button>').join('') + '</div></div>' +
    '<div class="field"><label class="label" for="q-note">Nota</label><input class="inp" id="q-note" autocomplete="off" placeholder="Opcional" value="' + esc(QR.note) + '"></div>' +
    '<div class="err" id="q-err" role="alert">' + esc(QR.err) + '</div><button class="btn accent block" type="submit">Registrar</button>' +
    '<p class="note">Queda con fecha de hoy. Para cambiarlo o ver tus cuentas, entra con la clave.</p></form>';
}
/* guarda en QR lo escrito antes de volver a pintar */
function rapidoLeer(){ QR.amount = leerPesos($('#q-amt').value); QR.note = $('#q-note').value; }
function rapidoGuardar(){
  rapidoLeer();
  QR.err = !QR.amount ? 'Escribe el valor.' : !QR.parent ? 'Elige una categoría.' : !accById(QR.accountId) ? 'Elige una cuenta.' : '';
  if (QR.err) { $('#q-err').textContent = QR.err; return; }
  const t = { id:uid(), type:'gasto', amount:QR.amount, date:iso(new Date()), ts:Date.now(), accountId:QR.accountId, categoryId:QR.sub || QR.parent, note:notaCanon(QR.note) };
  S.transactions.push(t); S.lastAccount = t.accountId; sortTx(S); save(); render();
  QR = null; pinMostrar('abrir'); PIN.msg = 'Guardado: ' + money(t.amount) + ' en ' + cat(t.categoryId).name; PIN.bien = true; pinPintar();
}
document.addEventListener('click', e => {
  const b = QR && e.target.closest('#qr button'); if (!b) return; const d = b.dataset;
  if (d.qacc) { rapidoLeer(); QR.accountId = d.qacc; }
  else if (d.k === 'qr') { rapidoLeer(); gridTap(QR, d); }
  else return;
  QR.err = ''; pinPintar();
});
document.addEventListener('input', e => { if (e.target.id === 'q-amt') { pesosCampo(e.target); $('#q-err').textContent = ''; } });
document.addEventListener('submit', e => { if (e.target.id === 'qr') { e.preventDefault(); rapidoGuardar(); } });
