import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet, Search, Package, Wrench, LayoutGrid, FileText, X, Loader2, CheckCircle2, AlertTriangle, Info,
  ChevronLeft, ChevronRight, Wand2, Lock, Receipt, CalendarRange, HelpCircle, Calculator, Lightbulb,
  MousePointerClick, ListChecks, Save, Plus, Trash2, Files,
} from 'lucide-react';
import { parseFechaFlexible } from '../utils/fichaServicio';
import { tipoContratacionDe, numeroFolio, type TipoContratacion, type ValoresFicha } from '../utils/servicio2027';
import {
  MESES, MESES_CORTOS, PARTIDAS, CAMPOS_MES, COLUMNA_MAXIMO, aNumero, centavos, mesesDe, pagadoMes, cubiertoMes, remanenteMes,
  resumenPagos, montoContrato, mesesVigencia, repartir, revisarPagos, mesesCambiados, formatoMoneda, formatoPct,
  type PagoMes, type ContratoPagos, type TipoContrato, type CampoMes,
} from '../utils/pagos2027';
import {
  CAMPOS_CONTRATO_EXTRA, borradorDe, borradorNuevo, cambiosPagosExtra, sinCambiosContratos, validarContratos, contratosExtraDe,
  mesesDeExtra, sumarContratos, resumenServicio, tituloContrato,
  type BorradorPagos, type CambiosContratos, type ContratoExtra, type PagoMesExtra,
} from '../utils/contratosExtra';

// Pagos 2027: una ficha de pagos por contrato en lugar de la hoja de 80
// columnas. Lo del contrato (número interno, nombre, proveedor, montos,
// vigencia) se hereda del servicio en Mis servicios; aquí se captura el
// calendario de pagos y lo pagado mes por mes, y las cuentas se hacen solas.

export interface GuardadoPagos {
  contrato?: Partial<ContratoPagos>;
  /** "Monto Máximo 2027" del servicio (undefined: no cambió). */
  maximo?: number | null;
  meses: PagoMes[];
  /** Contratos adicionales del servicio (undefined: no cambiaron). */
  extras?: CambiosContratos;
}

