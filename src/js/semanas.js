/* ---------- Semanas: la cuenta de un pago que se da cada semana (la casa y el mercado) ----------
   Dice cuántas semanas van pendientes, cuáles se dieron y cuáles no hicieron falta. Sin IA y sin cambios de base:
   vive en S.settings.avisos.semana = { nombre, dia, monto, cat, desde, sem }, que se sincroniza con los avisos.
   dia es el día en que toca (0 domingo) y cierra la semana; la clave de cada semana es esa fecha (AAAA-MM-DD).
   sem guarda solo lo que él marca: { [clave]: { e:'ok', tx } | { e:'ok' } | { e:'no' } }.
   Lo demás se calcula: un gasto de esa categoría cuya nota empieza por "Semana" cubre su semana. */
const semCfg = () => avConf().semana || null;
const semMas = (k, n) => { const d = parseISO(k); d.setDate(d.getDate() + n); return iso(d); };
const semFin = (f, dia) => semMas(f, (dia - parseISO(f).getDay() + 7) % 7); /* la fecha en que cierra la semana de f */
const semEsPago = (t, c) => { if (t.type !== 'gasto' || t.pending || !/^semana\b/.test(normP(t.note))) return false; const k = cat(t.categoryId); return !!k && (k.id === c || k.parentId === c); };
const semTxt = k => { const a = parseISO(semMas(k, -6)), b = parseISO(k); return 'del ' + (a.getMonth() === b.getMonth() ? a.getDate() : diaMes(a)) + ' al ' + diaMes(b); };
const semPend = n => plural(n, 'semana pendiente', 'semanas pendientes');

/* todas las semanas, de la más vieja a la actual, cada una con su estado: ok, no, pend o actual (todavía no se pasa).
   movs: los movimientos con que se calcula; el formulario le suma el gasto que se está escribiendo */
function semDatos(movs = S.transactions){
  const c = semCfg(); if (!c || !c.desde) return null;
  const hoy = iso(new Date()), W = [], porId = new Map(movs.map(t => [t.id, t])), usados = new Set();
  for (let k = semFin(c.desde, c.dia), n = 0; n < 520 && semMas(k, -6) <= hoy; k = semMas(k, 7), n++) W.push({ k, ini:semMas(k, -6), e:'', tx:null });
  for (const w of W) { const m = (c.sem || {})[w.k]; if (!m) continue;
    const t = m.tx ? porId.get(m.tx) : null; if (m.tx && !t) continue; /* borraste ese gasto: la semana vuelve a quedar pendiente */
    w.e = m.e; w.tx = t; w.mano = true; if (t) usados.add(t.id); }
  /* cada pago va a su semana. Uno del primer o segundo día cubre la anterior si estaba pendiente; uno de más, la pendiente más cercana */
  const libre = w => w && !w.e;
  for (const t of movs.filter(t => W.length && t.date >= W[0].ini && !usados.has(t.id) && semEsPago(t, c.cat)).sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0))) {
    const i = W.findIndex(w => t.date <= w.k); if (i < 0) continue;
    const d = libre(W[i - 1]) && t.date <= semMas(W[i].ini, 1) ? W[i - 1] : W.slice(0, i + 1).reverse().find(libre);
    if (d) { d.e = 'ok'; d.tx = t; }
  }
  for (const w of W) if (!w.e) w.e = w.k < hoy ? 'pend' : 'actual';
  const pend = W.filter(w => w.e === 'pend');
  return { c, W, pend, usados:new Set(W.filter(w => w.tx).map(w => w.tx.id)), monto:c.monto || semUsual(W.filter(w => w.tx).map(w => w.tx.amount)), hoy };
}
/* lo que suele dar: el valor del medio de los últimos cuatro pagos, en miles */
const semUsual = l => { const s = l.slice(-4).sort((a, b) => a - b); return s.length ? Math.round(s[s.length >> 1] / 1000) * 1000 : 0; };
/* si ya registra un gasto "Semana N", propone la cuenta con su categoría, su día y desde el primero (máximo medio año) */
function semPropuesta(){
  const hoy = iso(new Date()), l = S.transactions.filter(t => t.type === 'gasto' && t.date >= semMas(hoy, -182) && t.categoryId && /^semana\b/.test(normP(t.note)));
  const masUsado = v => { const n = {}; v.forEach(x => n[x] = (n[x] || 0) + 1); return (Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [])[0]; };
  const c = masUsado(l.map(t => (parentOf(cat(t.categoryId)) || {}).id || '').filter(Boolean)), m = l.filter(t => semEsPago(t, c)).sort((a, b) => a.date.localeCompare(b.date));
  const dia = m.length ? +masUsado(m.map(t => parseISO(t.date).getDay())) : 0;
  return { n:m.length, nombre:c && m.length ? cat(c).name : 'Casa y mercado', dia, monto:semUsual(m.map(t => t.amount)), cat:m.length ? c : '', desde:m.length ? m[0].date : semMas(hoy, -parseISO(hoy).getDay()) };
}

