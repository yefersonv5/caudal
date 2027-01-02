/* ---------- Rendimientos: los intereses que paga el banco cada mes ----------
   Reescrito el 1 ene 2027 (pedido de Yeferson: que los calcule bien, los registre solos, avise para contrastar y aprenda).
   Cálculo: por cada bolsillo, el saldo de cada día del mes anterior por la tasa diaria que equivale a la efectiva anual
   (S.settings.rate). Eso da el interés bruto: el "Abono intereses mes anterior" de Lulo. Ese mismo día, horas después, salen la
   retención en la fuente (7 % del abono) y el 4x1000 de esa retención: lo que queda es intNeto() del bruto, exacto al centavo en sus
   capturas del 2 ene 2027. Lo aprendido de los meses confirmados (intFactor) solo reemplaza esa regla si se aparta de verdad (otra
   tasa, otro banco): una diferencia pequeña viene del día en que se movió la plata, no de lo que cobra el banco.
   Ciclo: el día de pago, al abrir la app y después de sincronizar, intAuto() registra un ingreso de Rendimientos por bolsillo y
   queda "por comparar"; él lo contrasta a mano o con una captura, y lo confirmado alimenta el cálculo del mes siguiente.
   Configuración en S.settings.avisos.rinde (sin cambios de base, se sincroniza):
   { dia, solo:false si no quiere que se registren solos, no:[cuentas que no rinden], tasas:[{ desde, v }],
     meses:{ 'AAAA-MM':{ e:'auto' | 'ok', b:{cuenta:bruto}, x:{cuenta:estimado}, r:{cuenta:lo que llegó}, y:[cuentas ya cuadradas] } } } */
const intCfg = () => avConf().rinde || {};
const intDia = () => +intCfg().dia || 2;
const intYm = (d = new Date()) => ymKey(d);
const intMes = ym => (intCfg().meses || {})[ym] || {};
const intSuma = m => Object.values(m).reduce((a, v) => a + v, 0);
const tasaTxt = v => String(+(+v).toFixed(2)).replace('.', ',') + ' %';
/* cambia la configuración sin repintar ni guardar (quien la llama guarda) */
function intPon(fn){ const c = JSON.parse(JSON.stringify(avConf())); c.rinde = c.rinde || {}; c.rinde.meses = c.rinde.meses || {}; fn(c.rinde); S.settings.avisos = c; }
/* lo que queda del abono: menos la retención en la fuente (7 % si no ha puesto otra: rinde.ret) y el 4x1000 de esa retención */
const intRet = () => { const r = intCfg().ret; return r >= 0 ? +r : 7; };
const intNeto = () => 1 - intRet() / 100 * 1.004;
let INT = null;
const intCat = () => catUsada('rinde', () => S.categories.find(c => c.type === 'ingreso' && !c.parentId && /rendim|inter[eé]s/i.test(c.name)));
function intCatCrear(){
  let c = intCat();
  if (!c) { c = { id:uid(), name:'Rendimientos', emoji:'📈', type:'ingreso', parentId:null, order:999, hidden:false }; S.categories.push(c); }
  return c;
}
/* cuentas que pueden rendir: ni tarjeta, ni deuda, ni efectivo */
const intPuede = a => !a.hidden && !isCard(a) && !esDeuda(a) && !esEfectivo(a.id);
const intCuentas = () => S.accounts.filter(a => intPuede(a) && !(intCfg().no || []).includes(a.id));
/* la tasa que regía ese día: al cambiarla, lo de antes se sigue calculando con la anterior */
function tasaEn(f){ let v = +S.settings.rate || 0; const l = intCfg().tasas || []; if (l.length) { v = l[0].v; for (const t of l) if (t.desde <= f) v = t.v; } return v; }
function tasaPoner(v){
  const antes = +S.settings.rate || 0; if (v === antes) return;
  if (antes) intPon(c => { const hoy = iso(new Date()), l = (c.tasas && c.tasas.length ? c.tasas : [{ desde:'', v:antes }]).filter(t => t.desde !== hoy); l.push({ desde:hoy, v }); c.tasas = l; });
  S.settings.rate = v;
}
/* interés bruto de cada cuenta entre dos fechas (las dos incluidas), día por día con su saldo al cierre */
function intBruto(desde, hasta){
  const ids = new Set(intCuentas().map(a => a.id)), out = {}, B = {}, D = {};
  for (const t of S.transactions) { if (t.pending && t.type === 'transferencia') continue;
    for (const [id, v] of t.type === 'transferencia' ? [[t.accountId, -t.amount], [t.toAccountId, t.amount]] : [[t.accountId, t.type === 'gasto' ? -t.amount : t.amount]]) {
      if (!ids.has(id) || t.date > hasta) continue;
      if (t.date < desde) B[id] = (B[id] || 0) + v; else (D[t.date] = D[t.date] || []).push([id, v]); } }
  for (const d = parseISO(desde); iso(d) <= hasta; d.setDate(d.getDate() + 1)) {
    const f = iso(d); for (const [id, v] of D[f] || []) B[id] = (B[id] || 0) + v;
    const q = Math.pow(1 + tasaEn(f) / 100, 1 / 365) - 1; for (const id in B) if (B[id] > 0) out[id] = (out[id] || 0) + B[id] * q; }
  return out;
}
/* lo que se paga en el mes ym es lo que rindió el mes anterior completo */
const intLapso = ym => { const [y, m] = ym.split('-').map(Number); return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m - 1, 0))]; };
/* ingresos de Rendimientos registrados en un mes, por cuenta */
function intTx(ym){ const c = intCat(); return c ? S.transactions.filter(t => t.type === 'ingreso' && t.categoryId === c.id && t.date.startsWith(ym)) : []; }
const intHechos = () => intTx(intYm());
function intRegistrados(ym = intYm()){ const r = {}; for (const t of intTx(ym)) r[t.accountId] = (r[t.accountId] || 0) + t.amount; return r; }

