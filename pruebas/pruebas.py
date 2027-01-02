"""Pruebas de Caudal: python3 pruebas/pruebas.py (desde la raíz del repo; necesita playwright con chromium).

Abren la app publicada (index.html) en un navegador real, contra una nube simulada en este mismo archivo. Nunca tocan la base de
verdad y solo usan datos inventados. Cuidan lo que no puede fallar: que dos equipos no se pisen, que nada se pierda sin internet
y que toda sección abra, también con la clave activa. Corren en cada PR (.github/workflows/pruebas.yml).
Toda falla que se arregle en la sincronización se agrega aquí. Idea y nube simulada tomadas del Caudal de John.
"""
import functools, http.server, json, os, random, re, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright

RAIZ = os.environ.get('CAUDAL_RAIZ') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UID = '00000000-0000-4000-8000-000000000001'
TABLAS = ['settings', 'accounts', 'categories', 'transactions', 'budgets', 'bills', 'recurring', 'inbox', 'plans']
LLAVE = {'settings': 'user_id', 'budgets': 'category_id'}
fallas, hechas = [], [0]


def ok(cond, nombre, detalle=''):
    hechas[0] += 1
    print(('  bien  ' if cond else '  FALLA ') + nombre + ('' if cond else '  → ' + str(detalle)[:400]), flush=True)
    if not cond: fallas.append(nombre)


class Quieto(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def servir():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quieto, directory=RAIZ))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_port


def jsonb(v):
    """Postgres guarda los campos compuestos con las llaves en otro orden: por largo y luego alfabético."""
    if isinstance(v, dict): return {k: jsonb(v[k]) for k in sorted(v, key=lambda k: (len(k), k))}
    return [jsonb(x) for x in v] if isinstance(v, list) else v


class Nube:
    """La parte de Supabase que usa la app: leer por páginas, subir (insertar o cambiar solo lo que llega) y borrar."""
    def __init__(self): self.t = {t: {} for t in TABLAS}; self.subidas = []; self.n = 0

    def ajustes(self): return self.t['settings'].get(UID, {})

    def atender(self, ruta):
        q = ruta.request; u = urllib.parse.urlparse(q.url); p = dict(urllib.parse.parse_qsl(u.query)); t = u.path.rsplit('/', 1)[-1]
        h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*', 'content-type': 'application/json'}
        if q.method == 'OPTIONS': return ruta.fulfill(status=200, headers=h)
        if '/rest/v1/' not in u.path or t not in self.t: return ruta.fulfill(status=200, headers=h, body='[]' if '/rest/' in u.path else '{}')
        k, filas = LLAVE.get(t, 'id'), self.t[t]
        if q.method == 'GET':
            a, n, l = int(p.get('offset', 0)), int(p.get('limit', 1000)), list(filas.values())
            if p.get('order', '').startswith('updated_at.desc'): l.sort(key=lambda f: f['updated_at'], reverse=True)
            return ruta.fulfill(status=200, headers={**h, 'content-range': f'0-{max(0, len(l) - 1)}/{len(l)}'}, body=json.dumps(l[a:a + n]))
        if q.method == 'POST':
            x = json.loads(q.post_data)
            for f in x if isinstance(x, list) else [x]:
                self.n += 1; self.subidas.append((t, f))
                filas[f[k]] = {**filas.get(f[k], {'start_day': 1, 'card_map': {}} if t == 'settings' else {}), **{c: jsonb(v) for c, v in f.items()}, 'updated_at': '2027-01-01T00:00:%09.6f' % (self.n / 1000)}
            return ruta.fulfill(status=201, headers=h, body='')
        if q.method == 'DELETE':
            for x in re.findall(r'"([^"]*)"|([^,()"]+)', p.get(k, 'in.()')[3:]): filas.pop(x[0] or x[1], None)
            self.subidas.append((t, 'borrado')); return ruta.fulfill(status=204, headers=h, body='')
        ruta.fulfill(status=200, headers=h, body='[]')


