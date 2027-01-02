/* ---------- Tu año en Caudal ----------
   Un resumen del año en pantallas completas que avanzan solas (1 ene 2027, pedido de Yeferson). Sin IA: todo sale de sumar y
   contar los movimientos. Queda listo el 31 de diciembre desde las 6 p. m. y se recalcula cada vez que se abre, así recoge lo que
   se anote después. Reglas suyas: que informe, sin preguntas ni nada que haya que tocar para descubrir; datos importantes; los
   colores de la app, con el ingreso en negro o blanco y el gasto en naranja; sin personalidad de gasto.
   Lo fijo es el diseño. Las categorías nuevas entran solas; una pantalla sin datos suficientes no sale.
   Ajustes en S.settings.avisos.recap (sin cambios de base, se sincroniza), desde Ajustar el recap:
   { cat:{ idCategoria:'nombre del grupo' | '' (va sola) }, ing:{ 'AAAA':[{ m:1 a 12, v }] } sueldos que no quedaron anotados } */
const RC_HORA = 18, RC_PEQ = 20000;
/* grupos de entrada, por el nombre de la categoría; lo que él elija en Ajustar manda sobre esto */
const RC_GRUPOS = [['Comer y beber por fuera', /^(comidas?|bebidas?|snacks?|restaurantes?|domicilios?)$/i], ['La moto', /\bmoto\b|gasolina|parqueadero/i]];
const rcCfg = () => avConf().recap || {};
function rcGuardar(fn){ avGuardar(c => { c.recap = c.recap || {}; fn(c.recap); }); }
/* en qué grupo cae una categoría: el elegido, el de entrada, o su categoría principal. Otros se abre por dentro, porque junta cosas distintas */
function rcGrupo(c){
  if (!c) return 'Sin categoría';
  const k = (rcCfg().cat || {})[c.id], p = c.parentId ? cat(c.parentId) : null, n = partirEmoji(c.name).name;
  if (k !== undefined) return k || n;
  const casa = /mercado/i.test((p || c).name), g = !casa && RC_GRUPOS.find(x => x[1].test(n)); if (g) return g[0];
  if (/^otros?$/i.test((p || c).name)) return !p ? 'Varios' : S.categories.some(x => !x.parentId && x.type === 'gasto' && norm(x.name) === norm(n)) ? n + ' (en Otros)' : n;
  return partirEmoji((p || c).name).name;
}
/* lo que el plan clasifica como ahorro (las cadenas) no es gasto: va aparte */
function rcAportes(){ const r = new Set(); for (const pl of S.plans || []) if (!pl.borrador) for (const i of pl.items || []) if (i.cls === 'Ahorro') for (const c of i.cats || []) r.add(c); return r; }
const rcGastos = y => { const ap = rcAportes(), G = [], A = []; for (const t of S.transactions) { if (t.type !== 'gasto' || t.pending || !t.date.startsWith(y + '-')) continue; const c = cat(t.categoryId); (c && (ap.has(c.id) || ap.has(c.parentId)) ? A : G).push(t); } return { G, A }; };
/* hay recap de un año con al menos 60 gastos en 3 meses distintos, desde su 31 de diciembre en la tarde */
const rcListo = y => new Date() >= new Date(y, 11, 31, RC_HORA);
function rcAnios(){ const h = {}; for (const t of S.transactions) if (t.type === 'gasto' && !t.pending) { const y = t.date.slice(0, 4), x = h[y] = h[y] || { n:0, m:new Set() }; x.n++; x.m.add(t.date.slice(5, 7)); }
  return S.demo ? [] : Object.keys(h).filter(y => h[y].n >= 60 && h[y].m.size >= 3 && rcListo(+y)).map(Number).sort((a, b) => b - a); }
