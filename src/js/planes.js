/* Mis planes: crear, editar, guardar, usar y eliminar planes, y la hoja de cada rubro. */
/* ----- editar plan y rubros ----- */
let PF = null, IF = null;
function newPlan(fromBudgets){
  const p = period(0), sal = S.categories.find(c => c.type === 'ingreso' && !c.parentId && /salari|sueldo|n[oó]mina/i.test(c.name));
  const from = (() => { const t = S.transactions.find(x => x.type === 'ingreso' && sal && x.categoryId === sal.id); return t ? t.accountId : lastAccount(); })();
  const pl = { id:uid(), name:'Plan ' + p.start.getFullYear(), income:(sal && S.budgets[sal.id]) || 0, start:p.s, from, surplus:null, items:[] };
  if (fromBudgets) for (const [id, v] of Object.entries(S.budgets || {})) { const c = cat(id); if (!c || c.type !== 'gasto') continue;
    pl.items.push({ id:uid(), name:c.name, amount:v, cls:'Esenciales', cats:[id], acc:from }); }
  return pl;
}
/* hoja del plan: primero los rubros (lo que más se ajusta); ingreso, cuentas y Excedentes plegados;
   al final su nombre y desde cuándo rige */
function planSheet(pl){
  PF = pl;
  ajIniciar(pl);
  let h = '<div class="sheet-h"><b id="sheet-title">' + esc(pl.name || 'Tu plan') + (esBorrador(pl) ? ' <span class="vchip ' + PL_CHIP[planEstado(pl)][0] + '">' + PL_CHIP[planEstado(pl)][1] + '</span>' : '') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    ajBloque() +
    '<details class="fold"><summary>Ingreso, cuentas y Excedentes<span class="num">' + money(pl.income) + '</span></summary><div class="form">' +
    '<div class="field"><label class="label" for="p-inc">Ingreso mensual</label><input class="inp num" id="p-inc" inputmode="numeric" value="' + (pl.income ? nf.format(pl.income) : '') + '" placeholder="0"></div>' +
    '<div class="field"><label class="label" for="p-from">Cuenta donde llega el sueldo</label><select class="inp" id="p-from">' + accOptions(pl.from, 'Elige una cuenta') + '</select></div>' +
    '<div class="field"><label class="label" for="p-sur">Cuenta para lo que sobre</label><select class="inp" id="p-sur">' + accOptions(pl.surplus, 'Ninguna') + '</select></div>' + excAjustes(pl) + '</div></details>' +
    /* nombre del plan y desde cuándo rige; los demás planes y los borradores viven en Plan › Mis planes */
    '<details class="fold"><summary>Nombre' + (esBorrador(pl) ? '' : ' y fecha') + '<span>' + esc(pl.name || 'Plan') + '</span></summary><div class="form">' +
      '<div class="field"><label class="label" for="p-name">Nombre del plan</label><input class="inp" id="p-name" value="' + esc(pl.name || '') + '" autocomplete="off"></div>' +
      (esBorrador(pl) ? '' : '<div class="field"><label class="label" for="p-start">Rige desde</label><input class="inp" type="date" id="p-start" value="' + esc(pl.start) + '"></div>') + '</div></details>' +
    '<button class="btn ghost block" type="button" data-pvers>Mis planes</button>' +
    '<button class="btn block" type="button" id="p-listo" data-close>Listo</button></div>';
  openSheet(h); ajRefresh();
}
/* ----- Mis planes: el que usas (activo), el que viene si lo programaste, los guardados para más adelante, los borradores para experimentar
   y los anteriores. Un plan rige desde su fecha hasta que empieza el siguiente; los periodos pasados se siguen
   comparando con el que tenían. Usar un borrador lo saca de borradores; usar uno anterior crea una copia. ----- */
