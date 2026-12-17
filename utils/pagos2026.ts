/**
 * Reglas de captura de la tabla de Pagos 2026.
 *
 * Aquí vive todo lo que decide QUÉ se guarda cuando alguien edita una celda.
 * La pantalla sólo enseña y manda; así estas reglas se prueban sin navegador
 * (scripts/test_pagos2026.mjs).
 */

export type FilaPago = Record<string, any>;

export interface MesPago {
  nombre: string;
  /** Columna del importe del mes. */
  total: string;
  preventivos: string;
  correctivos: string;
  nota: string;
}

// En la base, septiembre es "Sept." en el importe y "Sep. …" en su desglose.
const mes = (nombre: string, abrev: string, total = abrev): MesPago => ({
  nombre,
  total,
  preventivos: `${abrev} Preventivos`,
  correctivos: `${abrev} Correctivos`,
  nota: `${abrev} Nota de Crédito`,
});

export const MESES_PAGO: MesPago[] = [
  mes('Enero', 'Ene.'), mes('Febrero', 'Feb.'), mes('Marzo', 'Mar.'), mes('Abril', 'Abr.'),
  mes('Mayo', 'May.'), mes('Junio', 'Jun.'), mes('Julio', 'Jul.'), mes('Agosto', 'Ago.'),
  mes('Septiembre', 'Sep.', 'Sept.'), mes('Octubre', 'Oct.'), mes('Noviembre', 'Nov.'), mes('Diciembre', 'Dic.'),
];

const redondear = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Lee un importe escrito a mano. null = vacío; undefined = no se entiende.
 *
 * Es estricta a propósito: "1.234,56" o "1234,56" se rechazan, porque quitarles
 * la coma los guardaría cien veces más grandes o más chicos sin avisar.
 */
