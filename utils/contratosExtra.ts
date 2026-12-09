// Contratos adicionales de un servicio o adquisición de 2027.
//
// Lo normal es un contrato por servicio: el principal, que vive en
// estatus_2027 (y sus pagos en pagos_2027_*). Algunos servicios tienen más de
// uno en el año; los demás viven en contratos_extra_2027 y sus pagos en
// contratos_extra_2027_mensual. En pantalla el principal es el "Contrato 1" y
// los adicionales siguen en orden: "Contrato 2", "Contrato 3"…
//
// Se capturan en dos lugares y son el mismo dato: en la ficha de Mis servicios
// 2027 (proveedor, número, vigencia y requisitos) y en la de Pagos 2027
// (además, montos y pagos por mes).

import { parseFechaFlexible } from './fichaServicio.ts';
import { cambiosFicha, valorGuardar, valoresIniciales, type CampoFicha, type ValoresFicha } from './servicio2027.ts';
import {
  aNumero, centavos, mesesDe, mesesCambiados, pagadoMes, resumenPagos, mesVacio, CAMPOS_MES, MESES,
  type ContratoPagos, type PagoMes, type ResumenPagos,
} from './pagos2027.ts';

export interface ContratoExtra extends Omit<ContratoPagos, 'servicio_id'> {
  id: string;
  servicio_id: number;
  orden: number;
  proveedor: string | null;
  no_contrato: string | null;
  fecha_firma: string | null;
  vigencia_inicio: string | null;
  vigencia_termino: string | null;
  garantia_cumplimiento: boolean;
  poliza_rc: boolean;
  garantia_calidad: boolean;
  monto_maximo: number | null;
}

/** Lo pagado a un contrato adicional en un mes. */
export type PagoMesExtra = Omit<PagoMes, 'servicio_id'> & { contrato_id: string };

/** Los mismos campos que la sección Contrato del servicio, con sus columnas. */
export const CAMPOS_CONTRATO_EXTRA: readonly CampoFicha[] = [
  { col: 'proveedor', etiqueta: 'Proveedor', tipo: 'texto', seccion: 'contrato', ancho: 'completo', placeholder: 'Razón social' },
  { col: 'no_contrato', etiqueta: 'Número de contrato', tipo: 'alfanumerico', seccion: 'contrato', placeholder: 'AIFA-C-LPN-DO-SVS-015/2027' },
  { col: 'fecha_firma', etiqueta: 'Fecha de firma de contrato', tipo: 'fecha', seccion: 'contrato' },
  { col: 'vigencia_inicio', etiqueta: 'Vigencia: inicio', tipo: 'fecha', seccion: 'contrato' },
  { col: 'vigencia_termino', etiqueta: 'Vigencia: término', tipo: 'fecha', seccion: 'contrato' },
  { col: 'garantia_cumplimiento', etiqueta: 'Garantía de cumplimiento', tipo: 'casilla', seccion: 'contrato' },
  { col: 'poliza_rc', etiqueta: 'Póliza de responsabilidad civil', tipo: 'casilla', seccion: 'contrato' },
  { col: 'garantia_calidad', etiqueta: 'Garantía de calidad', tipo: 'casilla', seccion: 'contrato' },
];

/** Como viene de la base: los montos (numeric) llegan como texto. */
export const limpiarContratoExtra = (x: Record<string, any>): ContratoExtra => ({
  ...(x as ContratoExtra),
  servicio_id: Number(x.servicio_id),
  orden: Number(x.orden) || 0,
  monto_maximo: aNumero(x.monto_maximo),
  monto_minimo: aNumero(x.monto_minimo),
  monto_adjudicado: aNumero(x.monto_adjudicado),
  monto_paaas: aNumero(x.monto_paaas),
});

/** Los adicionales de un servicio, en orden (Contrato 2, 3…). */
export const contratosExtraDe = (servicioId: number, todos: readonly ContratoExtra[]): ContratoExtra[] =>
  todos.filter((c) => c.servicio_id === servicioId).sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id));

/** El primer adicional es el contrato 2: el 1 es el del servicio. */
export const tituloContrato = (indiceExtra: number) => `Contrato ${indiceExtra + 2}`;

export const siguienteOrden = (extras: readonly { orden: number }[]) => extras.reduce((m, c) => Math.max(m, c.orden), 0) + 1;

// ── Captura ─────────────────────────────────────────────────────────────────

/** Un contrato adicional mientras se edita en un formulario. */
export interface BorradorContrato {
  id: string;
  /** Todavía no está en la base. */
  nuevo: boolean;
  orden: number;
  valores: ValoresFicha;
}

