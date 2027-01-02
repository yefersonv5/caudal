/* ---------- El 4x1000 (GMF) de lo que sale del banco ----------
   Pedido de Yeferson, 2 ene 2027: su cuenta exenta es otra, así que Lulo le cobra el 0,4 % de todo lo que sale (pagos, transferencias,
   retiros y el pago de la tarjeta) y eso le descuadraba los bolsillos. No se cobra al pasar plata entre bolsillos del mismo banco ni al
   comprar con la tarjeta. Comprobado con sus cuadres del 15 al 31 dic 2026: exacto en cinco tramos.
   Cada cobro es un gasto propio (src 'gmf', auto = el movimiento que lo causó, id fijo gmf-clave-cuenta) y nunca se edita a mano:
   gmfSync() corre en cada save() y lo crea, lo corrige o lo quita según su movimiento. Con ids fijos, dos dispositivos crean la misma fila.
   Solo para lo registrado después de encenderlo (ts); lo anterior ya está cuadrado. Vive en settings.avisos.gmf, sin cambios de base:
   { on, ts, no:[cuentas que no lo cobran], sin:{ id del movimiento:true si se quitó } } */
const gmfCfg = () => avConf().gmf || {};
const gmfPon = fn => { const c = JSON.parse(JSON.stringify(avConf())); c.gmf = c.gmf || {}; fn(c.gmf); S.settings.avisos = c; };
const gmfPuede = a => !!a && !isCard(a) && !esDeuda(a) && !esEfectivo(a.id);
const gmfCobra = id => { const a = accById(id); return gmfPuede(a) && !(gmfCfg().no || []).includes(id); };
/* pesos por cada $1.000. Un cambio de tarifa vale desde ese día: lo ya cobrado se queda con la que tenía (tasas:[{ desde, v }]) */
const gmfTarifa = (f = iso(new Date())) => { let v = 4; for (const t of gmfCfg().tasas || []) if (t.desde <= f) v = t.v; return v; };
const gmfDe = (v, f) => Math.round(v * gmfTarifa(f) / 1000);
/* ¿las dos cuentas son del mismo banco? */
const gmfBanco = id => { const a = accById(id), n = bolsilloNombre(a); return n ? n.banco.toLowerCase() : a && a.parentAcc ? gmfBanco(a.parentAcc) : id; };
/* ¿esta plata sale del banco? */
const gmfSale = (tipo, de, a) => gmfCobra(de) && (tipo === 'gasto' || (tipo === 'transferencia' && !!a && !(gmfPuede(accById(a)) && gmfBanco(a) === gmfBanco(de))));
const gmfAplica = t => !['gmf', 'cuadre'].includes(t.src) && !(t.pending && t.type === 'transferencia') && gmfSale(t.type, t.accountId, t.toAccountId);
const gmfQuitado = id => { const t = S.transactions.find(x => x.id === id), s = gmfCfg().sin || {}; return !!s[id] || !!(t && t.grp && S.transactions.some(x => x.grp === t.grp && s[x.id])); };
function gmfCat(){
  const g = S.categories.filter(c => c.type === 'gasto' && !c.hidden); let c = catUsada('gmf', () => null) || g.find(x => /4 ?x ?1[.,]?000|impuesto|banc(o|ari)/i.test(x.name)) || g.find(x => !x.parentId && /^otros/i.test(x.name));
  if (!c) { c = { id:uid(), name:'Otros', emoji:'📦', type:'gasto', parentId:null, order:999, hidden:false }; S.categories.push(c); }
  return c.id;
}
const gmfNota = t => '4x1000 de ' + (t.note || (t.type === 'transferencia' ? isCard(accById(t.toAccountId)) ? 'Pago tarjeta' : esEfectivo(t.toAccountId) ? 'Retiro' : accShort(t.toAccountId) : (cat(t.categoryId) || {}).name || 'un gasto'));
/* deja cada cobro como debe estar. Devuelve cuántos cambió */
function gmfSync(){
  try {
    const c = gmfCfg(), hay = S.transactions.filter(t => t.src === 'gmf'); if (S.demo || (!c.on && !hay.length)) return 0;
    const ids = new Set(S.transactions.map(t => t.id)); let n = 0;
    if (!c.on) { /* apagado: lo ya cobrado se queda, salvo que su movimiento ya no exista */
      const l = S.transactions.filter(t => t.src !== 'gmf' || ids.has(t.auto)); n = S.transactions.length - l.length; if (n) S.transactions = l; return n; }
    const con = new Set(hay.map(t => t.auto)), sin = c.sin || {}, G = new Map(), debe = new Map(), viejo = new Map(hay.map(t => [t.id, t]));
    for (const t of S.transactions) if (gmfAplica(t)) { const k = t.grp || t.id; if (!G.has(k)) G.set(k, []); G.get(k).push(t); }
    for (const [k, l] of G) { /* un gasto dividido o compartido es un solo cobro por cuenta */
      if (l.some(t => sin[t.id]) || !l.some(t => con.has(t.id) || (t.ts || 0) >= c.ts)) continue;
      const base = l.slice().sort((a, b) => (a.src === 'ajena') - (b.src === 'ajena') || (a.id < b.id ? -1 : 1))[0], v = {};
      for (const t of l) v[t.accountId] = (v[t.accountId] || 0) + t.amount;
      for (const acc in v) { const m = gmfDe(v[acc], base.date), id = 'gmf-' + k + '-' + acc; if (!m) continue;
        debe.set(id, { id, type:'gasto', amount:m, date:base.date, ts:(base.ts || 1) - 1, accountId:acc, note:gmfNota(base), src:'gmf', auto:base.id }); } }
    const l = S.transactions.filter(t => t.src !== 'gmf' || debe.has(t.id)); n += S.transactions.length - l.length; let cid = null;
    for (const [id, x] of debe) { const o = viejo.get(id);
      if (!o) { l.push({ ...x, categoryId:cid = cid || gmfCat() }); n++; }
      else if (['amount', 'date', 'ts', 'accountId', 'note', 'auto'].some(k => o[k] !== x[k])) { Object.assign(o, x); n++; } }
    if (n) { S.transactions = l; sortTx(S); }
    return n;
  } catch (e) { console.warn('4x1000', e); return 0; } /* si algo falla aquí, guardar sigue igual */
}