const rcSuma = l => l.reduce((a, t) => a + t.amount, 0);
/* partes de 100 que siempre suman 100 */
function rcCien(l){ const T = l.reduce((a, v) => a + v, 0) || 1, e = l.map(v => v / T * 100), f = e.map(Math.floor); let r = 100 - f.reduce((a, v) => a + v, 0);
  e.map((v, i) => [v - f[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (r-- > 0) f[i]++; }); return f; }
function rcDatos(y){
  const { G, A } = rcGastos(y), D = { y, G, gasto:rcSuma(G), n:G.length, aporte:rcSuma(A), apNom:[...new Set(A.map(t => partirEmoji(((c => c.parentId ? cat(c.parentId) : c)(cat(t.categoryId))).name).name))] };
  /* ingresos: lo que entra a una cuenta apartada es de otros (cadenas), salvo los intereses; más los sueldos que faltaban por anotar */
  const sc = salaryCat(), ic = intCat(), falta = (rcCfg().ing || {})[y] || [], I = S.transactions.filter(t => t.type === 'ingreso' && !t.pending && t.date.startsWith(y + '-') && ((ic && t.categoryId === ic.id) || !(accById(t.accountId) || {}).apart));
  const esS = t => sc && (t.categoryId === sc.id || (cat(t.categoryId) || {}).parentId === sc.id), sueldo = rcSuma(I.filter(esS)) + falta.reduce((a, x) => a + x.v, 0), inter = ic ? rcSuma(I.filter(t => t.categoryId === ic.id)) : 0;
  D.ingreso = rcSuma(I) + falta.reduce((a, x) => a + x.v, 0); D.sueldo = sueldo;
  const not = new Map(); for (const t of I) if (!esS(t) && !(ic && t.categoryId === ic.id) && t.note && !/^(ingresos?|otros?)$/i.test(t.note.trim())) { const k = norm(t.note), x = not.get(k) || { n:t.note.trim(), s:0 }; x.s += t.amount; not.set(k, x); }
  const de = [...not.values()].filter(x => x.s >= D.ingreso * .005).sort((a, b) => b.s - a.s).slice(0, 2);
  D.fuentes = [['Sueldo y primas', sueldo], ...de.map(x => [x.n, x.s]), ['Intereses', inter]]; D.fuentes.push(['Otros', D.ingreso - D.fuentes.reduce((a, x) => a + x[1], 0)]); D.fuentes = D.fuentes.filter(x => x[1] > 0);
  /* por mes y por día */
  D.sale = Array(12).fill(0); D.entra = Array(12).fill(0); for (const t of G) D.sale[+t.date.slice(5, 7) - 1] += t.amount; for (const t of I) D.entra[+t.date.slice(5, 7) - 1] += t.amount; for (const x of falta) D.entra[x.m - 1] += x.v;
  D.dias = []; const por = {}; for (const t of G) por[t.date] = (por[t.date] || 0) + t.amount;
  const sem = Array(7).fill(0); let racha = 0, hoy = iso(new Date()); D.racha = 0;
  for (const d = new Date(y, 0, 1, 12); d.getFullYear() === y; d.setDate(d.getDate() + 1)) { const f = iso(d), v = por[f] || 0; D.dias.push({ f, v }); sem[d.getDay()] += v; racha = v || f > hoy ? 0 : racha + 1; D.racha = Math.max(D.racha, racha); }
  D.con = D.dias.filter(x => x.v).length; D.caro = D.dias.reduce((a, x) => x.v > a.v ? x : a); D.semana = sem.indexOf(Math.max(...sem));
  /* en qué se fue */
  const U = new Map(); for (const t of G) { const c = cat(t.categoryId), k = rcGrupo(c), u = U.get(k) || { k, s:0, n:0, sub:new Map(), tx:[] }; u.s += t.amount; u.n++; u.tx.push(t); const q = c ? partirEmoji(c.name).name : k, z = u.sub.get(q) || { k:q, s:0, n:0 }; z.s += t.amount; z.n++; u.sub.set(q, z); U.set(k, u); }
  D.top = [...U.values()].sort((a, b) => b.s - a.s);
  D.grandes = G.slice().sort((a, b) => b.amount - a.amount).slice(0, 5); D.peq = G.filter(t => t.amount < RC_PEQ);
  /* ahorros al cierre: cuentas de ahorro a la vista; las apartadas van en una nota */
  const B = balances(y + '-12-31'), ah = S.accounts.filter(a => !a.hidden && !isCard(a) && !esDeuda(a) && /ahorro/i.test(a.group || '') && (B[a.id] || 0) >= 1000).map(a => ({ n:accShort(a.id), v:B[a.id], ap:!!a.apart })).sort((a, b) => b.v - a.v);
  D.ahorros = ah.filter(x => !x.ap); D.aparte = ah.filter(x => x.ap); D.ahorro = D.ahorros.reduce((a, x) => a + x.v, 0);
  return D;
}
/* el tema del año: lo que más creció frente al año anterior o, sin año anterior, lo más grande que no sea del día a día (mercado y comida) */
function rcTema(D, P){
  const l = D.top.filter(u => !/mercado|comer|comida|^varios$|sin categor/i.test(u.k) && u.s > D.gasto * .03);
  if (P) { const q = l.map(u => ({ u, d:u.s - ((P.top.find(x => x.k === u.k) || {}).s || 0) })).sort((a, b) => b.d - a.d)[0]; if (q && q.d > 0) return q.u; }
  return l[0] || null;
}
const rcNombre = t => { const n = (t.note || '').trim() || partirEmoji((cat(t.categoryId) || { name:'Gasto' }).name).name; return n.length > 34 ? n.slice(0, 33).trim() + '…' : n; };
/* círculos a escala: dos arriba y tres abajo. El mismo factor sirve para los puntos de las compras pequeñas; u = 1 % del ancho */
function rcCirculos(D){
  const q = D.grandes.map(t => Math.sqrt(t.amount)), f1 = 2 * (q[0] + q[1]), f2 = 2 * (q[2] + q[3] + q[4]), med = Math.sqrt(rcSuma(D.peq) / D.peq.length), n = D.peq.length;
  let k = Math.min(80 / f1, 78 / f2, 54 / (2 * q[0] + 2 * q[2])), paso;
  for (;;) { paso = Math.max(k * med * 2.7, 1.2); if (Math.floor(84 / paso) * Math.floor(47 / paso) >= n || k < .001) break; k *= .96; }
  const r = q.map(v => v * k), c = []; let x = 7; for (let i = 0; i < 2; i++) { c.push([x + r[i], r[0], r[i]]); x += 2 * r[i] + 3; }
  x = 7; for (let i = 2; i < 5; i++) { c.push([x + r[i], 2 * r[0] + 2 + r[2], r[i]]); x += 2 * r[i] + 3; }
  return { c, alto:2 * r[0] + 2 + 2 * r[2], rp:k * med, paso, cols:Math.floor(84 / paso) };
}

/* ----- las pantallas: fondo (bg), dibujo (m) y segundos (seg; 0 espera un toque) ----- */
function rcPantallas(D, P){
  const C = { nar:PAL_RC.nar, tin:PAL_RC.tin, cre:PAL_RC.cre, g1:PAL_RC.g1, g2:PAL_RC.g2, g3:PAL_RC.g3 }, L = [], y = D.y;
  const v = n => '<b data-v="' + Math.round(n) + '"></b>', fila = (t, n, txt) => '<p><span>' + esc(t) + '</span>' + (txt !== undefined ? '<b>' + esc(txt) + '</b>' : v(n)) + '</p>', filas = (h, i) => '<div class="rc-fil rc-in" style="--i:' + (i || 6) + '">' + h + '</div>';
  const tit = t => '<p class="rc-k rc-in">' + t + '</p>', hueco = '<div class="rc-exp"></div>', sep = n => '<div style="height:calc(var(--u)*' + n + ')"></div>', p = (t, i) => '<p class="rc-p rc-in" style="--i:' + (i || 4) + '">' + t + '</p>', nota = t => '<p class="rc-n rc-in" style="--i:8">' + t + '</p>';
  const cifra = (n, nar) => '<div class="rc-g rc-est rc-aj" style="--i:1' + (nar ? ';color:' + C.nar : '') + '" data-cu="' + Math.round(n) + '"></div>', grande = (t, s) => '<div class="rc-g rc-est" style="--i:1;font-size:calc(var(--u)*' + s + ')">' + t + '</div>';
  const vs = (a, b) => { if (!b) return ''; const d = Math.round((a - b) / b * 100); return d ? ' Es <b>' + Math.abs(d) + ' % ' + (d > 0 ? 'más' : 'menos') + '</b> que en ' + (y - 1) + '.' : ' Casi igual que en ' + (y - 1) + '.'; };
  const pon = (bg, o, h) => L.push({ bg:C[bg], fg:bg === 'tin' ? C.cre : C.tin, seg:9, m:'', ...o, h });
  const meses = D.sale.filter(x => x).length || 12, lista = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l[0] || '';
  pon('nar', { m:'corriente', co:[C.cre, C.g1, C.g2], y:.47, a:.16, seg:0 }, tit('Tu año en Caudal') + hueco + '<div class="rc-g rc-est rc-anio" style="--i:1">' + String(y).slice(0, 2) + '</div><div class="rc-g rc-est rc-anio" style="--i:2">' + String(y).slice(2) + '</div>' + hueco + '<button class="rc-bot rc-in" style="--i:5" data-rcsig>Empezar</button>');
  if (D.ingreso) pon('tin', { m:'corriente', co:[C.cre, C.g2, C.g3], y:.47, a:.045, fino:1 }, tit('En ' + y + ' te entraron') + sep(5) + cifra(D.ingreso) + sep(5) + p((D.sueldo ? 'Tu sueldo y tus primas fueron ' + Math.round(D.sueldo / D.ingreso * 100) + ' de cada 100 pesos. ' : '') + 'En promedio, ' + v(D.ingreso / meses) + ' al mes.' + vs(D.ingreso, P && P.ingreso)) + hueco + filas(D.fuentes.map(x => fila(x[0], x[1])).join('')));
  if (D.ingreso) { const queda = D.ingreso - D.gasto - D.aporte, [a, b, c] = queda >= 0 ? rcCien([D.gasto, D.aporte, queda]) : [Math.round(D.gasto / D.ingreso * 100), Math.round(D.aporte / D.ingreso * 100), 0];
    /* si los ingresos casi no están anotados, el porcentaje no dice nada */
    if (a <= 150) pon('cre', { m:'nivel', co:[C.nar, C.g1], nivel:a }, tit('De cada $100 que te entraron, gastaste') + hueco + '<div class="rc-g rc-niv rc-in" style="--i:1' + (a > 99 ? ';font-size:calc(var(--u)*58)' : '') + '">' + a + '</div>' + hueco + filas(fila('Gastos: ' + a, D.gasto) + (D.aporte ? fila(lista(D.apNom) + ': ' + b, D.aporte) : '') + (queda >= 0 ? fila('Te quedaron: ' + c, queda) : fila('Te faltaron', -queda)), 5)); }
  pon('tin', { m:'corriente', co:[C.nar, C.g2, C.g3], y:.66, a:.08, seg:7 }, tit(D.ingreso ? 'Y se te fueron' : 'En ' + y + ' se te fueron') + sep(5) + cifra(D.gasto, true) + sep(5) + p('En <b>' + nf.format(D.n) + ' gastos</b>. Unos ' + v(D.gasto / meses) + ' al mes.' + vs(D.gasto, P && P.gasto)) + hueco + (D.aporte ? nota('Sin contar tus aportes a ' + esc(lista(D.apNom)) + ': ' + v(D.aporte) + '.') : ''));
  { const mx = Math.max(...D.entra, ...D.sale) || 1, con = D.sale.map((s, i) => [s, i]).filter(x => x[0]), caro = con.reduce((a, x) => x[0] > a[0] ? x : a), liv = con.reduce((a, x) => x[0] < a[0] ? x : a), q = D.entra.map((e, i) => [e - D.sale[i], i]).reduce((a, x) => x[0] > a[0] ? x : a);
    pon('cre', { seg:11 }, tit('Mes a mes') + '<p class="rc-ley rc-in" style="--i:1">' + (D.ingreso ? '<span><i></i>Entró</span>' : '') + '<span><i class="nar"></i>Salió</span></p>' + sep(5) + '<div class="rc-mm rc-in" style="--i:2" aria-hidden="true">' + D.sale.map((s, j) => '<div style="--j:' + j + '"><span><i style="--h:' + D.entra[j] / mx + '"></i><i style="--h:' + s / mx + '"></i></span>' + 'EFMAMJJASOND'[j] + '</div>').join('') + '</div>' + sep(7) +
      filas(fila('Mes más caro: ' + MESL[caro[1]], caro[0]) + fila('Mes más liviano: ' + MESL[liv[1]], liv[0]) + (q[0] > 0 ? fila('Más te quedó: ' + MESL[q[1]], q[0]) : ''), 7)); }
  { const o = D.dias.map(x => x.v).sort((a, b) => b - a), mx = o[14] || o[0] || 1; let k = 0, h = '';
    for (let m = 0; m < 12; m++) { h += '<div><span>' + 'EFMAMJJASOND'[m] + '</span>'; for (const x of D.dias.filter(z => +z.f.slice(5, 7) === m + 1)) h += '<i style="--j:' + k++ + (x.v ? ';opacity:' + (.35 + .65 * Math.min(1, Math.sqrt(x.v / mx))).toFixed(2) + (x.v >= mx ? ';background:' + C.cre : '') : '') + '"></i>'; h += '</div>'; }
    const c = parseISO(D.caro.f); pon('nar', { seg:11 }, tit('Anotaste gastos en') + grande(D.con + ' <small>días</small>', 34) + sep(5) + '<div class="rc-cal rc-in" style="--i:2" aria-hidden="true">' + h + '</div>' + sep(5) + filas(fila('Día más caro: ' + c.getDate() + ' de ' + MESL[c.getMonth()], D.caro.v) + fila('Más días seguidos sin gastos', 0, String(D.racha)) + fila('Día en que más gastas', 0, DIAL[D.semana]), 7)); }
  const top = D.top.slice(0, 5);
  if (top.length > 2) pon('tin', { seg:11 }, tit('En qué se te fue más') + '<ol class="rc-top">' + top.map((t, j) => { const s = [...t.sub.values()].sort((a, b) => b.s - a.s), det = (s.length > 1 ? s.slice(0, 2).map(x => [x.k === t.k ? 'General' : x.k, x.s]) : t.tx.slice().sort((a, b) => b.amount - a.amount).slice(0, 1).map(x => [rcNombre(x), x.amount])), i = 2 + (4 - j) * 2;
    return '<li class="rc-in" style="--i:' + i + '"><span class="rc-nu">' + (j + 1) + '</span><div><b>' + esc(t.k) + '</b><small><span data-v="' + t.s + '"></span> · ' + plural(t.n, 'gasto', 'gastos') + '</small><i style="--h:' + t.s / top[0].s + ';--i:' + i + '"></i><small class="rc-de">' + det.map(x => esc(x[0]) + ' <span data-v="' + x[1] + '"></span>').join(', ') + '</small></div></li>'; }).join('') + '</ol>');
  const T = rcTema(D, P);
  if (T) { const s = [...T.sub.values()].sort((a, b) => b.s - a.s).slice(0, 4), moto = /\bmoto\b/i.test(T.k), via = moto || /carro|transporte|gasolina/i.test(T.k), an = P && (P.top.find(x => x.k === T.k) || {}).s;
    pon('cre', via ? { m:'via', co:[C.tin, C.nar], y:.57, seg:8 } : { m:'corriente', co:[C.nar, C.tin, C.g2], y:.55, a:.06, fino:1, seg:8 }, tit(moto ? 'Tu moto rodó todo el año con' : 'En ' + esc(T.k) + ' se te fueron') + sep(5) + cifra(T.s) + sep(6) + p(Math.round(T.s / D.gasto * 100) + ' de cada 100 pesos que gastaste.' + vs(T.s, an)) + hueco + (s.length > 1 ? filas(s.map(x => fila(x.k + ', ' + plural(x.n, 'pago', 'pagos'), x.s)).join('')) : '')); }
  if (D.grandes.length === 5 && D.peq.length > 19) { const Z = rcCirculos(D), a = rcSuma(D.grandes), b = rcSuma(D.peq), n = nf.format(D.peq.length), y0 = 34;
    pon('nar', { m:'puntos', co:[C.tin], Z, y0:y0 + Z.alto + 18, seg:10 }, tit(a > b ? '5 compras pesaron más que ' + n + ' pequeñas' : n + ' compras pequeñas pesaron más que tus 5 más grandes') +
      '<div class="rc-gr" style="top:calc(var(--u)*' + y0 + ')">' + Z.c.map((c, j) => '<span style="--j:' + j + ';--r:' + c[2].toFixed(2) + ';left:calc(var(--u)*' + (c[0] - c[2]).toFixed(2) + ');top:calc(var(--u)*' + (c[1] - c[2]).toFixed(2) + ')"><em>' + esc(rcNombre(D.grandes[j])) + '</em></span>').join('') + '</div>' +
      '<p class="rc-p rc-pos rc-in" style="--i:5;top:calc(var(--u)*' + (y0 + Z.alto + 4) + ')">' + v(a) + ' en las 5 más grandes</p><p class="rc-p rc-pos rc-in" style="--i:7;top:calc(var(--u)*' + (y0 + Z.alto + 18 + Math.ceil(D.peq.length / Z.cols) * Z.paso + 4).toFixed(1) + ')">' + v(b) + ' en ' + n + ' compras de menos de $20.000</p>'); }
  if (D.ahorro > 0) { const a = D.ahorros.slice(0, 4), r = D.ahorros.slice(4).reduce((s, x) => s + x.v, 0);
    pon('tin', { m:'corriente', co:[C.cre, C.g2, C.nar], y:.56, a:.05, fino:1 }, tit('Cerraste el año con') + sep(5) + cifra(D.ahorro) + '<p class="rc-k rc-in" style="--i:3;margin-top:calc(var(--u)*4)">ahorrados</p>' + hueco + filas(a.map(x => fila(x.n, x.v)).join('') + (r ? fila('Otros', r) : ''), 5) + (D.aparte.length ? sep(5) + nota(D.aparte.map(x => esc(x.n) + ', con ' + v(x.v)).join('; ') + ', va aparte porque la tienes apartada.') : '')); }
  pon('nar', { seg:0 }, '<canvas class="rc-cv" width="1080" height="1620" role="img" aria-label="Resumen de tu ' + y + '"></canvas><div class="rc-bots"><button data-rcimg>Guardar imagen</button><button data-rcx>Cerrar</button></div><p class="rc-av" aria-live="polite"></p>');
  return L;
}

/* ----- abrir, dibujar y avanzar ----- */
let RC = null;
function recapAbrir(y){
  if (RC) RC.cerrar();
  const D = rcDatos(y), ant = rcAnios().includes(y - 1) ? rcDatos(y - 1) : null, E = rcPantallas(D, ant), C = PAL_RC, quieto = SIN_MOV.matches, fin = new AbortController(), on = (o, t, f) => o.addEventListener(t, f, { signal:fin.signal });
  const el = document.createElement('div'); el.id = 'recap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Tu ' + y + ' en Caudal');
  el.innerHTML = '<div class="rc-esc"><canvas class="rc-lz" aria-hidden="true"></canvas><div class="rc-pro" aria-hidden="true">' + E.map(() => '<i><b></b></i>').join('') + '</div><div class="rc-tb"><button data-rcojo></button><button data-rcx aria-label="Cerrar">' + SI('<path d="M6 6l12 12M18 6L6 18"/>') + '</button></div>' + E.map(e => '<section class="rc-s">' + e.h + '</section>').join('') + '</div>';
  document.body.append(el);
  const q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)], caja = q('.rc-esc'), lz = q('.rc-lz'), cx = lz.getContext('2d'), SS = qa('.rc-s'), BB = qa('.rc-pro b');
  let priv = privOn(), i = -1, W = 0, H = 0, u = 1, nv = 0, tr = 1, prev = null, paso = 0, pausa = false, ult = 0, ab = null, raf = 0; const t0 = performance.now(), corre = new WeakMap(), pt = E.find(e => e.Z);
  const plata = n => '$\u00a0' + (priv ? '•••••' : nf.format(n));
  /* la cifra grande ocupa todo el ancho, mida lo que mida */
  const encaja = () => qa('.rc-aj').forEach(e => { const t = e.textContent; e.textContent = plata(+e.dataset.cu); e.style.cssText += ';font-size:100px;display:inline-block;width:max-content;animation:none'; const w = e.offsetWidth; e.style.fontSize = Math.min(u * 34, 100 * (W - u * 14) / w) + 'px'; e.style.animation = ''; e.style.width = ''; e.style.display = 'block'; e.textContent = t; });
  function valores(){ qa('[data-v]').forEach(e => { e.textContent = plata(+e.dataset.v); }); qa('[data-cu]').forEach(e => { if (!corre.get(e)) e.textContent = plata(+e.dataset.cu); }); encaja(); tarjeta(); const o = q('[data-rcojo]'); o.innerHTML = priv ? EYE_OFF : EYE_ON; o.setAttribute('aria-label', priv ? 'Mostrar valores' : 'Ocultar valores'); }
  function medir(){ const vw = innerWidth, vh = innerHeight; if (vw >= 600) { H = Math.min(vh - 32, 900); W = Math.min(H * .5, vw); } else { W = vw; H = vh; }
    caja.style.width = W + 'px'; caja.style.height = H + 'px'; u = Math.min(W, H * .5) / 100; el.style.setProperty('--u', u + 'px'); const d = Math.min(devicePixelRatio || 1, 2); lz.width = W * d; lz.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); encaja(); pinta(0); }
  function cinta(y0, a, t, f, g, co){ cx.beginPath(); for (let x = -g; x <= W + g; x += 8) { const k = x / W, z = y0 + Math.sin(k * 5.2 + t + f) * a + Math.sin(k * 2.3 - t * .6 + f * 1.7) * a * .7; x <= -g ? cx.moveTo(x, z) : cx.lineTo(x, z); } cx.lineWidth = g; cx.strokeStyle = co; cx.stroke(); }
  function escena(e, t){
    cx.fillStyle = e.bg; cx.fillRect(0, 0, W, H); cx.lineJoin = 'round'; const c = e.co;
    if (e.m === 'corriente') { const g = u * (e.fino ? 4.2 : 7.5), n = e.fino ? 5 : 7; for (let j = 0; j < n; j++) cinta(e.y * H + (j - (n - 1) / 2) * g, e.a * H * .5, t, j * .16, g * 1.02, c[Math.floor(j / n * c.length)]); }
    if (e.m === 'via') { cx.save(); cx.translate(W / 2, e.y * H); cx.rotate(-.1); cx.fillStyle = c[0]; cx.fillRect(-W, -u * 11, W * 2, u * 22); cx.fillStyle = c[1]; const p = u * 22, o = (t * u * 34) % p; for (let x = -W - p; x < W + p; x += p) cx.fillRect(x - o, -u * 1.3, u * 12, u * 2.6); cx.restore(); }
    if (e.m === 'nivel') { if (e === E[i]) { nv = quieto ? e.nivel : nv + (e.nivel - nv) * .035; const n = q('.rc-niv'), r = String(Math.round(nv)); if (n.textContent !== r) n.textContent = r; }
      const z = H * (1 - Math.min(100, nv) / 100 * .94); for (let k = 0; k < 2; k++) { cx.beginPath(); cx.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) cx.lineTo(x, z + (k ? u * 5 : 0) + Math.sin(x / W * 5 + t * (k ? 1.5 : 1.9) + k * 1.8) * u * 2.4); cx.lineTo(W + 8, H); cx.closePath(); cx.fillStyle = c[k ? 0 : 1]; cx.fill(); } }
    if (e.m === 'puntos') { const Z = e.Z, r = Z.rp * u, n = D.peq.length; cx.fillStyle = c[0]; cx.beginPath(); for (let j = 0; j < n; j++) { const f = j * 1.7, x = (7 + Z.rp + (j % Z.cols) * Z.paso) * u + Math.sin(t * 1.3 + f) * u * .3, z = (e.y0 + Math.floor(j / Z.cols) * Z.paso) * u + arriba + Math.cos(t * 1.1 + f) * u * .3; cx.moveTo(x + r, z); cx.arc(x, z, r, 0, 7); } cx.fill(); }
  }
  /* lo que la barra de la hora le quita arriba a la pantalla */
  let arriba = 0; { const d = document.createElement('div'); d.style.cssText = 'position:absolute;height:env(safe-area-inset-top,0px)'; caja.append(d); arriba = d.offsetHeight; d.remove(); }
  function pinta(t){ const e = E[Math.max(0, i)]; if (!prev || tr >= 1) return escena(e, t);
    escena(prev, t); const k = 1 - Math.pow(1 - tr, 3), y0 = H * 1.18 * (1 - k) - H * .09; cx.save(); cx.beginPath(); cx.moveTo(0, H + 9); for (let x = 0; x <= W; x += 8) cx.lineTo(x, y0 + Math.sin(x / W * 6 + t * 4) * H * .045 * (1 - k * .6)); cx.lineTo(W + 8, y0); cx.lineTo(W + 8, H + 9); cx.closePath(); cx.clip(); escena(e, t); cx.restore(); }
  function cuadro(n){ const dt = Math.min(.05, (n - ult) / 1000 || 0), e = E[i]; ult = n; raf = requestAnimationFrame(cuadro); if (tr < 1) tr = Math.min(1, tr + dt / .75); if (!quieto) pinta((n - t0) / 1100);
    if (!pausa && !quieto && e.seg && !$('#pin')) { paso += dt / e.seg; if (paso >= 1) return ir(i + 1); } BB[i].style.transform = 'scaleX(' + (e.seg && !quieto ? Math.min(1, paso) : 1) + ')'; }
  function ir(n){ n = Math.max(0, Math.min(E.length - 1, n)); if (n === i) return; prev = i < 0 ? null : E[i]; i = n; paso = 0; tr = quieto || !prev ? 1 : 0; if (E[n].m === 'nivel') nv = 0;
    SS.forEach((s, j) => { s.classList.toggle('on', j === i); s.inert = j !== i; }); el.style.setProperty('--fg', E[i].fg); el.style.setProperty('--fondo', E[i].bg); BB.forEach((b, j) => { b.style.transform = 'scaleX(' + (j < i ? 1 : 0) + ')'; });
    SS[i].querySelectorAll('[data-cu]').forEach(cuenta); if (quieto) pinta(1); }
  function cuenta(e){ const f = +e.dataset.cu, a = performance.now() + 350, id = {}; if (quieto || priv) { corre.delete(e); e.textContent = plata(f); return; } corre.set(e, id);
    (function p(n){ if (corre.get(e) !== id || !el.isConnected) return; const k = Math.max(0, Math.min(1, (n - a) / 1500)); e.textContent = plata(Math.round(f * (1 - Math.pow(1 - k, 4)))); if (k < 1) requestAnimationFrame(p); else corre.delete(e); })(a); }
  /* la tarjeta que se guarda como imagen */
  function tarjeta(){ const cv = q('.rc-cv'), c = cv.getContext('2d'), w = 1080; c.fillStyle = C.tin; c.fillRect(0, 0, w, 1620); c.textBaseline = 'alphabetic';
    [C.nar, C.nar, C.cre, C.g2, C.g3].forEach((co, j) => { const f = .5 + j * .16; c.beginPath(); for (let x = -60; x <= w + 60; x += 10) { const k = x / w, z = 560 + j * 46 + Math.sin(k * 5.2 + f) * 42 + Math.sin(k * 2.3 + f * 1.7) * 34; x <= -60 ? c.moveTo(x, z) : c.lineTo(x, z); } c.lineWidth = 47; c.strokeStyle = co; c.stroke(); });
    const T = (t, x, z, s, co, alta, max, der) => { c.textAlign = der ? 'right' : 'left'; c.fillStyle = co; const fu = k => { c.font = alta ? k + 'px ArchivoAlta,sans-serif' : (s > 36 ? 800 : 600) + ' ' + k + 'px Archivo,sans-serif'; }; fu(s); const a = c.measureText(t).width; if (max && a > max) fu(s * max / a); c.fillText(t, x, z); };
    T('Mi año en Caudal', 72, 120, 42, C.cre); T(String(y), 60, 430, 400, C.cre, 1);
    const caro = MESL[D.sale.indexOf(Math.max(...D.sale))].toUpperCase(), K = [...(D.ingreso ? [['Me entraron', plata(D.ingreso), C.cre]] : []), ['Se me fueron', plata(D.gasto), C.nar], ...(D.ahorro > 0 ? [['Cerré con ahorros de', plata(D.ahorro), C.cre]] : []), ['Mi mes más caro', caro, C.cre]].slice(0, 4);
    K.forEach(([t, n, co], j) => { const x = j % 2 ? 570 : 72, z = 900 + Math.floor(j / 2) * 185; T(t, x, z, 34, C.cre); T(n, x, z + 90, 98, co, 1, 440); });
    T('En lo que más se me fue', 72, 1285, 34, C.cre); D.top.slice(0, 3).forEach((t, j) => { T(String(j + 1), 72, 1376 + j * 84, 72, C.nar, 1); T(t.k, 130, 1368 + j * 84, 44, C.cre, 0, 590); T(plata(t.s), 1008, 1368 + j * 84, 44, C.cre, 0, 0, 1); }); }
  function guardar(){ q('.rc-cv').toBlob(async b => { const f = new File([b], 'Mi ' + y + ' en Caudal.png', { type:'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files:[f] })) return await navigator.share({ files:[f] }); } catch (e) { if (e.name === 'AbortError') return; }
    const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 9000); q('.rc-av').textContent = 'Imagen lista. Si no se guardó, toma captura de esta pantalla.'; }, 'image/png'); }
  function cerrar(){ fin.abort(); cancelAnimationFrame(raf); el.remove(); document.body.classList.remove('con-recap'); RC = null; const b = $('#main [data-recap]'); if (b) b.focus({ preventScroll:true }); }
  RC = { cerrar, ir, get i(){ return i; }, E, D };
  /* derecha avanza, izquierda regresa, dejar puesto el dedo pausa; también se desliza */
  on(el, 'click', e => { const d = (e.target.closest('button') || { dataset:{} }).dataset; e.stopPropagation(); if (d.rcx !== undefined) cerrar(); else if (d.rcsig !== undefined) ir(i + 1); else if (d.rcimg !== undefined) guardar(); else if (d.rcojo !== undefined) { priv = !priv; qa('[data-cu]').forEach(x => corre.delete(x)); valores(); } });
  on(caja, 'pointerdown', e => { if (e.target.closest('button')) return; ab = { x:e.clientX, t:performance.now() }; pausa = true; });
  on(window, 'pointerup', e => { if (!ab) return; const a = ab, dx = e.clientX - a.x; ab = null; pausa = false; if (Math.abs(dx) > 45) return ir(i + (dx < 0 ? 1 : -1)); if (performance.now() - a.t < 350) ir(i + (e.clientX - caja.getBoundingClientRect().left < W * .33 ? -1 : 1)); });
  on(window, 'pointercancel', () => { ab = null; pausa = false; }); on(el, 'contextmenu', e => e.preventDefault()); on(document, 'visibilitychange', () => { pausa = document.hidden; }); on(window, 'resize', medir);
  on(window, 'keydown', e => { if (e.key === 'Escape') cerrar(); else if (e.key === 'ArrowRight') ir(i + 1); else if (e.key === 'ArrowLeft') ir(i - 1); });
  document.body.classList.add('con-recap'); ir(0); medir(); valores(); raf = requestAnimationFrame(cuadro); q('[data-rcsig]').focus({ preventScroll:true });
  Promise.all([document.fonts.load('900 40px Archivo'), document.fonts.load('40px ArchivoAlta')]).then(() => { if (el.isConnected) { medir(); valores(); } }, () => {});
}

