// Memoria del lector (supabase/functions/atajo/memoria.ts), con datos inventados. Correr: node --experimental-strip-types pruebas/memoria.test.mjs
import assert from 'node:assert/strict';
import { clave, cuentaDe, delComercio, destinoRetiro, elige, recuerdos, tipoReal } from '../supabase/functions/atajo/memoria.ts';
const mov = (id, date, amount, note, category_id, x = {}) => ({ id, date, type:'gasto', amount, note, category_id, account_id:'mes', to_account_id:null, fund:null, src:'banco', grp:null, ...x });
const cuentas = [{ id:'mes', name:'(Mes) Banco', grp:'Banco', hidden:false, card:null, debt:null }, { id:'casa', name:'(Casa) Banco', grp:'Banco', hidden:false, card:null, debt:null }, { id:'tc', name:'Tarjeta', grp:'Banco', hidden:false, card:{ pocket:'mes' }, debt:null }, { id:'ef', name:'Billetera', grp:'Efectivo', hidden:false, card:null, debt:null }];
const hoy = '2026-06-30';
let n = 0; const ok = (t, f) => { f(); n++; console.log('ok', t); };
ok('la clave quita lo que cambia entre mensajes', () => assert.equal(clave('Bre-B a TIENDA LUNA SAS 0123'), 'tienda luna'));
ok('reconoce el comercio aunque él haya cambiado la nota', () => {
  const M = recuerdos([mov('1', '2026-06-01', 20000, 'Almuerzo', 'comida'), mov('2', '2026-06-10', 22000, 'Almuerzo Ana', 'comida')], [{ date:'2026-06-01', comercio:'RESTAURANTE SOL', amount:20000, type:'gasto' }, { date:'2026-06-10', comercio:'RESTAURANTE SOL', amount:22000, type:'gasto' }]);
  assert.deepEqual(elige(delComercio(M, 'Restaurante Sol'), 'cat', 21000, hoy), { v:'comida', seguro:true }); });
ok('dos compras iguales el mismo día no se mezclan', () => {
  const M = recuerdos([mov('1', '2026-06-01', 5000, 'a', 'x'), mov('2', '2026-06-01', 5000, 'b', 'y')], [{ date:'2026-06-01', comercio:'Uno Uno', amount:5000, type:'gasto' }, { date:'2026-06-01', comercio:'Dos Dos', amount:5000, type:'gasto' }]);
  assert.equal(M.filter(r => r.leido).length, 2); });
ok('el valor distingue dos recibos del mismo recaudador', () => {
  const M = recuerdos([mov('1', '2026-05-05', 140000, 'Recaudo Uno', 'luz'), mov('2', '2026-05-06', 28000, 'Recaudo Uno', 'gas'), mov('3', '2026-06-05', 138000, 'Recaudo Uno', 'luz'), mov('4', '2026-06-06', 27000, 'Recaudo Uno', 'gas')], []);
  assert.equal(elige(delComercio(M, 'RECAUDO UNO'), 'cat', 141000, hoy).v, 'luz'); assert.equal(elige(delComercio(M, 'RECAUDO UNO'), 'cat', 27500, hoy).v, 'gas'); });
ok('una sola vez no basta para estar seguro', () => assert.equal(elige(delComercio(recuerdos([mov('1', '2026-06-01', 9000, 'Kiosco Mar', 'x')], []), 'Kiosco Mar'), 'cat', 9000, hoy).seguro, false));
ok('lo que registra la app sola no enseña', () => assert.equal(recuerdos([mov('1', '2026-06-01', 9, 'Cuatro por mil', 'x', { src:'gmf' })], []).length, 0));
const c = (ia, texto, rs = [], kind = 'sms', type = 'gasto') => cuentaDe({ type, ia, texto, kind }, rs, 10000, hoy, cuentas, 'mes', 'ef');
ok('compra con tarjeta de crédito: la tarjeta', () => assert.equal(c('tc', 'compra con tu tarjeta de credito'), 'tc'));
ok('sin decir la cuenta: la del plan; dictado: la que usa al dictar', () => { assert.equal(c(null, 'pagaste en x'), 'mes'); assert.equal(c('casa', 'pagaste en x'), 'mes'); assert.equal(c(null, 'bus 3 mil', [], 'texto'), 'ef'); });
ok('si el texto nombra el bolsillo, manda', () => assert.equal(c('casa', 'pagaste desde tu bolsillo Casa'), 'casa'));
ok('la costumbre clara gana a la del plan', () => { const rs = recuerdos([mov('1', '2026-06-01', 10000, 'Plomeria Rio', 'x', { account_id:'casa' }), mov('2', '2026-06-08', 10000, 'Plomeria Rio', 'x', { account_id:'casa' })], []); assert.equal(c(null, 'pagaste', rs), 'casa'); });
ok('un retiro va al efectivo', () => assert.equal(destinoRetiro([], cuentas), 'ef'));
const t = (texto, to = null, kind = 'sms', from = 'mes') => tipoReal({ type:'transferencia', accountId:from, toAccountId:to }, texto, kind, cuentas);
ok('plata a una persona: gasto', () => { assert.equal(t('Enviaste $50.000 a ANA LUNA con Bre-B'), 'gasto'); assert.equal(t('Transferencia exitosa a ANA LUNA por $50.000', 'ef'), 'gasto'); assert.equal(t('le transferi 30 mil a Ana para el agua', null, 'texto'), 'gasto'); });
ok('plata de una persona: ingreso', () => { assert.equal(t('Recibiste $23.000 de ANA LUNA'), 'ingreso'); assert.equal(t('Ana me paso 20 mil', null, 'texto'), 'ingreso'); });
ok('entre cuentas propias, retiro y pago de la tarjeta: transferencia', () => { assert.equal(t('pasa 20 mil a casa', 'casa', 'texto'), 'transferencia'); assert.equal(t('Retiro en cajero por $300.000', 'ef'), 'transferencia'); assert.equal(t('Pago de tu tarjeta de credito por $90.000', 'tc'), 'transferencia'); assert.equal(t('Moviste $10.000 a tu bolsillo Casa', 'casa'), 'transferencia'); });
console.log(n + ' pruebas bien');
