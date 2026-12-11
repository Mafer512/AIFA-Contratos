// Contenido de la ayuda de "Mis servicios": cómo se llena en 2026 y en 2027.
// Se prueba con scripts/test_guia_mis_servicios.mjs.
//
// Los dos años se llenan distinto: en 2026 la tarjeta sirve para avanzar la
// fase y poner el contrato, y lo demás va en la tabla de Estatus servicios; en
// 2027 ya no hay tabla y todo va en la ficha (Nuevo / Editar).
//
// Los nombres de botones van **en negritas** y deben decir lo mismo que el
// botón en pantalla. Los campos de 2027 salen de CAMPOS_2027: si se agrega uno
// a la ficha y no se explica aquí, la prueba lo dice.

import { FASES, FASES_CORTO } from './avanceFase.ts';
import { CAMPOS_2027, etiquetaFecha2027, type SeccionFicha } from './servicio2027.ts';

export type AnioGuia = 2026 | 2027;
export const ANIOS_GUIA: readonly AnioGuia[] = [2026, 2027];

export interface PasoGuia { titulo: string; texto: string; tip?: string }

export interface DatoGuia {
  dato: string;
  como: string;
  ejemplo?: string;
  obligatorio?: boolean;
}

export interface GrupoDatos {
  titulo: string;
  /** En qué botón o pantalla se llena. */
  donde: string;
  datos: DatoGuia[];
}

export interface AvisoGuia { aviso: string; hacer: string }

export interface Guia {
  anio: AnioGuia;
  /** Lo esencial, en una frase. */
  resumen: string;
  pasos: PasoGuia[];
  grupos: GrupoDatos[];
  fases: { nombre: string; area: 'DO' | 'DA'; boton: string; empieza: string; termina: string }[];
  avisos: AvisoGuia[];
  dudas: AvisoGuia[];
}

// ── Las 9 fases ─────────────────────────────────────────────────────────────

/** El botón de la tarjeta mientras el servicio está en esa fase. */
export const botonDeFase = (i: number) => (i === FASES.length - 1 ? 'Registrar fallo' : `Avanzar a ${FASES_CORTO[i + 1]}`);

const fasesDe = (nombreFecha: (col: string) => string) => FASES.map((f, i) => ({
  nombre: f.estatus, area: f.area, boton: botonDeFase(i), empieza: nombreFecha(f.inicio), termina: nombreFecha(f.fin),
}));

// ── 2027: qué va en cada campo de la ficha ──────────────────────────────────

const COMO_2027: Record<string, Omit<DatoGuia, 'dato'>> = {
  'Tipo de contratación': { como: 'Elige **Adquisición** si se compra un bien o **Servicio** si se contrata un trabajo. Decide en qué pestaña aparece.' },
  'Nombre del Servicio.': { como: 'El nombre completo, tal como va en la contratación. Es lo único obligatorio para guardar.', ejemplo: 'Servicio de mantenimiento a bardas perimetrales', obligatorio: true },
  'No. GPYC': { como: 'No se escribe: se asigna solo al guardar y no cambia.', ejemplo: 'GPyC-001' },
  'Clave cucop': { como: 'Sólo números y guiones.', ejemplo: '35102-0003' },
  Responsable: { como: 'La persona de GPyC que lleva el servicio: aparecerá en su bandeja. Si tu cuenta está ligada a un responsable, ya sale con tu nombre.' },
  Tipo_de_servicio: { como: 'Elige de la lista: Normativo, u Ordinario con prioridad Alta, Media o Baja.' },
  'Subdirección': { como: 'Empieza a escribir y elige la que te sugiere, para que no quede escrita de dos formas.' },
  Gerencia: { como: 'Igual: elige la sugerida si ya existe.' },
  'Administrador de Contrato': { como: 'Nombre completo de quien administra el contrato.' },
  Estatus: { como: 'En uno nuevo, elige en qué va. Después no lo cambies a mano: usa **Avanzar a …** en la tarjeta, que además llena las fechas.' },
  'Monto solicitado anteproyecto 2027': { como: 'Lo que se pidió en el anteproyecto. Sólo el número; abajo lo ves con formato de pesos.', ejemplo: '1250000' },
  'Monto de Suficiencia presupuestal': { como: 'Lo que autoriza la suficiencia presupuestal. Sólo el número.', ejemplo: '1250000' },
  'Tipo de procedimiento': { como: 'Elige una sugerencia: licitación pública nacional o internacional, invitación a cuando menos tres personas o adjudicación directa.' },
  'No. de Procedimiento de contratación': { como: 'El número completo, con guiones.', ejemplo: 'LA-08-KDN-008KDN001-N-12-2027' },
  'Publicación de Convocatoria': { como: 'Día en que se publica la convocatoria.' },
  'Visita a las instalaciones': { como: 'Día de la visita. Si no hubo, déjalo vacío.' },
  'Junta de Aclaraciones': { como: 'Día de la junta.' },
  'Apertura de Proposiciones': { como: 'Día en que se abren las propuestas.' },
  'Fecha fallo': { como: 'Se llena sola con **Registrar fallo**. Ponerla aquí no pasa el servicio a Adjudicado.' },
  'Diferimiento de fallo': { como: 'Sólo si el fallo se pospuso: la nueva fecha.' },
  Proveedor: { como: 'Razón social completa. Si ya existe, elige la sugerida.' },
  'No. de contrato': { como: 'Completo, con diagonal y año.', ejemplo: 'AIFA-C-LPN-DO-SVS-015/2027' },
  'Fecha de firma de contrato': { como: 'Día en que se firmó.' },
  'Vigencia de inicio': { como: 'Primer día del contrato.' },
  'Vigencia de Término': { como: 'Último día del contrato. No puede ser antes del inicio. Con ella se calcula el aviso de vencimiento.' },
  'Garantía de cumplimiento': { como: 'Palomea cuando ya tengas el documento.' },
  'Póliza de Responsabilidad Civil': { como: 'Palomea cuando ya tengas el documento.' },
  'Garantía de Calidad': { como: 'Palomea cuando ya tengas el documento.' },
  'Observación General del Servicio': { como: 'Lo que convenga saber del servicio y no tenga su propio campo.' },
};

