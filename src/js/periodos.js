/* Periodos: el mes de Caudal empieza el día elegido o cuando llega el sueldo. */
/*
   Modo "fijo": del día startDay al día anterior del mes siguiente.
   Modo "sueldo": cada periodo empieza el día en que registras el sueldo. Para no partir el mes por error:
   solo cuenta la categoría de sueldo (no sus subcategorías), montos de al menos 40% del sueldo típico y
   con 24 días o más desde el anterior. Si un mes no se registró, se asume un mes después del anterior.
   Mientras no llegue el sueldo nuevo, el periodo actual sigue abierto y se planea hasta la víspera del día más
   tardío en que puede llegar (S.settings.payLast, por defecto el 30).
   Día de pago adelantado: si el pago llega antes (o llega otro ingreso con el que se quiere cerrar el mes), el día de
   pago se adelanta a mano y esa fecha empieza periodo aunque no hayan pasado 24 días. Se guarda en
   S.settings.cierres[fecha].adelanto = id del ingreso (así se sincroniza sin cambiar la base); si ese ingreso se borra
   o cambia de fecha, el adelanto deja de contar. */
const PAY_LAST = 30;
/* categorías que Caudal usa por dentro (sueldo, intereses, 4x1000, servicios): manda la que él elija en Ajustes › Categorías
   (S.settings.avisos.usa = { sueldo:id, ... }, sin cambios de base); si no ha elegido, se reconoce por el nombre */
const catUsada = (k, porNombre) => { const id = (avConf().usa || {})[k]; return (id && S.categories.find(c => c.id === id)) || porNombre() || null; };
const salaryCat = () => catUsada('sueldo', () => S.categories.find(c => c.type === 'ingreso' && !c.parentId && /salari|sueldo|n[oó]mina/i.test(c.name)));
const addMonth = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth() + n, d.getDate()); if (x.getDate() !== d.getDate()) x.setDate(0); return x; };
const fixedStart = d => { const sd = S.settings.startDay || 1; return d.getDate() >= sd ? new Date(d.getFullYear(), d.getMonth(), sd) : new Date(d.getFullYear(), d.getMonth() - 1, sd); };
var PCACHE = null;
/* fechas con día de pago adelantado cuyo ingreso sigue existiendo en esa fecha */
function adelantos(){
  const c = S.settings.cierres || {};
  return Object.keys(c).filter(d => c[d] && c[d].adelanto && S.transactions.some(t => t.id === c[d].adelanto && t.type === 'ingreso' && t.date === d));
}
function salaryAnchors(){
  const sc = salaryCat(), forz = new Set(adelantos());
  const tx = sc ? S.transactions.filter(t => t.type === 'ingreso' && t.categoryId === sc.id && !t.pending && t.amount > 0) : [];
  if (!tx.length && !forz.size) return [];
  const am = tx.map(t => t.amount).sort((a, b) => a - b), med = am[Math.floor(am.length / 2)] || 0;
  const ds = [...new Set(tx.filter(t => t.amount >= med * 0.4).map(t => t.date).concat([...forz]))].sort(), out = [];
  for (const d of ds) {
    const prev = out[out.length - 1];
    if (prev) { if (!forz.has(d) && Math.round((parseISO(d) - parseISO(prev)) / 864e5) < 24) continue;
      let f = addMonth(parseISO(prev), 1); while (Math.round((parseISO(d) - f) / 864e5) > 15) { out.push(iso(f)); f = addMonth(f, 1); } }
    out.push(d);
  }
  return out;
}
/* inicios de periodo (ISO) desde el primer sueldo hasta el periodo actual; null en modo día fijo */
function periodStarts(){
  const today = iso(new Date()), key = (S.settings.periodMode || '') + '|' + ((salaryCat() || {}).id || '') + '|' + today + '|' + S.transactions.length + '|' + adelantos().join();
  if (PCACHE && PCACHE.key === key && PCACHE.tx === S.transactions) return PCACHE.v;
  let v = null;
  if (S.settings.periodMode === 'sueldo') {
    const a = salaryAnchors().filter(d => d <= today);
    if (a.length) { v = a;
      /* si el sueldo lleva más de 45 días sin registrarse, se parte por mes */
      let f = addMonth(parseISO(v[v.length - 1]), 1); while (Math.round((parseISO(today) - f) / 864e5) > 15) { v.push(iso(f)); f = addMonth(f, 1); } }
  }
  PCACHE = { key, tx:S.transactions, v }; return v;
}
function mkP(start, end){ start.setHours(0, 0, 0, 0); end.setHours(0, 0, 0, 0); return { start, end, s: iso(start), e: iso(end) }; }
const dayBefore = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
function periodAt(st, i){
  const L = st.length - 1;
  if (i < 0) { const s0 = parseISO(st[0]); return mkP(addMonth(s0, i), dayBefore(addMonth(s0, i + 1))); }
  if (i < L) return mkP(parseISO(st[i]), dayBefore(parseISO(st[i + 1])));
  const last = parseISO(st[L]), t = parseISO(iso(new Date()));
  const nx = addMonth(last, 1), dl = new Date(nx.getFullYear(), nx.getMonth() + 1, 0).getDate();
  const tarde = new Date(nx.getFullYear(), nx.getMonth(), Math.min(S.settings.payLast || PAY_LAST, dl)); /* día más tardío del sueldo */
  let end = dayBefore(tarde > nx ? tarde : nx); if (end < t) end = t; /* sigue abierto hasta que llegue el sueldo */
  if (i === L) return mkP(last, end);
  const base = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
  return mkP(addMonth(base, i - L - 1), dayBefore(addMonth(base, i - L)));
}
function period(offset){
  const st = periodStarts();
  if (st) return periodAt(st, st.length - 1 + offset);
  const sd = S.settings.startDay || 1, f = fixedStart(new Date()), s2 = new Date(f.getFullYear(), f.getMonth() + offset, sd);
  return mkP(s2, new Date(s2.getFullYear(), s2.getMonth() + 1, sd - 1));
}
const fmtShort = d => d.getDate() + ' ' + MES[d.getMonth()];
const pLabel = p => (S.settings.startDay === 1 && S.settings.periodMode !== 'sueldo' ? MES[p.start.getMonth()] + ' ' + p.start.getFullYear() : fmtShort(p.start) + ' – ' + fmtShort(p.end));
const inP = (t, p) => t.date >= p.s && t.date <= p.e;
/* los periodos desde el primer movimiento hasta el actual (o el que se está mirando), del más nuevo al más viejo */
function periodosLista(){
  const ini = S.transactions.reduce((m, t) => t.date < m ? t.date : m, iso(new Date())), out = [];
  for (let o = Math.max(0, ui.offset); o > -240; o--) { const p = period(o); out.push({ o, p }); if (p.s <= ini && o <= Math.min(0, ui.offset)) break; }
  return out;
}
