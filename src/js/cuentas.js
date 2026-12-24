/* Cuentas: arriba el patrimonio y el disponible (sumando las cuentas que tú marques) en dos carpetas; debajo, una tarjeta
   por grupo (Efectivo y cada banco) donde cada cuenta o bolsillo es su propia carpeta, y aparte las tarjetas de crédito y las deudas.
   Un bolsillo es una cuenta con parentAcc = id de su cuenta (un solo nivel, nunca una tarjeta).
   Tocar una cuenta abre sus movimientos y el cuadre; el botón Editar abre su nombre, tipo y orden. */
const ordenCuenta = (x, y) => (x.order || 0) - (y.order || 0);
const subsDe = id => S.accounts.filter(a => a.parentAcc === id && !a.hidden && !esDeuda(a)).sort(ordenCuenta);
const madreDe = a => (a && a.parentAcc && accById(a.parentAcc)) || null;
/* principales en su orden y, justo después de cada una, sus bolsillos (también la usan los selectores, con tarjetas) */
const cuentasOrden = () => { const vis = S.accounts.filter(a => !a.hidden && !esDeuda(a));
  return vis.filter(a => !a.parentAcc || !vis.some(m => m.id === a.parentAcc)).sort(ordenCuenta).flatMap(m => [m, ...subsDe(m.id)]); };
const esEfectivoAcc = a => /efectivo/i.test((a && a.group) || '');
/* bolsillos por nombre: "(GTC) Lulo Bank" es el bolsillo GTC de Lulo Bank. Las cuentas que comparten banco se
   muestran juntas bajo ese banco, solo en pantalla: no se cambia ni se renombra ninguna cuenta. */
const bolsilloNombre = a => { const m = /^\(([^)]+)\)\s*(.+)$/.exec((a && a.name) || ''); return m ? { bolsillo:m[1].trim(), banco:m[2].trim() } : null; };
/* la lista en orden, con las cuentas del mismo banco (dos o más) reunidas en un solo grupo donde aparece la primera */
function agruparPorBanco(l){
  const cuenta = {}; for (const a of l) { const n = bolsilloNombre(a); if (n) cuenta[n.banco.toLowerCase()] = (cuenta[n.banco.toLowerCase()] || 0) + 1; }
  const out = [], grupos = {};
  for (const a of l) { const n = bolsilloNombre(a), k = n && n.banco.toLowerCase();
    if (!k || cuenta[k] < 2) { out.push({ acc:a }); continue; }
    if (!grupos[k]) out.push(grupos[k] = { banco:n.banco, list:[] });
    grupos[k].list.push(a); }
  return out;
}
const nombreBolsillo = a => { const n = bolsilloNombre(a); return n ? n.bolsillo : a.name; };
/* botón de cuenta para los selectores: nombre y saldo de hoy */
function cuentaTile(a, attrs, pressed, b){
  const v = b[a.id] || 0;
  return '<button type="button" class="ctile sm acct" ' + attrs + ' aria-pressed="' + pressed + '"><span class="nm">' + esc(accShort(a.id)) + '</span>' +
    '<span class="bal num' + (v < 0 ? ' neg' : '') + '">' + money(v) + '</span></button>';
}
/* cuentas para elegir: las de cada principal juntas; una principal con bolsillos sale solo si tiene plata propia */
function cuentasElegibles(b, incluir){
  return cuentasOrden().filter(a => a.id === incluir || !(subsDe(a.id).length && !(b[a.id] || 0)));
}

/* ----- disponible: qué cuentas suman -----
   Por defecto, igual que dispTotal: todas las visibles menos las apartadas (las tarjetas y Por pagar restan).
   Marcar o desmarcar es para jugar con el total: se guarda solo en este celular y no cambia ninguna cuenta. */
const DSEL = 'caudal.dispSel';
const dispSel = () => { try { return JSON.parse(localStorage.getItem(DSEL) || '{}') || {}; } catch (_) { return {}; } };
const dispCuenta = (a, sel) => a.id in sel ? !!sel[a.id] : !a.apart;
function dispMarcar(id){
  const a = accById(id); if (!a) return; const sel = dispSel(), v = !dispCuenta(a, sel);
  if (v === !a.apart) delete sel[id]; else sel[id] = v; /* solo se guarda lo que difiere de lo normal */
  try { localStorage.setItem(DSEL, JSON.stringify(sel)); } catch (_) {}
  render();
}
/* lo que suma cada banco o cuenta suelta (con sus bolsillos), para la barra del Disponible */
function porGrupo(b, marcada){
  const tops = cuentasOrden().filter(a => !madreDe(a) && !isCard(a));
  return agruparPorBanco(tops).map(x => { const l = x.acc ? [x.acc, ...subsDe(x.acc.id)] : x.list;
    return { k:x.acc ? x.acc.id : 'banco:' + x.banco, nombre:x.acc ? accShort(x.acc.id) : x.banco, v:l.filter(marcada).reduce((s, a) => s + (b[a.id] || 0), 0) }; })
    .filter(g => g.v > 0).sort((x, y) => y.v - x.v);
}
/* "Qué cuentas suman" siempre aparece recogido; si lo abres, sigue abierto mientras marcas cuentas
   y se vuelve a recoger al salir de Cuentas */
