// Pagos 2027: lo que se paga a cada contrato, mes por mes.
//
// Cada servicio de 2027 (estatus_2027) es un contrato. De ahí se heredan su
// número interno, nombre, estatus, proveedor, número de contrato, montos y
// vigencia: no se capturan dos veces. Aquí sólo vive lo de pagos:
//
//   · pagos_2027_contrato: un renglón por servicio (tipo de contrato, montos
//     mínimo / adjudicado / P.A.A.A.S., factor del anexo administrativo y
//     observaciones). El monto máximo es la columna "Monto Máximo 2027" del
//     propio servicio, para que haya un solo número.
//   · pagos_2027_mensual: un renglón por servicio y mes con lo programado en
//     el calendario de pagos y lo que se pagó, desglosado en preventivos,
//     correctivos detectados, correctivos y deductivas.
//
// Las cuentas son las de la hoja del área:
//   pagado del mes   = preventivos + correctivos detectados + correctivos − deductivas
//   remanente del mes = programado − pagado − deductivas
//   total pagado      = suma de lo pagado
//   saldo restante    = monto del contrato − total pagado − deductivas
//   avance            = (total pagado + deductivas) ÷ monto del contrato
//   remanente         = suma de los remanentes de los meses
// La deductiva no se paga, pero ya se facturó: no es saldo pendiente. Es la
// misma regla que Pagos 2026 (utils/deductivas.ts).

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const;
export const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'] as const;

export const ANIO_PAGOS = 2027;

/** Las cuatro partidas que forman lo pagado, en el orden de la hoja. */
export const PARTIDAS = [
  { campo: 'preventivos', etiqueta: 'Preventivos', signo: 1 },
  { campo: 'correctivos_detectados', etiqueta: 'Correctivos detectados', signo: 1 },
  { campo: 'correctivos', etiqueta: 'Correctivos', signo: 1 },
  { campo: 'deductivas', etiqueta: 'Deductivas', signo: -1 },
] as const;

export type CampoMes = 'programado' | (typeof PARTIDAS)[number]['campo'];
export const CAMPOS_MES: readonly CampoMes[] = ['programado', ...PARTIDAS.map((p) => p.campo)];

export interface PagoMes {
  servicio_id: number;
  mes: number; // 1-12
  programado: number;
  preventivos: number;
  correctivos_detectados: number;
  correctivos: number;
  deductivas: number;
}

export type TipoContrato = 'Abierto' | 'Cerrado';

export interface ContratoPagos {
  servicio_id: number;
  tipo_contrato: TipoContrato | null;
  monto_paaas: number | null;
  monto_adjudicado: number | null;
  monto_minimo: number | null;
  factor: string | null;
  observaciones: string | null;
}

export const COLUMNA_MAXIMO = 'Monto Máximo 2027';

// ── Números ─────────────────────────────────────────────────────────────────

/** "$1,250.50", "1250.5", 1250.5 → 1250.5. Vacío o basura → null. */
export const aNumero = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = String(v).replace(/[$,\s]/g, '').trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/** Redondeo a centavos sin el error de coma flotante (0.1 + 0.2). */
export const centavos = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const mesVacio = (servicio_id: number, mes: number): PagoMes => ({
  servicio_id, mes, programado: 0, preventivos: 0, correctivos_detectados: 0, correctivos: 0, deductivas: 0,
});

/** Los 12 meses de un servicio, con ceros donde no hay renglón. */
export const mesesDe = (servicio_id: number, filas: readonly PagoMes[]): PagoMes[] =>
  MESES.map((_, i) => {
    const f = filas.find((x) => x.servicio_id === servicio_id && x.mes === i + 1);
    return f
      ? { ...mesVacio(servicio_id, i + 1), ...Object.fromEntries(CAMPOS_MES.map((c) => [c, aNumero(f[c]) ?? 0])) }
      : mesVacio(servicio_id, i + 1);
  });

export const pagadoMes = (m: Pick<PagoMes, 'preventivos' | 'correctivos_detectados' | 'correctivos' | 'deductivas'>) =>
  centavos(m.preventivos + m.correctivos_detectados + m.correctivos - m.deductivas);

/** Lo pagado más la deductiva: lo que ya quedó cubierto de lo programado. */
export const cubiertoMes = (m: PagoMes) => centavos(pagadoMes(m) + m.deductivas);

export const remanenteMes = (m: PagoMes) => centavos(m.programado - cubiertoMes(m));

export const mesConDatos = (m: PagoMes) => CAMPOS_MES.some((c) => m[c] !== 0);

/**
 * El monto contra el que se mide el avance: el máximo en un contrato
 * abierto, el adjudicado en uno cerrado. Sin tipo, el que haya.
 */
export const montoContrato = (maximo: number | null, c: Pick<ContratoPagos, 'tipo_contrato' | 'monto_adjudicado'> | null): number | null => {
  const adjudicado = c?.monto_adjudicado ?? null;
  if (c?.tipo_contrato === 'Cerrado') return adjudicado ?? maximo;
  if (c?.tipo_contrato === 'Abierto') return maximo ?? adjudicado;
  return maximo ?? adjudicado;
};

