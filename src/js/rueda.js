/* El anillo de los presupuestos (Inicio, Cómo va el mes; 28 dic 2026, idea de Yeferson a partir del círculo de Jhon):
   un spinner para explorar en qué se van. Afuera, un tramo del mismo ancho por rubro, lleno hasta lo que ya se gastó;
   adentro, un aro delgado con el avance de todos juntos. El centro dice lo que queda: del total, o del rubro que está bajo la marca.
   - Con el dedo, el primer toque lo activa y lleva a la marca el rubro tocado; sin activarlo no se mueve, así no estorba al bajar.
     Bajar la pantalla o tocar afuera lo suelta, pero lo elegido sigue a la vista. Con el mouse gira de una vez.
   - Al soltarlo sigue con su impulso, frena y se acomoda en un rubro; abajo sale en qué se fue.
   - Tocar el centro vuelve al total.
   Solo lee: no cambia movimientos ni planes, y los cálculos son los de rubroEstado. */
const RUEDA = { ang:0, v:0, id:null, activo:false, raf:0, arrastre:null };
const RUEDA_ROCE = 1100;  /* cuánto dura el impulso (ms): más alto, gira más tiempo */
const RUEDA_TOPE = 2.6;   /* velocidad máxima (grados por ms) */
const ruedaRubros = (pl, p, R) => pl.items.filter(isGastoItem).map(i => ({ i, e:rubroEstado(pl, i, p, R, false) })).filter(x => x.e.b > 0 || x.e.s > 0).sort((x, y) => y.e.b - x.e.b);
/* arco de a1 a a2 grados desde arriba, en el sentido del reloj, sobre un dibujo de 200 */
function ruedaArco(r, a1, a2, color, g, extra){
  const z = a => { const t = (a - 90) * Math.PI / 180; return (100 + r * Math.cos(t)).toFixed(2) + ' ' + (100 + r * Math.sin(t)).toFixed(2); };
  const f = Math.min(a2, a1 + 359.9);
  return '<path d="M' + z(a1) + 'A' + r + ' ' + r + ' 0 ' + (f - a1 > 180 ? 1 : 0) + ' 1 ' + z(f) + '" fill="none" stroke-width="' + g + '" style="stroke:' + color + '"' + (extra || '') + '/>';
}
/* left: lo que queda de todos los presupuestos; est: el estado del mes, como en el medio círculo */
function ruedaHtml(pl, p, R, budget, left, est){
  const l = ruedaRubros(pl, p, R), n = l.length, paso = 360 / n, usado = Math.max(0, Math.min(1, (budget - left) / budget));
  const k = l.findIndex(x => x.i.id === RUEDA.id); if (k < 0) { RUEDA.id = null; if (!RUEDA.raf) RUEDA.ang = 0; } else if (!RUEDA.raf && !RUEDA.arrastre) RUEDA.ang = ruedaMeta(k, paso);
  const tramos = l.map(({ i, e }, j) => { const c = j * paso, a = c - paso / 2 + 1.4, w = paso - 2.8, ic = iconoDe(e.ico), t = (c - 90) * Math.PI / 180;
    return '<g class="rueda-t" data-rueda="' + esc(i.id) + '">' + ruedaArco(88, a, a + w, 'var(--track)', 15) + (e.s > 0 ? ruedaArco(88, a, a + w * Math.max(.04, Math.min(1, e.b ? e.s / e.b : 1)), 'var(--coral)', 15) : '') +
      '<g transform="translate(' + (100 + 69 * Math.cos(t)).toFixed(2) + ' ' + (100 + 69 * Math.sin(t)).toFixed(2) + ')"><g class="rueda-i"><g transform="scale(.62) translate(-12 -12)">' + (ic ? ic.innerHTML : TRAZOS.tag) + '</g></g></g></g>'; }).join('');
  return '<div class="rueda" tabindex="0" role="group" aria-label="Anillo de presupuestos. Usa las flechas para pasar de uno a otro" data-n="' + n + '"><svg viewBox="0 0 200 200" aria-hidden="true">' +
    '<circle cx="100" cy="100" r="54" fill="none" stroke-width="4" style="stroke:var(--track)"/>' + (usado > 0 ? ruedaArco(54, 0, usado * 360, 'var(--coral)', 4) : '') +
    '<g class="rueda-r">' + tramos + '</g><path class="rueda-m" d="M100 13.5l-5.5-10h11z"/></svg>' +
    '<button type="button" class="rueda-c" data-ruedacentro data-pct="' + Math.max(left < 0 ? 1 : 0, Math.abs(left < 0 ? Math.round(-left / budget * 100) : 100 - Math.round(usado * 100))) + '" data-pasado="' + (left < 0 ? 1 : '') + '" data-est="' + est.join('|') + '"></button></div>' +
    '<div class="rueda-d" aria-live="polite">' + ruedaDetalle(pl, p, l[k]) + '</div>';
}
const ruedaMeta = (k, paso) => { const a = -k * paso; return a + Math.round((RUEDA.ang - a) / 360) * 360; }; /* la vuelta más cercana a donde está */
/* en qué se fue el rubro: por subcategoría o, si todo cayó en una, por gasto; lo más grande primero */
function ruedaDetalle(pl, p, x){
  if (!x) return '<p class="rueda-t0">Toca el anillo y gíralo</p>';
  const l = budMovs(pl, x.i, p), junta = f => { const m = new Map(); l.forEach(t => { const n = f(t); m.set(n, (m.get(n) || 0) + enRubro(t, pl, p)); }); return [...m].sort((a, b) => b[1] - a[1]); };
  let g = junta(t => { const c = cat(t.categoryId); return c && c.parentId ? c.name : 'Sin subcategoría'; }); if (g.length < 2) g = junta(t => txCells(t).desc);
  const v = g.length > 3 ? g.slice(0, 2).concat([['Lo demás', g.slice(2).reduce((a, y) => a + y[1], 0)]]) : g;
  return '<button type="button" class="rueda-h" data-pbud="' + esc(x.i.id) + '"><b>' + (l.length ? 'Ver ' + plural(l.length, 'gasto', 'gastos') : 'Aún sin gastos') + '</b><span class="num">' + money(x.e.s) + ' de ' + money(x.e.b) + '</span>' + CHEV + '</button>' +
    v.map(([n, m]) => '<div class="rueda-f"><span>' + esc(n) + '</span><b class="num">' + money(m) + '</b><i><i style="width:' + Math.max(2, m / x.e.s * 100).toFixed(1) + '%"></i></i></div>').join('');
}
const ruedaCaja = () => document.querySelector('.rueda');
const ruedaDatos = () => { const p = period(ui.offset), pl = planFor(p); return pl ? { pl, p, l:ruedaRubros(pl, p, planReal(pl, p)) } : null; };
function ruedaCentro(c, x){
  if (!x) { const [k, t] = c.dataset.est.split('|'); c.setAttribute('aria-label', 'Total de tus presupuestos');
    c.innerHTML = '<b class="pct num">' + c.dataset.pct + '%</b><small>' + (c.dataset.pasado ? 'por encima' : iso(new Date()) > period(ui.offset).e ? 'quedó por gastar' : 'por gastar') + '</small><em class="est ' + k + '">' + t + '</em>'; return; }
  const { s, b, fx } = x.e, pago = fx && fijoPaid(s, b), mas = !pago && s > b && !quietItem(x.i);
  c.setAttribute('aria-label', 'Volver al total');
  c.innerHTML = '<span>' + esc(partirEmoji(x.i.name).name) + '</span><b class="pct num">' + (pago ? 'Listo' : mas ? '+' + Math.max(1, Math.round((s / (b || s) - (b ? 1 : 0)) * 100)) + '%' : Math.round((1 - s / b) * 100) + '%') + '</b><small class="num">' +
    (pago ? 'pagado' : (mas ? 'de más ' : fx ? 'por pagar ' : 'quedan ') + money(Math.abs(b - s))) + '</small>';
}
/* gira el dibujo sin repintar la página; al pasar cada rubro por la marca cambia el centro */
function ruedaPoner(primera){
  const g = ruedaCaja(); if (!g) { ruedaParar(); RUEDA.activo = false; return; }
  const n = +g.dataset.n, paso = 360 / n; g.querySelector('.rueda-r').setAttribute('transform', 'rotate(' + RUEDA.ang.toFixed(2) + ' 100 100)');
  g.querySelectorAll('.rueda-i').forEach(x => x.setAttribute('transform', 'rotate(' + (-RUEDA.ang).toFixed(2) + ')')); /* los íconos siempre derechos */
  const ts = [...g.querySelectorAll('.rueda-t')], bajo = ts[((Math.round(-RUEDA.ang / paso) % n) + n) % n].dataset.rueda;
  if (!primera && RUEDA.id !== bajo && (RUEDA.raf || RUEDA.arrastre) && !RUEDA.aTotal) { RUEDA.id = bajo; pinVibrar(8); primera = true; }
  if (!primera) return;
  g.classList.toggle('elige', !!RUEDA.id); g.classList.toggle('activo', RUEDA.activo); ts.forEach(t => t.classList.toggle('on', t.dataset.rueda === RUEDA.id));
  const D = RUEDA.l || ruedaDatos(); RUEDA.l = RUEDA.raf || RUEDA.arrastre ? D : null; /* mientras gira no vuelve a calcular */
  ruedaCentro(g.querySelector('.rueda-c'), D && D.l.find(x => x.i.id === RUEDA.id));
}
function ruedaParar(){ cancelAnimationFrame(RUEDA.raf); RUEDA.raf = 0; RUEDA.v = 0; }
function ruedaQuieto(){ ruedaParar(); RUEDA.aTotal = false; RUEDA.l = null; const d = document.querySelector('.rueda-d'), D = ruedaDatos(); ruedaPoner(true); if (d && D) d.innerHTML = ruedaDetalle(D.pl, D.p, D.l.find(x => x.i.id === RUEDA.id)); }
/* lleva el anillo hasta un ángulo y ahí se queda */
function ruedaIr(meta){
  ruedaParar(); const de = RUEDA.ang, ms = Math.max(180, Math.min(520, Math.abs(meta - de) * 5)), t0 = performance.now();
  if (SIN_MOV.matches || Math.abs(meta - de) < .1) { RUEDA.ang = meta; const g = ruedaCaja(); if (g && !RUEDA.aTotal) { const n = +g.dataset.n; RUEDA.id = g.querySelectorAll('.rueda-t')[((Math.round(-meta / (360 / n)) % n) + n) % n].dataset.rueda; } return ruedaQuieto(); }
  const sigue = t => { const x = Math.min(1, Math.max(0, (t - t0) / ms)); RUEDA.ang = de + (meta - de) * (1 - Math.pow(1 - x, 3)); if (x < 1) { RUEDA.raf = requestAnimationFrame(sigue); ruedaPoner(); } else { ruedaPoner(); ruedaQuieto(); } };
  RUEDA.raf = requestAnimationFrame(sigue);
}
/* al soltarlo: sigue con su impulso y, cuando va lento, se acomoda en el rubro más cercano hacia donde iba */
function ruedaSoltar(v){
  const g = ruedaCaja(); if (!g) return ruedaParar(); const paso = 360 / +g.dataset.n; let antes = performance.now();
  v = SIN_MOV.matches ? 0 : Math.max(-RUEDA_TOPE, Math.min(RUEDA_TOPE, v));
  const cae = () => ruedaIr(Math.round((RUEDA.ang + v * 120) / paso) * paso); if (Math.abs(v) < .08) return cae();
  const sigue = t => { const dt = Math.min(40, Math.max(0, t - antes)); antes = t; RUEDA.ang += v * dt; v *= Math.exp(-dt / RUEDA_ROCE); if (Math.abs(v) < .08) { ruedaPoner(); return cae(); } RUEDA.raf = requestAnimationFrame(sigue); ruedaPoner(); };
  RUEDA.raf = requestAnimationFrame(sigue);
}
const ruedaA = id => { const g = ruedaCaja(), k = [...g.querySelectorAll('.rueda-t')].findIndex(t => t.dataset.rueda === id); if (k >= 0) { RUEDA.aTotal = false; ruedaIr(ruedaMeta(k, 360 / +g.dataset.n)); } };
const ruedaTotal = () => { RUEDA.id = null; RUEDA.aTotal = true; ruedaPoner(true); ruedaIr(Math.round(RUEDA.ang / 360) * 360); };
const ruedaLibre = () => { if (!RUEDA.activo) return; RUEDA.activo = false; const g = ruedaCaja(); if (g) g.classList.remove('activo'); };
(() => {
  const punto = (e, g) => { const b = g.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2; return { a:Math.atan2(y, x) * 180 / Math.PI, r:Math.hypot(x, y) / b.width * 200 }; };
  const quieto = e => { if (RUEDA.activo && e.cancelable) e.preventDefault(); };
  document.addEventListener('pointerdown', e => {
    const g = e.target.closest && e.target.closest('.rueda'); if (!g) return ruedaLibre(); if (!e.isPrimary || e.button || e.target.closest('.rueda-c')) return;
    const mouse = e.pointerType === 'mouse', z = punto(e, g), t = e.target.closest('.rueda-t');
    const D = { a:z.a, x:e.clientX, y:e.clientY, libre:mouse || RUEDA.activo, movio:false, l:[], id:t && t.dataset.rueda, frena:!!RUEDA.raf };
    if (D.libre) { ruedaParar(); RUEDA.aTotal = false; if (mouse) e.preventDefault(); g.focus({ preventScroll:true }); }
    RUEDA.arrastre = D;
  });
  document.addEventListener('pointermove', e => {
    const D = RUEDA.arrastre, g = D && ruedaCaja(); if (!g || !e.isPrimary) return;
    if (!D.movio) { if (Math.hypot(e.clientX - D.x, e.clientY - D.y) < 6) return; D.movio = true; D.a = punto(e, g).a; }
    if (!D.libre) return;
    const a = punto(e, g).a; let d = a - D.a; d -= Math.round(d / 360) * 360; D.a = a; RUEDA.ang += d; D.l.push([e.timeStamp, d]); while (D.l.length && e.timeStamp - D.l[0][0] > 90) D.l.shift(); ruedaPoner();
  });
  const fin = e => {
    const D = RUEDA.arrastre; if (!D || !e.isPrimary) return; RUEDA.arrastre = null; const g = ruedaCaja(); if (!g) return;
    if (e.type === 'pointercancel') { if (D.libre) ruedaSoltar(0); return; }
    if (D.movio) { if (!D.libre) return; const l = D.l.filter(x => e.timeStamp - x[0] < 90), dt = l.length > 1 ? Math.max(16, e.timeStamp - l[0][0]) : 0; return ruedaSoltar(dt ? l.slice(1).reduce((s, x) => s + x[1], 0) / dt : 0); }
    if (!RUEDA.activo && e.pointerType !== 'mouse') { RUEDA.activo = true; RUEDA.y = scrollY; g.classList.add('activo'); g.addEventListener('touchmove', quieto, { passive:false }); }
    if (D.id && !D.frena) ruedaA(D.id); else if (D.libre) ruedaSoltar(0); /* tocarlo mientras gira lo frena */
  };
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, fin));
  document.addEventListener('click', e => { if (e.target.closest('[data-ruedacentro]')) { e.stopPropagation(); ruedaTotal(); } }, true);
  document.addEventListener('keydown', e => { const g = e.target.closest && e.target.closest('.rueda'); if (!g || !/^Arrow/.test(e.key)) return; e.preventDefault(); const paso = 360 / +g.dataset.n; RUEDA.aTotal = false;
    if (!RUEDA.id) return ruedaA(g.querySelector('.rueda-t').dataset.rueda); ruedaIr((Math.round(RUEDA.ang / paso) + (/Right|Down/.test(e.key) ? -1 : 1)) * paso); });
  addEventListener('scroll', () => { if (RUEDA.activo && !RUEDA.arrastre && Math.abs(scrollY - RUEDA.y) > 24) ruedaLibre(); }, { passive:true });
  /* cada vez que la página se repinta, el anillo queda como estaba */
  new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches('.rueda') || n.querySelector('.rueda'))))) ruedaPoner(true); }).observe(document.body, { childList:true, subtree:true });
})();
