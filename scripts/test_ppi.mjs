// Ejecutar con:  node --experimental-strip-types scripts/test_ppi.mjs
//
// P.P.I.: que los datos cargados cuadren con la hoja del área (cada proyecto
// suma lo que dice su "Monto total del PPI", cada componente reparte por año
// lo mismo que su monto) y que las cuentas y la revisión digan lo correcto.
import { readFileSync } from 'node:fs';
import { PPI_INICIAL } from '../data/ppiInicial.ts';
import {
  ANIOS_PPI, componenteVacio, proyectoVacio, normalizarComponente, pendientes, sumaAnios, totales,
  diferenciaProyecto, revisarProyecto, fmtCorto, tieneClave, desgloseAnio, faltaRepartir,
} from '../utils/ppi.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(70)} ${bien ? JSON.stringify(real) : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};

// De los datos iniciales a la forma que usa la pantalla.
const aProyecto = (p, i) => ({
  ...proyectoVacio(i + 1), nombre_corto: p.nombreCorto, nombre: p.nombre, monto_total: p.montoTotal, clave_cartera: p.clave,
  componentes: p.componentes.map((c, j) => ({
    ...componenteVacio(j + 1), descripcion: c.descripcion, monto_total: c.montos[0],
    ...Object.fromEntries(ANIOS_PPI.map((a, k) => [`m${a}`, c.montos[k + 1]])),
    ingresos_propios: c.ingresosPropios ?? 0, autorizado: c.autorizado ?? 0,
  })),
});
const proyectos = PPI_INICIAL.map(aProyecto);

console.log('=== Los datos cuadran con la hoja ===');
ok('14 proyectos, 43 componentes', [proyectos.length, proyectos.reduce((s, p) => s + p.componentes.length, 0)], [14, 43]);
ok('cada proyecto suma su "Monto total del PPI" (±$1 de redondeo)', proyectos.filter((p) => diferenciaProyecto(p) !== 0).map((p) => p.nombre_corto), []);
ok('cada componente reparte por año su monto (salvo FOTOVOLTAICOS, sin años en la hoja)',
  proyectos.flatMap((p) => p.componentes.filter((c) => Math.abs(sumaAnios(c) - c.monto_total) >= 1).map(() => p.nombre_corto)), ['FOTOVOLTAICOS', 'FOTOVOLTAICOS']);
const rojo = totales(proyectos[1].componentes);
ok('RED ELÉCTRICA: total y años como la hoja', [rojo.monto, rojo.porAnio[2027], rojo.porAnio[2028], rojo.porAnio[2029]], [155882106.62, 48718410.69, 82881801.81, 24281894.11]);
ok('RED ELÉCTRICA: pendientes = autorizado (nada adjudicado todavía)', [rojo.autorizado, rojo.porAdjudicar, rojo.porEjercer, rojo.porPagar], [155882106.61, 155882106.61, 155882106.61, 155882106.61]);
ok('claves vigentes: RED ELÉCTRICA, ANTIDRONES, MEJORAMIENTO', proyectos.filter(tieneClave).map((p) => p.nombre_corto), ['RED ELÉCTRICA', 'ANTIDRONES', 'MEJORAMIENTO']);
const cartera = totales(proyectos.flatMap((p) => p.componentes));
const sumaHoja = PPI_INICIAL.reduce((t, p) => t + p.montoTotal, 0);
ok('cartera total = suma de los montos de la hoja ($743.4 M, ±$5 de redondeo)', [Math.abs(cartera.monto - sumaHoja) < 5, fmtCorto(cartera.monto)], [true, '$743.4 M']);

console.log('\n=== De dónde sale cada barra de "Inversión por año" ===');
const sinAnio = desgloseAnio(proyectos, 'sin');
ok('"Sin año" sale sólo de FOTOVOLTAICOS, con sus 2 componentes', [sinAnio.map((d) => d.proyecto.nombre_corto), sinAnio[0].componentes.map((x) => x.monto)], [['FOTOVOLTAICOS'], [51897478.48, 33986265.44]]);
ok('"Sin año" = $85.9 M (33,986,265.44 + 51,897,478.48)', [sinAnio[0].monto, fmtCorto(sinAnio[0].monto)], [85883743.92, '$85.9 M']);
ok('cada año: el desglose suma lo mismo que la barra', ANIOS_PPI.filter((a) => Math.abs(desgloseAnio(proyectos, a).reduce((s, d) => s + d.monto, 0) - cartera.porAnio[a]) >= 0.01), []);
ok('barras + "Sin año" = cartera total (±$1: RED ELÉCTRICA trae 1 centavo de redondeo)', Math.abs(ANIOS_PPI.reduce((s, a) => s + cartera.porAnio[a], 0) + sinAnio[0].monto - cartera.monto) < 1, true);
const d2029 = desgloseAnio(proyectos, 2029);
ok('2029: de mayor a menor, sin proyectos en cero', [d2029.every((d, i) => i === 0 || d2029[i - 1].monto >= d.monto), d2029.every((d) => d.monto > 0 && d.componentes.every((x) => x.monto > 0))], [true, true]);
ok('2029 incluye LUMINARIAS con $53.9 M', fmtCorto(d2029.find((d) => d.proyecto.nombre_corto === 'LUMINARIAS')?.monto ?? 0), '$53.9 M');
ok('repartido de más no resta en "Sin año"; de menos sí suma lo que falta', [faltaRepartir({ ...componenteVacio(1), monto_total: 100, m2027: 150 }), faltaRepartir({ ...componenteVacio(1), monto_total: 100, m2027: 60 }), faltaRepartir({ ...componenteVacio(1), monto_total: 100, m2027: 99.5 })], [0, 40, 0]);