/* meses que enseñan algo: los confirmados y los que registró él mismo antes de esto. Lo registrado solo y sin comparar no
   cuenta: sería aprender de sí mismo */
function intHistoria(antes){
  const out = [], cat = intCat(), h = new Date();
  if (!cat) return out;
  for (let i = 0; i < 12; i++) { const ym = ymKey(new Date(h.getFullYear(), h.getMonth() - i, 1)), M = intMes(ym); if ((antes && ym >= antes) || M.e === 'auto') continue;
    const real = M.r || intRegistrados(ym); if (!Object.keys(real).length) continue;
    out.push({ ym, real, bruto:M.b || intBruto(...intLapso(ym)), x:M.x }); }
  return out;
}
/* qué parte del bruto llega de verdad. general: el centro de lo visto en todos los bolsillos, con más peso a lo reciente y a los
   saldos grandes. por cuenta: solo si una se aparta siempre igual de las demás (por ejemplo, la principal con otra tasa) o no rinde */
function intFactor(antes){
  /* si cambió la retención, lo de antes ya no enseña */
  const desde = intCfg().retD || '', H = intHistoria(antes).filter(m => m.ym > desde), L = [], C = {}, neto = intNeto();
  H.forEach((m, i) => { for (const [id, r] of Object.entries(m.real)) { const b = m.bruto[id] || 0; if (b < 500) continue; const q = r / b;
    (C[id] = C[id] || []).push(q); if (q > .5 && q < 1.4) L.push([q, b * Math.pow(.5, i / 2)]); } });
  const m = L.length ? medianaPeso(L) : neto, g = Math.abs(m - neto) < .03 ? neto : m, por = {};
  for (const id in C) { const [u, v] = C[id]; if (u === 0) por[id] = 0; else if (v !== undefined && Math.abs(u - v) < .04 && Math.abs((u + v) / 2 - g) > .03 && u < 1.6) por[id] = (u + v) / 2; }
  return { g, por, meses:H.length, aprendio:L.length > 0 };
}
function intAplica(bruto, F){ const o = {}; for (const id in bruto) { const v = Math.round(bruto[id] * (id in F.por ? F.por[id] : F.g)); if (v > 0) o[id] = v; } return o; }
const intEstimados = (ym = intYm()) => S.settings.rate ? intAplica(intBruto(...intLapso(ym)), intFactor(ym)) : {};
/* lo que va rindiendo este mes y cuánto sería al cierre si los saldos siguen como hoy */
function intProyeccion(){
  if (!S.settings.rate) return { va:0, cierre:0 };
  const h = new Date(), F = intFactor(), va = intSuma(intAplica(intBruto(iso(new Date(h.getFullYear(), h.getMonth(), 1)), iso(h)), F));
  const hoy = intSuma(intAplica(Object.fromEntries(Object.entries(intBruto(iso(h), iso(h))).map(([k, v]) => [k, v * 1000])), F)) / 1000;
  return { va, cierre:va + hoy * (daysInMonth(h.getFullYear(), h.getMonth()) - h.getDate()) };
}
/* ¿esta diferencia parece interés? Hasta el doble de lo calculado (o $20.000 si no hay tasa) */
const intCreible = (v, est) => v > 0 && v <= (S.settings.rate ? Math.max(1000, est * 2) : 20000);

