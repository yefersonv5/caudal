/* ---------- Editar cuentas: dónde guardas la plata ----------
   Crear y editar una cuenta en la misma hoja: nombre, si cuenta en el disponible y su lugar en la lista.
   Las tarjetas de crédito no se crean aquí: tienen su propio apartado. Si se abre una tarjeta que ya existe,
   la hoja deja ajustar de qué cuenta se paga, el día de corte y el de pago. Una tarjeta nueva se crea desde Ajustes › Cuentas o con
   el enlace de la hoja de cuenta nueva. Para qué es la cuenta (día a día, ahorro, efectivo o de paso) se elige aquí: es su grupo por dentro. Ocultar, volver a mostrar y
   eliminar (si algo la usa, primero se elige a qué cuenta pasa todo: cuentaPasar). Las cuentas no se agrupan en pantalla: el grupo se
   propone por el nombre (grupoAuto) y él lo cambia, porque la IA y algunos cálculos reconocen el efectivo y el ahorro por él.
   Una cuenta puede ir dentro de otra como subcuenta (parentAcc): solo un nivel, y nunca una tarjeta.
   Las deudas tienen su propia tarjeta en Cuentas (deudas.js). */
let AE = null;
const usoCuenta = id => S.transactions.filter(t => t.accountId === id || t.toAccountId === id || t.fund === id).length;
/* lo que impide borrar: movimientos, recibos, pagos fijos, el plan o una tarjeta que se paga desde ella */
function cuentaEnUso(id){
  const n = usoCuenta(id); if (n) return plural(n, 'movimiento', 'movimientos');
  if ((S.bills || []).some(b => b.accountId === id)) return 'un recibo';
  if ((S.recurring || []).some(r => r.accountId === id)) return 'un pago fijo';
  if ((S.plans || []).some(p => p.from === id || p.surplus === id || (p.items || []).some(i => i.acc === id))) return 'tu plan';
  if (S.accounts.some(a => a.card && a.card.pocket === id)) return 'una tarjeta que se paga desde ella';
  if ((S.settings.exc || {}).ahorro === id) return 'la regla de Excedentes';
  if (metasList().some(m => m.acc === id)) return 'una meta';
  return '';
}
/* a dónde puede pasar todo lo de una cuenta que se elimina: otra a la vista del mismo tipo (tarjeta con tarjeta), nunca una deuda */
const cuentasDestino = id => { const t = isCard(accById(id)); return S.accounts.filter(x => x.id !== id && !x.hidden && !esDeuda(x) && x.parentAcc !== id && isCard(x) === t).sort(ordenCuenta); };
/* transferencias entre las dos cuentas: al unirlas quedarían de una cuenta a sí misma, así que se quitan (el saldo total no cambia) */
const entreCuentas = (x, y) => S.transactions.filter(t => t.type === 'transferencia' && ((t.accountId === x && t.toAccountId === y) || (t.accountId === y && t.toAccountId === x)));
/* pasa todo lo de una cuenta a otra: movimientos, recibos, pagos fijos, planes (también borradores), tarjeta, metas y reglas.
   Devuelve cuántos movimientos pasaron */