const SECCIONES_2027: { id: SeccionFicha; titulo: string; donde: string }[] = [
  { id: 'identificacion', titulo: 'Identificación', donde: 'Al darlo de alta con **Nuevo**.' },
  { id: 'estatus', titulo: 'Estatus y montos', donde: 'Al darlo de alta, o después con **Editar**.' },
  { id: 'procedimiento', titulo: 'Procedimiento de contratación', donde: 'Con **Editar**, conforme se vayan teniendo las fechas.' },
  { id: 'contrato', titulo: 'Contrato', donde: 'Al registrar el fallo, o después con **Editar**.' },
  { id: 'notas', titulo: 'Observaciones', donde: 'Con **Editar**, cuando haga falta.' },
];

/** Campos de la ficha sin explicación aquí (debe ser siempre []). */
export const camposSinExplicar = (): string[] =>
  CAMPOS_2027.filter((c) => c.seccion !== 'cronograma' && !COMO_2027[c.col]).map((c) => c.col);

const GRUPOS_2027: GrupoDatos[] = [
  ...SECCIONES_2027.map((s): GrupoDatos => ({
    titulo: s.titulo,
    donde: s.donde,
    datos: CAMPOS_2027.filter((c) => c.seccion === s.id && COMO_2027[c.col]).map((c) => ({ dato: c.etiqueta, ...COMO_2027[c.col] })),
  })),
  {
    titulo: 'Lo que no está en la ficha',
    donde: 'Tiene su propio lugar.',
    datos: [
      { dato: 'Monto máximo 2027', como: 'En **Datos del contrato** (al registrar el fallo) o en **Pagos 2027**. Es el mismo dato en los dos lados.' },
      { dato: 'Pagos de cada mes', como: 'En **Pagos 2027 → Registrar pagos**.' },
      { dato: 'Cronograma (Diagrama de Gantt)', como: 'Lo llena solo **Avanzar a …**. En la ficha está hasta abajo, cerrado: ábrelo sólo para corregir una fecha.' },
    ],
  },
];

// ── 2026: lo de la tarjeta y lo de la tabla ─────────────────────────────────

