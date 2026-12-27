/* ¿Me alcanza? (Inicio): con la plata que tienes para gastar hoy, ¿pagas la tarjeta y cubres lo que falta del plan?
   Solo cuentas y reglas sobre lo ya registrado, sin IA y sin guardar resultados: se calcula cada vez que se pinta.
   Los ajustes grandes que marcas como revisados quedan en S.settings.cierres[p.s].ajustesOk (se sincroniza). */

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

/* cuadres grandes del periodo que cambiaron la plata para gastar o la tarjeta sin un movimiento que lo explique, netos por
   cuenta: si después registras lo que faltaba y vuelves a cuadrar, se anulan. Los del día de pago no cuentan: ese día se cierra todo */
function alcanzaAjustes(p, ids){
  const ok = new Set(dpEstado(p).ajustesOk || []), m = {};
  for (const t of S.transactions) if (t.type === 'ajuste' && t.src === 'cuadre' && Math.abs(t.amount) > FS_GRANDE && t.date > p.s && t.date <= p.e && ids.has(t.accountId) && !ok.has(t.id)) {
    const x = m[t.accountId] = m[t.accountId] || { acc:t.accountId, v:0, txs:[] }; x.v += t.amount; x.txs.push(t.id);
  }
  return Object.values(m).filter(x => Math.abs(x.v) > FS_GRANDE).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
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
  const ajustes = alcanzaAjustes(p, new Set([...mias, ...tcs.map(a => a.id)]));
  /* si los ajustes a tu favor fueran un error, esto quedaría */
  const peor = margen - suma(ajustes, x => Math.max(0, x.v));
  const viejas = ctas.filter(a => Math.abs(b[a.id] || 0) >= 1000).concat(tcs).filter(a => cqVieja(a.id));
  return { p, pl, b, ctas:ctas.filter(a => b[a.id]), tcs, tengo, mover, tarjeta, debes, falta, plan, margen, ajustes, peor, viejas,
    estado:margen < 0 ? 'no' : peor < 0 ? 'ojo' : 'si' };
}

const ALC_T = { si:'Sí, te alcanza', ojo:'Te alcanza, por confirmar', no:'No te alcanza' };
/* fila en Inicio, solo en el periodo actual. Si el cálculo falla, no sale: nunca impide abrir la app */
function alcanzaFila(){
  let x = null; try { x = ui.offset ? null : alcanzaDatos(); } catch (_) {} if (!x) return '';
  const s = x.estado === 'no' ? 'Te faltan ' + money(-x.margen) + ' para la tarjeta y el plan' : x.estado === 'ojo' ? 'Te sobran ' + money(x.margen) + ', pero hay ajustes sin explicar' : 'Pagas la tarjeta, cubres el plan y te sobran ' + money(x.margen);
  return '<button class="card cqrow" type="button" data-alcanza><span class="ico" aria-hidden="true">' + (x.estado === 'si' ? '✅' : '⚠️') + '</span><span class="nm"><small>¿Me alcanza?</small><b' + (x.estado === 'no' ? ' class="neg"' : '') + '>' + ALC_T[x.estado] + '</b><small>' + s + '</small></span><span class="chev" aria-hidden="true">›</span></button>';
}

function alcanzaHoja(){
  const x = alcanzaDatos(); if (!x) return;
  const bloque = (t, h) => '<div class="field"><span class="label">' + t + '</span><div class="datos">' + h + '</div></div>', nota = t => '<p class="note" style="padding:0">' + t + '</p>';
  let h = '<div class="sheet-h"><b id="sheet-title">¿Me alcanza?</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow"><span class="label">' + ALC_T[x.estado] + '</span><div class="tile-v num ' + (x.margen < 0 ? 'neg' : '') + '">' + money(Math.abs(x.margen)) + '</div><span class="tile-s">' +
    (x.margen < 0 ? 'te faltan para pagar la tarjeta y cubrir' : 'te sobran después de pagar la tarjeta y cubrir') + ' el plan hasta el ' + fmtShort(x.p.end) + '</span></section>';
  /* lo que puede cambiar la respuesta va primero */
  if (x.ajustes.length) h += '<div class="field"><span class="label">Confirma estos ajustes</span><div class="datos">' + x.ajustes.map(a => { const tc = isCard(accById(a.acc)), sube = a.v > 0;
      return '<button type="button" class="dato" data-accsheet="' + esc(a.acc) + '"><span>' + esc(accShort(a.acc)) + '<small>' + (tc ? (sube ? 'Bajó la deuda' : 'Subió la deuda') : (sube ? 'Subió el saldo' : 'Bajó el saldo')) + ' al cuadrar</small></span><b class="num">' + money(a.v, true) + '</b>' + CHEV + '</button>'; }).join('') + '</div>' +
      nota('Son cuadres de este periodo sin un movimiento que los explique.' + (x.peor < x.margen ? ' Si los que están a tu favor fueran un error, ' + (x.peor < 0 ? '<b class="neg">te faltarían ' + money(-x.peor) + '</b>' : 'te sobrarían ' + money(x.peor)) + '.' : '') +
        (x.ajustes.some(a => a.v > 0 && isCard(accById(a.acc))) ? ' En la tarjeta, mira en el banco que la deuda incluya las compras en proceso.' : '')) +
      '<button class="btn ghost block" type="button" data-alcanzaok>Ya los revisé, están bien</button></div>';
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

document.addEventListener('click', e => {
  const el = e.target.closest('[data-alcanza],[data-alcanzaok]'); if (!el) return;
  if (el.dataset.alcanza !== undefined) return alcanzaHoja();
  const x = alcanzaDatos(), c = S.settings.cierres = S.settings.cierres || {}; if (!x) return;
  c[x.p.s] = { ...(c[x.p.s] || {}), ajustesOk:[...(dpEstado(x.p).ajustesOk || []), ...x.ajustes.flatMap(a => a.txs)] };
  save(); render(); alcanzaHoja(); toast('Ajustes revisados');
});
