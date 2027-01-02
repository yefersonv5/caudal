/* ---------- nube: Supabase (cuenta, sincronización, IA y atajos) ---------- */
/* conexión al proyecto de Supabase de esta instalación: URL y publishable key (la publishable sí puede ir en el código) */
const CLOUD = { url:'https://mxozutrbhjucrlzgqzzz.supabase.co', key:'sb_publishable_KXYWPcaltKjvSNW1pkjVxw_0IYnldDy' };
const PEND = 'caudal.pending';
let cerrandoSesion = false;
let sb = null, session = null, lastSnap = null, syncT = null, syncing = false, syncState = 'local', syncedAt = 0, CTOKEN = null;
/* leer o guardar datos no espera más de 30 segundos: una petición colgada (pasa al volver de otra app) frenaría la sincronización */
const fetchTope = (u, o) => fetch(u, String(u && u.url || u).includes('/rest/v1/') && !(o && o.signal) && AbortSignal.timeout ? { ...o, signal:AbortSignal.timeout(30000) } : o);
try { if (window.supabase && window.supabase.createClient) sb = window.supabase.createClient(CLOUD.url, CLOUD.key, { auth:{ persistSession:true, autoRefreshToken:true, storageKey:'caudal.auth' }, global:{ fetch:fetchTope } }); } catch (_) { sb = null; }
function cloudAI(){ return !!(sb && session); }

