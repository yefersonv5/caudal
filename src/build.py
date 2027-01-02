"""Construye index.html para GitHub Pages: python3 src/build.py (desde la raíz del repo).

Une en un solo archivo: head.html, la plantilla (marcado), la hoja de estilos y
los módulos de JavaScript de src/js en el orden de ORDEN. El orden importa: cada
módulo puede usar lo que definen los anteriores al cargar la página.
El resultado sale compactado (compacto): se lee y se corrige siempre en src/.
"""
import os, time, json, subprocess

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(here)
read = lambda f: open(os.path.join(here, f), encoding='utf-8').read()

ORDEN = [
    'paleta.js',             # colores y tipos de movimiento
    'iconos.js',             # íconos de línea en lugar de los emojis guardados
    'nucleo.js',             # utilidades, estado y guardado
    'movimiento.js',         # el resorte de todas las animaciones
    'periodos.js', 'consultas.js',
    'elegir-periodo.js',     # lista de periodos al tocar las fechas de la cabecera
    'inicio.js', 'analisis.js', 'cuentas.js', 'ajustes.js',
    'detalles.js', 'tooltips.js',
    'menu-categoria.js',     # elegir categoría en los menús: las principales y, debajo, sus subcategorías
    'registro-ia.js', 'pagos.js', 'bandeja.js', 'respaldo.js', 'chat.js', 'eventos-secundarios.js',
    'semanas.js',            # la cuenta de un pago semanal: pendientes, dadas y no necesarias
    'fechas.js',             # la fecha de pago de cada recibo, aprendida de los pagos anteriores
    'recibos.js', 'categorias.js', 'teclado.js',
    'plan.js',               # el plan del mes: cálculos y la sección Plan
    'planes.js',             # Mis planes, editar planes y rubros
    'presupuestos.js',       # carpetas de cada rubro y aviso al registrar
    'sobrante.js',           # repartir lo que sobró del periodo
    'reacomodar.js',
    'rueda.js',              # el medio círculo de Cómo va el mes: se desliza para ver el avance de cada presupuesto
    'proyeccion.js',         # cómo cerraría el periodo y qué rubros cuidar
    'decidir.js',            # acomodar los planes en computador
    'tablero.js',            # las pestañas en computador: misma cuadrícula para todas
    'preguntar.js', 'explorar.js', 'cuadre.js', 'asistente.js',
    'cierre.js',             # cómo te fue en el periodo que cerró y qué ajustar, sin IA
    'voz.js', 'metas.js', 'atender.js', 'tarjeta.js', 'cotejo.js', 'excedentes.js', 'deudas.js', 'compartir.js', 'mes.js', 'diapago.js', 'alcanza.js', 'intereses.js', 'gmf.js', 'recap.js', 'aprendizaje.js', 'avisos.js', 'nube.js', 'clave.js',
    'seguridad.js',          # contraseña, sesiones y llave de los atajos
    'saldos.js',             # aviso cuando una cuenta quedaría en negativo
    'registro.js',
    'detalle-mov.js',        # la información de un movimiento, antes de editarlo
    'rapido.js',             # registrar un gasto desde la pantalla de la clave, sin escribirla
    'importacion.js',
    'cuentas-editar.js',     # crear y editar cuentas, tarjetas de crédito, bolsillos y su orden
    'copias.js',             # copias diarias en el celular para cuando no hay internet
    'notas.js',              # notas habituales: sugerencias y misma forma de escribirlas
    'buscar.js',             # buscar movimientos por periodo, tipo, categoría, cuenta o nota
    'eventos.js',            # eventos generales y arranque: siempre al final
]

build = time.strftime('%Y%m%d%H%M%S')  # versión publicada: la app se recarga sola si version.json cambia
script = '\n'.join([
    "const BUILD = '" + build + "';",
    'const SEED = ' + read('seed.generic.json').strip() + ';',
] + [read('js/' + m) for m in ORDEN])
sobran = set(os.listdir(os.path.join(here, 'js'))) - set(ORDEN)
assert not sobran, 'Módulos sin incluir en ORDEN: %s' % sobran

ESBUILD = '0.25.0'  # versión fija: el mismo código da siempre el mismo resultado
def compacto(texto, tipo):
    """Quita comentarios y espacios y acorta los nombres internos de cada función; hace lo mismo. Los nombres generales no cambian (los
    usan las pruebas). Si esbuild no está disponible, la app sale completa y funciona igual, pero avisa: así no se debe publicar."""
    try:
        r = subprocess.run(['npx', '--yes', 'esbuild@' + ESBUILD, '--loader=' + tipo, '--minify', '--charset=utf8', '--legal-comments=none', '--log-level=error'] + (['--target=es2022'] if tipo == 'js' else ['--target=safari17']),
                           input=texto, capture_output=True, text=True, timeout=180)
        if r.returncode == 0 and r.stdout.strip(): return r.stdout.strip()
        print('OJO, sin compactar', tipo, r.stderr[:400])
    except (OSError, subprocess.TimeoutExpired) as e: print('OJO, sin compactar', tipo, e)
    return texto


t = read('app.template.html').replace('__STYLES__', compacto(read('styles.css'), 'css')).replace('__SCRIPT__', compacto(script, 'js'))
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(read('head.html') + t + '\n</body>\n</html>\n')
open(os.path.join(root, 'version.json'), 'w').write(json.dumps({'v': build}))
print('index.html listo · versión', build)
