// P.P.I. — Programas y Proyectos de Inversión.
//
// Cada proyecto (PODA, RED ELÉCTRICA…) tiene su clave de cartera y uno o
// varios componentes. Cada componente lleva su monto, cómo se reparte por año
// (2027-2031), de qué fuente se financia y su avance financiero. Lo que la
// hoja del área calculaba a mano aquí se calcula solo:
//
//   pendiente por adjudicar = autorizado − adjudicado
//   pendiente por ejercer   = autorizado − ejercido
//   pendiente por pagar     = autorizado − pagado
//
// (así cuadran los renglones de RED ELÉCTRICA, ANTIDRONES y MEJORAMIENTO de
// la hoja: autorizado = pendiente por adjudicar = por ejercer = por pagar).

export const ANIOS_PPI = [2027, 2028, 2029, 2030, 2031] as const;
export type AnioPpi = (typeof ANIOS_PPI)[number];

export const FUENTES = [
  { campo: 'fiscal', etiqueta: 'Fiscal' },
  { campo: 'ingresos_propios', etiqueta: 'Ingresos propios' },
  { campo: 'fideicomiso', etiqueta: 'Fideicomiso' },
  { campo: 'otros', etiqueta: 'Otros' },
] as const;

export const AVANCE = [
  { campo: 'autorizado', etiqueta: 'Autorizado' },
  { campo: 'adjudicado', etiqueta: 'Adjudicado' },
  { campo: 'ejercido', etiqueta: 'Ejercido' },
  { campo: 'pagado', etiqueta: 'Pagado' },
] as const;

export const SITUACIONES = [
  'Vigente',
  'En proceso de registro',
  'Pendiente de captura',
  'Pendiente de elaboración',
  'Pendiente de autorización',
] as const;

/** El color de cada situación fija en la lista para elegir. */
export const COLOR_PUNTO_SITUACION: Record<(typeof SITUACIONES)[number], string> = {
  'Vigente': '#10B981',
  'En proceso de registro': '#0EA5E9',
  'Pendiente de captura': '#F59E0B',
  'Pendiente de elaboración': '#F97316',
  'Pendiente de autorización': '#8B5CF6',
};

/** Mensaje si el nombre de una situación nueva no sirve; null si está bien. */
export const validarSituacion = (nombre: string): string | null => {
  const n = nombre.replace(/\s+/g, ' ').trim();
  if (n.length < 2) return 'Escribe el nombre de la opción.';
  if (n.length > 60) return 'Máximo 60 caracteres.';
  const k = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (k === 'todas' || k === 'sin situacion') return `"${n}" ya se usa en los filtros. Escribe otro nombre.`;
  return null;
};

export const CAPITULOS = ['5000', '6000', '5000/6000', '6000/5000'] as const;

export type CampoMonto =
  | 'monto_total' | 'm2027' | 'm2028' | 'm2029' | 'm2030' | 'm2031'
  | (typeof FUENTES)[number]['campo'] | (typeof AVANCE)[number]['campo'];

export const CAMPOS_MONTO: readonly CampoMonto[] = [
  'monto_total', 'm2027', 'm2028', 'm2029', 'm2030', 'm2031',
  ...FUENTES.map((f) => f.campo), ...AVANCE.map((a) => a.campo),
];

export interface Componente {
  id?: number;
  proyecto_id?: number;
  orden: number;
  descripcion: string;
  area_requirente: string | null;
  enlace: string | null;
  monto_total: number;
  m2027: number; m2028: number; m2029: number; m2030: number; m2031: number;
  fiscal: number; ingresos_propios: number; fideicomiso: number; otros: number;
  autorizado: number; adjudicado: number; ejercido: number; pagado: number;
  nota: string | null;
}

export interface Proyecto {
  id?: number;
  orden: number;
  nombre_corto: string;
  nombre: string;
  monto_total: number | null;
  area_requirente: string | null;
  enlace: string | null;
  capitulo_gasto: string | null;
  ramo: string | null;
  programa_presupuestario: string | null;
  fecha_solicitud: string | null;
  numero_solicitud: string | null;
  situacion_clave: string | null;
  clave_cartera: string | null;
  observaciones: string | null;
  componentes: Componente[];
}

