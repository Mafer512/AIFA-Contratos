// Ejecutar con:  node --experimental-strip-types scripts/test_contratos_extra.mjs
//
// Servicios de 2027 con más de un contrato: que los totales sumen todos, que
// sólo se guarde lo que cambió y que no se cuelen contratos vacíos o repetidos.
import {
  limpiarContratoExtra, contratosExtraDe, tituloContrato, borradorDe, borradorNuevo, cambiosContratos, cambiosPagosExtra,
  sinCambiosContratos, validarContratos, mesesDeExtra, tienePagos, pagadoDe, sumarContratos, resumenServicio, terminoConExtras,
} from '../utils/contratosExtra.ts';
import { mesesDe, resumenPagos, montoContrato, pagadoMes } from '../utils/pagos2027.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(70)} ${bien ? JSON.stringify(real).slice(0, 110) : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
const fila = (o) => limpiarContratoExtra({
  id: A, servicio_id: 1, orden: 1, proveedor: 'Jardines SA', no_contrato: 'AIFA-002/2027', fecha_firma: '2027-06-20', vigencia_inicio: '2027-07-01', vigencia_termino: '2027-12-31',
  garantia_cumplimiento: true, poliza_rc: false, garantia_calidad: false, tipo_contrato: 'Abierto', monto_maximo: '500.00', monto_minimo: null, monto_adjudicado: null, monto_paaas: null, factor: null, observaciones: null, ...o,
});
const pago = (contrato_id, mes, v) => ({ contrato_id, mes, programado: 0, preventivos: 0, correctivos_detectados: 0, correctivos: 0, deductivas: 0, ...v });

console.log('=== Lectura y orden ===');
ok('los montos llegan como texto y quedan en número', fila({}).monto_maximo, 500);
ok('cada quien los suyos, en orden', contratosExtraDe(1, [fila({ id: B, orden: 2 }), fila({}), fila({ id: 'z', servicio_id: 9 })]).map((c) => c.id), [A, B]);
ok('el principal es el 1; siguen 2 y 3', [tituloContrato(0), tituloContrato(1)], ['Contrato 2', 'Contrato 3']);

console.log('\n=== Qué cambió ===');
const antes = [borradorDe(fila({}))];
ok('abrir y guardar sin tocar nada: nada', sinCambiosContratos(cambiosContratos(antes, antes)), true);
const nuevo = borradorNuevo(antes, B);
nuevo.valores.proveedor = '  Verde   SA ';
const c1 = cambiosContratos(antes, [...antes, nuevo]);
ok('el nuevo va completo (con sus vacíos y casillas en false)', c1.altas, [{
  proveedor: 'Verde SA', no_contrato: null, fecha_firma: null, vigencia_inicio: null, vigencia_termino: null,
  garantia_cumplimiento: false, poliza_rc: false, garantia_calidad: false, id: B, orden: 2,
}]);
ok('y nada más', [c1.cambios, c1.bajas], [[], []]);
const editado = { ...antes[0], valores: { ...antes[0].valores, poliza_rc: true, fecha_firma: '' } };
ok('sólo las columnas que cambiaron', cambiosContratos(antes, [editado]).cambios, [{ id: A, datos: { fecha_firma: null, poliza_rc: true } }]);
ok('el que se quita, a bajas', cambiosContratos(antes, []).bajas, [A]);
ok('agregar y quitar sin guardar: nada', sinCambiosContratos(cambiosContratos([], [])), true);

console.log('\n=== Validación ===');
const b = (id, v) => ({ id, valores: v });
ok('vacío → pide proveedor o número', Object.keys(validarContratos([b(A, {})], '')), [`${A}|proveedor`]);
ok('con sólo el número basta', validarContratos([b(A, { no_contrato: 'X-1' })], 'X-0'), {});
ok('mismo número que el contrato 1 → error', validarContratos([b(A, { no_contrato: ' aifa-001/2027. ' })], 'AIFA-001/2027')[`${A}|no_contrato`], 'Es el mismo número del Contrato 1.');
ok('repetido entre adicionales → error', validarContratos([b(A, { no_contrato: 'X-1' }), b(B, { no_contrato: 'x-1' })], '')[`${B}|no_contrato`], 'Es el mismo número del Contrato 2.');
ok('"N/A" o "Pendiente" no cuentan como repetidos', validarContratos([b(A, { proveedor: 'P', no_contrato: 'N/A' }), b(B, { proveedor: 'Q', no_contrato: 'Pendiente' })], 'N/A'), {});
ok('término antes del inicio → error', Object.keys(validarContratos([b(A, { proveedor: 'P', vigencia_inicio: '2027-07-01', vigencia_termino: '2027-06-30' })], '')), [`${A}|vigencia_termino`]);

