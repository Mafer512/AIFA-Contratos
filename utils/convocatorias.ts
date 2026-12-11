// Convocatorias de un servicio o adquisición de 2027.
//
// La convocatoria vigente vive en estatus_2027, en los campos de la sección
// Procedimiento de contratación. Si se declara desierta o se cancela y hay
// que lanzar otra, "Nueva convocatoria" guarda esos datos en
// convocatorias_2027 (la 1ª, la 2ª…) y deja los campos libres para la nueva.
// Así el historial no se pierde y el Gantt, el calendario y los avisos siguen
// leyendo la vigente donde siempre.

import { parseFechaFlexible } from './fichaServicio.ts';
import type { ValoresFicha } from './servicio2027.ts';

export interface Convocatoria {
  id: string;
  servicio_id: number;
  numero: number;
  motivo: string | null;
  tipo_procedimiento: string | null;
  no_procedimiento: string | null;
  publicacion: string | null;
  visita: string | null;
  junta: string | null;
  apertura: string | null;
  fallo: string | null;
  diferimiento: string | null;
  created_at?: string;
}

type CampoConvocatoria = Exclude<keyof Convocatoria, 'id' | 'servicio_id' | 'numero' | 'motivo' | 'created_at'>;

/** Columna de estatus_2027 → campo del historial, en el orden de la ficha. */
export const CAMPOS_CONVOCATORIA: ReadonlyArray<{ col: string; campo: CampoConvocatoria; etiqueta: string; fecha: boolean }> = [
  { col: 'Tipo de procedimiento', campo: 'tipo_procedimiento', etiqueta: 'Tipo de procedimiento', fecha: false },
  { col: 'No. de Procedimiento de contratación', campo: 'no_procedimiento', etiqueta: 'Número de procedimiento', fecha: false },
  { col: 'Publicación de Convocatoria', campo: 'publicacion', etiqueta: 'Publicación de convocatoria', fecha: true },
  { col: 'Visita a las instalaciones', campo: 'visita', etiqueta: 'Visita a las instalaciones', fecha: true },
  { col: 'Junta de Aclaraciones', campo: 'junta', etiqueta: 'Junta de aclaraciones', fecha: true },
  { col: 'Apertura de Proposiciones', campo: 'apertura', etiqueta: 'Apertura de proposiciones', fecha: true },
  { col: 'Fecha fallo', campo: 'fallo', etiqueta: 'Fallo', fecha: true },
  { col: 'Diferimiento de fallo', campo: 'diferimiento', etiqueta: 'Diferimiento del fallo', fecha: true },
];

/** Se queda en la nueva convocatoria: casi siempre se repite el mismo tipo. */
export const SE_CONSERVA = 'Tipo de procedimiento';

export const MOTIVOS = ['Desierta', 'Cancelada', 'Sin propuestas solventes'] as const;

/** 1 → "1ª convocatoria". */
export const tituloConvocatoria = (n: number) => `${n}ª convocatoria`;

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Como viene de la base. */
export const limpiarConvocatoria = (x: Record<string, any>): Convocatoria => ({
  ...(x as Convocatoria),
  servicio_id: Number(x.servicio_id),
  numero: Number(x.numero) || 0,
});

/** Las anteriores de un servicio, de la 1ª en adelante. */
export const convocatoriasDe = (servicioId: number, todas: readonly Convocatoria[]) =>
  todas.filter((c) => c.servicio_id === servicioId).sort((a, b) => a.numero - b.numero);

/** ¿La convocatoria vigente ya tiene algo capturado? Si no, no hay qué guardar. */
export const hayConvocatoria = (valores: ValoresFicha) =>
  CAMPOS_CONVOCATORIA.some(({ col }) => col !== SE_CONSERVA && texto(valores[col]));

/**
 * Pasa la vigente al historial: el renglón que se guarda y los valores con
 * que queda la ficha (todo en blanco, salvo el tipo de procedimiento).
 */
export const archivarConvocatoria = (
  valores: ValoresFicha,
  o: { id: string; servicioId: number; numero: number; motivo: string },
): { convocatoria: Convocatoria; valores: ValoresFicha } => {
  const convocatoria: Convocatoria = {
    id: o.id,
    servicio_id: o.servicioId,
    numero: o.numero,
    motivo: o.motivo.trim() || null,
    tipo_procedimiento: null, no_procedimiento: null, publicacion: null, visita: null,
    junta: null, apertura: null, fallo: null, diferimiento: null,
  };
  const siguientes: ValoresFicha = { ...valores };
  for (const { col, campo, fecha } of CAMPOS_CONVOCATORIA) {
    const v = texto(valores[col]);
    convocatoria[campo] = fecha ? (parseFechaFlexible(v) ? v : null) : (v || null);
    if (col !== SE_CONSERVA && col in siguientes) siguientes[col] = '';
  }
  return { convocatoria, valores: siguientes };
};

/** "15/03/2027" para mostrar. */
export const fechaCorta = (iso: string | null) => {
  const d = iso ? parseFechaFlexible(iso) : null;
  return d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` : '';
};

/** Las fechas que van al calendario de Seguimiento, con la columna de su color. */
export const FECHAS_CONVOCATORIA = CAMPOS_CONVOCATORIA.filter((c) => c.fecha);