let dselAbierto = false;
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('dsel-box')) dselAbierto = e.target.open; }, true);
document.addEventListener('click', e => { if (e.target.closest('[data-v]')) dselAbierto = false; }, true);
function dispCard(b){
  const sel = dispSel(), todas = S.accounts.filter(a => !a.hidden), marcada = a => dispCuenta(a, sel);
  const marcadas = todas.filter(marcada), total = marcadas.reduce((x, a) => x + (b[a.id] || 0), 0);
  const patrimonio = todas.reduce((x, a) => x + (b[a.id] || 0), 0), cambiado = todas.some(a => a.id in sel);
  const gr = porGrupo(b, marcada), grTotal = gr.reduce((x, g) => x + g.v, 0) || 1;
  const chip = a => { const on = dispCuenta(a, sel), v = b[a.id] || 0;
    return '<button type="button" class="dsel' + (madreDe(a) ? ' sub' : '') + '" data-dsel="' + esc(a.id) + '" aria-pressed="' + on + '"><span class="ck" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
      '<span class="nm">' + esc(madreDe(a) ? a.name : accShort(a.id)) + '</span><b class="num' + (v < 0 ? ' neg' : '') + '">' + money(v) + '</b></button>'; };
  const chipBol = a => chip(a).replace('class="dsel', 'class="dsel sub').replace('>' + esc(accShort(a.id)) + '<', '>' + esc(nombreBolsillo(a)) + '<');
  const grupo = (tit, l, porBanco) => l.length ? '<div class="dsel-g"><span class="dsel-t">' + tit + '</span>' +
    (porBanco ? agruparPorBanco(l.filter(a => !madreDe(a))).map(x => x.acc ? chip(x.acc) + subsDe(x.acc.id).map(chip).join('') : '<span class="dsel-banco">' + esc(x.banco) + '</span>' + x.list.map(chipBol).join('')).join('') : l.map(chip).join('')) + '</div>' : '';
  const orden = cuentasOrden().filter(a => !isCard(a));
  return '<section class="disp"><div class="tiles">' + carpeta('lila', ICO_BILLETERA, signo(patrimonio), 'Patrimonio') + carpeta('green', tipoIcono('ingreso', 20), signo(total), 'Disponible') + '</div>' +
    '<div class="card"><div class="card-h"><h2>De qué está hecho</h2><span class="aside">tu disponible</span></div>' +
    /* la barra va por banco (con sus bolsillos), no bolsillo por bolsillo: el detalle está en la lista de abajo */
    '<div class="dist" aria-hidden="true">' + gr.map((g, i) => '<i style="width:' + (g.v / grTotal * 100).toFixed(1) + '%;background:' + serieColor(i) + '"></i>').join('') + '</div>' +
    '<div class="distlg">' + gr.map((g, i) => '<div><i style="background:' + serieColor(i) + '"></i><span>' + esc(g.nombre) + '</span><b class="num">' + Math.round(g.v / grTotal * 100) + '%</b></div>').join('') + '</div>' +
    '<details class="fold dsel-box"' + (dselAbierto ? ' open' : '') + '><summary>Qué cuentas suman<span>' + marcadas.length + ' de ' + todas.length + '</span></summary><div class="fold-b">' +
      grupo('Efectivo', orden.filter(a => esEfectivoAcc(madreDe(a) || a)), true) + grupo('Cuentas', orden.filter(a => !esEfectivoAcc(madreDe(a) || a)), true) +
      grupo('Tarjetas de crédito', todas.filter(isCard)) + grupo('Deudas', todas.filter(esDeuda)) +
      '<p class="note" style="padding:0;margin:4px 0 0">Marca o desmarca para ver cuánto tendrías. Solo cambia este total, en este celular: tus cuentas no se tocan.</p>' +
      (cambiado ? '<button type="button" class="btn ghost sm" data-dselreset>Volver a lo normal</button>' : '') + '</div></details></div></section>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-dsel],[data-dselreset]'); if (!el) return; e.stopPropagation();
  if (el.dataset.dsel) return dispMarcar(el.dataset.dsel);
  try { localStorage.removeItem(DSEL); } catch (_) {} render();
}, true);