export interface ResumenPagos {
  monto: number | null;
  programado: number;
  pagado: number;
  /** Deductivas del año: no se pagan, pero tampoco son saldo. */
  deductivas: number;
  remanente: number;
  saldo: number | null;
  /** 0-1, o null sin monto. */
  avance: number | null;
  mesesCapturados: number;
}

export const resumenPagos = (meses: readonly PagoMes[], monto: number | null): ResumenPagos => {
  const programado = centavos(meses.reduce((s, m) => s + m.programado, 0));
  const pagado = centavos(meses.reduce((s, m) => s + pagadoMes(m), 0));
  const deductivas = centavos(meses.reduce((s, m) => s + m.deductivas, 0));
  const remanente = centavos(meses.reduce((s, m) => s + remanenteMes(m), 0));
  return {
    monto,
    programado,
    pagado,
    deductivas,
    remanente,
    saldo: monto !== null ? centavos(monto - pagado - deductivas) : null,
    avance: monto ? (pagado + deductivas) / monto : null,
    mesesCapturados: meses.filter(mesConDatos).length,
  };
};

// ── Vigencia ────────────────────────────────────────────────────────────────

/** Meses de 2027 (1-12) que cubre la vigencia. Sin fechas: todos. */
export const mesesVigencia = (inicio: Date | null, termino: Date | null, anio = ANIO_PAGOS): number[] => {
  const ini = inicio && inicio.getFullYear() === anio ? inicio.getMonth() + 1 : inicio && inicio.getFullYear() > anio ? 13 : 1;
  const fin = termino && termino.getFullYear() === anio ? termino.getMonth() + 1 : termino && termino.getFullYear() < anio ? 0 : 12;
  const r: number[] = [];
  for (let m = Math.max(1, ini); m <= Math.min(12, fin); m++) r.push(m);
  return r;
};

/**
 * Reparte un monto en partes iguales entre los meses, en centavos exactos:
 * lo que sobra del redondeo se va al último mes para que la suma cuadre.
 */
export const repartir = (monto: number, meses: readonly number[]): Record<number, number> => {
  if (!meses.length || monto <= 0) return {};
  const base = Math.floor((monto * 100) / meses.length) / 100;
  const r: Record<number, number> = {};
  meses.forEach((m) => { r[m] = base; });
  r[meses[meses.length - 1]] = centavos(monto - base * (meses.length - 1));
  return r;
};

// ── Validación ──────────────────────────────────────────────────────────────

export interface Aviso { nivel: 'error' | 'aviso'; texto: string; mes?: number }

/**
 * Errores (no deja guardar) y avisos (deja guardar, pero conviene revisar).
 */
export const revisarPagos = (
  meses: readonly PagoMes[],
  monto: number | null,
  vigencia: readonly number[],
  c: Pick<ContratoPagos, 'tipo_contrato' | 'monto_minimo'> & { maximo: number | null },
): Aviso[] => {
  const a: Aviso[] = [];
  meses.forEach((m) => {
    const nombre = MESES[m.mes - 1];
    if (CAMPOS_MES.some((k) => m[k] < 0)) a.push({ nivel: 'error', texto: `${nombre}: no puede haber cantidades negativas.`, mes: m.mes });
    else if (pagadoMes(m) < 0) a.push({ nivel: 'error', texto: `${nombre}: las deductivas no pueden ser mayores que lo pagado.`, mes: m.mes });
    if (mesConDatos(m) && !vigencia.includes(m.mes)) a.push({ nivel: 'aviso', texto: `${nombre} queda fuera de la vigencia del contrato.`, mes: m.mes });
  });
  if (c.monto_minimo !== null && c.maximo !== null && c.monto_minimo > c.maximo) {
    a.push({ nivel: 'error', texto: 'El monto mínimo no puede ser mayor que el máximo.' });
  }
  const r = resumenPagos(meses, monto);
  if (monto !== null && r.programado > monto + 0.005) a.push({ nivel: 'aviso', texto: 'Lo programado en el año supera el monto del contrato.' });
  if (monto !== null && r.pagado + r.deductivas > monto + 0.005) a.push({ nivel: 'aviso', texto: r.deductivas > 0 ? 'Lo pagado más las deductivas supera el monto del contrato.' : 'Lo pagado supera el monto del contrato.' });
  return a;
};

// ── Qué cambió ──────────────────────────────────────────────────────────────

/** Los meses que hay que guardar: sólo los que cambiaron respecto a lo que había. */
export const mesesCambiados = (antes: readonly PagoMes[], ahora: readonly PagoMes[]): PagoMes[] =>
  ahora.filter((m) => {
    const a = antes.find((x) => x.mes === m.mes);
    return !a || CAMPOS_MES.some((k) => centavos(a[k]) !== centavos(m[k]));
  });

export const formatoMoneda = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

export const formatoPct = (p: number | null) => (p === null ? '—' : `${Math.round(p * 100)}%`);
