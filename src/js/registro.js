/* Hoja de registro: nuevo o editar gasto, ingreso, transferencia o ajuste; gasto dividido. */
let F = null, LOCKY = 0, SHEET_T = null, HOJA_V = 0; /* HOJA_V: velocidad del dedo al soltar la hoja para cerrarla */
function openSheet(html){
  clearTimeout(SHEET_T); /* si otra hoja se cerró hace un instante, su espera ya no puede esconder la sombra de esta */
  const sh = $('#sheet'), sc = $('#scrim'), otra = !sh.hidden && sh.classList.contains('on') && { t:($('#sheet-title') || {}).textContent, y:sh.getBoundingClientRect().top };
  sh.className = 'sheet' + (otra ? ' on' : ''); sh.innerHTML = '<div class="grab"></div>' + html; sh.hidden = false; sc.hidden = false; sh.scrollTop = 0;
  if (!document.body.classList.contains('lock')) { LOCKY = window.scrollY; document.body.style.top = -LOCKY + 'px'; document.body.classList.add('lock'); }
  if (otra) return hojaCambia(sh, otra);
  requestAnimationFrame(() => { if (sh.hidden) return; sh.classList.add('on'); sc.classList.add('on'); });
}
/* de una hoja a otra: la misma hoja toma su nuevo alto y lo de adentro aparece, sin bajar y volver a subir */
function hojaCambia(sh, antes){
  const t = $('#sheet-title'); if (!t || t.textContent === antes.t || !puedeMover(sh)) return; /* la misma hoja, repintada: no se mueve */
  for (const n of sh.children) if (!n.classList.contains('grab')) n.animate([{ opacity:.25, transform:'translateY(8px)' }, { opacity:1, transform:'none' }], { duration:340, easing:CURVA });
  const d = antes.y - sh.getBoundingClientRect().top; if (isDesk() || Math.abs(d) < 2) return;
  sh.classList.add('crece'); /* si empieza más arriba, su color sigue por debajo del borde */
  const a = resorte(sh, d, 0); a.onfinish = a.oncancel = () => sh.classList.remove('crece');
}
/* abre la hoja con este contenido o, si ya está abierta, la repinta sin cerrarla;
   con sc (posición) la deja en ese punto, por ejemplo 0 para volver arriba o la de antes para no saltar */
function pintarHoja(h, sc){
  const sh = $('#sheet'); if (sh.hidden) return openSheet(h);
  sh.innerHTML = '<div class="grab"></div>' + h; if (sc !== undefined) sh.scrollTop = sc;
}
/* la hoja se cierra de una vez, así lo que se abra enseguida nunca la encuentra a medio cerrar.
   Lo que se ve bajar es una copia sin ids, datos ni toques, que se borra sola */