/* filas ↔ estado. La nube devuelve los campos compuestos con las llaves en otro orden: se ordenan, para que lo igual se vea igual */
const ordenado = v => Array.isArray(v) ? v.map(ordenado) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenado(v[k])])) : v;
function snapshot(st){
  const m = {}, put = (t, k, row) => { for (const c in row) if (row[c] && typeof row[c] === 'object') row[c] = ordenado(row[c]); (m[t] = m[t] || new Map()).set(k, JSON.stringify(row)); };
  ['settings','accounts','categories','transactions','budgets','bills','recurring','inbox','plans'].forEach(t => m[t] = new Map());
  put('settings', 'me', { name:st.settings.name || null, start_day:st.settings.startDay || 1, period_mode:st.settings.periodMode || null, pay_last:st.settings.payLast || null, rate:st.settings.rate || 0, last_account:st.lastAccount || null, card_map:st.cardMap || {}, perfil:st.settings.perfil || null, ia_saldo:st.settings.iaSaldo || null, metas:(st.settings.metas || []).length ? st.settings.metas : null, ...(st.settings.exc ? { exc:st.settings.exc } : {}), ...(st.settings.cierres ? { cierres:st.settings.cierres } : {}), pin:st.settings.pin || null, avisos:st.settings.avisos || null });
  for (const a of st.accounts) put('accounts', a.id, { id:a.id, name:a.name, grp:a.group || 'Otros', sort:Math.round(a.order || 0), hidden:!!a.hidden, card:a.card || null, apart:!!a.apart, debt:a.debt || null, parent_id:a.parentAcc || null });
  for (const c of st.categories) put('categories', c.id, { id:c.id, name:c.name, emoji:c.emoji || null, type:c.type, parent_id:c.parentId || null, sort:Math.round(c.order || 0), hidden:!!c.hidden });
  for (const t of st.transactions) put('transactions', t.id, { id:t.id, type:t.type, amount:Math.round(t.amount), date:t.date, ts:t.ts ? Math.round(t.ts) : null, account_id:t.accountId || null, to_account_id:t.toAccountId || null, category_id:t.categoryId || null, note:t.note || null, persona:t.persona || null, de:t.de || null, lig:t.lig || null, src:t.src || null, auto:t.auto || null, pending:!!t.pending, fund:t.fund || null, grp:t.grp || null });
  for (const [k, v] of Object.entries(st.budgets || {})) put('budgets', k, { category_id:k, amount:Math.round(v) });
  for (const b of st.bills || []) put('bills', b.id, { id:b.id, name:b.name, category_id:b.categoryId || null, account_id:b.accountId || null, due_day:Math.round(b.dueDay) || 1, lead:Math.round(b.lead || 0), estimate:Math.round(b.estimate || 0), active:b.active !== false, cycles:b.cycles || {}, every:Math.round(b.every || 1), anchor:b.anchor || null, url:b.url || null, ref:b.ref || null });
  for (const r of st.recurring || []) put('recurring', r.id, { id:r.id, name:r.name, amount:Math.round(r.amount || 0), type:r.type || 'gasto', day:Math.round(r.day) || 1, category_id:r.categoryId || null, account_id:r.accountId || null, active:r.active !== false, next:r.next });
  for (const pl of st.plans || []) put('plans', pl.id, { id:pl.id, name:pl.name || null, income:Math.round(pl.income || 0), start:pl.start, from_account:pl.from || null, surplus_account:pl.surplus || null, borrador:!!pl.borrador, guardado:!!pl.guardado, items:(pl.items || []).map(i => ({ id:i.id, name:i.name, amount:Math.round(i.amount || 0), cls:i.cls, cats:i.cats || [], acc:i.acc || null, ...(i.every > 1 ? { every:i.every } : {}), ...(typeof i.fijo === 'boolean' ? { fijo:i.fijo } : {}) })) });
  const seen = new Set(); for (const x of st.inbox || []) { const rid = x.rowId || x.id; if (seen.has(rid)) continue; seen.add(rid); put('inbox', rid, { id:rid, raw:x.raw || null, item:x.src || x.item }); }
  return m;
}
/* la fila de ajustes de la nube, como la usa la app */
function ponerAjustes(st, s){
  st.settings = { startDay:s.start_day || 1, ...(s.period_mode ? { periodMode:s.period_mode } : {}), ...(s.pay_last ? { payLast:s.pay_last } : {}), name:s.name || undefined, rate:+s.rate || 0, ...(s.perfil ? { perfil:s.perfil } : {}), ...(s.ia_saldo ? { iaSaldo:s.ia_saldo } : {}), ...(Array.isArray(s.metas) ? { metas:s.metas } : {}), ...(s.backup_at ? { backupAt:s.backup_at } : {}), ...(s.exc ? { exc:s.exc } : {}), ...(s.cierres ? { cierres:s.cierres } : {}), ...(s.pin ? { pin:s.pin } : {}), ...(s.avisos ? { avisos:s.avisos } : {}) };
  st.lastAccount = s.last_account || undefined; st.cardMap = s.card_map || {};
}
function fromRows(R){
  const st = { version:1, source:'cloud', settings:{ startDay:1 }, accounts:[], categories:[], transactions:[], budgets:{}, bills:[], recurring:[], inbox:[], cardMap:{}, plans:[] };
  const s = R.settings[0];
  if (s) ponerAjustes(st, s);
  st.accounts = R.accounts.map(r => ({ id:r.id, name:r.name, group:r.grp, order:r.sort, hidden:r.hidden, ...(r.card ? { card:r.card } : {}), ...(r.apart ? { apart:true } : {}), ...(r.debt ? { debt:r.debt } : {}), ...(r.parent_id ? { parentAcc:r.parent_id } : {}) })).sort((a, b) => a.order - b.order);
  st.categories = R.categories.map(r => ({ id:r.id, name:r.name, emoji:r.emoji || '', type:r.type, parentId:r.parent_id || null, order:r.sort, hidden:r.hidden })).sort((a, b) => a.order - b.order);
  st.transactions = R.transactions.map(r => { const t = { id:r.id, type:r.type, amount:+r.amount, date:r.date, ts:+r.ts || 0, accountId:r.account_id, note:r.note || '' };
    if (r.to_account_id) t.toAccountId = r.to_account_id; if (r.category_id) t.categoryId = r.category_id; if (r.src) t.src = r.src; if (r.auto) t.auto = r.auto; if (r.pending) t.pending = true; if (r.fund) t.fund = r.fund; if (r.grp) t.grp = r.grp; if (r.persona) t.persona = r.persona; if (r.de) t.de = r.de; if (r.lig) t.lig = r.lig; return t; });
  for (const b of R.budgets) st.budgets[b.category_id] = +b.amount;
  st.bills = R.bills.map(r => ({ id:r.id, name:r.name, categoryId:r.category_id, accountId:r.account_id, dueDay:r.due_day, lead:r.lead, estimate:+r.estimate, active:r.active, cycles:r.cycles || {}, every:+r.every || 1, anchor:r.anchor || null, url:r.url || '', ref:r.ref || '' }));
  st.recurring = R.recurring.map(r => ({ id:r.id, name:r.name, amount:+r.amount, type:r.type, day:r.day, categoryId:r.category_id, accountId:r.account_id, active:r.active, next:r.next }));
  st.plans = (R.plans || []).map(r => ({ id:r.id, name:r.name || 'Plan', income:+r.income || 0, start:r.start, from:r.from_account || null, surplus:r.surplus_account || null, ...(r.borrador ? { borrador:true } : {}), ...(r.guardado ? { guardado:true } : {}), items:Array.isArray(r.items) ? r.items : [] }));
  sortTx(st);
  const prev = S; S = st;
  for (const r of R.inbox) { const src = r.item || {}; if (!src.date && r.created_at) src.date = iso(new Date(r.created_at)); inboxAdd(r.id, r.raw, src, Date.parse(r.created_at) || Date.now()); }
  S = prev; return st;
}
async function fetchAll(table){
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select('*').range(from, from + 999);
    if (error) throw error; out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
/* Sin internet la app trabaja sobre lo guardado en el celular. Al volver la conexión se MEZCLA con la nube, nunca se reemplaza a ciegas.
   'caudal.base' guarda, por tabla, cada fila de la última sincronización buena con una huella de su contenido. Con eso se sabe, fila por fila:
   - está en los dos lados: gana el lado que manda (el celular si tiene cambios pendientes, si no la nube). Pero si el celular manda
     y esa fila sigue aquí igual que en la base, el cambio se hizo en otro dispositivo: se toma la de la nube;
   - está en un solo lado y no estaba en la base: es nueva, se conserva;
   - está en un solo lado y sí estaba en la base: el otro lado la borró. Se borra solo si no cambió desde la base;
     si cambió, se conserva (es preferible que reaparezca algo a perder un movimiento).
   Sin base se suma todo.
   Los ajustes son una sola fila con muchas cosas (semanas, rendimientos, recap, cierres…), y registrar un gasto también la cambia (la última
   cuenta usada). Por eso no gana una fila completa: se mezclan dato por dato (mezclarAjustes) contra lo último sincronizado, que la base
   guarda entero en 'aj', y a la nube solo suben los que cambiaron (pushNow).
   Con dos pestañas abiertas en el mismo navegador, las dos comparten lo guardado en él. Por eso la base y el "hay cambios sin
   subir" de cada pestaña viven en su memoria (baseMem, pendMem) y lo del navegador solo se lee al abrir: con la base de otra
   pestaña, lo borrado volvía a aparecer y lo nuevo se podía borrar (28 dic 2026). Los datos y su base se guardan siempre juntos. */
const TABLAS = ['settings','accounts','categories','transactions','budgets','bills','recurring','inbox','plans'], BASE = 'caudal.base';
let pulling = false, offlineHubo = false;
const lsLee = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
let pendMem = lsLee(PEND) === '1', baseMem = null;
try { baseMem = JSON.parse(lsLee(BASE) || 'null'); } catch (_) {}
const leerPend = () => pendMem;
function ponerPend(v){ pendMem = v; try { if (v) localStorage.setItem(PEND, '1'); else localStorage.removeItem(PEND); } catch (_) {} }
/* deja en el navegador los datos de esta pestaña con su propia base */
function baseEscribir(){ try { if (baseMem) localStorage.setItem(BASE, JSON.stringify(baseMem)); } catch (_) {} }
function guardarAqui(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} baseEscribir(); }
/* huella corta del contenido de una fila (para no guardar filas completas en la base) */
const huella = v => { let h = 5381; for (let i = 0; i < v.length; i++) h = (h * 33 ^ v.charCodeAt(i)) >>> 0; return h.toString(36); };
const baseLeer = uid => baseMem && baseMem.u === uid ? baseMem.t : null;
function baseGuardar(snap){ if (!session) return; const t = {}; for (const k of Object.keys(snap)) { t[k] = {}; for (const [id, v] of snap[k]) t[k][id] = huella(v); }
  const me = snap.settings && snap.settings.get('me');
  baseMem = { u:session.user.id, t, ...(me ? { aj:JSON.parse(me) } : {}) }; guardarAqui(); }
