// Ejecutar con:  node --experimental-strip-types scripts/generar_sql_ppi.mjs
//
// Escribe los datos iniciales de P.P.I. (data/ppiInicial.ts) dentro de la
// migración supabase/migrations/20261208010000_ppi.sql, entre las marcas
// "DATOS INICIALES" y "FIN DATOS INICIALES". Sólo inserta si la tabla está
// vacía, así que correr la migración otra vez no duplica nada.
import { readFileSync, writeFileSync } from 'node:fs';
import { PPI_INICIAL } from '../data/ppiInicial.ts';

const RUTA = new URL('../supabase/migrations/20261208010000_ppi.sql', import.meta.url);
const INICIO = '-- ── DATOS INICIALES ── (generado por scripts/generar_sql_ppi.mjs desde data/ppiInicial.ts; no editar a mano)';
const FIN = '-- ── FIN DATOS INICIALES ──';

const txt = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const n = (v) => (Number.isFinite(v) ? v.toFixed(2) : '0.00');

const lineas = [INICIO, 'do $$', 'declare', '  p bigint;', 'begin', '  if exists (select 1 from public.ppi_proyectos) then return; end if;'];
PPI_INICIAL.forEach((pr, i) => {
  lineas.push('');
  lineas.push(`  -- ${i + 1}. ${pr.nombreCorto}`);
  lineas.push(`  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)`);
  lineas.push(`  values (${i + 1}, ${txt(pr.nombreCorto)}, ${txt(pr.nombre)}, ${n(pr.montoTotal)}, ${txt(pr.area)}, ${txt(pr.enlace)}, ${txt(pr.capitulo)}, ${txt(pr.ramo)}, ${txt(pr.programa)}, ${txt(pr.fechaSolicitud)}, ${txt(pr.numeroSolicitud)}, ${txt(pr.situacion)}, ${txt(pr.clave)}, ${txt(pr.observaciones)})`);
  lineas.push('  returning id into p;');
  lineas.push('  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values');
  pr.componentes.forEach((c, j) => {
    const [t, a27, a28, a29, a30, a31] = c.montos;
    const fin = j === pr.componentes.length - 1 ? ';' : ',';
    lineas.push(`    (p, ${j + 1}, ${txt(c.descripcion)}, ${txt(c.area)}, ${txt(c.enlace)}, ${n(t)}, ${n(a27)}, ${n(a28)}, ${n(a29)}, ${n(a30)}, ${n(a31)}, ${n(c.ingresosPropios ?? 0)}, ${n(c.autorizado ?? 0)}, ${txt(c.nota)})${fin}`);
  });
});
lineas.push('end $$;', FIN);

const sql = readFileSync(RUTA, 'utf8');
const a = sql.indexOf(INICIO);
const b = sql.indexOf(FIN);
if (a < 0 || b < 0) throw new Error('No encontré las marcas DATOS INICIALES en la migración.');
writeFileSync(RUTA, sql.slice(0, a) + lineas.join('\n') + sql.slice(b + FIN.length));
console.log(`Listo: ${PPI_INICIAL.length} proyectos, ${PPI_INICIAL.reduce((s, p) => s + p.componentes.length, 0)} componentes.`);