export const borradorDe = (c: ContratoExtra): BorradorContrato => ({
  id: c.id, nuevo: false, orden: c.orden, valores: valoresIniciales(c as unknown as Record<string, any>, CAMPOS_CONTRATO_EXTRA),
});

export const borradorNuevo = (actuales: readonly { orden: number }[], id: string): BorradorContrato => ({
  id, nuevo: true, orden: siguienteOrden(actuales), valores: valoresIniciales({}, CAMPOS_CONTRATO_EXTRA),
});

type Celdas = Record<string, string | number | boolean | null>;

/** Lo que hay que mandar a la base. El servicio lo pone quien guarda. */
export interface CambiosContratos {
  altas: ({ id: string; orden: number } & Celdas)[];
  cambios: { id: string; datos: Celdas }[];
  bajas: string[];
  meses: PagoMesExtra[];
}

export const sinCambiosContratos = (c: CambiosContratos) =>
  !c.altas.length && !c.cambios.length && !c.bajas.length && !c.meses.length;

/** Qué se agregó, cambió o quitó respecto a lo que había al abrir. */
export const cambiosContratos = (antes: readonly BorradorContrato[], ahora: readonly BorradorContrato[]): CambiosContratos => ({
  // Completo (también lo vacío): varias altas en un solo envío deben traer las
  // mismas columnas, o la base pone null donde tocaba el valor por omisión.
  altas: ahora.filter((b) => b.nuevo).map((b) => ({
    ...Object.fromEntries(CAMPOS_CONTRATO_EXTRA.map((c) => [c.col, valorGuardar(c, b.valores[c.col])])), id: b.id, orden: b.orden,
  })),
  cambios: ahora.filter((b) => !b.nuevo).flatMap((b) => {
    const previo = antes.find((a) => a.id === b.id);
    const datos = cambiosFicha(CAMPOS_CONTRATO_EXTRA, previo?.valores ?? {}, b.valores, []);
    return Object.keys(datos).length ? [{ id: b.id, datos }] : [];
  }),
  bajas: antes.filter((a) => !ahora.some((b) => b.id === a.id)).map((a) => a.id),
  meses: [],
});

/** En Pagos 2027 además se capturan los montos y los pagos por mes. */
export interface BorradorPagos extends BorradorContrato {
  montos: Pick<ContratoExtra, 'tipo_contrato' | 'monto_maximo' | 'monto_minimo' | 'monto_adjudicado' | 'monto_paaas' | 'factor' | 'observaciones'>;
  meses: PagoMes[];
}

export const cambiosPagosExtra = (antes: readonly BorradorPagos[], ahora: readonly BorradorPagos[]): CambiosContratos => {
  const base = cambiosContratos(antes, ahora);
  return {
    altas: base.altas.map((a) => ({ ...a, ...ahora.find((b) => b.id === a.id)!.montos })),
    cambios: ahora.filter((b) => !b.nuevo).flatMap((b) => {
      const previos = antes.find((a) => a.id === b.id)?.montos;
      const montos = Object.fromEntries(Object.entries(b.montos).filter(([k, v]) => (v ?? null) !== (previos?.[k as keyof BorradorPagos['montos']] ?? null)));
      const datos: Celdas = { ...base.cambios.find((c) => c.id === b.id)?.datos, ...montos };
      return Object.keys(datos).length ? [{ id: b.id, datos }] : [];
    }),
    bajas: base.bajas,
    meses: ahora.flatMap((b) => aMesesExtra(b.id, mesesCambiados(antes.find((a) => a.id === b.id)?.meses ?? mesesDe(0, []), b.meses))),
  };
};

const normalNumero = (v: unknown) => {
  const t = String(v ?? '').replace(/\s+/g, '').replace(/\.+$/, '').toUpperCase();
  return /^(N\/?A|PENDIENTE|PORDEFINIR|S\/?N|-+)?$/.test(t) ? '' : t;
};

/** Errores por campo ("id|columna" → mensaje). Vacío si todo está bien. */
export const validarContratos = (borradores: readonly Pick<BorradorContrato, 'id' | 'valores'>[], numeroPrincipal: unknown): Record<string, string> => {
  const e: Record<string, string> = {};
  const vistos = new Map<string, string>();
  const principal = normalNumero(numeroPrincipal);
  if (principal) vistos.set(principal, 'Contrato 1');
  borradores.forEach((b, i) => {
    const txt = (col: string) => String(b.valores[col] ?? '').trim();
    if (!txt('proveedor') && !txt('no_contrato')) {
      e[`${b.id}|proveedor`] = 'Escribe el proveedor o el número de contrato. Si no hay otro contrato, quítalo.';
    }
    if (txt('vigencia_inicio') && txt('vigencia_termino') && txt('vigencia_termino') < txt('vigencia_inicio')) {
      e[`${b.id}|vigencia_termino`] = 'El término no puede ser antes del inicio.';
    }
    const n = normalNumero(txt('no_contrato'));
    if (n && vistos.has(n)) e[`${b.id}|no_contrato`] = `Es el mismo número del ${vistos.get(n)}.`;
    else if (n) vistos.set(n, tituloContrato(i));
  });
  return e;
};