const llaveFila = (t, x) => t === 'inbox' ? (x.rowId || x.id) : x.id;
function copiarFilas(dst, src, t, keys){
  const ks = new Set(keys);
  if (t === 'budgets') { dst.budgets = dst.budgets || {}; for (const k of ks) if (src.budgets && k in src.budgets) dst.budgets[k] = src.budgets[k]; return; }
  dst[t] = dst[t] || []; for (const x of src[t] || []) if (ks.has(llaveFila(t, x))) dst[t].push(JSON.parse(JSON.stringify(x)));
}
function quitarFilas(dst, t, keys){
  const ks = new Set(keys);
  if (t === 'budgets') { for (const k of ks) if (dst.budgets) delete dst.budgets[k]; return; }
  dst[t] = (dst[t] || []).filter(x => !ks.has(llaveFila(t, x)));
}
/* tres versiones de un dato: la última sincronizada (b), la de aquí (l) y la de la nube (r). Vale la que cambió; si cambiaron las dos,
   se baja un nivel y, al llegar a un dato suelto, queda la de aquí, que es la que falta por subir */
const esObj = v => !!v && typeof v === 'object' && !Array.isArray(v), igualV = (a, b) => enOrden(a) === enOrden(b);
const conId = v => Array.isArray(v) && v.length > 0 && v.every(x => esObj(x) && x.id);
function mezclar3(b, l, r){
  if (igualV(l, r) || igualV(r, b)) return l; if (igualV(l, b)) return r;
  if (esObj(l) && esObj(r)) { const o = {}, B = esObj(b) ? b : {}; for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = mezclar3(B[k], l[k], r[k]); if (v !== undefined) o[k] = v; } return o; }
  if (conId(l) && conId(r)) { const por = v => Object.fromEntries((Array.isArray(v) ? v : []).map(x => [x.id, x])), m = mezclar3(por(b), por(l), por(r)); return [...new Set([...l, ...r].map(x => x.id))].filter(i => m[i]).map(i => m[i]); }
  return l;
}
/* lo que se mezcla por dentro; lo demás va entero (la clave, por ejemplo, son dos valores que solo sirven juntos) */
const AJ_DENTRO = ['avisos', 'cierres', 'card_map', 'metas'];
/* deja en los ajustes de aquí lo que cambió el otro dispositivo */
function mezclarAjustes(local, remote, lsnap, rsnap, aj){
  if (remote.settings.backupAt) local.settings.backupAt = remote.settings.backupAt;
  if (!aj) return false; const l = JSON.parse(lsnap.settings.get('me')), r = JSON.parse(rsnap.settings.get('me')), x = {};
  for (const c of new Set([...Object.keys(l), ...Object.keys(r)])) x[c] = AJ_DENTRO.includes(c) ? mezclar3(aj[c], l[c], r[c]) : igualV(l[c], aj[c]) ? r[c] : l[c];
  if (igualV(x, l)) return false; const de = {}; ponerAjustes(de, x);
  if (local.settings.backupAt) de.settings.backupAt = local.settings.backupAt;
  Object.assign(local, de); return true;
}
/* pendiente: manda el celular. Sin pendiente: manda la nube. n = movimientos que solo estaban en el celular y se rescataron */
function mezclar(local, remote, base, pending, aj){
  const lsnap = snapshot(local), rsnap = snapshot(remote);
  if (pending) mezclarAjustes(local, remote, lsnap, rsnap, aj);
  const dst = pending ? local : remote, src = pending ? remote : local, dsnap = pending ? lsnap : rsnap, ssnap = pending ? rsnap : lsnap;
  let n = 0;
  for (const t of TABLAS) { if (t === 'settings') continue;
    const b = base && base[t] && !Array.isArray(base[t]) ? base[t] : null;
    const sinCambios = (k, snap) => b && k in b && b[k] === huella(snap[t].get(k));
    /* filas que solo tiene el lado que no manda: nuevas (se traen) o borradas por el que manda (se respetan si no cambiaron) */
    const traer = [...ssnap[t].keys()].filter(k => !dsnap[t].has(k) && !sinCambios(k, ssnap));
    /* filas que solo tiene el lado que manda y que el otro borró sin que aquí cambiaran: se quitan */
    const quitar = [...dsnap[t].keys()].filter(k => !ssnap[t].has(k) && sinCambios(k, dsnap));
    const deLaNube = !pending || !b ? [] : [...lsnap[t].keys()].filter(k => rsnap[t].has(k) && lsnap[t].get(k) !== rsnap[t].get(k) && sinCambios(k, lsnap));
    if (deLaNube.length) { quitarFilas(dst, t, deLaNube); copiarFilas(dst, src, t, deLaNube); }
    if (traer.length) { copiarFilas(dst, src, t, traer); if (t === 'transactions' && !pending) n += traer.length; }
    if (quitar.length) quitarFilas(dst, t, quitar); }
  dst.accounts.sort((a, b) => (a.order || 0) - (b.order || 0)); dst.categories.sort((a, b) => (a.order || 0) - (b.order || 0)); sortTx(dst);
  return { st:dst, n };
}
function snapIgual(a, b){ for (const t of TABLAS) { const x = a[t], y = b[t]; if (x.size !== y.size) return false; for (const [k, v] of x) if (y.get(k) !== v) return false; } return true; }
async function pull(){
  if (!sb || !session) return;
  if (pulling) return; pulling = true; const desde = Date.now();
  try {
    const R = {}, res = await Promise.all(TABLAS.map(fetchAll)); TABLAS.forEach((t, i) => R[t] = res[i]);
    /* mientras bajaba, este dispositivo subió algo: lo que llegó ya es viejo y haría desaparecer lo recién anotado. Se vuelve a traer */
    if (syncing || pushedAt >= desde) return rtLuego(300);
    pulledAt = Date.now(); nubeVista = nubeMarca(R.transactions.length, R.transactions.reduce((m, r) => r.updated_at > m ? r.updated_at : m, ''));
    const empty = !R.settings.length && !R.accounts.length && !R.transactions.length;
    const remote = empty ? null : fromRows(R), rsnap = remote ? snapshot(remote) : emptySnap();
    const pending = leerPend();
    /* lo que está en pantalla, para no repintarla si la nube trae lo mismo (null: hay que pintar de todos modos) */
    const visto = lastSnap && !S.demo && !S.cargando ? snapshot(S) : null, respaldo = S.settings.backupAt;
    let rescatados = 0;
    /* llegan tus datos y reemplazan los de ejemplo: se guardan de una vez en el celular para que la próxima apertura no espere a la nube */
    if (remote && S.demo) { S = remote; guardarAqui(); }
    else if (remote) {
      const antes = JSON.stringify(S), m = mezclar(S, remote, baseLeer(session.user.id), pending, baseMem && baseMem.u === session.user.id ? baseMem.aj : null);
      rescatados = m.n;
      if (JSON.stringify(m.st) !== antes) copiaPrevia(); /* lo de antes queda en Ajustes › Datos › Copias en este celular */
      S = m.st; guardarAqui();
    }
    lastSnap = rsnap;
    delete S.cargando; /* cuenta nueva sin nada en la nube: ya se pueden mostrar los de ejemplo */
    completarEstado(S);
    runRecurring();
    if (S.demo && !remote) setSync('vacio');
    else if (!remote || !snapIgual(snapshot(S), rsnap)) { ponerPend(true); if (rescatados) offlineHubo = true; await pushNow(true); }
    else { ponerPend(false); baseGuardar(rsnap); syncedAt = Date.now(); setSync('ok'); }
    if (billsAutoMatch() + intAuto() + gmfSync()) save(); /* recibos pagados e intereses del mes, ya con los datos de la nube */
    if (!visto || diaPintado !== iso(new Date()) || S.settings.backupAt !== respaldo || !snapIgual(snapshot(S), visto)) {
      const y = scrollY; render(); if (scrollY !== y) scrollTo(0, y); /* la página se queda donde va en este momento, no donde iba al empezar a bajar */
    }
    setTimeout(autoInbox, 350);
  } finally { pulling = false; }
}
function emptySnap(){ const m = {}; ['settings','accounts','categories','transactions','budgets','bills','recurring','inbox','plans'].forEach(t => m[t] = new Map()); return m; }
const PK = { settings:null, budgets:'category_id' };
/* antes de subir un ajuste que lleva varias cosas dentro (avisos, cierres…) se mira cómo está en la nube en ese momento y se mezcla: otro
   dispositivo pudo cambiar otra de ellas hace un instante y aún no llega el aviso. false: no se pudo mirar, y los ajustes esperan */