SESION = json.dumps({'access_token': 'a.b.c', 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 9999999, 'expires_at': 4102444800, 'user': {'id': UID, 'email': 'prueba@ejemplo.co', 'aud': 'authenticated'}})
# datos inventados: los de ejemplo más seis gastos conocidos
DATOS = """() => { delete S.demo; delete S.cargando; const d = iso(new Date()), c = S.accounts[0].id, g = S.categories.find(x => x.type === 'gasto').id;
  for (let i = 0; i < 6; i++) S.transactions.push({ id:'g' + i, type:'gasto', amount:10000 + i, date:d, ts:100 + i, accountId:c, categoryId:g, note:'Gasto ' + i });
  sortTx(S); save(); render(); }"""
LISTO = "() => session && lastSnap && !syncing && !pulling && !leerPend() && syncState === 'ok'"
# contenido completo, con las llaves en orden, para comparar equipos
ESTADO = "() => { const s = snapshot(S), o = {}; for (const t of TABLAS) o[t] = [...s[t]].map(([k, v]) => k + enOrden(JSON.parse(v))).sort(); return o; }"


class Equipo:
    def __init__(self, nav, nube, puerto, ancho=390, alto=844):
        self.c = nav.new_context(viewport={'width': ancho, 'height': alto}, service_workers='block'); self.errores = []; self.puerto = puerto
        self.c.add_init_script("if (!localStorage.getItem('caudal.auth')) localStorage.setItem('caudal.auth', " + json.dumps(SESION) + ")")
        self.c.route_web_socket(re.compile('supabase'), lambda ws: None); self.c.route('**/*supabase.co/**', nube.atender); self.c.route('**/version.json*', lambda r: r.abort()); self.abrir()

    def abrir(self):
        self.p = self.c.new_page(); self.p.on('pageerror', lambda e: self.errores.append(str(e))); self.p.goto(f'http://127.0.0.1:{self.puerto}/index.html'); self.p.wait_for_function("() => typeof S !== 'undefined' && session")

    def js(self, s, a=None): return self.p.evaluate(s, a)
    def listo(self): self.p.wait_for_function(LISTO, timeout=20000)
    def red(self, si): self.c.set_offline(not si)
    def cambia(self, s): self.js('() => { ' + s + '; sortTx(S); save(); }')
    def traer(self): self.listo(); self.js('() => pull()'); self.listo()
    def mov(self, i): return self.js('i => { const t = S.transactions.find(t => t.id === i); return t ? { amount:t.amount, note:t.note } : null }', i)
    def estado(self): return self.js(ESTADO)
    def av(self): return self.js('() => S.settings.avisos || {}')


QUITA = "S.transactions = S.transactions.filter(t => t.id !== '%s')"
PON = "S.transactions.push({ ...S.transactions.find(t => t.id === 'g0'), id:'%s', amount:%d, note:'Nuevo' })"
EDITA = "S.transactions.find(t => t.id === '%s').%s = %s"
# como guarda la app cada ajuste: copia completa de avisos con su parte cambiada
AV = "{ const c = JSON.parse(JSON.stringify(S.settings.avisos || {})); %s; S.settings.avisos = c; }"


def pareja(nav, puerto):
    """Celular y computador con los mismos datos, ya sincronizados."""
    n = Nube(); a = Equipo(nav, n, puerto); a.p.wait_for_function("() => syncState === 'vacio'"); a.js(DATOS); a.listo(); b = Equipo(nav, n, puerto, 1366, 768); b.listo(); a.traer(); return n, a, b


def cruce(a, b, en_a, en_b):
    """b cambia y sube mientras a, sin internet, hace lo suyo; luego a vuelve y los dos se ponen al día."""
    b.traer(); a.traer(); a.red(False); b.cambia(en_b); b.listo(); a.cambia(en_a); a.red(True); a.js('() => pull()'); a.listo(); b.traer()


