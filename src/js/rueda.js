/* La rueda de Cómo va el mes (Inicio; 28 dic 2026, idea de Yeferson): el medio círculo es la mitad visible de una rueda y
   cada media vuelta es un presupuesto. Empieza en el total del mes; al girarla sale uno y entra el siguiente.
   Reglas que él pidió, para que no interrumpa a quien solo está mirando la app:
   - Un toque no mueve nada, salvo en el porcentaje: uno abre el detalle (los gastos de ese presupuesto o, en el total, cómo va cada uno) y dos vuelven al total; el nombre también lo abre. Cada deslizada pasa uno solo, por fuerte que sea.
   - No es infinita: en el total y en el último se queda quieta (cede un poco y regresa).
   - Solo cuenta un gesto claramente de lado; si el dedo va hacia abajo, o la página venía moviéndose, es de la página.
   - Sin íconos ni nada más en el dibujo, ni puntos debajo que digan en cuál va (los quitó).
   - Lo menos posible: en el centro el porcentaje y el estado, debajo el nombre y una sola línea de plata. Sin botones ni frases de más.
   Solo lee: los cálculos son los de rubroEstado. */
const RUEDA = { id:null, pos:0, meta:0, raf:0, v:0, salto:0, dedo:null, scroll:0 };
/* primero lo que se gasta de a poco y después lo que se paga de una vez; en cada grupo, de mayor a menor (orden que él pidió) */
const ruedaRubros = (pl, p, R) => pl.items.filter(isGastoItem).map(i => ({ i, e:rubroEstado(pl, i, p, R, false) })).filter(x => x.e.b > 0 || x.e.s > 0).sort((x, y) => x.e.fx - y.e.fx || y.e.b - x.e.b);
/* cada cara: n nombre, s y b lo gastado y el tope, u la parte usada, h dónde debería ir hoy, g la cifra grande, c la línea de plata, est el estado */
function ruedaCaras(pl, p, R, budget, left, est){
  const l = ruedaRubros(pl, p, R), cur = iso(new Date()) <= p.e, queda = cur ? 'Te queda ' : 'Te quedó ', el = (todayIdx(p) + 1) / daysIn(p), pct = (s, b) => s > b ? '0%' : Math.round((1 - s / b) * 100) + '%';
  /* el total debería ir en lo variable a este día más los pagos fijos ya hechos: la misma regla de su estado */
  const hoy = l.reduce((a, { e }) => a + (e.fx ? Math.min(e.s, e.b) : e.b * el), 0);
  return [{ n:'Todos tus presupuestos', s:budget - left, b:budget, u:(budget - left) / budget, h:cur ? hoy / budget : null, g:pct(budget - left, budget), c:left < 0 ? 'Te pasaste ' + money(-left) : queda + money(left) + ' de ' + money(budget), est }]
    .concat(l.map(({ i, e }) => { const { s, b, fx, cls } = e, pago = fx && fijoPaid(s, b), mas = s > b && !pago;
      return { id:i.id, n:partirEmoji(i.name).name, s, b, u:pago ? 1 : b ? s / b : 1, h:cur && !fx ? el : null, g:pago ? 'Listo' : pct(s, b),
        c:pago ? 'Pagaste ' + money(s) : mas ? 'Te pasaste ' + money(s - b) : fx ? (cur ? 'Por pagar ' + money(b - s) : 'Sin pago') : queda + money(b - s) + ' de ' + money(b),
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
    '</svg><div class="rueda-c"><button type="button" class="rueda-t" data-ruedatotal aria-label="' + esc(ruedaToque(k)) + '">' + ruedaCentro(caras[k]) + '</button></div></div><div class="rueda-n" aria-live="polite">' + ruedaNombre(caras[k]) + '</div>';
}
const ruedaCentro = x => '<b class="num">' + x.g + '</b>' + (x.est ? '<em class="est ' + x.est[0] + '">' + x.est[1] + '</em>' : '');
/* tocar el nombre abre el detalle de lo que se está viendo (ruedaAbrir) */
const ruedaNombre = x => '<button type="button" class="rueda-g" data-ruedaver><b>' + esc(x.n) + '</b><span class="num">' + x.c + '</span></button>';
/* tocar el porcentaje abre ese mismo detalle y dos toques vuelven al total (gestos que él pidió, sin botones a la vista).
   El botón es siempre el mismo y solo cambia lo de adentro: si se quitara a mitad de un arrastre, el gesto se perdería */
const ruedaToque = k => RUEDA.caras[k].n + ', ' + RUEDA.caras[k].g + (k ? '. Ver gastos; dos toques, volver al total' : '. Ver cómo va cada uno');
/* un presupuesto abre sus gastos (budSheet, la misma hoja de Ver gastos); el total, cómo va cada presupuesto y todos sus gastos */
const ruedaAbrir = id => id ? budSheet(id) : ruedaTodos();
function ruedaTodos(){
  const p = period(ui.offset), pl = planFor(p); if (!pl || !RUEDA.caras) return;
  const [t, ...l] = RUEDA.caras, R = planReal(pl, p), pasado = t.s > t.b;
  const movs = l.flatMap(x => budMovs(pl, pl.items.find(i => i.id === x.id), p)).sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  openSheet('<div class="sheet-h"><b id="sheet-title">' + t.n + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    '<section class="card glow" style="padding:16px"><span class="label">' + (pasado ? 'Te pasaste' : iso(new Date()) <= p.e ? 'Te queda' : 'Te quedó') + '</span><div class="tile-v num ' + (pasado ? 'neg' : '') + '">' + money(Math.abs(t.b - t.s)) + '</div><span class="tile-s">Llevas ' + money(t.s) + ' de ' + money(t.b) + ' en ' + plural(movs.length, 'gasto', 'gastos') + '</span></section>' +
    '<div>' + l.map(x => { const e = rubroEstado(pl, pl.items.find(i => i.id === x.id), p, R, false);
      return '<button type="button" class="catrow gasto" data-pbud="' + esc(x.id) + '"><span class="fico">' + esc(e.ico) + '</span><span class="nm"><span class="l1"><b>' + esc(x.n) + '</b><b class="num">' + money(x.s) + '</b></span>' +
        '<i class="cbar"><i style="width:' + Math.min(100, x.u * 100).toFixed(1) + '%"></i></i><small><b class="num">' + Math.round(x.u * 100) + '%</b> · ' + x.c + '</small></span></button>'; }).join('') + '</div>' +
    (movs.length ? '<details class="fold"><summary>Todos los gastos<span>' + movs.length + '</span></summary><div>' + movs.map(txRow).join('') + '</div></details>' : '') + '</div>');
}
/* al salir de Inicio o tocar su sección, vuelve al total: es lo primero que se ve */
const ruedaCero = () => { cancelAnimationFrame(RUEDA.raf); clearTimeout(RUEDA.espera); RUEDA.espera = 0; Object.assign(RUEDA, { id:null, pos:0, meta:0, raf:0, salto:0, dedo:null }); };
/* La vibración: solo Android, por código (pinVibrar, al pasar cada cara). En iPhone vibra lo que el dedo toca (pinHap, en clave.js), nunca
   al deslizar. Se probaron un interruptor invisible sobre la rueda (no vibró) y flechas a los lados (las vio de más): no volver a
   ponerlos. En el porcentaje tampoco va: un interruptor ahí puede trabar el deslizar y la bajada de la página */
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
  if (+(g.dataset.k || -1) !== k) { g.dataset.k = k; pinVibrar(8); const t = g.parentNode, b = c.firstChild; b.innerHTML = ruedaCentro(RUEDA.caras[k]); b.setAttribute('aria-label', ruedaToque(k)); t.querySelector('.rueda-n').innerHTML = ruedaNombre(RUEDA.caras[k]); }
  return true;
}
/* un resorte con la velocidad que traía el dedo: responde de una vez y frena sin golpe ni rebote */
function ruedaIr(k, v){
  cancelAnimationFrame(RUEDA.raf); RUEDA.meta = k; RUEDA.id = k ? RUEDA.caras[k].id : null; RUEDA.v = v || 0;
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
    RUEDA.dedo = null; RUEDA.arrastro = false; if (!e.isPrimary || e.button || RUEDA.salto || !e.target.closest || !e.target.closest('.rueda')) return;
    /* la página venía moviéndose (el toque es para frenarla) o es el gesto de volver desde el borde del iPhone */
    if (e.pointerType !== 'mouse' && (performance.now() - RUEDA.scroll < 180 || e.clientX < 22 || e.clientX > innerWidth - 22)) return;
    RUEDA.dedo = { x:e.clientX, y:e.clientY, k:RUEDA.meta, l:[], gira:false }; if (e.pointerType === 'mouse') { e.preventDefault(); ruedaCaja().focus({ preventScroll:true }); }
  });
  document.addEventListener('pointermove', e => {
    const D = RUEDA.dedo; if (!D || !e.isPrimary || !ruedaCaja()) return; const dx = e.clientX - D.x, dy = Math.abs(e.clientY - D.y);
    if (!D.gira) { if (dy > 9 && dy > Math.abs(dx) * .6) { RUEDA.dedo = null; return; } if (Math.abs(dx) < 14 || Math.abs(dx) < dy * 2) return;
      D.gira = RUEDA.arrastro = true; D.x = e.clientX; D.de = RUEDA.pos; cancelAnimationFrame(RUEDA.raf); RUEDA.raf = 0; }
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
  /* el porcentaje: un toque abre el detalle y dos regresan al total. El primero espera un momento por si viene
     el segundo; lo cuenta el dedo al bajar (pointerdown), para que un segundo toque lento no alcance a abrir la hoja */
  document.addEventListener('pointerdown', e => { RUEDA.doble = !!RUEDA.espera && !!(e.target.closest && e.target.closest('[data-ruedatotal]')); clearTimeout(RUEDA.espera); RUEDA.espera = 0; }, true);
  document.addEventListener('click', e => { if (e.target.closest('[data-ruedaver]')) { e.stopPropagation(); return ruedaAbrir(RUEDA.id); } if (!e.target.closest('[data-ruedatotal]')) return; e.stopPropagation(); const doble = RUEDA.doble, id = RUEDA.id; RUEDA.doble = false;
    /* soltar un arrastre encima del porcentaje no es tocarlo */
    if (RUEDA.salto || (RUEDA.arrastro && e.detail) || Math.abs(RUEDA.pos - RUEDA.meta) > .15) return;
    if (doble && !RUEDA.meta) return; /* ya está en el total */
    if (doble) { RUEDA.salto = RUEDA.meta; RUEDA.pos = 1; return ruedaIr(0); }
    if (!e.detail) return ruedaAbrir(id); /* con el teclado no hay segundo toque que esperar */
    RUEDA.espera = setTimeout(() => { RUEDA.espera = 0; if (ruedaCaja() && RUEDA.id === id) { RUEDA.abrio = performance.now(); ruedaAbrir(id); } }, 280); }, true);
  /* un segundo toque tardío cae sobre la hoja recién abierta: no debe cerrarla ni tocar un gasto */
  addEventListener('click', e => { if (RUEDA.abrio && e.detail && performance.now() - RUEDA.abrio < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('keydown', e => { const k = { ArrowRight:1, ArrowLeft:-1 }[e.key]; if (!k || !e.target.closest || !e.target.closest('.rueda')) return; e.preventDefault(); if (!RUEDA.salto) ruedaIr(Math.max(0, Math.min(ultima(), RUEDA.meta + k))); });
})();
