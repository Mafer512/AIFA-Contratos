/**
 * La tabla de Documentos 2027 en Excel, con el mismo acomodo que la hoja del
 * área: No., No. Control Interno, Tipo de Documento, Fecha de elaboración,
 * Asunto, No. De Servicio/Adquisición, Destinatario, No. De empleado,
 * Elaboró, Revisó y Observación.
 */
import ExcelJS from 'exceljs';

export interface RenglonDocumento {
  consecutivo: number;
  control: string;
  tipo: string;
  fecha: string; // yyyy-mm-dd
  asunto: string;
  servicio: string;
  destinatario: string;
  noEmpleado: string;
  elaboro: string;
  reviso: string;
  observacion: string;
  anulado: boolean;
}

const VERDE = 'FF14532D';
const fina: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFCBD5E1' } };
const bordes = { top: fina, left: fina, bottom: fina, right: fina };

export const generarExcelDocumentos = async (o: { anio: number; renglones: RenglonDocumento[]; usuario: string }): Promise<Blob> => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'AIFA Contratos';
  wb.created = new Date();
  const ws = wb.addWorksheet(`Documentos ${o.anio}`, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 3 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const encabezados = ['No.', 'No. Control Interno', 'Tipo de Documento', 'Fecha de elaboración', 'Asunto', 'No. De Servicio/Adquisición', 'Destinatario', 'No. De empleado', 'Elaboró', 'Revisó', 'Observación'];
  ws.columns = [8, 22, 24, 14, 36, 48, 32, 14, 32, 10, 36].map((width) => ({ width }));

  ws.mergeCells(1, 1, 1, encabezados.length);
  const titulo = ws.getCell(1, 1);
  titulo.value = `Documentos ${o.anio} · Gerencia de Proyectos y Concursos`;
  titulo.font = { bold: true, size: 14, color: { argb: VERDE } };
  ws.mergeCells(2, 1, 2, encabezados.length);
  ws.getCell(2, 1).value = `Descargado el ${new Date().toLocaleString('es-MX')} por ${o.usuario}. ${o.renglones.length} documento(s).`;
  ws.getCell(2, 1).font = { size: 9, color: { argb: 'FF64748B' } };

  const cab = ws.getRow(3);
  encabezados.forEach((t, i) => {
    const c = cab.getCell(i + 1);
    c.value = t;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: VERDE } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = bordes;
  });
  cab.height = 30;
  ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: encabezados.length } };

  o.renglones.forEach((r, i) => {
    const [y, m, d] = r.fecha.split('-').map(Number);
    const fila = ws.getRow(4 + i);
    const valores: (string | number | Date)[] = [
      r.consecutivo, r.control, r.tipo, new Date(Date.UTC(y, m - 1, d)), r.asunto, r.servicio, r.destinatario,
      r.noEmpleado, r.elaboro, r.reviso, r.anulado ? `ANULADO${r.observacion ? ` · ${r.observacion}` : ''}` : r.observacion,
    ];
    valores.forEach((v, j) => {
      const c = fila.getCell(j + 1);
      c.value = v;
      c.border = bordes;
      c.alignment = { vertical: 'middle', wrapText: true, horizontal: [0, 1, 2, 3, 7, 9].includes(j) ? 'center' : 'left' };
      if (j === 3) c.numFmt = 'dd/mm/yyyy';
      if (r.anulado) c.font = { color: { argb: 'FF94A3B8' }, strike: j !== 10 };
    });
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
};
