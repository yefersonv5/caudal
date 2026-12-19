/* ---------- Revisar la tarjeta compra por compra: confirmar cuánto debes sin captura ----------
   Se parte de la deuda del último cuadre (que ya coincidía con el banco) y se repasan, de la más vieja a la
   más nueva, las compras y pagos de la tarjeta que vinieron después, al lado de los movimientos de la tarjeta
   en la app del banco. Cada uno se marca "Está" o "No está". Lo que no está en el banco es lo que descuadra:
   se toca para corregirlo o eliminarlo, y lo que falta en Caudal se registra. Cuando todo está y nada sobra,
   la deuda queda confirmada con un cuadre (ajuste en cero, como "Sí, coincide").
   Las marcas se guardan solo en el celular (caudal.cotejo.<id>) para poder hacerlo por partes; se borran al cuadrar. */
let COT = null;
/* cuánto mueve un movimiento el saldo de esta cuenta (positivo sube, negativo baja) */
function efectoEn(t, id){
  if (t.type === 'ingreso' || t.type === 'ajuste') return t.accountId === id ? t.amount : 0;
  if (t.type === 'gasto') return t.accountId === id ? -t.amount : 0;
  if (t.type === 'transferencia' && !t.pending) return (t.toAccountId === id ? t.amount : 0) - (t.accountId === id ? t.amount : 0);
  return 0;
}
/* movimientos de la tarjeta posteriores al último cuadre (o de los últimos 45 días si nunca se cuadró) */
function cotMovs(id){
  const l = lastCuadre(id), desde = iso(new Date(Date.now() - 45 * 864e5));
  const despues = t => l ? (t.date > l.date || (t.date === l.date && (t.ts || 0) > (l.ts || 0))) : t.date >= desde;
  return { l, mv:S.transactions.filter(t => t !== l && despues(t) && efectoEn(t, id) && !hiddenTx(t)).sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0)) };
}
const cotMarcas = id => { try { return JSON.parse(lsGet('cotejo.' + id) || '{}'); } catch (_) { return {}; } };
function cotOpen(id){
  const a = accById(id); if (!isCard(a)) return;
  COT = { id }; const M = cotMarcas(id), { l, mv } = cotMovs(id);
  const hoy = -(balances()[id] || 0), base = hoy + mv.reduce((s, t) => s + efectoEn(t, id), 0);
  const est = t => M[t.id] || '', no = mv.filter(t => est(t) === 'no'), sin = mv.filter(t => !est(t));
  const sinNo = hoy + no.reduce((s, t) => s + efectoEn(t, id), 0); /* lo que debería decir el banco si lo que no está se quita */
  let h = '<div class="sheet-h"><b id="sheet-title">Revisar compra por compra</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form cot">' +
    '<p class="insight" style="margin:0">Abre en Lulo los movimientos de la tarjeta y compáralos uno a uno con estos. Lo que no esté en el banco es lo que descuadra.</p>';
  h += '<section class="card glow" style="padding:16px"><div class="stats3"><div><span>' + (l ? 'Al cuadre del ' + fmtShort(parseISO(l.date)) : 'Hace 45 días') + '</span><b class="num">' + money(base) + '</b></div>' +
    '<div><span>Debes en Caudal</span><b class="num">' + money(hoy) + '</b></div><div><span>Sin revisar</span><b class="num">' + sin.length + ' de ' + mv.length + '</b></div></div>' +
    (no.length ? '<p class="note" style="padding:0">Si quitas lo que no está en el banco, deberías ' + money(sinNo) + '. Toca cada uno para corregirlo o eliminarlo.</p>' : '') +
    (!l ? '<p class="note" style="padding:0">La tarjeta nunca se ha cuadrado: el punto de partida no está confirmado con el banco.</p>' : '') + '</section>';
  h += mv.length ? '<div>' + mv.map(t => { const e = est(t), v = efectoEn(t, id);
    return '<div class="cotrow' + (e ? ' ' + e : '') + '">' + txRow(t) + '<div class="pills"><span class="cotv">' + (v < 0 ? 'Sube la deuda' : 'Baja la deuda') + '</span>' +
      '<button class="pill' + (e === 'si' ? ' solid' : '') + '" data-cotm="' + esc(t.id) + '" data-v="si" aria-pressed="' + (e === 'si') + '">✓ Está</button>' +
      '<button class="pill' + (e === 'no' ? ' solid' : '') + '" data-cotm="' + esc(t.id) + '" data-v="no" aria-pressed="' + (e === 'no') + '">✕ No está</button></div></div>'; }).join('') + '</div>'
    : '<div class="empty">No hay movimientos de la tarjeta desde ' + (l ? 'el último cuadre' : 'hace 45 días') + '.</div>';
  h += '<button class="btn block" data-cotadd>Falta una compra que sí está en el banco</button>';
  if (!sin.length && !no.length) h += '<button class="btn accent block" data-cotok>Todo coincide: debo ' + money(hoy) + '</button>';
  else h += '<p class="note" style="padding:0">' + (sin.length ? 'Cuando marques todos' : 'Cuando corrijas lo que no está') + ' podrás confirmar la deuda. Si al final el banco dice otro valor, usa "Escribir lo que dice el banco".</p>';
  h += '<button class="btn ghost block" data-accsheet="' + esc(id) + '">Escribir lo que dice el banco</button></div>';
  pintarHoja(h);
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.cot) { e.stopPropagation(); DPV = !!el.closest('.dp'); return cotOpen(d.cot); }
  if (!COT || !el.closest('.cot')) return;
  const id = COT.id;
  if (d.tx) { CQ_RET = () => cotOpen(id); return; } /* el manejador general abre el movimiento; al guardar vuelve aquí */
  if (d.accsheet) return; /* lo abre cuadre.js */
  e.stopPropagation();
  if (d.cotm) { const M = cotMarcas(id); M[d.cotm] = M[d.cotm] === d.v ? '' : d.v; lsSet('cotejo.' + id, JSON.stringify(M)); return cotOpen(id); }
  if (d.cotadd !== undefined) { CQ_RET = () => cotOpen(id); txForm(null, 'gasto'); F.accountId = id; return drawForm(); }
  if (d.cotok !== undefined) { lsSet('cotejo.' + id, '');
    S.transactions.push({ id:uid(), type:'ajuste', amount:0, date:iso(new Date()), ts:Date.now(), accountId:id, note:'Cuadre de cuenta', src:'cuadre' });
    sortTx(S); save(); COT = null; closeSheet(); render(); toast('Deuda confirmada con el banco'); return dpVolver(); }
}, true);