/* ----- registro automático ----- */
/* Devuelve si cambió algo; quien la llama guarda. Corre después de traer la nube (nube.js) y, sin cuenta, al abrir.
   No duplica: los ids son fijos (int-mes-cuenta), así dos dispositivos crean la misma fila; si ya registró los del mes, no hace
   nada; y si cuadró una cuenta con el banco, el interés ya está en su saldo y esa no se toca */
function intAuto(){
  try {
    const ym = intYm(), h = new Date(), M = intMes(ym);
    if (S.demo || !S.settings.rate || intCfg().solo === false || M.e || h.getDate() < intDia() || intHechos().length) return false;
    const x = intEstimados(ym); if (!Object.keys(x).length) return false;
    const dia = ym + '-' + pad(intDia()), c = intCatCrear(), ya = []; let n = 0;
    for (const [id, v] of Object.entries(x)) {
      const q = S.transactions.filter(t => t.type === 'ajuste' && t.src === 'cuadre' && t.accountId === id && t.date >= ym + '-01' && t.date <= ym + '-31'), dif = q.reduce((a, t) => a + t.amount, 0);
      if (q.length && ((dif > v * .5 && dif < v * 1.5) || q.some(t => t.date > dia))) { ya.push(id); continue; }
      S.transactions.push({ id:'int-' + ym + '-' + id, type:'ingreso', amount:v, date:dia, ts:Date.now() + n, accountId:id, categoryId:c.id, note:'Intereses del mes', src:'intereses' }); n++;
    }
    const b = intBruto(...intLapso(ym));
    intPon(r => { r.meses[ym] = { e:'auto', x, b:Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)])), ...(ya.length ? { y:ya } : {}) };
      for (const k of Object.keys(r.meses).sort().slice(0, -24)) delete r.meses[k]; });
    FCACHE = null; sortTx(S); return true;
  } catch (e) { console.warn('intereses', e); return false; } /* si algo falla aquí, la app abre igual */
}

/* ----- aviso para comparar ----- */
function interesesBanner(){
  const h = new Date(), ym = intYm(), M = intMes(ym), luego = lsGet('int.luego') === iso(h);
  if (S.demo || luego) return '';
  const bot = '<button class="btn sm ghost" data-intluego>Aún no</button><button class="btn sm" data-intmano>';
  const caja = (t, s, b) => '<div class="banner"><span><b>' + t + '</b> ' + s + '</span><span style="display:flex;gap:6px;flex-wrap:wrap">' + bot + b + '</button></span></div>';
  if (M.e === 'auto') return caja('Llegaron los intereses del mes.', 'Registré ' + money(intSuma(intRegistrados(ym))) + '. Compáralos con tu banco.', 'Comparar');
  if (M.e || h.getDate() < intDia() || h.getDate() > 12 || intHechos().length || !intCuentas().length) return '';
  return caja('Llegaron los intereses del mes.', 'Regístralos para que tus bolsillos sigan cuadrados.', 'Registrar');
}

/* ----- comparar con el banco: un campo por bolsillo ----- */
/* último cuadre de la cuenta hecho después del registro: si cambia el interés, ese cuadre absorbe la diferencia y el saldo,
   que ya era el del banco, no se mueve */
