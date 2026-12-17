// Ejecutar: node --experimental-strip-types scripts/test_pagos2026.mjs
import { leerImporte, resolverEdicion, totalesPorCorregir, importeVisible, normalizarFila, textoPegado, mesDeColumna, MESES_PAGO } from '../utils/pagos2026.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK   ' : 'FALLA'} ${nombre}${bien ? '' : `\n      salió ${JSON.stringify(real)}\n      esperaba ${JSON.stringify(esperado)}`}`);
};
const cambios = (...a) => { const e = resolverEdicion(...a); return e.tipo === 'guardar' ? e.cambios : e.tipo; };

// Importes
ok('pesos con comas', ['$1,234.56', ' 1234.5 ', '$ 12,424,719.58', '-500', '-$1,000', '.5', '0.00'].map(leerImporte), [1234.56, 1234.5, 12424719.58, -500, -1000, 0.5, 0]);
ok('vacíos', ['', '  ', null, undefined, '\u00A0'].map(leerImporte), [null, null, null, null, null]);
ok('lo dudoso se rechaza, no se adivina', ['1.234,56', '1234,56', '12,34,567', '100 200', '100+200', 'abc', '-', '$', '1.2.3'].map((v) => leerImporte(v) === undefined), Array(9).fill(true));

// Desglose y total en un solo guardado
const f = { id: 7, 'Ene.': 100, 'Ene. Preventivos': 100, 'Ene. Correctivos': null, 'Ene. Nota de Crédito': null, 'Feb.': 500, 'Feb. Preventivos': null, 'Sept.': null, 'Sep. Preventivos': null };
ok('correctivos lleva también el total', cambios(f, 'Ene. Correctivos', '50.25', 'importe'), { 'Ene. Correctivos': 50.25, 'Ene.': 150.25 });
ok('la nota de crédito resta', cambios(f, 'Ene. Nota de Crédito', '30', 'importe'), { 'Ene. Nota de Crédito': 30, 'Ene.': 70 });
ok('centavos sin ruido', cambios({ 'Ene.': 0, 'Ene. Preventivos': 0.1 }, 'Ene. Correctivos', '0.2', 'importe'), { 'Ene. Correctivos': 0.2, 'Ene.': 0.3 });
ok('septiembre: Sep. … suma en Sept.', cambios(f, 'Sep. Preventivos', '10', 'importe'), { 'Sep. Preventivos': 10, 'Sept.': 10 });
ok('quitar lo último deja el mes en cero', cambios(f, 'Ene. Preventivos', '', 'importe'), { 'Ene. Preventivos': null, 'Ene.': 0 });
ok('escribir 0 en un desglose vacío no borra el importe directo', cambios(f, 'Feb. Preventivos', '0', 'importe'), { 'Feb. Preventivos': 0 });
ok('nota sobre importe directo se rechaza', cambios(f, 'Feb. Nota de Crédito', '10', 'importe'), 'rechazo');

// Total del mes
ok('importe directo', cambios(f, 'Feb.', '600', 'importe'), { 'Feb.': 600 });
ok('total distinto del desglose se rechaza', cambios(f, 'Ene.', '999', 'importe'), 'rechazo');
ok('borrar un mes con desglose pregunta', [resolverEdicion(f, 'Ene.', '', 'importe').pregunta?.startsWith('Enero tiene desglose'), cambios(f, 'Ene.', '', 'importe')], [true, { 'Ene.': 0, 'Ene. Preventivos': null }]);
ok('borrar un mes sin desglose no pregunta', [resolverEdicion(f, 'Feb.', '', 'importe').pregunta, cambios(f, 'Feb.', '', 'importe')], [undefined, { 'Feb.': 0 }]);
ok('mismo importe: no guarda', cambios(f, 'Feb.', '500.00', 'importe'), 'nada');
ok('importe ilegible', cambios(f, 'Feb.', '5OO', 'importe'), 'rechazo');

// Texto: antes se convertía en fecha o en número
for (const t of ['Factura A-123', 'Nota de crédito NC-5', '-500', '0012', '2026/05', 'Pagado 12:30'])
  ok(`observación intacta: ${t}`, cambios({}, 'Observación de pago Enero', t, 'texto'), { 'Observación de pago Enero': t });
ok('observación vacía', cambios({ o: 'x' }, 'o', ' ', 'texto'), { o: null });
ok('sí/no', [cambios({ c: null }, 'c', true, 'si_no'), cambios({ c: true }, 'c', true, 'si_no')], [{ c: true }, 'nada']);

// Recalcular
const corr = (x) => totalesPorCorregir(x).map((c) => [c.mes.total, c.antes, c.despues]);
ok('importes sin desglose NO se ponen en cero', corr({ 'Feb.': 500, 'Feb. Preventivos': null, 'Mar.': 80 }), []);
ok('corrige sólo lo que no cuadra', corr({ 'Ene.': 0, 'Ene. Preventivos': 100, 'Ene. Correctivos': 20, 'Feb.': 10, 'Feb. Preventivos': 10 }), [['Ene.', 0, 120]]);
ok('nota sola no borra el importe', corr({ 'Ene.': 500, 'Ene. Nota de Crédito': 10 }), []);
ok('septiembre', corr({ 'Sept.': null, 'Sep. Correctivos': 33 }), [['Sept.', 0, 33]]);

// En pantalla
ok('mes vacío enseña su desglose', importeVisible({ 'Ene.': null, 'Ene. Preventivos': 9 }, 'Ene.'), 9);
ok('septiembre vacío ya no toma enero', importeVisible({ 'Sept.': null, 'Ene. Preventivos': 9 }, 'Sept.'), null);
ok('texto con $', normalizarFila({ 'Ene.': '$891,784.84', o: '$500 pendiente', p: 'Se pagó $500' }), { 'Ene.': 891784.84, o: '$500 pendiente', p: 'Se pagó $500' });
ok('pegado de Excel', [textoPegado('1,234.50\r\n'), textoPegado('100\t200'), leerImporte(textoPegado('100\t200')) === undefined], ['1,234.50', '100 200', true]);
ok('doce meses', [MESES_PAGO.length, mesDeColumna('Complemento de Pago  Enero\nSI/NO')], [12, null]);

console.log(fallos ? `\n${fallos} FALLAS` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