const planesOrden = () => (S.plans || []).filter(x => !esBorrador(x)).sort((a, b) => a.start.localeCompare(b.start));
const fechaLarga = ds => fmtShort(parseISO(ds)) + ' ' + ds.slice(0, 4);
const diaAntes = ds => iso(new Date(parseISO(ds).getTime() - 864e5));
const proxInicio = () => iso(new Date(parseISO(period(0).e).getTime() + 864e5));
function planEstado(v){ const p0 = period(0); return esBorrador(v) ? (v.guardado ? 'guardado' : 'borrador') : v === planFor(p0) ? 'activo' : v.start > p0.e ? 'proxima' : 'anterior'; }
const PL_CHIP = { activo:['on', 'Activo'], proxima:['next', 'Próximo'], guardado:['', 'Guardado'], borrador:['draft', 'Borrador'], anterior:['', 'Anterior'] };
function planFila(v){
  const [c, t] = PL_CHIP[planEstado(v)], vs = planesOrden(), sig = vs[vs.indexOf(v) + 1];
  const sub = esBorrador(v) ? plural(v.items.length, 'rubro', 'rubros') + (v.guardado ? ' · listo para usar' : ' · sin usar') : 'Desde el ' + fechaLarga(v.start) + (sig ? ' hasta el ' + fechaLarga(diaAntes(sig.start)) : '');
  return '<button class="acc ver" type="button" data-pver="' + esc(v.id) + '"><span class="nm">' + esc(v.name || 'Plan') + ' <span class="vchip ' + c + '">' + t + '</span><small>' + sub + '</small></span><span class="am num">' + money(planTotal(v)) + '</span></button>';
}
function misPlanes(){
  const todos = S.plans || [], est = v => planEstado(v), lista = l => '<section class="card" style="padding:4px 16px">' + l.map(planFila).join('') + '</section>';
  const usa = todos.filter(v => ['activo', 'proxima'].includes(est(v))).sort((a, b) => a.start.localeCompare(b.start)), gua = todos.filter(v => est(v) === 'guardado'), bor = todos.filter(v => est(v) === 'borrador'), ant = planesOrden().filter(v => est(v) === 'anterior').reverse();
  pintarHoja('<div class="sheet-h"><b id="sheet-title">Mis planes</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">' +
    lista(usa) +
    (gua.length ? '<span class="label">Guardados para más adelante</span>' + lista(gua) : '') +
    '<span class="label">Borradores</span>' + (bor.length ? lista(bor) : '<p class="note" style="padding:0;margin:-6px 0 0">Prueba otra forma de repartir tu plata sin tocar la que usas. Cuando te convenza, la usas desde el próximo periodo.</p>') +
    '<button class="btn ghost block" type="button" data-pnuevo>+ Nuevo borrador</button>' +
    (ant.length ? '<details class="fold"><summary>Planes anteriores<span>' + ant.length + '</span></summary><section class="card" style="padding:4px 16px;margin-top:8px">' + ant.map(planFila).join('') + '</section></details>' : '') + '</div>');
}
/* detalle de un plan: sus características (a dónde va el ingreso) y, si no es el que usas, cómo te iría con él */
function planVer(id){
  const v = (S.plans || []).find(x => x.id === id); if (!v) return misPlanes();
  const p0 = period(0), act = planFor(p0), est = planEstado(v), tot = planTotal(v), [c, t] = PL_CHIP[est];
  const segs = CLS.map(([k, col]) => ({ name:k, color:col, v:v.items.filter(i => i.cls === k).reduce((a, i) => a + i.amount, 0) })).filter(x => x.v > 0);
  if (v.income > tot) segs.push({ name:'Sin asignar', color:PAL.gris, v:v.income - tot });
  let h = '<div class="sheet-h"><b id="sheet-title">' + esc(v.name || 'Plan') + ' <span class="vchip ' + c + '">' + t + '</span></b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form">';
  if (act && v !== act) {
    const q = planQueda(v, p0, planReal(v, p0)), qa = planQueda(act, p0, planReal(act, p0));
    const cambios = v.items.map(i => { const o = act.items.find(x => x.name === i.name); return { n:i.name, a:o ? o.amount : 0, b:i.amount }; }).filter(x => x.a !== x.b)
      .concat(act.items.filter(o => !v.items.some(i => i.name === o.name)).map(o => ({ n:o.name, a:o.amount, b:0 })));
    h += '<section class="card" style="padding:14px 16px"><span class="label">Si lo usaras este periodo</span><div class="tile-v num' + (q < 0 ? ' neg' : '') + '">' + money(q) + '</div><span class="tile-s">por gastar, frente a ' + money(qa) + ' con el que usas</span>' +
      (cambios.length ? '<div class="pgroup" style="padding-top:10px">Lo que cambia</div>' + cambios.slice(0, 10).map(x => '<div class="set"><div class="t"><b>' + esc(x.n) + '</b><span>' + (x.a ? money(x.a) : 'Nuevo') + ' → ' + (x.b ? money(x.b) : 'Lo quitas') + '</span></div><span class="num ' + (x.b > x.a ? 'neg' : 'pos') + '">' + (x.b > x.a ? '+' : '−') + money(Math.abs(x.b - x.a)) + '</span></div>').join('') : '<p class="note" style="padding:0;margin:8px 0 0">Igual al que usas.</p>') + '</section>';
    if (est !== 'activo') h += '<button class="btn accent block" type="button" data-pusar="' + esc(v.id) + '" data-desde="prox">Usar desde el próximo periodo</button>';
  }
  h += '<section class="card" style="padding:14px 16px"><span class="label">A dónde va tu ingreso de ' + money(v.income) + '</span>' +
    '<div class="flowbar" aria-hidden="true">' + segs.map(x => '<i style="width:' + (x.v / Math.max(v.income, tot, 1) * 100).toFixed(1) + '%;background:' + x.color + '"></i>').join('') + '</div><div class="plegend">' +
    segs.map(x => '<div><i style="background:' + x.color + '"></i><span class="nm">' + esc(x.name) + '</span><span class="num">' + money(x.v) + '</span><span class="pc num">' + Math.round(x.v / (v.income || tot || 1) * 100) + '%</span></div>').join('') + '</div>' +
    '<p class="note" style="padding:0;margin:0">' + plural(v.items.length, 'rubro', 'rubros') + (esBorrador(v) ? ' · sin usar' : ' · desde el ' + fechaLarga(v.start)) + '</p></section>';
  h += '<button class="btn block' + (est === 'activo' ? ' accent' : ' ghost') + '" type="button" data-pedit="' + esc(v.id) + '">' + (est === 'activo' ? 'Editar rubros' : 'Ver y editar rubros') + '</button>';
  const mas = [];
  if (est === 'borrador') mas.push('<button class="pill" type="button" data-pguardar="' + esc(v.id) + '">Guardar como plan</button>');
  if (est !== 'activo') mas.push('<button class="pill" type="button" data-pusar="' + esc(v.id) + '" data-desde="este">Usar desde este periodo</button>');
  mas.push('<button class="pill" type="button" data-pdup="' + esc(v.id) + '">Duplicar como borrador</button>');
  if (est !== 'activo') mas.push('<button class="pill" type="button" data-pborrar="' + esc(v.id) + '">Eliminar</button>');
  pintarHoja(h + '<div class="pills" style="justify-content:center">' + mas.join('') + '</div></div>');
}
/* primer número libre: al eliminar borradores no se repiten nombres */
function borradorNombre(){ let n = 1; while (S.plans.some(v => v.name === 'Borrador ' + n)) n++; return 'Borrador ' + n; }
/* copia de un plan como borrador nuevo */
function planDuplicar(v, nombre){
  const pl = { ...JSON.parse(JSON.stringify(v)), id:uid(), name:nombre, start:period(0).s };
  pl.borrador = true; delete pl.guardado; pl.items.forEach(i => i.id = uid()); S.plans.push(pl); return pl;
}
/* ponerle nombre a lo que se guarda. o = { nombre, borr, hecho(nombre, esPlan) }; con borr también se puede dejar como borrador */
let PG = null;
function planGuardarHoja(o){
  PG = o; const propio = o.nombre && !/^Borrador \d+$/.test(o.nombre), f = parseISO(proxInicio());
  openSheet('<div class="sheet-h"><b id="sheet-title">Guardar como plan</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="pgf">' +
    '<div class="field"><label class="label" for="pg-n">Nombre</label><input class="inp" id="pg-n" autocomplete="off" maxlength="60" value="' + esc(propio ? o.nombre : 'Plan ' + MESL[f.getMonth()] + ' ' + f.getFullYear()) + '"></div>' +
    '<p class="note" style="padding:0">Queda guardado para más adelante y no cambia el plan que usas. Cuando llegue el momento, lo abres y tocas Usar.</p>' +
    '<button class="btn accent block" type="submit">Guardar como plan</button>' + (o.borr ? '<button class="btn ghost block" type="submit" data-pgborr>Dejarlo como borrador</button>' : '') + '</form>');
}
document.addEventListener('submit', e => {
  if (e.target.id !== 'pgf') return; e.preventDefault();
  const o = PG, plan = !(e.submitter && e.submitter.dataset.pgborr !== undefined), n = $('#pg-n').value.trim(); if (!o) return;
  if (plan && !n) return toast('Escribe un nombre');
  PG = null; closeSheet(); o.hecho(n, plan);
});
/* usar un plan desde este periodo o el próximo. Si otro plan ya empezaba ese mismo día, pasa a guardados.
   Un borrador o un guardado se usa tal cual; uno que ya rigió antes se copia, para no cambiar los periodos pasados. */
