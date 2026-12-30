/* ---------- Por atender en el celular: la campana de Inicio y su bandeja ----------
   En Inicio solo ocupa una campana junto al saludo, con cuántas cosas esperan algo de ti; lo demás vive en su hoja.
   Reúne lo que antes salía como tarjetas sueltas (recibos, traslados, valores por confirmar, semanas, día de pago) y los
   puntos de Para hoy (hoyPuntos: presupuestos que se pasan, recibos, tarjeta, metas). Sin IA. Lo descartado se comparte con
   Para hoy y con los demás dispositivos (IAN.hoyOff). En computador sigue la tarjeta Por atender de tablero.js.
   La hoja es un cajón de carpetas apiladas, como Cuentas y Rubros: una por tipo de pendiente, con cuántos hay y un resumen;
   al tocarla se abre en su sitio (ui.aten, una a la vez). */
const ATEN_ICO = {
  aviso:SI('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>'), inbox:SI('<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h4l1.5 3h5L16 13h4"/>'),
  plan:SI('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'), bill:SI('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  card:SI('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h2"/>'), sem:SI('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),
  moves:SI('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), pend:SI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), meta:SI('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'),
  prox:SI('<path d="M4 12V9a3 3 0 0 1 3-3h13l-3-3M20 12v3a3 3 0 0 1-3 3H4l3 3"/>'),
};
/* las carpetas: k, nombre (t), resumen (sub), cuántos (n), si alguno urge (alerta) y su contenido (html) */
function atenderDatos(){
  try {
    const todos = hoyPuntos().filter(x => x.k !== 'moves' && x.k !== 'pend'), P = todos.filter(x => !IAN.hoyOff[x.k]); /* traslados y valores van con su propia tarjeta */
    const G = [], nombres = l => { const v = l.map(x => partirEmoji(x.n).name); return esc(v.slice(0, 2).join(', ') + (v.length > 2 ? ' y ' + (v.length - 2) + ' más' : '')); };
    const mete = (k, t, n, sub, html, alerta) => { if (html) G.push({ k, t, n, sub, html, alerta:!!alerta }); };
    const puntos = (k, t, es, urge) => { const l = P.filter(es).sort((a, b) => (b.t === 'alerta') - (a.t === 'alerta')), u = l.filter(x => x.t === 'alerta').length;
      if (l.length) mete(k, t, l.length, (u && urge ? plural(u, ...urge) + ' · ' : '') + nombres(l), '<div>' + l.map(atenderFila).join('') + '</div>', u); };
    /* un solo aviso a la vez: su título es lo que va en negrita y el resumen, lo que sigue */
    const banner = iaBanner() || diaPagoBanner() || interesesBanner() || cuadreReminder() || aiNudges();
    if (banner) { const [, t, sub] = banner.match(/<b>(.*?)<\/b>(.*?)<\/span>/) || [, 'Aviso', '']; mete('aviso', t.replace(/[.:]$/, ''), 1, sub.replace(/<[^>]*>/g, '').trim(), banner); }
    mete('inbox', 'Por revisar', (S.inbox || []).length, 'Llegaron desde tus atajos', inboxCard());
    puntos('plan', 'Presupuestos', x => x.rub, ['se pasó', 'se pasaron']);
    puntos('bill', 'Recibos', x => x.bill, ['vencido', 'vencidos']);
    puntos('card', 'Tarjeta de crédito', x => x.card);
    const D = semDatos(), u = D && D.W[D.W.length - 1], hoy = u && u.k === D.hoy && u.e === 'actual';
    if (!D || D.pend.length || hoy) mete('sem', D ? esc(D.c.nombre) : 'Pago semanal', D && D.pend.length || 1, !D ? '¿Llevo la cuenta de tus semanas?' : D.pend.length ? semPend(D.pend.length) : 'Hoy toca', semanasCard());
    const mv = pendingMoves(), pend = S.transactions.filter(t => t.pending && t.type !== 'transferencia').length;
    mete('moves', 'Por mover', mv.length, money(mv.reduce((a, t) => a + t.amount, 0)) + ' entre bolsillos', movesCard());
    mete('pend', 'Por confirmar', pend, 'Valores aproximados', pendingCard());
    puntos('meta', 'Metas', x => !x.rub && !x.bill && !x.card);
    const n = G.reduce((a, g) => a + g.n, 0);
    mete('prox', 'Próximos pagos', 0, 'Se registran solos', upcomingCard()); /* solo informa: no suma en la campana */
    return { G, n, off:todos.length - P.length };
  } catch (e) { console.warn('por atender', e); return { G:[], n:0, off:0 }; } /* si algo falla aquí, Inicio abre igual */
}
const CAMPANA = SI('<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>');
function atenderBoton(){
  const { n } = atenderDatos();
  return '<button type="button" class="hbtn campana" data-atender aria-label="Por atender: ' + (n ? plural(n, 'pendiente', 'pendientes') : 'nada pendiente') + '">' + CAMPANA + (n ? '<i class="qa-n">' + (n > 9 ? '9+' : n) + '</i>' : '') + '</button>';
}
function atenderFila(x){
  const acc = x.bill ? (x.url ? '<button class="pill solid" data-billgo="' + esc(x.bill) + '">Pagar ↗</button>' : '') + '<button class="pill' + (x.url ? '' : ' solid') + '" data-bill="' + esc(x.bill) + '">Ya lo pagué</button>'
    : x.rub ? '<button class="pill" data-pbud="' + esc(x.rub) + '">Ver gastos</button>'
    : x.btn ? '<button class="pill solid" ' + x.btn[0] + '="' + esc(x.btn[1]) + '">' + x.btn[2] + '</button>' : x.go ? '<button class="pill" data-go="' + x.go + '">Ver plan</button>' : '';
  return '<div class="ase-p"><span class="ase-i" style="color:var(--' + (x.t === 'alerta' ? 'neg' : 'warn') + ')">!</span><div class="ase-t"><span>' + x.txt + '</span><div class="ase-a">' + acc +
    '<button class="lnk2" data-hoyoff="' + esc(x.k) + '">Descartar</button></div></div></div>';
}
function atenderCarpeta(g, i){
  const on = ui.aten === g.k, cab = '<span class="fico" aria-hidden="true">' + ATEN_ICO[g.k] + '</span><span class="cta-n">' + g.t + (on ? '' : '<small>' + g.sub + '</small>') + '</span>' + (g.n ? '<b class="aten-c num' + (g.alerta ? ' urge' : '') + '">' + g.n + '</b>' : ''), at = ' data-aten="' + g.k + '" aria-expanded="' + on + '">';
  return on ? '<section class="folder afol on"><button type="button" class="cta-h"' + at + cab + CHEV + '</button><div class="afol-p">' + g.html + '</div></section>'
    : '<button type="button" class="folder cta afol k' + (i % 3 + 1) + '"' + at + cab + '</button>';
}
function atenderHoja(){
  const { G, n, off } = atenderDatos();
  return '<div class="sheet-h" id="atender"><b id="sheet-title">Por atender</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="aten">' +
    (n ? '' : '<div class="empty"><span>Todo al día: no hay nada pendiente.</span></div>') + (G.length ? '<div class="ctas-l">' + G.map(atenderCarpeta).join('') + '</div>' : '') +
    (off ? '<button type="button" class="lnk2" data-atvolver>' + plural(off, 'descartado', 'descartados') + ' · Volver a mostrar</button>' : '') + '</div>';
}
/* con la bandeja abierta, lo que resuelves o descartas sale de ella sin cerrarla (la llama render) */
const atenderAlDia = () => { if ($('#atender')) pintarHoja(atenderHoja(), $('#sheet').scrollTop); };
/* abre o guarda una carpeta: la tocada queda a la misma altura y lo que cambió crece o se recoge, como en Cuentas (animarCaja) */
function atenderAbrir(k){
  const cajas = () => new Map([...document.querySelectorAll('#sheet [data-aten]')].map(e => { const el = e.closest('.folder'), c = el.getBoundingClientRect(); return [e.dataset.aten, { el, y:c.top, h:c.height, on:e.getAttribute('aria-expanded') === 'true' }]; }));
  const antes = cajas(); ui.aten = ui.aten === k ? '' : k; atenderAlDia();
  const ya = cajas(), z = ya.get(k), t = antes.get(k); if (!z || !t) return;
  $('#sheet').scrollTop += z.y - Math.max(t.y, 90); /* si no hay a dónde bajar, la hoja se queda donde está */
  if (SIN_MOV.matches || !z.el.animate) return;
  for (const [q, c] of ya) { const v = antes.get(q); if (v && v.on !== c.on && c.y >= z.y - 1) animarCaja(c, v); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-atender],[data-aten],[data-atvolver],#sheet .aten [data-go]');
  if (!b) { /* tocar lo que no hace nada guarda la carpeta abierta, como en Cuentas */
    if (ui.aten && $('#atender') && e.target.closest('#sheet') && !e.target.closest('button, a, input, select, textarea, label, [role="button"], [data-tx]')) atenderAbrir(ui.aten);
    return; }
  if (b.dataset.go) return closeSheet(); /* va a otra sección: eventos.js hace el cambio */
  e.stopPropagation();
  if (b.dataset.aten) return atenderAbrir(b.dataset.aten);
  if (b.dataset.atvolver !== undefined) { hoyOffPoner({}); return render(); }
  const { G } = atenderDatos(); ui.aten = G.length === 1 ? G[0].k : ''; /* con un solo tipo, ya abierta */
  openSheet(atenderHoja());
}, true);