/* ----- en la hoja de registro: cuánto cobrarían y cómo quitarlo ----- */
function gmfForm(){
  if (!F || !gmfCfg().on || (F.type !== 'gasto' && F.type !== 'transferencia')) return '';
  const v = {}, mas = (acc, m) => { if (gmfSale(F.type, acc, F.toAccountId)) v[acc] = (v[acc] || 0) + m; };
  if (F.type === 'gasto') { mas(F.accountId, Math.abs(F.amount || 0) - partsSum()); for (const p of F.parts || []) mas(p.acc, p.amount || 0); } else mas(F.accountId, Math.abs(F.amount || 0));
  const ac = Object.keys(v); if (!ac.length) return '';
  const o = F.id && S.transactions.find(t => t.id === F.id); if (o && !S.transactions.some(t => t.src === 'gmf' && (t.auto === o.id || (o.grp && t.id.startsWith('gmf-' + o.grp + '-')))) && (o.ts || 0) < gmfCfg().ts) return ''; /* de antes de encenderlo */
  if (F.gmfNo === undefined) F.gmfNo = !!F.id && gmfQuitado(F.id);
  const m = ac.reduce((a, k) => a + gmfDe(v[k], F.date), 0);
  return '<div class="set gmf"><div class="t"><b>4x1000' + (F.gmfNo ? '' : ': ' + money(m)) + '</b><span>' + (F.gmfNo ? 'No se anota en este movimiento' : 'Sale de ' + esc(ac.map(accShort).join(' y ')) + ', aparte') + '</span></div><button type="button" class="pill" data-gmfno>' + (F.gmfNo ? 'Ponerlo' : 'Quitar') + '</button></div>';
}
const gmfCaja = () => '<div id="f-gmf">' + gmfForm() + '</div>';
const gmfRefrescar = () => { const b = $('#f-gmf'); if (b) b.innerHTML = gmfForm(); };
/* al guardar: recuerda si se quitó en este movimiento */
function gmfGuardar(id, no){ if (!gmfCfg().on || no === undefined || no === gmfQuitado(id)) return; const t = S.transactions.find(x => x.id === id), g = t && t.grp;
  gmfPon(c => { c.sin = c.sin || {}; if (no) c.sin[id] = true; else for (const x of S.transactions) if (x.id === id || (g && x.grp === g)) delete c.sin[x.id];
    const ids = new Set(S.transactions.map(x => x.id)); for (const k in c.sin) if (!ids.has(k)) delete c.sin[k]; }); }