def movimientos(nav, puerto):
    print('Movimientos entre dos equipos')
    n, a, b = pareja(nav, puerto)
    ok(a.js('() => S.transactions.length') == len(n.t['transactions']) == b.js('() => S.transactions.length'), 'los dos equipos quedan con lo mismo')
    cruce(a, b, PON % ('n1', 111), QUITA % 'g1')
    ok(not a.mov('g1') and 'g1' not in n.t['transactions'] and a.mov('n1') and b.mov('n1'), 'borrado en uno y otro cambio en el otro: sigue borrado')
    cruce(a, b, PON % ('n2', 222), EDITA % ('g2', 'amount', 4321))
    ok(a.mov('g2')['amount'] == 4321 == n.t['transactions']['g2']['amount'], 'corregido en uno y otro cambio en el otro: queda la corrección', a.mov('g2'))
    cruce(a, b, QUITA % 'g3', EDITA % ('g3', 'amount', 999))
    ok((a.mov('g3') or {}).get('amount') == 999 and 'g3' in n.t['transactions'], 'borrado en uno y corregido en el otro: queda la corrección')
    cruce(a, b, EDITA % ('g4', 'amount', 2), EDITA % ('g4', 'amount', 1))
    ok(a.mov('g4')['amount'] == b.mov('g4')['amount'] == 2, 'el mismo movimiento cambiado en los dos: queda uno solo, igual en ambos')
    a.cambia("S.bills.push({ id:'luz', name:'Luz', categoryId:S.categories[0].id, dueDay:5, lead:2, estimate:1, active:true, every:1, cycles:{ '2026-12':{ status:'paid', amount:5, due:'2026-12-05' } } })"); a.listo(); b.traer()
    cruce(a, b, "S.bills = S.bills.filter(x => x.id !== 'luz')", PON % ('n5', 5))
    ok(not a.js("() => S.bills.some(x => x.id === 'luz')") and 'luz' not in n.t['bills'], 'recibo borrado sin internet: no reaparece')
    # recién creado: la base guarda sus campos en el orden de la app y la nube los devuelve en otro
    a.cambia("S.bills.push({ id:'gas', name:'Gas', categoryId:S.categories[0].id, dueDay:5, lead:2, estimate:1, active:true, every:1, cycles:{ '2026-12':{ status:'paid', amount:5, due:'2026-12-05' } } })"); a.listo()
    a.red(False); a.cambia("S.bills = S.bills.filter(x => x.id !== 'gas')"); a.red(True); a.js('() => pull()'); a.listo()
    ok(not a.js("() => S.bills.some(x => x.id === 'gas')") and 'gas' not in n.t['bills'], 'recibo recién creado y borrado sin internet: no reaparece'); b.traer()
    a.cambia("S.plans.push({ id:'pl', name:'Plan', income:100, start:'2026-01-01', from:null, surplus:null, items:[{ id:'i1', name:'Ocio', amount:50, cls:'ne', cats:[] }] })"); a.listo(); b.traer(); a.traer()
    a.red(False); b.cambia("S.plans.find(x => x.id === 'pl').income = 777"); b.listo(); a.cambia(PON % ('n6', 6)); a.red(True); a.js('() => pull()'); a.listo()
    ok(a.js("() => S.plans.find(x => x.id === 'pl').income") == 777 == n.t['plans']['pl']['income'], 'plan corregido en uno y un gasto en el otro: queda la corrección')
    a.red(False); a.cambia(PON % ('off', 9)); a.p.close(); a.red(True); a.abrir(); a.listo()
    ok(a.mov('off') and 'off' in n.t['transactions'], 'lo anotado sin internet sigue ahí al cerrar y abrir, y sube')
    b.traer(); a.traer(); ok(a.estado() == b.estado(), 'al final los dos equipos tienen exactamente lo mismo')
    n.subidas.clear(); a.traer(); b.traer(); a.p.reload(); a.p.wait_for_function("() => typeof S !== 'undefined' && session"); a.listo()
    ok(not n.subidas, 'abrir y traer sin cambios no escribe nada en la nube', n.subidas[:3])
    ok(not a.errores + b.errores, 'sin errores', a.errores + b.errores)