export const leerImporte = (valor: unknown): number | null | undefined => {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : undefined;
  const t = String(valor).replace(/\u00A0/g, ' ').trim();
  if (!t) return null;
  const limpio = t.replace(/^([-+]?)\s*\$?\s*([-+]?)\s*/, '$1$2');
  if (!/^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(limpio) || !/\d/.test(limpio)) return undefined;
  const n = Number(limpio.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

const importe = (fila: FilaPago, columna: string): number => leerImporte(fila[columna]) ?? 0;

export const mesDeColumna = (columna: string): { mes: MesPago; esTotal: boolean } | null => {
  for (const m of MESES_PAGO) {
    if (columna === m.total) return { mes: m, esTotal: true };
    if (columna === m.preventivos || columna === m.correctivos || columna === m.nota) return { mes: m, esTotal: false };
  }
  return null;
};

export const tieneDesglose = (fila: FilaPago, m: MesPago): boolean =>
  importe(fila, m.preventivos) !== 0 || importe(fila, m.correctivos) !== 0 || importe(fila, m.nota) !== 0;

/** Preventivos + Correctivos − Nota de crédito. */
export const sumaDesglose = (fila: FilaPago, m: MesPago): number =>
  redondear(importe(fila, m.preventivos) + importe(fila, m.correctivos) - importe(fila, m.nota));

const PESOS = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

export type TipoColumna = 'importe' | 'si_no' | 'fecha' | 'texto';

export type Edicion =
  | { tipo: 'nada' }
  | { tipo: 'rechazo'; mensaje: string }
  /** `pregunta`: hay que confirmarla antes de guardar, porque borra algo más que la celda. */
  | { tipo: 'guardar'; cambios: FilaPago; pregunta?: string };

const soloCambios = (fila: FilaPago, cambios: FilaPago): Edicion => {
  const reales = Object.fromEntries(Object.entries(cambios).filter(([c, v]) => (fila[c] ?? null) !== v));
  return Object.keys(reales).length ? { tipo: 'guardar', cambios: reales } : { tipo: 'nada' };
};

/** Qué columnas hay que guardar, juntas, cuando se edita una celda. */
export const resolverEdicion = (fila: FilaPago, columna: string, valor: unknown, tipo: TipoColumna): Edicion => {
  if (tipo === 'si_no') return soloCambios(fila, { [columna]: valor });

  if (tipo !== 'importe') {
    // El texto se guarda tal cual: "Factura A-123" no es una fecha y "0012" no es 12.
    const t = String(valor ?? '').replace(/\u00A0/g, ' ').trim();
    return soloCambios(fila, { [columna]: t || null });
  }

  const n = leerImporte(valor);
  if (n === undefined) {
    return { tipo: 'rechazo', mensaje: `"${String(valor).trim()}" no es un importe válido. Escríbelo con punto decimal, por ejemplo 1,234.56.` };
  }

  const del = mesDeColumna(columna);
  if (!del) return soloCambios(fila, { [columna]: n });
  const { mes: m, esTotal } = del;

  if (esTotal) {
    if (!tieneDesglose(fila, m)) return soloCambios(fila, { [columna]: n ?? 0 });
    const suma = sumaDesglose(fila, m);
    if (!n) {
      const edicion = soloCambios(fila, { [m.total]: 0, [m.preventivos]: null, [m.correctivos]: null, [m.nota]: null });
      return edicion.tipo === 'guardar'
        ? { ...edicion, pregunta: `${m.nombre} tiene desglose (${PESOS.format(suma)}).\n\nSi borras el importe del mes también se borran sus Preventivos, Correctivos y Nota de Crédito. ¿Borrar todo el mes?` }
        : edicion;
    }
    if (redondear(n) === suma) return soloCambios(fila, { [m.total]: suma });
    return {
      tipo: 'rechazo',
      mensaje: `El importe de ${m.nombre} se calcula solo con su desglose (${PESOS.format(suma)}). Para cambiarlo, abre el mes y corrige Preventivos, Correctivos o Nota de Crédito.`,
    };
  }

  // Una nota de crédito sobre un importe capturado directo dejaría el mes en negativo.
  if (columna === m.nota && n && !tieneDesglose(fila, m) && importe(fila, m.total) !== 0) {
    return {
      tipo: 'rechazo',
      mensaje: `${m.nombre} tiene un importe sin desglose (${PESOS.format(importe(fila, m.total))}). Captura primero Preventivos o Correctivos y después la Nota de Crédito.`,
    };
  }

  const nueva = { ...fila, [columna]: n };
  const total = tieneDesglose(nueva, m)
    ? sumaDesglose(nueva, m)
    // Se quitó lo último del desglose: el mes queda en cero. Si nunca hubo, no se toca.
    : tieneDesglose(fila, m) ? 0 : fila[m.total] ?? null;
  return soloCambios(fila, { [columna]: n, [m.total]: total });
};

/** Importe del mes que no coincide con su desglose. Sin Preventivos ni Correctivos nunca se toca. */
export const totalesPorCorregir = (fila: FilaPago, meses: MesPago[] = MESES_PAGO): Array<{ mes: MesPago; antes: number; despues: number }> =>
  meses.flatMap((m) => {
    if (!(m.total in fila)) return [];
    if (importe(fila, m.preventivos) === 0 && importe(fila, m.correctivos) === 0) return [];
    const antes = importe(fila, m.total);
    const despues = sumaDesglose(fila, m);
    return Math.abs(antes - despues) < 0.005 ? [] : [{ mes: m, antes, despues }];
  });

/** Importe que se enseña en la celda del mes: el guardado o, si falta, la suma del desglose. */
export const importeVisible = (fila: FilaPago, columna: string): unknown => {
  const del = mesDeColumna(columna);
  if (!del?.esTotal || importe(fila, columna) !== 0) return fila[columna];
  const suma = sumaDesglose(fila, del.mes);
  return suma > 0 ? suma : fila[columna];
};

/** Deja como número los importes que la base devuelva como texto ("$891,784.84"). */
export const normalizarFila = (fila: FilaPago): FilaPago => {
  const r = { ...fila };
  for (const [c, v] of Object.entries(r)) {
    if (typeof v !== 'string' || !v.includes('$')) continue;
    const n = leerImporte(v);
    if (typeof n === 'number') r[c] = n;
  }
  return r;
};

/** Saca un renglón limpio de lo que se pegue desde Excel: las celdas quedan separadas por espacio. */
export const textoPegado = (t: string): string => t.trim().replace(/\s*[\t\r\n]+\s*/g, ' ');
