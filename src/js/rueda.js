/* La rueda de Cómo va el mes (Inicio; 28 dic 2026, idea de Yeferson): el medio círculo es la mitad visible de una rueda y
   cada media vuelta es un presupuesto. Empieza en el total del mes; al girarla sale uno y entra el siguiente.
   Reglas que él pidió, para que no interrumpa a quien solo está mirando la app:
   - Un toque no mueve nada. Cada deslizada pasa uno solo, por fuerte que sea.
   - No es infinita: en el total y en el último se queda quieta (cede un poco y regresa).
   - Solo cuenta un gesto claramente de lado; si el dedo va hacia abajo, o la página venía moviéndose, es de la página.
   - Sin íconos ni nada más en el dibujo.
   - Vibra al cambiar de presupuesto: en iPhone, solo con las flechas y Volver al total (ver ruedaFlecha).
   Solo lee: los cálculos son los de rubroEstado. */
const RUEDA = { id:null, pos:0, meta:0, raf:0, v:0, salto:0, dedo:null, scroll:0 };
/* primero lo que se gasta de a poco y después lo que se paga de una vez; en cada grupo, de mayor a menor (orden que él pidió) */
const ruedaRubros = (pl, p, R) => pl.items.filter(isGastoItem).map(i => ({ i, e:rubroEstado(pl, i, p, R, false) })).filter(x => x.e.b > 0 || x.e.s > 0).sort((x, y) => x.e.fx - y.e.fx || y.e.b - x.e.b);
/* cada cara: n nombre, s y b lo gastado y el tope, u la parte usada, h dónde debería ir hoy, g la cifra grande, c lo que la explica, est el estado */
function ruedaCaras(pl, p, R, budget, left, est){
  const l = ruedaRubros(pl, p, R), cur = iso(new Date()) <= p.e, queda = cur ? 'te queda ' : 'te quedó ', el = (todayIdx(p) + 1) / daysIn(p), pct = (s, b) => s > b ? '0%' : Math.round((1 - s / b) * 100) + '%';
  /* el total debería ir en lo variable a este día más los pagos fijos ya hechos: la misma regla de su estado */
  const hoy = l.reduce((a, { e }) => a + (e.fx ? Math.min(e.s, e.b) : e.b * el), 0);
  return [{ n:'Todos tus presupuestos', s:budget - left, b:budget, u:(budget - left) / budget, h:cur ? hoy / budget : null, g:pct(budget - left, budget), c:left < 0 ? 'te pasaste ' + money(-left) : queda + money(left), est }]
    .concat(l.map(({ i, e }) => { const { s, b, fx, cls } = e, pago = fx && fijoPaid(s, b), mas = s > b && !pago;
      return { id:i.id, n:partirEmoji(i.name).name, s, b, u:pago ? 1 : b ? s / b : 1, h:cur && !fx ? el : null, g:pago ? 'Listo' : pct(s, b),
        c:pago ? 'pagado' : mas ? 'te pasaste ' + money(s - b) : fx ? (cur ? 'por pagar' : 'sin pago') : queda + money(b - s),
        est:fx ? null : cls === 'neg' ? ['mal', 'Te pasaste'] : mas ? null : cls === 'warn' ? ['ojo', 'Vas rápido'] : ['bien', cur ? 'Equilibrado' : 'Cumpliste'] }; }));
}
const ruedaPunto = (f, r) => { const a = Math.PI * (1 - f); return (150 + r * Math.cos(a)).toFixed(1) + ' ' + (140 - r * Math.sin(a)).toFixed(1); };
function ruedaHtml(caras){
  const k = RUEDA.salto ? 0 : Math.max(0, caras.findIndex(x => x.id === RUEDA.id)); RUEDA.caras = caras; RUEDA.meta = k; if (!k) RUEDA.id = null;
  if (!RUEDA.raf && !(RUEDA.dedo && RUEDA.dedo.gira)) RUEDA.pos = k;
  const arco = (f, color) => '<path d="M' + ruedaPunto(0, 120) + 'A120 120 0 0 1 ' + ruedaPunto(Math.max(.004, Math.min(1, f)), 120) + '" fill="none" stroke-width="20" stroke-linecap="round" style="stroke:var(' + color + ')"/>';
  return '<div class="rueda" data-k="' + k + '" tabindex="0" role="group" aria-label="Avance de tus presupuestos. Usa las flechas para pasar de uno a otro"><svg viewBox="-4 8 308 143" aria-hidden="true">' +
    caras.map((x, i) => '<g data-cara="' + i + '"' + (i === k ? '' : ' visibility="hidden"') + '>' + arco(1, '--lila') + (x.s > 0 ? arco(x.u, '--coral') : '') +
      (x.h ? '<path d="M' + ruedaPunto(Math.min(1, x.h), 107) + 'L' + ruedaPunto(Math.min(1, x.h), 133) + '" stroke-width="3" stroke-linecap="round" style="stroke:var(--ink)"/>' : '') + '</g>').join('') +
    '</svg><div class="rueda-c">' + ruedaCentro(caras[k]) + '</div></div><div class="rueda-f">' + ruedaFlecha(-1, k) + '<div class="rueda-n" aria-live="polite">' + ruedaNombre(caras[k]) + '</div>' + ruedaFlecha(1, k) + '</div>' +
    '<div class="rueda-p" aria-hidden="true">' + caras.map((x, i) => '<i' + (i === k ? ' class="on"' : '') + '></i>').join('') + '</div>' +
    '<div class="rueda-v">' + ruedaPie(k) + '</div>';
}
const ruedaCentro = x => '<b class="num">' + x.g + '</b><small class="num">' + x.c + '</small>' + (x.est ? '<em class="est ' + x.est[0] + '">' + x.est[1] + '</em>' : '');
const ruedaNombre = x => '<b>' + esc(x.n) + '</b><span class="num">' + money(x.s) + ' de ' + money(x.b) + '</span>';
const ruedaPie = k => k ? '<button type="button" data-ruedatotal>Volver al total' + pinHap() + '</button>' : RUEDA.caras[0].h ? '<span>La raya marca dónde deberías ir hoy</span>' : '<span>Desliza para ver cada presupuesto</span>';
/* al salir de Inicio o tocar su sección, vuelve al total: es lo primero que se ve */
const ruedaCero = () => { cancelAnimationFrame(RUEDA.raf); Object.assign(RUEDA, { id:null, pos:0, meta:0, raf:0, salto:0, dedo:null }); };
/* Flechas a los lados del nombre. Android vibra por código (pinVibrar, al pasar cada cara); en iPhone solo vibra un interruptor nativo
   que el dedo TOQUE (pinHap, en clave.js). Se probó uno invisible sobre la rueda para que vibrara al deslizar y en su iPhone no vibró
   (28 dic 2026): un arrastre no cuenta como toque. No volver a ponerlo, además podía trabar la bajada de la página */