function planUsar(v, desde){
  const ini = desde === 'este' ? period(0).s : proxInicio();
  for (const o of S.plans) if (o !== v && !esBorrador(o) && o.start === ini) o.borrador = o.guardado = true;
  let pl = v;
  if (esBorrador(v)) { delete v.borrador; delete v.guardado; v.start = ini; }
  else if (v.start !== ini) { pl = planDuplicar(v, v.name); delete pl.borrador; pl.start = ini; }
  /* lo programado más adelante que este vuelve a guardados, para que no lo tape */
  for (const o of S.plans) if (o !== pl && !esBorrador(o) && o.start > ini) o.borrador = o.guardado = true;
  save(); render(); toast('«' + (pl.name || 'Plan') + '» rige desde el ' + fechaLarga(ini), 3000); misPlanes();
}

/* ----- hoja de un rubro: arriba lo esencial (para qué es, nombre, valor y qué gastos cuentan); lo demás plegado ----- */
/* rubro de la versión donde ya cuenta una categoría, sin contar el que se edita */
const rubroDeCat = (pl, cid, sinId) => pl.items.find(i => i.id !== sinId && (i.cats || []).includes(cid)) || null;
/* categoría de gasto que se llama como el rubro ("GYM 💪" encuentra "GYM") */
const catPorNombre = name => { const n = norm(name); return n ? S.categories.find(c => c.type === 'gasto' && !c.hidden && norm(c.name) === n) || null : null; };
/* separa el emoji del nombre para crear la categoría: "GYM 💪" da "GYM" y 💪 */
const EMOJI = /\p{Extended_Pictographic}️?/gu;
const partirEmoji = t => ({ name: t.replace(EMOJI, '').replace(/\s+/g, ' ').trim() || t, emoji: (t.match(EMOJI) || ['•'])[0] });

