// Ejecutar con:  node --experimental-strip-types scripts/test_convocatorias.mjs
//
// Nueva convocatoria (2027): la vigente pasa al historial y la ficha queda libre.
import { readFileSync } from 'node:fs';
import { archivarConvocatoria, hayConvocatoria, convocatoriasDe, CAMPOS_CONVOCATORIA, SE_CONSERVA, tituloConvocatoria } from '../utils/convocatorias.ts';
import { CAMPOS_2027 } from '../utils/servicio2027.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(66)} ${bien ? '' : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};

const vigente = {
  'Nombre del Servicio.': 'Mantenimiento a elevadores',
  'Tipo de procedimiento': 'Licitación pública nacional',
  'No. de Procedimiento de contratación': 'LA-08-KDN-008KDN001-N-12-2027',
  'Publicación de Convocatoria': '',
  'Visita a las instalaciones': '2026-10-13',
  'Junta de Aclaraciones': '2026-11-18',
  'Apertura de Proposiciones': '2026-11-27',
  'Fecha fallo': '2026-12-08',
  'Diferimiento de fallo': '',
  'Proveedor': 'Elevadores SA',
};
const { convocatoria: c, valores: v } = archivarConvocatoria(vigente, { id: 'u1', servicioId: 7, numero: 1, motivo: ' Desierta ' });

ok('guarda los datos y fechas de la vigente', [c.tipo_procedimiento, c.no_procedimiento, c.publicacion, c.visita, c.junta, c.apertura, c.fallo, c.diferimiento],
  ['Licitación pública nacional', 'LA-08-KDN-008KDN001-N-12-2027', null, '2026-10-13', '2026-11-18', '2026-11-27', '2026-12-08', null]);
ok('con su número, servicio y motivo limpio', [c.id, c.servicio_id, c.numero, c.motivo], ['u1', 7, 1, 'Desierta']);
ok('sin motivo, queda vacío', archivarConvocatoria(vigente, { id: 'u', servicioId: 7, numero: 1, motivo: '  ' }).convocatoria.motivo, null);
ok('la ficha queda en blanco, salvo el tipo de procedimiento', CAMPOS_CONVOCATORIA.map(({ col }) => v[col]),
  ['Licitación pública nacional', '', '', '', '', '', '', '']);
ok('lo demás de la ficha no se toca', [v['Nombre del Servicio.'], v.Proveedor], ['Mantenimiento a elevadores', 'Elevadores SA']);
ok('no inventa campos que la tabla no tiene', Object.keys(archivarConvocatoria({ 'Fecha fallo': '2027-01-05' }, { id: 'u', servicioId: 1, numero: 1, motivo: '' }).valores), ['Fecha fallo']);
ok('una fecha mal escrita no se guarda como fecha', archivarConvocatoria({ 'Junta de Aclaraciones': 'pendiente' }, { id: 'u', servicioId: 1, numero: 1, motivo: '' }).convocatoria.junta, null);
ok('sin nada capturado no hay qué archivar', [hayConvocatoria({}), hayConvocatoria({ [SE_CONSERVA]: 'Invitación' }), hayConvocatoria(vigente), hayConvocatoria(v)], [false, false, true, false]);
ok('el historial va en orden y sólo del servicio', convocatoriasDe(7, [{ servicio_id: 7, numero: 2 }, { servicio_id: 8, numero: 1 }, { servicio_id: 7, numero: 1 }]).map((x) => x.numero), [1, 2]);
ok('se llama 1ª, 2ª…', [1, 2, 3].map(tituloConvocatoria), ['1ª convocatoria', '2ª convocatoria', '3ª convocatoria']);
ok('cubre toda la sección Procedimiento de la ficha', CAMPOS_2027.filter((x) => x.seccion === 'procedimiento').map((x) => x.col), CAMPOS_CONVOCATORIA.map((x) => x.col));

const sql = readFileSync(new URL('../supabase/migrations/20261211000000_convocatorias_2027.sql', import.meta.url), 'utf8');
ok('la base: anon fuera, agrega quien edita el servicio, corrige/borra sólo ADMIN', [
  /revoke all on public\.convocatorias_2027 from anon, public/.test(sql),
  /for insert to authenticated with check \(public\.puede_capturar_pagos_2027\(servicio_id\)\)/.test(sql),
  (sql.match(/current_app_role\(\) = 'ADMIN'/g) ?? []).length,
  /unique \(servicio_id, numero\)/.test(sql),
  CAMPOS_CONVOCATORIA.every(({ campo }) => sql.includes(`  ${campo} `)),
], [true, true, 3, true, true]);

console.log(fallos ? `\n${fallos} fallas` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