/* ----- dónde se ve: en Análisis siempre, y en la campana desde el 31 de diciembre hasta el 31 de enero ----- */
function recapCard(){
  try { const l = rcAnios(); if (!l.length) return '';
    return '<section class="card"><div class="card-h"><h2>Tu año en Caudal</h2><button class="pill" type="button" data-rcaj>Ajustar</button></div>' + l.map(y => '<button class="cqrow rc-fila" type="button" data-recap="' + y + '"><span class="ico" aria-hidden="true">📅</span><span class="nm"><b>Tu ' + y + '</b><small>Lo que entró, lo que salió y en qué se fue</small></span>' + CHEV + '</button>').join('') + '</section>';
  } catch (e) { console.warn('recap', e); return ''; }
}
const recapNuevo = () => { const h = new Date(), y = h.getMonth() === 0 ? h.getFullYear() - 1 : h.getFullYear(); return (h.getMonth() === 0 || rcListo(y)) && rcAnios().includes(y) ? y : 0; };
const recapAviso = () => { const y = recapNuevo(); return y && !(IAN.hoyOff || {})['recap:' + y] ? '<div class="banner"><span><b>Tu ' + y + ' en Caudal está listo.</b> Lo que entró, lo que salió y en qué se fue.</span><button class="btn sm" type="button" data-recap="' + y + '">Ver</button></div>' : ''; };
/* ajustes: qué categorías van juntas y los sueldos que no quedaron anotados */
function recapAjustes(){
  const y = rcAnios()[0], { G } = rcGastos(y), s = {}; for (const t of G) s[t.categoryId] = (s[t.categoryId] || 0) + t.amount;
  const cs = Object.keys(s).map(cat).filter(Boolean).sort((a, b) => s[b.id] - s[a.id]), gr = [...new Set([...RC_GRUPOS.map(x => x[0]), ...Object.values(rcCfg().cat || {}), ...cs.map(rcGrupo)])].filter(Boolean).sort(), f = (rcCfg().ing || {})[y] || [];
  pintarHoja('<div class="sheet-h"><b id="sheet-title">Ajustar el recap</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form rcaj"><p class="insight" style="margin:0">Solo cambia cómo se ve el recap. Tus movimientos y saldos quedan igual.</p>' +
    '<div class="pgroup">Sueldos que no quedaron anotados en ' + y + '</div><div>' + f.map((x, i) => '<div class="set"><div class="t"><b>' + MESL[x.m - 1][0].toUpperCase() + MESL[x.m - 1].slice(1) + '</b><span>' + money(x.v) + '</span></div><button class="pill" type="button" data-rcquita="' + i + '">Quitar</button></div>').join('') +
    '<div class="set rc-mas"><select id="rc-m" aria-label="Mes">' + MESL.map((m, i) => '<option value="' + (i + 1) + '">' + m + '</option>').join('') + '</select><input id="rc-v" class="num" inputmode="numeric" placeholder="Valor" aria-label="Valor del sueldo"><button class="pill solid" type="button" data-rcing>Agregar</button></div></div>' +
    '<div class="pgroup">En qué grupo va cada categoría</div><div>' + cs.map(c => { const g = rcGrupo(c); return '<div class="set"><div class="t"><b>' + esc(catPath(c.id)) + '</b><span>' + money(s[c.id]) + '</span></div><select data-rccat="' + esc(c.id) + '" aria-label="Grupo de ' + esc(c.name) + '">' + gr.map(x => '<option' + (x === g ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '<option value="__sola">Sola</option><option value="__nuevo">+ Grupo nuevo…</option></select></div>'; }).join('') + '</div></div>', $('.rcaj') ? $('#sheet').scrollTop : 0);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-recap],[data-rcaj],[data-rcquita],[data-rcing]'); if (!b) return; const d = b.dataset, y = rcAnios()[0];
  if (d.recap) { if (!$('#sheet').hidden) closeSheet(); if (recapNuevo() === +d.recap && recapAviso()) setTimeout(() => quitarAvisos(['recap:' + d.recap], true)); return recapAbrir(+d.recap); }
  if (d.rcaj !== undefined) return recapAjustes();
  if (d.rcquita) rcGuardar(c => { c.ing[y].splice(+d.rcquita, 1); });
  else { const v = leerPesos($('#rc-v').value); if (!v) return toast('Escribe el valor'); const m = +$('#rc-m').value; rcGuardar(c => { c.ing = c.ing || {}; (c.ing[y] = c.ing[y] || []).push({ m, v }); c.ing[y].sort((a, z) => a.m - z.m); }); }
  recapAjustes();
});
document.addEventListener('input', e => { if (e.target.id === 'rc-v') pesosCampo(e.target); });
document.addEventListener('change', e => { const id = e.target.dataset && e.target.dataset.rccat; if (!id) return; let v = e.target.value;
  if (v === '__nuevo') { v = (prompt('Nombre del grupo') || '').trim().slice(0, 28); if (!v) return recapAjustes(); }
  rcGuardar(c => { c.cat = c.cat || {}; c.cat[id] = v === '__sola' ? '' : v; }); recapAjustes(); });