async function ajustesAlDia(){
  const old = lastSnap.settings && lastSnap.settings.get('me'); if (!old) return true;
  const aj = JSON.parse(old), l = JSON.parse(snapshot(S).settings.get('me'));
  if (AJ_DENTRO.every(c => igualV(l[c], aj[c]))) return true;
  const { data, error } = await sb.from('settings').select('*').limit(1); if (error) return false; if (!data || !data.length) return true;
  const R = {}; for (const t of TABLAS) R[t] = []; R.settings = data; const remote = fromRows(R), rsnap = snapshot(remote);
  const cambio = mezclarAjustes(S, remote, snapshot(S), rsnap, aj);
  lastSnap = { ...lastSnap, settings:rsnap.settings }; if (cambio && !ocupado()) render();
  return true;
}
async function pushNow(desdePull){
  if (!sb || S.demo) return;
  if (!session) { reintentarSesion(); return; }
  if (navigator.onLine === false) { setSync('offline'); return; }
  /* si la primera descarga falló (abrió sin internet), primero se trae y se mezcla; pull sube lo que falte */
  if (!lastSnap) { if (!desdePull) { try { await pull(); } catch (e) { setSync(navigator.onLine === false ? 'offline' : 'error'); scheduleSync(30000); } } return; }
  if (syncing) { scheduleSync(400); return; }
  syncing = true; setSync('subiendo');
  try { const { data } = await sb.auth.getSession(); if (data && data.session) session = data.session; } catch (_) {}
  let alDia = false; try { alDia = await ajustesAlDia(); } catch (_) {}
  const snap = snapshot(S), uidv = session.user.id;
  try {
    /* cada tabla se sube por separado: si una falla, las demás igual quedan en la nube (antes una cuenta mala frenaba los movimientos).
       Si un bloque falla, se reintenta fila por fila para que solo quede pendiente la fila con problema. */
    const hecho = { ...lastSnap }, fallas = [];
    for (const t of Object.keys(snap)) {
      if (t === 'settings' && !alDia) { fallas.push(new Error('ajustes')); continue; }
      const cur = snap[t], old = lastSnap[t] || new Map(), up = [], del = [];
      for (const [k, v] of cur) if (old.get(k) !== v) up.push({ ...JSON.parse(v), user_id:uidv });
      /* de los ajustes sube solo lo que cambió aquí: la fila completa devolvería lo que otro dispositivo acaba de cambiar */
      if (t === 'settings' && up.length && old.has('me')) { const o = JSON.parse(old.get('me')); for (const c of Object.keys(up[0])) if (c !== 'user_id' && igualV(up[0][c], o[c])) delete up[0][c]; }
      for (const k of old.keys()) if (!cur.has(k)) del.push(k);
      for (const [k, v] of cur) if (old.get(k) !== v) propios.set(t + '|' + k, v);
      for (const k of del) propios.set(t + '|' + k, null);
      const conflict = t === 'settings' ? 'user_id' : t === 'budgets' ? 'user_id,category_id' : 'user_id,id';
      let ok = true;
      for (let i = 0; i < up.length; i += 500) {
        const lote = up.slice(i, i + 500), { error } = await sb.from(t).upsert(lote, { onConflict:conflict });
        if (!error) continue;
        if (navigator.onLine === false || lote.length === 1) { ok = false; fallas.push(error); continue; }
        for (const fila of lote) { const r = await sb.from(t).upsert([fila], { onConflict:conflict }); if (r.error) { ok = false; fallas.push(r.error); } }
      }
      const col = PK[t] || 'id';
      for (let i = 0; i < del.length; i += 200) { if (t === 'settings') break; const { error } = await sb.from(t).delete().eq('user_id', uidv).in(col, del.slice(i, i + 200)); if (error) { ok = false; fallas.push(error); } }
      if (ok) hecho[t] = cur;
    }
    lastSnap = hecho; pushedAt = Date.now(); baseGuardar(hecho);
    if (fallas.length) throw fallas[0];
    if (snapIgual(snapshot(S), snap)) { ponerPend(false); } else scheduleSync(300); /* se registró algo mientras subía */
    syncedAt = Date.now(); setSync('ok');
    if (offlineHubo) { offlineHubo = false; toast('Listo: lo que anotaste sin internet ya quedó en tu nube', 3500); }
  } catch (e) { setSync(navigator.onLine === false ? 'offline' : 'error'); scheduleSync(30000); }
  finally { syncing = false; }
}
/* tiempo real: cuando otro dispositivo cambia algo, Supabase avisa y se traen los datos.
   Se ignoran los ecos de lo que este mismo dispositivo subió (se reconocen por su contenido, no por el tiempo: así nunca se
   pierde un cambio del otro dispositivo que llegue al mismo tiempo) y se espera si hay un formulario abierto.
   Por si un aviso no llega (red caída, computador dormido): se trae todo al reconectar y al volver a la ventana, y cada 30
   segundos se compara con la nube cuántos movimientos hay y cuándo cambió el último. */
