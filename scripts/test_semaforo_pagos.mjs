// Ejecutar con:  node --experimental-strip-types scripts/test_semaforo_pagos.mjs
//
// Semáforo de los pagos mensuales del reporte descargable de Pagos.
import { tramosDelAnio, estadosDelAnio, estadoDelContrato, conteoSemaforo, esAdquisicion, LEYENDA, TEXTO_MES, TONO_MES, TONO_CONTRATO } from '../utils/reportePagos/semaforo.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(66)} ${bien ? '' : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};

const LETRA = { pagado: '$', liquidado: 'L', pendiente: 'a', sinPago: 'R', enCurso: 'c', sinIniciar: 'i', concluido: 'x', porVenir: 'f', alEntregar: 'e', sinFecha: '?' };
const CORTE = new Date(2026, 11, 10);
const f = (m, d) => new Date(2026, m - 1, d);
/** `meses`: 12 letras, "$" donde hay pago. Devuelve los estados en letras y el texto del renglón. */
const caso = (meses, o = {}, corte = CORTE, anio = 2026) => {
  const pagos = [...meses].map((c) => (c === '$' ? 100 : 0));
  const pagado = pagos.reduce((a, b) => a + b, 0);
  const s = { contrato: 'AIFA-C-LPN-DO-SVS-001/2026', servicio: 'Servicio de prueba', inicio: f(1, 1), termino: f(12, 31), montoMaximo: 5000, pagado, ...o };
  s.avance = s.montoMaximo > 0 ? (pagado / s.montoMaximo) * 100 : 0;
  const e = estadosDelAnio(s, pagos, anio, corte);
  return [e.map((x) => LETRA[x]).join(''), estadoDelContrato(s, e).texto, estadoDelContrato(s, e).estado];
};

