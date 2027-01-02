"""Construye index.html para GitHub Pages: python3 src/build.py (desde la raíz del repo).

Une en un solo archivo: head.html, la plantilla (marcado), la hoja de estilos y
los módulos de JavaScript de src/js en el orden de ORDEN. El orden importa: cada
módulo puede usar lo que definen los anteriores al cargar la página.
"""
import os, time, json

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
    'preguntar.js', 'explorar.js', 'cuadre.js', 'asistente.js', 'voz.js', 'metas.js', 'atender.js', 'tarjeta.js', 'cotejo.js', 'excedentes.js', 'deudas.js', 'compartir.js', 'mes.js', 'diapago.js', 'alcanza.js', 'intereses.js', 'recap.js', 'aprendizaje.js', 'avisos.js', 'nube.js', 'clave.js',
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

t = read('app.template.html').replace('__STYLES__', read('styles.css')).replace('__SCRIPT__', script)
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(read('head.html') + t + '\n</body>\n</html>\n')
open(os.path.join(root, 'version.json'), 'w').write(json.dumps({'v': build}))
print('index.html listo · versión', build)