const RT_TABLES = ['transactions','accounts','categories','budgets','bills','recurring','plans','settings','inbox'];
let RT = null, rtT = null, pushedAt = 0, pulledAt = 0, nubeVista = '';
const propios = new Map(), nubeMarca = (n, u) => n + '|' + u, ocupado = () => !!(SM || F || BF || RF || PF || IF);
function rtStart(){
  if (RT || !sb || !session) return;
  const uidv = session.user.id, ch = RT = sb.channel('caudal-' + uidv);
  for (const t of RT_TABLES) ch.on('postgres_changes', { event:'*', schema:'public', table:t, filter:'user_id=eq.' + uidv }, rtHit);
  ch.subscribe(st => { if (RT !== ch) return;
    if (st === 'SUBSCRIBED') return rtLuego(300); /* lo que cambió mientras no había conexión */
    if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { rtStop(); setTimeout(rtStart, 5000); } });
}
function rtStop(){ const ch = RT; RT = null; if (ch) try { sb.removeChannel(ch); } catch (_) {} }
/* un valor con sus llaves en orden, porque la nube las devuelve en otro */
const enOrden = v => JSON.stringify(v === undefined ? null : v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort((a, b) => a[0] < b[0] ? -1 : 1)) : x);
function esEco(ev){
  const n = ev.new || {}, o = ev.old || {}, k = ev.table === 'settings' ? 'me' : ev.table === 'budgets' ? n.category_id || o.category_id : n.id || o.id, v = propios.get(ev.table + '|' + k);
  if (v === undefined) return false; if (ev.eventType === 'DELETE') return v === null;
  return v !== null && Object.entries(JSON.parse(v)).every(([c, x]) => enOrden(x) === enOrden(n[c]));
}
function rtLuego(ms){ clearTimeout(rtT); rtT = setTimeout(rtPull, ms); }
function rtHit(ev){ try { if (esEco(ev)) return; } catch (_) {} rtLuego(250); }
async function rtPull(){
  if (!session) return;
  if (syncing || pulling || leerPend() || ocupado()) return rtLuego(navigator.onLine === false ? 3000 : 500);
  try { await pull(); ctaLadoAlDia(); } catch (_) {}
}
/* ¿la nube tiene algo que aquí no se ha visto? Una consulta pequeña; si cambió, se trae todo */
async function revisarNube(){
  if (!sb || !session || !lastSnap || S.demo || document.hidden || navigator.onLine === false || syncing || pulling || leerPend() || ocupado()) return;
  if (Date.now() - pulledAt > 300000) return rtPull();
  try { const { data, count, error } = await sb.from('transactions').select('updated_at', { count:'exact' }).order('updated_at', { ascending:false }).limit(1);
    if (!error && nubeMarca(count, data.length ? data[0].updated_at : '') !== nubeVista) rtPull(); } catch (_) {}
}
setInterval(revisarNube, 30000);
window.addEventListener('focus', () => { if (session && lastSnap && Date.now() - pulledAt > 3000) rtLuego(100); });
function scheduleSync(ms){ clearTimeout(syncT); syncT = setTimeout(pushNow, ms || 900); }
/* todo lo que se guarda queda marcado como pendiente, haya o no sesión: así nunca se pisa al sincronizar */
function afterSave(){
  if (!sb || S.demo) return;
  ponerPend(true); baseEscribir();
  if (!session || navigator.onLine === false) { offlineHubo = true; setSync(session || cuentaGuardada() ? 'offline' : 'local'); if (!session) reintentarSesion(); return; }
  setSync('pendiente'); scheduleSync(250);
}
/* hay una cuenta guardada en el celular aunque la sesión no se haya podido renovar (sin internet) */
function cuentaGuardada(){ try { return !!localStorage.getItem('caudal.auth'); } catch (_) { return false; } }
let reintT = null;
function reintentarSesion(){
  if (!sb || session || !cuentaGuardada()) return;
  clearTimeout(reintT);
  sb.auth.getSession().then(({ data }) => { if (data && data.session) entrar(data.session); else if (!cuentaGuardada()) authScreen('Tu sesión venció. Entra de nuevo: lo que anotaste está guardado en este celular y se sube al entrar.'); else reintT = setTimeout(reintentarSesion, 30000); })
    .catch(() => { reintT = setTimeout(reintentarSesion, 30000); });
}
function entrar(s){
  const had = !!session; session = s;
  try { localStorage.setItem('caudal.cuenta', s.user.email || '1'); } catch (_) {}
  const a = document.getElementById('auth'); if (a) a.remove();
  if (!had) pull().then(() => { rtStart(); iaNotesLoad(); }).catch(() => { setSync(navigator.onLine === false ? 'offline' : 'error'); scheduleSync(30000); render(); });
}
function setSync(st){
  syncState = st;
  cloudIcon();
  const el = document.getElementById('syncline'); if (el) el.textContent = syncText();
  const ss = document.getElementById('sidesync'); if (ss) { ss.textContent = ss.title = syncText(); ss.dataset.st = st; }
}
/* el logo de la cabecera muestra el estado (los movimientos y colores están en .logost, styles.css). SENAS: la seña sobre
   su punto cuando algo pide atención; la de ok solo se asoma un momento al terminar de subir */