def ajustes(nav, puerto):
    print('Ajustes entre dos equipos')
    n, a, b = pareja(nav, puerto)
    a.cambia(AV % "c.tipos = { diario:{ on:true, hora:'20:00' } }; c.semana = { on:true, valor:100 }" + "; S.settings.cierres = { '2026-11-26':{ cerrado:'2026-11-27' } }; S.settings.pin = { salt:'s1', hash:'h1' }"); a.listo(); b.traer()
    cruce(a, b, PON % ('m1', 1) + "; S.lastAccount = S.accounts[1].id", "S.settings.name = 'Otro nombre'; " + AV % "c.semana.valor = 200")
    ok(a.av()['semana']['valor'] == 200 == n.ajustes()['avisos']['semana']['valor'] and n.ajustes()['name'] == 'Otro nombre', 'un gasto sin internet no pisa los ajustes que cambió el otro equipo', n.ajustes())
    ok(n.ajustes()['last_account'] == a.js('() => S.accounts[1].id') and a.mov('m1'), 'y lo propio de ese equipo también queda')
    cruce(a, b, AV % "c.rinde = { tasa:10, meses:{} }", AV % "c.recap = { grupos:['Casa'] }")
    ok(a.av().get('rinde') == {'tasa': 10, 'meses': {}} and a.av().get('recap') == {'grupos': ['Casa']} and a.av() == b.av(), 'rendimientos en uno y recap en el otro: quedan los dos', (a.av(), b.av()))
    cruce(a, b, AV % "c.rinde.meses['2026-12'] = { x:1 }", AV % "c.rinde.tasa = 9")
    ok(a.av()['rinde'] == {'tasa': 9, 'meses': {'2026-12': {'x': 1}}} == b.av()['rinde'], 'dentro del mismo ajuste, cada dato por su lado', a.av()['rinde'])
    cruce(a, b, "S.settings.cierres['2026-12-18'] = { sueldo:true }", "S.settings.cierres['2026-11-26'].omitido = true")
    c = a.js('() => S.settings.cierres'); ok(c == {'2026-11-26': {'cerrado': '2026-11-27', 'omitido': True}, '2026-12-18': {'sueldo': True}} == n.ajustes()['cierres'], 'cierres de periodos distintos: quedan los dos', c)
    cruce(a, b, AV % "delete c.recap", PON % ('m2', 2))
    ok('recap' not in a.av() and 'recap' not in b.av() and 'recap' not in n.ajustes()['avisos'], 'un ajuste quitado en uno no reaparece')
    cruce(a, b, AV % "c.semana.valor = 1", AV % "c.semana.valor = 2")
    ok(a.av()['semana']['valor'] == 1 == b.av()['semana']['valor'], 'el mismo dato cambiado en los dos: queda uno solo, igual en ambos')
    cruce(a, b, "S.settings.pin = { salt:'s2', hash:'h2' }", "S.settings.pin = { salt:'s3', hash:'h3' }")
    ok(a.js('() => S.settings.pin') == {'salt': 's2', 'hash': 'h2'} == n.ajustes()['pin'], 'la clave nunca se mezcla por partes', n.ajustes()['pin'])
    # con conexión: el celular sube sin haber visto todavía lo que acaba de cambiar el computador
    b.traer(); a.traer(); b.cambia("S.settings.name = 'Con red'"); b.listo(); a.cambia("S.lastAccount = S.accounts[0].id; " + PON % ('m3', 3)); a.listo()
    ok(n.ajustes()['name'] == 'Con red', 'con red, subir la última cuenta usada no devuelve otro ajuste al valor viejo', n.ajustes()['name'])
    a.traer(); b.traer(); ok(a.estado() == b.estado() and a.js('() => S.settings.name') == 'Con red', 'al final los dos equipos tienen los mismos ajustes')
    a.js('() => pull()'); b.traer(); a.traer(); b.cambia(AV % "c.de_b = 1"); b.listo(); a.cambia(AV % "c.de_a = 1"); a.listo(); b.traer()
    ok(a.av().get('de_b') == a.av().get('de_a') == b.av().get('de_a') == b.av().get('de_b') == 1, 'con red, los dos cambian avisos casi a la vez: queda todo', (a.av(), b.av()))
    m = "S.settings.metas = (S.settings.metas || []).concat({ id:'%s', name:'%s' })"
    a.cambia(m % ('x', 'Viaje')); a.listo(); cruce(a, b, m % ('y', 'Moto'), m % ('z', 'Curso')); x = [[q['id'] for q in e.js('() => S.settings.metas')] for e in (a, b)]
    ok(x == [['x', 'y', 'z']] * 2, 'una meta nueva en cada equipo: quedan las dos', x)
    # base guardada por la versión anterior, sin los ajustes: no se pierde lo que falta por subir
    a.js("() => { delete baseMem.aj; baseEscribir(); }"); a.red(False); a.cambia("S.settings.name = 'Mío'"); a.red(True); a.js('() => pull()'); a.listo()
    ok(n.ajustes()['name'] == 'Mío', 'al pasar de la versión anterior, lo que falta por subir se conserva')
    ok(not a.errores + b.errores, 'sin errores', a.errores + b.errores)


