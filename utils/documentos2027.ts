// Documentos 2027: el control consecutivo de los documentos que elabora la
// Gerencia de Proyectos y Concursos (memorándums, oficios, tarjetas…).
//
// Cada documento recibe su número de control interno al darse de alta:
// AIFA/DO/GPyC/0001, 0002… Lo asigna la base (tabla documentos_2027), no el
// navegador, para que dos personas pidiendo número a la vez no choquen.
// Aquí vive sólo la lógica pura: catálogos, formatos, sugerencias y
// validación del formulario.

export const ANIO_DOCUMENTOS = 2027;
export const PREFIJO_CONTROL = 'AIFA/DO/GPyC/';

export const TIPOS_DOCUMENTO = ['Memorándum', 'Tarjeta Informativa', 'Oficio', 'Constancia de no duplicidad'] as const;

export const OTRO = 'Otro';
export const NA = 'N/A';

export interface Documento2027 {
  id: number;
  consecutivo: number;
  no_control: string;
  tipo_documento: string;
  fecha_elaboracion: string; // yyyy-mm-dd
  asunto: string;
  servicio_id: number | null;
  servicio_texto: string | null;
  destinatario: string;
  no_empleado: string | null;
  elaboro: string;
  reviso: string | null;
  observacion: string | null;
  estado: 'Vigente' | 'Anulado';
  created_at?: string;
}

/** 5 → "AIFA/DO/GPyC/0005". */
export const formatoControl = (n: number) => `${PREFIJO_CONTROL}${String(n).padStart(4, '0')}`;

/** El número que probablemente tocará al siguiente (lo asigna la base al guardar). */
export const siguienteConsecutivo = (docs: readonly Pick<Documento2027, 'consecutivo'>[]) =>
  docs.reduce((m, d) => Math.max(m, d.consecutivo || 0), 0) + 1;

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const clave = (s: string) => sinAcentos(s).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Siglas de un nombre: "Daniela Elizabeth Mercado Islas" → "DEMI". Se saltan
 * partículas ("de", "la", "del"…), como se acostumbra en las rúbricas.
 */
export const siglas = (nombre: string): string => {
  const PARTICULAS = new Set(['de', 'la', 'del', 'las', 'los', 'y', 'e', 'van', 'von', 'da', 'di']);
  return nombre
    .split(/\s+/)
    .filter((p) => p && !PARTICULAS.has(clave(p)))
    .map((p) => sinAcentos(p).charAt(0).toUpperCase())
    .join('');
};

/** "GPyC-001: Servicio de poda…", como se lista en "No. de servicio/adquisición". */
export const etiquetaServicio = (folio: string | null | undefined, nombre: string | null | undefined) => {
  const f = String(folio ?? '').trim();
  const n = String(nombre ?? '').trim();
  return f && n ? `${f}: ${n}` : f || n || NA;
};

// ── Destinatarios ───────────────────────────────────────────────────────────

export type GrupoDestinatario = 'Direcciones' | 'Subdirecciones' | 'Gerencias' | 'Unidades y otras áreas';
export const GRUPOS_DESTINATARIO: readonly GrupoDestinatario[] = ['Direcciones', 'Subdirecciones', 'Gerencias', 'Unidades y otras áreas'];

export const grupoDe = (area: string): GrupoDestinatario => {
  const k = clave(area);
  if (k.startsWith('direccion')) return 'Direcciones';
  if (k.startsWith('subdireccion')) return 'Subdirecciones';
  if (k.startsWith('gerencia') || k.startsWith('gcia')) return 'Gerencias';
  return 'Unidades y otras áreas';
};

/** Áreas que aparecen en el ejemplo del área; las demás se toman de los datos. */
export const DESTINATARIOS_BASE = [
  'Dirección General',
  'Dirección de Administración',
  'Dirección de Operación',
  'Órgano Interno de Control',
  'Unidad de Transparencia',
] as const;

/**
 * La lista para elegir destinatario: la base, las subdirecciones y gerencias
 * que ya están en los servicios, y los destinatarios que ya se usaron
 * ("Otro" que alguien escribió queda disponible para los demás). Sin
 * repetidos aunque cambien mayúsculas o acentos, y agrupada.
 */
export const listaDestinatarios = (...fuentes: readonly (readonly (string | null | undefined)[])[]): Record<GrupoDestinatario, string[]> => {
  const vistos = new Map<string, string>();
  for (const f of fuentes) {
    for (const v of f) {
      const t = String(v ?? '').replace(/\s+/g, ' ').trim();
      if (!t || /^(n\/?a|na|-+|sin .*)$/i.test(t)) continue;
      if (!vistos.has(clave(t))) vistos.set(clave(t), t);
    }
  }
  const r = Object.fromEntries(GRUPOS_DESTINATARIO.map((g) => [g, [] as string[]])) as Record<GrupoDestinatario, string[]>;
  [...vistos.values()].forEach((a) => r[grupoDe(a)].push(a));
  GRUPOS_DESTINATARIO.forEach((g) => r[g].sort((a, b) => a.localeCompare(b, 'es')));
  return r;
};

// ── Formulario ──────────────────────────────────────────────────────────────

export interface FormaDocumento {
  tipo: string;          // uno de TIPOS_DOCUMENTO u OTRO
  tipoOtro: string;
  fecha: string;         // yyyy-mm-dd
  asunto: string;
  servicioId: string;    // '' = N/A
  destinatario: string;  // de la lista u OTRO
  destinatarioOtro: string;
  noEmpleado: string;
  elaboro: string;
  reviso: string;
  observacion: string;
}

