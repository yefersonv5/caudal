/* Análisis: gráficas de ritmo, categorías, presupuestos, calendario y periodos. */
/* ----- ritmo: acumulado o diario -----
   Se entiende sin leer (Yeferson lo pidió el 26 dic 2026): la zona gris es el ritmo ideal y la línea naranja lo que
   llevas; si se sale de la zona, vas rápido. Los nombres van sobre el dibujo, las cifras en dos recuadros debajo y la
   explicación solo al tocar el "?". El tope es el presupuesto o, sin plan, lo que entró. */
/* título de una gráfica con su "?": la explicación queda guardada hasta que se pide */
const conAyuda = (t, lado, txt) => '<div class="card-h"><h2>' + t + '</h2><span class="aside">' + lado + '<button type="button" class="ay" data-ay aria-expanded="false" aria-label="Qué muestra esta gráfica">?</button></span></div><p class="insight ay-t" hidden>' + txt + '</p>';
document.addEventListener('click', e => { const b = e.target.closest('[data-ay]'); if (!b) return;
  const t = b.closest('section').querySelector('.ay-t'); t.hidden = !t.hidden; b.setAttribute('aria-expanded', String(!t.hidden)); ritmoAjustar(); });
/* recuadro con una cifra: qué es, cuánto y con qué se compara */
const cifra = (n, v, sub, cls) => '<div><span>' + n + '</span><b class="num ' + (cls || '') + '">' + money(v) + '</b>' + (sub ? '<small class="num">' + sub + '</small>' : '') + '</div>';
function ritmoTope(p){
  const B = paceBudget(p), bud = B > 0 && !!planFor(p);
  if (B > 0) return { B, bud, nombre:'Presupuesto', de:'tu presupuesto' };
  const inc = totals(p).inc; if (inc > 0) return { B:inc, bud:false, nombre:'Lo que entró', de:'lo que entró' };
  return { B:0, bud:false, nombre:'', de:'' };
}
const lgLinea = (color, tipo, txt) => '<span><svg width="22" height="8" aria-hidden="true"><line x1="1" x2="21" y1="4" y2="4" stroke="' + color + '" stroke-width="' + (tipo === 'grueso' ? 3 : 1.8) + '" stroke-linecap="round"' + (tipo === 'dash' ? ' stroke-dasharray="3 4"' : tipo === 'dot' ? ' stroke-dasharray="1.5 3.5"' : '') + '/></svg>' + txt + '</span>';
/* en computador el dibujo toma la medida de su tarjeta (ancho y alto, con la letra un poco más grande); en el celular es fija.
   ritmoAjustar la mide después de pintar y vuelve a dibujar solo si cambió */
