/* ---------- Por atender en el celular: la campana de Inicio y su bandeja ----------
   En Inicio solo ocupa una campana junto al saludo, con cuántas cosas esperan algo de ti; lo demás vive en su hoja.
   Reúne lo que antes salía como tarjetas sueltas (recibos, traslados, valores por confirmar, semanas, día de pago) y los
   puntos de Para hoy (hoyPuntos: presupuestos que se pasan, recibos, tarjeta, metas). Sin IA. Lo descartado se comparte con
   Para hoy y con los demás dispositivos (IAN.hoyOff). En computador sigue la tarjeta Por atender de tablero.js. */
function atenderDatos(){
  try {
    const todos = hoyPuntos().filter(x => x.k !== 'moves' && x.k !== 'pend'), P = todos.filter(x => !IAN.hoyOff[x.k]); /* traslados y valores van con su propia tarjeta */
    const banner = iaBanner() || diaPagoBanner() || interesesBanner() || cuadreReminder() || aiNudges();
    const D = semDatos(), u = D && D.W[D.W.length - 1], semanas = !D || D.pend.length || (u && u.k === D.hoy && u.e === 'actual') ? semanasCard() : '';
    const tarjetas = [semanas, movesCard(), pendingCard()].filter(Boolean), arriba = [banner, inboxCard()].filter(Boolean);
    return { P:P.sort((a, b) => (b.t === 'alerta') - (a.t === 'alerta')), arriba, tarjetas, n:P.length + arriba.length + tarjetas.length, off:todos.length - P.length };
  } catch (e) { console.warn('por atender', e); return { P:[], arriba:[], tarjetas:[], n:0, off:0 }; } /* si algo falla aquí, Inicio abre igual */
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
function atenderHoja(){
  const { P, arriba, tarjetas, n, off } = atenderDatos();
  return '<div class="sheet-h" id="atender"><b id="sheet-title">Por atender</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="aten">' + arriba.join('') +
    (P.length ? '<section class="card"><div>' + P.map(atenderFila).join('') + '</div></section>' : '') + tarjetas.join('') +
    (n ? '' : '<div class="empty"><span>Todo al día: no hay nada pendiente.</span></div>') + upcomingCard() +
    (off ? '<button type="button" class="lnk2" data-atvolver>' + plural(off, 'descartado', 'descartados') + ' · Volver a mostrar</button>' : '') + '</div>';
}
/* con la bandeja abierta, lo que resuelves o descartas sale de ella sin cerrarla (la llama render) */
const atenderAlDia = () => { if ($('#atender')) pintarHoja(atenderHoja(), $('#sheet').scrollTop); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-atender],[data-atvolver],#sheet .aten [data-go]'); if (!b) return;
  if (b.dataset.go) return closeSheet(); /* va a otra sección: eventos.js hace el cambio */
  e.stopPropagation();
  if (b.dataset.atvolver !== undefined) { hoyOffPoner({}); return render(); }
  openSheet(atenderHoja());
}, true);
