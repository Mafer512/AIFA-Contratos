// Ejecutar con:  node --experimental-strip-types scripts/test_pagos2027.mjs
//
// Pagos 2027: que las cuentas den lo mismo que la hoja del área (los tres
// renglones de ejemplo GPYC-001 a 003), que el reparto cuadre al centavo y
// que la revisión avise de lo que no cuadra.
import {
  MESES, aNumero, centavos, mesesDe, pagadoMes, remanenteMes, resumenPagos, montoContrato, mesesVigencia,
  repartir, revisarPagos, mesesCambiados, formatoPct,
} from '../utils/pagos2027.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(66)} ${bien ? JSON.stringify(real) : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};

// Desde el 29/12/2026 el saldo, el avance y el remanente descuentan las deductivas (la hoja no lo hacía).
console.log('=== Los tres renglones de la hoja ===');
// Enero: programado | preventivos | correctivos detectados | correctivos | deductivas
const hoja = [
  { gpyc: 'GPYC-001', maximo: 120, enero: [7, 5, 2, 2, 5], pagado: 4, remanente: -2, total: 4, saldo: 111, avance: '8%' },
  { gpyc: 'GPYC-002', maximo: 100, enero: [12, 5, 5, 2, 0], pagado: 12, remanente: 0, total: 12, saldo: 88, avance: '12%' },
  { gpyc: 'GPYC-003', maximo: 120, enero: [12, 6, 2, 0, 1], pagado: 7, remanente: 4, total: 7, saldo: 112, avance: '7%' },
];
hoja.forEach((h, i) => {
  const [programado, preventivos, correctivos_detectados, correctivos, deductivas] = h.enero;
  const meses = mesesDe(i + 1, [{ servicio_id: i + 1, mes: 1, programado, preventivos, correctivos_detectados, correctivos, deductivas }]);
  const r = resumenPagos(meses, h.maximo);
  ok(`${h.gpyc}: pagado de enero, remanente, total, saldo y avance`,
    [pagadoMes(meses[0]), remanenteMes(meses[0]), r.pagado, r.saldo, formatoPct(r.avance), r.remanente],
    [h.pagado, h.remanente, h.total, h.saldo, h.avance, h.remanente]);
});

console.log('\n=== Números ===');
ok('lee "$1,250.50"', aNumero('$1,250.50'), 1250.5);
ok('vacío es null', [aNumero(''), aNumero(null), aNumero('abc')], [null, null, null]);
ok('centavos sin error de coma flotante', centavos(0.1 + 0.2), 0.3);
ok('los 12 meses, con ceros donde no hay', mesesDe(9, []).map((m) => m.mes), MESES.map((_, i) => i + 1));
ok('los números de la base llegan como texto', mesesDe(9, [{ servicio_id: 9, mes: 3, programado: '1500.25', preventivos: '1000', correctivos_detectados: null, correctivos: 0, deductivas: '0' }])[2].programado, 1500.25);

console.log('\n=== Monto del contrato ===');
ok('abierto: el máximo', montoContrato(120, { tipo_contrato: 'Abierto', monto_adjudicado: 90 }), 120);
ok('cerrado: el adjudicado', montoContrato(120, { tipo_contrato: 'Cerrado', monto_adjudicado: 90 }), 90);
ok('sin tipo: el máximo, o el adjudicado si no hay', [montoContrato(120, null), montoContrato(null, { tipo_contrato: null, monto_adjudicado: 90 })], [120, 90]);
ok('sin monto: sin saldo ni avance', [resumenPagos(mesesDe(1, []), null).saldo, resumenPagos(mesesDe(1, []), null).avance], [null, null]);

console.log('\n=== Vigencia y reparto ===');
const d = (s) => new Date(`${s}T12:00:00`);
ok('vigencia todo el año', mesesVigencia(d('2027-01-01'), d('2027-12-31')).length, 12);
ok('vigencia de marzo a agosto', mesesVigencia(d('2027-03-15'), d('2027-08-31')), [3, 4, 5, 6, 7, 8]);
ok('empezó antes y sigue después', mesesVigencia(d('2026-06-01'), d('2028-05-31')).length, 12);
ok('sin fechas: todos los meses', mesesVigencia(null, null).length, 12);
ok('vigencia que no toca 2027', mesesVigencia(d('2028-01-01'), d('2028-12-31')), []);
const rep = repartir(1000, [1, 2, 3]);
ok('reparte en partes iguales y cuadra al centavo', [rep[1], rep[2], rep[3], centavos(rep[1] + rep[2] + rep[3])], [333.33, 333.33, 333.34, 1000]);
ok('sin meses o sin monto: nada', [repartir(1000, []), repartir(0, [1, 2])], [{}, {}]);

console.log('\n=== Revisión ===');
const vig = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const conMes = (mes, v) => mesesDe(1, [{ servicio_id: 1, mes, programado: 0, preventivos: 0, correctivos_detectados: 0, correctivos: 0, deductivas: 0, ...v }]);
const sinNada = { tipo_contrato: null, monto_minimo: null, maximo: null };
ok('todo bien: sin avisos', revisarPagos(conMes(1, { programado: 10, preventivos: 10 }), 100, vig, sinNada), []);
ok('deductivas mayores que lo pagado → error', revisarPagos(conMes(2, { preventivos: 5, deductivas: 8 }), 100, vig, sinNada).map((a) => [a.nivel, a.mes]), [['error', 2]]);
ok('negativos → error', revisarPagos(conMes(2, { programado: -1 }), 100, vig, sinNada)[0].nivel, 'error');
ok('pago fuera de la vigencia → aviso', revisarPagos(conMes(12, { preventivos: 5 }), 100, [3, 4, 5], sinNada).map((a) => [a.nivel, a.mes]), [['aviso', 12]]);
ok('programado de más → aviso', revisarPagos(conMes(1, { programado: 150 }), 100, vig, sinNada).map((a) => a.texto), ['Lo programado en el año supera el monto del contrato.']);
ok('mínimo mayor que máximo → error', revisarPagos(mesesDe(1, []), 100, vig, { tipo_contrato: 'Abierto', monto_minimo: 200, maximo: 100 })[0].nivel, 'error');

console.log('\n=== Sólo se guarda lo que cambió ===');
const antes = mesesDe(1, [{ servicio_id: 1, mes: 1, programado: 7, preventivos: 5, correctivos_detectados: 2, correctivos: 2, deductivas: 5 }]);
const ahora = antes.map((m) => (m.mes === 3 ? { ...m, programado: 10 } : { ...m }));
ok('sólo marzo', mesesCambiados(antes, ahora).map((m) => m.mes), [3]);
ok('sin cambios: nada', mesesCambiados(antes, antes.map((m) => ({ ...m }))).length, 0);

console.log(fallos ? `\n${fallos} prueba(s) FALLARON` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
