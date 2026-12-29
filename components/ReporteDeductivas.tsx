import React, { useMemo } from 'react';
import { ChevronRight, Loader2, Receipt } from 'lucide-react';

// Reportes → Deductivas: qué servicios tuvieron deductivas en 2026, en qué
// meses y por cuánto. Sale de la columna "Nota de Crédito" de Pagos 2026.

interface PagoConDeductivas {
  key: string;
  service: string;
  contrato: string;
  paid: number;
  total: number;
  monthly: Array<{ month: string; deductiva: number }>;
  row: Record<string, any>;
}

interface Props<T extends PagoConDeductivas> {
  pagos: T[];
  cargando: boolean;
  onAbrir: (pago: T) => void;
}

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const suma = (v: number[]) => v.reduce((a, b) => a + b, 0);

const ReporteDeductivas = <T extends PagoConDeductivas>({ pagos, cargando, onAbrir }: Props<T>) => {
  const filas = useMemo(() => pagos
    .map((pago) => ({
      pago,
      meses: pago.monthly.map((m) => m.deductiva),
      total: suma(pago.monthly.map((m) => m.deductiva)),
      proveedor: String(pago.row?.['Proveedor'] ?? '').replace(/\s+/g, ' ').trim(),
    }))
    .filter((f) => f.total > 0)
    .sort((a, b) => b.total - a.total), [pagos]);

  const meses = pagos[0]?.monthly.map((m) => m.month) ?? [];
  const porMes = meses.map((_, i) => suma(filas.map((f) => f.meses[i])));
  const total = suma(porMes);
  const mayor = porMes.indexOf(Math.max(...porMes, 0));

  const tarjetas = [
    { etiqueta: 'Total de deductivas', valor: pesos.format(total), color: 'text-rose-600' },
    { etiqueta: 'Servicios con deductivas', valor: `${filas.length} de ${pagos.length}`, color: 'text-slate-800' },
    { etiqueta: 'Mes con más deductivas', valor: total > 0 ? `${meses[mayor]} · ${pesos.format(porMes[mayor])}` : '—', color: 'text-slate-800' },
  ];

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Receipt className="h-6 w-6 text-[#B38E5D]" />
          Deductivas 2026
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Servicios con notas de crédito en Pagos 2026. No se pagan al proveedor y tampoco cuentan como saldo pendiente del contrato.
        </p>
      </div>

      {cargando ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="h-8 w-8 animate-spin mr-3" /> Cargando datos...
        </div>
      ) : filas.length === 0 ? (
        <p className="py-16 text-center text-slate-400">No hay deductivas registradas en Pagos 2026.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            {tarjetas.map((t) => (
              <div key={t.etiqueta} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs text-slate-500 mb-1">{t.etiqueta}</p>
                <p className={`text-lg font-bold tabular-nums ${t.color}`}>{t.valor}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 shadow-sm bg-white">
            <table className="min-w-full text-xs border-collapse">
              <thead className="bg-[#0F4C3A] text-white text-[11px] uppercase tracking-wide">
                <tr>
                  <th className="px-3 py-3 text-left font-bold sticky left-0 z-10 bg-[#0F4C3A] min-w-[260px]">Servicio</th>
                  <th className="px-3 py-3 text-left font-bold min-w-[160px]">Proveedor</th>
                  {meses.map((m) => <th key={m} className="px-3 py-3 text-right font-bold whitespace-nowrap">{m}</th>)}
                  <th className="px-3 py-3 text-right font-bold bg-[#0c3b2d] whitespace-nowrap">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map(({ pago, meses: valores, total: t, proveedor }) => (
                  <tr key={pago.key}>
                    <td className="px-3 py-2.5 sticky left-0 z-10 bg-white border-r border-slate-200 min-w-[260px] max-w-[320px]">
                      <button type="button" onClick={() => onAbrir(pago)} title="Ver la ficha del servicio" className="group flex items-start gap-1 text-left">
                        <span>
                          <span className="block font-medium text-slate-800 leading-snug group-hover:text-[#0F4C3A] group-hover:underline">{pago.service}</span>
                          <span className="block mt-0.5 font-mono text-[10px] text-slate-400">{pago.contrato}</span>
                        </span>
                        <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-300 group-hover:text-[#0F4C3A]" />
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 max-w-[220px]">{proveedor || '—'}</td>
                    {valores.map((v, i) => (
                      <td key={meses[i]} className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${v > 0 ? 'text-rose-600 font-semibold' : 'text-slate-300'}`}>
                        {v > 0 ? pesos.format(v) : '—'}
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-right font-bold text-rose-700 bg-rose-50/60 tabular-nums whitespace-nowrap">{pesos.format(t)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold border-t-2 border-[#0F4C3A]/30 bg-[#f0f7f4] text-[#0F4C3A]">
                  <td className="px-3 py-3 sticky left-0 z-10 bg-[#f0f7f4]">Total</td>
                  <td />
                  {porMes.map((v, i) => <td key={meses[i]} className="px-3 py-3 text-right tabular-nums whitespace-nowrap">{v > 0 ? pesos.format(v) : '—'}</td>)}
                  <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">{pesos.format(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

export default ReporteDeductivas;