const intCuadre = (acc, t) => S.transactions.filter(x => x.type === 'ajuste' && x.src === 'cuadre' && x.accountId === acc && (x.ts || 0) > (t.ts || 0) && x.date >= t.date).sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
/* ym: un mes ya comparado que se quiere corregir (Ajustes › Rendimientos); sin él, el mes en curso */
function intOpen(ym = intYm()){
  const M = intMes(ym), reg = intRegistrados(ym), x = M.x || intEstimados(ym), b = M.b || intBruto(...intLapso(ym));
  INT = { ym, x, b, y:M.y || [], amt:{} };
  for (const a of S.accounts) if (reg[a.id] || (intPuede(a) && ((x[a.id] || 0) > 0 || b[a.id] >= 500))) INT.amt[a.id] = (M.y || []).includes(a.id) ? 0 : reg[a.id] || x[a.id] || 0;
  if (!Object.keys(INT.amt).length) for (const a of intCuentas()) INT.amt[a.id] = 0;
  INT.ini = JSON.stringify(INT.amt); intDraw();
}
const intBoton = () => { const t = intSuma(INT.amt); return intMes(INT.ym).e === 'auto' && JSON.stringify(INT.amt) === INT.ini ? 'Todo coincide' : 'Guardar ' + money(t); };
function intDraw(){
  const e = intMes(INT.ym).e, auto = !!e;
  let h = '<div class="sheet-h"><b id="sheet-title">Intereses ' + (INT.ym === intYm() ? 'del mes' : 'de ' + MESL[+INT.ym.slice(5) - 1]) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form int">' +
    '<p class="insight" style="margin:0">' + (e === 'ok' ? 'Corrige lo que quedó en cada bolsillo. Si lo cuadraste después con el banco, su saldo no cambia.' : auto ? 'Esto fue lo que calculé y registré. Si tu banco pagó otra cosa, escribe lo que quedó: el abono menos la retención en la fuente y su 4x1000, que salen el mismo día más tarde. Si un bolsillo no recibió nada, déjalo en blanco.'
      : 'Escribe lo que le quedó a cada bolsillo: el abono menos la retención en la fuente y su 4x1000.' + (S.settings.rate ? ' Viene sugerido con lo calculado.' : '')) + '</p>' +
    (aiOn() && INT.ym === intYm() && e !== 'ok' ? '<button class="btn ghost block" type="button" data-intfoto>Comparar con una captura</button>' : '') + '<div>';
  h += Object.keys(INT.amt).map(id => '<div class="set"><div class="t"><b>' + esc(accShort(id)) + '</b><span>' + (INT.y.includes(id) ? 'Ya la habías cuadrado: no registré nada' : INT.x[id] ? 'Calculé ' + money(INT.x[id]) + (INT.b[id] ? ' · abono de ' + money(Math.round(INT.b[id])) : '') : 'Sin cálculo') + '</span></div><input inputmode="numeric" class="num" data-intacc="' + esc(id) + '" value="' + (INT.amt[id] ? nf.format(INT.amt[id]) : '') + '" placeholder="0" aria-label="Interés de ' + esc(accShort(id)) + '"></div>').join('');
  h += '</div><button class="btn accent block" data-intgo>' + intBoton() + '</button></div>';
  pintarHoja(h);
}
/* deja el interés real de cada cuenta. foto: viene de la captura, los saldos sí deben moverse hasta lo que dice el banco */
function intGuardar(montos, ym, foto){
  const c = intCatCrear(), M = intMes(ym), dia = ym + '-' + pad(intDia()), hoy = iso(new Date()), F = intFactor(ym), b = M.b || intBruto(...intLapso(ym)), x = M.x || (S.settings.rate ? intAplica(b, F) : {}), r = { ...(M.r || {}) };
  for (const [id, v0] of Object.entries(montos)) {
    const v = Math.max(0, Math.round(v0)), txs = intTx(ym).filter(t => t.accountId === id), t = txs[0], antes = txs.reduce((a, q) => a + q.amount, 0);
    if (v !== antes) {
      const cq = foto ? null : t ? intCuadre(id, t) : (M.y || []).includes(id) ? intCuadre(id, { date:ym + '-01', ts:0 }) : null;
      if (t) { t.amount += v - antes; if (t.amount <= 0) S.transactions = S.transactions.filter(q => q !== t); }
      else S.transactions.push({ id:'int-' + ym + '-' + id, type:'ingreso', amount:v, date:dia < hoy ? dia : hoy, ts:Date.now(), accountId:id, categoryId:c.id, note:'Intereses del mes', src:'intereses' });
      if (cq) cq.amount -= v - antes;
    }
    if (v || !(M.y || []).includes(id)) r[id] = v; /* de una ya cuadrada sin valor no se sabe cuánto fue: no enseña */
  }
  intPon(q => { q.meses[ym] = { e:'ok', x, b:Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v)])), r, ...(M.y ? { y:M.y } : {}) }; });
  sortTx(S); save(); render();
  const E = Object.keys(r).filter(k => x[k]), e = E.reduce((a, k) => a + x[k], 0), R = E.reduce((a, k) => a + r[k], 0);
  toast(!e ? 'Intereses registrados' : Math.abs(R - e) < Math.max(50, e * .005) ? 'Listo: el cálculo coincidió' : 'Listo: llegó ' + tasaTxt((Math.abs(R - e) / e * 100).toFixed(1)) + (R > e ? ' más' : ' menos') + ' de lo calculado. Lo tengo en cuenta', 3600);
}
/* fila de la captura (tarjeta.js): r.diff es lo que el banco tiene de más o de menos frente a Caudal, que ya incluye lo registrado */
function intFila(r){
  const reg = intRegistrados()[r.a.id] || 0, est = (FS.intX = FS.intX || intMes(intYm()).x || intEstimados())[r.a.id] || 0, real = reg + r.diff;
  return { reg, est, real, ok:reg ? real >= 0 && Math.abs(r.diff) <= Math.max(1000, reg * .5) : r.diff === 0 || intCreible(r.diff, est) };
}