const ruedaTope = (d, k) => d < 0 ? k === 0 : k === RUEDA.caras.length - 1;
const ruedaFlecha = (d, k) => { const no = ruedaTope(d, k); return '<button type="button" class="rueda-b" data-ruedaya="' + d + '" aria-label="' + (d < 0 ? 'Presupuesto anterior' : 'Presupuesto siguiente') + '"' + (no ? ' disabled' : '') + '>' +
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (d < 0 ? 'M15 6l-6 6l6 6' : 'M9 6l6 6l-6 6') + '"/></svg>' + pinHap(no) + '</button>'; };
/* en el total no hay anterior y en el último no hay siguiente: la flecha se apaga y su interruptor también, para que no vibre en vano */
const ruedaFlechas = () => document.querySelectorAll('[data-ruedaya]').forEach(b => { const no = ruedaTope(+b.dataset.ruedaya, RUEDA.meta), x = b.querySelector('.pin-hap'); b.disabled = no; if (x) x.disabled = no; });
const ruedaCaja = () => document.querySelector('.rueda');
/* al volver al total desde lejos, la cara de al lado es la que se estaba viendo: gira una sola vez */
const ruedaCual = i => RUEDA.salto && i === 1 ? RUEDA.salto : i;
/* mueve el dibujo sin repintar la página: solo se ven la cara que sale y la que entra */
function ruedaPoner(){
  const g = ruedaCaja(); if (!g) { cancelAnimationFrame(RUEDA.raf); RUEDA.raf = 0; RUEDA.salto = 0; RUEDA.pos = RUEDA.meta; return false; }
  const de = Math.floor(RUEDA.pos), ve = new Map([[ruedaCual(de), de], [ruedaCual(de + 1), de + 1]]);
  g.querySelectorAll('[data-cara]').forEach((c, i) => { const k = ve.get(i), a = k === undefined ? 180 : (k - RUEDA.pos) * 180; if (Math.abs(a) >= 179.5) return c.setAttribute('visibility', 'hidden'); c.removeAttribute('visibility'); c.setAttribute('transform', 'rotate(' + a.toFixed(2) + ' 150 140)'); });
  const cerca = Math.max(0, Math.min(RUEDA.caras.length - 1, Math.round(RUEDA.pos))), f = RUEDA.pos - cerca, k = ruedaCual(cerca), c = g.querySelector('.rueda-c');
  c.style.opacity = Math.max(0, 1 - Math.abs(f) * 2.4).toFixed(3); c.style.transform = 'translateX(' + (-f * 46).toFixed(1) + 'px)';
  if (+(g.dataset.k || -1) !== k) { g.dataset.k = k; pinVibrar(8); const t = g.parentNode; c.innerHTML = ruedaCentro(RUEDA.caras[k]); t.querySelector('.rueda-n').innerHTML = ruedaNombre(RUEDA.caras[k]);
    t.querySelectorAll('.rueda-p i').forEach((x, i) => x.classList.toggle('on', i === k)); t.querySelector('.rueda-v').innerHTML = ruedaPie(k); }
  return true;
}
/* un resorte con la velocidad que traía el dedo: responde de una vez y frena sin golpe ni rebote */
function ruedaIr(k, v){
  cancelAnimationFrame(RUEDA.raf); RUEDA.meta = k; RUEDA.id = k ? RUEDA.caras[k].id : null; RUEDA.v = v || 0; ruedaFlechas();
  const listo = () => { RUEDA.raf = 0; RUEDA.pos = k; RUEDA.salto = 0; ruedaPoner(); }; if (SIN_MOV.matches) return listo();
  let antes = performance.now(); const K = 330, C = 2 * Math.sqrt(K);
  const paso = t => { let dt = Math.min(.04, Math.max(0, (t - antes) / 1000)); antes = t;
    for (; dt > 0; dt -= .004) { const h = Math.min(.004, dt); RUEDA.v += (-K * (RUEDA.pos - k) - C * RUEDA.v) * h; RUEDA.pos += RUEDA.v * h; }
    if (Math.abs(RUEDA.pos - k) < .002 && Math.abs(RUEDA.v) < .03) return listo(); if (ruedaPoner()) RUEDA.raf = requestAnimationFrame(paso); };
  RUEDA.raf = requestAnimationFrame(paso);
}
(() => {
  const ultima = () => RUEDA.caras.length - 1, ancho = () => ruedaCaja().clientWidth * .8;
  addEventListener('scroll', () => { RUEDA.scroll = performance.now(); if (RUEDA.dedo && !RUEDA.dedo.gira) RUEDA.dedo = null; }, { passive:true });
  document.addEventListener('pointerdown', e => {
    RUEDA.dedo = null; if (!e.isPrimary || e.button || RUEDA.salto || !e.target.closest || !e.target.closest('.rueda')) return;
    /* la página venía moviéndose (el toque es para frenarla) o es el gesto de volver desde el borde del iPhone */
    if (e.pointerType !== 'mouse' && (performance.now() - RUEDA.scroll < 180 || e.clientX < 22 || e.clientX > innerWidth - 22)) return;
    RUEDA.dedo = { x:e.clientX, y:e.clientY, k:RUEDA.meta, l:[], gira:false }; if (e.pointerType === 'mouse') { e.preventDefault(); ruedaCaja().focus({ preventScroll:true }); }
  });
  document.addEventListener('pointermove', e => {
    const D = RUEDA.dedo; if (!D || !e.isPrimary || !ruedaCaja()) return; const dx = e.clientX - D.x, dy = Math.abs(e.clientY - D.y);
    if (!D.gira) { if (dy > 9 && dy > Math.abs(dx) * .6) { RUEDA.dedo = null; return; } if (Math.abs(dx) < 14 || Math.abs(dx) < dy * 2) return;
      D.gira = true; D.x = e.clientX; D.de = RUEDA.pos; cancelAnimationFrame(RUEDA.raf); RUEDA.raf = 0; }
    D.l.push([e.timeStamp, e.clientX]); while (D.l.length > 2 && e.timeStamp - D.l[0][0] > 80) D.l.shift();
    let q = D.de - (e.clientX - D.x) / ancho(); q = Math.max(D.k - 1, Math.min(D.k + 1, q)); /* de a uno */
    if (q < 0) q *= .14; if (q > ultima()) q = ultima() + (q - ultima()) * .14; RUEDA.pos = q; ruedaPoner();
  });
  const fin = e => {
    const D = RUEDA.dedo; if (!D || !e.isPrimary) return; RUEDA.dedo = null; if (!D.gira || !ruedaCaja()) return;
    const a = D.l[0], z = D.l[D.l.length - 1], dt = z[0] - a[0], v = e.type === 'pointercancel' || dt < 8 || e.timeStamp - z[0] > 70 ? 0 : -(z[1] - a[1]) / dt / ancho() * 1000, d = RUEDA.pos - D.k;
    /* pasa si llegó a un tercio o si iba con impulso hacia ese lado; con impulso contrario, se arrepintió */
    const lado = e.type === 'pointercancel' ? 0 : Math.abs(v) > 1.1 ? (v * d >= 0 ? Math.sign(v) : 0) : Math.abs(d) > .3 ? Math.sign(d) : 0;
    ruedaIr(Math.max(0, Math.min(ultima(), D.k + lado)), Math.max(-7, Math.min(7, v)));
  };
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, fin));
  document.addEventListener('click', e => { const b = e.target.closest('[data-ruedaya]'); if (!b) return; e.stopPropagation(); if (!RUEDA.salto) ruedaIr(Math.max(0, Math.min(ultima(), RUEDA.meta + +b.dataset.ruedaya)), RUEDA.v); }, true);
  document.addEventListener('click', e => { if (!e.target.closest('[data-ruedatotal]')) return; e.stopPropagation(); if (!RUEDA.meta || RUEDA.raf) return; RUEDA.salto = RUEDA.meta; RUEDA.pos = 1; ruedaIr(0); }, true);
  document.addEventListener('keydown', e => { const k = { ArrowRight:1, ArrowLeft:-1 }[e.key]; if (!k || !e.target.closest || !e.target.closest('.rueda')) return; e.preventDefault(); if (!RUEDA.salto) ruedaIr(Math.max(0, Math.min(ultima(), RUEDA.meta + k))); });
})();