function cuentaPasar(de, a){
  const fuera = new Set(entreCuentas(de, a).map(t => t.id)), cambia = (o, k) => { if (o && o[k] === de) o[k] = a; }; let n = 0;
  S.transactions = S.transactions.filter(t => !fuera.has(t.id));
  for (const t of S.transactions) { if (t.accountId === de || t.toAccountId === de) n++; cambia(t, 'accountId'); cambia(t, 'toAccountId'); cambia(t, 'fund'); }
  for (const l of [S.bills, S.recurring, metasList(), (S.inbox || []).map(x => x.item)]) for (const x of l || []) { cambia(x, 'accountId'); cambia(x, 'acc'); }
  for (const p of S.plans || []) { cambia(p, 'from'); cambia(p, 'surplus'); for (const i of p.items || []) cambia(i, 'acc');
    /* la cuenta que reparte el sueldo no puede ser también el destino: ese rubro queda sin traslado */
    if (p.surplus === p.from) p.surplus = null; for (const i of p.items || []) if (i.acc && i.acc === p.from) i.acc = null; }
  for (const c of S.accounts) cambia(c.card, 'pocket');
  for (const t of S.transactions) if (t.fund) { const c = cardOf(t.accountId); if (!c || t.fund === cardPocket(c)) delete t.fund; } /* ya sale del bolsillo que paga la tarjeta */
  cambia(S.settings.exc, 'ahorro'); cambia(S, 'lastAccount');
  for (const k in S.cardMap || {}) cambia(S.cardMap, k);
  limpiarMovHuerfanos(); return n;
}
/* grupo interno según el nombre y el tipo */
/* para qué es una cuenta: [clave, nombre, grupo que se guarda, qué cambia] */
const CTA_TIPOS = [['dia', 'Día a día', 'Cuentas', 'De aquí gastas. Cuenta en ¿Me alcanza?'],
  ['ahorro', 'Ahorro', 'Ahorro', 'Lo que pagas desde aquí no descuenta de tu presupuesto, y no cuenta como plata para gastar.'],
  ['efectivo', 'Efectivo', 'Efectivo', 'Billetes. No rinde ni cobra 4x1000, y el sobrante del mes se queda contigo.'],
  ['paso', 'De paso', 'Cuenta de paso', 'Solo apoya traslados: debe quedar vacía el día de pago.']];
const ctaTipo = g => /efectivo/i.test(g || '') ? 'efectivo' : /ahorro/i.test(g || '') ? 'ahorro' : /de paso/i.test(g || '') ? 'paso' : 'dia';
const grupoAuto = (nombre, tarjeta) => tarjeta ? 'Tarjetas' : /efectivo|billete/i.test(nombre) ? 'Efectivo' : /ahorro|cdt|bolsillo/i.test(nombre) ? 'Ahorro' : 'Cuentas';

