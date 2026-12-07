import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet, Search, Package, Wrench, LayoutGrid, FileText, X, Loader2, CheckCircle2, AlertTriangle, Info,
  ChevronLeft, ChevronRight, Wand2, Lock, Receipt, CalendarRange, HelpCircle, Calculator, Lightbulb,
  MousePointerClick, ListChecks, Save,
} from 'lucide-react';
import { parseFechaFlexible } from '../utils/fichaServicio';
import { tipoContratacionDe, numeroFolio, type TipoContratacion } from '../utils/servicio2027';
import {
  MESES, MESES_CORTOS, PARTIDAS, CAMPOS_MES, COLUMNA_MAXIMO, aNumero, centavos, mesesDe, pagadoMes, remanenteMes,
  resumenPagos, montoContrato, mesesVigencia, repartir, revisarPagos, mesesCambiados, formatoMoneda, formatoPct,
  type PagoMes, type ContratoPagos, type TipoContrato, type CampoMes,
} from '../utils/pagos2027';

// Pagos 2027: una ficha de pagos por contrato en lugar de la hoja de 80
// columnas. Lo del contrato (número interno, nombre, proveedor, montos,
// vigencia) se hereda del servicio en Mis servicios; aquí se captura el
// calendario de pagos y lo pagado mes por mes, y las cuentas se hacen solas.

export interface GuardadoPagos {
  contrato?: Partial<ContratoPagos>;
  /** "Monto Máximo 2027" del servicio (undefined: no cambió). */
  maximo?: number | null;
  meses: PagoMes[];
}

interface Props {
  servicios: Record<string, any>[];
  contratos: ContratoPagos[];
  mensual: PagoMes[];
  /** null mientras carga; false si faltan las tablas (migración). */
  disponible: boolean | null;
  puedeEditar: (row: Record<string, any>) => boolean;
  colorDeEstatus: (estatus: string) => string;
  onGuardar: (row: Record<string, any>, datos: GuardadoPagos) => Promise<string | null>;
  onAbrirFicha: (row: Record<string, any>, nombre: string) => void;
}

const idDe = (r: Record<string, any>) => Number(r.ID);
const nombreDe = (r: Record<string, any>) => String(r['Nombre del Servicio.'] ?? '').trim() || 'Servicio sin nombre';
const texto = (r: Record<string, any>, col: string) => {
  const t = String(r[col] ?? '').trim();
  return t && !/^n\/?a$/i.test(t) ? t : '';
};
const fecha = (v: unknown) => {
  const d = parseFechaFlexible(v);
  return d ? d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '') : '—';
};
const tieneContrato = (r: Record<string, any>) => !!texto(r, 'No. de contrato') || /adjudic/i.test(String(r.Estatus ?? ''));

const etiquetaCls = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5';
const campoCls = 'w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25 focus:border-[#0F4C3A] tabular-nums';

/** Estado de un mes para los cuadritos: sin nada, pagado completo, a medias, o programado sin pagar. */
const estadoMes = (m: PagoMes): 'vacio' | 'completo' | 'parcial' | 'pendiente' | 'extra' => {
  const pagado = pagadoMes(m);
  if (!m.programado && !pagado) return 'vacio';
  if (!m.programado) return 'extra';
  if (!pagado) return 'pendiente';
  return pagado + 0.005 >= m.programado ? 'completo' : 'parcial';
};
const COLOR_MES: Record<ReturnType<typeof estadoMes>, string> = {
  vacio: 'bg-slate-100 text-slate-400',
  completo: 'bg-emerald-500 text-white',
  parcial: 'bg-amber-400 text-amber-950',
  pendiente: 'bg-white text-slate-500 ring-1 ring-inset ring-slate-300',
  extra: 'bg-sky-500 text-white',
};

/** La rayita de cada mes en la ficha (en blanco no se vería). */
const BARRA_MES: Record<ReturnType<typeof estadoMes>, string> = {
  vacio: 'bg-slate-100', completo: 'bg-emerald-500', parcial: 'bg-amber-400', pendiente: 'bg-slate-400', extra: 'bg-sky-500',
};

// ── Ficha de pagos de un contrato ───────────────────────────────────────────

type MesTexto = Record<CampoMes, string>;
const aTexto = (n: number) => (n ? String(n) : '');