ok('pagado en un solo mes: lo demás es Liquidado, no guion', caso('....$.......', { montoMaximo: 100 }), ['LLLL$LLLLLLL', '100% pagado', 'liquidado']);
ok('adquisición pagada completa también', caso('.......$.$.$', { montoMaximo: 300, contrato: 'AIFA-C-LPN-DO-ADQ-052/2026' })[0], 'LLLLLLL$L$L$');
ok('al corriente; diciembre está en curso', caso('$$$$$$$$$$$.'), ['$$$$$$$$$$$c', 'Al corriente', 'alCorriente']);
ok('noviembre recién cerrado: pendiente', caso('$$$$$$$$$$..'), ['$$$$$$$$$$ac', '1 mes pendiente', 'pendiente']);
ok('octubre y mayo sin pago: rojo', caso('$$$$.$$$$...'), ['$$$$R$$$$Rac', '2 meses sin pago', 'sinPago']);
ok('un solo mes rojo, en singular', caso('$$$$.$$$$$$.')[1], '1 mes sin pago');
ok('antes de empezar no toca pago', caso('....$$$$$$$.', { inicio: f(5, 9) })[0], 'iiii$$$$$$$c');
ok('menos de 15 días de vigencia no cuenta', caso('......$$$$$.', { inicio: f(6, 18) })[0], 'iiiiii$$$$$c');
ok('15 días o más sí cuenta', caso('......$$$$$.', { inicio: f(6, 10) })[0], 'iiiiiR$$$$$c');
ok('después del término no toca pago', caso('$$$.........', { termino: f(3, 31) }), ['$$$xxxxxxxxx', 'Al corriente', 'alCorriente']);
ok('término mal capturado: si se siguió pagando, seguía vigente', caso('.$$.$$......', { inicio: f(1, 21), termino: f(2, 16) })[0], 'i$$R$$xxxxxx');
ok('sin fecha de inicio: cuenta desde el primer pago', caso('...$.$$$$$$.', { inicio: null })[0], 'iii$R$$$$$$c');
ok('sin fechas y sin pagos: gris, avisa que falta la fecha', caso('............', { inicio: null, termino: null }), ['????????????', 'Sin pagos', 'sinDatos']);
ok('adquisición sin pagar: por pagar, sin meses rojos', caso('............', { contrato: 'AIFA-C-LPN-DO-ADQ-115/2026', inicio: f(9, 18) }), ['iiiiiiiiieee', 'Por pagar', 'pendiente']);
ok('adquisición a medias', caso('.......$....', { servicio: 'ADQUISICIÓN DE CONSUMIBLES', contrato: 'X' })[1], 'Pago parcial');
ok('"adquisición" a media frase no es adquisición', esAdquisicion({ contrato: 'A-SVS-1', servicio: 'Servicio para la adquisición de datos' }), false);
ok('sin monto máximo nunca se da por liquidado', caso('$...........', { montoMaximo: 0 })[2], 'sinPago');
ok('99.5% no es 100%', caso('$$$$$$$$$$$.', { montoMaximo: 1105.5 })[2], 'alCorriente');
ok('99.99% ya cuenta como completo, igual que en el resto', caso('$$$$$$$$$$..', { montoMaximo: 1000.1 })[2], 'liquidado');
ok('enero del año siguiente: diciembre queda pendiente', caso('$$$$$$$$$$$.', {}, new Date(2027, 0, 8))[0], '$$$$$$$$$$$a');
ok('en febrero siguiente ya es rojo', caso('$$$$$$$$$$$.', {}, new Date(2027, 1, 8))[0], '$$$$$$$$$$$R');
ok('reporte de un año que no ha llegado: todo gris', caso('............', {}, CORTE, 2027)[0], 'ffffffffffff');
ok('diciembre visto en octubre: por venir', caso('$$$$$$$$$...', {}, new Date(2026, 9, 23))[0], '$$$$$$$$$cff');
ok('contrato de un solo mes', caso('............', { inicio: f(10, 1), termino: f(10, 31) })[0], 'iiiiiiiiiRxx');
ok('ningún estado se queda en guion', Object.values(TEXTO_MES).filter((t) => !/[a-z]/.test(t)), []);
ok('el conteo suma y va en singular o plural', conteoSemaforo(['liquidado', 'liquidado', 'sinPago'].map((estado) => ({ semaforo: { estado, texto: '' } }))), '2 pagados al 100% · 1 con meses sin pago');
ok('la leyenda explica todos los colores', [...new Set(Object.values(TONO_MES).map((t) => t.fondo))].filter((c) => !LEYENDA.some((l) => TONO_MES[l.estado].fondo === c)), []);

const tramos = (letras) => tramosDelAnio([...letras].map((c) => Object.keys(LETRA).find((k) => LETRA[k] === c))).map((t) => `${t.desde}+${t.meses} ${t.texto}`.trim());
ok('los meses iguales se juntan en una cinta', tramos('LLLL$LLLLLLL'), ['0+4 Liquidado', '4+1', '5+7 Liquidado']);
ok('los pagados van uno por uno y los rojos dicen cuántos son', tramos('iiRRR$$ac'), ['0+2 Sin iniciar', '2+3 3 meses sin pago', '5+1', '6+1', '7+1 Pendiente', '8+1 En curso']);
ok('las cintas cubren los 12 meses sin encimarse', tramosDelAnio(Array(12).fill('sinFecha')).reduce((n, t) => n + t.meses, 0), 12);

// Que el texto se lea sobre su color (WCAG 4.5:1).
const lum = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = ({ fondo, tinta }) => { const [a, b] = [lum(fondo), lum(tinta)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };
ok('textos legibles sobre su color', [...Object.entries(TONO_MES), ...Object.entries(TONO_CONTRATO).map(([k, v]) => [k, { fondo: 'FFFFFF', tinta: v.tinta }])].filter(([, v]) => contraste(v) < 4.5).map(([k]) => k), []);

console.log(fallos ? `\n${fallos} fallas` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