/* i: rubro a editar; pre: datos para uno nuevo ({ name, cats, back }), back = categoría a la que se vuelve al guardar */
function itemSheet(i, pre){
  const pl = PF || planFor(period(ui.offset)); if (!pl) return;
  PF = pl;
  IF = i ? JSON.parse(JSON.stringify(i)) : { id:null, name:'', amount:0, cls:'Esenciales', cats:[], acc:pl.from, every:1, ...(pre || {}) };
  IF._g = IF.id ? isGastoItem(IF) : true; IF._touched = !!(IF.cats || []).length;
  const g = IF._g, fijo = isFijo({ ...IF, cats:['x'] });
  const accF = '<div class="field" id="i-accf"><label class="label" for="i-acc" id="i-acc-l">' + (g ? 'Dónde vive esta plata' : 'Cuenta de ahorro') + '</label><select class="inp" id="i-acc">' + accOptions(IF.acc, 'Sin cuenta') + '</select></div>';
  const h = '<div class="sheet-h"><b id="sheet-title">' + (IF.id ? esc(IF.name) : 'Nuevo rubro') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="pitemf" novalidate>' +
    '<div class="seg" role="group" aria-label="Para qué es"><button type="button" data-pkind="g" aria-pressed="' + g + '">Para gastar</button><button type="button" data-pkind="a" aria-pressed="' + !g + '">Para ahorrar</button></div>' +
    '<div class="field"><label class="label" for="i-name">Nombre</label><input class="inp" id="i-name" value="' + esc(IF.name) + '" placeholder="Ej. GYM, Mercado, Ahorro moto" autocomplete="off"></div>' +
    '<div class="field"><label class="label" for="i-amt">Valor mensual</label><div class="amount" style="padding:10px 16px"><span>$</span><input id="i-amt" inputmode="numeric" class="num" value="' + (IF.amount ? nf.format(IF.amount) : '') + '" placeholder="0" style="font-size:28px"></div></div>' +
    '<div class="field" id="i-cats"' + (g ? '' : ' hidden') + '><span class="label">¿Qué gastos cuentan aquí?</span><div id="i-catbox">' + itemCats() + '</div></div>' +
    '<div class="field"><span class="label">Clasificación</span><div class="chips">' + CLS.map(([k]) => '<button type="button" class="chip" data-pcls="' + k + '" aria-pressed="' + (IF.cls === k) + '">' + k + '</button>').join('') + '</div></div>' +
    (g ? '' : accF) +
    '<details class="fold" id="i-mas"><summary>Más opciones<span>' + esc(everyTxt(IF.every || 1)) + (g && fijo ? ' · pago fijo' : '') + '</span></summary><div class="form" id="i-masb">' +
    '<div class="field"><span class="label">Se paga</span><div class="chips">' + [[1,'Cada mes'],[2,'Cada 2 meses'],[3,'Cada 3 meses']].map(([n, l]) => '<button type="button" class="chip" data-pevery="' + n + '" aria-pressed="' + ((IF.every || 1) === n) + '">' + l + '</button>').join('') + '</div><span class="tile-s">El valor mensual es lo que apartas cada mes. Si se paga cada 2 meses, el tope del mes del pago suma lo apartado.</span></div>' +
    '<div class="field" id="i-fijo"' + (g ? '' : ' hidden') + '><span class="label">Cómo se gasta</span><div class="chips"><button type="button" class="chip" data-pfijo="0" aria-pressed="' + !fijo + '">Poco a poco en el mes</button><button type="button" class="chip" data-pfijo="1" aria-pressed="' + fijo + '">De una vez (pago fijo)</button></div><span class="tile-s">Los pagos fijos (cadenas, recibos) se muestran aparte en Inicio hasta que los pagues.</span></div>' +
    (g ? accF : '') + '</div></details>' +
    '<div class="err" id="i-err"></div><button class="btn block" type="submit">' + (IF.id ? 'Guardar rubro' : 'Agregar rubro') + '</button>' +
    (IF.id ? '<button class="btn ghost block" type="button" id="i-del">Eliminar rubro</button>' : '') + '</form>';
  openSheet(h);
}

