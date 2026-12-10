/**
 * Semáforo de los pagos mensuales.
 *
 * En la tabla mensual un guion podía significar cuatro cosas: que el contrato
 * ya se pagó completo, que falta el pago, que el contrato no había empezado o
 * que el mes no ha llegado. Aquí se decide cuál es, una sola vez, para que
 * PDF, Word y Excel digan lo mismo.
 *
 * Cada estado lleva texto además de color: se entiende impreso en blanco y
 * negro y por quien no distingue el rojo del verde.
 */

export type EstadoMes = 'pagado' | 'liquidado' | 'pendiente' | 'sinPago' | 'enCurso'
  // Los grises: ese mes no toca pago, y se dice por qué en vez de un guion.
  | 'sinIniciar' | 'concluido' | 'porVenir' | 'alEntregar' | 'sinFecha';
export type EstadoContrato = 'liquidado' | 'alCorriente' | 'pendiente' | 'sinPago' | 'sinDatos';

export interface Tono { fondo: string; tinta: string }

const GRIS: Tono = { fondo: 'F6F8FB', tinta: '596A80' };

/** Cinta de cada mes: tonos suaves sobre fondo blanco, para que mande el importe. */
export const TONO_MES: Record<EstadoMes, Tono> = {
  pagado: { fondo: 'D9F2E4', tinta: '14532D' },
  liquidado: { fondo: 'F0FAF4', tinta: '15803D' },
  pendiente: { fondo: 'FEF0C7', tinta: '92400E' },
  sinPago: { fondo: 'FDE3E3', tinta: 'B91C1C' },
  enCurso: { fondo: 'E6ECF5', tinta: '475569' },
  sinIniciar: GRIS,
  concluido: GRIS,
  porVenir: GRIS,
  alEntregar: GRIS,
  sinFecha: GRIS,
};

/** La luz del semáforo de cada contrato: un punto fuerte (`fondo`) y su texto (`tinta`). */
export const TONO_CONTRATO: Record<EstadoContrato, Tono> = {
  liquidado: { fondo: '15803D', tinta: '15803D' },
  alCorriente: { fondo: '4ADE80', tinta: '0F172A' },
  pendiente: { fondo: 'F59E0B', tinta: '92400E' },
  sinPago: { fondo: 'DC2626', tinta: 'B91C1C' },
  sinDatos: { fondo: '94A3B8', tinta: '475569' },
};

/** Lo que dice la celda cuando el mes no tiene importe. */
export const TEXTO_MES: Record<Exclude<EstadoMes, 'pagado'>, string> = {
  liquidado: 'Liquidado',
  pendiente: 'Pendiente',
  sinPago: 'Sin pago',
  enCurso: 'En curso',
  sinIniciar: 'Sin iniciar',
  concluido: 'Concluido',
  porVenir: 'Por venir',
  alEntregar: 'Al entregar',
  sinFecha: 'Sin fecha',
};

export const LEYENDA: Array<{ estado: EstadoMes; muestra: string; texto: string }> = [
  { estado: 'pagado', muestra: '$', texto: 'Pagado ese mes' },
  { estado: 'liquidado', muestra: 'Liquidado', texto: 'Contrato ya pagado al 100%' },
  { estado: 'pendiente', muestra: 'Pendiente', texto: 'Mes recién cerrado, aún sin pago' },
  { estado: 'sinPago', muestra: 'Sin pago', texto: 'Mes anterior sin pago registrado' },
  { estado: 'enCurso', muestra: 'En curso', texto: 'Mes actual' },
  { estado: 'sinIniciar', muestra: 'Gris', texto: 'No toca pago; dice por qué' },
];

export const NOTAS_SEMAFORO = [
  'Semáforo mensual: "Liquidado" es un mes sin importe de un contrato que ya se pagó al 100%; "Pendiente" es el mes inmediato anterior al corte, que aún puede estar en trámite; "Sin pago" es un mes más antiguo sin pago registrado, en un contrato vigente y con saldo.',
  'En gris, los meses en que no toca pago: "Por venir" aún no llega; "Sin iniciar" y "Concluido" tienen menos de 15 días de vigencia del contrato; "Al entregar" es una adquisición, que no se paga cada mes; "Sin fecha" es un contrato sin pagos al que le falta capturar la fecha de inicio. Si falta la fecha pero ya hay pagos, se cuenta desde el primero.',
];

/** Meses seguidos en el mismo estado, que se dibujan como una sola cinta. */
export interface Tramo { desde: number; meses: number; estado: EstadoMes; texto: string }

/**
 * Junta los meses iguales: "Liquidado" se lee una vez y no nueve. Los pagados
 * van de uno en uno porque cada mes trae su importe.
 */
const TEXTO_LARGO: Partial<Record<EstadoMes, string>> = {
  sinFecha: 'Sin fecha de inicio capturada',
  alEntregar: 'Se paga al entregar',
};

