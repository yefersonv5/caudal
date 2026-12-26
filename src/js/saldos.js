/* Aviso de saldo: si lo que vas a guardar deja una cuenta con menos de cero, Caudal lo dice antes y pide un segundo toque
   ("Guardar de todos modos"). Avisa, no bloquea: a veces el efectivo o un ingreso se anotan después.
   Vale en la hoja de registro, en la revisión de la IA y al pagar una deuda. No mira tarjetas de crédito (su saldo es lo que
   debes) ni Por pagar, y no corre en los traslados del Día de pago, el plan ni Por mover, que tienen sus propios botones. */
const cuentaPropia = a => !!a && !esDeuda(a) && !isCard(a);
/* nuevos: movimientos por guardar; viejos: los que reemplazan al editar. Devuelve la cuenta que peor queda, o null */
function saldoCorto(nuevos, viejos){
  const hoy = balances(), mas = balances(null, nuevos), menos = balances(null, viejos || []); let peor = null;
  for (const id of new Set([...Object.keys(mas), ...Object.keys(menos)])) {
    if (!cuentaPropia(accById(id))) continue;
    const hay = (hoy[id] || 0) - (menos[id] || 0), queda = hay + (mas[id] || 0);
    if (queda < 0 && queda < (hoy[id] || 0) && (!peor || queda < peor.queda)) peor = { id, hay, queda, firma:id + '|' + queda };
  }
  return peor;
}
const saldoTxt = c => accShort(c.id) + ' tiene ' + money(c.hay) + ' y quedaría en ' + money(c.queda).replace('−', '−\u2060') + '. Si te falta anotar plata que entró, regístrala primero. Si está bien así, guarda de todos modos.';
/* lo que el formulario abierto le haría a las cuentas, con sus partes, Excedentes y lo que ya te pagaron de un gasto compartido */
function saldoCortoForm(){
  const viejos = S.transactions.filter(x => x.id === F.id || (F.grp && x.grp === F.grp)), total = Math.abs(F.amount);
  if (F.type === 'ajuste' || viejos.some(x => x.pending && x.type === 'transferencia')) return null; /* un cuadre es lo que dice el banco; un traslado por mover aún no mueve plata */
  if (F.type === 'transferencia') return saldoCorto([{ type:'transferencia', amount:total, accountId:F.accountId, toAccountId:F.toAccountId }], viejos);
  const ex = excMonto(), l = [{ type:F.type, amount:total - partsSum() - ex, accountId:F.accountId }].concat((F.parts || []).map(p => ({ type:F.type, amount:p.amount, accountId:p.acc })));
  if (ex) l.push({ type:'gasto', amount:ex, accountId:cardOf(F.accountId) ? F.accountId : excPlan().surplus });
  if (ajenaMonto()) for (const p of F.ajena.ps) if (p.devuelto && !p.abonos && !p.pagoId && p.acc) l.push({ type:'ingreso', amount:p.monto, accountId:p.acc });
  return saldoCorto(l, viejos);
}
function saldoMostrar(c){ const a = $('#f-saldo'), b = $('#f-go'); a.textContent = saldoTxt(c); a.hidden = false; b.textContent = 'Guardar de todos modos'; }
/* al cambiar el valor el aviso ya no aplica: se vuelve a revisar al guardar */
document.addEventListener('input', e => { const a = $('#f-saldo'); if (!F || !a || a.hidden || !(e.target.id === 'f-amt' || e.target.dataset.xamt !== undefined)) return;
  a.hidden = true; $('#f-go').textContent = F.id ? 'Guardar cambios' : 'Registrar'; });