/* selector de categorías del rubro: sugerencia por el nombre, chips y avisos de las que vienen de otro rubro */
function itemCats(){
  const pl = PF, sel = new Set(IF.cats), name = IF.name.trim(), igual = catPorNombre(name);
  /* avisos arriba, a la vista: categorías elegidas que hoy cuentan en otro rubro */
  const avisos = IF.cats.map(cid => { const o = rubroDeCat(pl, cid, IF.id), c = cat(cid); if (!o || !c) return '';
    return o.cats.length > 1 ? c.name + ' sale del rubro ' + o.name + ' y pasa a este.' : c.name + ' ya es la única categoría del rubro ' + o.name + '. Quítala de aquí o cámbiala allá.'; }).filter(Boolean);
  let h = avisos.length ? '<p class="note warn" style="padding:0;margin:0 0 8px">' + avisos.map(esc).join('<br>') + '</p>' : '';
  if (name && !igual && !IF.newCat) h += '<button type="button" class="pill solid" data-pnewcat="1">+ Crear categoría «' + esc(partirEmoji(name).name) + '»</button>';
  else if (igual && !sel.has(igual.id)) h += '<button type="button" class="pill solid" data-pcat="' + esc(igual.id) + '">Usar ' + esc(igual.emoji + ' ' + igual.name) + '</button>';
  if (IF.newCat) h += '<div class="chips" style="margin-bottom:8px"><button type="button" class="chip" data-pnewcat="0" aria-pressed="true">' + esc(partirEmoji(name).emoji + ' ' + partirEmoji(name).name) + '<span class="chip-en">nueva</span></button></div>';
  if (h) h = '<div style="margin-bottom:10px">' + h + '</div>';
  const chip = (c, sub) => { const otro = rubroDeCat(pl, c.id, IF.id);
    return '<button type="button" class="chip' + (sub ? ' sub' : '') + '" data-pcat="' + esc(c.id) + '" aria-pressed="' + sel.has(c.id) + '">' + esc(sub ? c.name : c.emoji + ' ' + c.name) + (otro ? '<span class="chip-en">en ' + esc(otro.name) + '</span>' : '') + '</button>'; };
  h += S.categories.filter(c => !c.parentId && c.type === 'gasto' && (!c.hidden || sel.has(c.id))).map(p0 =>
    '<div class="chips" style="margin-bottom:8px">' + chip(p0) + S.categories.filter(c => c.parentId === p0.id && (!c.hidden || sel.has(c.id))).map(s => chip(s, true)).join('') + '</div>').join('');
  return h;
}
const itemCatsRefresh = () => { const box = $('#i-catbox'); if (box) box.innerHTML = itemCats(); };

