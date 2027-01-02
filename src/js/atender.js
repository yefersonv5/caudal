/* ---------- Por atender en el celular: la campana de Inicio y su bandeja ----------
   En Inicio solo ocupa una campana junto al saludo, con cuántas cosas esperan algo de ti; lo demás vive en su hoja.
   Reúne lo que antes salía como tarjetas sueltas (recibos, traslados, valores por confirmar, semanas, día de pago) y los
   puntos de Para hoy (hoyPuntos: presupuestos que se pasan, recibos, tarjeta, metas). Sin IA. Lo que quitas se comparte con
   Para hoy y con los demás dispositivos (IAN.hoyOff). En computador sigue la tarjeta Por atender de tablero.js.
   La hoja es un cajón de carpetas apiladas, como Cuentas y Rubros: cada aviso es una carpeta, sin nada que abrir adentro.
   Como en iOS, deslizarla a la izquierda la quita (solo sale de la vista: no paga, registra ni borra nada, y vuelve si pasa algo
   nuevo) y deslizarla a la derecha, o tocarla, lleva a donde se resuelve. */
const ATEN_ICO = {
  recap:SI('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  aviso:SI('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>'), inbox:SI('<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h4l1.5 3h5L16 13h4"/>'),
  plan:SI('<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'), bill:SI('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
  card:SI('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h2"/>'), sem:SI('<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>'),
  moves:SI('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'), pend:SI('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'), meta:SI('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'),
  prox:SI('<path d="M4 12V9a3 3 0 0 1 3-3h13l-3-3M20 12v3a3 3 0 0 1-3 3H4l3 3"/>'),
  deuda:SI('<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4a6 6 0 0 1 3 5.6"/>'), /* solo en computador: en el celular las deudas tienen su tarjeta */
};
/* las carpetas: tipo (k), ícono (ico), nombre (t), resumen (sub), cifra (val), llaves de lo que quita (q), a dónde lleva (ir: el
   mismo atributo que usa ese botón en el resto de la app), con qué palabra (verbo) y si urge (alerta) */
function atenderDatos(){
  try {
    const G = [], V = []; /* V: los que ya quitaste y siguen vigentes */ const limpio = h => h.replace(/<[^>]*>/g, '').trim();
    const mete = o => { (o.q.every(x => IAN.hoyOff[x]) ? V : G).push(o); };
    for (const b of [iaBanner(), diaPagoBanner(), interesesBanner(), aiNudges()]) { if (!b) continue;
      const [, t, sub] = b.match(/<b>(.*?)<\/b>(.*?)<\/span>/) || [, 'Aviso', ''], ir = b.match(/data-(dpopen|dpsueldo|cierre|foto|cqhub|go="[^"]*" data-sec="[^"]*")(?=>)/);
      /* los que ofrecen "Aún no" vuelven mañana; los demás, si cambia lo que dicen o en otro periodo. Adelantar el día de pago pide confirmar */
      mete({ k:'aviso', t:t.replace(/[.:]$/, ''), sub:limpio(sub), verbo:'Abrir', ir:ir ? 'data-' + ir[1] : /data-dpad=/.test(b) ? 'data-dpadelantar' : 'data-atver="intereses"',
        q:['av:' + avHash(t.replace(/\d/g, '')) + ':' + (/luego|fotoskip/.test(b) ? iso(new Date()) : period(0).s)] }); }
    { const y = recapNuevo(); if (y) mete({ k:'recap', t:'Tu ' + y + ' en Caudal', sub:'Tu año ya está listo', verbo:'Ver', ir:'data-recap="' + y + '"', q:['recap:' + y] }); }
    for (const { id, item:x } of S.inbox || []) mete({ k:'inbox', t:esc(x.note || 'Movimiento'), sub:'Por revisar · llegó de tus atajos', val:x.amount ? money(x.amount) : '', verbo:'Revisar', ir:'data-inbox', q:['in:' + id] });
    for (const x of hoyPuntos()) { if (!x.sub) continue; /* traslados y valores van uno por uno, abajo */
      const k = x.k.split(':')[0], n = partirEmoji(x.n), c = x.cat && cat(x.cat), em = k === 'plan' ? n.emoji : (c && c.emoji) || '•';
      mete({ k, t:esc(k === 'meta' ? x.n : n.name), ico:em === '•' ? '' : em, sub:esc(x.sub), val:x.val, alerta:x.t === 'alerta', q:[x.k],
        ...(k === 'plan' ? { verbo:'Ver gastos', ir:'data-pbud="' + esc(x.rub) + '"' } : k === 'bill' ? { verbo:'Ver recibo', ir:'data-bill="' + esc(x.bill) + '"' }
          : k === 'card' ? { verbo:'Pagar', ir:'data-cardpay="' + esc(x.card) + '"' } : { verbo:'Ver meta', ir:'data-atver="' + esc(x.k) + '"' }) }); }
    const D = semDatos(), u = D && D.W[D.W.length - 1], hoy = u && u.k === D.hoy && u.e === 'actual';
    if (D ? D.pend.length || hoy : semanasCard()) { const w = D && [...D.pend, ...(hoy ? [u] : [])];
      mete({ k:'sem', t:D ? esc(D.c.nombre) : 'Pago semanal', sub:!D ? '¿Llevo la cuenta de tus semanas?' : D.pend.length ? semPend(D.pend.length) : 'Hoy toca la semana ' + semTxt(u.k), val:D && D.monto ? '≈ ' + money(w.length * D.monto) : '',
        verbo:!D ? 'Activar' : w.length > 1 ? 'Ver semanas' : 'Ver semana', ir:!D ? 'data-semcfg' : w.length > 1 ? 'data-semver' : 'data-sem="' + w[0].k + '"', q:!D ? ['sem:propuesta'] : w.map(x => 'sem:' + x.k + (x === u && hoy ? ':hoy' : '')) }); }
    for (const t of pendingMoves()) mete({ k:'moves', t:'De ' + esc(accShort(t.accountId)) + ' a ' + esc(accShort(t.toAccountId)), sub:'Por mover · ' + esc((t.note || '').replace(/^Para la tarjeta: /, '') || fmtShort(parseISO(t.date))), val:money(t.amount), verbo:'Mover', ir:'data-atver="' + esc(t.id) + '"', q:['mv:' + t.id] });
    for (const t of S.transactions) if (t.pending && t.type !== 'transferencia') mete({ k:'pend', t:esc(t.note || (cat(t.categoryId) || {}).name || 'Movimiento'), sub:'Valor por confirmar', val:'≈ ' + money(t.amount), verbo:'Confirmar', ir:'data-txedit="' + esc(t.id) + '"', q:['pe:' + t.id] });
    G.sort((a, b) => !!b.alerta - !!a.alerta); const n = G.length, px = (upcomingCard().match(/<b>.*?<\/b>/g) || []).map(limpio); /* lo urgente, arriba */
    if (px.length) mete({ k:'prox', t:'Próximos pagos', sub:px.join(', ') + ' · se registra' + (px.length > 1 ? 'n solos' : ' solo'), verbo:'Ver', ir:'data-atver="prox"', q:['prox:' + avHash(px.join()) + ':' + period(0).s] }); /* solo informa: no suma en la campana */
    return { G, V, n };
  } catch (e) { console.warn('por atender', e); return { G:[], V:[], n:0 }; } /* si algo falla aquí, Inicio abre igual */
}
const CAMPANA = SI('<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>');
function atenderBoton({ n } = atenderDatos()){
  return '<button type="button" class="hbtn campana" data-atender aria-label="Por atender: ' + (n ? plural(n, 'pendiente', 'pendientes') : 'nada pendiente') + '">' + CAMPANA + (n ? '<i class="qa-n">' + (n > 9 ? '9+' : n) + '</i>' : '') + '</button>';
}
/* cada carpeta conserva su gris mientras la bandeja está abierta; al quitar una, solo cambia la que quedaría pegada a otra igual */
let ATEN_K = new Map();
const atenderTonos = G => G.forEach((g, i) => { const de = j => G[j] && ATEN_K.get(G[j].q[0]), a = de(i - 1), t = de(i); if (!t || t === a) { const r = (a || 0) % 3 + 1; ATEN_K.set(g.q[0], r === de(i + 1) ? 6 - r - (a || r % 3 + 1) : r); } });
const atenderCarpeta = g => '<button type="button" class="folder cta afol k' + ATEN_K.get(g.q[0]) + '" ' + g.ir + ' data-quita="' + esc(g.q[0]) + '" aria-keyshortcuts="Delete"><span class="fico' + (g.alerta ? ' urge' : '') + '" aria-hidden="true">' + (g.ico ? esc(g.ico) : ATEN_ICO[g.k]) + '</span>' +
  '<span class="cta-n">' + g.t + '<small>' + g.sub + '</small></span>' + (g.val ? '<b class="num">' + g.val + '</b>' : '') + '</button>';
let ATEN = { G:[], V:[], n:0 }; /* lo que muestra la bandeja */
function atenderHoja(){
  const { G, V, n } = ATEN = atenderDatos(), off = V.length; atenderTonos(G);
  return '<div class="sheet-h" id="atender"><b id="sheet-title">Por atender</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="aten">' +
    (n ? '' : '<div class="empty"><span>' + (off ? 'Nada nuevo por ver.' : 'Todo al día: no hay nada pendiente.') + '</span></div>') + (G.length ? '<div class="ctas-l">' + G.map(atenderCarpeta).join('') + '</div>' : '') +
    (off ? '<button type="button" class="lnk2" data-atvistos>' + plural(off, 'aviso ya visto', 'avisos ya vistos') + ' · Ver</button>' : '') + '</div>';
}
/* los que ya quitaste, para recuperar solo el que quieras: tocarlo o deslizarlo a la derecha lo devuelve a la bandeja */
function atenderVistos(){
  const { V } = ATEN = atenderDatos(); atenderTonos(V);
  return '<div class="sheet-h" id="atvistos"><b id="sheet-title">Ya vistos</b><button class="x" data-close aria-label="Volver a los avisos">✕</button></div><div class="aten"><p class="note" style="padding:0">Toca uno o deslízalo a la derecha para recuperarlo. Aquí salen mientras sigan vigentes.</p>' +
    '<div class="ctas-l">' + V.map(g => atenderCarpeta({ ...g, ir:'data-recupera' })).join('') + '</div>' + (V.length > 1 ? '<button type="button" class="lnk2" data-atvolver>Recuperar todos</button>' : '') + '</div>';
}
/* los devuelve a la bandeja; en la lista, lo que se recuperó sale sin cerrarla */
function recuperarAvisos(ks){
  const off = { ...IAN.hoyOff }; for (const k of ks) delete off[k];
  hoyOffPoner(off); atenderAlDia(true); toast('De vuelta en tus avisos'); if (!ATEN.V.length) closeSheet();
}
/* con la bandeja abierta, lo que resuelves o quitas sale de ella sin cerrarla (la llama render) */
const atenderAlDia = campana => { const v = $('#atvistos'); if (!v && !$('#atender')) return; pintarHoja(v ? atenderVistos() : atenderHoja(), $('#sheet').scrollTop);
  const c = campana && $('.campana'); if (c) c.outerHTML = atenderBoton(ATEN); }; /* al quitar un aviso, de Inicio solo cambia la campana: repintarlo todo frenaba el gesto */
/* Regresar: lo que se abre desde un aviso queda encima de la bandeja. Al cerrarlo o resolverlo baja y ella sigue detrás, en el punto
   donde estaba, con lo que falta. ATEN_VUELVE: dónde iba; se borra al cerrar la bandeja o al irse a otra sección */
let ATEN_VUELVE = null, ATEN_REG = false;
function atenderRegresa(v, y){
  const sh = $('#sheet'); sh.className = 'sheet on'; pintarHoja(atenderHoja(), v.sc);
  ATEN_REG = true; setTimeout(() => { ATEN_REG = false; });
  const d = y - sh.getBoundingClientRect().top; if (d > 2) resorte(sh, d, 0); /* si es más alta que lo que se cierra, crece desde ahí */
}
/* lo que no tiene una hoja propia: un traslado por mover, una meta o los próximos pagos */
function atenderVer(k){
  const t = S.transactions.find(x => x.id === k), cab = n => '<div class="sheet-h" id="atver"><b id="sheet-title">' + n + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">';
  if (k === 'prox') return openSheet(cab('Próximos pagos') + upcomingCard() + '</div>');
  const m = k.startsWith('meta:') && metasList().find(m => k.startsWith('meta:' + m.name + ':'));
  if (m) { const x = metaState(m); return openSheet(cab(esc(m.name)) + '<section class="card glow"><span class="label">Te faltan</span><div class="tile-v num">' + money(x.falta) + '</div><span class="tile-s">Llevas ' + money(x.saldo) + ' de ' + money(m.monto) + '</span></section>' +
    '<div class="datos">' + [['Necesitas por mes', x.porMes], ['Vienes aportando', x.aporte]].map(([n, v]) => '<div class="dato"><span>' + n + '</span><b class="num">' + money(v) + '</b></div>').join('') + '</div><button class="btn block" type="button" data-metaed="' + esc(m.id) + '">Editar meta</button></div>'); }
  if (!t) return intOpen();
  openSheet(cab('Por mover') + '<section class="card glow"><span class="label">De ' + esc(accShort(t.accountId)) + ' a ' + esc(accShort(t.toAccountId)) + '</span><div class="tile-v num">' + money(t.amount) + '</div><span class="tile-s">' + esc((t.note || '').replace(/^Para la tarjeta: /, '')) + ' · ' + fmtShort(parseISO(t.date)) + '</span></section>' +
    '<p class="note" style="padding:0">Haz el traslado en el banco y toca Listo. Si no aplica, Omitir lo quita sin mover plata.</p>' +
    '<div class="two"><button class="btn" type="button" data-movedone="' + esc(k) + '">Listo</button><button class="btn ghost" type="button" data-movomit="' + esc(k) + '">Omitir</button></div></div>');
}
/* en window: va antes que quien abre cada cosa, que cambia la hoja y dejaría la carpeta suelta */
window.addEventListener('click', e => {
  const b = e.target.closest('[data-atender],[data-atver],[data-atvistos],[data-atvolver],#sheet .aten [data-quita]');
  if (!b) { if ($('#atver') && e.target.closest('[data-movedone],[data-movomit]')) setTimeout(closeSheet); return; }
  const d = b.dataset;
  if (d.recupera !== undefined) { e.stopPropagation(); return atenderSaca(b); }
  if (d.atvistos !== undefined) { e.stopPropagation(); ATEN_VUELVE = { sc:$('#sheet').scrollTop }; return openSheet(atenderVistos()); }
  if (d.atvolver !== undefined) { e.stopPropagation(); hoyOffPoner({}); return closeSheet(); }
  if (d.quita) { const sc = $('#sheet').scrollTop; setTimeout(() => { if (!$('#sheet').hidden && !$('#atender')) ATEN_VUELVE = { sc }; }); }
  if (d.quita && avisoInforma(d.quita)) setTimeout(() => quitarAvisos([d.quita], true)); /* entrar a un aviso que solo informa ya es haberlo visto */
  if (d.go) return closeSheet(); /* va a otra sección: eventos.js hace el cambio */
  if (d.quita && !d.atver) return; /* lo abre quien maneja ese botón en el resto de la app */
  e.stopPropagation();
  if (d.atver) return atenderVer(d.atver);
  ATEN_K = new Map();
  openSheet(atenderHoja());
}, true);
/* deslizar, como en iOS: pasada la mitad (o con un gesto rápido) sale; si no, regresa a su sitio. La carpeta sale del cajón y deja
   ver, en su lugar, otra con la misma silueta: a la derecha, en naranja, para entrar; a la izquierda, el puesto vacío, y al irse las
   de abajo suben y lo cierran. Solo responde a un gesto claramente de lado, para no estorbar al bajar por la hoja; mientras desliza,
   la hoja no se arrastra (detalles.js) */
let atenderSaca = () => {}; /* recupera una carpeta tocada, con la misma salida que al deslizarla */
(() => {
  const hoja = $('#sheet'), trazo = d => '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  let el = null, x0 = 0, y0 = 0, dx = 0, on = false, pista = [], fondo = null, lado = 0, vuelta = null, termina = null;
  const carpetas = () => [...hoja.querySelectorAll('.aten [data-quita]')], vistos = () => !!$('#atvistos'), dato = f => ATEN[vistos() ? 'V' : 'G'].find(g => g.q[0] === f.dataset.quita), alto = n => n.getBoundingClientRect().top;
  const poner = s => { if (s === lado) return; lado = s; fondo.className = 'hueco folder cta' + (s > 0 ? ' entra' : '');
    fondo.innerHTML = '<b>' + (s > 0 ? esc(vistos() ? 'Recuperar' : (dato(el) || {}).verbo || 'Abrir') + trazo('M5 12h14M13 6l6 6-6 6') : trazo('M5 12.5l4.5 4.5L19 7.5') + quitarTxt(el.dataset.quita)) + '</b>'; };
  const mover = v => { el.style.transform = 'translateX(' + v + 'px)'; if (v) poner(Math.sign(v)); fondo.classList.toggle('ya', Math.abs(v) > el.offsetWidth * .4); };
  const quieto = () => { if (vuelta) { vuelta.onfinish = null; vuelta.cancel(); vuelta = null; } if (fondo) fondo.remove(); if (el) { el.classList.remove('mueve'); el.style.transform = el.style.marginTop = ''; } el = fondo = null; on = false; lado = 0; };
  hoja.addEventListener('touchstart', e => { if (termina) termina(); if (on || el) quieto(); if (e.touches.length > 1) return; /* no hay que esperar a que una termine de irse para mover otra */
    el = e.target.closest('.aten [data-quita]'); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; pista = [[e.timeStamp, x0]]; }, { passive:true });
  hoja.addEventListener('touchmove', e => {
    if (!el) return; const t = e.touches[0], dy = t.clientY - y0; dx = t.clientX - x0;
    if (!on) {
      if (Math.abs(dy) > 6 && Math.abs(dy) * 1.3 >= Math.abs(dx) || e.touches.length > 1) { el = null; return; }
      if (Math.abs(dx) < 10) return;
      if (dx < 0 && vistos()) { el = null; return; } /* ya está quitado: solo se recupera */
      const s = Math.sign(dx); on = true; x0 += s * 10; dx -= s * 10; el.style.marginTop = getComputedStyle(el).marginTop; el.classList.add('mueve'); /* con el hueco delante, no cambia de lugar */
      fondo = document.createElement('span'); fondo.setAttribute('aria-hidden', 'true'); poner(s);
      fondo.style.cssText = 'position:absolute;margin-top:0;top:' + el.offsetTop + 'px;height:' + el.offsetHeight + 'px'; el.before(fondo);
    }
    e.preventDefault(); e.stopPropagation(); if (vistos()) dx = Math.max(0, dx); mover(dx); pista.push([e.timeStamp, t.clientX]); if (pista.length > 5) pista.shift();
  }, { passive:false, capture:true });
  /* quita el aviso: la carpeta sigue de largo con la velocidad del dedo mientras las demás cierran su lugar. Se pinta de una vez como
     va a quedar, el hueco conserva el espacio y cada pieza va hasta su nuevo sitio; al final se retira el hueco y nada salta */
  const quitar = (f, v, s0 = -1) => {
    const F0 = carpetas(), i = F0.indexOf(f), tono = new Map(F0.map(n => [n.dataset.quita, n.className])), g = dato(f), h = fondo || document.createElement('span'), w = f.offsetWidth, d = fondo ? dx : 0, H = f.offsetHeight, y = alto(hoja), sc = hoja.scrollTop;
    fondo = el = null; lado = 0; (s0 > 0 ? recuperarAvisos : quitarAvisos)(g ? g.q : [f.dataset.quita]);
    if (s0 > 0 && !vistos()) return; /* era el último: ya volvió la bandeja */
    const F = carpetas(), caja = hoja.querySelector('.aten .ctas-l'); if (!caja || !puedeMover(hoja)) return;
    const N = [hoja.querySelector('.sheet-h'), ...F, ...[...caja.parentNode.children].filter(n => n !== caja)], fin = N.map(alto), yf = alto(hoja);
    h.className = 'hueco folder cta'; h.style.cssText = 'height:' + H + 'px' + (i ? '' : ';margin-top:0'); h.innerHTML = '';
    if (F[i]) F[i].before(h); else caja.append(h);
    hoja.scrollTop = sc; const yh = alto(hoja), s = yf - yh, con = N.map(alto);
    f.removeAttribute('data-quita'); f.disabled = true; f.classList.add('mueve'); f.style.cssText = 'position:absolute;margin:0;top:' + h.offsetTop + 'px;height:' + H + 'px;transform:none'; h.after(f);
    if (i < F.length) F[i].style.marginTop = '-18px'; /* con la que se va en medio, conserva lo que se monta sobre el hueco */
    const A = [resorte(hoja, y - yh, s, 0, { queda:true }), ...N.map((n, k) => { const m = fin[k] - con[k] - s; return Math.abs(m) > .5 ? resorte(n, 0, m, 0, { queda:true }) : null; })].filter(Boolean);
    resorte(f, d, s0 * (w + 40), s0 * Math.max(.6, Math.min(s0 * v, 3)), { eje:'X', queda:true }); h.animate([{ opacity:1 }, { opacity:0 }], { duration:300, easing:'ease-in', fill:'forwards' });
    const C = F.map(n => [n, tono.get(n.dataset.quita), n.className]).filter(([, t, ya]) => t && t !== ya); /* si una cambia de gris, lo hace sin saltos */
    for (const [n, t] of C) n.className = t; caja.offsetWidth; for (const [n, , ya] of C) n.className = ya + ' tono';
    termina = () => { termina = null; h.remove(); f.remove(); if (F[i]) F[i].style.marginTop = ''; for (const n of F) n.classList.remove('tono'); for (const a of A) { a.onfinish = null; a.cancel(); } };
    (A.reduce((a, b) => b.effect.getTiming().duration > a.effect.getTiming().duration ? b : a)).onfinish = () => termina && termina();
  };
  const fin = e => {
    if (!on) { el = null; return; }
    const s = Math.sign(dx), v = velocidad(pista, e.timeStamp), w = el.offsetWidth, d = Math.abs(dx), sale = e.type === 'touchend' && (d > w * .4 && s * v > -.25 || (d > 36 && s * v > .25)), f = el;
    on = false; if (!f.isConnected) return quieto(); /* se repintó a mitad del gesto */
    if (sale && (s < 0 || vistos())) return quitar(f, v, s);
    const entra = () => { if (el !== f) return; if (f.isConnected) f.click(); if (f.isConnected) quieto(); else { el = fondo = vuelta = null; lado = 0; } };
    fondo.classList.toggle('ya', sale); f.style.transform = ''; vuelta = resorte(f, dx, sale ? w + 40 : 0, sale ? Math.max(.6, Math.min(v, 3)) : v, { eje:'X', queda:sale });
    if (sale) return vuelta ? setTimeout(entra, 170) : entra(); /* la hoja a la que entra empieza a salir cuando la carpeta ya se fue */
    if (vuelta) vuelta.onfinish = quieto; else quieto();
  };
  atenderSaca = f => { if (termina) termina(); quitar(f, 0, 1); };
  hoja.addEventListener('touchend', fin, { passive:true }); hoja.addEventListener('touchcancel', fin, { passive:true });
  document.addEventListener('keydown', e => { const f = (e.key === 'Delete' || e.key === 'Backspace') && $('#atender') && e.target.closest && e.target.closest('.aten [data-quita]'); if (f) { const g = dato(f); if (g) quitarAvisos(g.q); } });
})();