def azar(nav, puerto, veces=int(os.environ.get('HISTORIAS', 4)), pasos=14):
    print('Historias al azar')
    n, a, b = pareja(nav, puerto); r = random.Random(7)
    for v in range(veces):
        nuevos, puesto = set(), {}
        for i in range(pasos):
            e, yo = r.choice([(a, 'a'), (b, 'b')]); e.red(r.random() < .5); x = f'z{v}{i}'
            if r.random() < .5: e.cambia(PON % (x, i + 1)); nuevos.add(x)
            else: e.cambia(AV % f"c['{yo}{i}'] = {i}"); puesto[f'{yo}{i}'] = i
            if r.random() < .4: e.p.wait_for_timeout(350)
        for e in (a, b): e.red(True); e.js('() => pull()'); e.listo()
        a.traer(); b.traer(); a.traer()
        faltan = [x for x in nuevos if not a.mov(x) or not b.mov(x)] + [k for k, y in puesto.items() if a.av().get(k) != y or b.av().get(k) != y]
        ok(not faltan and a.estado() == b.estado(), f'historia {v + 1}: nada se pierde y los dos quedan iguales', faltan)
    ok(not a.errores + b.errores, 'sin errores', a.errores + b.errores)


def clave(nav, puerto):
    print('Apertura con la clave activa')
    n = Nube(); e = Equipo(nav, n, puerto); e.p.wait_for_function("() => syncState === 'vacio'"); e.js(DATOS); e.listo()
    e.js("async () => { S.settings.pin = await pinCrear('1234'); save(); }"); e.listo(); e.js("() => lsSet('pinuso', '')"); e.p.close(); e.abrir(); e.p.wait_for_timeout(600)
    ok(e.js('() => !PIN.abierto && !!PIN.modo'), 'al abrir pide la clave'); ok(e.js("async () => await pinValida('1234') && !(await pinValida('9999'))"), 'la clave sigue sirviendo después de ir y volver de la nube')
    e.js("async () => { for (const k of '1234') await pinTecla(k); }"); e.p.wait_for_timeout(600); e.listo(); ok(e.js('() => PIN.abierto') and not e.errores, 'con la clave correcta entra', e.errores)