// ── Pagos ───────────────────────────────────────────────────────────────────

/** Los 12 meses de un contrato adicional, con ceros donde no hay renglón. */
export const mesesDeExtra = (c: Pick<ContratoExtra, 'id' | 'servicio_id'>, filas: readonly PagoMesExtra[]): PagoMes[] =>
  mesesDe(c.servicio_id, filas.filter((f) => f.contrato_id === c.id).map(({ contrato_id: _, ...f }) => ({ ...f, servicio_id: c.servicio_id })));

export const aMesesExtra = (contratoId: string, meses: readonly PagoMes[]): PagoMesExtra[] =>
  meses.map((m) => ({ contrato_id: contratoId, mes: m.mes, ...Object.fromEntries(CAMPOS_MES.map((c) => [c, m[c]])) }) as PagoMesExtra);

/** ¿Ya se le pagó algo? Con pagos, sólo un administrador lo puede quitar. */
export const tienePagos = (contratoId: string, filas: readonly PagoMesExtra[]) =>
  filas.some((f) => f.contrato_id === contratoId && CAMPOS_MES.some((c) => c !== 'programado' && (aNumero(f[c]) ?? 0) > 0));

export const pagadoDe = (contratoId: string, filas: readonly PagoMesExtra[]) =>
  centavos(mesesDeExtra({ id: contratoId, servicio_id: 0 }, filas).reduce((s, m) => s + pagadoMes(m), 0));

/** Mes por mes, la suma de todos los contratos de un servicio. */
export const sumarContratos = (servicioId: number, listas: readonly (readonly PagoMes[])[]): PagoMes[] =>
  MESES.map((_, i) => listas.reduce<PagoMes>((s, meses) => {
    const m = meses[i];
    return { ...s, ...Object.fromEntries(CAMPOS_MES.map((c) => [c, centavos(s[c] + m[c])])) };
  }, mesVacio(servicioId, i + 1)));

export interface ResumenServicio extends ResumenPagos {
  /** Contratos con pagos pero sin monto: sin él no hay saldo ni avance que valgan. */
  sinMonto: number;
}

/**
 * Totales del servicio con todos sus contratos. Si a un contrato con
 * movimientos le falta el monto, el saldo y el avance del conjunto saldrían
 * mal (se compararía lo pagado a dos contratos con el monto de uno): se dejan
 * en blanco hasta que se capture.
 */
export const resumenServicio = (contratos: readonly { meses: readonly PagoMes[]; monto: number | null }[]): ResumenServicio => {
  const meses = sumarContratos(0, contratos.map((c) => c.meses));
  const montos = contratos.map((c) => c.monto).filter((m): m is number => m !== null);
  const monto = montos.length ? centavos(montos.reduce((s, m) => s + m, 0)) : null;
  const r = resumenPagos(meses, monto);
  const sinMonto = contratos.length > 1 ? contratos.filter((c) => c.monto === null && c.meses.some((m) => pagadoMes(m) !== 0)).length : 0;
  return { ...r, saldo: sinMonto ? null : r.saldo, avance: sinMonto ? null : r.avance, sinMonto };
};

// ── Vigencia ────────────────────────────────────────────────────────────────

/**
 * Hasta cuándo está cubierto el servicio: el término más lejano de todos sus
 * contratos. Si el primero ya venció pero el segundo sigue, no está vencido.
 */
export const terminoConExtras = (principal: Date | null, extras: readonly Pick<ContratoExtra, 'vigencia_termino'>[]): Date | null =>
  [principal, ...extras.map((c) => parseFechaFlexible(c.vigencia_termino))]
    .filter((d): d is Date => !!d)
    .reduce<Date | null>((max, d) => (!max || d > max ? d : max), null);

/** Fechas de un contrato adicional que van al calendario de Seguimiento. */
export const FECHAS_CONTRATO_EXTRA = [
  { campo: 'fecha_firma', etiqueta: 'Firma de contrato', columna: 'Fecha de firma de contrato' },
  { campo: 'vigencia_inicio', etiqueta: 'Inicio de vigencia', columna: 'Vigencia de inicio' },
  { campo: 'vigencia_termino', etiqueta: 'Término de vigencia', columna: 'Vigencia de Término' },
] as const;
