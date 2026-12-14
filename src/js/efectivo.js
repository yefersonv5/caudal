/* ---------- Efectivo del día: anotar en un toque lo que se paga en efectivo ----------
   El efectivo no deja rastro en el banco, así que es lo que más se olvida. Esta hoja junta:
     1. Botones con los gastos en efectivo que se repiten (sacados del historial, sin IA): un toque los anota hoy.
     2. Lo que ya se anotó hoy en efectivo, para no repetir.
     3. Si una cuenta de efectivo lleva una semana o más sin contarse, el botón para contarla (abre el cuadre).
   Se abre desde el aviso del repaso del día (el service worker manda ?abrir=efectivo o un mensaje) y desde el
   cuadre de una cuenta de efectivo, donde los mismos botones ayudan a explicar la plata que falta. */
let EF = false; /* la hoja de efectivo está abierta */

/* gastos en efectivo que se repiten en los últimos 4 meses: misma nota y categoría, dos veces o más.
   El valor es el que más se repite (si empatan, el más reciente). Con id solo los de esa cuenta. */
function gastosEfectivo(id){
  const since = iso(new Date(Date.now() - 120 * 864e5)), g = {};
  for (const t of S.transactions) {
    if (t.type !== 'gasto' || t.date < since || !t.note || !t.categoryId || t.grp || t.src === 'cuadre' || !esEfectivo(t.accountId) || (id && t.accountId !== id)) continue;
    const k = normP(t.note) + '|' + t.categoryId, e = g[k] = g[k] || { n:0, vals:{}, last:t };
    e.n++; e.vals[t.amount] = (e.vals[t.amount] || 0) + 1;
    if (t.date > e.last.date || (t.date === e.last.date && (t.ts || 0) > (e.last.ts || 0))) e.last = t;
  }
  return Object.values(g).filter(e => e.n >= 2).sort((a, b) => b.n - a.n || b.last.date.localeCompare(a.last.date)).slice(0, 8).map(e => {
    const top = Math.max(...Object.values(e.vals)), amount = e.vals[e.last.amount] === top ? e.last.amount : +Object.keys(e.vals).find(v => e.vals[v] === top);
    return { note:e.last.note, categoryId:e.last.categoryId, accountId:e.last.accountId, amount };
  });
}
/* botones de un toque; en data va el índice dentro de la lista que se pintó */
let EF_LISTA = [];
function efChips(lista){
  EF_LISTA = lista;
  return '<div class="pills" style="flex-wrap:wrap">' + lista.map((x, i) => { const c = cat(x.categoryId);
    return '<button class="pill" type="button" data-efadd="' + i + '">' + esc(((c && c.emoji) ? c.emoji + ' ' : '') + x.note) + ' ' + money(x.amount) + '</button>'; }).join('') + '</div>';
}
function efAnotar(x){
  S.transactions.push({ id:uid(), type:'gasto', amount:x.amount, date:iso(new Date()), ts:Date.now(), accountId:x.accountId, categoryId:x.categoryId, note:x.note, src:'efectivo' });
  sortTx(S); save(); render();
  toast('Anotado: ' + x.note + ' ' + money(x.amount));
}

/* cuentas de efectivo visibles y la que más se usa para gastar (para "Otro gasto en efectivo") */
const efCuentas = () => S.accounts.filter(a => !a.hidden && esEfectivo(a.id));
function efPrincipal(){
  const n = {}; for (const t of S.transactions.slice(0, 300)) if (t.type === 'gasto' && esEfectivo(t.accountId)) n[t.accountId] = (n[t.accountId] || 0) + 1;
  const c = efCuentas(); return (c.slice().sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0))[0] || {}).id;
}

function efectivoOpen(){
  if (!efCuentas().length) return toast('No tienes cuentas de efectivo');
  EF = true;
  const hoy = iso(new Date()), B = balances();
  const deHoy = S.transactions.filter(t => t.type === 'gasto' && t.date === hoy && esEfectivo(t.accountId));
  const lista = gastosEfectivo();
  let h = '<div class="sheet-h"><b id="sheet-title">Efectivo de hoy</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form ef">';
  h += '<p class="insight" style="margin:0">¿Pagaste algo en efectivo hoy? Toca lo que fue y queda anotado.</p>';
  if (lista.length) h += efChips(lista);
  h += '<button class="btn accent block" type="button" data-efotro>Otro gasto en efectivo</button>';
  if (deHoy.length) h += '<section class="card" style="padding:12px 16px"><div class="card-h"><h2 style="font-size:15px">Anotado hoy en efectivo</h2><span class="aside">' + money(deHoy.reduce((a, t) => a + t.amount, 0)) + '</span></div>' + deHoy.map(txRow).join('') + '</section>';
  /* contar la billetera una vez por semana: lo que se olvidó sale como diferencia */
  const porContar = efCuentas().filter(a => (B[a.id] || 0) !== 0 && (!lastCuadre(a.id) || daysAgo(lastCuadre(a.id).date) >= 7));
  for (const a of porContar) { const l = lastCuadre(a.id);
    h += '<section class="card" style="padding:16px"><b>Cuenta ' + esc(accShort(a.id)) + '</b><p class="insight" style="margin:4px 0 10px">' +
      (l ? 'Hace ' + daysAgo(l.date) + ' días' : 'Nunca') + ' la contaste. Caudal dice que tiene ' + money(B[a.id] || 0) + '; si falta plata, aquí mismo la explicas.</p>' +
      '<button class="btn block" type="button" data-efcontar="' + esc(a.id) + '">Contar ' + esc(accShort(a.id)) + '</button></section>'; }
  h += '<button class="btn ghost block" type="button" data-close>No gasté efectivo</button></div>';
  pintarHoja(h);
}

/* abrir desde el aviso: espera a que la app tenga los datos (sin clave pendiente no hace falta esperar nada más) */
function efDesdeAviso(intentos){
  intentos = intentos || 0;
  if ((S.cargando || S.demo || !S.transactions.length) && intentos < 20) return setTimeout(() => efDesdeAviso(intentos + 1), 500);
  if (!S.cargando && !S.demo) efectivoOpen();
}
try {
  const q = new URLSearchParams(location.search);
  if (q.get('abrir') === 'efectivo') { history.replaceState(null, '', location.pathname); setTimeout(efDesdeAviso, 400); }
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.abrir === 'efectivo') efDesdeAviso(); });
} catch (_) {}

document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  const d = el.dataset;
  if (d.efadd !== undefined && el.closest('.ef, .cq')) {
    e.stopPropagation(); const x = EF_LISTA[+d.efadd]; if (!x) return;
    efAnotar(x);
    if (el.closest('.cq') && CQ) return accSheet(CQ.id, CQ.real); /* en el cuadre, la diferencia se recalcula con lo anotado */
    return efectivoOpen();
  }
  if (!EF || !el.closest('.ef')) return;
  if (d.efotro !== undefined) { e.stopPropagation(); EF = false; txForm(null, 'gasto'); F.accountId = efPrincipal() || F.accountId; return drawForm(); }
  if (d.efcontar) { e.stopPropagation(); EF = false; return accSheet(d.efcontar, null); }
  if (d.close !== undefined) EF = false;
}, true);