def intereses(nav, puerto):
    print('Intereses del mes')
    n = Nube(); e = Equipo(nav, n, puerto); e.p.wait_for_function("() => syncState === 'vacio'"); e.js(DATOS); e.listo()
    ok(e.js('() => [977.82, 33792.66, 96063.79].map(v => Math.round(v * intNeto()))') == [909, 31418, 89312], 'abono menos retención y su 4x1000')
    e.js("() => { S.settings.rate = 10; S.accounts.push({ id:'bol', name:'Bolsillo', group:'Ahorro', order:50 }); S.transactions = S.transactions.filter(t => t.accountId !== 'bol'); S.transactions.push({ id:'sal', type:'ajuste', amount:1e7, date:'2020-01-01', ts:1, accountId:'bol', note:'' }); sortTx(S); intCatCrear(); save(); }"); e.listo()
    ok(e.js('() => intFactor().g === intNeto()'), 'sin meses comparados usa la regla del banco, no el abono completo')
    b = e.js("() => intBruto(...intLapso(intYm())).bol"); ok(abs(e.js('() => intEstimados().bol') - b * (1 - .07 * 1.004)) <= 1, 'lo estimado ya va sin la retención')
    pon = "([q]) => { intPon(r => { r.meses[intYm()] = { e:'ok', x:{}, b:{ bol:100000 }, r:{ bol:q } }; }); return intFactor().g }"
    ok(e.js(pon, [94400]) == e.js('() => intNeto()'), 'una diferencia pequeña por el día del movimiento no cambia la regla'); ok(e.js(pon, [85000]) == .85, 'si el banco paga claramente otra cosa, sí aprende')
    e.js("() => { intPon(r => { r.meses = {}; }); intOpen(); }"); x = e.p.locator('#sheet').inner_text(); ok('abono de' in x and 'retención' in x and not e.errores, 'la hoja muestra el abono y lo que queda', (x[:200], e.errores))


