/* Cuentas: el disponible (sumando las cuentas que tú marques), tus cuentas separadas en Efectivo y Cuentas,
   cada cuenta con sus bolsillos agrupados debajo, y aparte las tarjetas de crédito y las deudas.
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
/* "Qué cuenta en este total" siempre aparece recogido; si lo abres, sigue abierto mientras marcas cuentas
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
  return '<section class="card glow"><span class="label">Disponible</span><div class="big num">' + (total < 0 ? '<small>−</small>' : '') + '<small>$</small>' + nf.format(Math.abs(total)) + '</div>' +
    (patrimonio !== total || cambiado ? '<p class="note" style="padding:0;margin:-4px 0 10px">Patrimonio total ' + money(patrimonio) + (cambiado ? ' · <button class="lnk" data-dselreset>Volver a lo normal</button>' : '') + '</p>' : '') +
    /* la barra va por banco (con sus bolsillos), no bolsillo por bolsillo: el detalle está en la lista de abajo */
    '<div class="dist" aria-hidden="true">' + gr.map((g, i) => '<i style="width:' + (g.v / grTotal * 100).toFixed(1) + '%;background:' + serieColor(i) + '"></i>').join('') + '</div>' +
    '<div class="distlg">' + gr.map((g, i) => '<div><i style="background:' + serieColor(i) + '"></i><span>' + esc(g.nombre) + '</span><b class="num">' + Math.round(g.v / grTotal * 100) + '%</b></div>').join('') + '</div>' +
    '<details class="fold dsel-box"' + (dselAbierto ? ' open' : '') + '><summary>Qué cuenta en este total<span>' + marcadas.length + ' de ' + todas.length + '</span></summary>' +
      grupo('Efectivo', orden.filter(a => esEfectivoAcc(madreDe(a) || a)), true) + grupo('Cuentas', orden.filter(a => !esEfectivoAcc(madreDe(a) || a)), true) +
      grupo('Tarjetas de crédito', todas.filter(isCard)) + grupo('Deudas', todas.filter(esDeuda)) +
      '<p class="note" style="padding:0;margin:4px 0 0">Marca o desmarca para ver cuánto tendrías. Solo cambia este total, en este celular: tus cuentas no se tocan.</p></details></section>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-dsel],[data-dselreset]'); if (!el) return; e.stopPropagation();
  if (el.dataset.dsel) return dispMarcar(el.dataset.dsel);
  try { localStorage.removeItem(DSEL); } catch (_) {} render();
}, true);

/* ocultar o mostrar en Cuentas, solo mientras la app esté abierta: los grupos (Efectivo, Bancos y billeteras)
   empiezan ocultos y los bancos, ya dentro de un grupo abierto, muestran sus bolsillos */
const accTog = new Set();
const accAbierto = k => k.startsWith('grupo:') ? accTog.has(k) : !accTog.has(k);
document.addEventListener('click', e => { const t = e.target.closest('[data-acctog]'); if (!t) return;
  const k = t.dataset.acctog; accTog.has(k) ? accTog.delete(k) : accTog.add(k); render(); });

/* Una sola lista, como Wallet de iOS: Efectivo y Bancos; cada banco con su total y sus bolsillos debajo.
   Tocar una cuenta abre sus movimientos, el cuadre y Editar (ya no hay un botón Editar por fila). */