/** "$1,250.50", "1250.5", 1250.5 → 1250.5. Vacío o basura → 0. */
export const num = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(String(v ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export const centavos = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const componenteVacio = (orden: number): Componente => ({
  orden, descripcion: '', area_requirente: null, enlace: null, monto_total: 0,
  m2027: 0, m2028: 0, m2029: 0, m2030: 0, m2031: 0,
  fiscal: 0, ingresos_propios: 0, fideicomiso: 0, otros: 0,
  autorizado: 0, adjudicado: 0, ejercido: 0, pagado: 0, nota: null,
});

export const proyectoVacio = (orden: number): Proyecto => ({
  orden, nombre_corto: '', nombre: '', monto_total: null, area_requirente: null, enlace: null,
  capitulo_gasto: '5000', ramo: '007', programa_presupuestario: 'E014', fecha_solicitud: null,
  numero_solicitud: null, situacion_clave: 'Pendiente de captura', clave_cartera: null, observaciones: null,
  componentes: [componenteVacio(1)],
});

/** Lo que regresa la base (numeric llega como texto) ya en números. */
export const normalizarComponente = (c: any): Componente => ({
  ...componenteVacio(num(c.orden) || 1),
  ...c,
  ...Object.fromEntries(CAMPOS_MONTO.map((k) => [k, num(c[k])])),
});

// ── Cuentas ─────────────────────────────────────────────────────────────────

export const pendientes = (c: Pick<Componente, 'autorizado' | 'adjudicado' | 'ejercido' | 'pagado'>) => ({
  porAdjudicar: centavos(c.autorizado - c.adjudicado),
  porEjercer: centavos(c.autorizado - c.ejercido),
  porPagar: centavos(c.autorizado - c.pagado),
});

export const sumaAnios = (c: Componente) => centavos(ANIOS_PPI.reduce((s, a) => s + c[`m${a}` as const], 0));
export const sumaFuentes = (c: Componente) => centavos(FUENTES.reduce((s, f) => s + c[f.campo], 0));

export interface TotalesPpi {
  monto: number;
  porAnio: Record<AnioPpi, number>;
  fuentes: Record<(typeof FUENTES)[number]['campo'], number>;
  autorizado: number; adjudicado: number; ejercido: number; pagado: number;
  porAdjudicar: number; porEjercer: number; porPagar: number;
}

export const totales = (componentes: readonly Componente[]): TotalesPpi => {
  const t = (k: CampoMonto) => centavos(componentes.reduce((s, c) => s + c[k], 0));
  const r = {
    monto: t('monto_total'),
    porAnio: Object.fromEntries(ANIOS_PPI.map((a) => [a, t(`m${a}` as CampoMonto)])) as Record<AnioPpi, number>,
    fuentes: Object.fromEntries(FUENTES.map((f) => [f.campo, t(f.campo)])) as TotalesPpi['fuentes'],
    autorizado: t('autorizado'), adjudicado: t('adjudicado'), ejercido: t('ejercido'), pagado: t('pagado'),
  };
  return {
    ...r,
    porAdjudicar: centavos(r.autorizado - r.adjudicado),
    porEjercer: centavos(r.autorizado - r.ejercido),
    porPagar: centavos(r.autorizado - r.pagado),
  };
};

/** Lo que a un componente le falta repartir por año (redondeos de menos de $1 no cuentan). */
export const faltaRepartir = (c: Componente) => {
  const d = centavos(c.monto_total - sumaAnios(c));
  return d >= 1 ? d : 0;
};

export interface DesgloseProyecto {
  proyecto: Proyecto;
  monto: number;
  componentes: { componente: Componente; monto: number }[];
}

/**
 * De dónde sale lo de una barra de "Inversión por año": qué proyectos y qué
 * componentes aportan a ese año ('sin' = lo que falta repartir), de mayor a menor.
 */
export const desgloseAnio = (proyectos: readonly Proyecto[], anio: AnioPpi | 'sin'): DesgloseProyecto[] =>
  proyectos
    .map((proyecto) => {
      const componentes = proyecto.componentes
        .map((componente) => ({ componente, monto: anio === 'sin' ? faltaRepartir(componente) : componente[`m${anio}` as const] }))
        .filter((x) => x.monto > 0)
        .sort((a, b) => b.monto - a.monto);
      return { proyecto, monto: centavos(componentes.reduce((s, x) => s + x.monto, 0)), componentes };
    })
    .filter((d) => d.monto > 0)
    .sort((a, b) => b.monto - a.monto);

/** Lo que el monto total del proyecto difiere de la suma de sus componentes (redondeos de menos de $1 no cuentan). */
export const diferenciaProyecto = (p: Pick<Proyecto, 'monto_total' | 'componentes'>) => {
  if (p.monto_total === null) return 0;
  const d = centavos(p.monto_total - totales(p.componentes).monto);
  return Math.abs(d) < 1 ? 0 : d;
};

// ── Revisión ────────────────────────────────────────────────────────────────

export interface AvisoPpi { nivel: 'error' | 'aviso'; texto: string; componente?: number }

/** Errores (no deja guardar) y avisos (deja guardar). Redondeos de menos de $1 no cuentan. */
export const revisarProyecto = (p: Proyecto): AvisoPpi[] => {
  const a: AvisoPpi[] = [];
  if (p.nombre_corto.trim().length < 2) a.push({ nivel: 'error', texto: 'Escribe el nombre corto del proyecto.' });
  if (p.nombre.trim().length < 3) a.push({ nivel: 'error', texto: 'Escribe el nombre del proyecto.' });
  if (!p.componentes.length) a.push({ nivel: 'error', texto: 'El proyecto necesita al menos un componente.' });
  p.componentes.forEach((c, i) => {
    const n = i + 1;
    const nombre = c.descripcion.trim() || `Componente ${n}`;
    if (c.descripcion.trim().length < 2) a.push({ nivel: 'error', texto: `Componente ${n}: escribe qué es.`, componente: i });
    if (CAMPOS_MONTO.some((k) => c[k] < 0)) a.push({ nivel: 'error', texto: `${nombre}: no puede haber montos negativos.`, componente: i });
    const anios = sumaAnios(c);
    if (anios > 0 && Math.abs(anios - c.monto_total) >= 1) {
      a.push({ nivel: 'aviso', texto: `${nombre}: lo repartido por año (${fmt(anios)}) no da el monto total (${fmt(c.monto_total)}).`, componente: i });
    }
    const fuentes = sumaFuentes(c);
    if (fuentes - c.monto_total >= 1) a.push({ nivel: 'aviso', texto: `${nombre}: las fuentes de financiamiento suman más que el monto.`, componente: i });
    if (c.adjudicado - c.autorizado >= 1) a.push({ nivel: 'aviso', texto: `${nombre}: lo adjudicado supera lo autorizado.`, componente: i });
    if (c.pagado - c.ejercido >= 1) a.push({ nivel: 'aviso', texto: `${nombre}: lo pagado supera lo ejercido.`, componente: i });
  });
  const d = diferenciaProyecto(p);
  if (d) a.push({ nivel: 'aviso', texto: `El monto total del PPI (${fmt(p.monto_total ?? 0)}) no coincide con la suma de sus componentes (${fmt(totales(p.componentes).monto)}).` });
  return a;
};

// ── Formato ─────────────────────────────────────────────────────────────────

export const fmt = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

/** $155.9 M, $2.6 M, $336.8 mil — para tarjetas y gráficas. */
export const fmtCorto = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `$${(n / 1e6).toLocaleString('es-MX', { maximumFractionDigits: 1 })} M`;
  if (a >= 1e3) return `$${(n / 1e3).toLocaleString('es-MX', { maximumFractionDigits: 1 })} mil`;
  return fmt(n);
};

export const tieneClave = (p: Pick<Proyecto, 'clave_cartera'>) => !!p.clave_cartera && !/^sin clave$/i.test(p.clave_cartera.trim());