def cuatropormil(nav, puerto):
    print('4x1000')
    n, a, b = pareja(nav, puerto)
    a.cambia("S.accounts.push({ id:'l1', name:'(Uno) Lulo Bank', group:'Bancos', order:70 }, { id:'l2', name:'(Dos) Lulo Bank', group:'Bancos', order:71 }, { id:'ef', name:'Billetera', group:'Efectivo', order:72 }, { id:'tcx', name:'TC prueba', group:'Tarjetas', order:73, card:{ pocket:'l1' } }, { id:'pc', name:'Por cobrar', group:'Deudas', order:74, debt:'cobrar' })"); a.listo()
    mov = "S.transactions.push({ id:'%s', type:'%s', amount:%d, date:iso(new Date()), ts:Date.now(), accountId:'%s', toAccountId:%s, categoryId:%s, note:'%s' })"
    G = "S.categories.find(x => x.type === 'gasto').id"; lee = "() => Object.fromEntries(S.transactions.filter(t => t.src === 'gmf').map(t => [t.auto, t.amount]))"
    a.cambia(mov % ('antes', 'gasto', 50000, 'l1', 'null', G, 'Antes')); ok(a.js(lee) == {}, 'apagado no anota nada')
    a.p.wait_for_timeout(20); a.cambia("gmfPon(c => { c.on = true; c.ts = Date.now(); })"); ok(a.js(lee) == {}, 'al encenderlo no toca lo anterior')
    a.p.wait_for_timeout(20); a.cambia('; '.join([mov % ('m1', 'gasto', 49000, 'l1', 'null', G, 'Internet'), mov % ('m2', 'transferencia', 1000000, 'l1', "'ef'", 'null', ''), mov % ('m3', 'transferencia', 5000000, 'l1', "'l2'", 'null', ''),
        mov % ('m4', 'gasto', 80000, 'tcx', 'null', G, 'Con tarjeta'), mov % ('m5', 'transferencia', 1387558, 'l2', "'tcx'", 'null', 'Pago tarjeta'), mov % ('m6', 'gasto', 9000, 'ef', 'null', G, 'Efectivo'), mov % ('m7', 'ingreso', 70000, 'l1', 'null', 'null', 'Llegó')]))
    ok(a.js(lee) == {'m1': 196, 'm2': 4000, 'm5': 5550}, 'cobra pagos, retiros y pago de tarjeta; no entre bolsillos, con tarjeta, en efectivo ni ingresos', a.js(lee))
    a.cambia("for (const [i, m, s] of [['d1', 60000, null], ['d2', 15500, null], ['d3', 40000, 'ajena']]) S.transactions.push({ id:i, type:s ? 'transferencia' : 'gasto', amount:m, date:iso(new Date()), ts:Date.now(), accountId:'l1', ...(s ? { toAccountId:'pc', src:s } : { categoryId:" + G + " }), grp:'gg', note:'Almuerzo' })")
    ok(a.js(lee).get('d1') == 462 and 'd2' not in a.js(lee) and 'd3' not in a.js(lee), 'gasto dividido y compartido: un solo cobro por el total', a.js(lee))
    a.listo(); b.traer(); ok(b.js(lee) == a.js(lee) and a.estado() == b.estado(), 'llega igual al otro equipo')
    cruce(a, b, EDITA % ('m1', 'amount', 100000), "S.transactions = S.transactions.filter(t => t.id !== 'm2')")
    a.traer(); b.cambia('0'); b.listo(); a.traer(); x = a.js(lee)
    ok(x == b.js(lee) and x.get('m1') == 400 and 'm2' not in x and len([1 for f in n.t['transactions'].values() if f.get('src') == 'gmf']) == len(x), 'si cambia o se borra el movimiento, su cobro lo sigue, sin duplicarse', x)
    # por la hoja de registro
    a.js("() => { txForm(S.transactions.find(t => t.id === 'm1')); }"); ok('4x1000: $\u00a0400' in a.p.locator('#f-gmf').inner_text(), 'la hoja muestra cuánto es', a.p.locator('#f-gmf').inner_text())
    a.js("() => { document.querySelector('[data-gmfno]').click(); submitForm(); }"); ok('m1' not in a.js(lee), 'Quitar lo saca de ese movimiento')
    a.js("() => { txForm(S.transactions.find(t => t.id === 'm1')); document.querySelector('[data-gmfno]').click(); submitForm(); }"); ok(a.js(lee).get('m1') == 400, 'y Ponerlo lo regresa')
    a.js("() => movVer(S.transactions.find(t => t.src === 'gmf' && t.auto === 'm1'))"); ok('Cambiar o quitar' in a.p.locator('#sheet').inner_text(), 'su detalle lleva al movimiento que lo causó'); a.js('() => closeSheet()')
    a.cambia("gmfPon(c => { c.on = false; })"); a.cambia("S.transactions = S.transactions.filter(t => t.id !== 'm5')"); ok(a.js(lee).get('m1') == 400 and 'm5' not in a.js(lee), 'apagado conserva lo ya cobrado')
    a.listo(); b.traer(); ok(a.estado() == b.estado() and not a.errores + b.errores, 'los dos equipos quedan iguales, sin errores', a.errores + b.errores)


