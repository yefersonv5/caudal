/* Elegir categoría en los menús (buscar, recibos, pagos programados, semanas): el menú trae solo las principales y, si la
   elegida tiene subcategorías, salen debajo en una fila. Lo elegido queda en un campo oculto con el id y los atributos que
   lea cada formulario, que avisa con 'change' como cualquier campo.
   CATM[id] = { v, tipo:''|'gasto'|'ingreso'|'transferencia', nada: texto sin categoría, todo: nombre de la principal completa, extra: opciones propias } */
const CATM = {};
/* las que se pueden elegir: las visibles y, si está oculta, la que ya estaba elegida */
const catmVisibles = (o, pid, tipo) => { const c = cat(o.v), sel = c ? [c.id, c.parentId] : []; return S.categories.filter(x => (x.parentId || null) === pid && (!tipo || x.type === tipo) && (!x.hidden || sel.includes(x.id))); };
function catmOpciones(o){
  const c = parentOf(cat(o.v)), v = c ? c.id : o.v, op = (k, t) => '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(t) + '</option>';
  if (o.tipo === 'transferencia') return op('', 'No aplica');
  const de = t => catmVisibles(o, null, t).map(x => op(x.id, x.name)).join('');
  return op('', o.nada) + (o.tipo ? de(o.tipo) : '<optgroup label="Gastos">' + de('gasto') + '</optgroup><optgroup label="Ingresos">' + de('ingreso') + '</optgroup>') + (o.extra || []).map(([k, t]) => op(k, t)).join('');
}
function catmSubs(o){
  const p = parentOf(cat(o.v)), subs = p ? catmVisibles(o, p.id) : []; if (!subs.length) return '';
  const chip = (c, t) => '<button type="button" class="chip" data-catsub="' + esc(c.id) + '" aria-pressed="' + (c.id === o.v) + '">' + esc(t) + '</button>';
  return chip(p, o.todo || 'Solo ' + p.name) + subs.map(s => chip(s, s.name)).join('');
}
/* el menú y la fila van aparte porque en los filtros la fila ocupa todo el ancho */
function catMenu(id, o, attr){
  CATM[id] = { ...o, v:o.v || '' }; requestAnimationFrame(() => catmVer(id));
  return '<select class="inp" id="' + id + '-m" data-catm="' + id + '"' + (o.tipo === 'transferencia' ? ' disabled' : '') + '>' + catmOpciones(CATM[id]) + '</select><input type="hidden" id="' + id + '" ' + (attr || '') + ' value="' + esc(CATM[id].v) + '">';
}
const catSubfila = id => '<div class="chips catf" id="' + id + '-s" role="group" aria-label="Subcategorías" data-catf="' + id + '">' + catmSubs(CATM[id]) + '</div>';
/* que la subcategoría elegida quede a la vista en la fila */
function catmVer(id){ const f = $('#' + id + '-s'), b = f && f.querySelector('[aria-pressed="true"]'); if (b) f.scrollLeft = Math.max(0, b.offsetLeft - f.offsetLeft - 40); }
/* cambia la categoría (y el tipo) desde el código, sin avisar */
function catPoner(id, v, tipo){
  const o = CATM[id], m = $('#' + id + '-m'); o.v = v || ''; if (tipo !== undefined) o.tipo = tipo;
  m.innerHTML = catmOpciones(o); m.disabled = o.tipo === 'transferencia'; $('#' + id).value = o.v; $('#' + id + '-s').innerHTML = catmSubs(o); catmVer(id);
}
const catmAvisar = (id, v) => { const i = $('#' + id); CATM[id].v = i.value = v; i.dispatchEvent(new Event('change', { bubbles:true })); };
document.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.catm; if (!id) return;
  CATM[id].v = e.target.value; const f = $('#' + id + '-s'); f.innerHTML = catmSubs(CATM[id]); f.scrollLeft = 0; catmAvisar(id, e.target.value); });
/* al tocar una subcategoría la fila no se vuelve a dibujar, para que no se mueva */
document.addEventListener('click', e => { const b = e.target.closest('[data-catsub]'); if (!b) return;
  const f = b.parentNode; f.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', x === b)); catmAvisar(f.dataset.catf, b.dataset.catsub); });