export const tramosDelAnio = (estados: EstadoMes[]): Tramo[] => {
  const tramos: Tramo[] = [];
  estados.forEach((estado, i) => {
    const previo = tramos[tramos.length - 1];
    if (previo && previo.estado === estado && estado !== 'pagado') {
      previo.meses += 1;
      if (estado === 'sinPago') previo.texto = `${previo.meses} meses sin pago`;
      else if (previo.meses > 2) previo.texto = TEXTO_LARGO[estado] ?? previo.texto;
      return;
    }
    tramos.push({ desde: i, meses: 1, estado, texto: estado === 'pagado' ? '' : TEXTO_MES[estado] });
  });
  return tramos;
};

interface Base {
  contrato: string;
  servicio: string;
  inicio: Date | null;
  termino: Date | null;
  montoMaximo: number;
  avance: number;
  pagado: number;
}

/** Mismo umbral que el resto del reporte para "100% pagado". */
const COMPLETO = 99.95;
const DIAS_MINIMOS = 15;
const DIA = 86_400_000;

export const esAdquisicion = (s: { contrato: string; servicio: string }) =>
  /-ADQ-/i.test(s.contrato) || /^\s*adquisici[oó]n/i.test(s.servicio);

const diaUtc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());

/** Días del mes en que el contrato estuvo vigente. */
const diasVigente = (anio: number, mes: number, inicio: Date, termino: Date | null) => {
  const desde = Math.max(Date.UTC(anio, mes, 1), diaUtc(inicio));
  const hasta = Math.min(Date.UTC(anio, mes + 1, 0), termino ? diaUtc(termino) : Infinity);
  return Math.floor((hasta - desde) / DIA) + 1;
};

/**
 * Estado de los 12 meses de un contrato a la fecha de corte.
 * `pagos` son los importes netos de enero a diciembre.
 */
export const estadosDelAnio = (s: Base, pagos: number[], anio: number, corte: Date): EstadoMes[] => {
  const completo = s.montoMaximo > 0 && s.avance >= COMPLETO;
  const adquisicion = esAdquisicion(s);
  const primero = pagos.findIndex((p) => p > 0);
  const ultimo = pagos.reduce((u, p, i) => (p > 0 ? i : u), -1);
  const inicio = s.inicio ?? (primero >= 0 ? new Date(anio, primero, 1) : null);
  // Meses completos entre el mes del corte y cada mes del reporte.
  const mesCorte = (corte.getFullYear() - anio) * 12 + corte.getMonth();

  return pagos.map((pago, i): EstadoMes => {
    if (pago > 0) return 'pagado';
    if (completo) return 'liquidado';
    if (i > mesCorte) return 'porVenir';
    if (!inicio) return adquisicion ? 'alEntregar' : 'sinFecha';
    // Hay vigencias capturadas que terminan antes del último pago (convenios
    // modificatorios): si se siguió pagando, seguía vigente.
    const termino = ultimo > i ? null : s.termino;
    const vigente = diasVigente(anio, i, inicio, termino) >= DIAS_MINIMOS;
    const empezaba = (inicio.getFullYear() - anio) * 12 + inicio.getMonth() >= i;
    if (!vigente && empezaba) return 'sinIniciar';
    if (adquisicion) return 'alEntregar';
    if (!vigente) return 'concluido';
    if (i === mesCorte) return 'enCurso';
    return i === mesCorte - 1 ? 'pendiente' : 'sinPago';
  });
};

export interface SemaforoContrato { estado: EstadoContrato; texto: string }

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** El semáforo del renglón completo. */
export const estadoDelContrato = (s: Base, meses: EstadoMes[]): SemaforoContrato => {
  if (s.montoMaximo > 0 && s.avance >= COMPLETO) return { estado: 'liquidado', texto: '100% pagado' };
  const sinPago = meses.filter((m) => m === 'sinPago').length;
  const pendientes = meses.filter((m) => m === 'pendiente').length;
  if (sinPago) return { estado: 'sinPago', texto: plural(sinPago, 'mes sin pago', 'meses sin pago') };
  if (pendientes) return { estado: 'pendiente', texto: plural(pendientes, 'mes pendiente', 'meses pendientes') };
  if (esAdquisicion(s)) return { estado: 'pendiente', texto: s.pagado > 0 ? 'Pago parcial' : 'Por pagar' };
  if (s.pagado > 0) return { estado: 'alCorriente', texto: 'Al corriente' };
  return { estado: 'sinDatos', texto: 'Sin pagos' };
};

/** "13 pagados al 100% · 20 al corriente · …", en el orden del semáforo. */
export const conteoSemaforo = (contratos: Array<{ semaforo: SemaforoContrato }>) => {
  const n = (e: EstadoContrato) => contratos.filter((c) => c.semaforo.estado === e).length;
  return [
    [n('liquidado'), 'pagados al 100%', 'pagado al 100%'],
    [n('alCorriente'), 'al corriente', 'al corriente'],
    [n('pendiente'), 'con pago pendiente', 'con pago pendiente'],
    [n('sinPago'), 'con meses sin pago', 'con meses sin pago'],
    [n('sinDatos'), 'sin pagos', 'sin pagos'],
  ].filter(([c]) => c).map(([c, varios, uno]) => `${c} ${c === 1 ? uno : varios}`).join(' · ');
};