def configurar(nav, puerto):
    """Lo que se configura sin ayuda y el trabajo sin IA (2 ene 2027)."""
    print('Configurar sin ayuda y sin IA')
    n, a, b = pareja(nav, puerto)
    a.js("() => avGuardar(c => { c.sinIA = true; })"); a.listo(); b.traer()
    ok(not a.js('() => aiOn()') and not b.js('() => aiOn()'), 'apagar la IA vale en los dos equipos')
    a.js("() => { S.plans = [{ id:'p', name:'Plan', income:900000, start:'2026-01-01', from:S.accounts[0].id, surplus:null, items:[] }]; save(); }")
    m = a.js('() => alcanzaDatos().margen'); a.js("() => accEditSheet(null)"); a.p.fill('#ae-name', '(Viaje) Banco'); a.p.fill('#ae-bal', '900000'); a.p.click('[data-aeuso=ahorro]'); a.p.click('[data-aego]'); a.listo()
    ok(a.js('() => alcanzaDatos().margen') == m and any(x['grp'] == 'Ahorro' and 'Viaje' in x['name'] for x in n.t['accounts'].values()), 'un bolsillo marcado como ahorro no es plata para gastar')
    a.js("() => { S.accounts[0].group = 'Dinero en efectivo'; accEditSheet(S.accounts[0].id); }"); a.p.fill('#ae-name', 'Billetera'); a.p.click('[data-aego]')
    ok(a.js('() => S.accounts[0].group') == 'Dinero en efectivo', 'editar una cuenta conserva el grupo que traía')
    a.js("() => { accEditSheet(null); }"); a.p.click('[data-aetipo="1"]'); a.p.fill('#ae-name', 'Tarjeta'); a.p.locator('#sheet [data-aepk]').nth(1).click(); a.p.fill('#ae-bal', '150000'); a.p.click('[data-aego]'); a.listo()
    ok(a.js("() => balances()[S.accounts.find(x => x.name === 'Tarjeta').id]") == -150000, 'se puede crear una tarjeta con su deuda')
    s = a.js('() => period(0).s'); a.js('() => catForm(salaryCat())'); a.p.fill('#c-name', 'Mi pago'); a.p.click('#catf [type=submit]'); a.listo(); b.traer()
    ok(a.js('() => period(0).s') == s and b.js('() => salaryCat().name') == 'Mi pago', 'la categoría del sueldo se puede renombrar')
    a.js('() => cierreRun()'); ok('Cómo te fue' in a.p.inner_text('#sheet'), 'el cierre sale sin IA')
    ok(a.js("() => ['Gana hasta $50.000. Aplican TyC', 'Tu compra por $45.900 en D1 fue rechazada', 'Tu código de seguridad es 123456'].every(n => !parseInboxSrc({ kind:'sms', n }).length)"), 'promociones, rechazos y códigos no son gastos')
    ok(a.js("() => localParse('almuerzo 25 mil taxi 12 mil').length") == 2, 'dos gastos dictados sin coma quedan separados')
    ok(not a.errores and not b.errores, 'sin errores', a.errores + b.errores)


def pantallas(nav, puerto):
    print('Pantallas')
    for ancho, alto in ((390, 844), (1366, 768)):
        n = Nube(); e = Equipo(nav, n, puerto, ancho, alto); e.p.wait_for_function("() => syncState === 'vacio'"); e.js(DATOS); e.listo(); malas = []
        vistas = e.js("() => [...new Set([...document.querySelectorAll('[data-v]')].map(x => x.dataset.v))]")
        for v in vistas:
            e.js("v => { const b = document.querySelector('[data-v=\"' + v + '\"]'); if (b) b.click(); }", v); e.p.wait_for_timeout(250)
            if len(e.js("() => document.querySelector('#main').innerText.trim()")) < 20: malas.append(v)
            e.js("() => closeSheet()")
        ok(len(vistas) >= 5 and not malas and not e.errores, f'las secciones abren a {ancho} px', (vistas, malas, e.errores))


def main():
    puerto = servir()
    with sync_playwright() as pw:
        for f in (movimientos, ajustes, azar, clave, intereses, cuatropormil, configurar, pantallas):
            if len(sys.argv) > 1 and f.__name__ not in sys.argv[1:]: continue
            nav = pw.chromium.launch()
            try: f(nav, puerto)
            except Exception as e: ok(False, f.__name__ + ' se interrumpió', e)
            nav.close()
    print(f'\n{hechas[0] - len(fallas)} de {hechas[0]} bien' + (' · fallas: ' + '; '.join(fallas) if fallas else ''))
    sys.exit(1 if fallas else 0)


if __name__ == '__main__': main()