function accEditSheet(id, madre){
  const a = id ? accById(id) : null;
  AE = a ? { id, name:a.name, apart:!!a.apart, tarjeta:isCard(a), pocket:a.card && a.card.pocket || null, cut:a.card && a.card.cut || '', due:a.card && a.card.due || '', madre:a.parentAcc || null, tipo:ctaTipo(a.group) }
         : { id:null, name:'', apart:false, tarjeta:false, pocket:null, cut:'', due:'', bal:'', tipo:'', madre:madre && accById(madre) ? madre : null };
  accEditDraw();
}
function accEditDraw(){
  const nuevo = !AE.id, a = nuevo ? null : accById(AE.id);
  const opts = S.accounts.filter(x => !x.hidden && !esDeuda(x) && !isCard(x) && x.id !== AE.id);
  const dia = (k, t) => '<div class="field"><label class="label" for="ae-' + k + '">' + t + '</label><input class="inp num" id="ae-' + k + '" inputmode="numeric" maxlength="2" value="' + esc(String(AE[k] || '')) + '" placeholder="1 a 31"></div>';
  const misSubs = AE.id ? subsDe(AE.id) : [], madres = S.accounts.filter(x => !x.hidden && !esDeuda(x) && !isCard(x) && !x.parentAcc && x.id !== AE.id).sort(ordenCuenta);
  let h = '<div class="sheet-h"><b id="sheet-title">' + (nuevo ? (AE.tarjeta ? 'Nueva tarjeta de crédito' : AE.madre ? 'Nueva subcuenta' : 'Nueva cuenta') : AE.madre ? 'Editar subcuenta' : 'Editar cuenta') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form aedit">' +
    '<div class="field"><label class="label" for="ae-name">Nombre</label><input class="inp" id="ae-name" value="' + esc(AE.name) + '" placeholder="' + (AE.tarjeta ? 'Ej. Tarjeta Lulo' : AE.madre ? 'Ej. Ahorro, Gastos del mes, Moto' : 'Ej. Nequi, Bancolombia, Efectivo') + '" autocomplete="off"></div>';
  if (AE.tarjeta) h += '<div class="field"><span class="label">¿Desde qué cuenta la pagas?</span>' + (opts.length ? '<div class="cgrid">' + opts.map(x => '<button type="button" class="ctile sm" data-aepk="' + esc(x.id) + '" aria-pressed="' + (AE.pocket === x.id) + '"><span class="nm">' + esc(accShort(x.id)) + '</span></button>').join('') + '</div>' : '<p class="note" style="padding:0">Primero crea la cuenta desde la que pagas la tarjeta.</p>') + '</div>' +
    '<div class="two">' + dia('cut', 'Día de corte') + dia('due', 'Día de pago') + '</div>' +
    '<p class="note" style="padding:0;margin:0">Lo que compres con la tarjeta queda como deuda en ella, y la app te recuerda pasar la plata a la cuenta desde la que la pagas.</p>';
  else { const tp = AE.tipo || ctaTipo(grupoAuto(AE.name));
    h += '<div class="field"><span class="label">¿Para qué es?</span><div class="chips">' + CTA_TIPOS.map(([k, t]) => '<button type="button" class="chip" data-aeuso="' + k + '" aria-pressed="' + (tp === k) + '">' + t + '</button>').join('') + '</div><span class="tile-s" id="ae-usot">' + CTA_TIPOS.find(x => x[0] === tp)[3] + '</span></div>';
    h += misSubs.length ? '' : '<div class="field"><span class="label">¿Va dentro de otra cuenta?</span><div class="chips"><button type="button" class="chip" data-aemadre="" aria-pressed="' + !AE.madre + '">No, es una cuenta</button>' +
      madres.map(x => '<button type="button" class="chip" data-aemadre="' + esc(x.id) + '" aria-pressed="' + (AE.madre === x.id) + '">Dentro de ' + esc(x.name) + '</button>').join('') + '</div>' +
      '<span class="tile-s">Una subcuenta es un bolsillo de la cuenta: por ejemplo, la parte de ahorro y la parte de gastos de tu banco.</span></div>';
    h += '<button type="button" class="pill" style="align-self:flex-start" data-aeapart aria-pressed="' + !AE.apart + '">' + (AE.apart ? '○ Apartada: no cuenta en tu disponible' : '● Cuenta en tu disponible') + '</button>' +
    '<p class="note" style="padding:0;margin:0">Apártala si es plata que no quieres tocar, como un ahorro o un CDT.</p>';
    if (AE.id && !AE.madre) { const b = balances();
      h += '<div class="field"><span class="label">Subcuentas</span>' + (misSubs.length ? '<div>' + misSubs.map((x, k) => '<div class="set deuda"' + (k ? '' : ' style="border-top:0"') + '><button class="t" data-accedit="' + esc(x.id) + '"><b>' + esc(x.name) + '</b><span>' + (x.apart ? 'Apartada · ' : '') + money(b[x.id] || 0) + '</span></button>' + ordenBtns('data-accmove', x.id, x.name, k, misSubs.length) + '</div>').join('') + '</div>' : '<p class="note" style="padding:0;margin:0">Divide esta cuenta en bolsillos, como ahorro y gastos. El total de la cuenta es la suma de todos.</p>') +
        '<button class="btn block ghost" type="button" data-accedit="" data-madre="' + esc(AE.id) + '">+ Nueva subcuenta</button></div>'; } }
  if (nuevo) h += '<div class="field"><label class="label" for="ae-bal">' + (AE.tarjeta ? 'Lo que debes hoy en la tarjeta' : 'Saldo actual') + '</label><input class="inp num" id="ae-bal" inputmode="numeric" value="' + esc(AE.bal || '') + '" placeholder="0"></div>';
  h += '<div class="err" id="ae-err"></div><button class="btn accent block" type="button" data-aego>' + (nuevo ? AE.tarjeta ? 'Crear tarjeta' : 'Crear cuenta' : 'Guardar cambios') + '</button>';
  if (nuevo && !AE.madre) h += '<button class="btn ghost block" type="button" data-aetipo="' + (AE.tarjeta ? 0 : 1) + '">' + (AE.tarjeta ? 'No, es una cuenta' : 'Es una tarjeta de crédito') + '</button>';
  if (!nuevo) { const uso = cuentaEnUso(AE.id) || (misSubs.length ? plural(misSubs.length, 'subcuenta', 'subcuentas') : ''), l = hermanas(AE.id), i = l.findIndex(x => x.id === AE.id);
    if (l.length > 1 && i >= 0) h += '<div class="field"><span class="label">Lugar en la lista: ' + (i + 1) + ' de ' + l.length + '</span><div class="two">' +
      '<button class="btn ghost" type="button" data-accmove="' + esc(AE.id) + '" data-dir="-1"' + (i ? '' : ' disabled') + '>' + ICO_SUBIR + ' Subir</button><button class="btn ghost" type="button" data-accmove="' + esc(AE.id) + '" data-dir="1"' + (i < l.length - 1 ? '' : ' disabled') + '>' + ICO_BAJAR + ' Bajar</button></div></div>';
    const mover = uso && !misSubs.length, dest = mover ? cuentasDestino(AE.id) : [], d0 = dest.find(x => x.id === AE.mover);
    if (mover && dest.length) h += '<div class="field"><label class="label" for="ae-mover">Para eliminarla, ¿a qué cuenta pasa todo?</label><select class="inp" id="ae-mover"><option value="">Elige una cuenta…</option>' +
      dest.map(x => '<option value="' + esc(x.id) + '"' + (x === d0 ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
      (d0 ? (() => { const n = entreCuentas(AE.id, d0.id).length, sal = balances()[AE.id] || 0;
        return '<span class="tile-s">Sus movimientos quedan en ' + esc(accShort(d0.id)) + ' con las mismas fechas y valores' + (sal ? ', y su saldo de ' + money(sal) + ' se junta allá' : '') + '.' +
          (n ? ' Se ' + (n === 1 ? 'quita 1 transferencia' : 'quitan ' + n + ' transferencias') + ' entre las dos, porque quedarían de la cuenta a sí misma.' : '') + ' Antes se guarda una copia en Ajustes › Cuenta y datos.</span>'; })() : '') + '</div>';
    h += '<div class="two"><button class="btn ghost" type="button" data-aehide>' + (a.hidden ? 'Volver a mostrar' : 'Ocultar') + '</button>' +
      '<button class="btn ghost' + (AE.del ? ' danger' : '') + '" type="button" data-aedel' + ((mover ? !d0 : uso) ? ' disabled' : '') + '>' + (AE.del ? '¿Seguro? Eliminar' : mover ? 'Pasar y eliminar' : 'Eliminar') + '</button></div>' +
      '<p class="note" style="padding:0;margin:0">' + (misSubs.length ? 'Para eliminarla, primero saca o elimina sus subcuentas. ' : uso ? 'La usa ' + uso + '. ' : '') + 'Ocultarla la quita de tus listas sin borrar nada.' + '</p>'; }
  h += '</div>';
  pintarHoja(h);
}
/* lo escrito sobrevive a redibujar la hoja al tocar una opción */
const aeLeer = () => { const v = id => { const el = $('#ae-' + id); return el ? el.value.trim() : null; };
  const n = v('name'), c = v('cut'), d = v('due'), b = v('bal');
  if (n !== null) AE.name = n; if (c !== null) AE.cut = c; if (d !== null) AE.due = d; if (b !== null) AE.bal = b; };
function accEditGuardar(){
  const err = m => { $('#ae-err').textContent = m; };
  if (!AE.name) return err('Escribe el nombre de la cuenta.');
  if (AE.tarjeta) AE.madre = null;
  if (S.accounts.some(x => x.id !== AE.id && !x.hidden && (x.parentAcc || null) === (AE.madre || null) && x.name.trim().toLowerCase() === AE.name.toLowerCase())) return err(AE.madre ? 'Esa cuenta ya tiene una subcuenta con ese nombre.' : 'Ya tienes una cuenta con ese nombre.');
  const dia = s => { const n = parseInt(s, 10); return n >= 1 && n <= 31 ? n : null; };
  if (AE.tarjeta) { if (!accById(AE.pocket)) return err('Elige desde qué cuenta pagas la tarjeta.');
    if (AE.cut && !dia(AE.cut)) return err('El día de corte va de 1 a 31.'); if (AE.due && !dia(AE.due)) return err('El día de pago va de 1 a 31.'); }
  let a = AE.id ? accById(AE.id) : null;
  if (!a) { a = { id:uid(), name:'', group:'', order:S.accounts.length + 1, hidden:false }; S.accounts.push(a); }
  /* el grupo solo cambia al crear o si eligió otro tipo: así no se pierde el nombre de grupo que ya traía */
  const tipo = AE.tipo || ctaTipo(grupoAuto(AE.name));
  if (AE.tarjeta) { if (!isCard(a)) a.group = 'Tarjetas'; } else if (!AE.id || isCard(a) || !a.group || ctaTipo(a.group) !== tipo) a.group = CTA_TIPOS.find(x => x[0] === tipo)[2];
  a.name = AE.name;
  if (AE.tarjeta) { a.card = { ...(a.card || {}), pocket:AE.pocket, cut:dia(AE.cut), due:dia(AE.due) }; delete a.apart; }
  else { delete a.card; if (AE.apart) a.apart = true; else delete a.apart; }
  if (AE.madre && !AE.tarjeta) { if (a.parentAcc !== AE.madre) { const her = subsDe(AE.madre).filter(x => x.id !== a.id); a.order = her.length ? Math.max(...her.map(x => x.order || 0)) + 1 : (accById(AE.madre).order || 0) + .5; } a.parentAcc = AE.madre; } else delete a.parentAcc;
  if (!AE.id) { const v = leerPesos(AE.bal || ''); /* en una tarjeta, lo que debes queda como saldo negativo */
    if (v) S.transactions.push({ id:uid(), type:'ajuste', amount:AE.tarjeta ? -v : v, date:iso(new Date()), ts:Date.now(), accountId:a.id, note:'Saldo inicial' }); }
  /* posiciones siempre enteras (la base las guarda así): la subcuenta queda justo después de su cuenta */
  if (a.parentAcc) cuentasOrden().forEach((x, k) => { x.order = k + 1; });
  const nuevo = !AE.id, madre = AE.madre; sortTx(S); save(); AE = null;
  if (nuevo && madre) { accEditSheet(madre); render(); return toast('Subcuenta creada'); }
  closeSheet(); render(); toast(nuevo ? isCard(a) ? 'Tarjeta creada' : 'Cuenta creada' : isCard(a) ? 'Tarjeta actualizada' : 'Cuenta actualizada');
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.accedit !== undefined) { e.stopPropagation(); if (AE && el.closest('.aedit')) aeLeer(); return accEditSheet(d.accedit || null, d.madre); }
  if (d.newtc !== undefined) { e.stopPropagation(); accEditSheet(null); AE.tarjeta = true; return accEditDraw(); }
  if (d.accmove) { e.stopPropagation(); if (AE) aeLeer(); moverCuenta(d.accmove, +d.dir); if (AE && !$('#sheet').hidden) accEditDraw(); return; }
  if (!AE || !el.closest('.aedit')) return;
  e.stopPropagation(); aeLeer();
  if (d.aetipo) { AE.tarjeta = d.aetipo === '1'; return accEditDraw(); }
  if (d.aeuso) { AE.tipo = d.aeuso; const y = $('#sheet').scrollTop; accEditDraw(); $('#sheet').scrollTop = y; return; }
  if (d.aepk) { AE.pocket = d.aepk; return accEditDraw(); }
  if (d.aemadre !== undefined) { AE.madre = d.aemadre || null; return accEditDraw(); }
  if (d.aeapart !== undefined) { AE.apart = !AE.apart; return accEditDraw(); }
  if (d.aego !== undefined) return accEditGuardar();
  if (d.aehide !== undefined) { const a = accById(AE.id); a.hidden = !a.hidden; save(); AE = null; closeSheet(); render(); return toast(a.hidden ? 'Cuenta oculta' : 'Cuenta visible de nuevo'); }
  if (d.aedel !== undefined) { const uso = cuentaEnUso(AE.id), to = uso ? cuentasDestino(AE.id).find(x => x.id === AE.mover) : null;
    if (subsDe(AE.id).length || (uso && !to)) return;
    if (!AE.del) { AE.del = true; return accEditDraw(); }
    let n = 0; if (to) { copiaPrevia(); n = cuentaPasar(AE.id, to.id); }
    S.accounts = S.accounts.filter(x => x.id !== AE.id); if (S.lastAccount === AE.id) delete S.lastAccount;
    save(); AE = null; closeSheet(); render(); return toast(to ? 'Cuenta eliminada: ' + plural(n, 'movimiento pasó', 'movimientos pasaron') + ' a ' + accShort(to.id) : 'Cuenta eliminada', to ? 3500 : 2000); }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'ae-bal') pesosCampo(e.target);
  /* mientras no elija, el tipo se propone según el nombre */
  if (e.target.id === 'ae-name' && AE && !AE.id && !AE.tipo && !AE.tarjeta) { const k = ctaTipo(grupoAuto(e.target.value)); document.querySelectorAll('[data-aeuso]').forEach(b => b.setAttribute('aria-pressed', b.dataset.aeuso === k)); const n = $('#ae-usot'); if (n) n.textContent = CTA_TIPOS.find(x => x[0] === k)[3]; } });
