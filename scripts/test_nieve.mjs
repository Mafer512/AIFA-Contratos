// Nieve de diciembre en la pantalla de acceso (utils/nieve.ts).
//   node --experimental-strip-types scripts/test_nieve.mjs
import { esTemporadaDeNieve, cuantosCopos, ajustePorLentitud } from '../utils/nieve.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre}${bien ? '' : ` → ${JSON.stringify(real)} (esperado ${JSON.stringify(esperado)})`}`);
};

ok('1 de diciembre nieva', esTemporadaDeNieve(new Date(2026, 11, 1)), true);
ok('31 de diciembre a las 23:59 nieva', esTemporadaDeNieve(new Date(2026, 11, 31, 23, 59)), true);
ok('30 de noviembre no', esTemporadaDeNieve(new Date(2026, 10, 30)), false);
ok('1 de enero no', esTemporadaDeNieve(new Date(2027, 0, 1)), false);

ok('teléfono: pocos copos', cuantosCopos(390, 844), 24);
ok('laptop', cuantosCopos(1440, 900), 81);
ok('pantalla enorme: con tope', cuantosCopos(3840, 2160), 110);

ok('a 60 cuadros sigue igual', ajustePorLentitud(16.7, false), 'seguir');
ok('a 30 cuadros sigue igual', ajustePorLentitud(33.4, false), 'seguir');
ok('equipo lento: la mitad', ajustePorLentitud(60, false), 'reducir');
ok('sigue lento: se quita', ajustePorLentitud(60, true), 'terminar');

console.log(fallos ? `\n${fallos} fallas` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