console.log('\n=== Totales del servicio ===');
const principal = { meses: mesesDe(1, [{ servicio_id: 1, mes: 1, programado: 7, preventivos: 5, correctivos_detectados: 2, correctivos: 2, deductivas: 5 }]), monto: 120 };
const pagos = [pago(A, 1, { programado: '10', preventivos: '6.10' }), pago(A, 7, { programado: 20, preventivos: 20.2 })];
const extra = { meses: mesesDeExtra(fila({}), pagos), monto: 80 };
ok('con un solo contrato da lo mismo que antes', (({ sinMonto: _, ...r }) => r)(resumenServicio([principal])), resumenPagos(principal.meses, 120));
const t = resumenServicio([principal, extra]);
ok('monto, pagado, programado y saldo suman los dos', [t.monto, t.pagado, t.programado, t.saldo], [200, 30.3, 37, 169.7]);
ok('avance sobre la suma de los montos', Math.round(t.avance * 10000) / 10000, 0.1515);
ok('enero junta los dos contratos', pagadoMes(sumarContratos(1, [principal.meses, extra.meses])[0]), 10.1);
const falta = resumenServicio([principal, { ...extra, monto: null }]);
ok('a un contrato con pagos le falta el monto: sin saldo ni avance', [falta.saldo, falta.avance, falta.sinMonto, falta.pagado], [null, null, 1, 30.3]);
ok('contrato nuevo sin nada: no estorba', [resumenServicio([principal, { meses: mesesDe(1, []), monto: null }]).saldo], [116]);
ok('abierto usa su máximo', montoContrato(fila({}).monto_maximo, fila({})), 500);

console.log('\n=== Pagos de los adicionales ===');
const montos = { tipo_contrato: 'Abierto', monto_maximo: 500, monto_minimo: null, monto_adjudicado: null, monto_paaas: null, factor: null, observaciones: null };
const bp = { ...antes[0], montos, meses: mesesDeExtra(fila({}), pagos) };
ok('sin cambios: nada', sinCambiosContratos(cambiosPagosExtra([bp], [bp])), true);
const bp2 = { ...bp, montos: { ...montos, monto_maximo: 600 }, meses: bp.meses.map((m) => (m.mes === 8 ? { ...m, programado: 9 } : m)) };
const c2 = cambiosPagosExtra([bp], [bp2]);
ok('cambia el máximo y agosto: sólo eso', [c2.cambios, c2.meses], [[{ id: A, datos: { monto_maximo: 600 } }], [pago(A, 8, { programado: 9 })]]);
const c3 = cambiosPagosExtra([], [{ ...nuevo, montos: { ...montos, monto_maximo: 50 }, meses: mesesDe(0, []).map((m) => (m.mes === 2 ? { ...m, preventivos: 3 } : m)) }]);
ok('uno nuevo lleva sus montos y sólo los meses con datos', [c3.altas[0].monto_maximo, c3.altas[0].proveedor, c3.meses], [50, 'Verde SA', [pago(B, 2, { preventivos: 3 })]]);
ok('¿ya tiene pagos? lo programado no cuenta', [tienePagos(A, pagos), tienePagos(A, [pago(A, 1, { programado: 5 })]), tienePagos(B, pagos)], [true, false, false]);
ok('total pagado de un contrato', pagadoDe(A, pagos), 26.3);

console.log('\n=== Vigencia ===');
const d = (s) => new Date(`${s}T00:00:00`);
const dia = (x) => x && `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`;
ok('cuenta el contrato que termina más tarde', dia(terminoConExtras(d('2027-06-30'), [fila({})])), '2027-12-31');
ok('si el 1 termina después, el 1', dia(terminoConExtras(d('2028-01-31'), [fila({})])), '2028-1-31');
ok('sin ninguna fecha: null', terminoConExtras(null, [fila({ vigencia_termino: null })]), null);

console.log(fallos ? `\n${fallos} prueba(s) FALLARON` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
