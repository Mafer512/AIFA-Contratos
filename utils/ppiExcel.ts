/**
 * El P.P.I. en Excel, con el acomodo de la hoja del área: un renglón por
 * componente y los datos del proyecto (nombre, monto del PPI, clave de
 * cartera…) en celdas combinadas. Los pendientes salen ya calculados.
 */
import ExcelJS from 'exceljs';
import { ANIOS_PPI, pendientes, totales, type Proyecto } from './ppi.ts';

const VERDE = 'FF14532D';
const fina: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFCBD5E1' } };
const bordes = { top: fina, left: fina, bottom: fina, right: fina };
const MONEDA = '"$"#,##0.00';

// [encabezado, ancho, ¿del proyecto (se combina)?, ¿moneda?]
const COLUMNAS: [string, number, boolean, boolean][] = [
  ['No.', 6, true, false],
  ['Nombre corto', 18, true, false],
  ['Nombre del proyecto', 44, true, false],
  ['Monto total del PPI', 18, true, true],
  ['Componentes', 44, false, false],
  ['Área requirente', 26, false, false],
  ['Enlace', 24, false, false],
  ['Capítulo de gasto', 11, true, false],
  ['Monto total de inversión', 18, false, true],
  ...ANIOS_PPI.map((a) => [String(a), 16, false, true] as [string, number, boolean, boolean]),
  ['Fiscal', 16, false, true],
  ['Ingresos propios', 16, false, true],
  ['Fideicomiso', 14, false, true],
  ['Otros', 14, false, true],
  ['Ramo', 8, true, false],
  ['Programa presupuestario', 13, true, false],
  ['Fecha de solicitud', 13, true, false],
  ['Número de solicitud', 14, true, false],
  ['Situación de la clave', 18, true, false],
  ['Número de clave de cartera', 16, true, false],
  ['Autorizado', 16, false, true],
  ['Adjudicado', 16, false, true],
  ['Pendiente por adjudicar', 16, false, true],
  ['Ejercido', 16, false, true],
  ['Pendiente por ejercer', 16, false, true],
  ['Pagado', 16, false, true],
  ['Pendiente por pagar', 16, false, true],
  ['Observaciones', 44, true, false],
];

export const generarExcelPpi = async (o: { proyectos: Proyecto[]; usuario: string }): Promise<Blob> => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'AIFA Contratos';
  wb.created = new Date();
  const ws = wb.addWorksheet('P.P.I.', {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 3 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  ws.columns = COLUMNAS.map(([, width]) => ({ width }));
  const n = COLUMNAS.length;

  ws.mergeCells(1, 1, 1, n);
  ws.getCell(1, 1).value = 'P.P.I. · Programas y Proyectos de Inversión';
  ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: VERDE } };
  ws.mergeCells(2, 1, 2, n);
  ws.getCell(2, 1).value = `Descargado el ${new Date().toLocaleString('es-MX')} por ${o.usuario}. ${o.proyectos.length} proyecto(s).`;
  ws.getCell(2, 1).font = { size: 9, color: { argb: 'FF64748B' } };

  const cab = ws.getRow(3);
  COLUMNAS.forEach(([t], i) => {
    const c = cab.getCell(i + 1);
    c.value = t;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = bordes;
  });
  cab.height = 34;

  let fila = 4;
  o.proyectos.forEach((p, ip) => {
    const comps = p.componentes.length ? p.componentes : [null];
    const desde = fila;
    comps.forEach((c) => {
      const pend = c ? pendientes(c) : null;
      const valores: (string | number | null)[] = [
        ip + 1, p.nombre_corto, p.nombre, p.monto_total,
        c?.descripcion ?? '', c?.area_requirente || p.area_requirente || '', c?.enlace || p.enlace || '', p.capitulo_gasto ?? '',
        c?.monto_total ?? null, ...ANIOS_PPI.map((a) => c?.[`m${a}` as const] ?? null),
        c?.fiscal ?? null, c?.ingresos_propios ?? null, c?.fideicomiso ?? null, c?.otros ?? null,
        p.ramo ?? '', p.programa_presupuestario ?? '', p.fecha_solicitud ?? '', p.numero_solicitud ?? '', p.situacion_clave ?? '', p.clave_cartera ?? '',
        c?.autorizado ?? null, c?.adjudicado ?? null, pend?.porAdjudicar ?? null, c?.ejercido ?? null, pend?.porEjercer ?? null, c?.pagado ?? null, pend?.porPagar ?? null,
        [p.observaciones, c?.nota].filter(Boolean).join(' · '),
      ];
      const r = ws.getRow(fila);
      valores.forEach((v, j) => {
        const cel = r.getCell(j + 1);
        cel.value = v;
        cel.border = bordes;
        cel.alignment = { vertical: 'middle', wrapText: true, horizontal: COLUMNAS[j][3] ? 'right' : [0, 1, 7, 18, 19, 20, 21, 22, 23].includes(j) ? 'center' : 'left' };
        if (COLUMNAS[j][3]) cel.numFmt = MONEDA;
      });
      fila++;
    });
    if (fila - 1 > desde) {
      COLUMNAS.forEach(([, , delProyecto], j) => { if (delProyecto) ws.mergeCells(desde, j + 1, fila - 1, j + 1); });
    }
  });

  // Renglón de totales.
  const t = totales(o.proyectos.flatMap((p) => p.componentes));
  const tot = ws.getRow(fila);
  const montos: Record<number, number> = {
    3: o.proyectos.reduce((s, p) => s + (p.monto_total ?? 0), 0),
    8: t.monto,
    ...Object.fromEntries(ANIOS_PPI.map((a, i) => [9 + i, t.porAnio[a]])),
    14: t.fuentes.fiscal, 15: t.fuentes.ingresos_propios, 16: t.fuentes.fideicomiso, 17: t.fuentes.otros,
    24: t.autorizado, 25: t.adjudicado, 26: t.porAdjudicar, 27: t.ejercido, 28: t.porEjercer, 29: t.pagado, 30: t.porPagar,
  };
  COLUMNAS.forEach((_, j) => {
    const cel = tot.getCell(j + 1);
    cel.value = j === 2 ? 'TOTAL' : montos[j] ?? null;
    cel.font = { bold: true };
    cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    cel.border = bordes;
    if (montos[j] !== undefined) { cel.numFmt = MONEDA; cel.alignment = { horizontal: 'right' }; }
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
};
