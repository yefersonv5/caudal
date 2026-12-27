/* Elegir periodo: al tocar las fechas de la cabecera, la píldora se despliega con los periodos para saltar a cualquiera. */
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
document.addEventListener('click', e => {
  if (e.target.closest('#plabel')) return document.getElementById('permenu') ? perCerrar() : perAbrir();
  if (!e.target.closest('#permenu')) return;
  const b = e.target.closest('[data-irper]'); if (!b) { if (!e.target.closest('.per-l')) perCerrar(); return; } /* tocar afuera solo cierra */
  perCerrar(); $('#plabel').focus({ preventScroll:true });
  if (+b.dataset.irper !== ui.offset) { ui.offset = +b.dataset.irper; render(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('permenu')) { perCerrar(); $('#plabel').focus({ preventScroll:true }); } });
window.addEventListener('resize', perCerrar);
