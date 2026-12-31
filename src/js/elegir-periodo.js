/* Elegir periodo: al tocar las fechas de la cabecera, la píldora se despliega con los periodos para saltar a cualquiera.
   Dos toques regresan al periodo actual (31 dic 2026, pedido de Yeferson). */
const PER = { espera:0, doble:false, abrio:0 };
function perCerrar(){
  const m = document.getElementById('permenu'); if (!m) return;
  m.remove(); $('#plabel').setAttribute('aria-expanded', 'false');
}
function perAbrir(){
  const l = periodosLista(), varios = l[0].p.start.getFullYear() !== l[l.length - 1].p.start.getFullYear();
  let anio = 0, h = '';
  for (const { o, p } of l) {
    const a = p.start.getFullYear(); if (varios && a !== anio) h += '<span class="per-a">' + a + '</span>'; anio = a;
    h += '<button type="button" class="per" data-irper="' + o + '"' + (o === ui.offset ? ' aria-current="true"' : '') + '>' + pLabel(p) + (o === 0 ? '<small>Actual</small>' : '') + '</button>';
  }
  const m = document.createElement('div'); m.id = 'permenu'; m.className = 'permenu';
  m.innerHTML = '<div class="per-l" role="group" aria-label="Elegir periodo">' + h + '</div>';
  document.body.appendChild(m);
  /* cae justo debajo de la píldora, con su mismo ancho */
  const r = $('#pnav').getBoundingClientRect(), c = m.firstChild, w = Math.max(r.width, 176);
  c.style.width = w + 'px'; c.style.top = r.bottom + 6 + 'px'; c.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width - w) / 2)) + 'px';
  const s = c.querySelector('[aria-current]'); if (s) { c.scrollTop = s.offsetTop - (c.clientHeight - s.offsetHeight) / 2; s.focus({ preventScroll:true }); }
  $('#plabel').setAttribute('aria-expanded', 'true');
}
/* al periodo actual: las fechas y el contenido se corren en el sentido del tiempo, como al pasar una página */
function perHoy(){
  perCerrar(); if (!ui.offset) return;
  const l = $('#plabel'), lado = ui.offset < 0 ? 1 : -1, r = l.getBoundingClientRect(), f = document.createElement('span');
  f.className = 'per-f num'; f.setAttribute('aria-hidden', 'true'); f.textContent = l.textContent;
  ui.offset = 0; render();
  if (!puedeMover(l)) return;
  /* las fechas de antes salen por un lado y, casi idas, entran las de ahora por el otro: a la vez se leían encimadas */
  const caja = $('#pnav').getBoundingClientRect(), corre = x => 'translateX(' + x * lado + 'px)', o = { duration:420, easing:CURVA };
  f.style.left = r.left + r.width / 2 - caja.left + 'px'; $('#pnav').append(f);
  const sale = f.animate([{ opacity:1, transform:'translateX(-50%)' }, { opacity:0, transform:'translateX(-50%) ' + corre(-9) }], { duration:120, easing:'ease-out', fill:'forwards' });
  sale.onfinish = sale.oncancel = () => f.remove();
  l.animate([{ opacity:0, transform:corre(9) }, { opacity:1, transform:'none' }], { ...o, delay:80, fill:'backwards' });
  /* en computador el contenido ya entra con vistaEntra, sin mover su cabecera fija */
  const v = $('#main .view'); if (!isDesk() && v) { v.classList.remove('llega'); v.animate([{ opacity:.35, transform:corre(28) }, { opacity:1, transform:'none' }], o); }
}
/* fuera del periodo actual, el primer toque espera un momento por si viene el segundo; en el actual la lista abre de una vez */
document.addEventListener('pointerdown', e => { PER.doble = !!PER.espera && !!e.target.closest('#plabel'); clearTimeout(PER.espera); PER.espera = 0; }, true);
document.addEventListener('click', e => {
  if (e.target.closest('#plabel')) {
    if (PER.doble) { PER.doble = false; return perHoy(); }
    if (document.getElementById('permenu')) return perCerrar();
    if (!ui.offset || !e.detail) return perAbrir(); /* con el teclado no hay segundo toque que esperar */
    PER.espera = setTimeout(() => { PER.espera = 0; PER.abrio = performance.now(); perAbrir(); }, 260); return;
  }
  if (!e.target.closest('#permenu')) return;
  const b = e.target.closest('[data-irper]');
  if (!b) { /* tocar afuera solo cierra, salvo un segundo toque algo lento sobre las fechas, que también regresa */
    if (e.target.closest('.per-l')) return;
    const r = $('#plabel').getBoundingClientRect(), encima = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    return encima && performance.now() - PER.abrio < 240 ? perHoy() : perCerrar();
  }
  perCerrar(); $('#plabel').focus({ preventScroll:true });
  if (+b.dataset.irper !== ui.offset) { ui.offset = +b.dataset.irper; render(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('permenu')) { perCerrar(); $('#plabel').focus({ preventScroll:true }); } });
window.addEventListener('resize', perCerrar);