/* ----- Ajustes › Rendimientos ----- */
function rindeCard(){
  const v = +S.settings.rate || 0, c = intCfg(), no = c.no || [], solo = c.solo !== false, F = intFactor(), P = intProyeccion(), prox = nextDay(intDia());
  const set = (t, s, x, i) => '<div class="set"' + (i ? '' : ' style="border-top:0"') + '><div class="t"><b>' + t + '</b><span>' + s + '</span></div>' + x + '</div>';
  let h = '';
  if (v) h += '<section class="card"><div class="card-h"><h2>Este mes</h2></div><div><span class="label">Llevas en intereses</span><div class="tile-v num">≈ ' + money(P.va) + '</div></div>' +
    '<p class="insight">Si tus saldos siguen como hoy, serían unos <b>' + money(P.cierre) + '</b>, que llegan el ' + intDia() + ' de ' + MESL[(new Date().getMonth() + 1) % 12] + '.</p></section>';
  h += '<section class="card"><div class="card-h"><h2>Tu cuenta</h2></div><div>' +
    set('Tasa', '% efectivo anual que ofrece tu banco. Si cambia, lo nuevo cuenta desde ese día.', '<input inputmode="decimal" id="r-tasa" value="' + (v ? String(v).replace('.', ',') : '') + '" placeholder="Ej. 10" aria-label="Tasa efectiva anual" style="width:84px">', 0) +
    set('Día en que llegan', 'El día del mes en que tu banco los paga.', '<select id="r-dia" aria-label="Día de pago de intereses">' + Array.from({ length:10 }, (_, i) => '<option' + (i + 1 === intDia() ? ' selected' : '') + '>' + (i + 1) + '</option>').join('') + '</select>', 1) +
    set('Retención en la fuente', '% que tu banco descuenta de cada abono.', '<input inputmode="decimal" id="r-ret" value="' + String(intRet()).replace('.', ',') + '" aria-label="Retención en la fuente" style="width:84px">', 1) +
    set('Registrarlos solos', solo ? 'Ese día los anoto en cada bolsillo y te aviso para compararlos.' : 'Ese día solo te aviso, sin anotar nada.', '<button class="pill" data-rsolo aria-pressed="' + solo + '">' + (solo ? 'Sí' : 'No') + '</button>', 1) +
    '</div><details class="fold"' + (ui.rinde ? ' open' : '') + '><summary>Cuentas que rinden<span>' + intCuentas().length + ' de ' + S.accounts.filter(intPuede).length + '</span></summary><div class="fold-b"><div class="chips">' +
    S.accounts.filter(intPuede).map(a => '<button type="button" class="chip" data-rcta="' + esc(a.id) + '" aria-pressed="' + !no.includes(a.id) + '">' + esc(accShort(a.id)) + '</button>').join('') + '</div></div></details></section>';
  if (!v) return h;
  /* lo aprendido: qué tanto de la tasa llega de verdad y cómo le ha ido mes a mes */
  const pct = Math.round(F.g * 1000) / 10, H = intHistoria(), ef = (Math.pow(1 + (Math.pow(1 + v / 100, 1 / 365) - 1) * F.g, 365) - 1) * 100;
  h += '<section class="card"><div class="card-h"><h2>Lo que he aprendido</h2></div>' + (!F.aprendio ? '<p class="insight">Aún no he comparado ningún mes. Descuento la retención en la fuente, el ' + tasaTxt(intRet()) + ', y su 4x1000.</p>'
    : '<p class="insight">Te llega el <b>' + tasaTxt(pct) + '</b> de lo que da la tasa: en la práctica, un <b>' + tasaTxt(ef.toFixed(1)) + '</b> anual.' + (F.g === intNeto() ? ' Lo demás es la retención en la fuente, el ' + tasaTxt(intRet()) + ', y su 4x1000.' : '') + '</p>' +
      Object.entries(F.por).filter(([id]) => accById(id)).map(([id, q]) => '<p class="note" style="padding:0">' + esc(accShort(id)) + (q ? ' va aparte: le llega el ' + tasaTxt((q * 100).toFixed(1)) + '.' : ' no recibió nada la última vez, así que no le calculo.') + '</p>').join('')) +
      (!H.length ? '' : '<div>' + H.slice(0, 6).map((m, i) => { const x = m.x || intAplica(m.bruto, intFactor(m.ym)), ks = Object.keys(m.real).filter(k => x[k]), e = ks.reduce((a, k) => a + x[k], 0), R = ks.reduce((a, k) => a + m.real[k], 0), [, hasta] = intLapso(m.ym), d = e ? (R - e) / e * 100 : 0;
        return set('Lo de ' + MESL[parseISO(hasta).getMonth()], 'Calculado ' + money(e) + (Math.abs(d) < .5 ? ' · coincidió' : ' · llegó ' + tasaTxt(Math.abs(d).toFixed(1)) + (d > 0 ? ' más' : ' menos')), '<span class="r-mes"><b class="num">' + money(R) + '</b><button class="pill" type="button" data-intmes="' + m.ym + '">Corregir</button></span>', i); }).join('') + '</div>') + '</section>';
  return h;
}