document.addEventListener('change', e => { if (e.target.id !== 'ae-mover' || !AE) return; aeLeer(); AE.mover = e.target.value; AE.del = false; const y = $('#sheet').scrollTop; accEditDraw(); $('#sheet').scrollTop = y; });

/* ----- orden: subir o bajar una cuenta entre sus hermanas (las principales entre sí, las subcuentas dentro de su cuenta) ----- */
const hermanas = id => { const a = accById(id); return a && a.parentAcc ? subsDe(a.parentAcc) : cuentasOrden().filter(x => !madreDe(x)); };
function moverCuenta(id, dir){
  const l = hermanas(id), i = l.findIndex(x => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]]; const base = l.map(x => x.order || 0).sort((x, y) => x - y); l.forEach((x, k) => { x.order = base[k]; });
  if (!accById(id).parentAcc) cuentasOrden().forEach((x, k) => { x.order = k + 1; }); /* las principales y sus bolsillos quedan en orden seguido */
  save(); render();
}

/* ----- Ajustes › Cuentas ----- */
function cuentasAdminCard(){
  const b = balances(), vis = cuentasOrden().filter(a => !madreDe(a) && !isCard(a)), ocultas = S.accounts.filter(a => a.hidden && !esDeuda(a) && !isCard(a));
  const fila = (a, k, n, sub) => '<div class="set deuda' + (sub ? ' subacc' : '') + '"' + (k || sub ? '' : ' style="border-top:0"') + '><button class="t" data-accedit="' + esc(a.id) + '"><b>' + esc(accShort(a.id)) + '</b><span>' + (isCard(a) ? 'Tarjeta · se paga desde ' + esc(accShort(a.card.pocket)) : CTA_TIPOS.find(x => x[0] === ctaTipo(a.group))[1] + (a.apart ? ' · Apartada' : '')) + ' · ' + money(b[a.id] || 0) + '</span></button>' +
    ordenBtns('data-accmove', a.id, a.name, k, n) + '</div>';
  let h = '<section class="card"><div class="card-h"><h2>Tus cuentas</h2><button class="pill" data-accedit>Nueva cuenta</button></div>' +
    '<p class="insight">Toca una cuenta para cambiarle el nombre o el tipo. Con las flechas cambias el orden en que aparecen.</p>' +
    '<div>' + vis.map((a, k) => fila(a, k, vis.length) + subsDe(a.id).map((x, i, l) => fila(x, i, l.length, true)).join('')).join('') + '</div>';
  if (ocultas.length) h += '<div class="pgroup">Ocultas<span class="num">' + ocultas.length + '</span></div><div>' + ocultas.map((a, k) => fila(a, k, 1)).join('') + '</div>';
  const tcs = S.accounts.filter(isCard);
  return h + '<p class="note" style="padding:0">Las deudas tienen su propio apartado en Cuentas.</p></section>' +
    '<section class="card"><div class="card-h"><h2>Tarjetas de crédito</h2><button class="pill" data-newtc>Nueva tarjeta</button></div>' +
    (tcs.length ? '<div>' + tcs.map((a, i) => '<div class="set deuda"' + (i ? '' : ' style="border-top:0"') + '><button class="t" data-accedit="' + esc(a.id) + '"><b>' + esc(accShort(a.id)) + '</b><span>' + (a.hidden ? 'Oculta · ' : '') + 'Se paga desde ' + esc(accShort(a.card.pocket)) + (a.card.cut ? ' · corte el ' + a.card.cut : '') + (a.card.due ? ' · pago el ' + a.card.due : '') + '</span></button></div>').join('') + '</div>' : '<p class="insight">No tienes tarjetas. Si creas una, sus compras quedan como deuda hasta que la pagues.</p>') + '</section>';
}