/* ----- en pantalla ----- */
const SEM_E = { ok:['✓', 'Dada'], no:['–', 'No hizo falta'], pend:['!', 'Pendiente'], actual:['•', 'En curso'] };
const semEstado = (w, hoy) => w.e === 'actual' && w.k === hoy ? 'Toca hoy' : w.e === 'ok' && w.tx ? 'Dada el ' + diaMes(parseISO(w.tx.date)) : SEM_E[w.e][1];
const semMarca = w => '<i class="sem-i ' + w.e + '" aria-hidden="true">' + SEM_E[w.e][0] + '</i>';
/* tarjeta de Inicio: cuántas van pendientes, las últimas semanas y la más vieja por resolver */
function semanasCard(){
  try {
    const D = semDatos();
    if (!D) { if (avConf().semanaNo || S.demo) return ''; const p = semPropuesta(); if (p.n < 3) return '';
      return '<section class="card"><div class="card-h"><h2>¿Llevo la cuenta de tus semanas?</h2></div><p class="insight">Vi que cada semana registras un pago en <b>' + esc(p.nombre) + '</b>. Puedo decirte cuántas llevas pendientes.</p>' +
        '<div class="two"><button class="btn" type="button" data-semcfg>Sí, llévala</button><button class="btn ghost" type="button" data-semnunca>No, gracias</button></div></section>'; }
    const n = D.pend.length, u = D.W[D.W.length - 1], w = n ? D.pend[0] : u && u.k === D.hoy && u.e === 'actual' ? u : null;
    return '<section class="card sem"><div class="card-h"><h2>' + esc(D.c.nombre) + '</h2><button class="pill" type="button" data-semver>Ver semanas</button></div>' +
      '<div class="sem-n"><b class="' + (n ? 'warn' : 'pos') + '">' + (n ? semPend(n) : 'Al día ✓') + '</b>' + (n && D.monto ? '<span class="num">≈ ' + money(n * D.monto) + '</span>' : '') + '</div>' +
      '<div class="sem-l">' + D.W.slice(-6).map(x => '<button type="button" data-sem="' + x.k + '" aria-label="Semana ' + semTxt(x.k) + ': ' + semEstado(x, D.hoy) + '">' + semMarca(x) + '<small>' + diaMes(parseISO(x.k)) + '</small></button>').join('') + '</div>' +
      (w ? '<div class="sem-p"><span>' + (w.e === 'actual' ? 'Hoy toca la semana ' + semTxt(w.k) : '¿Qué pasó con la semana ' + semTxt(w.k) + '?') + '</span><div><button class="pill solid" type="button" data-sem="' + w.k + '">Ya la di</button><button class="pill" type="button" data-semno="' + w.k + '">No hizo falta</button></div></div>' : '') + '</section>';
  } catch (e) { console.warn('semanas', e); return ''; } /* si algo falla aquí, Inicio abre igual */
}
const semCab = t => '<div class="sheet-h"><b id="sheet-title">' + esc(t) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div>';
function semanasHoja(){
  const D = semDatos(); if (!D) return semAjustes();
  const n = D.pend.length, cta = e => D.W.filter(w => w.e === e).length;
  openSheet(semCab(D.c.nombre) + '<div class="form"><section class="card glow"><span class="label">Desde el ' + diaMes(parseISO(D.W[0].ini)) + '</span><div class="tile-v ' + (n ? 'warn' : '') + '">' + (n ? semPend(n) : 'Al día ✓') + '</div>' +
    '<span class="tile-s">' + (n && D.monto ? '≈ ' + money(n * D.monto) + ' · ' : '') + plural(cta('ok'), 'dada', 'dadas') + ' · ' + cta('no') + ' sin necesidad</span></section>' +
    '<div>' + D.W.slice().reverse().map(w => '<button type="button" class="row" data-sem="' + w.k + '">' + semMarca(w) + '<div class="rmain"><b>Semana ' + semTxt(w.k) + '</b><span' + (w.e === 'pend' ? ' class="warn"' : '') + '>' + semEstado(w, D.hoy) + '</span></div>' +
      (w.tx ? '<div class="ramt num"><span class="gas">' + money(w.tx.amount) + '</span></div>' : CHEV) + '</button>').join('') + '</div>' +
    '<button class="btn ghost block" type="button" data-semcfg>Ajustar</button></div>');
}
/* una semana: lo que se puede hacer según su estado */
function semanaHoja(k){
  const D = semDatos(), w = D && D.W.find(x => x.k === k); if (!w) return;
  let h = semCab('Semana ' + semTxt(k)) + '<div class="form"><section class="card glow"><span class="label">' + esc(D.c.nombre) + '</span><div class="tile-v ' + (w.e === 'pend' ? 'warn' : '') + '">' + semEstado(w, D.hoy) + '</div></section>';
  if (w.e === 'ok' || w.e === 'no') {
    if (w.tx) { h += '<div>' + txRow(w.tx) + '</div>'; const l = D.W.filter(x => x.e === 'pend' || x.e === 'actual').slice(-8);
      if (l.length) h += '<div class="field"><span class="label">¿Ese pago era de otra semana?</span><div class="chips">' + l.map(x => '<button type="button" class="chip" data-semmueve="' + k + '|' + x.k + '">' + semTxt(x.k) + '</button>').join('') + '</div></div>'; }
    else if (w.e === 'ok') h += '<p class="insight">La marcaste como dada, sin un gasto registrado.</p>';
    if (w.mano) h += '<button class="btn ghost block" type="button" data-semquita="' + k + '">Quitar lo que marqué</button>';
  } else {
    h += '<button class="btn accent block" type="button" data-sempaga="' + k + '">Registrar el pago' + (D.monto ? ' · ≈ ' + money(D.monto) : '') + '</button>';
    /* gastos de esa categoría que podrían ser este pago */
    const l = S.transactions.filter(t => t.type === 'gasto' && !D.usados.has(t.id) && t.date >= w.ini && t.amount >= (D.monto || 0) / 2 && (parentOf(cat(t.categoryId)) || {}).id === (parentOf(cat(D.c.cat)) || {}).id).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    if (l.length) h += '<div class="field"><span class="label">¿Fue alguno de estos?</span><div class="chips">' + l.map(t => '<button type="button" class="chip" data-semtx="' + k + '|' + esc(t.id) + '">' + esc((t.note || 'Sin nota').slice(0, 24)) + ' · ' + money(t.amount) + ' · ' + diaMes(parseISO(t.date)) + '</button>').join('') + '</div></div>';
    h += '<button class="btn ghost block" type="button" data-semno="' + k + '">No hizo falta esa semana</button><button class="btn ghost block" type="button" data-semok="' + k + '">Ya la di, sin registrar gasto</button>';
  }
  openSheet(h + '</div>');
}
/* activar o ajustar la cuenta */
function semAjustes(){
  const c = semCfg(), p = c || semPropuesta();
  openSheet(semCab(c ? 'Ajustar' : 'Cuenta de semanas') + '<div class="form"><div class="field"><label class="label" for="sm-nom">Nombre</label><input class="inp" id="sm-nom" value="' + esc(p.nombre) + '" autocomplete="off"></div>' +
    '<div class="field"><label class="label" for="sm-cat-m">Categoría del gasto</label>' + catMenu('sm-cat', { v:p.cat, tipo:'gasto', nada:'Elige categoría' }) + catSubfila('sm-cat') + '<span class="tile-s">Un gasto de aquí cuya nota empiece por "Semana" marca su semana solo.</span></div>' +
    '<div class="two"><div class="field"><label class="label" for="sm-dia">Toca cada</label><select class="inp" id="sm-dia">' + [1, 2, 3, 4, 5, 6, 0].map(d => '<option value="' + d + '"' + (d === p.dia ? ' selected' : '') + '>' + DIAS_LARGOS[d] + '</option>').join('') + '</select></div>' +
    '<div class="field"><label class="label" for="sm-monto">Valor usual</label><input class="inp num" id="sm-monto" inputmode="numeric" value="' + (p.monto ? nf.format(p.monto) : '') + '" placeholder="Opcional"></div></div>' +
    '<div class="field"><label class="label" for="sm-desde">Contar desde</label><input class="inp" type="date" id="sm-desde" max="' + iso(new Date()) + '" value="' + esc(p.desde) + '"><span class="tile-s">Las semanas sin pago desde esa fecha salen pendientes. Si alguna no hizo falta, la marcas.</span></div>' +
    '<p class="note" style="padding:0">Te aviso ese día y al siguiente si sigue pendiente. La hora se cambia en Ajustes › Avisos.</p>' +
    '<div class="err" id="sm-err"></div><button class="btn accent block" type="button" data-semguarda>' + (c ? 'Guardar' : 'Empezar') + '</button>' + (c ? '<button class="btn ghost block" type="button" data-semfin>Dejar de llevar la cuenta</button>' : '') + '</div>');
}
function semGuardarAjustes(){
  const err = m => { $('#sm-err').textContent = m; }, v = id => $('#sm-' + id).value.trim(), dia = +v('dia'), c = semCfg();
  if (!v('nom')) return err('Escribe un nombre.'); if (!v('cat')) return err('Elige la categoría.');
  if (!v('desde') || v('desde') > iso(new Date())) return err('Elige desde cuándo contar, hoy o antes.');
  /* si cambia el día, lo marcado pasa a la semana nueva más cercana */
  const sem = {}; for (const [k, m] of Object.entries((c && c.sem) || {})) sem[semFin(semMas(k, -3), dia)] = m;
  avGuardar(a => { a.semana = { nombre:v('nom'), dia, monto:leerPesos(v('monto')), cat:v('cat'), desde:v('desde'), sem }; delete a.semanaNo; });
  semanasHoja();
}
/* marca una semana (null quita la marca) */
const semPoner = (k, m) => avGuardar(a => { a.semana.sem = a.semana.sem || {}; if (m) a.semana.sem[k] = m; else delete a.semana.sem[k]; });
/* al guardar el gasto abierto desde una semana, queda unido a ella; lo guarda el save() del registro */
function semLigar(k, id){ const c = semCfg(); if (c) { c.sem = c.sem || {}; c.sem[k] = { e:'ok', tx:id }; } }
function semPagar(k){
  const D = semDatos(); if (!D) return; const u = D.W.filter(w => w.tx).pop(), c = cat(D.c.cat);
  txForm(null, 'gasto');
  Object.assign(F, { amount:D.monto || 0, note:semNota(D.hoy), semana:k, catOpen:!c, ...(c ? { parent:c.parentId || c.id, sub:c.parentId ? c.id : null } : {}) });
  if (u && accById(u.tx.accountId) && !accById(u.tx.accountId).hidden) F.accountId = u.tx.accountId;
  drawForm();
}
/* cómo se llama el siguiente pago: numera las semanas de cada periodo, como lo hace él (Semana 1, Semana 2...) */
function semNota(fecha, menos){
  const c = semCfg(); let o = 1; while (o > -24 && !inP({ date:fecha }, period(o))) o--;
  const p = period(o), l = S.transactions.filter(t => t.id !== menos && inP(t, p) && semEsPago(t, c.cat));
  return 'Semana ' + (Math.max(l.length, ...l.map(t => +(/^semana (\d{1,2})$/.exec(normP(t.note)) || [])[1] || 0)) + 1);
}
/* en el registro de un gasto de esa categoría: cuál fue la última semana, cómo se llama la que sigue y qué semana cubre */
function semForm(){
  const vacio = '<div id="f-sem" hidden></div>';
  try {
    const c = semCfg(); if (!c || F.type !== 'gasto' || F.splitMode || !(F.sub === c.cat || F.parent === c.cat)) return vacio;
    const otros = S.transactions.filter(t => t.id !== F.id), u = otros.filter(t => semEsPago(t, c.cat)).sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0)).pop();
    const nota = semNota(F.date, F.id), es = /^semana\b/.test(normP(F.note)), t = { id:F.id || '_', type:'gasto', amount:1, date:F.date, ts:Date.now(), categoryId:c.cat, note:nota };
    const w = semDatos(otros.concat(t)).W.find(x => x.tx && x.tx.id === t.id), k = F.semana || (w && w.k);
    return '<div class="sem-f" id="f-sem"><span>' + (u ? 'La última fue <b>' + esc(u.note) + '</b>, el ' + diaMes(parseISO(u.date)) + ' · ' + money(u.amount) : 'Aún no registras ninguna semana') + '</span>' +
      (es ? '<b>✓ ' + (k ? 'Cubre la semana ' + semTxt(k) : 'Queda como pago de semana') + '</b>'
        : '<span>Sigue la <b>' + nota + '</b>' + (k ? ', que cubre ' + semTxt(k) : '') + '</span><button type="button" class="pill solid" data-semnota="' + nota + '">Anotar como ' + nota + '</button>') + '</div>';
  } catch (e) { console.warn('semanas', e); return vacio; } /* una ayuda nunca impide registrar */
}
const semFormPinta = () => { const el = $('#f-sem'); if (el && F) el.outerHTML = semForm(); };
document.addEventListener('input', e => { if (!F || !['f-note', 'f-date'].includes(e.target.id)) return; if (e.target.id === 'f-note') F.note = e.target.value; else if (e.target.value) F.date = e.target.value; semFormPinta(); });
/* avisos de los próximos 14 días: el día que toca y el siguiente, con cuántas van */
function semAvisos(add, at){
  const D = semDatos(); if (!D) return; const n = D.pend.length, u = D.W[D.W.length - 1], antes = n ? 'Además llevas ' + semPend(n) + '.' : 'Vas al día.';
  if (n && semMas(D.pend[n - 1].k, 1) === D.hoy) add('semana', at(new Date()), D.c.nombre + ': ' + semPend(n), 'La última es la semana ' + semTxt(D.pend[n - 1].k) + '. Dala o márcala como no necesaria.');
  for (const k of [u && u.e === 'actual' ? u.k : null, u ? semMas(u.k, 7) : null].filter(Boolean)) {
    add('semana', at(parseISO(k)), 'Hoy toca ' + D.c.nombre, 'Semana ' + semTxt(k) + '.' + (k === u.k ? ' ' + antes : ''));
    if (u.e === 'actual' && k === u.k) add('semana', at(parseISO(semMas(k, 1))), D.c.nombre + ': ' + semPend(n + 1), 'Se pasó la semana ' + semTxt(k) + '. Dala o márcala como no necesaria.');
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.semnota) { if (!F) return; syncForm(); F.note = d.semnota; if (!F.amount) F.amount = (semDatos() || {}).monto || 0; return drawForm(); }
  if (d.semver !== undefined) return semanasHoja();
  if (d.sem) return semanaHoja(d.sem);
  if (d.semcfg !== undefined) return semAjustes();
  if (d.semguarda !== undefined) return semGuardarAjustes();
  if (d.semnunca !== undefined) { avGuardar(a => { a.semanaNo = true; }); return toast('Listo. Si cambias de idea, está en Plan › Recibos y pagos fijos', 3000); }
  if (d.semfin !== undefined) { if (!d.ok) { d.ok = '1'; b.textContent = 'Toca otra vez para confirmar'; return; }
    closeSheet(); avGuardar(a => { delete a.semana; a.semanaNo = true; }); return toast('Ya no llevo esa cuenta. Tus gastos siguen igual', 3000); }
  if (d.sempaga) return semPagar(d.sempaga);
  if (d.semno) { closeSheet(); semPoner(d.semno, { e:'no' }); return toast('Semana ' + semTxt(d.semno) + ': no hizo falta'); }
  if (d.semok) { closeSheet(); semPoner(d.semok, { e:'ok' }); return toast('Semana ' + semTxt(d.semok) + ': dada'); }
  if (d.semtx) { const [k, id] = d.semtx.split('|'); closeSheet(); semPoner(k, { e:'ok', tx:id }); return toast('Semana ' + semTxt(k) + ': dada'); }
  if (d.semquita) { semPoner(d.semquita, null); return semanaHoja(d.semquita); }
  if (d.semmueve) { const [de, a] = d.semmueve.split('|'), w = semDatos().W.find(x => x.k === de); closeSheet();
    avGuardar(c => { const m = c.semana.sem = c.semana.sem || {}; delete m[de]; m[a] = { e:'ok', tx:w.tx.id }; }); return toast('Ese pago quedó en la semana ' + semTxt(a)); }
});
