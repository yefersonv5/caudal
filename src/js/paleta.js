/* ---------- paleta y tema (oscuro o claro) ----------
   Las gráficas SVG y las leyendas no pueden leer las variables de styles.css
   en sus atributos, así que los colores viven aquí con los mismos valores,
   uno por tema. Si cambias un color, cámbialo en los dos lugares.
   Cada color tiene un solo significado: verde lo que entra y va bien, coral lo que sale,
   azul lo que se mueve, lila lo que queda, ámbar aviso y rojo error.
   El tema elegido se guarda solo en este dispositivo (caudal.apariencia): auto, claro u oscuro.
   Sin elección, oscuro, el del diseño. head.html ya lo aplica antes de pintar para que no parpadee.
   (La clave vieja, caudal.tema, era del diseño anterior y ya no se lee.) */
/* un tono por categoría para el mapa "En qué se va" y las barras de presupuestos, con texto oscuro encima (los mismos en
   los dos temas). Sin coral ni rojo: esos quedan para lo que sale y lo que se pasa */
const TONOS = ['#A8F568', '#62B0FF', '#B9A6FF', '#FFC65C', '#38C9BE', '#FF9CCB', '#EDE86A', '#9BE3F5', '#FFA877'];
/* los mismos tonos muy lavados, para las carpetas de Tus presupuestos: distinguen sin competir con el color del estado */
const SUAVES = ['#DDF3C8', '#D2E5FB', '#E4DCFA', '#FBE8C4', '#CBECE6', '#FADAE7', '#F4F0C4', '#D8E0F0', '#F9DFCC', '#D3F0F5', '#E9E2D6', '#EBD9EE'];
const SOBRE_TONO = '#0B0B0B';
const PALETAS = {
  oscuro:{ verde:'#A8F568', coral:'#FF6B62', rojo:'#FF4763', azul:'#62B0FF', lila:'#B9A6FF', ambar:'#FFC65C', agua:'#38C9BE', gris:'#9A9A9A',
    tinta:'#FFFFFF', superficie:'#191919', fondo:'#000000', velo:a => 'rgba(255,255,255,' + a + ')' },
  /* en claro los mismos tonos, más oscuros para que se lean sobre blanco */
  claro:{ verde:'#4E9E22', coral:'#E2524A', rojo:'#C4163A', azul:'#2F80D8', lila:'#8268E0', ambar:'#D08A00', agua:'#1C9C92', gris:'#8A8A86',
    tinta:'#0B0B0B', superficie:'#FFFFFF', fondo:'#F3F3F1', velo:a => 'rgba(0,0,0,' + a + ')' }
};
const PAL = {};   // colores del tema activo; se llenan en aplicarTema
const SERIE = []; // orden fijo para series, cuentas y repartos
const serieColor = i => SERIE[i % SERIE.length];
const TEMAS = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
const temaPref = () => { try { return localStorage.getItem('caudal.apariencia') || 'oscuro'; } catch (e) { return 'oscuro'; } };
const TEMA_MQ = matchMedia('(prefers-color-scheme: light)');
/* aplica el tema: guarda la preferencia, marca <html data-tema> y deja PAL y SERIE con sus colores */
function aplicarTema(pref){
  if (pref) try { localStorage.setItem('caudal.apariencia', pref); } catch (e) {}
  const p = pref || temaPref(), t = p === 'auto' ? (TEMA_MQ.matches ? 'claro' : 'oscuro') : p;
  document.documentElement.dataset.tema = t;
  Object.assign(PAL, PALETAS[t]);
  SERIE.splice(0, SERIE.length, PAL.verde, PAL.azul, PAL.lila, PAL.ambar, PAL.agua, PAL.coral, PAL.gris);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = PAL.fondo;
}
aplicarTema();

/* el tono sale del orden de la categoría principal: es siempre el mismo y las vecinas no se repiten */
function tonoColor(k){
  let i = S.categories.filter(c => !c.parentId).findIndex(c => c.id === k);
  if (i < 0) { i = 0; for (const ch of String(k || '')) i = (i * 31 + ch.charCodeAt(0)) | 0; }
  return TONOS[Math.abs(i) % TONOS.length];
}

/* tipos de movimiento: nombre, títulos del registro y flecha (como Retirar, Recargar e Intercambiar) */
const TIPOS = {
  gasto:{ nombre:'Gasto', corto:'Gasto', nuevo:'Nuevo gasto', editar:'Editar gasto', signo:'−', icono:'<path d="M12 19V5M6 11l6-6 6 6"/>' },
  ingreso:{ nombre:'Ingreso', corto:'Ingreso', nuevo:'Nuevo ingreso', editar:'Editar ingreso', signo:'+', icono:'<path d="M12 5v14M6 13l6 6 6-6"/>' },
  transferencia:{ nombre:'Transferencia', corto:'Transferir', nuevo:'Nueva transferencia', editar:'Editar transferencia', signo:'', icono:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>' },
  ajuste:{ nombre:'Ajuste', corto:'Ajuste', nuevo:'Nuevo ajuste', editar:'Editar ajuste', signo:'±', icono:'<path d="M5 12h14M12 5v14"/>' }
};
const tipoIcono = (k, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TIPOS[k].icono + '</svg>';