interface Props {
  servicios: Record<string, any>[];
  contratos: ContratoPagos[];
  mensual: PagoMes[];
  /** null mientras carga; false si faltan las tablas (migración). */
  disponible: boolean | null;
  /** Contratos adicionales de 2027 (el 2, el 3… de cada servicio) y sus pagos. */
  extras: ContratoExtra[];
  mensualExtra: PagoMesExtra[];
  /** null mientras carga; false si faltan sus tablas (migración 20261209000000). */
  extrasDisponible: boolean | null;
  /** Con pagos registrados, sólo un administrador puede quitar un contrato. */
  puedeQuitarContrato: (id: string) => boolean;
  sugerenciasProveedor: string[];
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
  const pagado = cubiertoMes(m);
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
const PRINCIPAL = 'principal';

/** Un contrato mientras se edita: el del servicio o uno adicional. */
interface Edicion {
  /** 'principal' o el id del contrato adicional. */
  id: string;
  nuevo: boolean;
  orden: number;
  tipo: TipoContrato | null;
  maximo: string;
  minimo: string;
  adjudicado: string;
  paaas: string;
  factor: string;
  observaciones: string;
  mesesTxt: MesTexto[];
  /** Proveedor, número y vigencia (sólo los adicionales: el principal los hereda). */
  valores: ValoresFicha;
  /** Mes que se está viendo. */
  mes: number;
}

const mesDeEntrada = (vigencia: number[]) => {
  const hoy = new Date();
  return hoy.getFullYear() === 2027 ? hoy.getMonth() + 1 : vigencia[0] ?? 1;
};

const edicionDe = (
  base: Pick<Edicion, 'id' | 'nuevo' | 'orden' | 'valores'>,
  c: Pick<ContratoPagos, 'tipo_contrato' | 'monto_paaas' | 'monto_adjudicado' | 'monto_minimo' | 'factor' | 'observaciones'> | null,
  maximo: number | null,
  meses: PagoMes[],
  vigencia: number[],
): Edicion => ({
  ...base,
  tipo: c?.tipo_contrato ?? null,
  maximo: aTexto(maximo ?? 0),
  minimo: aTexto(c?.monto_minimo ?? 0),
  adjudicado: aTexto(c?.monto_adjudicado ?? 0),
  paaas: aTexto(c?.monto_paaas ?? 0),
  factor: c?.factor ?? '',
  observaciones: c?.observaciones ?? '',
  mesesTxt: meses.map((m) => Object.fromEntries(CAMPOS_MES.map((k) => [k, aTexto(m[k])])) as MesTexto),
  mes: mesDeEntrada(vigencia),
});

/** Todo lo que se calcula de un contrato en edición. */
const calcular = (e: Edicion, row: Record<string, any>) => {
  const [ini, fin] = e.id === PRINCIPAL
    ? [row['Vigencia de inicio'], row['Vigencia de Término']]
    : [e.valores.vigencia_inicio, e.valores.vigencia_termino];
  const vigencia = mesesVigencia(parseFechaFlexible(ini), parseFechaFlexible(fin));
  const meses: PagoMes[] = e.mesesTxt.map((t, i) => ({
    servicio_id: idDe(row), mes: i + 1,
    ...Object.fromEntries(CAMPOS_MES.map((c) => [c, aNumero(t[c]) ?? 0])),
  }) as PagoMes);
  const maximo = aNumero(e.maximo);
  const montos = {
    tipo_contrato: e.tipo, monto_paaas: aNumero(e.paaas), monto_adjudicado: aNumero(e.adjudicado), monto_minimo: aNumero(e.minimo),
    factor: e.factor.trim() || null, observaciones: e.observaciones.trim() || null,
  };
  const monto = montoContrato(maximo, montos);
  return {
    vigencia, meses, maximo, montos, monto,
    r: resumenPagos(meses, monto),
    avisos: revisarPagos(meses, monto, vigencia, { tipo_contrato: e.tipo, monto_minimo: montos.monto_minimo, maximo }),
  };
};

const borradorPagos = (e: Edicion, row: Record<string, any>): BorradorPagos => {
  const { montos, maximo, meses } = calcular(e, row);
  return { id: e.id, nuevo: e.nuevo, orden: e.orden, valores: e.valores, montos: { ...montos, monto_maximo: maximo }, meses };
};

const FichaPagos: React.FC<{
  row: Record<string, any>;
  contrato: ContratoPagos | null;
  meses: PagoMes[];
  extras: ContratoExtra[];
  mensualExtra: PagoMesExtra[];
  extrasDisponible: boolean | null;
  puedeQuitarContrato: (id: string) => boolean;
  sugerenciasProveedor: string[];
  editable: boolean;
  onCerrar: () => void;
  onGuardar: Props['onGuardar'];
}> = ({ row, contrato, meses: mesesIniciales, extras, mensualExtra, extrasDisponible, puedeQuitarContrato, sugerenciasProveedor, editable, onCerrar, onGuardar }) => {
  const maximoInicial = aNumero(row[COLUMNA_MAXIMO]);
  const [iniciales] = useState<Edicion[]>(() => [
    edicionDe({ id: PRINCIPAL, nuevo: false, orden: 0, valores: {} }, contrato, maximoInicial, mesesIniciales,
      mesesVigencia(parseFechaFlexible(row['Vigencia de inicio']), parseFechaFlexible(row['Vigencia de Término']))),
    ...extras.map((c) => edicionDe(borradorDe(c), c, c.monto_maximo, mesesDeExtra(c, mensualExtra),
      mesesVigencia(parseFechaFlexible(c.vigencia_inicio), parseFechaFlexible(c.vigencia_termino)))),
  ]);
  // El primero es siempre el contrato del servicio; los demás, los adicionales.
  const [contratos, setContratos] = useState<Edicion[]>(iniciales);
  const [activo, setActivo] = useState<string>(PRINCIPAL);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [erroresCampo, setErroresCampo] = useState<Record<string, string>>({});

  const calculos = contratos.map((e) => calcular(e, row));
  const indice = Math.max(0, contratos.findIndex((e) => e.id === activo));
  const ed = contratos[indice];
  const esPrincipal = ed.id === PRINCIPAL;
  const varios = contratos.length > 1;
  const tituloDe = (i: number) => (i === 0 ? 'Contrato 1' : tituloContrato(i - 1));
  const { vigencia, meses, monto, r } = calculos[indice];
  const { tipo, mes } = ed;
  const m = meses[mes - 1];
  const total = resumenServicio(calculos.map((c) => ({ meses: c.meses, monto: c.monto })));

  const avisos = calculos.flatMap((c, i) => c.avisos.map((a) => ({ ...a, contrato: contratos[i].id, texto: varios ? `${tituloDe(i)} · ${a.texto}` : a.texto })));
  const errores = avisos.filter((a) => a.nivel === 'error');

  const cambiar = (parcial: Partial<Edicion>) => {
    setContratos((p) => p.map((e) => (e.id === ed.id ? { ...e, ...parcial } : e)));
  };
  const setMes = (x: number) => cambiar({ mes: Math.min(12, Math.max(1, x)) });
  const poner = (campo: CampoMes, v: string) => {
    cambiar({ mesesTxt: ed.mesesTxt.map((x, i) => (i === mes - 1 ? { ...x, [campo]: v } : x)) });
    setError(null);
  };
  const ponerDato = (col: string, v: string) => {
    cambiar({ valores: { ...ed.valores, [col]: v } });
    setErroresCampo((p) => { const { [`${ed.id}|${col}`]: _, ...resto } = p; return resto; });
    setError(null);
  };

  const repartirMonto = () => {
    if (!monto) return;
    const ya = meses.some((x) => x.programado);
    if (ya && !window.confirm('Ya hay meses programados. ¿Reemplazar el calendario con el monto repartido en partes iguales?')) return;
    const rep = repartir(monto, vigencia);
    cambiar({ mesesTxt: ed.mesesTxt.map((x, i) => ({ ...x, programado: aTexto(rep[i + 1] ?? 0) })) });
  };

  const agregarContrato = () => {
    const b = borradorNuevo(contratos, crypto.randomUUID());
    setContratos((p) => [...p, edicionDe(b, null, null, mesesDe(0, []), [])]);
    setActivo(b.id);
    setError(null);
    requestAnimationFrame(() => document.getElementById('p27-x-proveedor')?.focus());
  };
  const quitarContrato = () => {
    const numero = String(ed.valores.no_contrato ?? '').trim();
    const aviso = `¿Quitar el ${tituloDe(indice)}${numero ? ` (${numero})` : ''}?`
      + (ed.nuevo ? ' Se pierde lo que capturaste de él.' : ` Se borra al pulsar "Guardar pagos", junto con su calendario${r.pagado ? ` y sus pagos (${formatoMoneda(r.pagado)})` : ''}.`);
    if (!window.confirm(aviso)) return;
    setContratos((p) => p.filter((e) => e.id !== ed.id));
    setActivo(PRINCIPAL);
    setError(null);
  };

  // ── Qué cambió ──
  const principal = calculos[0];
  const contratoNuevo: Partial<ContratoPagos> = principal.montos;
  const contratoCambio = (Object.keys(contratoNuevo) as (keyof ContratoPagos)[])
    .some((k) => (contratoNuevo[k] ?? null) !== ((contrato?.[k] as unknown) ?? null));
  const maximoCambio = principal.maximo !== maximoInicial;
  const mesesCambio = mesesCambiados(mesesIniciales, principal.meses);
  const extrasCambio = cambiosPagosExtra(
    iniciales.slice(1).map((e) => borradorPagos(e, row)),
    contratos.slice(1).map((e) => borradorPagos(e, row)),
  );
  const hayExtras = !sinCambiosContratos(extrasCambio);
  const sucio = contratoCambio || maximoCambio || mesesCambio.length > 0 || hayExtras;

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
    if (errores.length) {
      const x = errores[0];
      setError(x.texto);
      setActivo(x.contrato);
      if (x.mes) setContratos((p) => p.map((c) => (c.id === x.contrato ? { ...c, mes: x.mes! } : c)));
      return;
    }
    const campos = validarContratos(contratos.slice(1), row['No. de contrato']);
    setErroresCampo(campos);
    const [primero] = Object.keys(campos);
    if (primero) {
      const id = primero.split('|')[0];
      setActivo(id);
      setError(`${tituloDe(contratos.findIndex((c) => c.id === id))} · ${campos[primero]}`);
      return;
    }
    if (!sucio) { onCerrar(); return; }
    setGuardando(true);
    setError(null);
    const err = await onGuardar(row, {
      contrato: contratoCambio ? contratoNuevo : undefined,
      maximo: maximoCambio ? principal.maximo : undefined,
      meses: mesesCambio,
      extras: hayExtras ? extrasCambio : undefined,
    });
    setGuardando(false);
    if (err) { setError(err); return; }
    onCerrar();
  };