const SENAS = { ok:'<path d="M5 12.5l4.5 4.5L19 7.5"/>', offline:'<path d="M5 5l14 14M19 5L5 19"/>', error:'<path d="M12 4v9M12 19v.1"/>', vacio:'<path d="M12 4v9M12 19v.1"/>',
  local:'<rect x="7" y="3" width="10" height="18" rx="2.5"/>' };
let senaT = 0;
function cloudIcon(){
  const b = document.getElementById('cloudst'); if (!b) return;
  const st = syncState || 'local', antes = b.dataset.st;
  b.title = syncText(); b.setAttribute('aria-label', 'Caudal. ' + b.title);
  if (antes === st) return;
  b.dataset.st = st; clearTimeout(senaT);
  const listo = st === 'ok' && antes === 'subiendo';
  if (SENAS[st]) b.querySelector('.logost-s').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">' + SENAS[st] + '</svg>';
  b.classList.toggle('sena', listo || (st !== 'ok' && !!SENAS[st]));
  if (listo) senaT = setTimeout(() => b.classList.remove('sena'), 1600);
}
document.addEventListener('click', e => {
  if (!e.target.closest('#cloudst')) return;
  if (syncState === 'error' || syncState === 'offline' || syncState === 'pendiente') { reintentarSesion(); scheduleSync(200); }
  if (syncState === 'local' || syncState === 'vacio') { go('ajustes', 'datos'); return toast(syncText(), 3000); }
  toast(syncText(), 2600);
});
function syncText(){
  return { ok:'Sincronizado' + (syncedAt ? ' · ' + new Date(syncedAt).toLocaleTimeString('es-CO', { hour:'numeric', minute:'2-digit' }) : ''), subiendo:'Guardando en tu nube…', pendiente:'Cambios por guardar…', offline:'Sin internet: todo queda guardado en el celular y se sube solo al volver', error:'No se pudo guardar. Reintentando…', vacio:'Tu nube está vacía: importa tu respaldo', local:'Solo en este dispositivo' }[syncState] || '';
}
window.addEventListener('online', () => { if (session) { scheduleSync(500); rtLuego(900); } else reintentarSesion(); });
window.addEventListener('offline', () => { if (session || cuentaGuardada()) setSync('offline'); });
document.addEventListener('visibilitychange', async () => {
  if (!sb) return;
  /* al salir de la app lo recién anotado se sube de una vez, sin esperar */
  if (document.visibilityState !== 'visible') { if (session && leerPend() && !syncing) { clearTimeout(syncT); pushNow(); } return; }
  if (!session) { reintentarSesion(); return; }
  if (syncing) return;
  if (leerPend()) scheduleSync(300); else if (!ocupado()) { try { await pull(); } catch (_) {} }
  rtStart();
});

