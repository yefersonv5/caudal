/* Detalle de un movimiento (29 dic 2026, pedido de Yeferson): tocar un gasto, ingreso, transferencia o ajuste en cualquier lista muestra
   su información ordenada y solo Editar abre el formulario (txForm). Solo lee. Todo lo que lleve data-tx pasa por aquí; data-txedit va
   directo al formulario, para los botones que ya dicen Editar.
   Si se abrió desde otra hoja (los gastos de un presupuesto, el buscador, un cuadre), la flecha regresa a ella tal como estaba. */
let MOV_ATRAS = []; /* las hojas de donde se vino; closeSheet la vacía */
const MOV_ORIGEN = { banco:'Mensaje del banco', applepay:'Apple Pay', siri:'Siri', atajo:'Atajo del iPhone', texto:'Texto', ia:'Con IA', recibo:'Pago de un servicio', programado:'Pago programado',
  diapago:'Día de pago', plan:'Reparto del plan', sobrante:'Reparto del sobrante', extra:'Extra del sueldo', tarjeta:'Aviso de Por mover', omitido:'Aviso de Por mover', cuadre:'Cuadre con el banco', intereses:'Intereses del mes', deuda:'Pago de una deuda', gmf:'Calculado por Caudal' };
/* una línea que lleva a otra hoja */
const datoVer = (n, v, attr) => '<button type="button" class="dato" ' + attr + '><span>' + n + '</span><b class="num">' + v + '</b>' + CHEV + '</button>';
/* a qué presupuesto va y, si no descuenta, por qué */
function movRubro(t){
  if (t.type !== 'gasto' && !(esPrestamo(t) && t.categoryId)) return '';
  const p = periodFor(t.date), pl = planFor(p); if (!pl) return ''; const it = itemOfCat(pl, t.categoryId), n = it && esc(partirEmoji(it.name).name);
  return dato('Presupuesto', !it ? 'Fuera del plan' : yaDescontado(t) ? n + ', ya descontado' : pagaExc(t, pl, p) || pagaAhorro(t, pl, it) ? 'No descuenta de ' + n : n);
}
function movVer(t){
  /* la parte de otra persona se ve en su gasto; lo que asumiste de una deuda, en esa deuda */
  if (t.src === 'ajena' && t.grp) t = S.transactions.find(x => x.grp === t.grp && x.type === 'gasto') || t;
  const T = S.transactions; if (t.src === 'asumida' && T.some(x => x.id === t.auto)) return deudaVerSheet(t.auto);
  const x = txCells(t), d = parseISO(t.date), tr = t.type === 'transferencia', aj = t.type === 'ajuste', g = t.type === 'gasto';
  const grupo = t.grp ? T.filter(y => y.grp === t.grp) : [], partes = grupo.filter(y => y.type === t.type && y.src !== 'ajena'), ajenas = g ? grupo.filter(y => y.src === 'ajena') : [], varias = !tr && partes.length > 1;
  const suma = l => l.reduce((a, y) => a + y.amount, 0), total = tr || aj || !t.grp ? t.amount : suma(partes) + suma(ajenas), deudas = deudasTodas();
  const est = !t.pending ? '' : !tr ? 'Valor por confirmar' : movOmitido(t) ? 'Omitido: no mueve plata' : 'Por mover: aún no cambia tus saldos';
  let h = '';
  if (tr) h += dato('Desde', esc(accShort(t.accountId))) + dato('Hacia', esc(accShort(t.toAccountId))) + (t.categoryId ? dato('Categoría', esc(txCells({ ...t, type:'gasto' }).cat)) : '');
  else if (aj) h += dato('Cuenta', esc(accShort(t.accountId)));
  else if (!varias) h += dato('Categoría', esc(x.cat)) + (g && esDeuda(accById(t.accountId)) ? dato('Lo pagó', 'Otra persona') : dato(g ? 'Salió de' : 'Llegó a', esc(accShort(t.accountId)))) + (t.fund ? dato('Se paga con', esc(accShort(t.fund))) : '');
  h += dato('Fecha', DIAL[d.getDay()].slice(0, 3) + ', ' + d.getDate() + ' de ' + MESL[d.getMonth()] + ' de ' + d.getFullYear());
  if (!varias) h += movRubro(t);
  if (MOV_ORIGEN[t.src]) h += dato('Origen', MOV_ORIGEN[t.src]);
  if (t.ts > 15e11) { const r = new Date(t.ts); h += dato('Registrado', diaMes(r) + ', ' + horaTxt(r.getHours() + ':' + String(r.getMinutes()).padStart(2, '0'))); }
  /* con qué otro movimiento o deuda está ligado */
  const liga = tr && t.auto && (t.src === 'tarjeta' || movOmitido(t)) ? T.find(y => y.id === t.auto) : null, mueve = g ? T.find(y => y.type === 'transferencia' && y.auto === t.id && (y.src === 'tarjeta' || movOmitido(y))) : null;
  const gm = t.src === 'gmf' ? T.find(y => y.id === t.auto) : null; if (gm) h += datoVer('Viene de', esc(txCells(gm).desc), 'data-tx="' + esc(gm.id) + '"');
  const cob = t.src === 'gmf' ? [] : T.filter(y => y.src === 'gmf' && (y.auto === t.id || (t.grp && y.id.startsWith('gmf-' + t.grp + '-')))); if (cob.length) h += dato('4x1000', money(suma(cob)));
  const deu = deudas.find(y => y.t.id === t.id || (saldaDeuda(t) && y.t.id === t.auto));
  if (liga) h += datoVer('Viene de', esc(txCells(liga).desc), 'data-tx="' + esc(liga.id) + '"');
  if (mueve) h += datoVer('Traslado para la tarjeta', movOmitido(mueve) ? 'Omitido' : mueve.pending ? 'Por mover' : 'Hecho', 'data-tx="' + esc(mueve.id) + '"');
  if (deu) h += datoVer('Deuda', deu.falta ? 'Faltan ' + money(deu.falta) : 'Saldada', 'data-dver="' + esc(deu.t.id) + '"');
  if (varias) h = '<div class="datos">' + h + '</div><div class="field"><span class="label">Dividido en ' + partes.length + ' partes</span><div class="datos">' +
    partes.map(y => dato(esc(txCells(y).cat) + '<small>' + esc(txCells(y).acc) + '</small>', money(y.amount))).join('') + '</div></div>';
  else h = '<div class="datos">' + h + '</div>';
  if (ajenas.length) h += '<div class="field"><span class="label">Compartido entre ' + (ajenas.length + 1) + '</span><div class="datos">' + dato('Tu parte', money(suma(partes))) +
    ajenas.map((y, i) => { const z = deudas.find(q => q.t.id === y.id); return datoVer((ajenas.length > 1 ? 'Otra persona ' + (i + 1) : 'La otra persona') + '<small>' + (z && z.falta ? 'Te debe ' + money(z.falta) : 'Saldada') + '</small>', money(y.amount), 'data-dver="' + esc(y.id) + '"'); }).join('') + '</div></div>';
  /* guarda la hoja de donde se vino, con lo escrito y su posición */
  const sh = $('#sheet'); if (!sh.hidden) { MOV_ATRAS.push({ n:[...sh.childNodes], y:sh.scrollTop, c:sh.className }); sh.replaceChildren(); sh.classList.remove('t-gasto', 't-ingreso', 't-transferencia', 't-ajuste'); }
  pintarHoja('<div class="sheet-h">' + (MOV_ATRAS.length ? '<button type="button" class="x mov-a" data-movatras aria-label="Volver">' + CHEV + '</button>' : '') + '<b id="sheet-title">' + TIPOS[t.type].nombre + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form mov-d">' +
    '<section class="card glow mov-c"><span class="ico t-' + t.type + '">' + (tr || aj ? tipoIcono(t.type, 20) : esc(x.ico)) + '</span><b class="mov-n">' + esc(x.desc) + '</b><div class="tile-v num ' + tipoCls(t.type) + '">' + (tr ? money(total) : aj || !g ? money(total, true) : money(-total)) + '</div>' + (est ? '<em class="tagp">' + est + '</em>' : '') + '</section>' + h +
    '<button class="btn accent block" type="button" data-txedit="' + esc(t.id) + '">' + (gm ? 'Cambiar o quitar' : 'Editar') + '</button></div>', 0);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-txedit],[data-movatras]'); if (!b) return; e.stopPropagation();
  if (b.dataset.txedit) { const t = S.transactions.find(x => x.id === b.dataset.txedit); return t && txForm(t); }
  const v = MOV_ATRAS.pop(), sh = $('#sheet'); if (!v) return closeSheet();
  if (!MOV_ATRAS.length) CQ_RET = null; /* solo se miró: ya no hay nada que retomar al guardar */
  sh.className = v.c; sh.classList.add('on'); sh.replaceChildren(...v.n); sh.scrollTop = v.y;
}, true);
