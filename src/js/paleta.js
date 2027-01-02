/* ---------- paleta y tema (oscuro o claro) ----------
   Las gráficas SVG y las leyendas no pueden leer las variables de styles.css
   en sus atributos, así que los colores viven aquí con los mismos valores,
   uno por tema. Si cambias un color, cámbialo en los dos lugares.
   Tres colores: naranja donde hay que mirar (el gasto y lo que se pasó), negro y blanco para lo demás, y sus grises.
   Los nombres dicen el papel, no el tono: verde lo que entra, coral lo que sale, rojo y ambar el aviso.
   rampa: orden fijo de series y categorías, de lo que más pesa a lo que menos.
   El tema elegido se guarda solo en este dispositivo (caudal.apariencia): auto, claro u oscuro.
   Sin elección, claro. head.html ya lo aplica antes de pintar para que no parpadee. */
const NARANJA = '#FC5602', TEMA_BASE = 'claro';
const PALETAS = {
  oscuro:{ verde:'#F8F6F7', coral:NARANJA, rojo:NARANJA, ambar:NARANJA, gris:'#9A9693', medio:'#5A5754',
    rampa:[NARANJA, '#F8F6F7', '#B9B5B5', '#8F8B88', '#6E6A67', '#5A5754', '#474441', '#383633'],
    tinta:'#F8F6F7', superficie:'#1B1A18', fondo:'#0E0D0B', velo:a => 'rgba(248,246,247,' + a + ')' },
  claro:{ verde:'#141311', coral:NARANJA, rojo:NARANJA, ambar:NARANJA, gris:'#8F8B88', medio:'#B9B5B5',
    rampa:[NARANJA, '#141311', '#5A5754', '#8F8B88', '#ABA7A4', '#C4C0C0', '#D3CFD0', '#DEDBDC'],
    tinta:'#141311', superficie:'#FFFFFF', fondo:'#F8F6F7', velo:a => 'rgba(20,19,17,' + a + ')' }
};
/* texto que se lee sobre un color de la rampa: casi negro o blanco según su claridad */
const sobre = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16)); return r * .299 + g * .587 + b * .114 > 122 ? '#141311' : '#FFFFFF'; };
const PAL = {};   // colores del tema activo; se llenan en aplicarTema
const SERIE = []; // orden fijo para series, cuentas y repartos
const serieColor = i => SERIE[i % SERIE.length];
const TEMAS = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
const temaPref = () => { try { return localStorage.getItem('caudal.apariencia') || TEMA_BASE; } catch (e) { return TEMA_BASE; } };
const TEMA_MQ = matchMedia('(prefers-color-scheme: light)');
/* aplica el tema: guarda la preferencia, marca <html data-tema> y deja PAL y SERIE con sus colores */
function aplicarTema(pref){
  if (pref) try { localStorage.setItem('caudal.apariencia', pref); } catch (e) {}
  const p = pref || temaPref(), t = p === 'auto' ? (TEMA_MQ.matches ? 'claro' : 'oscuro') : p;
  document.documentElement.dataset.tema = t;
  Object.assign(PAL, PALETAS[t]);
  SERIE.splice(0, SERIE.length, ...PAL.rampa);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = PAL.fondo;
}
aplicarTema();

/* tipos de movimiento: nombre, títulos del registro, flecha (como Retirar, Recargar e Intercambiar) y cls, el color de su valor:
   gasto naranja, ingreso negro (blanco en oscuro), transferencia gris. Los rellenos son las clases .t-<tipo> de styles.css */
const TIPOS = {
  gasto:{ nombre:'Gasto', cls:'gas', corto:'Gasto', nuevo:'Nuevo gasto', editar:'Editar gasto', signo:'−', icono:'<path d="M12 19V5M6 11l6-6 6 6"/>' },
  ingreso:{ nombre:'Ingreso', cls:'pos', corto:'Ingreso', nuevo:'Nuevo ingreso', editar:'Editar ingreso', signo:'+', icono:'<path d="M12 5v14M6 13l6 6 6-6"/>' },
  transferencia:{ nombre:'Transferencia', cls:'mov', corto:'Transferir', nuevo:'Nueva transferencia', editar:'Editar transferencia', signo:'', icono:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>' },
  ajuste:{ nombre:'Ajuste', cls:'muted', corto:'Ajuste', nuevo:'Nuevo ajuste', editar:'Editar ajuste', signo:'±', icono:'<path d="M5 12h14M12 5v14"/>' }
};
const tipoIcono = (k, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TIPOS[k].icono + '</svg>';
/* clase de color del valor según su tipo; un tipo desconocido queda sin color, nunca falla */
const tipoCls = k => TIPOS[k] ? TIPOS[k].cls : '';
/* botones para filtrar por tipo: el elegido toma el color de su tipo */
const filtroTipos = (attr, todo, sel, solo) => [[todo, 'Todos'], ['gasto', 'Gastos'], ['ingreso', 'Ingresos'], ['transferencia', 'Transferencias']].filter(([k]) => !solo || solo.includes(k)).map(([k, l]) =>
  '<button type="button" class="pill' + (k && TIPOS[k] ? ' t-' + k : '') + '" ' + attr + '="' + k + '" aria-pressed="' + (sel === k) + '">' + l + '</button>').join('');
/* recap del año (recap.js): los tres colores de la app con sus grises, iguales en los dos temas. También están en styles.css (#recap) */
const PAL_RC = { nar:'#FC5602', tin:'#141311', cre:'#F8F6F7', g1:'#DAD6D7', g2:'#9A9593', g3:'#4A4744' };
