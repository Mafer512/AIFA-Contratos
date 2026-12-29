// Ejecutar con:  node --experimental-strip-types scripts/test_deductivas.mjs
//
// Las deductivas no se pagan, pero tampoco son saldo pendiente del contrato.
import { deductivaAplicada, saldoRestante, avanceContrato } from '../utils/deductivas.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = Object.is(real, esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre}${bien ? '' : ` esperado ${esperado}, dio ${real}`}`);
};

// Control de fauna nociva 2026: 12 meses de $1,600,800 con $321,760.80 de deductivas.
ok('facturado al 100% con deductivas: sin saldo', saldoRestante(19209600, 18887839.2, 321760.8), 0);
ok('y con avance de 100%', Number(avanceContrato(19209600, 18887839.2, 321760.8).toFixed(6)), 100);
ok('sin deductivas todo sigue igual', saldoRestante(1000, 400, 0), 600);
ok('con deductivas y pagos por venir queda lo que falta', saldoRestante(1000, 400, 50), 550);
ok('el saldo nunca baja de cero', saldoRestante(1000, 1000, 50), 0);
ok('sin monto máximo no hay avance', avanceContrato(0, 500, 50), 0);
ok('la deductiva normal se aplica completa', deductivaAplicada(1600800, 16008), 16008);
ok('nunca más que lo facturado en el mes', deductivaAplicada(1000, 1500), 1000);
ok('sin nota no hay deductiva', deductivaAplicada(1000, 0), 0);

console.log(fallos ? `\n${fallos} fallas` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