  const dinero = (label: string, campo: 'maximo' | 'minimo' | 'adjudicado' | 'paaas', idc: string, ayuda?: string) => (
    <div>
      <label htmlFor={idc} className={etiquetaCls}>{label}</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">$</span>
        <input id={idc} inputMode="decimal" disabled={!editable} value={ed[campo]} onChange={(e) => { cambiar({ [campo]: e.target.value }); setError(null); }} placeholder="0.00" className={`${campoCls} pl-7 disabled:bg-slate-50`} />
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
          {/* Con más de un contrato: cuál se está viendo */}
          {varios && (
            <div className="flex flex-wrap items-stretch gap-2">
              <div role="tablist" aria-label="Contratos del servicio" className="flex flex-wrap gap-2">
                {contratos.map((e, i) => {
                  const es = e.id === ed.id;
                  const c = calculos[i];
                  const numero = i === 0 ? texto(row, 'No. de contrato') : String(e.valores.no_contrato ?? '').trim();
                  return (
                    <button key={e.id} type="button" role="tab" aria-selected={es} onClick={() => setActivo(e.id)}
                      className={`max-w-[15rem] rounded-xl border px-3.5 py-2 text-left transition-colors ${es ? 'border-[#0F4C3A] bg-emerald-50 ring-2 ring-[#0F4C3A]/15' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
                      <span className={`block text-sm font-bold ${es ? 'text-[#0F4C3A]' : 'text-slate-700'}`}>{tituloDe(i)}</span>
                      <span className="block truncate font-mono text-[10px] text-slate-500">{numero || 'Sin número'}</span>
                      <span className="block text-[11px] text-slate-500 tabular-nums">{formatoMoneda(c.r.pagado)} de {formatoMoneda(c.monto)}</span>
                    </button>
                  );
                })}
              </div>
              {editable && extrasDisponible && (
                <button type="button" onClick={agregarContrato} className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-500 hover:border-emerald-400 hover:text-emerald-800">
                  <Plus className="h-3.5 w-3.5" /> Agregar otro contrato
                </button>
              )}
            </div>
          )}

          {/* Contrato adicional: sus datos se capturan aquí o en Mis servicios */}
          {!esPrincipal && (
            <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <Files className="h-3.5 w-3.5" /> Datos del {tituloDe(indice)}
                </p>
                {editable && (ed.nuevo || puedeQuitarContrato(ed.id) ? (
                  <button type="button" onClick={quitarContrato} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600">
                    <Trash2 className="h-3.5 w-3.5" /> Quitar contrato
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">Ya tiene pagos: sólo un administrador lo puede quitar.</span>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {CAMPOS_CONTRATO_EXTRA.filter((c) => c.tipo !== 'casilla').map((c) => {
                  const idc = `p27-x-${c.col}`;
                  const err = erroresCampo[`${ed.id}|${c.col}`];
                  return (
                    <div key={c.col} className={c.ancho === 'completo' ? 'sm:col-span-2' : undefined}>
                      <label htmlFor={idc} className={etiquetaCls}>{c.etiqueta}</label>
                      <input id={idc} type={c.tipo === 'fecha' ? 'date' : 'text'} disabled={!editable} aria-invalid={err ? true : undefined}
                        list={c.col === 'proveedor' && sugerenciasProveedor.length ? 'p27-x-proveedores' : undefined}
                        value={String(ed.valores[c.col] ?? '')} onChange={(e) => ponerDato(c.col, e.target.value)} placeholder={c.placeholder}
                        className={`${campoCls} disabled:bg-slate-50 ${c.tipo === 'alfanumerico' ? 'font-mono' : ''} ${err ? '!border-red-300' : ''}`} />
                      {err && <p className="text-[11px] font-medium text-red-600 mt-1">{err}</p>}
                    </div>
                  );
                })}
                {sugerenciasProveedor.length > 0 && <datalist id="p27-x-proveedores">{sugerenciasProveedor.map((o) => <option key={o} value={o} />)}</datalist>}
              </div>
              <p className="mt-3 text-[11px] text-slate-400">Es el mismo dato que en Mis servicios 2027. Ahí también se marcan sus requisitos para liberar pago.</p>
            </section>
          )}

          {/* Heredado del servicio */}
          {esPrincipal && <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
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
          </section>}

          {/* Contrato */}
          <section>
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A]"><Receipt className="h-4 w-4" /></span>
              Montos del {varios ? tituloDe(indice) : 'contrato'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <span className={etiquetaCls}>Tipo de contrato</span>
                <div role="radiogroup" aria-label="Tipo de contrato" className="grid grid-cols-2 gap-2 sm:w-96">
                  {(['Abierto', 'Cerrado'] as const).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={tipo === t} disabled={!editable}
                      onClick={() => { cambiar({ tipo: tipo === t ? null : t }); setError(null); }}
                      className={`rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${tipo === t ? 'border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] ring-2 ring-[#0F4C3A]/15' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                      {t}
                      <span className="block text-[10px] font-medium text-slate-400">{t === 'Abierto' ? 'Mínimo y máximo' : 'Monto adjudicado'}</span>
                    </button>
                  ))}
                </div>
              </div>
              {tipo !== 'Cerrado' && dinero('Monto mínimo', 'minimo', 'p27-minimo')}
              {tipo !== 'Cerrado' && dinero('Monto máximo', 'maximo', 'p27-maximo', esPrincipal ? 'Es el "Monto máximo 2027" del servicio.' : undefined)}
              {tipo !== 'Abierto' && dinero('Monto adjudicado (contrato cerrado)', 'adjudicado', 'p27-adjudicado')}
              {dinero('Monto P.A.A.A.S.', 'paaas', 'p27-paaas')}
              <div>
                <label htmlFor="p27-factor" className={etiquetaCls}>Factor (anexo administrativo)</label>
                <input id="p27-factor" disabled={!editable} value={ed.factor} onChange={(e) => cambiar({ factor: e.target.value })} placeholder="Ej. 1.05" className={`${campoCls} disabled:bg-slate-50`} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="p27-obs" className={etiquetaCls}>Observaciones</label>
                <textarea id="p27-obs" rows={2} disabled={!editable} value={ed.observaciones} onChange={(e) => cambiar({ observaciones: e.target.value })} className={`${campoCls} resize-y disabled:bg-slate-50`} placeholder="Algo que convenga saber de los pagos de este contrato." />
              </div>
            </div>
            {!varios && editable && extrasDisponible !== null && (
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {extrasDisponible ? (
                  <>
                    <button type="button" onClick={agregarContrato} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100">
                      <Plus className="h-3.5 w-3.5" /> Agregar otro contrato
                    </button>
                    <span className="text-[11px] text-slate-400">Sólo si tuvo más de un contrato en el año: cada uno lleva sus montos y sus pagos.</span>
                  </>
                ) : (
                  <span className="text-[11px] text-slate-400">Para registrar más de un contrato falta activarlo en la base de datos (migración 20261209000000).</span>
                )}
              </div>
            )}
          </section>

          {/* Calendario de pagos */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A]"><CalendarRange className="h-4 w-4" /></span>
                Calendario de pagos 2027{varios ? ` · ${tituloDe(indice)}` : ''}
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
                <button type="button" onClick={() => setMes(mes - 1)} disabled={mes === 1} aria-label="Mes anterior" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
                <p className="text-sm font-bold text-slate-800">
                  {MESES[mes - 1]} 2027
                  {!vigencia.includes(mes) && <span className="ml-2 text-[11px] font-semibold text-amber-600">fuera de la vigencia</span>}
                </p>
                <button type="button" onClick={() => setMes(mes + 1)} disabled={mes === 12} aria-label="Mes siguiente" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {([{ campo: 'programado', etiqueta: 'Programado (calendario)' }, ...PARTIDAS] as const).map((p) => (
                  <div key={p.campo}>
                    <label htmlFor={`p27-${p.campo}`} className={`${etiquetaCls} lg:min-h-[2.4rem] lg:flex lg:items-end ${p.campo === 'deductivas' ? 'text-red-600' : ''}`}>{p.etiqueta}</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">{p.campo === 'deductivas' ? '−$' : '$'}</span>
                      <input id={`p27-${p.campo}`} inputMode="decimal" disabled={!editable} value={ed.mesesTxt[mes - 1][p.campo]}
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
                      <td className="px-3 py-1.5 text-right tabular-nums">{x.programado || cubiertoMes(x) ? formatoMoneda(remanenteMes(x)) : '—'}</td>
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
            {varios && (
              <p className="mt-2 text-xs text-slate-500">
                {tituloDe(indice)}: saldo <b className="text-slate-700 tabular-nums">{formatoMoneda(r.saldo)}</b> · avance <b className="text-slate-700">{formatoPct(r.avance)}</b>
              </p>
            )}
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
          {varios && (
            <p className="text-[11px] font-semibold text-slate-500">
              Todo el servicio: suma de los {contratos.length} contratos
              {total.sinMonto > 0 && <span className="text-amber-700"> · falta el monto de {total.sinMonto === 1 ? 'un contrato' : `${total.sinMonto} contratos`} con pagos para calcular saldo y avance</span>}
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            {[
              ['Total pagado', formatoMoneda(total.pagado)],
              ['Deductivas', formatoMoneda(total.deductivas)],
              ['Saldo restante', formatoMoneda(total.saldo)],
              ['Avance', formatoPct(total.avance)],
              ['Remanente', formatoMoneda(total.remanente)],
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
              <li><b>Remanente del mes</b> = Programado − Pagado − Deductivas</li>
              <li><b>Saldo restante</b> = Monto del contrato − Total pagado − Deductivas</li>
              <li><b>Avance</b> = (Total pagado + Deductivas) ÷ Monto del contrato</li>
            </ul>
            <p className="text-[12px] text-slate-500">El monto del contrato es el <b>máximo</b> si es abierto y el <b>adjudicado</b> si es cerrado.</p>
            <div className="rounded-xl bg-white border border-slate-200 p-3 text-[12px] text-slate-600">
              <p className="font-bold text-slate-700 mb-1">Ejemplo: contrato de $120.00, enero programado $12.00</p>
              <p>Preventivos $5 + Correctivos detectados $2 + Correctivos $2 − Deductivas $5 = <b>Pagado $4.00</b></p>
              <p>Remanente de enero: $12 − $4 − $5 = <b>$3.00</b> · Saldo: $120 − $4 − $5 = <b>$111.00</b> · Avance: <b>8%</b></p>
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
              <li>¿El servicio tuvo más de un contrato en el año? Pulsa <b>Agregar otro contrato</b> dentro de su ficha: cada contrato lleva sus montos y su calendario, y los totales suman todos.</li>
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

const Pagos2027: React.FC<Props> = ({
  servicios, contratos, mensual, disponible, extras, mensualExtra, extrasDisponible, puedeQuitarContrato, sugerenciasProveedor,
  puedeEditar, colorDeEstatus, onGuardar, onAbrirFicha,
}) => {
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
    const mesesPrincipal = mesesDe(id, mensual);
    const adicionales = contratosExtraDe(id, extras);
    // Los totales son del servicio: la suma de todos sus contratos.
    const todos = [
      { meses: mesesPrincipal, monto: montoContrato(aNumero(row[COLUMNA_MAXIMO]), contrato) },
      ...adicionales.map((c) => ({ meses: mesesDeExtra(c, mensualExtra), monto: montoContrato(c.monto_maximo, c) })),
    ];
    return {
      row, id, contrato, mesesPrincipal, adicionales,
      meses: adicionales.length ? sumarContratos(id, todos.map((t) => t.meses)) : mesesPrincipal,
      resumen: resumenServicio(todos),
      tipo: tipoContratacionDe(row),
    };
  }), [servicios, contratos, mensual, extras, mensualExtra]);

  const conContrato = filas.filter((f) => tieneContrato(f.row) || f.adicionales.length > 0 || f.resumen.mesesCapturados > 0);
  const base = soloContrato ? conContrato : filas;
  const cuentaTipo = {
    todos: base.length,
    'Adquisición': base.filter((f) => f.tipo === 'Adquisición').length,
    'Servicio': base.filter((f) => f.tipo === 'Servicio').length,
  };
  const q = busqueda.trim().toLowerCase();
  const visibles = base
    .filter((f) => filtroTipo === 'todos' || f.tipo === filtroTipo)
    .filter((f) => !q || [nombreDe(f.row), texto(f.row, 'No. GPYC'), texto(f.row, 'Proveedor'), texto(f.row, 'No. de contrato'),
      ...f.adicionales.flatMap((c) => [c.proveedor ?? '', c.no_contrato ?? ''])].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => (numeroFolio(a.row['No. GPYC']) ?? Infinity) - (numeroFolio(b.row['No. GPYC']) ?? Infinity) || a.id - b.id);

  // Totales de lo que se está viendo.
  const tot = visibles.reduce((t, f) => ({
    monto: t.monto + (f.resumen.monto ?? 0),
    programado: t.programado + f.resumen.programado,
    pagado: t.pagado + f.resumen.pagado,
    deductivas: t.deductivas + f.resumen.deductivas,
    remanente: t.remanente + f.resumen.remanente,
  }), { monto: 0, programado: 0, pagado: 0, deductivas: 0, remanente: 0 });
  const porMes = MESES.map((_, i) => ({
    programado: centavos(visibles.reduce((s, f) => s + f.meses[i].programado, 0)),
    pagado: centavos(visibles.reduce((s, f) => s + pagadoMes(f.meses[i]), 0)),
  }));
  const topeMes = Math.max(1, ...porMes.map((x) => Math.max(x.programado, x.pagado)));

  const numAdicionales = conContrato.reduce((n, f) => n + f.adicionales.length, 0);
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
          ['Contratos', `${conContrato.length} de ${filas.length}`, numAdicionales ? `con contrato o pagos · ${numAdicionales} contrato${numAdicionales !== 1 ? 's' : ''} adicional${numAdicionales !== 1 ? 'es' : ''}` : 'con contrato o pagos'],
          ['Monto de los contratos', formatoMoneda(centavos(tot.monto)), 'máximo o adjudicado'],
          ['Programado 2027', formatoMoneda(centavos(tot.programado)), 'calendario de pagos'],
          ['Pagado', formatoMoneda(centavos(tot.pagado)), [tot.monto ? `${formatoPct((tot.pagado + tot.deductivas) / tot.monto)} de avance` : '', tot.deductivas > 0 ? `deductivas ${formatoMoneda(centavos(tot.deductivas))}` : ''].filter(Boolean).join(' · ')],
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
                      {f.adicionales.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border border-slate-200 bg-slate-50 text-slate-600"><Files className="h-3 w-3" /> {f.adicionales.length + 1} contratos</span>
                      )}
                      {!f.adicionales.length && f.contrato?.tipo_contrato && <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Contrato {f.contrato.tipo_contrato.toLowerCase()}</span>}
                    </div>
                    <p className="text-sm font-bold text-slate-800 leading-snug">{nombreDe(f.row)}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {[texto(f.row, 'Proveedor'), texto(f.row, 'No. de contrato')].filter(Boolean).join(' · ') || 'Sin proveedor ni contrato todavía'}
                    </p>
                    {f.adicionales.map((c, i) => (
                      <p key={c.id} className="text-[11px] text-slate-500 truncate">
                        <b className="font-semibold text-slate-600">{tituloContrato(i)}:</b> {[c.proveedor, c.no_contrato].filter(Boolean).join(' · ')}
                      </p>
                    ))}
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
                    <span className="text-slate-500">Saldo <b className="block text-slate-800 tabular-nums">{formatoMoneda(f.resumen.saldo)}</b>{f.resumen.deductivas > 0 && <span className="block text-[10px] text-red-600">Deductivas {formatoMoneda(f.resumen.deductivas)}</span>}</span>
                    <span className="text-slate-500">Avance <b className="block text-slate-800 tabular-nums">{formatoPct(f.resumen.avance)}</b></span>
                    <span className="text-slate-500">Remanente <b className={`block tabular-nums ${f.resumen.remanente > 0 ? 'text-amber-700' : 'text-slate-800'}`}>{formatoMoneda(f.resumen.remanente)}</b></span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-auto pt-1">
                  <button type="button" onClick={() => setAbierto(f.id)} disabled={disponible === null || extrasDisponible === null}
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
          meses={elegido.mesesPrincipal}
          extras={elegido.adicionales}
          mensualExtra={mensualExtra}
          extrasDisponible={extrasDisponible}
          puedeQuitarContrato={puedeQuitarContrato}
          sugerenciasProveedor={sugerenciasProveedor}
          editable={!!disponible && puedeEditar(elegido.row)}
          onCerrar={() => setAbierto(null)}
          onGuardar={onGuardar}
        />
      )}
    </div>
  );
};

export default Pagos2027;