function readItem(){
  IF.name = $('#i-name').value.trim(); IF.amount = leerPesos($('#i-amt').value); IF.acc = $('#i-acc').value || null;
  if (!IF._g) { IF.cats = []; IF.newCat = false; }
  const bloquea = IF.cats.find(cid => { const o = rubroDeCat(PF, cid, IF.id); return o && o.cats.length === 1; });
  return !IF.name ? 'Escribe un nombre.' : !IF.amount ? 'Escribe el valor mensual.' : IF._g && !IF.cats.length && !IF.newCat ? 'Elige al menos una categoría o crea una nueva.' : bloquea ? cat(bloquea).name + ' ya cuenta en otro rubro: quítala de aquí.' : !IF._g && !IF.acc ? 'Elige la cuenta de ahorro.' : '';
}

document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  const d = el.dataset;
  if (d.pnew !== undefined) { const pl = newPlan(Object.keys(S.budgets || {}).length > 0); (S.plans = S.plans || []).push(pl); save(); render(); return planSheet(pl); }
  if (d.pedit !== undefined) { const pl = d.pedit ? S.plans.find(x => x.id === d.pedit) : planFor(period(ui.offset)); if (pl) planSheet(pl); return; }
  if (d.pvers !== undefined) return misPlanes();
  if (d.pver) return planVer(d.pver);
  if (d.pnuevo !== undefined) { const act = planFor(period(0)); if (!act) return;
    const pl = planDuplicar(act, borradorNombre()); save(); render(); toast('Borrador creado: cámbialo sin miedo'); return planSheet(pl); }
  if (d.pdup) { const v = S.plans.find(x => x.id === d.pdup); if (!v) return; const pl = planDuplicar(v, (v.name || 'Plan') + ' (copia)'); save(); render(); toast('Copia guardada en borradores'); return planVer(pl.id); }
  if (d.pguardar) { const v = S.plans.find(x => x.id === d.pguardar); if (!v) return;
    return planGuardarHoja({ nombre:v.name, hecho:n => { v.name = n; v.guardado = true; save(); render(); toast('«' + n + '» quedó guardado'); planVer(v.id); } }); }
  if (d.pusar) { const v = S.plans.find(x => x.id === d.pusar); if (v) planUsar(v, d.desde); return; }
  if (d.pborrar) { const v = S.plans.find(x => x.id === d.pborrar); if (!v) return;
    if (!el._arm) { el._arm = true; el.textContent = 'Toca otra vez para eliminar'; el.classList.add('danger'); return; }
    S.plans = S.plans.filter(x => x !== v); save(); render(); toast('Plan eliminado'); return misPlanes(); }
  if (d.pitem) { const pl = (PF && PF.items.some(i => i.id === d.pitem)) ? PF : planFor(period(ui.offset)); if (!pl) return; PF = pl; return itemSheet(pl.items.find(i => i.id === d.pitem)); }
  if (d.padd !== undefined) { if (!PF) PF = planFor(period(ui.offset)); return itemSheet(null); }
  if (d.prep || d.prepall !== undefined || d.pexc) {
    const p = period(ui.offset), pl = planFor(p); if (!pl || !pl.from) return toast('Elige la cuenta donde llega el sueldo');
    if (d.pexc) { planMove(pl, pl.surplus, +d.pexc, 'Sobrante del plan'); save(); render(); return toast('Sobrante movido a ' + accShort(pl.surplus)); }
    const n = planRepartir(pl, p, d.prepall !== undefined ? null : d.prep);
    save(); render(); return toast(n === 1 ? 'Movido' : n + ' transferencias registradas', 2600);
  }
  if (d.pcls && IF) { IF.cls = d.pcls; document.querySelectorAll('[data-pcls]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  if (d.pkind && IF) { IF._g = d.pkind === 'g'; document.querySelectorAll('[data-pkind]').forEach(b => b.setAttribute('aria-pressed', b === el)); $('#i-cats').hidden = !IF._g; $('#i-fijo').hidden = !IF._g;
    /* la cuenta es esencial en un ahorro, así que sale de Más opciones; en un gasto vuelve a quedar plegada */
    $('#i-acc-l').textContent = IF._g ? 'Dónde vive esta plata' : 'Cuenta de ahorro'; if (IF._g) $('#i-masb').append($('#i-accf')); else $('#i-mas').before($('#i-accf')); return; }
  if (d.pfijo !== undefined && IF) { IF.fijo = d.pfijo === '1'; document.querySelectorAll('[data-pfijo]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  if (d.pevery && IF) { IF.every = +d.pevery; document.querySelectorAll('[data-pevery]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  if (d.pcat && IF) { IF._touched = true; IF.cats = IF.cats.includes(d.pcat) ? IF.cats.filter(x => x !== d.pcat) : [...IF.cats, d.pcat]; return itemCatsRefresh(); }
  if (d.pnewcat && IF) { IF._touched = true; IF.newCat = d.pnewcat === '1'; return itemCatsRefresh(); }
  if (el.id === 'i-del' && IF && PF) { if (!IF._arm) { IF._arm = true; el.textContent = 'Toca otra vez para eliminar'; el.className = 'btn danger block'; return; }
    PF.items = PF.items.filter(i => i.id !== IF.id); save(); const pl = PF; IF = null; render(); toast('Rubro eliminado'); return planSheet(pl); }
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'pitemf') return; e.preventDefault();
  const err = readItem(); if (err) { $('#i-err').textContent = err; return; }
  if (IF.newCat) { const n = partirEmoji(IF.name), c = { id:uid(), name:n.name, emoji:n.emoji, type:'gasto', parentId:null, order:999, hidden:false };
    S.categories.push(c); IF.cats = [...IF.cats, c.id]; if (c.emoji === '•') catEmojiIA({ [c.id]:'•' }); }
  const it = { id:IF.id || uid(), name:IF.name, amount:IF.amount, cls:IF.cls, cats:IF.cats, acc:IF.acc }; if ((IF.every || 1) > 1) it.every = IF.every; if (typeof IF.fijo === 'boolean') it.fijo = IF.fijo;
  /* una categoría cuenta en un solo rubro: si venía de otro, sale de allá */
  for (const o of PF.items) if (o.id !== it.id) o.cats = (o.cats || []).filter(cid => !it.cats.includes(cid));
  const k = PF.items.findIndex(i => i.id === it.id); if (k >= 0) PF.items[k] = it; else PF.items.push(it);
  const pl = PF, isNew = k < 0, back = IF.back; save(); IF = null; render(); toast(isNew ? 'Rubro agregado' : 'Rubro guardado');
  if (back && cat(back)) { PF = null; catForm(cat(back)); } else planSheet(pl);
}, true);
document.addEventListener('input', e => { const t = e.target; if (t.id === 'i-amt' || t.id === 'p-inc') { pesosCampo(t); }
  /* al escribir el nombre: si hay una categoría que se llama igual se elige sola, mientras no se hayan tocado las categorías */
  if (t.id === 'i-name' && IF) { IF.name = t.value; const igual = catPorNombre(t.value);
    if (!IF._touched) { IF.cats = igual ? [igual.id] : []; IF.newCat = false; } else if (igual) IF.newCat = false;
    itemCatsRefresh(); } });
document.addEventListener('change', e => {
  const t = e.target; if (!PF || !/^p-(name|inc|start|from|sur)$/.test(t.id)) return;
  if (t.id === 'p-name') PF.name = t.value.trim() || 'Plan';
  if (t.id === 'p-inc') PF.income = leerPesos(t.value);
  if (t.id === 'p-start' && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) PF.start = t.value;
  if (t.id === 'p-from') PF.from = t.value || null;
  if (t.id === 'p-sur') PF.surplus = t.value || null;
  save(); render();
});