const FichaPagos: React.FC<{
  row: Record<string, any>;
  contrato: ContratoPagos | null;
  meses: PagoMes[];
  editable: boolean;
  onCerrar: () => void;
  onGuardar: Props['onGuardar'];
}> = ({ row, contrato, meses: mesesIniciales, editable, onCerrar, onGuardar }) => {
  const id = idDe(row);
  const maximoInicial = aNumero(row[COLUMNA_MAXIMO]);
  const [tipo, setTipo] = useState<TipoContrato | null>(contrato?.tipo_contrato ?? null);
  const [maximo, setMaximo] = useState(aTexto(maximoInicial ?? 0));
  const [minimo, setMinimo] = useState(aTexto(contrato?.monto_minimo ?? 0));
  const [adjudicado, setAdjudicado] = useState(aTexto(contrato?.monto_adjudicado ?? 0));
  const [paaas, setPaaas] = useState(aTexto(contrato?.monto_paaas ?? 0));
  const [factor, setFactor] = useState(contrato?.factor ?? '');
  const [observaciones, setObservaciones] = useState(contrato?.observaciones ?? '');
  const [mesesTxt, setMesesTxt] = useState<MesTexto[]>(() =>
    mesesIniciales.map((m) => Object.fromEntries(CAMPOS_MES.map((c) => [c, aTexto(m[c])])) as MesTexto));
  const vigencia = useMemo(
    () => mesesVigencia(parseFechaFlexible(row['Vigencia de inicio']), parseFechaFlexible(row['Vigencia de Término'])),
    [row],
  );
  const hoy = new Date();
  const mesInicial = hoy.getFullYear() === 2027 ? hoy.getMonth() + 1 : vigencia[0] ?? 1;
  const [mes, setMes] = useState(mesInicial);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meses: PagoMes[] = mesesTxt.map((t, i) => ({
    servicio_id: id, mes: i + 1,
    ...Object.fromEntries(CAMPOS_MES.map((c) => [c, aNumero(t[c]) ?? 0])),
  }) as PagoMes);
  const numMax = aNumero(maximo);
  const numAdj = aNumero(adjudicado);
  const numMin = aNumero(minimo);
  const monto = montoContrato(numMax, { tipo_contrato: tipo, monto_adjudicado: numAdj });
  const r = resumenPagos(meses, monto);
  const avisos = revisarPagos(meses, monto, vigencia, { tipo_contrato: tipo, monto_minimo: numMin, maximo: numMax });
  const errores = avisos.filter((a) => a.nivel === 'error');
  const m = meses[mes - 1];

  const poner = (campo: CampoMes, v: string) => {
    setMesesTxt((p) => p.map((x, i) => (i === mes - 1 ? { ...x, [campo]: v } : x)));
    setError(null);
  };

  const repartirMonto = () => {
    if (!monto) return;
    const ya = meses.some((x) => x.programado);
    if (ya && !window.confirm('Ya hay meses programados. ¿Reemplazar el calendario con el monto repartido en partes iguales?')) return;
    const rep = repartir(monto, vigencia);
    setMesesTxt((p) => p.map((x, i) => ({ ...x, programado: aTexto(rep[i + 1] ?? 0) })));
  };

  const contratoNuevo: Partial<ContratoPagos> = {
    tipo_contrato: tipo, monto_paaas: aNumero(paaas), monto_adjudicado: numAdj, monto_minimo: numMin,
    factor: factor.trim() || null, observaciones: observaciones.trim() || null,
  };
  const contratoCambio = (Object.keys(contratoNuevo) as (keyof ContratoPagos)[])
    .some((k) => (contratoNuevo[k] ?? null) !== ((contrato?.[k] as unknown) ?? null));
  const maximoCambio = numMax !== maximoInicial;
  const mesesCambio = mesesCambiados(mesesIniciales, meses);
  const sucio = contratoCambio || maximoCambio || mesesCambio.length > 0;

  const cerrar = () => {
    if (sucio && !guardando && !window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
    onCerrar();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) cerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (errores.length) { setError(errores[0].texto); if (errores[0].mes) setMes(errores[0].mes); return; }
    if (!sucio) { onCerrar(); return; }
    setGuardando(true);
    setError(null);
    const err = await onGuardar(row, {
      contrato: contratoCambio ? contratoNuevo : undefined,
      maximo: maximoCambio ? numMax : undefined,
      meses: mesesCambio,
    });
    setGuardando(false);
    if (err) { setError(err); return; }
    onCerrar();
  };

  const dinero = (label: string, valor: string, set: (v: string) => void, idc: string, ayuda?: string) => (
    <div>
      <label htmlFor={idc} className={etiquetaCls}>{label}</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">$</span>
        <input id={idc} inputMode="decimal" disabled={!editable} value={valor} onChange={(e) => { set(e.target.value); setError(null); }} placeholder="0.00" className={`${campoCls} pl-7 disabled:bg-slate-50`} />
      </div>
      {ayuda && <p className="text-[11px] text-slate-400 mt-1">{ayuda}</p>}
    </div>
  );

  const folio = texto(row, 'No. GPYC');

  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center p-2 sm:p-4" style={{ backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={cerrar}>
      <form role="dialog" aria-modal="true" aria-label="Pagos del contrato" noValidate onSubmit={guardar} onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3 flex-shrink-0" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold">Pagos 2027</h3>
              {folio && <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[11px] font-bold">{folio}</span>}
              {!editable && <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"><Lock className="h-3 w-3" /> Sólo lectura</span>}
            </div>
            <p className="text-xs text-emerald-100/80 mt-0.5 leading-snug line-clamp-2">{nombreDe(row)}</p>
          </div>
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* Heredado del servicio */}
          <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
              <Info className="h-3.5 w-3.5" /> Del servicio · se cambia en Mis servicios 2027
            </p>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-sm">
              {[
                ['Estatus', texto(row, 'Estatus') || '—'],
                ['No. de contrato', texto(row, 'No. de contrato') || '—'],
                ['Proveedor', texto(row, 'Proveedor') || '—'],
                ['Monto anteproyecto 2027', formatoMoneda(aNumero(row['Monto solicitado anteproyecto 2027']))],
                ['Suficiencia presupuestaria', formatoMoneda(aNumero(row['Monto de Suficiencia presupuestal']))],
                ['Vigencia', `${fecha(row['Vigencia de inicio'])} – ${fecha(row['Vigencia de Término'])}`],
              ].map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-[11px] text-slate-400">{k}</dt>
                  <dd className="font-semibold text-slate-700 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Contrato */}
          <section>
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A]"><Receipt className="h-4 w-4" /></span>
              Montos del contrato
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <span className={etiquetaCls}>Tipo de contrato</span>
                <div role="radiogroup" aria-label="Tipo de contrato" className="grid grid-cols-2 gap-2 sm:w-96">
                  {(['Abierto', 'Cerrado'] as const).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={tipo === t} disabled={!editable}
                      onClick={() => { setTipo(tipo === t ? null : t); setError(null); }}
                      className={`rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${tipo === t ? 'border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] ring-2 ring-[#0F4C3A]/15' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                      {t}
                      <span className="block text-[10px] font-medium text-slate-400">{t === 'Abierto' ? 'Mínimo y máximo' : 'Monto adjudicado'}</span>
                    </button>
                  ))}
                </div>
              </div>
              {tipo !== 'Cerrado' && dinero('Monto mínimo', minimo, setMinimo, 'p27-minimo')}
              {tipo !== 'Cerrado' && dinero('Monto máximo', maximo, setMaximo, 'p27-maximo', 'Es el "Monto máximo 2027" del servicio.')}
              {tipo !== 'Abierto' && dinero('Monto adjudicado (contrato cerrado)', adjudicado, setAdjudicado, 'p27-adjudicado')}
              {dinero('Monto P.A.A.A.S.', paaas, setPaaas, 'p27-paaas')}
              <div>
                <label htmlFor="p27-factor" className={etiquetaCls}>Factor (anexo administrativo)</label>
                <input id="p27-factor" disabled={!editable} value={factor} onChange={(e) => setFactor(e.target.value)} placeholder="Ej. 1.05" className={`${campoCls} disabled:bg-slate-50`} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="p27-obs" className={etiquetaCls}>Observaciones</label>
                <textarea id="p27-obs" rows={2} disabled={!editable} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} className={`${campoCls} resize-y disabled:bg-slate-50`} placeholder="Algo que convenga saber de los pagos de este contrato." />
              </div>
            </div>
          </section>

          {/* Calendario de pagos */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A]"><CalendarRange className="h-4 w-4" /></span>
                Calendario de pagos 2027
              </h4>
              {editable && (
                <button type="button" onClick={repartirMonto} disabled={!monto || !vigencia.length}
                  title={monto ? `Reparte ${formatoMoneda(monto)} en partes iguales entre los ${vigencia.length} meses de la vigencia` : 'Captura primero el monto del contrato'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                  <Wand2 className="h-3.5 w-3.5" /> Repartir el monto en la vigencia
                </button>
              )}
            </div>

            {/* Los 12 meses */}
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5" role="tablist" aria-label="Meses">
              {meses.map((x) => {
                const activo = x.mes === mes;
                const est = estadoMes(x);
                const fuera = !vigencia.includes(x.mes);
                return (
                  <button key={x.mes} type="button" role="tab" aria-selected={activo} onClick={() => setMes(x.mes)}
                    title={`${MESES[x.mes - 1]}: programado ${formatoMoneda(x.programado)}, pagado ${formatoMoneda(pagadoMes(x))}${fuera ? ' · fuera de la vigencia' : ''}`}
                    className={`rounded-xl border px-1 py-1.5 text-center transition-all ${activo ? 'border-[#0F4C3A] ring-2 ring-[#0F4C3A]/20 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'} ${fuera ? 'opacity-50' : ''}`}>
                    <span className="block text-[11px] font-bold text-slate-700">{MESES_CORTOS[x.mes - 1]}</span>
                    <span className={`mx-auto mt-1 block h-1.5 w-6 rounded-full ${BARRA_MES[est]}`} />
                  </button>
                );
              })}
            </div>

            {/* El mes elegido */}
            <div className="mt-3 rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <button type="button" onClick={() => setMes((x) => Math.max(1, x - 1))} disabled={mes === 1} aria-label="Mes anterior" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
                <p className="text-sm font-bold text-slate-800">
                  {MESES[mes - 1]} 2027
                  {!vigencia.includes(mes) && <span className="ml-2 text-[11px] font-semibold text-amber-600">fuera de la vigencia</span>}
                </p>
                <button type="button" onClick={() => setMes((x) => Math.min(12, x + 1))} disabled={mes === 12} aria-label="Mes siguiente" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {([{ campo: 'programado', etiqueta: 'Programado (calendario)' }, ...PARTIDAS] as const).map((p) => (
                  <div key={p.campo}>
                    <label htmlFor={`p27-${p.campo}`} className={`${etiquetaCls} lg:min-h-[2.4rem] lg:flex lg:items-end ${p.campo === 'deductivas' ? 'text-red-600' : ''}`}>{p.etiqueta}</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">{p.campo === 'deductivas' ? '−$' : '$'}</span>
                      <input id={`p27-${p.campo}`} inputMode="decimal" disabled={!editable} value={mesesTxt[mes - 1][p.campo]}
                        onChange={(e) => poner(p.campo, e.target.value)} placeholder="0.00"
                        className={`${campoCls} ${p.campo === 'deductivas' ? 'pl-9' : 'pl-7'} disabled:bg-slate-50 ${p.campo === 'programado' ? 'bg-emerald-50/50' : ''}`} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <span>Pagado: <b className="text-slate-800 tabular-nums">{formatoMoneda(pagadoMes(m))}</b></span>
                <span>Remanente del mes: <b className={`tabular-nums ${remanenteMes(m) > 0 ? 'text-amber-700' : remanenteMes(m) < 0 ? 'text-sky-700' : 'text-slate-800'}`}>{formatoMoneda(remanenteMes(m))}</b></span>
                <span className="text-[11px] text-slate-400">Pagado = preventivos + correctivos detectados + correctivos − deductivas</span>
              </div>
            </div>

            {/* Los 12 meses en tabla */}
            <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-bold">Mes</th>
                    <th className="px-3 py-2 text-right font-bold">Programado</th>
                    <th className="px-3 py-2 text-right font-bold">Pagado</th>
                    <th className="px-3 py-2 text-right font-bold">Remanente</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {meses.map((x) => (
                    <tr key={x.mes} onClick={() => setMes(x.mes)} className={`cursor-pointer ${x.mes === mes ? 'bg-emerald-50/60' : 'hover:bg-slate-50'} ${!vigencia.includes(x.mes) ? 'text-slate-400' : 'text-slate-700'}`}>
                      <td className="px-3 py-1.5 font-semibold">{MESES[x.mes - 1]}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{x.programado ? formatoMoneda(x.programado) : '—'}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{pagadoMes(x) ? formatoMoneda(pagadoMes(x)) : '—'}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{x.programado || pagadoMes(x) ? formatoMoneda(remanenteMes(x)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 font-bold text-slate-800">
                  <tr>
                    <td className="px-3 py-2">Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatoMoneda(r.programado)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatoMoneda(r.pagado)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatoMoneda(r.remanente)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {avisos.filter((a) => a.nivel === 'aviso').length > 0 && (
            <ul className="space-y-1">
              {avisos.filter((a) => a.nivel === 'aviso').map((a) => (
                <li key={a.texto} className="flex items-start gap-1.5 text-xs text-amber-700"><AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-px" /> {a.texto}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Resumen y guardar */}
        <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 sm:px-6 py-3 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              ['Total pagado', formatoMoneda(r.pagado)],
              ['Saldo restante', formatoMoneda(r.saldo)],
              ['Avance', formatoPct(r.avance)],
              ['Remanente', formatoMoneda(r.remanente)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white border border-slate-200 px-3 py-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</p>
                <p className="font-bold text-slate-800 tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:justify-end">
            {(error || errores.length > 0) && (
              <p role="alert" className="sm:mr-auto flex items-start gap-1.5 text-sm font-medium text-red-600">
                <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" /> {error ?? errores[0].texto}
              </p>
            )}
            <button type="button" onClick={cerrar} className="px-3 py-2.5 text-sm font-semibold text-slate-500 hover:text-slate-700">{editable ? 'Cancelar' : 'Cerrar'}</button>
            {editable && (
              <button type="submit" disabled={guardando} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30] disabled:opacity-60 shadow-md shadow-[#0F4C3A]/20">
                {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {guardando ? 'Guardando…' : 'Guardar pagos'}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

// ── ¿Cómo funciona? ─────────────────────────────────────────────────────────

const LLAVE_VISTO = 'aifa-pagos2027-ayuda-vista';

/** Guía de la pantalla: pasos, cuentas con un ejemplo y qué significan los colores. */
const AyudaPagos: React.FC<{ onCerrar: () => void; puedeCapturar: boolean }> = ({ onCerrar, puedeCapturar }) => {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCerrar]);

  const pasos = [
    { icono: Search, titulo: 'Busca el contrato', texto: 'Por su número interno (GPyC-001), nombre, proveedor o número de contrato. Arriba separas Adquisiciones y Servicios.' },
    { icono: MousePointerClick, titulo: 'Pulsa "Registrar pagos"', texto: 'Se abre su ficha. Arriba, en gris, lo que viene de Mis servicios (contrato, proveedor, montos y vigencia): eso se cambia allá, no aquí.' },
    { icono: Receipt, titulo: 'Llena los montos del contrato', texto: 'Elige Abierto (monto mínimo y máximo) o Cerrado (monto adjudicado). Si aplica, el monto P.A.A.A.S. y el factor del anexo administrativo. Se hace una sola vez.' },
    { icono: CalendarRange, titulo: 'Programa el calendario', texto: 'Elige el mes y escribe cuánto se tiene programado pagar. O pulsa "Repartir el monto en la vigencia" y lo llena solo, en partes iguales, en los meses que dura el contrato.' },
    { icono: ListChecks, titulo: 'Registra lo pagado cada mes', texto: 'En el mes que toca escribe Preventivos, Correctivos detectados, Correctivos y Deductivas. Ves al momento cuánto se pagó y cuánto quedó pendiente.' },
    { icono: Save, titulo: 'Guarda', texto: 'Pulsa "Guardar pagos". Sólo se guardan los meses que cambiaste, y la tarjeta, los totales y la gráfica se actualizan solos.' },
  ];

  const colores = [
    ['completo', 'Se pagó lo programado'],
    ['parcial', 'Se pagó una parte'],
    ['pendiente', 'Programado y sin pago'],
    ['extra', 'Pagado sin estar programado'],
    ['vacio', 'Sin nada capturado'],
  ] as const;

  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center p-3 sm:p-4" style={{ backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label="Cómo funciona Pagos 2027" className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3 flex-shrink-0" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div>
            <h3 className="text-base font-bold">¿Cómo funciona Pagos 2027?</h3>
            <p className="text-xs text-emerald-100/80 mt-0.5">Ya no se llena una tabla: cada contrato tiene su ficha de pagos.</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {!puedeCapturar && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
              <Lock className="h-4 w-4 flex-shrink-0 mt-px" />
              <span>Tu perfil sólo puede <b>consultar</b>: verás "Ver pagos" en lugar de "Registrar pagos". Para capturar, pide permiso de Operador a un administrador.</span>
            </p>
          )}

          <ol className="space-y-4">
            {pasos.map((p, i) => (
              <li key={p.titulo} className="flex gap-3.5">
                <span className="flex h-8 w-8 rounded-xl bg-[#0F4C3A] text-white items-center justify-center font-black text-sm flex-shrink-0">{i + 1}</span>
                <div className="min-w-0 pt-0.5">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-slate-800"><p.icono className="h-3.5 w-3.5 text-[#0F4C3A]" /> {p.titulo}</p>
                  <p className="text-[13px] text-slate-600 leading-relaxed mt-0.5">{p.texto}</p>
                </div>
              </li>
            ))}
          </ol>

          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500"><Calculator className="h-3.5 w-3.5" /> Las cuentas (se hacen solas)</p>
            <ul className="space-y-1.5 text-[13px] text-slate-700">
              <li><b>Pagado del mes</b> = Preventivos + Correctivos detectados + Correctivos − Deductivas</li>
              <li><b>Remanente del mes</b> = Programado − Pagado</li>
              <li><b>Saldo restante</b> = Monto del contrato − Total pagado</li>
              <li><b>Avance</b> = Total pagado ÷ Monto del contrato</li>
            </ul>
            <p className="text-[12px] text-slate-500">El monto del contrato es el <b>máximo</b> si es abierto y el <b>adjudicado</b> si es cerrado.</p>
            <div className="rounded-xl bg-white border border-slate-200 p-3 text-[12px] text-slate-600">
              <p className="font-bold text-slate-700 mb-1">Ejemplo: contrato de $120.00, enero programado $7.00</p>
              <p>Preventivos $5 + Correctivos detectados $2 + Correctivos $2 − Deductivas $5 = <b>Pagado $4.00</b></p>
              <p>Remanente de enero: $7 − $4 = <b>$3.00</b> · Saldo: $120 − $4 = <b>$116.00</b> · Avance: <b>3%</b></p>
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Los cuadritos de cada mes</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {colores.map(([k, t]) => (
                <span key={k} className="inline-flex items-center gap-2 text-[13px] text-slate-600"><span className={`h-4 w-4 rounded ${COLOR_MES[k]}`} /> {t}</span>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-700"><Lightbulb className="h-3.5 w-3.5" /> Bueno saber</p>
            <ul className="list-disc pl-5 space-y-1 text-[13px] text-slate-700">
              <li>No deja guardar cantidades negativas ni deductivas mayores que lo pagado en el mes.</li>
              <li>Avisa (pero sí guarda) si un pago cae fuera de la vigencia o si lo programado o pagado pasa el monto del contrato.</li>
              <li>Si cambias el monto máximo aquí, también cambia en Mis servicios: es el mismo dato.</li>
              <li>Cada quien registra pagos de sus servicios; un administrador, de todos.</li>
              <li>"Sólo con contrato o pagos" deja ver únicamente los que ya tienen contrato, están adjudicados o tienen pagos.</li>
            </ul>
          </section>
        </div>

        <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 sm:px-6 py-3 flex justify-end">
          <button type="button" onClick={onCerrar} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30]">
            <CheckCircle2 className="h-4 w-4" /> Entendido
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Lista de contratos ──────────────────────────────────────────────────────

type FiltroTipo = 'todos' | TipoContratacion;

const Pagos2027: React.FC<Props> = ({ servicios, contratos, mensual, disponible, puedeEditar, colorDeEstatus, onGuardar, onAbrirFicha }) => {
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('todos');
  // De entrada, todos: en 2027 casi nada está adjudicado todavía y con el
  // filtro puesto la pantalla salía vacía. La casilla deja ver sólo los que
  // ya tienen contrato o pagos.
  const [soloContrato, setSoloContrato] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState<number | null>(null);
  // La guía se abre sola la primera vez que alguien entra a esta pantalla.
  const [verAyuda, setVerAyuda] = useState(() => {
    try { return !localStorage.getItem(LLAVE_VISTO); } catch { return false; }
  });
  const cerrarAyuda = () => {
    setVerAyuda(false);
    try { localStorage.setItem(LLAVE_VISTO, '1'); } catch { /* sin almacenamiento: no pasa nada */ }
  };

  const filas = useMemo(() => servicios.map((row) => {
    const id = idDe(row);
    const contrato = contratos.find((c) => c.servicio_id === id) ?? null;
    const meses = mesesDe(id, mensual);
    const monto = montoContrato(aNumero(row[COLUMNA_MAXIMO]), contrato);
    return { row, id, contrato, meses, resumen: resumenPagos(meses, monto), tipo: tipoContratacionDe(row) };
  }), [servicios, contratos, mensual]);

  const conContrato = filas.filter((f) => tieneContrato(f.row) || f.resumen.mesesCapturados > 0);
  const base = soloContrato ? conContrato : filas;
  const cuentaTipo = {
    todos: base.length,
    'Adquisición': base.filter((f) => f.tipo === 'Adquisición').length,
    'Servicio': base.filter((f) => f.tipo === 'Servicio').length,
  };
  const q = busqueda.trim().toLowerCase();
  const visibles = base
    .filter((f) => filtroTipo === 'todos' || f.tipo === filtroTipo)
    .filter((f) => !q || [nombreDe(f.row), texto(f.row, 'No. GPYC'), texto(f.row, 'Proveedor'), texto(f.row, 'No. de contrato')].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => (numeroFolio(a.row['No. GPYC']) ?? Infinity) - (numeroFolio(b.row['No. GPYC']) ?? Infinity) || a.id - b.id);

  // Totales de lo que se está viendo.
  const tot = visibles.reduce((t, f) => ({
    monto: t.monto + (f.resumen.monto ?? 0),
    programado: t.programado + f.resumen.programado,
    pagado: t.pagado + f.resumen.pagado,
    remanente: t.remanente + f.resumen.remanente,
  }), { monto: 0, programado: 0, pagado: 0, remanente: 0 });
  const porMes = MESES.map((_, i) => ({
    programado: centavos(visibles.reduce((s, f) => s + f.meses[i].programado, 0)),
    pagado: centavos(visibles.reduce((s, f) => s + pagadoMes(f.meses[i]), 0)),
  }));
  const topeMes = Math.max(1, ...porMes.map((x) => Math.max(x.programado, x.pagado)));

  const elegido = filas.find((f) => f.id === abierto) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="hidden sm:flex h-12 w-12 rounded-2xl text-white items-center justify-center shadow-lg flex-shrink-0" style={{ background: 'linear-gradient(135deg, #0F4C3A, #1B3A5E)' }}>
            <Wallet className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Pagos 2027</h1>
            <p className="text-slate-500 text-sm mt-0.5 max-w-2xl">
              Calendario de pagos y lo pagado de cada contrato, mes por mes. Los datos del contrato vienen de Mis servicios; el total pagado, el saldo y el avance se calculan solos.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVerAyuda(true)}
          className="self-start lg:self-auto inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-600 border border-slate-200 bg-white rounded-xl hover:bg-slate-50 hover:text-[#0F4C3A] transition-colors shadow-sm"
        >
          <HelpCircle className="h-4 w-4" /> ¿Cómo funciona?
        </button>
      </div>

      {disponible === false && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <span>Todavía no se pueden capturar pagos: falta activar Pagos 2027 en la base de datos (migración 20261207000000). Lo que ves abajo viene de Mis servicios.</span>
        </div>
      )}

      {/* Totales */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          ['Contratos', `${conContrato.length} de ${filas.length}`, 'con contrato o pagos'],
          ['Monto de los contratos', formatoMoneda(centavos(tot.monto)), 'máximo o adjudicado'],
          ['Programado 2027', formatoMoneda(centavos(tot.programado)), 'calendario de pagos'],
          ['Pagado', formatoMoneda(centavos(tot.pagado)), tot.monto ? `${formatoPct(tot.pagado / tot.monto)} de avance` : ''],
          ['Remanente', formatoMoneda(centavos(tot.remanente)), 'programado sin pagar'],
        ].map(([k, v, s]) => (
          <div key={k} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{k}</p>
            <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{v}</p>
            {s && <p className="text-[11px] text-slate-400">{s}</p>}
          </div>
        ))}
      </div>

      {/* Por mes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-sm font-bold text-slate-800">Programado contra pagado, por mes</p>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-emerald-200" /> Programado</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-[#0F4C3A]" /> Pagado</span>
          </div>
        </div>
        <div className="grid grid-cols-12 gap-1.5 sm:gap-3 items-end h-32">
          {porMes.map((x, i) => (
            <div key={i} className="flex h-full flex-col items-center justify-end gap-1" title={`${MESES[i]}: programado ${formatoMoneda(x.programado)}, pagado ${formatoMoneda(x.pagado)}`}>
              <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                <div className="w-1/2 max-w-[18px] rounded-t bg-emerald-200" style={{ height: `${(x.programado / topeMes) * 100}%` }} />
                <div className="w-1/2 max-w-[18px] rounded-t bg-[#0F4C3A]" style={{ height: `${(x.pagado / topeMes) * 100}%` }} />
              </div>
              <span className="text-[10px] font-semibold text-slate-500">{MESES_CORTOS[i]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1" role="tablist" aria-label="Adquisiciones o servicios">
            {([
              { id: 'Adquisición', etiqueta: 'Adquisiciones', icono: Package },
              { id: 'Servicio', etiqueta: 'Servicios', icono: Wrench },
              { id: 'todos', etiqueta: 'Todos', icono: LayoutGrid },
            ] as const).map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={filtroTipo === t.id} onClick={() => setFiltroTipo(t.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${filtroTipo === t.id ? 'bg-white text-[#0F4C3A] shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                <t.icono className="h-4 w-4" /> {t.etiqueta}
                <span className={`text-xs tabular-nums ${filtroTipo === t.id ? 'text-[#0F4C3A]/60' : 'text-slate-400'}`}>{cuentaTipo[t.id]}</span>
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 cursor-pointer select-none">
            <input type="checkbox" checked={soloContrato} onChange={(e) => setSoloContrato(e.target.checked)} className="accent-[#0F4C3A] h-4 w-4" />
            Sólo con contrato o pagos
          </label>
        </div>
        <div className="relative lg:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar GPyC, servicio, proveedor o contrato" aria-label="Buscar contrato" className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25" />
        </div>
      </div>

      {/* Contratos */}
      {visibles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Receipt className="h-10 w-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-600">{filas.length === 0 ? 'Todavía no hay servicios en 2027.' : 'Nada por aquí.'}</p>
          {soloContrato && filas.length > 0 && (
            <p className="text-xs text-slate-400 mt-1">Sólo se muestran los que ya tienen número de contrato o están adjudicados. Quita la casilla "Sólo con contrato o pagos" para ver todos.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {visibles.map((f) => {
            const est = texto(f.row, 'Estatus');
            const color = colorDeEstatus(est || 'Sin estatus');
            const editable = !!disponible && puedeEditar(f.row);
            const avance = Math.min(1, Math.max(0, f.resumen.avance ?? 0));
            return (
              <article key={f.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border" style={{ borderColor: color, backgroundColor: `${color}18`, color: '#1e293b' }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} /> {est || 'Sin estatus'}
                      </span>
                      {f.contrato?.tipo_contrato && <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Contrato {f.contrato.tipo_contrato.toLowerCase()}</span>}
                    </div>
                    <p className="text-sm font-bold text-slate-800 leading-snug">{nombreDe(f.row)}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {[texto(f.row, 'Proveedor'), texto(f.row, 'No. de contrato')].filter(Boolean).join(' · ') || 'Sin proveedor ni contrato todavía'}
                    </p>
                  </div>
                  {texto(f.row, 'No. GPYC') && (
                    <span className="flex-shrink-0 px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-mono text-[11px] font-bold text-slate-700">{texto(f.row, 'No. GPYC')}</span>
                  )}
                </div>

                <div className="grid grid-cols-12 gap-1" aria-label="Meses">
                  {f.meses.map((x) => {
                    const e = estadoMes(x);
                    return (
                      <span key={x.mes} title={`${MESES[x.mes - 1]}: programado ${formatoMoneda(x.programado)}, pagado ${formatoMoneda(pagadoMes(x))}`}
                        className={`rounded-md py-1 text-center text-[9px] font-bold ${COLOR_MES[e]}`}>
                        {MESES_CORTOS[x.mes - 1].charAt(0)}
                      </span>
                    );
                  })}
                </div>

                <div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-[#0F4C3A]" style={{ width: `${avance * 100}%` }} />
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 text-[11px]">
                    <span className="text-slate-500">Pagado <b className="block text-slate-800 tabular-nums">{formatoMoneda(f.resumen.pagado)}</b></span>
                    <span className="text-slate-500">Saldo <b className="block text-slate-800 tabular-nums">{formatoMoneda(f.resumen.saldo)}</b></span>
                    <span className="text-slate-500">Avance <b className="block text-slate-800 tabular-nums">{formatoPct(f.resumen.avance)}</b></span>
                    <span className="text-slate-500">Remanente <b className={`block tabular-nums ${f.resumen.remanente > 0 ? 'text-amber-700' : 'text-slate-800'}`}>{formatoMoneda(f.resumen.remanente)}</b></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-auto pt-1">
                  <button type="button" onClick={() => setAbierto(f.id)} disabled={disponible === null}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold ${editable ? 'bg-[#0F4C3A] text-white hover:bg-[#0d3f30] shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'} disabled:opacity-40`}>
                    <Receipt className="h-3.5 w-3.5" /> {editable ? 'Registrar pagos' : 'Ver pagos'}
                  </button>
                  <button type="button" onClick={() => onAbrirFicha(f.row, nombreDe(f.row))} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-500 text-xs font-semibold hover:text-[#0F4C3A]">
                    <FileText className="h-3.5 w-3.5" /> Ficha
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
        <span className="font-semibold">Meses:</span>
        {([['completo', 'Pagado lo programado'], ['parcial', 'Pagado en parte'], ['pendiente', 'Programado sin pago'], ['extra', 'Pagado sin programar'], ['vacio', 'Sin nada']] as const).map(([k, t]) => (
          <span key={k} className="inline-flex items-center gap-1"><span className={`h-3 w-3 rounded ${COLOR_MES[k]}`} /> {t}</span>
        ))}
      </div>

      {verAyuda && <AyudaPagos onCerrar={cerrarAyuda} puedeCapturar={!!disponible && servicios.some(puedeEditar)} />}

      {elegido && (
        <FichaPagos
          key={elegido.id}
          row={elegido.row}
          contrato={elegido.contrato}
          meses={elegido.meses}
          editable={!!disponible && puedeEditar(elegido.row)}
          onCerrar={() => setAbierto(null)}
          onGuardar={onGuardar}
        />
      )}
    </div>
  );
};

export default Pagos2027;
