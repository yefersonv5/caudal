/* Categorías: lista para consultarlas en Ajustes › Categorías (con flechas de orden) y hoja para crearlas o editarlas
   (emoji, nombre, dónde va, gasto o ingreso si aún no se usa, subcategorías con su orden, ocultar, eliminar cuando
   no se usan y pasar todo a otra categoría para unirlas),
   con su lugar en el plan: presupuesto opcional al crearla y "Agregar al plan" al editarla.
   Si se crea sin emoji, se le pone uno según su nombre. Abajo, cuáles usa Caudal por dentro. */

/* movimientos por categoría, contando solo la propia (sin subcategorías) */
function catUso(){
  const n = {};
  for (const t of S.transactions) if (t.categoryId) n[t.categoryId] = (n[t.categoryId] || 0) + 1;
  return n;
}
const catSubs = id => S.categories.filter(c => c.parentId === id);
const plural = (n, uno, varios) => nf.format(n) + ' ' + (n === 1 ? uno : varios);

/* categorías que Caudal usa por dentro: cuál es cada una se elige en esta misma sección (catUsada, en periodos.js) */
const CAT_USOS = [
  ['sueldo', 'Sueldo', 'ingreso', () => salaryCat(), 'Con ella empieza cada periodo.'],
  ['rinde', 'Intereses', 'ingreso', () => intCat(), 'Aquí se anotan los rendimientos del banco.'],
  ['gmf', '4x1000', 'gasto', () => catUsada('gmf', () => null) || S.categories.find(c => c.type === 'gasto' && !c.parentId && !c.hidden && /^otros/i.test(c.name)) || null, 'Aquí se anota lo que cobran por sacar plata. Vale para los cobros nuevos.'],
  ['servicios', 'Servicios', 'gasto', () => servicios(), 'De ella salen las categorías de tus recibos.'],
];
const catClave = c => c && CAT_USOS.find(u => u[0] !== 'gmf' && u[3]() === c) || null;
/* deja fija una categoría en su papel, para que cambiarle el nombre no la suelte */
const catFijar = (k, id) => { const a = JSON.parse(JSON.stringify(avConf())); a.usa = { ...(a.usa || {}), [k]:id }; S.settings.avisos = a; };
function catUsosCard(){
  return '<section class="card"><div class="card-h"><h2>Las que usa Caudal</h2></div><p class="insight">Dile a Caudal cuál es cada una. Puedes llamarlas como quieras.</p><div>' + CAT_USOS.map(([k, t, tipo, es, det], i) => { const a = es();
    const l = S.categories.filter(c => c.type === tipo && ((!c.parentId && !c.hidden) || c === a));
    return '<div class="set"' + (i ? '' : ' style="border-top:0"') + '><div class="t"><b>' + t + '</b><span>' + det + '</span></div><select data-catusa="' + k + '" aria-label="Categoría de ' + t + '">' + (a ? '' : '<option value="">Elige</option>') +
      l.map(c => '<option value="' + esc(c.id) + '"' + (c === a ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div>'; }).join('') + '</div></section>';
}
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.catusa; if (!k || !cat(e.target.value)) return;
  catFijar(k, e.target.value); save(); render(); toast('Listo: ' + cat(e.target.value).name); });

/* tarjeta de Ajustes: pestañas Gastos / Ingresos y una fila por categoría principal */
function catsAdminCard(){
  const tipo = ui.catTab || 'gasto', uso = catUso();
  const mains = t => S.categories.filter(c => !c.parentId && c.type === t);
  const activas = mains(tipo).filter(c => !c.hidden), ocultas = mains(tipo).filter(c => c.hidden);
  const fila = (c, k, n) => {
    const subs = catSubs(c.id), total = (uso[c.id] || 0) + subs.reduce((s, x) => s + (uso[x.id] || 0), 0);
    const det = subs.length ? subs.map(x => x.name + (x.hidden ? ' (oculta)' : '')).join(', ') + ' · ' : 'Sin subcategorías · ';
    return '<div class="catord"><button class="brow" data-cated="' + esc(c.id) + '"><span class="ico">' + esc(c.emoji || '•') + '</span><span class="t"><b>' + esc(c.name) + '</b><span class="catdet">' + esc(det) + plural(total, 'movimiento', 'movimientos') + '</span></span>' + CHEV + '</button>' + catFlechas(c, k, n) + '</div>';
  };
  const tab = (t, txt) => '<button type="button" data-cattab="' + t + '" aria-pressed="' + (tipo === t) + '">' + txt + ' · ' + mains(t).filter(c => !c.hidden).length + '</button>';
  return '<section class="card" id="set-cats"><div class="card-h"><h2>Categorías</h2><button class="pill" data-newcat>Nueva categoría</button></div>' +
    '<div class="seg sm cattabs" role="group" aria-label="Tipo de categoría">' + tab('gasto', 'Gastos') + tab('ingreso', 'Ingresos') + '</div>' +
    (activas.length ? '<div>' + activas.map((c, k) => fila(c, k, activas.length)).join('') + '</div>' : '<p class="insight">Aún no tienes categorías de ' + (tipo === 'gasto' ? 'gasto' : 'ingreso') + '.</p>') +
    (ocultas.length ? '<details class="fold"><summary>Ocultas<span>' + ocultas.length + '</span></summary><div>' + ocultas.map(c => fila(c, 0, 1)).join('') + '</div></details>' : '') +
    '<p class="note">Toca una categoría para cambiarle el nombre, el emoji, moverla o unirla con otra. Con las flechas cambias el orden en que salen al registrar. Los cambios se ven en todos tus movimientos.</p></section>' + catUsosCard();
}

/* botones de orden (subir y bajar) para cualquier lista: attr es el data-* que atiende el clic, k la posición y n
   cuántas hay. Íconos dibujados: el carácter de flecha se ve diminuto y corrido en algunos celulares. */
const ICO_SUBIR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
const ICO_BAJAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const ordenBtns = (attr, id, nombre, k, n) => n < 2 ? '' : '<span class="ordbtns">' +
  '<button class="ordbtn" ' + attr + '="' + esc(id) + '" data-dir="-1" aria-label="Subir ' + esc(nombre) + '"' + (k ? '' : ' disabled') + '>' + ICO_SUBIR + '</button>' +
  '<button class="ordbtn" ' + attr + '="' + esc(id) + '" data-dir="1" aria-label="Bajar ' + esc(nombre) + '"' + (k < n - 1 ? '' : ' disabled') + '>' + ICO_BAJAR + '</button></span>';
const catFlechas = (c, k, n) => ordenBtns('data-catmove', c.id, c.name, k, n);

/* sube o baja una categoría entre sus hermanas visibles (mismo tipo y misma principal). El orden de la lista
   es el orden de S.categories; se guarda en order para que la nube lo devuelva igual. */
function catMover(id, dir){
  const c = cat(id); if (!c) return;
  const her = S.categories.filter(x => x.type === c.type && (x.parentId || null) === (c.parentId || null) && !x.hidden);
  const i = her.indexOf(c), j = i + dir; if (i < 0 || j < 0 || j >= her.length) return;
  const a = S.categories.indexOf(c), b = S.categories.indexOf(her[j]);
  [S.categories[a], S.categories[b]] = [S.categories[b], S.categories[a]];
  S.categories.forEach((x, k) => { x.order = k; });
  save(); render(); if ($('#catf') && !$('#sheet').hidden) { const f = cat($('#catf').dataset.id); if (f) catForm(f); }
}

/* une c con otra: sus movimientos, recibos, pagos fijos y rubros del plan pasan a dest, sus subcategorías
   quedan dentro de dest (si dest es principal) y c se elimina. */
function catUnir(c, dest){
  const subs = catSubs(c.id);
  for (const t of S.transactions) if (t.categoryId === c.id) t.categoryId = dest.id;
  for (const b of S.bills || []) if (b.categoryId === c.id) b.categoryId = dest.id;
  if (semCfg() && semCfg().cat === c.id) semCfg().cat = dest.id;
  if ((avConf().usa || {}).gmf === c.id) catFijar('gmf', dest.id);
  for (const r of S.recurring || []) if (r.categoryId === c.id) r.categoryId = dest.id;
  for (const p of S.plans || []) for (const i of p.items || []) if ((i.cats || []).includes(c.id)) i.cats = [...new Set(i.cats.map(x => x === c.id ? dest.id : x))];
  if (S.budgets[c.id]) { if (!dest.parentId) S.budgets[dest.id] = (S.budgets[dest.id] || 0) + S.budgets[c.id]; delete S.budgets[c.id]; }
  subs.forEach(x => { x.parentId = dest.id; });
  S.categories = S.categories.filter(x => x.id !== c.id);
}

/* hoja para crear (c = null) o editar una categoría; par preselecciona la principal al crear una subcategoría */
function catForm(c, par){
  const tipo = c ? c.type : par ? cat(par).type : (ui.catTab || 'gasto');
  const subs = c ? catSubs(c.id) : [], clave = c && catClave(c);
  const opt = (v, txt, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(txt) + '</option>';
  let dentro;
  if (!c) dentro = opt('', 'Ninguna (categoría principal de gasto)', !par && tipo === 'gasto') + opt('__inc', 'Ninguna (categoría principal de ingreso)', !par && tipo === 'ingreso') +
    S.categories.filter(x => !x.parentId && !x.hidden).map(x => opt(x.id, x.emoji + ' ' + x.name, x.id === par)).join('');
  else dentro = opt('', 'Ninguna (categoría principal)', !c.parentId) +
    S.categories.filter(x => !x.parentId && x.type === c.type && x.id !== c.id && (!x.hidden || x.id === c.parentId)).map(x => opt(x.id, x.emoji + ' ' + x.name, x.id === c.parentId)).join('');

  let h = '<div class="sheet-h"><b id="sheet-title">' + (c ? 'Editar categoría' : par ? 'Nueva subcategoría' : 'Nueva categoría') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div>' +
    '<form class="form" id="catf" data-id="' + esc(c ? c.id : '') + '" novalidate>' +
    '<div class="two"><div class="field"><label class="label" for="c-emoji">Emoji</label><input class="inp" id="c-emoji" maxlength="4" placeholder="Auto" value="' + esc(c ? c.emoji || '' : '') + '"></div>' +
    '<div class="field"><label class="label" for="c-name">Nombre</label><input class="inp" id="c-name" autocomplete="off" placeholder="Ej. Domicilios" value="' + esc(c ? c.name : '') + '"></div></div>' +
    (clave ? '<p class="note">Caudal la usa como ' + clave[1] + '. Puedes cambiarle el nombre; para usar otra, ve a Ajustes › Categorías.</p>' : '');

  if (subs.length) h += '<div class="field"><span class="label">Tipo</span><p class="insight">Categoría principal de ' + c.type + '. Como tiene subcategorías, se queda como principal.</p></div>';
  else h += '<div class="field"><label class="label" for="c-parent">Dentro de</label><select class="inp" id="c-parent">' + dentro + '</select></div>';
  /* al crear una categoría principal de gasto, de una vez su presupuesto en el plan (opcional) */
  if (!c && planFor(period(0))) h += '<div class="field" id="c-planf"' + (!par && tipo === 'gasto' ? '' : ' hidden') + '><label class="label" for="c-amt">¿Cuánto le asignas al mes? <span class="tile-s">opcional</span></label>' +
    '<input class="inp num" id="c-amt" inputmode="numeric" placeholder="$ 0" autocomplete="off"><div class="chips" style="margin-top:8px">' +
    ['Esenciales', 'No esenciales'].map(k => '<button type="button" class="chip" data-ccls="' + k + '" aria-pressed="' + (k === 'No esenciales') + '">' + k + '</button>').join('') +
    '</div><span class="tile-s">Si lo escribes, queda como rubro en tu plan y sus gastos se descuentan de ahí.</span></div>';
  h += '<div class="err" id="c-err"></div><button class="btn accent block" type="submit">' + (c ? 'Guardar cambios' : 'Crear categoría') + '</button></form>';

  if (c) {
    const uso = catUso(); h += '<div class="form catmas">' + catPlanBloque(c);
    if (!c.parentId) h += '<div class="field"><span class="label">Subcategorías</span><div>' +
      subs.map(x => '<button class="brow" data-cated="' + esc(x.id) + '"><span class="ico">' + esc(x.emoji || c.emoji || '•') + '</span><span class="t"><b>' + esc(x.name) + '</b><span>' + plural(uso[x.id] || 0, 'movimiento', 'movimientos') + '</span></span>' + (x.hidden ? '<span class="r"><span class="bst">Oculta</span></span>' : '') + CHEV + '</button>').join('') +
      '</div><button class="btn block ghost" data-newcat="' + esc(c.id) + '">+ Subcategoría</button></div>';
    const usos = catUsos(c), borrable = !usos.length;
    h += '<div class="field"><span class="label">' + (borrable ? 'Sin uso todavía' : 'Se usa en ' + usos.join(', ')) + '</span>' +
      '<button class="btn block ghost" data-cathide="' + esc(c.id) + '">' + (c.hidden ? 'Mostrar de nuevo' : 'Ocultar al registrar') + '</button>' +
      (borrable ? '<button class="btn block ghost" data-catdel="' + esc(c.id) + '">Eliminar</button>' : '<p class="note">Como ya se usa, no se puede eliminar sola. Ocúltala si no quieres verla al registrar, o únela con otra.</p>') + '</div>';
    if (!borrable) { const dests = catDestinos(c);
      if (dests.length) h += '<div class="field"><label class="label" for="c-unir">Unir con otra categoría</label><select class="inp" id="c-unir">' +
        opt('', 'Elige a cuál pasa todo', true) + dests.map(x => opt(x.id, (x.parentId ? cat(x.parentId).name + ' › ' : '') + x.emoji + ' ' + x.name, false)).join('') + '</select>' +
        '<span class="tile-s">Sus movimientos, recibos y lugar en el plan pasan a la que elijas' + (subs.length ? ', sus subcategorías quedan dentro de ella' : '') + ' y ' + esc(c.name) + ' se elimina.</span>' +
        '<button class="btn block ghost" data-catunir="' + esc(c.id) + '" style="margin-top:8px">Pasar todo y eliminar</button></div>'; }
    if (c.parentId) h += '<button class="btn block ghost" data-cated="' + esc(c.parentId) + '">Volver a ' + esc(cat(c.parentId).name) + '</button>';
    h += '</div>';
  }
  pintarHoja(h, 0);
}

/* en qué rubro del plan vigente cuenta la categoría, o el botón para agregarla */
function catPlanBloque(c){
  const pl = c.type === 'gasto' && planFor(period(0)); if (!pl) return '';
  const it = itemOfCat(pl, c.id);
  if (!it) return '<div class="field"><span class="label">En tu plan</span><p class="insight" style="margin:0 0 8px">No está en tu plan: lo que gastes aquí sale como Fuera del plan.</p><button class="btn block ghost" data-catplan="' + esc(c.id) + '">Agregar al plan</button></div>';
  const directo = (it.cats || []).includes(c.id);
  return '<div class="field"><span class="label">En tu plan</span><button class="brow" data-catrubro="' + esc(it.id) + '" data-catback="' + esc(c.id) + '"><span class="ico">' + esc(c.emoji || '•') + '</span><span class="t"><b>Rubro ' + esc(it.name) + '</b><span>' + money(it.amount) + ' al mes' + (directo ? '' : ' · cuenta por ' + esc(cat(c.parentId).name)) + '</span></span>' + CHEV + '</button></div>';
}

/* a dónde se puede unir: mismo tipo, ni ella ni sus subcategorías; si tiene subcategorías, solo a una principal */
function catDestinos(c){
  const tiene = catSubs(c.id).length > 0;
  return S.categories.filter(x => x.type === c.type && x.id !== c.id && x.parentId !== c.id && !x.hidden && (!tiene || !x.parentId) && !catClave(c))
    .sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0));
}

/* dónde se usa una categoría; si la lista queda vacía se puede eliminar sin dejar nada huérfano */
function catUsos(c){
  const n = catUso()[c.id] || 0, out = [];
  if (n) out.push(plural(n, 'movimiento', 'movimientos'));
  const subs = catSubs(c.id).length; if (subs) out.push(plural(subs, 'subcategoría', 'subcategorías'));
  if (semCfg() && semCfg().cat === c.id) out.push('la cuenta de semanas');
  if ((S.bills || []).some(b => b.categoryId === c.id) || (S.recurring || []).some(r => r.categoryId === c.id)) out.push('recibos o pagos fijos');
  if ((S.plans || []).some(p => (p.items || []).some(i => (i.cats || []).includes(c.id)))) out.push('tu Plan');
  return out;
}

/* emoji de una categoría nueva según su nombre, sin IA. Si no reconoce la palabra, queda el relleno */
const EMOJI_DE = [[/mercado|super|fruver|tienda/, '🛒'], [/restaurante|almuerzo|comida|cena|desayuno/, '🍽'], [/domicilio|hamburg|rapida/, '🍔'], [/cafe|tinto|onces/, '☕'], [/cerveza|trago|licor|bebida|rumba|bar\b/, '🍻'], [/snack|dulce|mecato/, '🥨'],
  [/gasolina|tanque/, '⛽'], [/moto/, '🛵'], [/parqueadero/, '⛺'], [/taxi|uber|didi|carro|peaje/, '🚕'], [/bus|transmi|transporte|pasaje|sitp/, '🚌'], [/taller|repuesto|mantenimiento|herramienta|arreglo/, '🔧'], [/viaje|vuelo|hotel|paseo/, '✈️'],
  [/luz|energia/, '💡'], [/agua|acueducto/, '🚿'], [/\bgas\b/, '🔥'], [/internet|wifi/, '🛜'], [/celular|telefono|plan movil/, '📱'], [/netflix|stream|tv\b|suscripcion/, '📺'], [/arriendo|casa|hogar|administracion/, '🏠'], [/aseo|limpieza/, '🧼'], [/servicio|recibo|impuesto|4x1000|banco|comision/, '🧾'],
  [/gym|gimnasio|deporte/, '💪'], [/futbol|cancha/, '⚽'], [/medic|droga|farmacia|pastilla/, '💊'], [/salud|eps|hospital|cita/, '🏥'], [/odonto|diente/, '🦷'], [/peluquer|corte|barber/, '💇'], [/ropa|camisa|chaqueta/, '👕'], [/zapato|tenis/, '👟'],
  [/curso|estudio|universidad|educacion|colegio|platzi/, '🎓'], [/libro/, '📚'], [/cine|pelicula|ocio|entreten/, '🍿'], [/juego|videojuego/, '🎮'], [/musica|concierto|spotify/, '🎵'], [/regalo|detalle/, '🎁'], [/cumple/, '🎂'], [/fiesta|evento/, '🎉'], [/navidad/, '🎄'], [/perr|mascota|veterin/, '🐶'], [/gato/, '🐱'], [/bebe|hij/, '👶'],
  [/computador|tecnolog|software/, '💻'], [/ahorro|inversion|cadena/, '💰'], [/interes|rendimiento/, '📈'], [/sueldo|salario|nomina|trabajo|honorario/, '💼'], [/prima|extra|ingreso|venta/, '💵'], [/prestamo|deuda|donacion/, '🤝'], [/emergencia/, '🚨']];
const emojiDe = (n, nada = '•') => { const k = norm(n), x = EMOJI_DE.find(([r]) => r.test(k)); return x ? x[1] : nada; };

/* refresca la página y, si la hoja sigue abierta en una categoría, también la hoja */
const catRefrescar = id => { save(); render(); if (id && cat(id)) catForm(cat(id)); else closeSheet(); };

document.addEventListener('click', e => {
  const el = e.target.closest('[data-cated],[data-cattab],[data-cathide],[data-catdel],[data-catplan],[data-catrubro],[data-ccls],[data-catmove],[data-catunir]'); if (!el) return;
  const d = el.dataset;
  if (d.catmove) { e.stopPropagation(); return catMover(d.catmove, +d.dir); }
  if (d.catunir) { const c = cat(d.catunir), dest = cat(($('#c-unir') || {}).value); if (!c) return;
    if (!dest) { $('#c-unir').focus(); return toast('Elige a qué categoría pasa todo'); }
    if (!el.classList.contains('danger')) { el.classList.add('danger'); el.classList.remove('ghost'); el.textContent = '¿Seguro? Pasa todo a ' + dest.name + ' y elimina ' + c.name; return; }
    catUnir(c, dest); catRefrescar(dest.id); return toast('Listo: todo quedó en ' + dest.name); }
  if (d.ccls) { document.querySelectorAll('[data-ccls]').forEach(b => b.setAttribute('aria-pressed', b === el)); return; }
  /* abre el rubro del plan y, al guardarlo, vuelve a esta categoría */
  if (d.catplan) { const c = cat(d.catplan); PF = planFor(period(0)); if (c && PF) itemSheet(null, { name:c.name, cats:[c.id], back:c.id }); return; }
  if (d.catrubro) { PF = planFor(period(0)); const it = PF && PF.items.find(i => i.id === d.catrubro); if (it) { itemSheet(it); IF.back = d.catback; } return; }
  if (d.cattab) { ui.catTab = d.cattab; return render(); }
  if (d.cated) { const c = cat(d.cated); if (c) catForm(c); return; }
  if (d.cathide) { const c = cat(d.cathide); if (!c) return; c.hidden = !c.hidden; catRefrescar(c.id); return toast(c.hidden ? 'Categoría oculta' : 'Categoría visible de nuevo'); }
  if (d.catdel) { const c = cat(d.catdel); if (!c || catUsos(c).length) return;
    if (!el.classList.contains('danger')) { el.classList.add('danger'); el.classList.remove('ghost'); el.textContent = '¿Seguro? Toca para eliminar'; return; }
    S.categories = S.categories.filter(x => x.id !== c.id); delete S.budgets[c.id];
    const vuelta = c.parentId; catRefrescar(vuelta); return toast('Categoría eliminada'); }
});

/* el presupuesto opcional solo aplica a una categoría principal de gasto */
document.addEventListener('change', e => {
  if (e.target.id === 'c-parent' && $('#c-planf')) $('#c-planf').hidden = e.target.value !== '';
  /* al elegir otra categoría para unir, el botón vuelve a pedir confirmación */
  if (e.target.id === 'c-unir') { const b = $('[data-catunir]'); if (b) { b.classList.remove('danger'); b.classList.add('ghost'); b.textContent = 'Pasar todo y eliminar'; } }
});
document.addEventListener('input', e => { if (e.target.id === 'c-amt') pesosCampo(e.target); });

document.addEventListener('submit', e => {
  if (e.target.id !== 'catf') return; e.preventDefault();
  const id = e.target.dataset.id, c = id ? cat(id) : null;
  const name = $('#c-name').value.trim(), emoji = $('#c-emoji').value.trim(), selP = $('#c-parent'), par = selP ? selP.value : null, err = $('#c-err');
  if (!name) { err.textContent = 'Escribe el nombre de la categoría.'; return; }
  const parent = par && par !== '__inc' ? cat(par) : null;
  const tipo = c ? c.type : parent ? parent.type : par === '__inc' ? 'ingreso' : 'gasto';
  const parentId = c && !selP ? c.parentId : parent ? parent.id : null;
  const dup = S.categories.find(x => x !== c && x.type === tipo && (x.parentId || null) === parentId && norm(x.name) === norm(name));
  if (dup) { err.textContent = 'Ya tienes una categoría con ese nombre ahí.'; return; }
  if (!c) {
    const nueva = { id:uid(), name, emoji: emoji || emojiDe(name, parent ? parent.emoji : '•'), type:tipo, parentId, order:999, hidden:false };
    S.categories.push(nueva);
    if (parent) { catRefrescar(parent.id); return toast('Subcategoría creada'); }
    const monto = tipo === 'gasto' && $('#c-amt') ? leerPesos($('#c-amt').value) : 0, pl = monto && planFor(period(0));
    if (pl) { const cls = ($('[data-ccls][aria-pressed="true"]') || {}).dataset.ccls || 'No esenciales';
      pl.items.push({ id:uid(), name, amount:monto, cls, cats:[nueva.id], acc:pl.from }); }
    save(); closeSheet(); render(); return toast(pl ? 'Categoría creada y agregada a tu plan' : 'Categoría creada');
  }
  const clave = catClave(c); if (clave && name !== c.name) catFijar(clave[0], c.id);
  c.name = name; c.emoji = emoji || emojiDe(name, parent ? parent.emoji : '•'); c.parentId = parentId;
  catRefrescar(c.parentId); toast('Cambios guardados');
});