function closeSheet(){
  const sh = $('#sheet'), sc = $('#scrim'), reg = ATEN_REG; /* reg: la bandeja acaba de volver en este mismo toque */
  if (reg && ui.view === 'inicio') return;
  /* lo que se abrió desde Por atender, al cerrarse, deja otra vez la bandeja (atenderRegresa) */
  const vuelve = ATEN_VUELVE && !sh.hidden && !$('#atender') && ui.view === 'inicio' && ATEN_VUELVE, y1 = vuelve && sh.getBoundingClientRect().top;
  ATEN_VUELVE = null;
  if (!reg && !sh.hidden && sh.classList.contains('on')) {
    const fx = sh.cloneNode(true), y = sh.scrollTop;
    for (const x of [fx, ...fx.querySelectorAll('*')]) for (const n of x.getAttributeNames()) if (n === 'id' || n === 'name' || n.startsWith('data-')) x.removeAttribute(n);
    fx.classList.add('sheet-out'); fx.setAttribute('aria-hidden', 'true'); fx.inert = true;
    sh.after(fx); fx.scrollTop = y;
    const y0 = new DOMMatrix(getComputedStyle(sh).transform).m42, a = isDesk() ? null : resorte(fx, y0, fx.offsetHeight + 40, Math.min(HOJA_V, 3), { queda:true, fuera:true }); HOJA_V = 0;
    if (a) a.onfinish = () => fx.remove();
    else { requestAnimationFrame(() => { fx.style.transform = ''; fx.classList.remove('on'); }); setTimeout(() => fx.remove(), 420); }
  }
  sh.innerHTML = ''; sh.className = 'sheet'; sh.style.transform = '';
  F = null; SM = null; BF = null; MF = null; RF = null; PF = null; IF = null; CQ = null; CQ_RET = null; MOV_ATRAS = []; if (REC) { try { REC.stop(); } catch (_) {} REC = null; }
  if (vuelve) return atenderRegresa(vuelve, y1);
  sh.hidden = true; sc.classList.remove('on');
  clearTimeout(SHEET_T); SHEET_T = setTimeout(() => { if (sh.hidden) sc.hidden = true; }, 360);
  if (document.body.classList.contains('lock')) { document.body.classList.remove('lock'); document.body.style.top = ''; window.scrollTo(0, LOCKY); }
}
function lastAccount(){ return S.lastAccount && accById(S.lastAccount) ? S.lastAccount : (S.accounts.find(a => !a.hidden) || {}).id; }
function txForm(t, tipo){
  ui.delArm = false;
  /* la parte ajena se edita desde su gasto */
  if (t && t.src === 'ajena' && t.grp) t = S.transactions.find(x => x.grp === t.grp && x.type === 'gasto') || t;
  /* el 4x1000 se cambia o se quita desde el movimiento que lo causó */
  if (t && t.src === 'gmf') t = S.transactions.find(x => x.id === t.auto) || t;
  /* lo que asumiste de una deuda se ve y se deshace en el detalle de esa deuda */
  if (t && t.src === 'asumida' && S.transactions.some(x => x.id === t.auto)) return deudaVerSheet(t.auto);
  if (t) { const c = cat(t.categoryId);
    F = { id:t.id, type:t.type, amount:t.amount, date:t.date, note:t.note || '', accountId:t.accountId, toAccountId:t.toAccountId || null,
      parent: c ? (c.parentId || c.id) : null, sub: c && c.parentId ? c.id : null, pending:!!t.pending, fund:t.fund || null };
    if (t.grp) { const all = S.transactions.filter(x => x.grp === t.grp && x.id !== t.id && x.type === t.type), sib = t.type === 'gasto' ? excCargar(t, all) : all;
      F.grp = t.grp; F.amount += all.filter(x => !sib.includes(x)).reduce((a, x) => a + x.amount, 0); F.parts = sib.map(x => ({ id:x.id, cat:x.categoryId || '', acc:x.accountId, fund:x.fund || null, amount:x.amount })); F.amount += sib.reduce((a, x) => a + x.amount, 0);
      F.splitMode = F.parts.length ? 'multi' : null;
      /* si las partes y la principal valen lo mismo (con diferencia de redondeo), sigue en partes iguales */
      const vs = F.parts.map(x => x.amount).concat(F.amount - partsSum()); F.igual = Math.max(...vs) - Math.min(...vs) <= vs.length; }
    ajenaCargar(t);
  } else F = { id:null, type:TIPOS[tipo] && tipo !== 'ajuste' ? tipo : 'gasto', amount:0, date:iso(new Date()), note:'', accountId:lastAccount(), toAccountId:null, parent:null, sub:null };
  F.catOpen = !F.parent; F.expand = null;
  drawForm(); setTimeout(() => { const i = $('#f-amt'); if (i && !t) i.focus(); }, 320); /* cuando la hoja ya terminó de subir */
}
/* Más opciones sigue abierto mientras se llena el formulario */
document.addEventListener('toggle', e => { if (F && e.target.classList && e.target.classList.contains('masop')) F.masOpen = e.target.open; }, true);
/* la nota crece con el texto */
function notaAlto(el){ if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
document.addEventListener('input', e => { if (e.target.id === 'f-note') notaAlto(e.target); });
document.addEventListener('keydown', e => { if (e.target.id === 'f-note' && e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }); /* Enter termina la nota */
function drawForm(){
  ajenaIgual(Math.abs(F.amount || 0)); splitIgual();
  const types = ['gasto', 'ingreso', 'transferencia'].concat(F.type === 'ajuste' ? ['ajuste'] : []).map(k => [k, TIPOS[k].nombre]);
  /* cada cuenta con su saldo de hoy; los bolsillos junto a su cuenta */
  const fb = balances();
  const accChips = (key) => { const l = cuentasElegibles(fb, F[key]), extra = S.accounts.filter(a => a.id === F[key] && !l.includes(a) && !esDeuda(a));
    return '<div class="cgrid">' + l.concat(extra).map(a => cuentaTile(a, 'data-fa="' + key + '" data-id="' + esc(a.id) + '"', F[key] === a.id, fb)).join('') + '</div>'; };
    let h = '<div class="sheet-h"><b id="sheet-title" class="ttl"><span class="tbadge">' + tipoIcono(F.type) + '</span>' + (F.id ? TIPOS[F.type].editar : TIPOS[F.type].nuevo) + '</b>' + (F.id ? '' : '<button class="pill solid" id="go-smart" type="button" aria-label="Anotar escribiendo">✦ Escribir</button>') + '<button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="txf" novalidate>';
  /* pestañas de tipo con un indicador que se desliza; el resto del formulario es la "página" que se mueve con el dedo */
  h += '<div class="seg tabs" role="group" aria-label="Tipo" style="--n:' + types.length + ';--i:' + types.findIndex(([k]) => k === F.type) + '"><i class="seg-ind" aria-hidden="true"></i>' +
    types.map(([k, l]) => '<button type="button" data-ft="' + k + '" aria-pressed="' + (F.type === k) + '">' + l + '</button>').join('') + '</div><div class="fpage">';
  h += freqChips();
  h += '<div class="amount"><span>' + (F.type === 'ajuste' ? (F.amount < 0 ? '−' : '+') : TIPOS[F.type].signo) + '$' + '</span><input id="f-amt" class="num" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (F.amount ? nf.format(Math.abs(F.amount)) : '') + '" aria-label="Valor"></div><div class="err" id="f-err"></div>';
  let mas = '', masOn = false; /* lo menos usado va plegado al final, en "Más opciones"; se abre solo si algo de eso está activo */
  if (F.type === 'gasto' || F.type === 'ingreso') {
    const g = F.type === 'gasto', m = F.splitMode; /* gastos e ingresos se pueden dividir en varias categorías */
    const tog = !excMonto() ? '<button type="button" class="xtog" data-xmode aria-pressed="' + !!m + '">' + (m ? '✕ No dividir' : '÷ Dividir') + '</button>' : '';
    h += '<div class="field"><div class="lrow"><span class="label">Categoría</span>' + tog + '</div>' + catPicker();
    h += formBud() + semForm();
    /* las partes van justo debajo de la categoría principal */
    if (m) h += '</div>' + splitField() + '<div>';
    const deu = g && esDeuda(accById(F.accountId));
    /* dividido: cada fila trae su cuenta, así que aquí solo se resume de dónde sale la plata */
    h += m ? '</div><div class="field"><span class="label">' + (g ? 'Sale de' : 'Llega a') + '</span><div class="xres" id="f-xres">' + splitCuentas() + '</div></div>' + (g ? fundField() : '')
      : '</div><div class="field"><span class="label">Cuenta</span>' + (deu ? deudaNota() : accChips('accountId')) + (g ? porOtroBtn() : '') + '</div>' + (deu ? '' : fundField() + excField());
    if (g) mas = (m ? '' : deudaToggle()) + (deu ? '' : ajenaField());
    masOn = deu || !!F.pending || (g && !!(F.ajena && F.ajena.on));
    mas += '<button type="button" class="pill pendt" id="f-pend" aria-pressed="' + !!F.pending + '">' + (F.pending ? '◐ Valor aproximado: por confirmar' : '◐ ¿No recuerdas el valor exacto? Márcalo por confirmar') + '</button>';
  } else if (F.type === 'transferencia') {
    const deu = esDeuda(accById(F.toAccountId));
    h += '<div class="field"><span class="label">Desde</span>' + accChips('accountId') + '</div><div class="field"><span class="label">Hacia</span>' + (deu ? deudaNota() : accChips('toAccountId')) + deudaToggle() + '</div>' + (deu ? deudaRubro() + deudaTcNota() : '');
  } else {
    h += '<div class="field"><span class="label">Cuenta</span>' + accChips('accountId') + '</div><div class="seg" role="group" aria-label="Sentido del ajuste"><button type="button" data-sign="1" aria-pressed="' + (F.amount >= 0) + '">Sumar al saldo</button><button type="button" data-sign="-1" aria-pressed="' + (F.amount < 0) + '">Restar al saldo</button></div>';
  }
  h += gmfCaja();
  /* la nota va a lo ancho y crece con el texto, para leerla completa al abrir el movimiento */
  h += '<div class="field"><label class="label" for="f-note">Nota</label><textarea class="inp fnote" id="f-note" rows="1" autocomplete="off" placeholder="' + (esDeuda(accById(F.toAccountId)) ? 'Qué fue, para acordarte' : 'Opcional') + '">' + esc(F.note) + '</textarea>' + notasChips() + '</div>' +
    '<div class="field"><label class="label" for="f-date">Fecha</label><input class="inp" type="date" id="f-date" value="' + F.date + '"></div>';
  if (mas) h += '<details class="howto masop"' + (masOn || F.masOpen ? ' open' : '') + '><summary>Más opciones</summary><div class="masop-in">' + mas + '</div></details>';
  h += '<p class="saldo-av" id="f-saldo" role="alert" hidden></p><button class="btn accent block" type="submit" id="f-go">' + (F.id ? (F.pending ? 'Guardar' : 'Guardar cambios') : 'Registrar') + '</button>';
  if (F.id) h += '<button class="btn block ' + (ui.delArm ? 'danger' : 'ghost') + '" type="button" id="f-del">' + (ui.delArm ? 'Toca otra vez para eliminar' : (F.grp ? 'Eliminar el ' + F.type + ' completo' : 'Eliminar movimiento')) + '</button>';
  h += '</div></form>';
  pintarHoja(h);
  { const cl = $('#sheet').classList; cl.remove('t-gasto', 't-ingreso', 't-transferencia', 't-ajuste'); cl.add('t-' + F.type); }
  notaAlto($('#f-note'));
}
/* selector de categoría estilo cuadrícula: la principal abre sus subcategorías debajo de su fila.
   k: prefijo de los data-* ('f' en el formulario, 'rv' + índice en la revisión de IA) */
function gridPicker(type, parent, sub, open, expand, k){
  const at = (n, v) => 'data-' + n + '="' + esc(v) + '" data-k="' + k + '"';
  const pc = parent ? cat(parent) : null, sc = sub ? cat(sub) : null;
  if (pc && !open) return '<button type="button" class="csel" ' + at('gopen', '1') + '><span class="em">' + esc((sc && sc.emoji) || pc.emoji || '•') + '</span><b>' + esc(pc.name + (sc ? ' › ' + sc.name : '')) + '</b><span class="ch">Cambiar</span></button>';
  const parents = S.categories.filter(c => !c.parentId && c.type === type && (!c.hidden || c.id === parent));
  const subsOf = id => S.categories.filter(c => c.parentId === id && (!c.hidden || c.id === sub));
  const tile = (c, attrs, pressed, extra, chev) => '<button type="button" class="ctile" ' + attrs + ' aria-pressed="' + pressed + '"' + (extra || '') + '><span class="em">' + esc(c.emoji || '•') + '</span><span class="nm">' + esc(c.name) + '</span>' + (chev ? '<span class="chev">' + (expand === c.id ? '▲' : '▼') + '</span>' : '') + '</button>';
  const ix = parents.findIndex(c => c.id === expand), end = ix < 0 ? -1 : Math.min(parents.length - 1, ix - ix % 3 + 2);
  let h = '<div class="cgrid">';
  parents.forEach((c, i) => { const hs = subsOf(c.id).length > 0;
    h += tile(c, at('gp', c.id), parent === c.id && !hs, hs ? ' aria-expanded="' + (expand === c.id) + '"' : '', hs);
    if (i === end) { const p0 = parents[ix];
      h += '<div class="csubs">' + tile({ emoji:p0.emoji, name:'Solo ' + p0.name }, at('gsel', p0.id), parent === p0.id && !sub) +
        subsOf(p0.id).map(s => tile(s, at('gs', s.id), sub === s.id)).join('') + '</div>'; }
  });
  return h + '</div>';
}
function catPicker(){ return gridPicker(F.type, F.parent, F.sub, F.catOpen || !F.parent, F.expand, 'f'); }
/* aplica un toque de la cuadrícula a un estado { parent, sub, open, expand } */
function gridTap(st, d){
  if (d.gp) { if (S.categories.some(c => c.parentId === d.gp && !c.hidden)) { st.expand = st.expand === d.gp ? null : d.gp; return; } st.parent = d.gp; st.sub = null; st.open = false; st.expand = null; return; }
  if (d.gsel) { st.parent = d.gsel; st.sub = null; st.open = false; st.expand = null; return; }
  if (d.gs) { st.sub = d.gs; st.parent = (cat(d.gs) || {}).parentId || st.parent; st.open = false; st.expand = null; return; }
  if (d.gopen) { st.open = true; st.expand = st.parent; }
}
/* gasto o ingreso dividido: la parte principal es la de arriba (categoría y cuenta elegidas) y se queda con lo que
   no asignes a las demás partes. Cada parte se guarda como un movimiento propio con el mismo grp. */
const partsSum = () => (F.parts || []).reduce((a, p) => a + (p.amount || 0), 0);
/* valor de la parte principal: lo que no se llevan las demás */
function splitMainTxt(){ const rest = Math.abs(F.amount) - ajenaMonto() - partsSum(); return '<span class="' + (rest < 0 ? 'neg' : '') + '">' + (rest < 0 ? '−' + money(-rest) : money(rest)) + '</span>'; }
/* Gasto dividido: la categoría principal más una o varias partes (cada una con su categoría, cuenta y valor).
   Por defecto el total se reparte en partes iguales y se recalcula al cambiar el valor o agregar partes;
   escribir el valor de una parte pasa a valores exactos, y la principal se queda con lo que falte. */
function splitIgual(){
  if (!F || !F.splitMode || !F.igual || !(F.parts || []).length) return;
  const each = Math.floor((Math.abs(F.amount) - ajenaMonto()) / (F.parts.length + 1));
  F.parts.forEach(p => p.amount = each);
}
/* cuánto sale de cada cuenta en un gasto dividido */
function splitCuentas(){
  const m = {}; const add = (acc, v) => { if (acc) m[acc] = (m[acc] || 0) + v; };
  add(F.accountId, Math.abs(F.amount) - ajenaMonto() - partsSum()); (F.parts || []).forEach(p => add(p.acc, p.amount || 0));
  return Object.entries(m).map(([acc, v]) => '<span><b>' + esc(accShort(acc)) + '</b> ' + money(v) + '</span>').join('');
}
/* lista de partes: una fila por categoría (emoji, nombre, cuenta, valor). La categoría de cada parte se elige
   tocando su nombre; el selector se abre debajo de la lista, uno a la vez. La fila 1 es la categoría de arriba. */
function splitField(){
  if (!(F.parts || []).length) return '';
  const accOpts = sel => S.accounts.filter(a => (!a.hidden && !esDeuda(a)) || a.id === sel).map(a => '<option value="' + esc(a.id) + '"' + (sel === a.id ? ' selected' : '') + '>' + esc(accShort(a.id)) + '</option>').join('');
  /* parte pagada con la tarjeta: con qué bolsillo se paga, para que una parte salga del presupuesto y otra de un ahorro */
  const fondo = (p, i) => { const c = cardOf(p.acc), pk = cardPocket(c); if (F.type !== 'gasto' || !pk) return '';
    return '<span class="xacc"><select class="xsub" data-xfund="' + i + '" aria-label="Con qué se paga la parte ' + (i + 2) + '">' + fondosTc(pk).map(a => '<option value="' + esc(a.id) + '"' + ((p.fund || pk) === a.id ? ' selected' : '') + '>con ' + esc(accShort(a.id)) + '</option>').join('') + '</select></span>'; };
  const c0 = cat(F.sub || F.parent), abierta = F.parts.findIndex(p => p._open || !p.cat);
  let h = '<div class="field split"><div class="lrow"><span class="label">Dividido en ' + (F.parts.length + 1) + ' partes</span>' +
    '<div class="seg sm" role="group" aria-label="Cómo repartir"><button type="button" data-xigual="1" aria-pressed="' + !!F.igual + '">Iguales</button><button type="button" data-xigual="0" aria-pressed="' + !F.igual + '">Exactos</button></div></div><div class="xlist">';
  h += '<div class="xrow main"><span class="em">' + esc((c0 && c0.emoji) || '•') + '</span><div class="xt"><b class="xname">' + esc(c0 ? c0.name : 'Categoría de arriba') + '</b><span class="xacc"><select class="xsub" data-xacc="main" aria-label="Cuenta de la parte 1">' + accOpts(F.accountId) + '</select></span></div><b class="num xv" id="f-rest">' + splitMainTxt() + '</b><span></span></div>';
  F.parts.forEach((p, i) => { const c = cat(p.cat);
    h += '<div class="xrow' + (i === abierta ? ' on' : '') + '"><span class="em">' + esc((c && c.emoji) || '＋') + '</span><div class="xt"><button type="button" class="xname' + (c ? '' : ' vacio') + '" data-xpick="' + i + '">' + esc(c ? c.name : 'Elige la categoría') + '</button>' +
      '<span class="xacc"><select class="xsub" data-xacc="' + i + '" aria-label="Cuenta de la parte ' + (i + 2) + '">' + accOpts(p.acc) + '</select></span>' + fondo(p, i) + '</div>' +
      '<input class="num xv" inputmode="numeric" autocomplete="off" placeholder="$ 0" data-xamt="' + i + '" value="' + (p.amount ? nf.format(p.amount) : '') + '" aria-label="Valor de la parte ' + (i + 2) + '">' +
      '<button type="button" class="xdel" data-xdel="' + i + '" aria-label="Quitar esta parte">✕</button></div>';
  });
  if (abierta >= 0) { const p = F.parts[abierta], c = cat(p.cat);
    h += '<div class="xpick">' + gridPicker(F.type, c ? (c.parentId || c.id) : null, c && c.parentId ? c.id : null, true, p._expand || null, 'x' + abierta) + '</div>'; }
  return h + '<button type="button" class="xadd" data-xadd>+ Agregar categoría</button></div></div>';
}
/* cambia el tipo del formulario conservando el valor escrito */
function cambiarTipo(tipo){
  syncForm(); if (F.type === tipo) return drawForm();
  F.type = tipo; F.parts = []; F.splitMode = null; if (tipo !== 'gasto') F.ajena = null; /* las partes llevan categorías del tipo anterior */ F.parent = null; F.sub = null; F.catOpen = true; F.expand = null;
  if (tipo !== 'ajuste') F.amount = Math.abs(F.amount);
  if (esDeuda(accById(F.accountId))) F.accountId = F.prevAcc || lastAccount();
  if (esDeuda(accById(F.toAccountId))) F.toAccountId = null;
  drawForm();
}
/* deslizar a los lados en la hoja de registro pasa entre Gasto, Ingreso y Transferencia como páginas.
   No arranca sobre campos de texto ni cuadrículas de categorías y cuentas, para no cambiar de página al elegir algo. */
(() => {
  const PAG = ['gasto', 'ingreso', 'transferencia'];
  let x0 = null, y0 = 0, dx = 0, on = false, t0 = 0;
  const pg = () => $('#txf .fpage'), ind = () => $('#txf .seg-ind');
  const idx = () => PAG.indexOf(F.type);
  const hoja = $('#sheet');
  hoja.addEventListener('touchstart', e => {
    x0 = null; if (!F || !pg() || idx() < 0 || e.touches.length > 1) return;
    if (e.target.closest('input,textarea,select,.cgrid,.csubs')) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; on = false; t0 = Date.now();
  }, { passive:true });
  hoja.addEventListener('touchmove', e => {
    if (x0 === null) return; const t = e.touches[0]; dx = t.clientX - x0; const dy = t.clientY - y0;
    if (!on) { if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { x0 = null; return; } if (Math.abs(dx) > 12) { on = true; pg().style.transition = ind().style.transition = 'none'; } else return; }
    e.preventDefault();
    const i = idx(), borde = (dx > 0 && i === 0) || (dx < 0 && i === PAG.length - 1), w = pg().offsetWidth || window.innerWidth;
    const d = borde ? dx / 4 : dx; /* en la primera y la última página el gesto se resiste */
    pg().style.transform = 'translateX(' + d + 'px)'; pg().style.opacity = String(1 - Math.min(.5, Math.abs(d) / w));
    ind().parentNode.style.setProperty('--i', String(i - d / w));
  }, { passive:false });
  const end = () => {
    if (x0 === null) return; x0 = null; if (!on) return; on = false;
    const i = idx(), w = pg().offsetWidth || window.innerWidth, v = Math.abs(dx) / Math.max(1, Date.now() - t0);
    const j = (Math.abs(dx) > w * 0.25 || (v > 0.4 && Math.abs(dx) > 40)) ? i + (dx < 0 ? 1 : -1) : i;
    const p = pg(), n = ind(); p.style.transition = 'transform .16s ease-out, opacity .16s'; n.style.transition = '';
    if (j === i || j < 0 || j >= PAG.length) { p.style.transition = 'transform .4s ' + CURVA + ', opacity .2s'; p.style.transform = ''; p.style.opacity = ''; n.parentNode.style.setProperty('--i', String(i)); return; }
    n.parentNode.style.setProperty('--i', String(j));
    p.style.transform = 'translateX(' + (dx < 0 ? -w : w) * .6 + 'px)'; p.style.opacity = '0';
    setTimeout(() => {
      cambiarTipo(PAG[j]);
      const q = pg(); if (!q) return; /* la nueva página entra desde el lado contrario */
      if (puedeMover(q)) { resorte(q, (dx < 0 ? w : -w) * .35, 0, 0, { eje:'X' }); q.animate([{ opacity:0 }, { opacity:1 }], { duration:220, easing:'ease-out' }); }
    }, 140);
  };
  hoja.addEventListener('touchend', end, { passive:true });
  hoja.addEventListener('touchcancel', end, { passive:true });
})();
function readAmt(){ return leerPesos($('#f-amt').value); }
function syncForm(){ const a = $('#f-amt'); if (!a) return; const v = readAmt(); F.amount = F.type === 'ajuste' && F.amount < 0 ? -v : v; F.date = $('#f-date').value || F.date; F.note = $('#f-note').value;
  ajenaSync(); }
function submitForm(){
  syncForm();
  const err = m => { $('#f-err').textContent = m; };
  if (!F.amount) return err('Escribe el valor.');
  if ((F.type === 'gasto' || F.type === 'ingreso') && !F.parent) return err('Elige una categoría.');
  if (!F.accountId) return err('Elige una cuenta.');
  if (F.type === 'transferencia' && (!F.toAccountId || F.toAccountId === F.accountId)) return err('Elige una cuenta de destino distinta.');
  ajenaIgual(Math.abs(F.amount)); splitIgual();
  const parts = F.type === 'gasto' || F.type === 'ingreso' ? (F.parts || []) : [];
  if (parts.length) {
    if (parts.some(p => !p.amount)) return err('Escribe el valor de cada parte o quítala.');
    if (parts.some(p => !p.cat)) return err('Elige la categoría de cada parte o quítala.');
    if (Math.abs(F.amount) - ajenaMonto() - partsSum() <= 0) return err('Las partes suman todo el ' + F.type + ': deja algo para ' + ((cat(F.sub || F.parent) || {}).name || 'la categoría de arriba') + ' o quita una parte.');
  }
  const aj = F.type === 'gasto' && !esDeuda(accById(F.accountId)) ? ajenaMonto() : 0;
  if (F.type === 'gasto' && F.ajena && F.ajena.on && !esDeuda(accById(F.accountId))) {
    if (F.ajena.ps.some(p => !p.monto)) return err(F.ajena.ps.length > 1 ? 'Escribe cuánto le toca a cada persona, o quita esa opción.' : 'Escribe cuánto era de la otra persona, o quita esa opción.');
    if (Math.abs(F.amount) - aj - partsSum() <= 0) return err('Las partes de los demás no pueden ser todo el gasto.');
    if (F.ajena.ps.some(p => p.devuelto && !p.abonos && !p.acc)) return err('Elige a qué cuenta te llegó lo de cada persona que ya te pagó.');
  }
  { const e = deudaCambioErr(Math.abs(F.amount) - partsSum() - excMonto() - aj); if (e) return err(e); }
  { const c = saldoCortoForm(); if (c && F.saldoOk !== c.firma) { F.saldoOk = c.firma; return saldoMostrar(c); } }
  const t = { id: F.id || uid(), type:F.type, amount: F.type === 'ajuste' ? F.amount : Math.abs(F.amount), date:F.date, ts:Date.now(), accountId:F.accountId, note:notaCanon(F.note) };
  if (F.type === 'gasto' || F.type === 'ingreso') t.categoryId = F.sub || F.parent;
  if (F.type === 'transferencia') { t.toAccountId = F.toAccountId; if (F.parent && esDeuda(accById(F.toAccountId))) t.categoryId = F.parent; }
  if (F.pending && (F.type === 'gasto' || F.type === 'ingreso')) t.pending = true;
  if (F.type === 'gasto' && F.fund && cardOf(F.accountId)) t.fund = F.fund;
  const exA = excMonto(), grp = parts.length || exA || aj ? (F.grp || uid()) : null;
  if (grp) { t.grp = grp; t.amount = Math.abs(F.amount) - partsSum() - exA - aj; }
  if (!F.id && !F.dupOk && S.transactions.some(x => x.type === t.type && x.amount === t.amount && x.date === t.date && x.accountId === t.accountId)) {
    F.dupOk = true; return err('Ya tienes un movimiento igual ese día en esta cuenta. Si es otro distinto, toca Guardar otra vez.'); }
  const i = S.transactions.findIndex(x => x.id === t.id), viejo = i >= 0 ? S.transactions[i] : null;
  if (i >= 0) { const o = S.transactions[i]; t.ts = o.ts || t.ts; if (o.src) t.src = o.src; if (o.auto) t.auto = o.auto; if (o.pending && t.type === 'transferencia') t.pending = true; S.transactions[i] = t; } else S.transactions.push(t);
  syncFund(t);
  if (t.src === 'deuda') syncCobroTc(t, !!viejo && viejo.toAccountId !== t.toAccountId); /* cobro de algo pagado con la tarjeta */
  if (grp || F.grp) { /* partes del gasto o ingreso dividido: crea, actualiza y borra las que quitaste */
    const keep = new Set([t.id]);
    for (const p of parts) { const x = { id:p.id || uid(), type:t.type, amount:p.amount, date:t.date, ts:t.ts, accountId:p.acc, categoryId:p.cat, note:t.note, grp };
      if (t.type === 'gasto' && p.fund && cardOf(p.acc)) x.fund = p.fund;
      if (t.pending) x.pending = true; keep.add(x.id);
      ponTx(x); syncFund(x); }
    excGuardar(t, grp, keep);
    ajenaGuardar(t, aj ? F.ajena : null, keep, F.grp);
    const gone = new Set(S.transactions.filter(y => F.grp && y.grp === F.grp && !keep.has(y.id)).map(y => y.id));
    S.transactions = S.transactions.filter(y => !gone.has(y.id) && !(gone.has(y.auto) && y.pending && y.type === 'transferencia'));
  }
  if (!esDeuda(accById(F.accountId))) S.lastAccount = F.accountId;
  if (F.semana && t.type === 'gasto') semLigar(F.semana, t.id);
  gmfGuardar(t.id, F.gmfNo); sortTx(S); save();
  const wasEdit = !!F.id, ret = CQ_RET; closeSheet();
  if (ret) { render(); setTimeout(ret, 300); return toast(wasEdit ? 'Cambios guardados' : 'Registrado'); }
  const p = period(ui.offset); if (!inP(t, p)) { for (let o = -24; o <= 1; o++) { if (inP(t, period(o))) { ui.offset = o; break; } } }
  render(); { const bm = budgetMsg(t); toast(bm || (wasEdit ? 'Cambios guardados' : 'Registrado'), bm ? 3400 : 2000); }
}

function accForm(){ accEditSheet(null); } /* cuentas-editar.js */