const GRUPOS_2026: GrupoDatos[] = [
  {
    titulo: 'Datos del contrato',
    donde: 'En la tarjeta, con **Completar datos del contrato** (aparece cuando ya está adjudicado).',
    datos: [
      { dato: 'Número de contrato', como: 'Completo, con diagonal y año. Así se liga solo con sus pagos.', ejemplo: 'AIFA-C-LPN-DO-SVS-015/2026' },
      { dato: 'Proveedor', como: 'Razón social completa. Si ya existe, elige la sugerida.' },
      { dato: 'Monto máximo 2026', como: 'Sólo el número; abajo lo ves con formato de pesos.', ejemplo: '19209600' },
      { dato: 'Administrador del contrato', como: 'Nombre completo.' },
      { dato: 'Vigencia: inicio y término', como: 'Primer y último día del contrato. Con el término se calcula el aviso de vencimiento.' },
      { dato: 'Firma del contrato', como: 'Día en que se firmó. No puede ser una fecha futura.' },
      { dato: 'Requisitos para liberar pago', como: 'Palomea garantía de cumplimiento, póliza de responsabilidad civil y garantía de calidad cuando ya tengas cada documento.' },
    ],
  },
  {
    titulo: 'Datos generales',
    donde: 'En **Estatus servicios → Tabla**, con **Editar**.',
    datos: [
      { dato: 'Nombre del servicio', como: 'El nombre completo, tal como va en la contratación.', ejemplo: 'Servicio de mantenimiento a bardas perimetrales' },
      { dato: 'Responsable', como: 'Elígelo de la lista. Sin responsable no le aparece a nadie en su bandeja.' },
      { dato: 'Clave CUCOP', como: 'Sólo números y guiones.', ejemplo: '35102-0003' },
      { dato: 'Subdirección y gerencia', como: 'Escríbelas igual que en los demás servicios, para que las gráficas no las cuenten por separado.' },
      { dato: 'Tipo de servicio', como: 'Elígelo de la lista.' },
      { dato: 'Montos', como: 'El solicitado en el anteproyecto y el de suficiencia presupuestal. Sólo el número.', ejemplo: '1250000' },
    ],
  },
  {
    titulo: 'Procedimiento de contratación',
    donde: 'En **Estatus servicios → Tabla**, con **Editar**.',
    datos: [
      { dato: 'No. de procedimiento', como: 'El número completo, con guiones.', ejemplo: 'LA-08-KDN-008KDN001-N-12-2026' },
      { dato: 'Fechas del procedimiento', como: 'Publicación de convocatoria, visita a las instalaciones, junta de aclaraciones, apertura de proposiciones y, si se pospuso, diferimiento del fallo.' },
      { dato: 'Observación general', como: 'En la columna morada: haz clic, escribe y pulsa **Guardar**. No hace falta **Editar**.' },
    ],
  },
];

// ── Avisos y dudas ──────────────────────────────────────────────────────────

const avisosDe = (anio: AnioGuia): AvisoGuia[] => {
  const nota = anio === 2026 ? 'explica el motivo en **Notas**' : 'explica el motivo en las notas de su **Ficha**';
  return [
    { aviso: 'Proceso sin iniciar', hacer: 'Pulsa **Iniciar proceso** y pon el día en que empezó el anexo técnico.' },
    { aviso: 'Lleva X días en esta fase (lo normal: Y)', hacer: `Si la fase ya terminó, avánzala con su fecha real. Si sigue abierta, ${nota}.` },
    { aviso: 'Sin cambios hace X días', hacer: 'Nadie lo ha actualizado en 15 días o más. Avanza la fase o completa lo que falte.' },
    { aviso: 'Faltan datos: …', hacer: 'Pulsa **Completar datos del contrato** y llena lo que dice el aviso.' },
    { aviso: 'Falta 1 garantía, Faltan 2 garantías…', hacer: 'En la misma ventana, palomea los requisitos para liberar pago que ya tengas.' },
    { aviso: 'Vence en X días / Vigencia vencida', hacer: 'Avisa desde 30 días antes. Si el contrato se amplió, cambia el término de la vigencia en **Datos del contrato**.' },
  ];
};

const dudasDe = (anio: AnioGuia): AvisoGuia[] => [
  {
    aviso: 'Me equivoqué al guardar',
    hacer: anio === 2026
      ? 'Pulsa **Deshacer** en el aviso de abajo (dura 20 segundos). Después, corrígelo en **Estatus servicios → Tabla** con **Editar**: revisa el estatus y las fechas.'
      : 'Pulsa **Deshacer** en el aviso de abajo (dura 20 segundos). Después, corrígelo con **Editar**: el estatus, y las fechas en **Cronograma (Diagrama de Gantt)**.',
  },
  { aviso: 'El servicio se canceló', hacer: 'Pulsa **Avanzar a …** y abajo **Cancelar el servicio…**. Te pide el motivo y lo guarda en sus notas.' },
  { aviso: 'Dice "Sólo lectura"', hacer: 'Es de otro responsable: lo puedes ver, pero no cambiar.' },
  anio === 2026
    ? { aviso: 'No aparece un servicio mío', hacer: 'Falta tu nombre en la columna **Responsable** de **Estatus servicios**. Si no está en la tabla, se agrega ahí con **Agregar fila**.' }
    : { aviso: 'No aparece un servicio mío', hacer: 'Revisa primero la pestaña **Todos**. Si está a nombre de otra persona, pide que cambien el **Responsable GPYC** en su ficha; si no existe, agrégalo con **Nuevo**.' },
];

// ── Las dos guías ───────────────────────────────────────────────────────────

