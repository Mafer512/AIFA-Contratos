// Ejecutar con:  node --experimental-strip-types scripts/test_guia_mis_servicios.mjs
//
// Ayuda de Mis servicios: que explique todos los campos de la ficha 2027, que
// los botones que nombra existan en pantalla y que cada año diga lo suyo.
import { readFileSync } from 'node:fs';
import { GUIAS, ANIOS_GUIA, camposSinExplicar, botonDeFase } from '../utils/guiaMisServicios.ts';
import { FASES, FASES_CORTO } from '../utils/avanceFase.ts';
import { CAMPOS_2027 } from '../utils/servicio2027.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(62)} ${bien ? '' : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};
const fuente = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const textos = (g) => [
  g.resumen,
  ...g.pasos.flatMap((p) => [p.texto, p.tip ?? '']),
  ...g.grupos.flatMap((x) => [x.donde, ...x.datos.map((d) => d.como)]),
  ...[...g.avisos, ...g.dudas].map((a) => a.hacer),
];

ok('todo campo de la ficha 2027 está explicado', camposSinExplicar(), []);
ok('cada campo aparece una sola vez', (() => {
  const d = GUIAS[2027].grupos.flatMap((g) => g.datos.map((x) => x.dato));
  return d.filter((x, i) => d.indexOf(x) !== i);
})(), []);
ok('sólo el nombre es obligatorio', GUIAS[2027].grupos.flatMap((g) => g.datos).filter((d) => d.obligatorio).map((d) => d.dato), ['Nombre del servicio']);
ok('las secciones se llaman como en la ficha', GUIAS[2027].grupos.slice(0, 5).map((g) => g.titulo).filter((t) => !fuente('components/FormularioServicio2027.tsx').includes(`titulo: '${t}'`)), []);
ok('los ejemplos de 2027 son los del campo', CAMPOS_2027.filter((c) => c.placeholder?.includes('2027')).map((c) => c.placeholder)
  .filter((p) => !JSON.stringify(GUIAS[2027]).includes(p)), []);

for (const anio of ANIOS_GUIA) {
  const g = GUIAS[anio];
  ok(`${anio}: 9 fases con nombre corto`, [g.fases.length, FASES_CORTO.length], [FASES.length, FASES.length]);
  ok(`${anio}: negritas cerradas`, textos(g).filter((t) => (t.match(/\*\*/g) ?? []).length % 2), []);
  // Cada negrita es un botón, pestaña o campo que debe existir en las pantallas.
  const pantallas = ['MisServicios', 'FormularioServicio2027', 'Dashboard', 'Pagos2027', 'ServicioDetalle', 'NotasServicio'].map((c) => fuente(`components/${c}.tsx`)).join('\n')
    + fuente('utils/servicio2027.ts') + fuente('utils/vistas.ts');
  const negritas = [...new Set(textos(g).flatMap((t) => [...t.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1])))]
    .flatMap((n) => n.split(' → '))
    .filter((n) => !['avance', 'contrato', 'datos generales', 'todo se llena aquí', 'terminó', 'Avanzar a …'].includes(n));
  ok(`${anio}: los botones y campos que nombra existen`, negritas.filter((n) => !pantallas.includes(n)), []);
}
ok('2027 no manda a la tabla (ya no existe)', textos(GUIAS[2027]).filter((t) => /Tabla|Agregar fila/.test(t)), []);
ok('2026 no habla de la ficha de 2027', textos(GUIAS[2026]).filter((t) => /\*\*Nuevo\*\*|Agregar otro contrato|GPyC-/.test(t)), []);
ok('el botón de cada fase', [0, 7, 8].map(botonDeFase), ['Avanzar a En IM', 'Avanzar a Publicado', 'Registrar fallo']);

console.log(fallos ? `\n${fallos} fallo(s)` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
