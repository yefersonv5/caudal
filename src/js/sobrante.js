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
