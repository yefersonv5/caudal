/* Cuentas: arriba el patrimonio y el disponible (sumando las cuentas que tú marques) en dos carpetas; debajo, tus cuentas
   como carpetas en un cajón (Efectivo y cada banco, con sus bolsillos adentro) y aparte las tarjetas de crédito y las deudas.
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
/* "Qué cuenta en el disponible" siempre aparece recogido; si lo abres, sigue abierto mientras marcas cuentas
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
    '<details class="fold dsel-box"' + (dselAbierto ? ' open' : '') + '><summary>Qué cuenta en el disponible<span>' + marcadas.length + ' de ' + todas.length + '</span></summary><div class="fold-b">' +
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

/* ----- tus cuentas como carpetas en un cajón -----
   Efectivo junta tus cuentas de efectivo; cada banco, sus bolsillos (por parentAcc o por nombre); las demás van solas.
   Empiezan todas cerradas, con su nombre y su total, y se abre una a la vez (ui.cta, solo mientras la app esté abierta).
   Tocar la abierta la guarda; deslizarla hacia los lados pasa a la siguiente o a la anterior. */
function cuentasCajon(){
  const tops = cuentasOrden().filter(a => !madreDe(a) && !isCard(a)), ef = tops.filter(esEfectivoAcc), out = [];
  if (ef.length) out.push({ k:'efectivo', nombre:ef.length > 1 ? 'Efectivo' : ef[0].name, list:ef });
  for (const x of agruparPorBanco(tops.filter(a => !esEfectivoAcc(a)))) {
    if (!x.acc) out.push({ k:'banco:' + x.banco, nombre:x.banco, list:x.list, bolsillos:true });
    else { const subs = subsDe(x.acc.id); out.push(subs.length ? { k:x.acc.id, nombre:x.acc.name, list:subs, madre:x.acc, bolsillos:true } : { k:x.acc.id, nombre:x.acc.name, list:[x.acc] }); }
  }
  return out;
}
function vCuentas(){
  const b = balances(), G = cuentasCajon();
  const totalDe = a => (b[a.id] || 0) + subsDe(a.id).reduce((x, s) => x + (b[s.id] || 0), 0);
  /* cada bolsillo es un mosaico: emoji (el de su nombre o el de su tipo), saldo, qué parte de la carpeta es y, abajo, si está apartado y cuándo se cuadró */
  const mosaico = (a, nombre, v, tot, nota) => { const n = partirEmoji(nombre), pct = v > 0 && v <= tot && v / tot >= .005 ? Math.round(v / tot * 100) : null;
    const txt = nota || [a.apart ? 'Apartada' : '', lastCuadre(a.id) ? cuadreTxt(a.id) : ''].filter(Boolean).join(' · ');
    return '<button type="button" class="btile" data-accsheet="' + esc(a.id) + '"><span class="bt-e" aria-hidden="true">' + esc(n.emoji !== '•' ? n.emoji : esEfectivoAcc(madreDe(a) || a) ? '💵' : '💰') + '</span>' +
      (pct !== null ? '<span class="bt-p num">' + pct + '%</span>' : '') + '<span class="bt-n">' + esc(n.name) + '</span>' +
      '<b class="bt-v num' + (v < 0 ? ' neg' : '') + '">' + signo(v) + '</b>' + (txt ? '<small>' + esc(txt) + '</small>' : '') + '</button>'; };
  const carpetaCta = (g, i) => { const tot = g.list.reduce((x, a) => x + totalDe(a), 0) + (g.madre ? b[g.madre.id] || 0 : 0), cab = '<span class="ctan">' + esc(g.nombre) + '</span>';
    if (ui.cta !== g.k) return '<button type="button" class="folder cta ' + (i % 2 ? 'c-gray' : 'c-gray2') + '" data-ctaver="' + esc(g.k) + '" aria-expanded="false">' + cab + '<b class="num' + (tot < 0 ? ' neg' : '') + '">' + signo(tot) + '</b></button>';
    const una = g.list.length === 1 && !g.bolsillos ? g.list[0] : null;
    return '<section class="folder cta on front c-green" data-ctaon><button type="button" class="ctah" data-ctacierra aria-expanded="true" aria-label="Guardar ' + esc(g.nombre) + '">' + cab +
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button><div class="ctat num">' + signo(tot) + '</div>' +
      (una ? '<div class="ctad">' + (una.apart ? dato('En el disponible', 'Apartada, no suma') : '') + dato('Cuadre con el banco', esc(cuadreTxt(una.id))) + '</div>' +
          '<div class="ctab"><button type="button" class="btn sm" data-accsheet="' + esc(una.id) + '">Movimientos y cuadre</button><button type="button" class="btn sm sec" data-accedit="' + esc(una.id) + '">Editar</button></div>'
        : '<div class="bgrid">' + g.list.map(a => mosaico(a, g.madre ? a.name : nombreBolsillo(a), totalDe(a), tot)).join('') +
          (g.madre && (b[g.madre.id] || 0) ? mosaico(g.madre, 'Saldo libre', b[g.madre.id], tot, 'Fuera de los bolsillos') : '') +
          (g.madre ? '<button type="button" class="btile add" data-accedit="" data-madre="' + esc(g.madre.id) + '">+ Bolsillo</button>' : '') + '</div>' +
          (g.madre ? '<div class="ctab"><button type="button" class="btn sm" data-accsheet="' + esc(g.madre.id) + '">Movimientos y cuadre</button><button type="button" class="btn sm sec" data-accedit="' + esc(g.madre.id) + '">Editar</button></div>' : '')) + '</section>'; };
  return '<div class="hello"><h1>Cuentas</h1><p>' + plural(G.reduce((n, g) => n + (g.k === 'efectivo' ? g.list.length : 1), 0), 'cuenta activa', 'cuentas activas') + '</p></div>' +
    dispCard(b) +
    '<section class="ctas"><div class="card-h"><h2>Tus cuentas</h2><button class="pill solid" data-newacc>+ Nueva</button></div>' +
    (G.length ? '<div class="ctas-l">' + G.map(carpetaCta).join('') + '</div>' : '<p class="insight">Aún no tienes cuentas.</p>') + '</section>' +
    cuadrarFila() + cardSummary() + deudasCard();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ctaver]'); if (b) { ui.cta = b.dataset.ctaver; return render(); }
  /* cualquier parte de la abierta que no sea otro botón la guarda */
  const on = e.target.closest('[data-ctaon]'), otro = e.target.closest('button');
  if (on && (!otro || otro.dataset.ctacierra !== undefined)) { ui.cta = ''; render(); }
});
(() => {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { x0 = null; if (e.touches.length === 1 && e.target.closest && e.target.closest('[data-ctaon]')) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive:true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const l = [...document.querySelectorAll('.ctas-l > *')], z = l[l.findIndex(n => n.dataset.ctaon !== undefined) + (dx < 0 ? 1 : -1)];
    if (z) { ui.cta = z.dataset.ctaver; render(); }
  }, { passive:true });
})();