document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.intacc; if (!k || !INT) return;
  INT.amt[k] = pesosCampo(e.target);
  const b = document.querySelector('[data-intgo]'); if (b) b.textContent = intBoton();
});
document.addEventListener('change', e => {
  if (e.target.id === 'r-tasa') { const v = parseFloat(String(e.target.value).replace(',', '.')); tasaPoner(v > 0 && v < 100 ? v : 0); save(); render(); toast('Tasa guardada'); }
  if (e.target.id === 'r-ret') { const v = parseFloat(String(e.target.value).replace(',', '.')); if (!(v >= 0 && v < 50)) { toast('Escribe un porcentaje entre 0 y 50'); return render(); }
    if (v !== intRet()) intPon(c => { if (v === 7) { delete c.ret; delete c.retD; } else { c.ret = v; c.retD = intYm(); } }); save(); render(); toast('Retención guardada'); }
  if (e.target.id === 'r-dia') { const v = +e.target.value; intPon(c => { c.dia = v; }); save(); render(); toast('Día guardado'); }
});
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.intluego !== undefined) { e.stopPropagation(); lsSet('int.luego', iso(new Date())); return render(); }
  if (d.intmano !== undefined) { e.stopPropagation(); return intOpen(); }
  if (d.intmes) { e.stopPropagation(); return intOpen(d.intmes); }
  if (d.intfoto !== undefined) { e.stopPropagation(); INT = null; FS = { files:[], res:null, busy:false, modo:'int' }; return fsDraw(); }
  if (d.intgo !== undefined && INT) { e.stopPropagation(); const { amt, ym } = INT; INT = null; closeSheet(); return intGuardar(amt, ym); }
  if (d.rsolo !== undefined) { e.stopPropagation(); intPon(c => { c.solo = c.solo === false; }); save(); return render(); }
  if (d.rcta) { e.stopPropagation(); ui.rinde = true; intPon(c => { const l = c.no || []; c.no = l.includes(d.rcta) ? l.filter(x => x !== d.rcta) : l.concat(d.rcta); }); save(); return render(); }
}, true);