let ritMedida = null;
function ritmoAjustar(){
  const c = isDesk() && document.querySelector('.tb .chart[data-kind="ritmo"]'); if (!c || !c.clientWidth) return;
  ritMedida = [Math.round(c.clientWidth / 1.15), Math.round(c.clientHeight / 1.15)];
  if (c.firstChild.getAttribute('viewBox') === '0 0 ' + ritMedida.join(' ')) return;
  const t = document.createElement('template'); t.innerHTML = chartRitmo(CH.ritmo.p);
  c.replaceChildren(t.content.querySelector('.chart').firstChild);
}
function chartRitmo(p){
  const N = daysIn(p), ti = todayIdx(p), mode = ui.ritmo || 'acum', showPrev = !!ui.ritPrev;
  const botones = '<div class="pills">' + [['acum','Acumulado'],['dia','Día a día']].map(([k, l]) => '<button class="pill" data-rit="' + k + '" aria-pressed="' + (mode === k) + '">' + l + '</button>').join('') +
    '<button class="pill" data-ritprev aria-pressed="' + showPrev + '">Mes pasado</button></div>';
  if (ti < 0) return '<section class="card"><div class="card-h"><h2>Ritmo del gasto</h2></div><div class="empty">Este periodo aún no empieza.</div></section>';
  const TP = ritmoTope(p), B = TP.B, bud = TP.bud, dc = dailyExp(p, bud ? 'var' : false), pp = period(ui.offset - 1), dp = dailyExp(pp, bud ? 'var' : false);
  const isCur = iso(new Date()) <= p.e;
  const cumc = cum(dc), spent = cumc[ti], ideal = B * (ti + 1) / N, diff = spent - ideal;
  const daysLeft = N - ti - 1;
  const P = isCur && daysLeft > 0 ? proyectar(p) : null, proj = P ? Math.max(spent, redondo(P.total)) : spent, pasa = B > 0 && proj > B;
  const pMin = P ? Math.max(spent, proj - P.margen) : proj, pMax = P ? proj + P.margen : proj;
  const colProj = pasa ? PAL.coral : PAL.tinta;
  /* veredicto: lo primero que se lee, en tres palabras */
  const malo = diff > B * 0.02, bien = diff < -B * 0.01;
  const verdict = B > 0 ? '<div class="rit-v"><span class="em" aria-hidden="true">' + (malo || proj > B * 1.05 ? '⚠️' : '✅') + '</span><b' + (malo || proj > B * 1.05 ? ' class="neg"' : '') + '>' +
    /* junta los dos datos: cómo vas hoy y dónde cerrarías */
    (isCur ? malo ? pasa ? 'Vas rápido y te pasarías' : 'Vas rápido, pero te alcanza' : proj > B * 1.05 ? 'Vas bien, ojo al cierre' : pasa || !bien ? 'Vas justo' : 'Vas bien' : malo ? 'Te pasaste' : bien ? 'Te sobró' : 'Cerraste justo') + '</b></div>' : '';
  const [W, H] = isDesk() && ritMedida || [340, 190], L = 6, R = 8, T = 22, Bm = 22, pw = W - L - R, ph = H - T - Bm;
  const X = i => L + (N <= 1 ? 0 : i * pw / (N - 1)), xb = i => L + (i + .5) * pw / N;
  let g = '<defs><linearGradient id="gLleva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + PAL.coral + '" stop-opacity=".22"/><stop offset="1" stop-color="' + PAL.coral + '" stop-opacity="0"/></linearGradient><linearGradient id="gLinea" gradientUnits="userSpaceOnUse" x1="' + L + '" y1="0" x2="' + (W - R) + '" y2="0"><stop offset="0" stop-color="' + PAL.rojo + '"/><stop offset=".55" stop-color="' + PAL.coral + '"/><stop offset="1" stop-color="' + PAL.ambar + '"/></linearGradient></defs>', maxY, Y;
  const ticks = N > 20 ? [0, 7, 14, 21].filter(i => N - 1 - i > 4).concat(N - 1) : [0, Math.floor((N - 1) / 2), N - 1];
  const axis = fx => { let s = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="' + PAL.velo(.14) + '"/>';
    ticks.forEach((i, k) => { const d = new Date(p.start); d.setDate(d.getDate() + i);
      s += '<text x="' + fx(i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle') + '">' + d.getDate() + ' ' + MES[d.getMonth()] + '</text>'; });
    return s; };
  let cur, prev = [], legend = [];
  if (mode === 'acum') {
    cur = cumc.slice(0, ti + 1); if (showPrev) prev = cum(dp).slice(0, N);
    maxY = Math.max(1, ...cur, B, pMax, ...(prev.length ? [prev[prev.length - 1]] : [])) * 1.08;
    Y = v => T + ph - v / maxY * ph;
    g += axis(X);
    const tapa = B > 0 && X(ti) < W / 2 + 5 && (spent > B || Math.abs(Y(spent) - 23 - (Y(B) - 10)) < 24);
    if (B > 0) {
      /* zona ideal: de cero al tope, a paso parejo; el nombre va adentro, donde nunca pasa la línea si vas bien */
      g += '<path d="M' + X(0) + ',' + Y(0) + ' L' + X(N - 1) + ',' + Y(B).toFixed(1) + ' V' + Y(0) + ' Z" fill="' + PAL.velo(.1) + '"/>' +
        (Y(0) - Y(B) < 44 ? '' : '<text x="' + (X(N - 1) - 10).toFixed(1) + '" y="' + (Y(0) - 12).toFixed(1) + '" text-anchor="end" style="font-size:11px">Zona ideal</text>') + /* sin nombre si la zona es muy baja */
        '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(B).toFixed(1) + '" y2="' + Y(B).toFixed(1) + '" stroke="' + PAL.tinta + '" stroke-opacity=".55" stroke-width="1.4"/>' +
        /* el nombre del tope va a la izquierda; si ahí lo taparía el globo de hoy, a la derecha */
        '<text x="' + (tapa ? W - R : L) + '" y="' + (Y(B) - 6).toFixed(1) + '"' + (tapa ? ' text-anchor="end"' : '') + ' style="fill:' + PAL.tinta + ';font-size:11px;font-weight:500">' + TP.nombre + ' ' + short(B) + '</text>';
    }
    if (prev.length) { g += '<path d="' + mono(prev.map((v, i) => [X(i), Y(v)])) + '" stroke="' + PAL.gris + '" stroke-width="1.8" fill="none"/>'; legend.push(lgLinea(PAL.gris, '', 'Mes pasado')); }
    const cp = mono(cur.map((v, i) => [X(i), Y(v)]));
    g += '<path d="' + cp + ' L' + X(cur.length - 1).toFixed(1) + ',' + Y(0) + ' L' + X(0) + ',' + Y(0) + ' Z" fill="url(#gLleva)"/>';
    g += '<path d="' + cp + '" stroke="url(#gLinea)" stroke-width="2.8" fill="none" stroke-linecap="round"/>';
    const ex = X(ti), ey = Y(spent);
    if (P) {
      if (P.margen) g += '<path d="M' + ex.toFixed(1) + ',' + ey.toFixed(1) + ' L' + X(N - 1).toFixed(1) + ',' + Y(pMax).toFixed(1) + ' V' + Y(pMin).toFixed(1) + ' Z" fill="' + colProj + '" fill-opacity=".13"/>'; /* el abanico: entre dónde y dónde suele cerrar */
      g += '<path d="M' + ex.toFixed(1) + ',' + ey.toFixed(1) + ' L' + X(N - 1).toFixed(1) + ',' + Y(proj).toFixed(1) + '" stroke="' + colProj + '" stroke-width="1.8" stroke-dasharray="1.5 3.5" stroke-linecap="round" fill="none"/>' +
        '<circle cx="' + X(N - 1).toFixed(1) + '" cy="' + Y(proj).toFixed(1) + '" r="3.2" fill="' + colProj + '"/>'; }
    /* la marca de hoy: punto en la línea y globo con el valor */
    const txt = (isCur ? 'Hoy ' : '') + short(spent), tw = txt.length * 6.4 + 16, bx = Math.max(L + tw / 2, Math.min(W - R - tw / 2, ex)), by = Math.max(3, ey - 33);
    g += '<circle cx="' + ex.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="4.5" fill="' + PAL.tinta + '" stroke="' + PAL.coral + '" stroke-width="2.5"/>' +
      '<g><rect x="' + (bx - tw / 2).toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + tw.toFixed(1) + '" height="20" rx="5" fill="' + PAL.coral + '"/><path d="M' + (ex - 4).toFixed(1) + ',' + (by + 20).toFixed(1) + 'h8l-4,5z" fill="' + PAL.coral + '"/>' +
      '<text x="' + bx.toFixed(1) + '" y="' + (by + 14).toFixed(1) + '" text-anchor="middle" style="fill:' + sobre(PAL.coral) + ';font-size:10.5px;font-weight:600">' + txt + '</text></g>';
  } else {
    /* día a día: lo gastado cada día, en barras; la línea punteada es lo que alcanza por día */
    cur = dc.slice(0, ti + 1); if (showPrev) prev = dp.slice(0, N);
    const porDia = B > 0 ? B / N : 0;
    maxY = Math.max(1, ...cur, ...prev, porDia) * 1.1; Y = v => T + ph - v / maxY * ph;
    g += axis(xb);
    const bw = Math.max(3, pw / N - 3);
    cur.forEach((v, i) => { if (!v) return; const sobre = porDia && v > porDia;
      g += '<rect x="' + (xb(i) - bw / 2).toFixed(1) + '" y="' + Y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (Y(0) - Y(v)).toFixed(1) + '" rx="2.5" fill="' + PAL.coral + '" opacity="' + (sobre ? 1 : .45) + '"/>'; });
    if (porDia) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(porDia).toFixed(1) + '" y2="' + Y(porDia).toFixed(1) + '" stroke="' + PAL.gris + '" stroke-width="1.4" stroke-dasharray="3 4"/><text x="' + (W - R) + '" y="' + (Y(porDia) - 5).toFixed(1) + '" text-anchor="end" style="font-size:9.5px">alcanza ' + short(porDia) + '</text>';
    if (prev.length) g += '<path d="' + mono(prev.map((v, i) => [xb(i), Y(v)])) + '" stroke="' + PAL.velo(.3) + '" stroke-width="1.3" fill="none"/>';
    if (prev.length) legend.push(lgLinea(PAL.gris, '', 'Mes pasado'));
  }
  g += '<g id="xh" style="display:none"><line y1="' + T + '" y2="' + (T + ph) + '" stroke="' + PAL.tinta + '" stroke-opacity=".3" stroke-dasharray="3 4"/><circle r="5.5" fill="' + PAL.coral + '" stroke="' + PAL.superficie + '" stroke-width="2" class="d1"/><circle r="3.5" fill="' + PAL.gris + '" stroke="' + PAL.superficie + '" stroke-width="2" class="d2"/></g>';
  g += '<rect x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="transparent"/>';
  CH.ritmo = { N, cur, prev, B, ref:mode === 'acum' ? B : B / N, mode, X:mode === 'acum' ? X : xb, Y, W, L, pw, p };
  const avg = cur.reduce((a, v) => a + v, 0) / (ti + 1);
  const rango = P && P.margen ? 'entre ' + short(pMin) + ' y ' + short(pMax) : B > 0 ? 'tope ' + money(B) : '';
  const cifras = mode === 'dia' ? cifra('Gastas al día', avg, '', B > 0 && avg > B / N * 1.02 ? 'neg' : '') + (B > 0 ? cifra('Te alcanza al día', B / N) : '')
    : !(B > 0) ? cifra(isCur ? 'Llevas' : 'Gastaste', spent) + (P ? cifra('Cerrarías en', proj, rango) : '')
    : cifra(isCur ? 'Hoy llevas' : 'Gastaste', spent, isCur ? 'ideal ' + money(ideal) : 'de ' + money(B), malo ? 'neg' : '') +
      (isCur ? cifra('Cerrarías en', proj, rango, pasa ? 'neg' : '') : cifra(diff > 0 ? 'Te pasaste' : 'Te sobró', Math.abs(diff), '', malo ? 'neg' : ''));
  const ayuda = (mode === 'dia' ? 'Cada barra es un día. ' + (B > 0 ? 'Las de color fuerte pasan de lo que te alcanza al día, la línea punteada. ' : '')
    : B > 0 ? 'Si la línea naranja se sale de la zona gris, gastas más rápido de lo que alcanza. ' + (isCur ? 'La línea de puntos es dónde cerrarías: a lo que llevas le suma lo que sueles gastar en cada rubro según tus últimos periodos, así una compra grande no la dispara. El abanico es lo que suele fallar ese cálculo. ' : '')
    : 'Cuando registres ingresos o armes tu Plan, aquí verás si el gasto va más rápido de lo que alcanza. ') +
    (bud ? 'Cuenta los rubros variables de tu plan. ' : B > 0 ? 'Como no tienes Plan, se compara con lo que entró. ' : '') + (bud && P && pasa && N > 34 ? 'Este periodo dura ' + N + ' días y tu plan está pensado para un mes: por eso el cierre sale más alto que el presupuesto aunque gastes como siempre. ' : '') + 'Toca la gráfica para ver cada día.';
  return '<section class="card ritmo">' + conAyuda('Ritmo del gasto', '', ayuda) + verdict +
    '<div class="chart" data-kind="ritmo"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Ritmo del gasto del periodo">' + g + '</svg></div>' + (legend.length ? '<div class="legend">' + legend.join('') + '</div>' : '') +
    '<div class="cifras">' + cifras + '</div>' + botones + '</section>';
}

/* ----- mapa de categorías: cada recuadro es una carpeta del color de su categoría, del tamaño de lo que pesa ----- */
/* silueta de carpeta (la misma pestaña de .folder); si el recuadro es pequeño, un rectángulo redondeado */
function carpetaSvg(x, y, w, h){
  const r = Math.min(14, w / 4, h / 4), f = v => v.toFixed(1);
  if (w < 74 || h < 56) return '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" rx="' + f(r) + '"';
  const t = w * .5, a = 11, c = 20; /* ancho de la pestaña, su alto y el largo de la curva */
  return '<path d="M' + f(x) + ',' + f(y + r) + 'q0,' + -r + ' ' + r + ',' + -r + 'H' + f(x + t) + 'c' + c * .53 + ',0 ' + c * .45 + ',' + a + ' ' + c + ',' + a + 'H' + f(x + w - r) + 'q' + r + ',0 ' + r + ',' + r + 'V' + f(y + h - r) + 'q0,' + r + ' ' + -r + ',' + r + 'H' + f(x + r) + 'q' + -r + ',0 ' + -r + ',' + -r + 'Z"';
}
function squarify(items, rect){
  const total = items.reduce((a, b) => a + b.v, 0) || 1, scale = rect.w * rect.h / total;
  const nodes = items.map(it => ({ ...it, a: it.v * scale })), out = []; let row = [], r = { ...rect };
  const worst = (rw, s) => { if (!rw.length) return Infinity; const sum = rw.reduce((a, n) => a + n.a, 0), mx = Math.max(...rw.map(n => n.a)), mn = Math.min(...rw.map(n => n.a)); return Math.max(s * s * mx / (sum * sum), (sum * sum) / (s * s * mn)); };
  const place = rw => { const sum = rw.reduce((a, n) => a + n.a, 0);
    if (r.w >= r.h) { const cw = sum / r.h; let yy = r.y; rw.forEach(n => { const hh = n.a / cw; out.push({ ...n, x:r.x, y:yy, w:cw, h:hh }); yy += hh; }); r.x += cw; r.w -= cw; }
    else { const rh = sum / r.w; let xx = r.x; rw.forEach(n => { const ww = n.a / rh; out.push({ ...n, x:xx, y:r.y, w:ww, h:rh }); xx += ww; }); r.y += rh; r.h -= rh; } };
  while (nodes.length) { const n = nodes[0], s = Math.min(r.w, r.h);
    if (!row.length || worst(row.concat(n), s) <= worst(row, s)) { row.push(n); nodes.shift(); } else { place(row); row = []; } }
  if (row.length) place(row);
  return out;
}
/* cada categoría contra lo usual: el promedio de los periodos anteriores (hasta seis) al mismo día. La raya en la barra es lo usual */
function chartCategorias(p){
  const m = spentByParent(p, 'gasto'), vivo = iso(new Date()) <= p.e, prevs = previosConDatos(6), us = {};
  for (const q of prevs) for (const [id, x] of Object.entries(spentByParent(corteDe(p, q), 'gasto'))) us[id] = (us[id] || 0) + x.total / prevs.length;
  const rows = Object.entries(m).sort((a, b) => b[1].total - a[1].total);
  const total = rows.reduce((a, r) => a + r[1].total, 0), mxB = Math.max(1, ...rows.map(([id, x]) => Math.max(x.total, us[id] || 0))) * 1.03;
  let out = '<section class="card"><div class="card-h"><h2>Categorías</h2><b class="num gas">' + money(total) + '</b></div>';
  if (!rows.length) return out + '<div class="empty">Sin gastos en este periodo.</div></section>';
  /* lo primero que se lee: qué subió más frente a lo usual */
  const sube = prevs.length ? rows.map(([id, x]) => ({ id, d:x.total - (us[id] || 0) })).sort((a, b) => b.d - a.d)[0] : null;
  if (sube && sube.d > total * .05) out += '<button type="button" class="sube" data-cs="' + esc(sube.id) + '"><span>Lo que más subió</span><b>' + esc((cat(sube.id) || { name:'Sin categoría' }).name) + '</b><b class="num neg">+' + money(sube.d) + '</b></button>';
  const items = rows.slice(0, 7).map(([id, x]) => { const c = cat(id); return { id, v:x.total, name:c ? c.name : 'Sin categoría', emoji:c ? c.emoji : '' }; });
  const rest = rows.slice(7).reduce((a, r) => a + r[1].total, 0);
  if (rest > 0) items.push({ id:'_rest', v:rest, name:'Otras ' + (rows.length - 7), emoji:'' });
  const W = 340, H = 210, max = Math.max(...items.map(i => i.v));
  const cells = squarify(items, { x:0, y:0, w:W, h:H });
  /* de mayor a menor gasto: la primera en naranja y el resto en grises; el mismo tono en el mapa y en el aro de la lista */
  const puesto = Object.fromEntries(rows.map(([id], i) => [id, i])), tonoCat = id => serieColor(Math.min(puesto[id] ?? 7, 7)), tono = c => tonoCat(c.id);
  CH.tree = cells.map(c => ({ title:(c.emoji ? c.emoji + ' ' : '') + c.name, rows:[[tono(c), 'Gasto', money(c.v)], [PAL.gris, 'Del total', Math.round(c.v / total * 100) + '%']] }));
  let g = '';
  cells.forEach((c, i) => {
    const w = Math.max(0, c.w - 4), h = Math.max(0, c.h - 4), x = c.x + 2, y = c.y + 2;
    g += '<g data-i="' + i + '" data-cid="' + esc(c.id) + '" style="cursor:pointer">' + carpetaSvg(x, y, w, h) + ' fill="' + tono(c) + '"/>';
    const pct = Math.round(c.v / total * 100) + '%';
    if (w > 74 && h > 48) { const maxc = Math.floor((w - 22) / 6.4); let nm = c.name; if (nm.length > maxc) nm = nm.slice(0, Math.max(3, maxc - 1)) + '…';
      g += '<text x="' + (x + 12).toFixed(1) + '" y="' + (y + (h > 56 ? 30 : 22)).toFixed(1) + '" style="fill:' + sobre(tono(c)) + ';font-size:12px;font-weight:500;opacity:.75">' + esc(nm) + '</text><text x="' + (x + 12).toFixed(1) + '" y="' + (y + (h > 56 ? 50 : 42)).toFixed(1) + '" style="fill:' + sobre(tono(c)) + ';font-size:17px;font-weight:700">' + pct + '</text>';
    } else if (w > 30 && h > 22) g += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y + h / 2 + 4).toFixed(1) + '" text-anchor="middle" style="fill:' + sobre(tono(c)) + ';font-size:10.5px;font-weight:600">' + pct + '</text>';
    g += '</g>';
  });
  out += '<div class="chart" data-kind="tree"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Proporción del gasto por categoría">' + g + '</svg></div><div>';
  for (const [id, x] of rows) {
    const c = cat(id), open = ui.open.has(id), u = us[id] || 0, d = x.total - u;
    const dl = !prevs.length ? '' : Math.abs(d) < Math.max(5000, u * .05) ? '<span class="delta muted">≈ lo usual</span>' : '<span class="delta num ' + (d > 0 ? 'neg' : 'pos') + '">' + (d > 0 ? '+' : '−') + short(Math.abs(d)) + '</span>';
    out += '<button class="catrow plega" data-open="' + esc(id) + '" aria-expanded="' + open + '"><div class="catline"><span class="em" style="--t:' + tonoCat(id) + '">' + esc(c ? c.emoji : '•') + '</span><span class="nm">' + esc(c ? c.name : 'Sin categoría') + '</span>' + dl + '<span class="am num">' + money(x.total) + '</span></div><span class="ub"><i style="width:' + (x.total / mxB * 100).toFixed(1) + '%;background:' + tonoCat(id) + '"></i>' + (u ? '<u style="left:' + (u / mxB * 100).toFixed(1) + '%"></u>' : '') + '</span>';
    if (open) out += '<div class="subs">' + Object.entries(x.subs).sort((a, b) => b[1] - a[1]).map(([sid, v]) => '<div><span>' + esc(sid === '_self' ? 'Sin subcategoría' : (((cat(sid) || {}).emoji || '') + ' ' + ((cat(sid) || {}).name || ''))) + '</span><span class="num">' + money(v) + '</span></div>').join('') + '</div>';
    out += '</button>';
  }
  return out + '</div><p class="insight">La raya marca lo usual' + (vivo ? ' a este mismo día' : '') + ': el promedio de tus periodos anteriores. Toca un recuadro del mapa para ver sus gastos.</p></section>';
}

/* ----- presupuestos con ritmo ----- */
/* dónde se editan los límites: en Plan o, si aún no hay ningún plan, en Ajustes */
const irPresupuesto = () => (S.plans || []).length ? 'data-go="plan"' : 'data-go="ajustes" data-sec="presupuesto"';
function chartPresupuestos(p){
  const pl = planFor(p);
  let buds = Object.entries(S.budgets || {}).filter(([id]) => { const c = cat(id); return c && c.type === 'gasto' && !c.parentId; });
  let PR = null;
  if (pl) { PR = planReal(pl, p); buds = pl.items.filter(isGastoItem).map(i => [i.id, itemBudget(pl, i, p)]); }
  if (!buds.length) return '<section class="card"><div class="card-h"><h2>Presupuestos</h2><button class="pill" ' + irPresupuesto() + '>Definir</button></div><div class="empty">Aún no tienes presupuestos por categoría.</div></section>';
  const m = spentByParent(p, 'gasto'), N = daysIn(p), ti = todayIdx(p);
  const today = iso(new Date()), isCurrent = today >= p.s && today <= p.e, el = isCurrent ? (ti + 1) / N : 1;
  const list = buds.map(([id, b]) => ({ id, b, s:PR ? PR.r[id] : (m[id] && m[id].total) || 0 })).sort((a, c) => c.s / c.b - a.s / a.b);
  /* nombre y emoji de cada rubro: con plan, los de su primera categoría */
  const info = id => { if (!pl) { const c = cat(id); return { name:c.name, emoji:c.emoji }; }
    const it = pl.items.find(i => i.id === id), c0 = cat(it.cats[0]); return { name:partirEmoji(it.name).name, emoji:(c0 && c0.emoji) || '•' }; };
  let out = '<section class="card"><div class="card-h"><h2>Presupuestos</h2><button class="pill" ' + irPresupuesto() + '>Editar</button></div>' + barrasRubros(list, info);
  out += '<div class="legend"><span><i class="box" style="background:var(--green)"></i>Gastado</span><span><i style="width:2px;height:12px;border:0;background:var(--ink)"></i>Límite</span>' + (isCurrent ? '<span><span style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid var(--muted)"></span>Dónde deberías ir hoy</span>' : '') + '</div><div>';
  for (const { id, b, s } of list) {
    const c = info(id);
    const mx = Math.max(b, s) * 1.04, ideal = b * el;
    let cls = '', msg;
    if (s > b) { cls = 'neg'; msg = 'Te pasaste ' + money(s - b); }
    else if (s === b) { cls = 'warn'; msg = 'Llegaste al límite'; }
    else if (isCurrent && s > ideal * 1.1 && s > 0) { cls = 'warn'; msg = 'Vas rápido · quedan ' + money(b - s); }
    else msg = 'Quedan ' + money(b - s);
    out += '<div class="bullet"><div class="catline"><span class="em">' + esc(c.emoji) + '</span><span class="nm">' + esc(c.name) + '</span><span class="am num ' + cls + '">' + msg + '</span></div>' +
      '<div class="btrack"><div class="fill ' + cls + '" style="width:' + (s / mx * 100).toFixed(1) + '%"></div><div class="cap" style="left:calc(' + (b / mx * 100).toFixed(1) + '% - 1px)"></div>' + (isCurrent ? '<div class="pace" style="left:' + (ideal / mx * 100).toFixed(1) + '%"></div>' : '') + '</div>' +
      '<div class="meta num"><span>' + money(s) + ' de ' + money(b) + '</span>' + (isCurrent ? '<span>Hoy: ' + money(ideal) + '</span>' : '') + '</div></div>';
  }
  return out + '</div></section>';
}

/* una columna en cápsula por rubro, en gris hasta lo gastado (en naranja si se pasó) y el
   presupuesto como un contorno punteado: gris claro por encima si aún no llegas, oscuro por dentro si te pasaste.
   Abajo, el emoji, lo gastado en corto y el porcentaje (en negrita si se pasó) */
function barrasRubros(list, info){
  const mx = Math.max(...list.map(x => Math.max(x.b, x.s))) || 1;
  return '<div class="mbars" role="img" aria-label="Gastado frente a presupuesto por rubro">' + list.map(({ id, b, s }) => {
    const c = info(id), pct = b ? Math.round(s / b * 100) : 0, paso = s > b, alto = s / mx * 100, col = paso ? PAL.coral : PAL.medio, tx = sobre(col);
    return '<div class="mbar" title="' + esc(c.name) + '"><div class="mbar-col">' +
      '<i class="mbar-fill" style="height:' + alto.toFixed(1) + '%;background:' + col + '"></i>' +
      '<i class="mbar-tope' + (paso ? ' paso' : '') + '" style="height:' + (b / mx * 100).toFixed(1) + '%;border-color:' + (paso ? tx : 'var(--faint)') + '"></i>' +
      '<span class="mbar-tx" style="color:' + tx + '"><em>' + esc(c.emoji) + '</em><b>' + short(s) + '</b><small' + (paso ? ' style="font-weight:700;opacity:1"' : '') + '>' + pct + ' %</small></span>' +
      '</div><span class="mbar-nm">' + esc(c.name) + '</span></div>';
  }).join('') + '</div>';
}

/* ----- calendario de calor ----- */
function chartCalendario(p){
  const N = daysIn(p), ti = todayIdx(p), daily = dailyExp(p);
  const max = Math.max(1, ...daily.slice(0, Math.max(0, ti + 1)));
  const off = (p.start.getDay() + 6) % 7, todayS = iso(new Date());
  CH.cal = [];
  let cells = ['L','M','M','J','V','S','D'].map(d => '<div class="wd">' + d + '</div>').join('');
  for (let k = 0; k < off; k++) cells += '<div class="c out"></div>';
  for (let i = 0; i < N; i++) {
    const d = new Date(p.start); d.setDate(d.getDate() + i); const v = daily[i];
    if (i > ti) { cells += '<div class="c fut">' + d.getDate() + '</div>'; continue; }
    const pc = v ? Math.round(15 + 85 * Math.sqrt(v / max)) : 0; /* raíz: un solo día muy caro no deja pálidos a los demás */
    CH.cal.push({ title:longDate(d), rows:[[PAL.coral, 'Gastaste', money(v)], [PAL.gris, 'Movimientos', String(daily.counts[i])]] });
    cells += '<div class="c' + (pc > 50 ? ' hi' : pc ? ' con' : '') + (iso(d) === todayS ? ' today' : '') + '" data-i="' + (CH.cal.length - 1) + '" data-day="' + iso(d) + '" role="button" tabindex="0" style="' + (v ? 'background:color-mix(in srgb,var(--coral) ' + pc + '%,var(--surface-2))' : '') + '">' + d.getDate() + '</div>';
  }
  /* lo normal de cada día de la semana en este periodo y los seis anteriores; un día muy caro cuenta hasta el tope de tus días altos, para no inventar un patrón */
  const dias = []; for (const q of [p, ...previosConDatos(6)]) { const qi = todayIdx(q), dq = dailyExp(q); for (let i = 0; i <= qi; i++) { const d = new Date(q.start); d.setDate(d.getDate() + i); dias.push([d.getDay(), dq[i]]); } }
  const altos = dias.map(x => x[1]).filter(Boolean).sort((a, b) => a - b), topeD = altos.length ? altos[Math.floor((altos.length - 1) * .9)] : 0;
  const sem = [1, 2, 3, 4, 5, 6, 0].map(w => { const l = dias.filter(x => x[0] === w); return l.length ? l.reduce((a, x) => a + Math.min(x[1], topeD), 0) / l.length : 0; }), mxS = Math.max(...sem);
  return '<section class="card"><div class="card-h"><h2>Cuándo gastas</h2><span class="aside">toca un día para ver el detalle</span></div>' + '<div class="chart cal" data-kind="cal">' + cells + '</div>' +
    (mxS > 0 ? '<div class="cal-s"><span>Sueles gastar más los ' + ['lunes','martes','miércoles','jueves','viernes','sábados','domingos'][sem.indexOf(mxS)] + '</span><div>' + sem.map(v => '<div' + (v === mxS ? ' class="on"' : '') + '><i style="--v:' + (v / mxS).toFixed(2) + '"></i></div>').join('') + '</div></div>' : '') +
    '<div class="scale"><span>Menos</span>' + [0, 30, 55, 80, 100].map(x => '<i style="background:' + (x ? 'color-mix(in srgb,var(--coral) ' + x + '%,var(--surface-2))' : PAL.velo(.04)) + '"></i>').join('') + '<span>Más</span></div></section>';
}

/* los días más caros del periodo y en qué se fue la plata; al tocar uno se abre su detalle */
function diasCaros(p, n){
  const d = {}; for (const t of S.transactions) if (t.type === 'gasto' && inP(t, p)) { const x = d[t.date] = d[t.date] || { v:0, c:{} }, pc = parentOf(cat(t.categoryId)), k = pc ? pc.id : '_'; x.v += t.amount; x.c[k] = (x.c[k] || 0) + t.amount; }
  const l = Object.entries(d).sort((a, b) => b[1].v - a[1].v).slice(0, n), total = totals(p).exp; if (!l.length) return '';
  const suma = l.reduce((a, x) => a + x[1].v, 0);
  return '<section class="card"><div class="card-h"><h2>Tus días más caros</h2><span class="aside num">' + pctDe(suma, total) + '% del gasto</span></div><div>' + l.map(([f, x]) => { const c = cat(Object.entries(x.c).sort((a, b) => b[1] - a[1])[0][0]), dt = parseISO(f);
    return '<button type="button" class="catrow plega" data-dia="' + f + '"><div class="catline"><span class="em">' + esc(c ? c.emoji : '•') + '</span><span class="nm">' + DIAL[dt.getDay()] + ' ' + diaMes(dt) + '</span><span class="delta muted">' + esc(c ? c.name : 'Sin categoría') + '</span><span class="am num">' + money(x.v) + '</span></div><span class="ub"><i style="width:' + (x.v / l[0][1].v * 100).toFixed(1) + '%;background:var(--main)"></i></span></button>'; }).join('') + '</div></section>';
}

/* ----- entra y sale, seis periodos ----- */
/* sin medidas es la tarjeta de siempre (celular); el tablero la pide con más periodos, a la medida de su recuadro y solo el dibujo */
function chartPeriodos(n = 6, W = 340, H = 214, dibujo){
  const data = [];
  for (let i = n - 1; i >= 0; i--) { const q = period(ui.offset - i), t = totals(q); data.push({ q, inc:t.inc, exp:t.exp, net:t.inc - t.exp, l:MES[q.end.getMonth()], cur:i === 0 }); }
  const isLive = iso(new Date()) <= data[n - 1].q.e;
  const L = 8, R = 8, T = 26, Bm = 40, pw = W - L - R, ph = H - T - Bm;
  const hi = Math.max(1, ...data.map(d => d.net)), lo = Math.min(0, ...data.map(d => d.net)), span = (hi - lo) * 1.15 || 1;
  const Y = v => T + (hi * 1.08 - v) / span * ph, y0 = Y(0), cw = pw / data.length, bw = Math.min(34, cw * .56);
  let g = '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y0.toFixed(1) + '" y2="' + y0.toFixed(1) + '" stroke="' + PAL.velo(.18) + '"/>';
  CH.cols = [];
  data.forEach((d, i) => {
    const cx = L + cw * (i + .5), pos = d.net >= 0, top = Math.min(Y(d.net), y0), h = Math.max(2, Math.abs(Y(d.net) - y0));
    const col = pos ? PAL.verde : PAL.coral, rate = d.inc && d.net >= -d.inc ? Math.round(d.net / d.inc * 100) : null /* si casi no entró plata, el porcentaje no dice nada */;
    g += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="8" fill="' + col + '" fill-opacity="' + (d.cur && isLive ? .45 : .85) + '"' + (d.cur && isLive ? ' stroke="' + col + '" stroke-dasharray="3 3"' : '') + '/>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (pos ? top - 7 : top + h + 13).toFixed(1) + '" text-anchor="middle" style="fill:' + col + ';font-size:10.5px;font-weight:600">' + (pos ? '+' : '−') + short(Math.abs(d.net)) + '</text>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (H - 21) + '" text-anchor="middle" style="' + (d.cur ? 'fill:var(--ink);font-weight:600;' : '') + 'font-size:11px">' + d.l + (d.cur && isLive ? '*' : '') + '</text>';
    g += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" style="font-size:9.5px;fill:var(--faint)">' + (rate !== null ? rate + '%' : '') + '</text>';
    g += '<rect data-i="' + i + '" x="' + (L + cw * i).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + H + '" fill="transparent" style="cursor:pointer"/>';
    CH.cols.push({ title:pLabel(d.q) + (d.cur && isLive ? ' (en curso)' : ''), rows:[['var(--in)', 'Entró', money(d.inc)], [PAL.coral, 'Salió', money(d.exp)], [col, pos ? 'Te quedó' : 'Faltó', money(Math.abs(d.net))]] });
  });
  const svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Lo que queda cada periodo: ingresos menos gastos">' + g + '</svg>';
  if (dibujo) return svg;
  const closed = data.filter(d => !(d.cur && isLive) && d.inc > 0);
  const avgNet = closed.length ? closed.reduce((a, d) => a + d.net, 0) / closed.length : 0;
  const avgRate = closed.length ? Math.round(closed.reduce((a, d) => a + d.net / d.inc, 0) / closed.length * 100) : null;
  const neg = closed.filter(d => d.net < 0), cur = data[n - 1];
  let ins = avgRate !== null ? 'En promedio te quedan <b>' + money(avgNet) + ' al mes</b>, el ' + avgRate + '% de lo que entra.' : '';
  if (neg.length) ins += ' En <b>' + neg.map(d => MESL[d.q.end.getMonth()]).join(' y ') + '</b> gastaste más de lo que entró.';
  if (isLive && cur.inc) ins += ' Este periodo, a falta de ' + (daysIn(cur.q) - todayIdx(cur.q) - 1) + ' días, vas en <b>' + money(cur.net, true) + '</b>.';
  return '<section class="card"><div class="card-h"><h2>Cuánto te queda cada mes</h2><span class="aside">últimos 6 periodos</span></div>' + (ins ? '<p class="insight">' + ins + '</p>' : '') +
    '<div class="chart" data-kind="cols">' + svg + '</div>' +
    '<div class="legend"><span><i class="box" style="background:' + PAL.verde + '"></i>Te sobró</span><span><i class="box" style="background:' + PAL.coral + '"></i>Gastaste más de lo que entró</span></div>' +
    '<p class="note" style="padding:0">Cada barra es lo que entró menos lo que gastaste. Debajo del mes, el porcentaje de lo que entró que te quedó.' + (isLive ? ' * Periodo en curso.' : '') + ' Toca una barra para ver el detalle.</p></section>';
}

/* a este mismo día: lo gastado hasta hoy frente al periodo anterior y al promedio de los anteriores, cortados en el mismo día */
function mismoDiaCard(p){
  const ti = todayIdx(p), prevs = previosConDatos(6);
  if (ti < 0 || !prevs.length) return '';
  const vivo = iso(new Date()) <= p.e, gasto = q => totals(q).exp;
  const hoy = gasto(p), ant = gasto(corteDe(p, period(ui.offset - 1)));
  const prom = prevs.reduce((a, q) => a + gasto(corteDe(p, q)), 0) / prevs.length;
  /* cuánto vas por encima o por debajo de cada uno: menos de 5% cuenta como lo mismo */
  const pild = b => { if (!b) return ''; const d = (hoy - b) / b, igual = Math.abs(d) < .05;
    return '<span class="delta ' + (igual ? 'muted' : d > 0 ? 'neg' : 'pos') + '">' + (igual ? '≈ igual' : (vivo ? 'vas ' : '') + (d >= 3 ? Math.round(d + 1) + ' veces' : Math.round(Math.abs(d) * 100) + '% ' + (d > 0 ? 'más' : 'menos'))) + '</span>'; };
  const mx = Math.max(1, hoy, ant, prom), alto = v => (v / mx * 86).toFixed(1); /* el más lleno deja un borde libre arriba */
  const col = (lbl, v, d, cls) => '<div class="mdia-c ' + (cls || '') + '"><div class="mdia-t"><i style="height:' + alto(v) + '%"></i></div><span>' + lbl + '</span><b class="num">' + money(v) + '</b>' + d + '</div>';
  return '<section class="card">' + conAyuda('A este mismo día', vivo ? 'Día ' + (ti + 1) + ' de ' + daysIn(p) : 'Periodo completo',
      (vivo ? 'Cada periodo se cuenta desde su día de pago hasta su día ' + (ti + 1) + ', para comparar parejo. ' : '') + 'Suma todos los gastos. ' + (prevs.length > 1 ? 'El promedio es de tus ' + prevs.length + ' periodos anteriores. ' : '') + 'Entre más lleno, más gasto; la línea punteada marca dónde ' + (vivo ? 'vas hoy.' : 'cerraste.')) +
    '<div class="mdia" style="--n:' + (prevs.length > 1 ? 3 : 2) + '"><i class="mdia-l" style="--f:' + (hoy / mx * .86).toFixed(3) + '"></i>' + (prevs.length > 1 ? col('Tu promedio', prom, pild(prom)) : '') + col('Periodo anterior', ant, pild(ant)) + col(vivo ? 'Hoy' : 'Este periodo', hoy, '', 'hoy') + '</div></section>';
}

/* cómo vas este periodo: la barra completa es lo que entró, partida en lo gastado, lo que pasaste a tus ahorros y lo que se
   mantiene en tus cuentas, con las mismas cifras de la carpeta Te queda (Inicio). Si gastaste de más, la barra completa es el gasto y lo rayado es lo que no alcanzó a cubrir lo que entró */
function flowCard(p){
  const { inc, exp } = totals(p), isCur = iso(new Date()) <= p.e, mas = exp > inc;
  if (!inc && !exp) return '<section class="card"><div class="card-h"><h2>Cómo vas</h2></div><div class="empty">Aún no hay movimientos en este periodo.</div></section>';
  const queda = Math.max(0, inc - exp), ahorro = Math.min(mesAhorro(p), queda), total = Math.max(inc, exp), g = inc ? pctDe(exp, inc) : null, a = pctDe(ahorro, inc);
  /* partes de la barra: clase, nombre, valor, ancho (si gastaste de más, lo que entró y lo que faltó), porcentaje y detalle que abre */
  const partes = [['g', 'Gastaste', exp, Math.min(inc, exp), g, 'gasto']];
  if (mas) partes.push(['f', 'Faltó', exp - inc, exp - inc, null, 'queda']);
  else { if (ahorro > 0) partes.push(['a', 'Ahorraste', ahorro, ahorro, a, 'queda']);
    partes.push(['q', ahorro > 0 ? 'Se mantiene' : isCur ? 'Te queda' : 'Te quedó', queda - ahorro, queda - ahorro, Math.max(0, 100 - g - a), 'queda']); }
  const cabe = w => w / total >= .15; /* el porcentaje va dentro de su parte; si no cabe, al lado de su nombre */
  return '<section class="card">' + conAyuda('De lo que entró', '<button type="button" data-mesver="ingreso">Entró <b class="num">' + money(inc) + '</b></button>',
      mas ? 'La barra completa es lo que gastaste; lo rayado es lo que pasó de lo que entró y salió de lo que ya tenías.'
        : 'La barra completa es lo que entró.' + (ahorro > 0 ? ' Ahorraste es lo que pasaste a tus ahorros, menos lo que sacaste de ellos. Se mantiene es lo que no has gastado ni ahorrado.' : '')) +
    '<div class="vas" aria-hidden="true">' + partes.map(([k, , , w, t]) => w > 0 ? '<i class="' + k + '" style="flex:' + (w / total * 100).toFixed(1) + ' 1 0">' + (t !== null && cabe(w) ? t + '%' : '') + '</i>' : '').join('') + '</div>' +
    '<div class="vas-l">' + partes.map(([k, n, v, w, t, ver]) => '<button type="button" data-mesver="' + ver + '"><span><i class="' + k + '"></i>' + n + (t !== null && !cabe(w) ? ' <em class="num">' + t + '%</em>' : '') + '</span><b class="num' + (k === 'f' ? ' neg' : '') + '">' + money(v) + '</b></button>').join('') + '</div></section>';
}
/* Análisis en el celular, en el orden en que Yeferson lo usa (28 dic 2026): cómo vas, en qué se va, qué días y, al final, los otros periodos.
   El tablero de computador (tbAnalisis) sigue el mismo orden y suma el último año con más detalle */
const apartado = (nombre, pregunta, html) => html ? '<div class="apar"><h2>' + nombre + '</h2><p>' + pregunta + '</p></div>' + html : '';
const AP = { vas:p => ['Cómo vas', iso(new Date()) <= p.e ? '¿Gastas más que otras veces?' : '¿Gastaste más que otras veces?'], va:() => ['En qué se va', '¿Qué pesa más y qué cuidar?'], dias:() => ['Qué días', '¿Cuándo gastas más?'] };
function vAnalisis(p){
  return '<div class="hello"><h1>Análisis</h1><p>Del ' + fmtShort(p.start) + ' al ' + fmtShort(p.end) + '</p></div>' +
    apartado(...AP.vas(p), mismoDiaCard(p) + chartRitmo(p) + flowCard(p)) + apartado(...AP.va(), chartCategorias(p) + (planFor(p) ? cuidaCard(p) : chartPresupuestos(p))) +
    apartado(...AP.dias(), chartCalendario(p) + diasCaros(p, 3)) + apartado('Otros periodos', '¿Cuánto te queda cada mes?', chartPeriodos());
}
