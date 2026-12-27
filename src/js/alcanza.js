/* ¿Me alcanza? (Inicio): con la plata que tienes para gastar hoy, ¿pagas la tarjeta y cubres lo que falta del plan?
   Solo cuentas y reglas sobre lo ya registrado, sin IA y sin guardar nada: se calcula cada vez que se pinta.
   Un saldo cuadrado es el del banco, así que se toma por bueno; solo avisa de las cuentas que llevan días sin cuadrar. */

/* cuentas de donde sale el gasto del mes: visibles, sin tarjetas, deudas, apartadas ni ahorros */
const paraGastar = (a, pl) => !a.hidden && !esDeuda(a) && !isCard(a) && !esAhorroAcc(a) && !savedAccs(pl).has(a.id);

/* lo que falta por salir del plan: de cada rubro lo que queda (uno pasado de su tope no resta de los demás; un pago fijo
   ya hecho no debe nada) y los ahorros que aún no has pasado a su cuenta */
function alcanzaFalta(pl, p, R){
  const l = [], ahorro = {};
  for (const i of pl.items) {
    const b = itemBudget(pl, i, p), s = R.r[i.id] || 0;
    if (!isGastoItem(i)) { if (i.acc && i.acc !== pl.from) { const x = ahorro[i.acc] = ahorro[i.acc] || { n:accShort(i.acc) + ' (por pasar)', v:0 }; x.v += b - s; } continue; }
    if (!(isFijo(i) && fijoPaid(s, b)) && b > s) l.push({ n:i.name, v:b - s });
  }
  return l.concat(Object.values(ahorro).filter(x => x.v > 0)).sort((a, b) => b.v - a.v);
}

/* todo el cálculo; null si no hay plan */
function alcanzaDatos(){
  const p = period(0), pl = planFor(p); if (!pl) return null;
  const b = balances(), R = planReal(pl, p), ctas = S.accounts.filter(a => paraGastar(a, pl)), mias = new Set(ctas.map(a => a.id));
  const tcs = S.accounts.filter(a => isCard(a) && !a.hidden), suma = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const tengo = suma(ctas, a => b[a.id] || 0), tarjeta = suma(tcs, a => -(b[a.id] || 0)), debes = debesTotal(b);
  /* traslados por mover entre un ahorro y estas cuentas: esa plata ya tiene destino */
  const mover = suma(pendingMoves(), t => (mias.has(t.toAccountId) ? t.amount : 0) - (mias.has(t.accountId) ? t.amount : 0));
  const falta = alcanzaFalta(pl, p, R), plan = suma(falta, x => x.v), margen = tengo + mover - tarjeta - debes - plan;
  const viejas = ctas.filter(a => Math.abs(b[a.id] || 0) >= 1000).concat(tcs).filter(a => cqVieja(a.id));
  return { p, pl, b, ctas:ctas.filter(a => b[a.id]), tcs, tengo, mover, tarjeta, debes, falta, plan, margen, viejas };
}

const alcanzaTxt = x => x.margen < 0 ? 'No te alcanza' : 'Sí, te alcanza';
/* fila en Inicio, solo en el periodo actual. Si el cálculo falla, no sale: nunca impide abrir la app */
function alcanzaFila(){
  let x = null; try { x = ui.offset ? null : alcanzaDatos(); } catch (_) {} if (!x) return '';
  const no = x.margen < 0, s = no ? 'Te faltan ' + money(-x.margen) + ' para la tarjeta y el plan' : 'Pagas la tarjeta, cubres el plan y te sobran ' + money(x.margen);
  return '<button class="card cqrow" type="button" data-alcanza><span class="ico" aria-hidden="true">' + (no ? '⚠️' : '✅') + '</span><span class="nm"><small>¿Me alcanza?</small><b' + (no ? ' class="neg"' : '') + '>' + alcanzaTxt(x) + '</b><small>' + s + '</small></span><span class="chev" aria-hidden="true">›</span></button>';
}

function alcanzaHoja(){
  const x = alcanzaDatos(); if (!x) return;
  const bloque = (t, h) => '<div class="field"><span class="label">' + t + '</span><div class="datos">' + h + '</div></div>', nota = t => '<p class="note" style="padding:0">' + t + '</p>';
  let h = '<div class="sheet-h"><b id="sheet-title">¿Me alcanza?</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow"><span class="label">' + alcanzaTxt(x) + '</span><div class="tile-v num ' + (x.margen < 0 ? 'neg' : '') + '">' + money(Math.abs(x.margen)) + '</div><span class="tile-s">' +
    (x.margen < 0 ? 'te faltan para pagar la tarjeta y cubrir' : 'te sobran después de pagar la tarjeta y cubrir') + ' el plan hasta el ' + fmtShort(x.p.end) + '</span></section>';
  h += bloque('La cuenta', dato('Tienes para gastar', money(x.tengo)) + (x.mover ? dato('Por mover', money(x.mover, true)) : '') +
    dato(x.tarjeta < 0 ? 'A favor en la tarjeta' : 'Debes en la tarjeta', signo(-x.tarjeta)) + (x.debes ? dato('Otras deudas', signo(-x.debes)) : '') + dato('Falta por gastar del plan', signo(-x.plan)) +
    dato(x.margen < 0 ? 'Te faltan' : 'Te sobran', money(Math.abs(x.margen)), x.margen < 0 ? 'neg' : ''));
  if (x.ctas.length) h += bloque('De dónde sale', x.ctas.map(a => dato(esc(accShort(a.id)), signo(x.b[a.id]))).join(''));
  if (x.falta.length) h += bloque('Lo que falta del plan', x.falta.map(f => dato(esc(f.n), money(f.v))).join(''));
  const C = deudaAcc('cobrar'), exc = x.pl.surplus && accById(x.pl.surplus) ? x.b[x.pl.surplus] || 0 : 0;
  h += nota('No cuenta tus ahorros' + (C && x.b[C.id] > 0 ? ' ni los ' + money(x.b[C.id]) + ' que te deben' : '') + '.' + (x.margen < 0 && exc > 0 ? ' En ' + esc(accShort(x.pl.surplus)) + ' tienes ' + money(exc) + '.' : ''));
  if (x.viejas.length) h += nota('Para que la respuesta sea exacta, cuadra ' + esc(x.viejas.map(a => accShort(a.id)).join(', ')) + ': más de 7 días sin comparar con el banco.') + '<button class="btn block" type="button" data-cqhub>Cuadrar con el banco</button>';
  openSheet(h + '</div>');
}

document.addEventListener('click', e => { if (e.target.closest('[data-alcanza]')) alcanzaHoja(); });