/* ----- Ajustes › Rendimientos y 4x1000 ----- */
function gmfCard(){
  const c = gmfCfg(), on = !!c.on, no = c.no || [], l = S.accounts.filter(a => !a.hidden && gmfPuede(a)), p = period(0), m = S.transactions.reduce((a, t) => a + (t.src === 'gmf' && inP(t, p) ? t.amount : 0), 0);
  return '<section class="card"><div class="card-h"><h2>4x1000</h2></div><div><div class="set" style="border-top:0"><div class="t"><b>Anotarlo solo</b><span>' +
    (on ? 'Lo sumo a cada pago, retiro o transferencia que sale del banco. Entre tus bolsillos no.' : 'Tu banco lo cobra en lo que sale: $ ' + String(gmfTarifa()).replace('.', ',') + ' por cada $ 1.000. Cuenta desde que lo enciendas.') + '</span></div><button class="pill" data-gmfon aria-pressed="' + on + '">' + (on ? 'Sí' : 'No') + '</button></div>' +
    (on ? '<div class="set"><div class="t"><b>Cuánto cobran</b><span>Pesos por cada $ 1.000. Si cambia, lo nuevo cuenta desde hoy.</span></div><input inputmode="decimal" id="gmf-t" value="' + String(gmfTarifa()).replace('.', ',') + '" aria-label="Pesos por cada mil" style="width:84px"></div>' : '') +
    (on && m ? '<div class="set"><div class="t"><b>Este periodo</b><span>Lo que va en 4x1000.</span></div><b class="num">' + money(m) + '</b></div>' : '') + '</div>' +
    (on ? '<details class="fold"' + (ui.gmf ? ' open' : '') + '><summary>Cuentas que lo cobran<span>' + l.filter(a => !no.includes(a.id)).length + ' de ' + l.length + '</span></summary><div class="fold-b"><div class="chips">' +
      l.map(a => '<button type="button" class="chip" data-gmfcta="' + esc(a.id) + '" aria-pressed="' + !no.includes(a.id) + '">' + esc(accShort(a.id)) + '</button>').join('') + '</div></div></details>' : '') + '</section>';
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-gmfno],[data-gmfon],[data-gmfcta]'); if (!el) return; e.stopPropagation(); const d = el.dataset;
  if (d.gmfno !== undefined) { if (F) { F.gmfNo = !F.gmfNo; gmfRefrescar(); } return; }
  if (d.gmfon !== undefined) gmfPon(c => { c.on = !c.on; if (c.on) c.ts = Date.now(); });
  else { ui.gmf = true; gmfPon(c => { const l = c.no || []; c.no = l.includes(d.gmfcta) ? l.filter(x => x !== d.gmfcta) : l.concat(d.gmfcta); }); }
  save(); render();
}, true);
document.addEventListener('change', e => { if (e.target.id !== 'gmf-t') return;
  const v = parseFloat(String(e.target.value).replace(',', '.')); if (!(v >= 0 && v <= 50)) { toast('Escribe cuántos pesos por cada mil'); return render(); }
  if (v !== gmfTarifa()) { const hoy = iso(new Date()); gmfPon(c => { c.tasas = (c.tasas || []).filter(t => t.desde !== hoy).concat({ desde:hoy, v }); }); save(); toast('Tarifa guardada'); } render(); });
