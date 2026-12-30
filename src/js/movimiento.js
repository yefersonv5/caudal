/* Movimiento: el mismo resorte para toda la app, al estilo de iOS. Lo que se suelta con el dedo sigue con la velocidad que traía
   y frena solo, sin rebotar. Reglas: solo se animan transform y opacity (no piden recalcular la página, así no la frenan), nada
   hace esperar para seguir tocando, y con "reducir movimiento" no hay animación. En CSS, la curva equivalente es --curva. */
const SIN_MOV = matchMedia('(prefers-reduced-motion: reduce)');
const CURVA = 'cubic-bezier(.32,.72,0,1)';
const puedeMover = el => !SIN_MOV.matches && !!el.animate;
/* mueve el de de a a (px), con velocidad inicial v (px por ms). o: eje, resp (segundos que tarda en responder), delay, fuera (sale de
   la vista: termina apenas deja de verse), queda (no vuelve a su sitio al terminar, hasta que se cancele). Los cuadros se calculan antes y los mueve el sistema, no el código */
function resorte(el, de, a, v = 0, o = {}){
  if (!puedeMover(el)) return null;
  const w = 2 * Math.PI / ((o.resp || .38) * 1000), c = de - a, d = v + w * c, K = [], pone = x => ({ transform:'translate' + (o.eje || 'Y') + '(' + x.toFixed(2) + 'px)' });
  let t = 0; for (let x = de; t < 900; t += 1000 / 60) { x = a + (c + d * t) * Math.exp(-w * t); K.push(pone(x)); if (t > 60 && Math.abs(x - a) < (o.fuera ? 40 : .4)) break; }
  if (!o.fuera) K.push(pone(a));
  return el.animate(K, { duration:t, easing:'linear', delay:o.delay || 0, fill:o.queda ? 'both' : 'backwards' });
}
/* velocidad al soltar, con los últimos puntos del dedo [[ms, px]]; si se quedó quieto, ninguna */
const velocidad = (pista, ahora) => { const a = pista[0], z = pista[pista.length - 1]; return a && z[0] > a[0] && ahora - z[0] < 90 ? (z[1] - a[1]) / (z[0] - a[0]) : 0; };