function vCuentas(){
  const b = balances(), tops = cuentasOrden().filter(a => !madreDe(a) && !isCard(a));
  const totalDe = a => (b[a.id] || 0) + subsDe(a.id).reduce((x, s) => x + (b[s.id] || 0), 0);
  const ico = a => '<span class="ico"' + tonoDe(a.id) + '>' + (esEfectivoAcc(a) ? '💵' : /ahorro/i.test(a.group || '') ? '💰' : '🏦') + '</span>';
  const monto = v => '<span class="am num' + (v < 0 ? ' neg' : '') + '">' + money(v) + '</span>';
  /* cada cuenta o bolsillo es un mosaico teñido con su pastel: emoji (del nombre o el de su tipo), saldo grande,
     qué parte del grupo es y, abajo, si está apartada y cuándo se cuadró */
  const mosaico = (a, nombre, v, tot, nota) => { const n = partirEmoji(nombre), pct = tot > 0 && v / tot >= .005 ? Math.round(v / tot * 100) : null;
    const txt = nota || [a.apart ? 'Apartada' : '', lastCuadre(a.id) ? cuadreTxt(a.id) : ''].filter(Boolean).join(' · ');
    return '<button class="btile" data-accsheet="' + esc(a.id) + '"' + tonoDe(a.id) + '><span class="bt-e" aria-hidden="true">' + esc(n.emoji !== '•' ? n.emoji : esEfectivoAcc(madreDe(a) || a) ? '💵' : madreDe(a) || bolsilloNombre(a) ? '💰' : '🏦') + '</span>' +
      (pct !== null ? '<span class="bt-p num">' + pct + '%</span>' : '') + '<span class="bt-n">' + esc(n.name) + '</span>' +
      '<b class="bt-v num' + (v < 0 ? ' neg' : '') + '">' + money(v) + '</b>' + (txt ? '<small>' + esc(txt) + '</small>' : '') + '</button>'; };
  /* banco con bolsillos (por parentAcc o por nombre): cabecera con su total y los bolsillos en mosaicos de dos.
     Se ocultan con "Ocultar". */
  const banco = (k, a0, nombre, bols, libre, madre) => { const abierto = accAbierto(k), tot = bols.reduce((x, s) => x + totalDe(s), 0) + (libre ? b[libre.id] || 0 : 0);
    return '<div class="banco"><div class="acc acc-h">' + ico(a0) +
      '<span class="nm">' + esc(nombre) + '<small>' + plural(bols.length, 'bolsillo', 'bolsillos') + ' · <button type="button" class="lnk" data-acctog="' + esc(k) + '" aria-expanded="' + abierto + '">' + (abierto ? 'Ocultar' : 'Ver bolsillos') + '</button></small></span>' + monto(tot) + '</div>' +
      (abierto ? '<div class="bgrid">' + bols.map(s => mosaico(s, madre ? s.name : nombreBolsillo(s), totalDe(s), tot)).join('') +
        (libre ? mosaico(libre, 'Saldo libre', b[libre.id] || 0, tot, 'Fuera de los bolsillos') : '') +
        (madre ? '<button class="btile add" data-accedit="" data-madre="' + esc(madre.id) + '">+ Bolsillo</button>' : '') + '</div>' : '') + '</div>'; };
  /* los bancos con bolsillos van primero; las cuentas sueltas (efectivo, billeteras) juntas en mosaicos */
  const lista = (l, tot) => { const sueltas = [];
    const bancos = agruparPorBanco(l).map(x => {
      if (!x.acc) return banco('banco:' + x.banco, x.list[0], x.banco, x.list, null, null);
      const subs = subsDe(x.acc.id); if (subs.length) return banco(x.acc.id, x.acc, x.acc.name, subs, x.acc, x.acc);
      sueltas.push(x.acc); return '';
    }).join('');
    return bancos + (sueltas.length ? '<div class="bgrid sueltas">' + sueltas.map(a => mosaico(a, a.name, b[a.id] || 0, tot)).join('') + '</div>' : ''); };
  const efectivo = tops.filter(esEfectivoAcc), resto = tops.filter(a => !esEfectivoAcc(a));
  /* cada grupo (Efectivo, Bancos y billeteras) se oculta o se muestra desde su título, como los bolsillos de un banco */
  const grupo = (tit, l) => { if (!l.length) return ''; const tot = l.reduce((x, a) => x + totalDe(a), 0), k = 'grupo:' + tit, abierto = accAbierto(k);
    return '<div class="acc-t"><span>' + tit + ' · <button type="button" class="lnk" data-acctog="' + esc(k) + '" aria-expanded="' + abierto + '">' + (abierto ? 'Ocultar' : 'Ver') + '</button></span><span class="num">' + money(tot) + '</span></div>' + (abierto ? lista(l, tot) : ''); };
  let out = '<div class="hello"><h1>Cuentas</h1><p>' + plural(agruparPorBanco(tops).length, 'cuenta activa', 'cuentas activas') + '</p></div>';
  out += dispCard(b);
  out += '<section class="card"><div class="card-h"><h2>Tus cuentas</h2><button class="pill" data-newacc>+ Nueva</button></div>' +
    (tops.length ? grupo('Efectivo', efectivo) + grupo('Bancos y billeteras', resto) : '<p class="insight">Aún no tienes cuentas.</p>') + '</section>';
  out += cardSummary() + deudasCard();
  if (aiOn()) out += '<button class="btn block ghost" data-foto>Cuadrar con captura</button>';
  out += '<p class="note">Toca una cuenta o un bolsillo para ver sus movimientos, cuadrarlo con el banco o editarlo. El porcentaje de cada bolsillo es la parte del banco que tiene.</p>';
  return out;
}