export const GUIAS: Record<AnioGuia, Guia> = {
  2026: {
    anio: 2026,
    resumen: 'En 2026 el **avance** y el **contrato** se llenan aquí, en la tarjeta de cada servicio. Los **datos generales** se llenan en la tabla de **Estatus servicios**.',
    pasos: [
      { titulo: 'Ubica tu servicio', texto: 'Verás una tarjeta por cada servicio donde eres el responsable. Empieza por **Piden atención**: son los que tienen algo pendiente. También puedes usar el buscador.' },
      { titulo: 'Arranca el proceso', texto: 'Si dice "Proceso sin iniciar", pulsa **Iniciar proceso** y pon el día en que empezó la elaboración del anexo técnico.' },
      { titulo: 'Avanza cada vez que termine una fase', texto: 'Pulsa **Avanzar a …** y pon la fecha en que **terminó** la fase actual. El sistema llena solo ese término, el inicio de la siguiente y el estatus.', tip: 'Pon la fecha real aunque la captures días después. No acepta fechas futuras.' },
      { titulo: 'Registra el fallo', texto: 'En la última fase (Publicado Compras MX) el botón dice **Registrar fallo**. Pon la fecha y el servicio pasa a Adjudicado.' },
      { titulo: 'Llena los datos del contrato', texto: 'La ventana se abre sola después del fallo: número de contrato, proveedor, monto máximo, administrador, vigencia, firma y requisitos para liberar pago. Termina con **Guardar datos del contrato**.', tip: '¿Aún no tienes todo? Guarda lo que haya y regresa después con **Completar datos del contrato**.' },
      { titulo: 'Completa lo demás en la tabla', texto: 'Nombre, gerencia, montos, responsable y fechas del procedimiento van en **Estatus servicios → Tabla**: pulsa **Editar**, cambia la celda y, al terminar, **Salir de edición**. Cada celda se guarda sola.' },
      { titulo: 'Deja constancia en Notas', texto: 'Con **Notas** escribes acuerdos, alertas o el motivo de un retraso. Aparecen con su fecha en el Diagrama de Gantt.' },
    ],
    grupos: GRUPOS_2026,
    fases: fasesDe((col) => col),
    avisos: avisosDe(2026),
    dudas: dudasDe(2026),
  },
  2027: {
    anio: 2027,
    resumen: 'En 2027 **todo se llena aquí**, en la ficha de cada servicio o adquisición. Ya no hay tabla de Estatus servicios.',
    pasos: [
      { titulo: 'Revisa que no exista', texto: 'Búscalo en la pestaña **Todos** por nombre, gerencia o número GPyC. Si ya está, pulsa **Editar** en su tarjeta en lugar de darlo de alta otra vez.' },
      { titulo: 'Dalo de alta con Nuevo', texto: 'Pulsa **Nuevo**, elige **Adquisición** o **Servicio** y escribe el nombre. Con eso basta para guardar; lo que ya sepas (gerencia, montos, responsable) ponlo de una vez.', tip: 'Al guardar recibe solo su número interno (GPyC-001, GPyC-002…).' },
      { titulo: 'Avanza cada vez que termine una fase', texto: 'En su tarjeta pulsa **Iniciar proceso** y después **Avanzar a …**, con la fecha en que **terminó** la fase actual. El sistema llena solo el estatus y el cronograma.', tip: 'Pon la fecha real aunque la captures días después. No acepta fechas futuras.' },
      { titulo: 'Pon las fechas del procedimiento', texto: 'Con **Editar**, en la sección Procedimiento de contratación: tipo y número de procedimiento, convocatoria, visita, junta de aclaraciones y apertura. Salen en el calendario de **Seguimiento**.', tip: '¿Se declaró desierta o se canceló? Pulsa **Nueva convocatoria**: la actual pasa al historial con sus fechas y los campos quedan libres para la siguiente.' },
      { titulo: 'Registra el fallo y el contrato', texto: 'En la última fase el botón dice **Registrar fallo**. Al confirmar pasa a Adjudicado y se abre **Datos del contrato**: número, proveedor, monto máximo, administrador, vigencia, firma y requisitos para liberar pago.', tip: '¿Aún no tienes todo? Guarda lo que haya y regresa después con **Completar datos del contrato**.' },
      { titulo: 'Sólo si tuvo más de un contrato', texto: 'Con **Editar**, en la sección Contrato, pulsa **Agregar otro contrato**. No des de alta el servicio otra vez.' },
      { titulo: 'Registra sus pagos en Pagos 2027', texto: 'Ahí se capturan los montos del contrato y lo pagado cada mes. El contrato, el proveedor y la vigencia llegan solos desde aquí.' },
    ],
    grupos: GRUPOS_2027,
    fases: fasesDe((col) => etiquetaFecha2027(col) ?? col),
    avisos: avisosDe(2027),
    dudas: dudasDe(2027),
  },
};