/** Hoy si estamos en 2027; si no, el 1 de enero de 2027 (el control arranca ese día). */
export const fechaPorOmision = (hoy = new Date()) => {
  if (hoy.getFullYear() !== ANIO_DOCUMENTOS) return `${ANIO_DOCUMENTOS}-01-01`;
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
};

export const formaVacia = (o: { elaboro?: string; noEmpleado?: string; reviso?: string } = {}): FormaDocumento => ({
  tipo: '', tipoOtro: '', fecha: fechaPorOmision(), asunto: '', servicioId: '', destinatario: '', destinatarioOtro: '',
  noEmpleado: o.noEmpleado ?? '', elaboro: o.elaboro ?? '', reviso: o.reviso ?? '', observacion: '',
});

const limpio = (s: string) => s.replace(/\s+/g, ' ').trim();

export const tipoFinal = (f: Pick<FormaDocumento, 'tipo' | 'tipoOtro'>) => (f.tipo === OTRO ? limpio(f.tipoOtro) : f.tipo);
export const destinatarioFinal = (f: Pick<FormaDocumento, 'destinatario' | 'destinatarioOtro'>) =>
  f.destinatario === OTRO ? limpio(f.destinatarioOtro) : f.destinatario;

/** Errores por campo, en palabras. Vacío si todo está bien. */
export const validarDocumento = (f: FormaDocumento): Partial<Record<keyof FormaDocumento, string>> => {
  const e: Partial<Record<keyof FormaDocumento, string>> = {};
  if (!f.tipo) e.tipo = 'Elige el tipo de documento.';
  else if (f.tipo === OTRO && limpio(f.tipoOtro).length < 2) e.tipoOtro = 'Escribe qué tipo de documento es.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha)) e.fecha = 'Elige la fecha de elaboración.';
  else if (!f.fecha.startsWith(`${ANIO_DOCUMENTOS}-`)) e.fecha = `La fecha tiene que ser de ${ANIO_DOCUMENTOS}.`;
  if (limpio(f.asunto).length < 3) e.asunto = 'Escribe el asunto del documento.';
  if (!f.destinatario) e.destinatario = 'Elige a quién va dirigido.';
  else if (f.destinatario === OTRO && limpio(f.destinatarioOtro).length < 3) e.destinatarioOtro = 'Escribe a quién va dirigido.';
  if (limpio(f.elaboro).length < 3) e.elaboro = 'Escribe quién elaboró el documento.';
  if (f.noEmpleado.trim() && !/^\d{1,8}$/.test(f.noEmpleado.trim())) e.noEmpleado = 'El número de empleado lleva sólo números.';
  if (f.reviso.trim() && !/^[A-ZÑ]{2,10}$/.test(limpio(f.reviso).toUpperCase())) e.reviso = 'Sólo las siglas, de 2 a 10 letras (ej. DEMI).';
  return e;
};

/** Lo que se guarda en documentos_2027 (sin consecutivo: lo pone la base). */
export const registroDocumento = (f: FormaDocumento, servicioTexto: string | null) => ({
  tipo_documento: tipoFinal(f),
  fecha_elaboracion: f.fecha,
  asunto: limpio(f.asunto),
  servicio_id: f.servicioId ? Number(f.servicioId) : null,
  servicio_texto: f.servicioId ? servicioTexto : NA,
  destinatario: destinatarioFinal(f),
  no_empleado: f.noEmpleado.trim() || null,
  elaboro: limpio(f.elaboro),
  reviso: limpio(f.reviso).toUpperCase() || null,
  observacion: limpio(f.observacion) || null,
});

/** Un documento guardado, de vuelta al formulario (para que el superadmin lo corrija). */
export const formaDe = (d: Documento2027, destinatariosConocidos: readonly string[]): FormaDocumento => {
  const esTipo = (TIPOS_DOCUMENTO as readonly string[]).includes(d.tipo_documento);
  const esDest = destinatariosConocidos.includes(d.destinatario);
  return {
    tipo: esTipo ? d.tipo_documento : OTRO,
    tipoOtro: esTipo ? '' : d.tipo_documento,
    fecha: String(d.fecha_elaboracion).slice(0, 10),
    asunto: d.asunto,
    servicioId: d.servicio_id ? String(d.servicio_id) : '',
    destinatario: esDest ? d.destinatario : OTRO,
    destinatarioOtro: esDest ? '' : d.destinatario,
    noEmpleado: d.no_empleado ?? '',
    elaboro: d.elaboro,
    reviso: d.reviso ?? '',
    observacion: d.observacion ?? '',
  };
};

// ── Personas ────────────────────────────────────────────────────────────────

export interface PersonaDoc { nombre: string; noEmpleado: string; jefe: string | null }

/** Busca a la persona por nombre (sin acentos ni mayúsculas) o por número de empleado. */
export const buscarPersona = (personas: readonly PersonaDoc[], q: { nombre?: string; noEmpleado?: string }) => {
  if (q.noEmpleado?.trim()) {
    const n = q.noEmpleado.trim().replace(/^0+/, '');
    const p = personas.find((x) => x.noEmpleado.replace(/^0+/, '') === n);
    if (p) return p;
  }
  if (q.nombre?.trim()) {
    const k = clave(q.nombre);
    return personas.find((x) => clave(x.nombre) === k) ?? null;
  }
  return null;
};

/** Siglas del jefe inmediato de esa persona (lo que va en "Revisó"). */
export const revisoSugerido = (p: PersonaDoc | null) => (p?.jefe ? siglas(p.jefe) : '');