/* ----- tus cuentas, por grupos -----
   Una tarjeta para Efectivo, una por cada banco con sus bolsillos (por parentAcc o por nombre) y una con las cuentas sueltas.
   Adentro, cada cuenta o bolsillo es una carpeta apilada sobre la anterior, como en un cajón, cada una con su color (TONOS, por orden: solo las distingue). Los grupos se ven abiertos; "Ocultar" los recoge y se
   recuerda solo en este dispositivo (caudal.ctasOcultas) */
const ctasOcultas = () => lsGet('ctasOcultas').split('|').filter(Boolean);
function cuentasGrupos(){
  const tops = cuentasOrden().filter(a => !madreDe(a) && !isCard(a)), ef = tops.filter(esEfectivoAcc), out = [], sueltas = [];
  if (ef.length) out.push({ k:'efectivo', nombre:'Efectivo', list:ef, que:['cuenta', 'cuentas'] });
  for (const x of agruparPorBanco(tops.filter(a => !esEfectivoAcc(a)))) {
    if (!x.acc) { out.push({ k:'banco:' + x.banco, nombre:x.banco, list:x.list, que:['bolsillo', 'bolsillos'] }); continue; }
    const subs = subsDe(x.acc.id);
    if (subs.length) out.push({ k:x.acc.id, nombre:x.acc.name, list:subs, madre:x.acc, que:['bolsillo', 'bolsillos'] }); else sueltas.push(x.acc);
  }
  if (sueltas.length) out.push({ k:'otras', nombre:out.length ? 'Otras cuentas' : 'Tus cuentas', list:sueltas, que:['cuenta', 'cuentas'] });
  return out;
}
function vCuentas(){
  const b = balances(), G = cuentasGrupos(), ocultas = ctasOcultas();
  const totalDe = a => (b[a.id] || 0) + subsDe(a.id).reduce((x, s) => x + (b[s.id] || 0), 0);
  /* una carpeta por cuenta, montada sobre la anterior. Empieza guardada, con su emoji, nombre y saldo; al tocarla se abre en su sitio con lo
     principal (parte del grupo, periodo, disponible, cuadre y lo último que se movió). Una abierta a la vez (ui.cta) */
  const p = period(0), una = (a, nombre, v, tot, n, nota) => {
    const e = partirEmoji(nombre), color = TONOS[n % TONOS.length], on = ui.cta === a.id;
    const cab = '<span class="fico" aria-hidden="true">' + esc(e.emoji !== '•' ? e.emoji : esEfectivoAcc(madreDe(a) || a) ? '💵' : madreDe(a) || bolsilloNombre(a) ? '💰' : '🏦') + '</span><span class="cta-n">' + esc(e.name) + '</span>';
    if (!on) return '<button type="button" class="folder cta" style="--c:' + color + '" data-ctaver="' + esc(a.id) + '" aria-expanded="false">' + cab + '<b class="num">' + signo(v) + '</b></button>';
    const movs = S.transactions.filter(t => (t.accountId === a.id || t.toAccountId === a.id) && !hiddenTx(t) && !t.pending);
    const efecto = t => t.accountId === a.id ? (t.type === 'ingreso' || t.type === 'ajuste' ? t.amount : -t.amount) : t.amount;
    const mv = movs.filter(t => inP(t, p)).reduce((x, t) => x + efecto(t), 0), pct = v > 0 && v < tot ? Math.round(v / tot * 100) : null;
    const ult = movs.slice().sort((x, y) => y.date.localeCompare(x.date) || (y.ts || 0) - (x.ts || 0)).slice(0, 3);
    return '<section class="folder cta on" style="--c:' + color + '" data-ctaon="' + esc(a.id) + '"><button type="button" class="cta-h" data-ctaver="' + esc(a.id) + '" aria-expanded="true">' + cab + CHEV + '</button><div class="cta-v num">' + signo(v) + '</div><div class="cta-d">' +
      (nota ? dato('Qué es', nota) : '') + (pct !== null ? dato('Parte del grupo', (pct || '<1') + '%') : '') + dato('Este periodo', mv ? money(mv, true) : 'Sin movimiento') +
      dato('En el disponible', dispCuenta(a, dispSel()) ? 'Suma' : a.apart ? 'Apartada' : 'No suma') + dato('Cuadre', esc(cuadreTxt(a.id))) + '</div>' +
      (ult.length ? '<div class="cta-d"><span class="cta-s">Lo último</span>' + ult.map(t => { const x = txCells(t); return dato(esc(x.desc) + ' · ' + fmtShort(parseISO(t.date)), money(efecto(t), true)); }).join('') + '</div>' : '') +
      '<div class="cta-b"><button type="button" class="btn sm" data-accsheet="' + esc(a.id) + '">Movimientos y cuadre</button><button type="button" class="btn sm sec" data-accedit="' + esc(a.id) + '">Editar</button></div></section>'; };
  /* el color sigue la cuenta de los grupos anteriores, así no cambia al ocultar uno */
  const grupo = (g, gi) => { const n0 = G.slice(0, gi).reduce((x, z) => x + z.list.length + (z.madre ? 1 : 0), 0); const abierto = !ocultas.includes(g.k), libre = g.madre ? b[g.madre.id] || 0 : 0, tot = g.list.reduce((x, a) => x + totalDe(a), 0) + libre;
    return '<section class="card ctag"><button type="button" class="ctag-h" data-ctatog="' + esc(g.k) + '" aria-expanded="' + abierto + '"><span class="nm"><b>' + esc(g.nombre) + '</b><small>' + plural(g.list.length, ...g.que) + ' · ' + (abierto ? 'Ocultar' : 'Ver') + '</small></span><b class="num' + (tot < 0 ? ' neg' : '') + '">' + signo(tot) + '</b>' + CHEV + '</button>' +
      (!abierto ? '' : '<div class="ctas-l">' + g.list.map((a, i) => una(a, g.madre ? a.name : nombreBolsillo(a), totalDe(a), tot, n0 + i)).join('') +
        (libre ? una(g.madre, 'Saldo libre', libre, tot, n0 + g.list.length, 'Fuera de los bolsillos') : '') + '</div>' +
        (g.madre ? '<button type="button" class="cta-mas" data-accedit="" data-madre="' + esc(g.madre.id) + '">+ Bolsillo</button>' : '') +
        (g.madre ? '<div class="two"><button type="button" class="btn sm ghost" data-accsheet="' + esc(g.madre.id) + '">Movimientos</button><button type="button" class="btn sm ghost" data-accedit="' + esc(g.madre.id) + '">Editar</button></div>' : '')) + '</section>'; };
  return '<div class="hello con"><div><h1>Cuentas</h1><p>' + plural(G.reduce((x, g) => x + g.list.length, 0), 'cuenta activa', 'cuentas activas') + '</p></div><button type="button" class="btn sm" data-newacc>+ Nueva</button></div>' +
    dispCard(b) + (G.length ? G.map(grupo).join('') : '<section class="card"><p class="insight">Aún no tienes cuentas.</p></section>') +
    cuadrarFila() + cardSummary() + deudasCard();
}
/* tocar una carpeta la abre; cualquier parte de la abierta que no sea otro botón la guarda; deslizar a los lados pasa a la vecina */
const ctaAbrir = (id, tocada) => { ui.cta = id; renderFijo('data-ctaver', tocada); };
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ctaver]'); if (t) return ctaAbrir(ui.cta === t.dataset.ctaver ? '' : t.dataset.ctaver, t.dataset.ctaver);
  if (e.target.closest('[data-ctaon]') && !e.target.closest('button')) ctaAbrir('', ui.cta);
});
(() => {
  let on = null, x0 = 0, y0 = 0;
  document.addEventListener('touchstart', e => { on = e.touches.length === 1 && e.target.closest ? e.target.closest('[data-ctaon]') : null; if (on) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive:true });
  document.addEventListener('touchend', e => {
    if (!on) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0, z = dx < 0 ? on.nextElementSibling : on.previousElementSibling; on = null;
    if (z && Math.abs(dx) >= 50 && Math.abs(dx) >= Math.abs(dy) * 1.5) ctaAbrir(z.dataset.ctaver, dx < 0 ? ui.cta : z.dataset.ctaver);
  }, { passive:true });
})();
document.addEventListener('click', e => { const t = e.target.closest('[data-ctatog]'); if (!t) return;
  const k = t.dataset.ctatog, l = ctasOcultas(); lsSet('ctasOcultas', (l.includes(k) ? l.filter(x => x !== k) : l.concat(k)).join('|')); renderFijo('data-ctatog', k); });
