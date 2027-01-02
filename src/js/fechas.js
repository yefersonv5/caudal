/* ---------- Fecha de pago de cada recibo, aprendida de los pagos anteriores ----------
   Yeferson paga cada recibo casi siempre el mismo día, así que la fecha del mes siguiente sale de ahí y no de un día fijo
   (1 ene 2027). No es un promedio simple:
   1. Los días se miran en círculo: el 29 y el 2 están a 3 días, no a 27.
   2. Lo reciente pesa más: cada 3 pagos hacia atrás, la mitad.
   3. Se busca el día del centro (mediana) y lo que se sale de lo normal no cuenta: un mes que pagó tarde no mueve la fecha.
   4. Con lo que queda se promedia.
   Comparado con sus 2026 falla 2,6 días en promedio; el promedio simple, 3,3. Si cambias el cálculo, vuelve a compararlo.
   Sin cambios de base: se calcula al vuelo y solo se guarda si él prefiere una fecha fija (settings.avisos.fechaFija). */
const MES_MEDIO = 30.4, FECHA_MIN = 3, FECHA_MAX = 12;
/* valor del centro de una lista [valor, peso]; también la usa intereses.js */
function medianaPeso(v){
  const l = v.slice().sort((a, b) => a[0] - b[0]), T = l.reduce((a, x) => a + x[1], 0); let c = 0;
  for (let i = 0; i < l.length; i++) { c += l[i][1]; if (Math.abs(c - T / 2) < 1e-9 && l[i + 1]) return (l[i][0] + l[i + 1][0]) / 2; if (c > T / 2) return l[i][0]; }
  return l.length ? l[l.length - 1][0] : 0;
}
/* fechas 'AAAA-MM-DD' de la más vieja a la más nueva → { dia (1 a 30,4), margen en días, fuera: las que no contaron } */
function diaUsual(fechas){
  const n = fechas.length; if (n < FECHA_MIN) return null;
  const dias = fechas.map(f => +f.slice(8)), w = dias.map((_, i) => Math.pow(.5, (n - 1 - i) / 3)), giro = 2 * Math.PI / MES_MEDIO;
  const x = dias.reduce((a, d, i) => a + w[i] * Math.cos(d * giro), 0), y = dias.reduce((a, d, i) => a + w[i] * Math.sin(d * giro), 0), c = Math.atan2(y, x) / giro;
  const dif = d => ((d - c + MES_MEDIO / 2) % MES_MEDIO + MES_MEDIO) % MES_MEDIO - MES_MEDIO / 2; /* a cuántos días del centro, por el lado más corto */
  const o = dias.map((d, i) => [dif(d), w[i]]), m = medianaPeso(o), mad = medianaPeso(o.map(([v, p]) => [Math.abs(v - m), p])), tope = Math.max(4, 3 * 1.4826 * mad);
  const ok = o.filter(([v]) => Math.abs(v - m) <= tope), P = ok.reduce((a, q) => a + q[1], 0), prom = ok.reduce((a, [v, p]) => a + v * p, 0) / P;
  const margen = Math.sqrt(ok.reduce((a, [v, p]) => a + p * (v - prom) ** 2, 0) / P);
  const dia = ((c + prom - .5) % MES_MEDIO + MES_MEDIO) % MES_MEDIO + .5;
  return { dia, margen, fuera:fechas.filter((_, i) => Math.abs(o[i][0] - m) > tope) };
}
/* fechas en que se ha pagado un recibo: los gastos de su categoría, también los de antes de crearlo. Varios en la misma
   semana son un solo pago. Si en esa categoría hay muchos más gastos que recibos, solo cuentan los que lo dejaron pagado */
function pagosDe(b){
  const junta = l => { const r = []; for (const t of l.sort((a, c) => a.date < c.date ? -1 : 1)) { const u = r[r.length - 1]; if (u && parseISO(t.date) - parseISO(u.date) < 8 * 864e5) { if (t.amount > u.amount) r[r.length - 1] = t; } else r.push(t); } return r; };
  const cy = Object.values(b.cycles || {}).filter(c => c.paid && c.paidOn), ids = new Set(cy.map(c => c.txId).filter(Boolean));
  let l = b.categoryId ? junta(S.transactions.filter(t => t.type === 'gasto' && !t.pending && t.categoryId === b.categoryId)) : [];
  if (l.length > 1) { const meses = (parseISO(l[l.length - 1].date) - parseISO(l[0].date)) / 864e5 / 30.4 / (+b.every || 1) + 1; if (l.length > meses * 1.5) l = junta(S.transactions.filter(t => ids.has(t.id))); }
  if (!l.length) l = junta(cy.map(c => ({ date:c.paidOn, amount:c.amount || 0 })));
  return l.map(t => t.date).slice(-FECHA_MAX);
}
const fechaFija = b => b._fija !== undefined ? b._fija : !!(avConf().fechaFija || {})[b.id];
/* se guarda mientras no cambien los movimientos (save() la borra) porque cada recibo se consulta varias veces por pantalla */
var FCACHE = null;
function fechaUsual(b){
  if (!FCACHE || FCACHE.tx !== S.transactions || FCACHE.n !== S.transactions.length) FCACHE = { tx:S.transactions, n:S.transactions.length, m:{} };
  const k = (b.id || 'nuevo') + '|' + (b.categoryId || '') + '|' + (b.every || 1); if (k in FCACHE.m) return FCACHE.m[k];
  const pagos = pagosDe(b), u = diaUsual(pagos); return FCACHE.m[k] = u && { ...u, pagos };
}
/* el día de pago del ciclo que vence en due: el día usual más cercano a ese vencimiento, corrido lo que él suele adelantarse o atrasarse */
function fechaDePago(b, due){
  if (fechaFija(b)) return null; const u = fechaUsual(b); if (!u) return null;
  const corr = Object.entries(b.cycles || {}).filter(([, c]) => c.paid && c.paidOn).map(([k, c]) => { const [y, m] = k.split('-').map(Number); return [(parseISO(c.paidOn) - dueIn(y, m - 1, b.dueDay)) / 864e5, 1]; });
  const meta = due.getTime() + (corr.length > 1 ? medianaPeso(corr) : 0) * 864e5, d = Math.max(1, Math.round(u.dia));
  const op = [-1, 0, 1].map(j => dueIn(due.getFullYear(), due.getMonth() + j, d)).sort((a, c) => Math.abs(a - meta) - Math.abs(c - meta));
  return { pay:op[0], margen:Math.min(5, Math.max(2, Math.ceil(u.margen))), ...{ pagos:u.pagos, fuera:u.fuera } };
}
/* en palabras: de dónde salió la fecha */
function fechaExplica(b){
  const u = fechaUsual(b); if (!u) return 'Con ' + FECHA_MIN + ' pagos registrados empiezo a calcular la fecha sola.';
  const f = l => l.map(x => diaMes(parseISO(x))).join(', ');
  return 'La calculo con tus últimos ' + u.pagos.length + ' pagos: los recientes pesan más y los que se salen de lo normal no cuentan. Los últimos fueron ' + f(u.pagos.slice(-4)) + '.' + (u.fuera.length ? ' No conté ' + f(u.fuera) + '.' : '');
}
