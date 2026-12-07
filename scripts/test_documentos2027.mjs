// Ejecutar con:  node --experimental-strip-types scripts/test_documentos2027.mjs
//
// Documentos 2027: número de control, siglas de quien revisa, lista de
// destinatarios sin repetidos, búsqueda de la persona y validación.
import {
  formatoControl, siguienteConsecutivo, siglas, etiquetaServicio, listaDestinatarios, grupoDe, fechaPorOmision,
  formaVacia, validarDocumento, registroDocumento, formaDe, buscarPersona, revisoSugerido, OTRO,
} from '../utils/documentos2027.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre.padEnd(66)} ${bien ? JSON.stringify(real) : `esperado ${JSON.stringify(esperado)}, dio ${JSON.stringify(real)}`}`);
};

console.log('=== Número de control ===');
ok('formato con 4 dígitos, como la hoja', [formatoControl(1), formatoControl(10), formatoControl(12345)], ['AIFA/DO/GPyC/0001', 'AIFA/DO/GPyC/0010', 'AIFA/DO/GPyC/12345']);
ok('el siguiente: uno más que el mayor', siguienteConsecutivo([{ consecutivo: 1 }, { consecutivo: 4 }, { consecutivo: 2 }]), 5);
ok('sin documentos: el 1', siguienteConsecutivo([]), 1);

console.log('\n=== Siglas (Revisó) ===');
ok('Daniela Elizabeth Mercado Islas → DEMI (como en la hoja)', siglas('Daniela Elizabeth Mercado Islas'), 'DEMI');
ok('salta partículas y acentos', siglas('María de la Luz Ávila Pérez'), 'MLAP');
ok('jefe sugerido', revisoSugerido({ nombre: 'X', noEmpleado: '1', jefe: 'Daniela Elizabeth Mercado Islas' }), 'DEMI');
ok('sin jefe: vacío', revisoSugerido({ nombre: 'X', noEmpleado: '1', jefe: null }), '');

console.log('\n=== Servicio ===');
ok('"GPyC-001: nombre"', etiquetaServicio('GPyC-001', 'Servicio de poda'), 'GPyC-001: Servicio de poda');
ok('sin nada: N/A', etiquetaServicio(null, ''), 'N/A');

console.log('\n=== Destinatarios ===');
const l = listaDestinatarios(['Dirección de Administración', 'Órgano Interno de Control'], ['Gerencia de Ingeniería Civil', 'gerencia de ingenieria civil', 'N/A', ''], ['Subdirección de Ingeniería', 'Unidad de Transparencia']);
ok('agrupa', l, {
  Direcciones: ['Dirección de Administración'],
  Subdirecciones: ['Subdirección de Ingeniería'],
  Gerencias: ['Gerencia de Ingeniería Civil'],
  'Unidades y otras áreas': ['Órgano Interno de Control', 'Unidad de Transparencia'],
});
ok('"Gcia." cuenta como gerencia', grupoDe('Gcia. Op. y Mtto de Inst. Hidráulicas'), 'Gerencias');

console.log('\n=== Persona ===');
const personas = [
  { nombre: 'Sandy Osiris Mendoza Leonidez', noEmpleado: '1685', jefe: 'Mari Carmen García' },
  { nombre: 'Lilian Elizabeth Pérez González', noEmpleado: '744', jefe: 'Daniela Elizabeth Mercado Islas' },
];
ok('por número de empleado', buscarPersona(personas, { noEmpleado: '744' })?.nombre, 'Lilian Elizabeth Pérez González');
ok('con ceros a la izquierda', buscarPersona(personas, { noEmpleado: '0744' })?.nombre, 'Lilian Elizabeth Pérez González');
ok('por nombre sin acentos', buscarPersona(personas, { nombre: 'lilian elizabeth perez gonzalez' })?.noEmpleado, '744');
ok('no está: null', buscarPersona(personas, { nombre: 'Nadie' }), null);

console.log('\n=== Formulario ===');
ok('fecha por omisión antes de 2027: 1 de enero', fechaPorOmision(new Date(2026, 11, 7)), '2027-01-01');
ok('fecha por omisión en 2027: hoy', fechaPorOmision(new Date(2027, 2, 15)), '2027-03-15');
const base = { ...formaVacia(), tipo: 'Memorándum', fecha: '2027-01-01', asunto: 'Seguimiento de contrato', destinatario: 'Dirección de Administración', elaboro: 'Sandy Osiris Mendoza Leonidez', noEmpleado: '1685', reviso: 'mcg' };
ok('completo: sin errores', validarDocumento(base), {});
ok('vacío: pide lo obligatorio', Object.keys(validarDocumento(formaVacia())).sort(), ['asunto', 'destinatario', 'elaboro', 'tipo']);
ok('fecha de 2026 → error', Object.keys(validarDocumento({ ...base, fecha: '2026-12-31' })), ['fecha']);
ok('"Otro" sin escribir → error', Object.keys(validarDocumento({ ...base, tipo: OTRO })), ['tipoOtro']);
ok('destinatario "Otro" sin escribir → error', Object.keys(validarDocumento({ ...base, destinatario: OTRO })), ['destinatarioOtro']);
ok('no. de empleado con letras → error', Object.keys(validarDocumento({ ...base, noEmpleado: '17A' })), ['noEmpleado']);
ok('siglas con números → error', Object.keys(validarDocumento({ ...base, reviso: 'D3' })), ['reviso']);

console.log('\n=== Lo que se guarda ===');
ok('con servicio', registroDocumento({ ...base, servicioId: '1' }, 'GPyC-001: Servicio de poda'), {
  tipo_documento: 'Memorándum', fecha_elaboracion: '2027-01-01', asunto: 'Seguimiento de contrato', servicio_id: 1,
  servicio_texto: 'GPyC-001: Servicio de poda', destinatario: 'Dirección de Administración', no_empleado: '1685',
  elaboro: 'Sandy Osiris Mendoza Leonidez', reviso: 'MCG', observacion: null,
});
const sinServicio = registroDocumento({ ...base, tipo: OTRO, tipoOtro: ' Circular ', destinatario: OTRO, destinatarioOtro: 'Comité de Adquisiciones' }, null);
ok('N/A, "Otro" escrito y limpio', [sinServicio.servicio_id, sinServicio.servicio_texto, sinServicio.tipo_documento, sinServicio.destinatario], [null, 'N/A', 'Circular', 'Comité de Adquisiciones']);
const vuelta = formaDe({ id: 1, consecutivo: 1, no_control: '', estado: 'Vigente', servicio_id: null, servicio_texto: 'N/A', no_empleado: null, reviso: null, observacion: null, ...sinServicio }, ['Dirección de Administración']);
ok('de vuelta al formulario, "Otro" se reconoce', [vuelta.tipo, vuelta.tipoOtro, vuelta.destinatario, vuelta.destinatarioOtro], [OTRO, 'Circular', OTRO, 'Comité de Adquisiciones']);

console.log(fallos ? `\n${fallos} prueba(s) FALLARON` : '\nTodas las pruebas pasaron');
process.exit(fallos ? 1 : 0);