console.log('\n=== Cuentas ===');
ok('pendientes contra lo autorizado', pendientes({ autorizado: 100, adjudicado: 60, ejercido: 40, pagado: 25 }), { porAdjudicar: 40, porEjercer: 60, porPagar: 75 });
ok('la base manda numeric como texto', normalizarComponente({ orden: '2', descripcion: 'x', monto_total: '1250.50', m2027: '1250.5', autorizado: null }).monto_total, 1250.5);
ok('montos cortos', [fmtCorto(155882107), fmtCorto(336753.74)], ['$155.9 M', '$336.8 mil']);
ok('"Sin clave" no cuenta como clave', [tieneClave({ clave_cartera: 'Sin clave' }), tieneClave({ clave_cartera: null }), tieneClave({ clave_cartera: '2607HZI0001' })], [false, false, true]);

console.log('\n=== Revisión ===');
const base = { ...proyectoVacio(1), nombre_corto: 'PRUEBA', nombre: 'Proyecto de prueba', monto_total: 100, componentes: [{ ...componenteVacio(1), descripcion: 'Algo', monto_total: 100, m2027: 100 }] };
ok('todo bien: sin avisos', revisarProyecto(base), []);
ok('sin nombre corto → error', revisarProyecto({ ...base, nombre_corto: '' })[0].nivel, 'error');
ok('sin componentes → error', revisarProyecto({ ...base, componentes: [] }).some((a) => a.nivel === 'error'), true);
ok('años que no dan el monto → aviso', revisarProyecto({ ...base, componentes: [{ ...base.componentes[0], m2027: 60 }] }).map((a) => a.nivel), ['aviso']);
ok('adjudicado mayor que autorizado → aviso', revisarProyecto({ ...base, componentes: [{ ...base.componentes[0], autorizado: 50, adjudicado: 80 }] }).map((a) => a.texto.includes('adjudicado')), [true]);
ok('monto del PPI distinto a sus componentes → aviso', revisarProyecto({ ...base, monto_total: 150 }).map((a) => a.nivel), ['aviso']);
ok('negativo → error', revisarProyecto({ ...base, componentes: [{ ...base.componentes[0], fiscal: -5 }] }).some((a) => a.nivel === 'error'), true);

console.log('\n=== La migración trae los mismos datos ===');
const sql = readFileSync(new URL('../supabase/migrations/20261208010000_ppi.sql', import.meta.url), 'utf8');
ok('los 14 proyectos están en el SQL', PPI_INICIAL.filter((p) => !sql.includes(`'${p.nombreCorto.replace(/'/g, "''")}'`)).map((p) => p.nombreCorto), []);
ok('sólo carga si la tabla está vacía', sql.includes('if exists (select 1 from public.ppi_proyectos) then return; end if;'), true);

console.log('\n=== El Excel sale como la hoja ===');
const { generarExcelPpi } = await import('../utils/ppiExcel.ts');
const ExcelJS = (await import('exceljs')).default;
const blob = await generarExcelPpi({ proyectos, usuario: 'Prueba' });
const wb = new ExcelJS.Workbook();
await wb.xlsx.load(Buffer.from(await blob.arrayBuffer()));
const ws = wb.worksheets[0];
ok('encabezados: 32 columnas, de "No." a "Observaciones"', [ws.getRow(3).cellCount, ws.getCell(3, 1).value, ws.getCell(3, 32).value], [32, 'No.', 'Observaciones']);
ok('un renglón por componente + totales', ws.rowCount, 3 + 43 + 1);
ok('PODA ocupa 10 renglones con el nombre combinado', [ws.getCell(4, 2).value, ws.getCell(13, 2).isMerged, ws.getCell(14, 2).value], ['PODA', true, 'RED ELÉCTRICA']);
ok('total de inversión = cartera', Math.round(ws.getCell(47, 9).value * 100) / 100, cartera.monto);
ok('RED ELÉCTRICA: pendiente por pagar = autorizado', ws.getCell(14, 31).value, ws.getCell(14, 25).value);

console.log(fallos ? `\n${fallos} prueba(s) FALLARON` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
