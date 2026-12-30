/* ---------- Por atender en el celular: la campana de Inicio y su bandeja ----------
   En Inicio solo ocupa una campana junto al saludo, con cuántas cosas esperan algo de ti; lo demás vive en su hoja.
   Reúne lo que antes salía como tarjetas sueltas (recibos, traslados, valores por confirmar, semanas, día de pago) y los
   puntos de Para hoy (hoyPuntos: presupuestos que se pasan, recibos, tarjeta, metas). Sin IA. Lo que quitas se comparte con
   Para hoy y con los demás dispositivos (IAN.hoyOff). En computador sigue la tarjeta Por atender de tablero.js.
   La hoja es un cajón de carpetas apiladas, como Cuentas y Rubros: una por tipo de pendiente, con cuántos hay y un resumen;
   al tocarla se abre en su sitio (ui.aten, una a la vez).
   Deslizar a la izquierda quita un aviso, o la carpeta con todos los suyos (atenderDesliza): solo sale de la vista, no paga,
   registra ni borra nada, y vuelve si llega algo nuevo. */
const ATEN_ICO = {
  aviso:SI('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>'), inbox:SI('<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h4l1.5 3h5L16 13h4"/>'),
  plan:SI('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'), bill:SI('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  card:SI('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h2"/>'), sem:SI('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),
  moves:SI('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), pend:SI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), meta:SI('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'),
  prox:SI('<path d="M4 12V9a3 3 0 0 1 3-3h13l-3-3M20 12v3a3 3 0 0 1-3 3H4l3 3"/>'),
};
/* las carpetas: k, nombre (t), resumen (sub), cuántos (n), si alguno urge (alerta), su contenido (html) y las llaves de sus avisos (q) */
function atenderDatos(){
  try {
    const todos = hoyPuntos().filter(x => x.k !== 'moves' && x.k !== 'pend'), P = todos.filter(x => !IAN.hoyOff[x.k]); /* traslados y valores van con su propia tarjeta */
    let ocultos = 0; const G = [], nombres = l => { const v = l.map(x => partirEmoji(x.n).name); return esc(v.slice(0, 2).join(', ') + (v.length > 2 ? ' y ' + (v.length - 2) + ' más' : '')); };
    /* si ya quitaste todo lo que tiene una carpeta, no sale; con algo nuevo adentro, vuelve completa */
    const mete = (k, t, n, sub, html, q, alerta) => { if (!html) return; if (q.every(x => IAN.hoyOff[x])) ocultos += q.length; else G.push({ k, t, n, sub, html, q, alerta:!!alerta }); };
    const ids = (pre, l) => l.map(x => pre + ':' + x.id);
    const puntos = (k, t, es, urge) => { const l = P.filter(es).sort((a, b) => (b.t === 'alerta') - (a.t === 'alerta')), u = l.filter(x => x.t === 'alerta').length;
      if (l.length) mete(k, t, l.length, (u && urge ? plural(u, ...urge) + ' · ' : '') + nombres(l), '<div>' + l.map(atenderFila).join('') + '</div>', l.map(x => x.k), u); };
    /* un solo aviso a la vez: su título es lo que va en negrita y el resumen, lo que sigue */
    for (const banner of [iaBanner(), diaPagoBanner(), interesesBanner(), cuadreReminder(), aiNudges()]) { if (!banner) continue;
      const [, t, sub] = banner.match(/<b>(.*?)<\/b>(.*?)<\/span>/) || [, 'Aviso', ''], n = G.length;
      mete('aviso', t.replace(/[.:]$/, ''), 1, sub.replace(/<[^>]*>/g, '').trim(), banner, ['av:' + avHash(t.replace(/\d/g, '')) + ':' + period(0).s]); if (G.length > n) break; }
    mete('inbox', 'Por revisar', (S.inbox || []).length, 'Llegaron desde tus atajos', inboxCard(), ids('in', S.inbox || []));
    puntos('plan', 'Presupuestos', x => x.rub, ['se pasó', 'se pasaron']);
    puntos('bill', 'Recibos', x => x.bill, ['vencido', 'vencidos']);
    puntos('card', 'Tarjeta de crédito', x => x.card);
    const D = semDatos(), u = D && D.W[D.W.length - 1], hoy = u && u.k === D.hoy && u.e === 'actual';
    if (!D || D.pend.length || hoy) mete('sem', D ? esc(D.c.nombre) : 'Pago semanal', D && D.pend.length || 1, !D ? '¿Llevo la cuenta de tus semanas?' : D.pend.length ? semPend(D.pend.length) : 'Hoy toca', semanasCard(), !D ? ['sem:propuesta'] : [...D.pend.map(w => 'sem:' + w.k), ...(hoy ? ['sem:' + u.k + ':hoy'] : [])]);
    const mv = pendingMoves(), pend = S.transactions.filter(t => t.pending && t.type !== 'transferencia'), px = upcomingCard();
    mete('moves', 'Por mover', mv.length, money(mv.reduce((a, t) => a + t.amount, 0)) + ' entre bolsillos', movesCard(), ids('mv', mv));
    mete('pend', 'Por confirmar', pend.length, 'Valores aproximados', pendingCard(), ids('pe', pend));
    puntos('meta', 'Metas', x => !x.rub && !x.bill && !x.card);
    const n = G.reduce((a, g) => a + g.n, 0);
    mete('prox', 'Próximos pagos', 0, 'Se registran solos', px, ['prox:' + avHash((px.match(/<b>.*?<\/b>/g) || []).join('')) + ':' + period(0).s]); /* solo informa: no suma en la campana */
    return { G, n, off:todos.length - P.length + ocultos };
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
  return '<div class="ase-p" data-quita="' + esc(x.k) + '"><span class="ase-i" style="color:var(--' + (x.t === 'alerta' ? 'neg' : 'warn') + ')">!</span><div class="ase-t"><span>' + x.txt + '</span><div class="ase-a">' + acc +
    '<button class="lnk2" data-hoyoff="' + esc(x.k) + '">' + quitarTxt(x.k) + '</button></div></div></div>';
}
function atenderCarpeta(g, i){
  const on = ui.aten === g.k, cab = '<span class="fico" aria-hidden="true">' + ATEN_ICO[g.k] + '</span><span class="cta-n">' + g.t + (on ? '' : '<small>' + g.sub + '</small>') + '</span>' + (g.n ? '<b class="aten-c num' + (g.alerta ? ' urge' : '') + '">' + g.n + '</b>' : ''), at = ' data-aten="' + g.k + '" aria-expanded="' + on + '">';
  return on ? '<section class="folder afol on"><button type="button" class="cta-h"' + at + cab + CHEV + '</button><div class="afol-p">' + g.html + '</div></section>'
    : '<button type="button" class="folder cta afol k' + (i % 3 + 1) + '"' + at + cab + '</button>';
}
function atenderHoja(){
  const { G, n, off } = atenderDatos();
  return '<div class="sheet-h" id="atender"><b id="sheet-title">Por atender</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="aten">' +
    (n ? '' : '<div class="empty"><span>' + (off ? 'Nada nuevo por ver.' : 'Todo al día: no hay nada pendiente.') + '</span></div>') + (G.length ? '<div class="ctas-l">' + G.map(atenderCarpeta).join('') + '</div>' : '') +
    (off ? '<button type="button" class="lnk2" data-atvolver>' + plural(off, 'aviso ya visto', 'avisos ya vistos') + ' · Volver a mostrar</button>' : '') + '</div>';
}
/* con la bandeja abierta, lo que resuelves o quitas sale de ella sin cerrarla (la llama render) */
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
/* deslizar a la izquierda, como en iOS: pasada la mitad (o con un gesto rápido) sale; si no, regresa a su sitio. La carpeta
   sale del cajón y deja ver, en su lugar, otra con la misma silueta; al irse, las de abajo suben y cierran el espacio. Un aviso
   se corre dentro de su papel. Una carpeta abierta se desliza desde su título, para no quitarla toda al deslizar uno de sus
   avisos. Solo responde a un gesto claramente de lado, para no estorbar al bajar por la hoja; mientras desliza, la hoja no se
   arrastra (detalles.js) */
(() => {
  const hoja = $('#sheet'), LISTO = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', SUAVE = 'cubic-bezier(.3,.7,.2,1)';
  let el = null, x0 = 0, y0 = 0, dx = 0, on = false, pista = [], fondo = null;
  const cual = t => { if (!$('#atender') || !t.closest) return null; const f = t.closest('[data-quita]'); if (f) return f; const b = t.closest('[data-aten]'); return b && b.closest('.folder'); };
  const clave = f => (f.matches('[data-aten]') ? f : f.querySelector('[data-aten]')).dataset.aten, carpetas = () => [...hoja.querySelectorAll('.aten .folder:not(.hueco)')];
  /* lo que queda debajo: la silueta de la carpeta o, para un aviso, su lugar en el papel */
  const hueco = (f, texto) => { const h = document.createElement('span'), c = f.matches('.folder'); h.setAttribute('aria-hidden', 'true');
    h.className = 'hueco' + (c ? ' folder cta' + (f.matches('.on') ? ' abierta' : '') : ''); h.style.height = f.offsetHeight + 'px'; if (texto) h.innerHTML = '<b>' + LISTO + texto + '</b>'; return h; };
  const mover = v => { el.style.transform = v ? 'translateX(' + v + 'px)' : ''; fondo.classList.toggle('ya', -v > el.offsetWidth * .4); };
  const quieto = () => { if (fondo) fondo.remove(); if (el) el.style.transform = el.style.transition = el.style.marginTop = ''; el = fondo = null; on = false; };
  hoja.addEventListener('touchstart', e => { if (on || el) quieto(); if (e.touches.length > 1 || $('.aten .hueco')) return; /* una termina de irse antes de mover otra */
    el = cual(e.target); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; pista = [[e.timeStamp, x0]]; }, { passive:true });
  hoja.addEventListener('touchmove', e => {
    if (!el) return; const t = e.touches[0], dy = t.clientY - y0; dx = t.clientX - x0;
    if (!on) {
      if (Math.abs(dy) > 6 && Math.abs(dy) * 1.3 >= Math.abs(dx) || dx > 8 || e.touches.length > 1) { el = null; return; }
      if (dx > -10) return;
      on = true; x0 -= 10; dx += 10; el.style.transition = 'none'; el.style.marginTop = getComputedStyle(el).marginTop; /* con el hueco delante, no cambia de lugar */
      fondo = hueco(el, el.dataset.quita ? quitarTxt(el.dataset.quita) : 'Quitar'); fondo.style.position = 'absolute'; fondo.style.top = el.offsetTop + 'px'; fondo.style.marginTop = 0; el.before(fondo);
    }
    e.preventDefault(); e.stopPropagation(); mover(Math.min(0, dx)); pista.push([e.timeStamp, t.clientX]); if (pista.length > 5) pista.shift();
  }, { passive:false, capture:true });
  /* quita los avisos y cierra su lugar: el hueco se recoge en altura y cada carpeta toma su nuevo gris sin saltos */
  const cerrar = (f, ks) => {
    const c = f.closest('.folder'), k = clave(c), i = carpetas().indexOf(c), tono = new Map(carpetas().map(n => [clave(n), n.className])), fila = f !== c ? [...f.parentNode.querySelectorAll('[data-quita]')].indexOf(f) : -1;
    const deCarpeta = hueco(c), deFila = fila < 0 ? null : hueco(f); if (deFila) deCarpeta.classList.remove('abierta'); /* al irse su último aviso, se cierra la misma carpeta naranja */
    fondo.remove(); el = fondo = null; quitarAvisos(ks);
    const F = carpetas(), sigue = F.find(n => clave(n) === k); if (SIN_MOV.matches || !F.length || !deCarpeta.animate) return;
    let h = deCarpeta, fin = 18; /* 18: lo que se monta una carpeta sobre otra */
    if (sigue && deFila) { const l = sigue.querySelectorAll('[data-quita]'); h = deFila; fin = 0; if (l[fila]) l[fila].before(h); else l[l.length - 1].after(h); }
    else if (sigue) return;
    else { if (F[i]) F[i].before(h); else { F[F.length - 1].after(h); fin = 2; } if (!i) h.style.marginTop = 0; } /* la última tiene 16 menos de relleno */
    for (const n of F) { const v = tono.get(clave(n)), ya = n.className; if (!v || v === ya || n.matches('.on')) continue; n.className = v; n.offsetWidth; n.classList.add('tono'); n.className = ya + ' tono'; setTimeout(() => n.classList.remove('tono'), 320); }
    h.animate([{ height:h.style.height, opacity:1 }, { opacity:1, offset:.6 }, { height:fin + 'px', opacity:fin === 18 ? 1 : 0 }], { duration:300, easing:SUAVE, fill:'forwards' }).onfinish = () => h.remove();
  };
  const fin = e => {
    if (!on) { el = null; return; }
    const a = pista[0], z = pista[pista.length - 1], v = a && z[0] > a[0] && e.timeStamp - z[0] < 90 ? (a[1] - z[1]) / (z[0] - a[0]) : 0; /* px por ms al soltar; si el dedo se quedó quieto, ninguna */
    const w = el.offsetWidth, sale = e.type === 'touchend' && (-dx > w * .4 || (-dx > 36 && v > .25)), f = el, ms = SIN_MOV.matches ? 0 : sale ? 200 : 280;
    on = false; if (!f.isConnected) return quieto(); /* se repintó a mitad del gesto */
    f.style.transition = ms ? 'transform ' + ms + 'ms ' + SUAVE : 'none'; mover(sale ? -w - 40 : 0);
    setTimeout(() => { if (el !== f || on) return; if (sale && f.isConnected) cerrar(f, f.dataset.quita ? [f.dataset.quita] : (atenderDatos().G.find(g => g.k === clave(f)) || { q:[] }).q); else quieto(); }, ms);
  };
  hoja.addEventListener('touchend', fin, { passive:true }); hoja.addEventListener('touchcancel', fin, { passive:true });
})();
