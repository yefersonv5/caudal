/* Proyección: cómo cerraría el periodo en curso y qué rubros hay que cuidar. Sin IA, solo con el historial.
   Antes se alargaba el ritmo de los días que iban corridos, y una compra grande al comienzo disparaba el cierre. Se comparó
   contra los periodos ya cerrados de Yeferson (28 dic 2026): lo que mejor predice lo que falta no es el ritmo de estos
   días sino lo que suele gastar en cada rubro. Por eso cada rubro cierra en el punto medio entre
     a) lo que llevas más tu gasto normal por día en los días que faltan, y
     b) tu total normal para un periodo de este largo (o lo que llevas, si ya lo pasaste).
   Normal es la mediana de los últimos PROY_ANTES periodos, para que un mes raro no la mueva. En la última semana manda (a). */
const PROY_ANTES = 4;
/* mediana exacta (la de aprendizaje.js toma siempre un valor que existió, para frases como "típico $ 12.000") */
const centro = l => { const a = l.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : 0; };
/* a qué grupo va cada gasto: con plan, su rubro variable (lo mismo que cuenta Ritmo); sin plan, su categoría */
function proyGrupo(p){
  const pl = planFor(p);
  return pl ? t => { const it = itemOfCat(pl, t.categoryId); return it && !isFijo(it) && !yaDescontado(t) && !pagaAhorro(t, pl, it) ? it.id : null; }
    : t => { const c = parentOf(cat(t.categoryId)); return c ? c.id : '_'; };
}
/* lo gastado en cada grupo, día por día, en el periodo q */
function proyDias(de, q){
  const N = daysIn(q), r = {};
  for (const t of S.transactions) { if (t.type !== 'gasto' || !inP(t, q)) continue; const k = de(t); if (k === null) continue; (r[k] = r[k] || new Array(N).fill(0))[dayIdx(q, t.date)] += t.amount; }
  return { N, r };
}
/* una proyección no se dice al peso: a la decena de miles */
const redondo = v => Math.round(v / 1e4) * 1e4;
const sumaHasta = (a, n) => { let s = 0; if (a) for (let i = 0; i < n && i < a.length; i++) s += a[i]; return s; };
/* cierre de cada grupo de cur en su día n (contando hoy), según los periodos antes */
function proyCierre(cur, n, antes){
  const falta = cur.N - n, w = .5 * Math.min(1, falta / 7), por = {}; let total = 0;
  for (const k of new Set([cur, ...antes].flatMap(x => Object.keys(x.r)))) {
    const s = sumaHasta(cur.r[k], n), dia = centro(antes.map(a => sumaHasta(a.r[k], a.N) / a.N));
    por[k] = !antes.length ? s / n * cur.N : (1 - w) * (s + dia * falta) + w * Math.max(s, dia * cur.N);
    total += por[k];
  }
  return { por, total };
}
/* { total, por: cierre de cada grupo, margen: lo que en promedio habría fallado a este mismo día en tus periodos cerrados } */
function proyectar(p){
  const de = proyGrupo(p), n = todayIdx(p) + 1, ps = previosConDatos(PROY_ANTES + 6, p).map(q => proyDias(de, q)), fallas = [];
  for (let i = 0; i < 6 && ps.length - i - 1 >= 3; i++) { const q = ps[i], real = Object.values(q.r).reduce((a, d) => a + sumaHasta(d, q.N), 0);
    fallas.push(Math.abs(proyCierre(q, Math.min(n, q.N - 1), ps.slice(i + 1, i + 1 + PROY_ANTES)).total - real)); }
  return { ...proyCierre(proyDias(de, p), n, ps.slice(0, PROY_ANTES)), margen:fallas.length >= 3 ? fallas.reduce((a, b) => a + b, 0) / fallas.length : 0 };
}

/* ----- dónde cuidarte: cada rubro variable del plan con lo que lleva, dónde cerraría y su tope; primero el que más se pasaría.
   Abajo, lo que gastas fuera del plan frente a lo usual a este mismo día, que no tiene tope que avise ----- */
function cuidaCard(p){
  const pl = planFor(p), vivo = iso(new Date()) <= p.e; if (!pl || todayIdx(p) < 0) return '';
  const R = planReal(pl, p), P = vivo ? proyectar(p) : null;
  const l = pl.items.filter(i => isGastoItem(i) && !isFijo(i)).map(i => { const b = itemBudget(pl, i, p), s = R.r[i.id] || 0, c = Math.max(s, P ? P.por[i.id] || 0 : s); return { i, b, s, c, r:c / (b || 1) }; }).sort((x, y) => y.r - x.r);
  if (!l.length) return '';
  const fila = ({ i, b, s, c, r }) => { const mx = Math.max(b, c, 1) * 1.04, w = v => (v / mx * 100).toFixed(1) + '%', c0 = cat(i.cats[0]);
    const [cls, msg] = s > b ? ['neg', 'Te pasaste ' + money(s - b)] : !vivo ? ['', 'Te sobró ' + money(b - s)] : r > 1.05 ? ['neg', 'Se pasaría unos ' + short(redondo(c - b) || c - b)] : r > .95 ? ['warn', 'Muy justo'] : ['', 'Te alcanza'];
    return '<button type="button" class="cui" data-pbud="' + esc(i.id) + '"><span class="cui-n"><span class="em">' + esc((c0 && c0.emoji) || '•') + '</span><b>' + esc(partirEmoji(i.name).name) + '</b><span class="' + cls + '">' + msg + '</span></span>' +
      '<span class="cui-b"><i class="p" style="width:' + w(c) + '"></i><i class="s" style="width:' + w(s) + '"></i><u style="left:' + w(b) + '"></u></span>' +
      '<span class="cui-m num"><span>Llevas ' + money(s) + '</span><span>' + (vivo ? 'cerrarías en ' + short(c) + ' de ' : 'de ') + short(b) + '</span></span></button>'; };
  const prevs = previosConDatos(6, p), usual = prevs.length ? prevs.reduce((a, q) => a + planReal(pl, corteDe(p, q)).out, 0) / prevs.length : 0, d = R.out - usual;
  const fuera = R.out || usual ? '<button type="button" class="cui f" data-go="plan"><span class="cui-n"><b>Fuera del plan</b><span class="' + (usual && d > usual * .1 ? 'neg' : '') + '">' + money(R.out) + '</span></span><span class="cui-m num"><span>' + (usual ? 'lo usual a este día: ' + money(usual) : 'sin tope que te avise') + '</span></span></button>' : '';
  return '<section class="card cuida">' + conAyuda(vivo ? 'Dónde cuidarte' : 'Cómo cerró cada rubro', '', (vivo ? 'La parte fuerte de la barra es lo que llevas; la clara, lo que falta hasta donde cerrarías según tus últimos periodos. ' : '') + 'La raya es el tope de tu plan. Los pagos fijos no salen aquí.') + '<div>' + l.map(fila).join('') + fuera + '</div></section>';
}