/* IA en el servidor (función ia de Supabase) */
async function blobToB64(b){ const buf = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return { mime:b.type || 'image/jpeg', data:btoa(s) }; }
async function iaCall(prompt, json, images, task, extra){
  const imgs = images && images.length ? await Promise.all(images.map(blobToB64)) : [];
  const body = { prompt, json:!!json, images:imgs, task:task || 'registro', ...(extra || {}) };
  let { data, error } = await sb.functions.invoke('ia', { body });
  /* la petición no salió del celular (iPhone suele fallar el primer envío al volver de otra app): se reintenta una vez */
  if (error && error.name === 'FunctionsFetchError') { await new Promise(r => setTimeout(r, 900)); ({ data, error } = await sb.functions.invoke('ia', { body })); }
  if (error && error.name === 'FunctionsFetchError') throw { code:'network' };
  if (error) { let b = null; try { b = await error.context.json(); } catch (_) {}
    throw { code:(b && b.code) || 'upstream_error', message:(b && b.error) || error.message, text:b && b.code !== 'rate_limited' && b.code !== 'not_granted' ? b.error : '' }; }
  if (data && data.error) throw { code:data.code || 'upstream_error', message:data.error, text:data.error };
  if (!json) { if (!String(data.text || '').trim()) throw { code:'upstream_error', text:'La IA no alcanzó a responder. Intenta de nuevo.' }; return data.text; }
  try { return JSON.parse(data.text); } catch (_) { const m = String(data.text || '').match(/\{[\s\S]*\}|\[[\s\S]*\]/); if (m) return JSON.parse(m[0]); throw { code:'invalid_json', text:data.text }; }
}

/* llave de atajos: viaja siempre en el cuerpo de la petición, nunca en la dirección, porque las direcciones quedan
   escritas en los registros del servidor y con esta llave también se descarga el respaldo completo */
async function loadToken(){
  if (!sb || !session || CTOKEN) return;
  let { data } = await sb.from('shortcut_tokens').select('token').maybeSingle();
  if (!data) { const r = await sb.from('shortcut_tokens').insert({ user_id:session.user.id }).select('token').single(); data = r.data; }
  CTOKEN = data && data.token; if (ui.view === 'ajustes') render();
}

/* pantalla de acceso */
function authScreen(msg){
  let el = document.getElementById('auth');
  if (!el) { el = document.createElement('div'); el.id = 'auth'; document.body.appendChild(el); }
  el.innerHTML = '<div class="auth-in"><div class="brand" style="justify-content:center">' + $('.top .mark').outerHTML + 'Caudal</div>' +
    '<h1 style="margin:22px 0 4px;font-weight:500;font-size:26px;text-align:center">Entra a tu cuenta</h1><p class="insight" style="text-align:center;margin-bottom:18px">Tus datos viven en tu propia base y solo tú puedes verlos.</p>' +
    '<form class="form" id="authf" novalidate><input class="inp" id="au-mail" type="email" autocomplete="username" placeholder="Correo" aria-label="Correo">' +
    '<input class="inp" id="au-pass" type="password" autocomplete="current-password" placeholder="Contraseña" aria-label="Contraseña"><div class="err" id="au-err" style="margin:0">' + esc(msg || '') + '</div>' +
    '<button class="btn block" type="submit" id="au-in">Entrar</button>' +
    (navigator.onLine === false ? '<p class="insight" style="text-align:center;margin:4px 0 0">No hay internet. Puedes seguir usando Caudal: lo que anotes queda en este celular y se sube cuando entres.</p>' : '') +
    '<button class="tool" type="button" id="au-skip" style="align-self:center;border:0">' + (navigator.onLine === false ? 'Seguir sin internet' : 'Usar sin cuenta en este dispositivo') + '</button></form></div>';
}
async function authDo(){
  const mail = $('#au-mail').value.trim(), pass = $('#au-pass').value, err = $('#au-err');
  if (!mail || pass.length < 8) { err.textContent = 'Escribe tu correo y una contraseña de al menos 8 caracteres.'; return; }
  err.textContent = 'Entrando…';
  const { error } = await sb.auth.signInWithPassword({ email:mail, password:pass }); /* si entra, lo recibe onAuthStateChange */
  if (error) err.textContent = /invalid/i.test(error.message) ? 'Correo o contraseña incorrectos.' : error.message;
}
document.addEventListener('submit', e => { if (e.target.id === 'authf') { e.preventDefault(); authDo(); } }, true);
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  if (el.id === 'au-skip') { const a = document.getElementById('auth'); if (a) a.remove(); setSync('local'); if (S.cargando) { delete S.cargando; render(); } return; }
  if (el.id === 'cl-sync') return pushNow();
  if (el.id === 'cl-out') {
    if (leerPend() && el.dataset.arm !== '1') { el.dataset.arm = '1'; el.textContent = '¿Cerrar igual?'; return toast('Hay cambios sin subir. Si cierras sesión quedan en este celular y se suben al volver a entrar.', 4000); }
    cerrandoSesion = true; sb.auth.signOut(); return; }
  if (el.id === 'cl-in') return authScreen();
  if (el.dataset.copy) { const v = el.dataset.copy; navigator.clipboard.writeText(v).then(() => toast('Copiado'), () => toast('No se pudo copiar')); }
});

function cloudCard(){
  if (!sb) return '';
  if (!session) return '<section class="card glow"><div class="card-h"><h2>Tu nube</h2></div><p class="insight">Estás usando Caudal solo en este dispositivo. Entra para guardar todo en tu base y usar la IA y los atajos.</p><button class="btn" id="cl-in">Entrar</button></section>';
  return '<section class="card"><div class="card-h"><h2>Tu nube</h2><span class="aside">' + esc(session.user.email || '') + '</span></div><p class="insight" id="syncline">' + syncText() + '</p>' +
    '<div class="two"><button class="btn ghost" id="cl-sync">Sincronizar</button><button class="btn ghost" id="cl-out">Cerrar sesión</button></div></section>';
}
function shortcutsCard(){
  if (!sb || !session) return '<section class="card"><div class="card-h"><h2>Registro automático</h2>' + SPARK + '</div><p class="insight">Entra a tu cuenta para activar los atajos del iPhone.</p></section>';
  loadToken();
  const ep = CLOUD.url + '/functions/v1/atajo';
  const step = (t, d) => '<details class="howto"><summary>' + t + '</summary><div>' + d + '</div></details>';
  const body = k => '<code>{"token": "TU-LLAVE", ' + k + '}</code>';
  return '<section class="card"><div class="card-h"><h2>Registro automático</h2>' + SPARK + '</div>' +
    '<p class="insight">Tus atajos mandan cada movimiento a <b>Por revisar</b> sin abrir la app. En todos usas la acción <b>Obtener contenido de URL</b> con método <b>POST</b> y cuerpo <b>JSON</b>.</p>' +
    '<div class="set" style="border-top:0"><div class="t"><b>Dirección</b><span style="word-break:break-all">' + esc(ep) + '</span></div><button class="btn sm ghost" data-copy="' + esc(ep) + '">Copiar</button></div>' +
    '<div class="set"><div class="t"><b>Tu llave personal</b><span>' + (CTOKEN ? 'Va en el campo token de cada atajo, nunca en la dirección. No la compartas: abre tus datos.' : 'Cargando…') + '</span></div>' + (CTOKEN ? '<button class="btn sm ghost" data-copy="' + esc(CTOKEN) + '">Copiar</button>' : '') + '</div>' +
    (CTOKEN ? '<div class="set"><div class="t"><b>Cambiar la llave</b><span>La anterior deja de servir: tendrás que poner la nueva en todos tus atajos y en el respaldo.</span></div><button class="btn sm ghost" data-segllave>Cambiar</button></div>' : '') +
    step('Al pagar con Apple Pay', 'Atajos → Automatización → Nueva → <b>Transacción</b> → tus tarjetas → <b>Ejecutar de inmediato</b>. Acción <b>Obtener contenido de URL</b> con estos campos:' + body('"monto": Importe, "comercio": Comercio, "tarjeta": Tarjeta')) +
    step('Con el SMS del banco', 'Automatización → <b>Mensaje</b> → "El mensaje contiene" Bancolombia, Lulo o Nequi → Ejecutar de inmediato. Acción <b>Obtener contenido de URL</b>:' + body('"n": Contenido del mensaje')) +
    step('Con el correo del banco', 'Automatización → <b>Correo</b> → remitente de tu banco. Igual que el SMS, con el cuerpo del correo en "n".') +
    step('“Oye Siri, anota un gasto”', 'Atajo llamado <b>Anota un gasto</b>: <b>Dictar texto</b> → <b>Obtener contenido de URL</b>:' + body('"t": Texto dictado') + 'Termina con <b>Mostrar notificación</b> "Anotado en Caudal". Ponlo también en el botón de acción o en la pantalla de inicio.') +
    '<p class="note" style="padding:0">Las notificaciones de las apps de los bancos no se pueden leer en iPhone; los SMS, correos y Apple Pay sí.</p>' +
    '<button class="btn ghost block" data-smart="banco">Probar el lector con una notificación</button></section>';
}

if (sb) {
  sb.auth.onAuthStateChange((ev, s) => {
    if (s) { if (!session) setTimeout(() => entrar(s)); else session = s; return; } /* setTimeout: no llamar a Supabase dentro de su propio aviso */
    if (ev !== 'SIGNED_OUT') return;
    const had = !!session; session = null; rtStop(); lastSnap = null; CTOKEN = null;
    if (had && cerrandoSesion) { cerrandoSesion = false; setSync('local'); authScreen('Cerraste sesión.'); }
    else if (!cuentaGuardada()) { setSync('local'); authScreen('Tu sesión venció. Entra de nuevo: lo que anotaste está guardado en este celular y se sube al entrar.'); }
  });
  if (cuentaGuardada()) setSync('offline'); /* mientras se renueva la sesión, se trabaja con lo del celular */
  sb.auth.getSession().then(({ data }) => {
    if (data.session) return;
    /* sin internet la sesión no se puede renovar, pero sigue guardada: se abre la app normal y se reintenta sola */
    if (cuentaGuardada()) { setSync('offline'); reintentarSesion(); }
    else authScreen();
  }).catch(() => { if (cuentaGuardada()) { setSync('offline'); reintentarSesion(); } else authScreen(); });
}
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache:'none' }).then(r => r.update()).catch(() => {});
/* versión nueva publicada: se recarga sola al abrir o volver a la app */
async function checkVersion(){
  if (location.protocol !== 'https:' || (SM || F || BF || RF || PF || IF || QR)) return;
  try { const v = (await (await fetch('version.json?t=' + Date.now(), { cache:'no-store' })).json()).v;
    if (v && v !== BUILD) { let last = 0; try { last = +sessionStorage.getItem('caudal.reloaded') || 0; } catch (_) {}
      if (Date.now() - last > 60000) { try { sessionStorage.setItem('caudal.reloaded', String(Date.now())); if (PIN.abierto) sessionStorage.setItem('caudal.pinpase', String(Date.now())); } catch (_) {} location.reload(); } } } catch (_) {}
}
setTimeout(checkVersion); /* al terminar de cargar el script: antes, los formularios (F, PF...) aún no existen */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });

