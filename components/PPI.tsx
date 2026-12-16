import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Landmark, Plus, Search, X, Loader2, CheckCircle2, AlertTriangle, Info, Pencil, Eye, Download, Lock, HelpCircle,
  Trash2, ChevronDown, Layers, Calculator, Save, CalendarRange, Wallet, KeyRound, MousePointerClick, RefreshCw, Users,
} from 'lucide-react';
import { supabase } from '../services/supabaseClient';
import { User, UserRole } from '../types';
import {
  ANIOS_PPI, FUENTES, AVANCE, SITUACIONES, CAPITULOS, CAMPOS_MONTO, num, centavos, componenteVacio, proyectoVacio,
  normalizarComponente, pendientes, sumaAnios, sumaFuentes, totales, diferenciaProyecto, revisarProyecto, fmt, fmtCorto,
  tieneClave, faltaRepartir, desgloseAnio, COLOR_PUNTO_SITUACION, validarSituacion,
  type AnioPpi, type Componente, type DesgloseProyecto, type Proyecto,
} from '../utils/ppi';
import SelectorOpciones from './SelectorOpciones';
import { buscarEstatusExistente, type EstatusExtra } from '../utils/estatusOpciones';

// P.P.I.: la cartera de Programas y Proyectos de Inversión. En lugar de la
// hoja de 40 columnas, una tarjeta por proyecto y su ficha: datos del
// proyecto, clave de cartera y sus componentes (monto, reparto por año,
// fuente y avance). Ver: todos. Capturar y corregir: administradores y
// operadores. Borrar: sólo administradores (la base lo exige igual).

const etiquetaCls = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5';
const campoCls = 'w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25 focus:border-[#0F4C3A] disabled:bg-slate-50 disabled:text-slate-700';

const COLOR_SITUACION: Record<string, string> = {
  'Vigente': 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  'En proceso de registro': 'bg-sky-100 text-sky-800 ring-sky-200',
  'Pendiente de captura': 'bg-amber-100 text-amber-800 ring-amber-200',
  'Pendiente de elaboración': 'bg-orange-100 text-orange-800 ring-orange-200',
  'Pendiente de autorización': 'bg-violet-100 text-violet-800 ring-violet-200',
};
const colorSituacion = (s: string | null) => COLOR_SITUACION[s ?? ''] ?? 'bg-slate-100 text-slate-700 ring-slate-200';

/** Situaciones que agregó el equipo (tabla ppi_situaciones), para pintarlas con su color. */
const SituacionesExtra = createContext<readonly EstatusExtra[]>([]);

const Situacion: React.FC<{ s: string | null }> = ({ s }) => {
  const color = useContext(SituacionesExtra).find((e) => e.nombre === s)?.color;
  return (
    <span
      className={`inline-flex items-center text-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ${color ? 'text-slate-800' : colorSituacion(s)}`}
      style={color ? { backgroundColor: `${color}1F`, '--tw-ring-color': `${color}80` } as React.CSSProperties : undefined}
    >
      {s || 'Sin situación'}
    </span>
  );
};

const TEXTOS_SITUACION = {
  campo: 'Situación de la clave',
  lista: 'Opciones de situación',
  fijas: 'Situación de la clave',
  quitar: 'Quitar situación',
  ejemplo: 'Ej. En revisión de la UI',
  enUso: (n: number) => `La usa${n === 1 ? ' 1 proyecto' : `n ${n} proyectos`}: cámbiales la situación antes de quitarla.`,
};

/** Lo que la ficha necesita para ofrecer y guardar situaciones nuevas. */
interface OpcionesSituacion {
  /** false: falta la tabla (migración 20261216000000). */
  listas: boolean | null;
  usos: Record<string, number>;
  onAgregar: (nombre: string, color: string) => Promise<{ nombre: string } | { error: string }>;
  onQuitar?: (e: EstatusExtra) => Promise<string | null>;
}

/** true en la ficha de quien sólo consulta: los campos se ven, pero no se editan. */
const SoloLectura = createContext(false);

const pct = (parte: number, todo: number) => (todo > 0 ? Math.min(100, Math.max(0, (parte / todo) * 100)) : 0);
const textoONulo = (v: string | null | undefined) => { const t = String(v ?? '').trim(); return t ? t : null; };

// ── Campo de dinero ─────────────────────────────────────────────────────────
// Mientras escribes ves el número tal cual; al salir, con comas y centavos.

const conComas = (n: number) => (n ? n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '');

const Dinero: React.FC<{ etiqueta: string; valor: number; onCambio: (n: number) => void; ayuda?: React.ReactNode; aviso?: boolean }> = ({ etiqueta, valor, onCambio, ayuda, aviso }) => {
  const [txt, setTxt] = useState<string | null>(null);
  const ro = useContext(SoloLectura);
  return (
    <label className="block min-w-0">
      <span className={etiquetaCls}>{etiqueta}</span>
      <span className="relative block">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">$</span>
        <input
          type="text" inputMode="decimal" aria-label={etiqueta} placeholder={ro ? '' : '0.00'} readOnly={ro}
          value={txt ?? conComas(valor)}
          onFocus={() => !ro && setTxt(valor ? String(valor) : '')}
          onBlur={() => setTxt(null)}
          onChange={(e) => {
            const v = e.target.value.replace(/[$\s]/g, '');
            if (!/^[\d,]*\.?\d*$/.test(v)) return;
            setTxt(v);
            onCambio(centavos(num(v)));
          }}
          className={`${campoCls} pl-7 text-right tabular-nums ${aviso ? 'border-amber-300 bg-amber-50/40' : ''}`}
        />
      </span>
      {ayuda && <span className="block text-[11px] text-slate-500 mt-1">{ayuda}</span>}
    </label>
  );
};

const Calculado: React.FC<{ etiqueta: string; valor: number }> = ({ etiqueta, valor }) => (
  <div className="min-w-0">
    <span className={etiquetaCls}>{etiqueta}</span>
    <div className={`px-3 py-2.5 text-sm rounded-xl border border-dashed text-right tabular-nums font-semibold ${valor < 0 ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 bg-slate-50 text-slate-700'}`} title="Se calcula solo">
      {fmt(valor)}
    </div>
  </div>
);

// ── Barras ──────────────────────────────────────────────────────────────────

/** Cinco columnitas 2027-2031 con lo que toca cada año. */
const MiniAnios: React.FC<{ porAnio: Record<number, number> }> = ({ porAnio }) => {
  const max = Math.max(...ANIOS_PPI.map((a) => porAnio[a] ?? 0), 1);
  return (
    <div className="grid grid-cols-5 gap-1.5" aria-label="Inversión por año">
      {ANIOS_PPI.map((a) => {
        const v = porAnio[a] ?? 0;
        return (
          <div key={a} className="flex flex-col items-center gap-1" title={`${a}: ${fmt(v)}`}>
            <div className="h-10 w-full rounded-md bg-slate-100 flex items-end overflow-hidden">
              <div className="w-full rounded-md bg-gradient-to-t from-[#0F4C3A] to-emerald-500" style={{ height: `${v ? Math.max(8, pct(v, max)) : 0}%` }} />
            </div>
            <span className="text-[10px] font-bold text-slate-500 tabular-nums">{a}</span>
            <span className={`text-[10px] tabular-nums ${v ? 'text-slate-700 font-semibold' : 'text-slate-300'}`}>{v ? fmtCorto(v) : '—'}</span>
          </div>
        );
      })}
    </div>
  );
};

/** Avance financiero contra el monto: autorizado (claro), ejercido y pagado (oscuro). */
const BarraAvance: React.FC<{ monto: number; autorizado: number; ejercido: number; pagado: number }> = ({ monto, autorizado, ejercido, pagado }) => (
  <div>
    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden relative" aria-hidden>
      <div className="absolute inset-y-0 left-0 bg-emerald-200" style={{ width: `${pct(autorizado, monto)}%` }} />
      <div className="absolute inset-y-0 left-0 bg-emerald-500" style={{ width: `${pct(ejercido, monto)}%` }} />
      <div className="absolute inset-y-0 left-0 bg-[#0F4C3A]" style={{ width: `${pct(pagado, monto)}%` }} />
    </div>
    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
      <span><i className="inline-block h-2 w-2 rounded-full bg-emerald-200 mr-1" />Autorizado <b className="text-slate-700">{fmtCorto(autorizado)}</b></span>
      <span><i className="inline-block h-2 w-2 rounded-full bg-emerald-500 mr-1" />Ejercido <b className="text-slate-700">{fmtCorto(ejercido)}</b></span>
      <span><i className="inline-block h-2 w-2 rounded-full bg-[#0F4C3A] mr-1" />Pagado <b className="text-slate-700">{fmtCorto(pagado)}</b></span>
    </div>
  </div>
);

// ── Ficha de un componente ──────────────────────────────────────────────────

const FichaComponente: React.FC<{
  c: Componente;
  i: number;
  abierto: boolean;
  soloLectura: boolean;
  puedeQuitar: boolean;
  proyecto: Pick<Proyecto, 'area_requirente' | 'enlace'>;
  marcado: boolean;
  onAbrir: () => void;
  onCambio: (c: Componente) => void;
  onQuitar: () => void;
}> = ({ c, i, abierto, soloLectura, puedeQuitar, proyecto, marcado, onAbrir, onCambio, onQuitar }) => {
  const ro = useContext(SoloLectura);
  const poner = <K extends keyof Componente>(k: K, v: Componente[K]) => onCambio({ ...c, [k]: v });
  const anios = sumaAnios(c);
  const faltaAnios = centavos(c.monto_total - anios);
  const fuentes = sumaFuentes(c);
  const pend = pendientes(c);
  const ultimoConMonto = [...ANIOS_PPI].reverse().find((a) => c[`m${a}` as const] > 0) ?? ANIOS_PPI[0];

  return (
    <div className={`rounded-2xl border bg-white transition-shadow ${marcado ? 'border-amber-300' : 'border-slate-200'} ${abierto ? 'shadow-md' : 'shadow-sm'}`}>
      <button type="button" onClick={onAbrir} aria-expanded={abierto}
        className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50/70 rounded-2xl">
        <span className="flex h-7 w-7 rounded-lg bg-[#0F4C3A]/10 text-[#0F4C3A] items-center justify-center text-xs font-black flex-shrink-0">{i + 1}</span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-semibold ${c.descripcion.trim() ? 'text-slate-800' : 'text-slate-400 italic'}`}>{c.descripcion.trim() || 'Componente sin descripción'}</span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
            <span className="font-bold text-slate-700 tabular-nums">{fmt(c.monto_total)}</span>
            {ANIOS_PPI.filter((a) => c[`m${a}` as const] > 0).map((a) => <span key={a} className="tabular-nums">{a}: {fmtCorto(c[`m${a}` as const])}</span>)}
            {c.autorizado > 0 && <span className="text-emerald-700 font-semibold">Autorizado {fmtCorto(c.autorizado)}</span>}
            {c.area_requirente && <span className="truncate max-w-[260px]">{c.area_requirente}</span>}
            {marcado && <span className="text-amber-700 font-semibold inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" />Revisar</span>}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 flex-shrink-0 mt-1.5 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && (
        <div className="px-4 pb-4 pt-1 space-y-5 border-t border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3">
            <label className="block sm:col-span-2">
              <span className={etiquetaCls}>Componente</span>
              <textarea readOnly={ro} rows={2} value={c.descripcion} onChange={(e) => poner('descripcion', e.target.value)} aria-label="Componente"
                placeholder="Qué se va a adquirir o construir" className={`${campoCls} resize-y`} />
            </label>
            <Dinero etiqueta="Monto total de inversión" valor={c.monto_total} onCambio={(n) => poner('monto_total', n)} />
            <label className="block">
              <span className={etiquetaCls}>Área requirente <span className="normal-case font-medium text-slate-400">(si es otra)</span></span>
              <input readOnly={ro} value={c.area_requirente ?? ''} onChange={(e) => poner('area_requirente', e.target.value || null)} aria-label="Área requirente del componente"
                placeholder={proyecto.area_requirente ? `La del proyecto` : ''} className={campoCls} />
            </label>
            <label className="block sm:col-span-2">
              <span className={etiquetaCls}>Enlace <span className="normal-case font-medium text-slate-400">(si es otro)</span></span>
              <input readOnly={ro} value={c.enlace ?? ''} onChange={(e) => poner('enlace', e.target.value || null)} aria-label="Enlace del componente"
                placeholder={proyecto.enlace ? 'El del proyecto' : ''} className={campoCls} />
            </label>
          </div>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A]"><CalendarRange className="h-3.5 w-3.5" /> Reparto por año</p>
              <span className={`text-[11px] font-semibold ${Math.abs(faltaAnios) < 1 ? 'text-emerald-700' : 'text-amber-700'}`}>
                {Math.abs(faltaAnios) < 1 ? (anios ? '✓ Cuadra con el monto' : '') : faltaAnios > 0 ? `Falta repartir ${fmt(faltaAnios)}` : `Se pasa por ${fmt(-faltaAnios)}`}
                {!soloLectura && faltaAnios >= 1 && (
                  <button type="button" onClick={() => poner(`m${ultimoConMonto}` as const, centavos(c[`m${ultimoConMonto}` as const] + faltaAnios))}
                    className="ml-2 underline decoration-dotted hover:text-amber-900">Sumarlo a {ultimoConMonto}</button>
                )}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {ANIOS_PPI.map((a) => <Dinero key={a} etiqueta={String(a)} valor={c[`m${a}` as const]} onCambio={(n) => poner(`m${a}` as const, n)} aviso={Math.abs(faltaAnios) >= 1 && anios > 0} />)}
            </div>
          </section>

          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A]"><Wallet className="h-3.5 w-3.5" /> Fuente de financiamiento</p>
              <span className="text-[11px] text-slate-500">
                {fuentes ? <>Suma {fmt(fuentes)}</> : 'Sin capturar'}
                {!soloLectura && !fuentes && c.monto_total > 0 && (
                  <button type="button" onClick={() => poner('fiscal', c.monto_total)} className="ml-2 font-semibold text-[#0F4C3A] underline decoration-dotted">Todo fiscal</button>
                )}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {FUENTES.map((f) => <Dinero key={f.campo} etiqueta={f.etiqueta} valor={c[f.campo]} onCambio={(n) => poner(f.campo, n)} aviso={fuentes - c.monto_total >= 1} />)}
            </div>
          </section>

          <section>
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A] mb-2"><Calculator className="h-3.5 w-3.5" /> Avance financiero</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {AVANCE.map((a) => <Dinero key={a.campo} etiqueta={a.etiqueta} valor={c[a.campo]} onCambio={(n) => poner(a.campo, n)} />)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
              <Calculado etiqueta="Pendiente por adjudicar" valor={pend.porAdjudicar} />
              <Calculado etiqueta="Pendiente por ejercer" valor={pend.porEjercer} />
              <Calculado etiqueta="Pendiente por pagar" valor={pend.porPagar} />
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">Los pendientes se calculan solos contra lo autorizado.</p>
          </section>

          <label className="block">
            <span className={etiquetaCls}>Nota del componente</span>
            <input readOnly={ro} value={c.nota ?? ''} onChange={(e) => poner('nota', e.target.value || null)} aria-label="Nota del componente" className={campoCls} />
          </label>

          {!soloLectura && puedeQuitar && (
            <div className="flex justify-end">
              <button type="button" onClick={onQuitar} className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700">
                <Trash2 className="h-3.5 w-3.5" /> Quitar este componente
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── Ficha del proyecto ──────────────────────────────────────────────────────

type Guardar = (f: Proyecto, original: Proyecto | null) => Promise<{ error?: string; trabajo?: Proyecto; ok?: boolean }>;

const FichaProyecto: React.FC<{
  original: Proyecto | null;
  nuevoOrden: number;
  puedeCapturar: boolean;
  puedeBorrar: boolean;
  onCerrar: () => void;
  onGuardar: Guardar;
  onBorrar: (p: Proyecto) => Promise<string | null>;
  situaciones: OpcionesSituacion;
}> = ({ original, nuevoOrden, puedeCapturar, puedeBorrar, onCerrar, onGuardar, onBorrar, situaciones }) => {
  const extras = useContext(SituacionesExtra);
  const inicial = useMemo(() => original ?? proyectoVacio(nuevoOrden), [original, nuevoOrden]);
  const [f, setF] = useState<Proyecto>(inicial);
  const [abiertos, setAbiertos] = useState<Set<number>>(() => new Set(inicial.componentes.length === 1 ? [0] : []));
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const soloLectura = !puedeCapturar;
  const ro = soloLectura;

  const sucio = JSON.stringify(f) !== JSON.stringify(inicial);
  const cerrar = () => {
    if (sucio && !soloLectura && !guardando && !window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
    onCerrar();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) cerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const poner = <K extends keyof Proyecto>(k: K, v: Proyecto[K]) => { setF((p) => ({ ...p, [k]: v })); setError(null); };
  const ponerComp = (i: number, c: Componente) => { setF((p) => ({ ...p, componentes: p.componentes.map((x, j) => (j === i ? c : x)) })); setError(null); };
  const agregarComp = () => {
    setF((p) => ({ ...p, componentes: [...p.componentes, componenteVacio(p.componentes.length + 1)] }));
    setAbiertos(new Set([f.componentes.length]));
  };
  const quitarComp = (i: number) => {
    const c = f.componentes[i];
    if ((c.descripcion.trim() || c.monto_total) && !window.confirm(`¿Quitar "${c.descripcion.trim() || `Componente ${i + 1}`}"? Se borra al guardar.`)) return;
    setF((p) => ({ ...p, componentes: p.componentes.filter((_, j) => j !== i) }));
    setAbiertos(new Set());
  };
  const alternar = (i: number) => setAbiertos((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });

  const avisos = revisarProyecto(f);
  const errores = avisos.filter((a) => a.nivel === 'error');
  const conAviso = new Set(avisos.filter((a) => a.componente !== undefined).map((a) => a.componente!));
  const t = totales(f.componentes);
  const dif = diferenciaProyecto(f);
  const idsOriginales = new Set((original?.componentes ?? []).map((c) => c.id));

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntento(true);
    if (errores.length) {
      setError(errores[0].texto);
      const i = errores.find((a) => a.componente !== undefined)?.componente;
      if (i !== undefined) setAbiertos((s) => new Set([...s, i]));
      return;
    }
    setGuardando(true);
    setError(null);
    const r = await onGuardar(f, original);
    setGuardando(false);
    if (r.trabajo) setF(r.trabajo);
    if (r.error) setError(r.error);
  };

  const borrar = async () => {
    if (!original) return;
    if (!window.confirm(`¿Borrar el proyecto "${original.nombre_corto}" con sus ${original.componentes.length} componente(s)? No se puede deshacer.`)) return;
    setGuardando(true);
    const err = await onBorrar(original);
    setGuardando(false);
    if (err) setError(err);
  };

  const titulo = original ? original.nombre_corto : 'Nuevo proyecto';

  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center p-2 sm:p-4" style={{ margin: 0, backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={cerrar}>
      <form role="dialog" aria-modal="true" aria-label={original ? `Ficha de ${original.nombre_corto}` : 'Nuevo proyecto'} noValidate onSubmit={guardar} onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[95vh] flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 text-white flex-shrink-0" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-200/80">P.P.I. · {soloLectura ? 'Consulta' : original ? 'Ficha del proyecto' : 'Alta de proyecto'}</p>
              <h3 className="text-lg font-bold truncate">{titulo}</h3>
              {f.numero_solicitud && <p className="text-xs text-emerald-100/80">No. Solicitud: <b className="text-white">{f.numero_solicitud}</b></p>}
            </div>
            <button type="button" onClick={cerrar} aria-label="Cerrar" className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              ['Monto del PPI', f.monto_total === null ? '—' : fmt(f.monto_total)],
              ['Suma de componentes', fmt(t.monto)],
              ['Autorizado', fmt(t.autorizado)],
              ['Pagado', fmt(t.pagado)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100/70">{k}</p>
                <p className="text-sm font-bold tabular-nums truncate">{v}</p>
              </div>
            ))}
          </div>
        </div>

        <SoloLectura.Provider value={soloLectura}>
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/50">
        <fieldset disabled={guardando} className="min-w-0 px-5 sm:px-6 py-5 space-y-6">
          {soloLectura && (
            <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-800">
              <Lock className="h-4 w-4 flex-shrink-0 mt-px" /> Tu perfil sólo puede consultar. Para capturar o corregir, pide permiso de Operador a un administrador.
            </p>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A]"><Landmark className="h-3.5 w-3.5" /> Proyecto</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className={etiquetaCls}>Nombre corto *</span>
                <input readOnly={ro} value={f.nombre_corto} onChange={(e) => poner('nombre_corto', e.target.value.toUpperCase())} aria-label="Nombre corto"
                  placeholder="Ej. LUMINARIAS" className={`${campoCls} font-semibold ${intento && f.nombre_corto.trim().length < 2 ? 'border-red-300' : ''}`} />
              </label>
              <div className="sm:col-span-2 grid grid-cols-2 gap-3">
                <Dinero etiqueta="Monto total del PPI" valor={f.monto_total ?? 0} onCambio={(n) => poner('monto_total', n || null)}
                  ayuda={dif ? <span className="text-amber-700">Difiere {fmt(Math.abs(dif))} de la suma de componentes</span> : f.monto_total ? 'Cuadra con los componentes' : 'Si lo dejas vacío se toma la suma'} aviso={!!dif} />
                <label className="block">
                  <span className={etiquetaCls}>Capítulo de gasto</span>
                  <input readOnly={ro} list="ppi-capitulos" value={f.capitulo_gasto ?? ''} onChange={(e) => poner('capitulo_gasto', e.target.value || null)} aria-label="Capítulo de gasto" className={campoCls} />
                  <datalist id="ppi-capitulos">{CAPITULOS.map((c) => <option key={c} value={c} />)}</datalist>
                </label>
              </div>
              <label className="block sm:col-span-3">
                <span className={etiquetaCls}>Nombre del proyecto *</span>
                <textarea readOnly={ro} rows={2} value={f.nombre} onChange={(e) => poner('nombre', e.target.value)} aria-label="Nombre del proyecto"
                  className={`${campoCls} resize-y ${intento && f.nombre.trim().length < 3 ? 'border-red-300' : ''}`} />
              </label>
              <label className="block">
                <span className={etiquetaCls}>Área requirente</span>
                <input readOnly={ro} value={f.area_requirente ?? ''} onChange={(e) => poner('area_requirente', e.target.value || null)} aria-label="Área requirente" className={campoCls} />
              </label>
              <label className="block sm:col-span-2">
                <span className={etiquetaCls}>Enlace</span>
                <textarea readOnly={ro} rows={Math.min(3, Math.max(1, (f.enlace ?? '').split('\n').length))} value={f.enlace ?? ''} onChange={(e) => poner('enlace', e.target.value || null)} aria-label="Enlace"
                  placeholder="Una persona por renglón" className={`${campoCls} resize-y`} />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A]"><KeyRound className="h-3.5 w-3.5" /> Clave de cartera</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="block min-w-0 col-span-2 sm:col-span-1">
                <span className={etiquetaCls}>Situación</span>
                {ro ? (
                  <input readOnly value={f.situacion_clave ?? ''} aria-label="Situación de la clave" className={campoCls} />
                ) : (
                  <SelectorOpciones
                    value={f.situacion_clave ?? ''}
                    onChange={(v) => poner('situacion_clave', v || null)}
                    fijas={SITUACIONES}
                    colores={COLOR_PUNTO_SITUACION}
                    textos={TEXTOS_SITUACION}
                    validar={validarSituacion}
                    pastilla={(s) => <Situacion s={s} />}
                    claseBoton="rounded-xl px-2.5 min-h-[42px]"
                    extras={extras}
                    usos={situaciones.usos}
                    onAgregar={situaciones.listas ? situaciones.onAgregar : undefined}
                    onQuitar={situaciones.listas ? situaciones.onQuitar : undefined}
                  />
                )}
                {!ro && situaciones.listas === false && (
                  <p className="mt-1 text-[11px] text-slate-400">Para agregar más opciones falta activarlo en la base de datos (migración 20261216000000).</p>
                )}
              </div>
              <label className="block">
                <span className={etiquetaCls}>Número de clave</span>
                <input readOnly={ro} value={f.clave_cartera ?? ''} onChange={(e) => poner('clave_cartera', e.target.value.toUpperCase() || null)} aria-label="Número de clave de cartera"
                  placeholder="Ej. 2607HZI0001" className={`${campoCls} font-mono`} />
              </label>
              <label className="block">
                <span className={etiquetaCls}>Ramo</span>
                <input readOnly={ro} value={f.ramo ?? ''} onChange={(e) => poner('ramo', e.target.value || null)} aria-label="Ramo" className={campoCls} />
              </label>
              <label className="block">
                <span className={etiquetaCls}>Programa presupuestario</span>
                <input readOnly={ro} value={f.programa_presupuestario ?? ''} onChange={(e) => poner('programa_presupuestario', e.target.value.toUpperCase() || null)} aria-label="Programa presupuestario" className={campoCls} />
              </label>
              <label className="block">
                <span className={etiquetaCls}>Fecha de solicitud</span>
                <input readOnly={ro} value={f.fecha_solicitud ?? ''} onChange={(e) => poner('fecha_solicitud', e.target.value || null)} aria-label="Fecha de solicitud" placeholder="dd/mm/aaaa" className={campoCls} />
              </label>
              <label className="block">
                <span className={etiquetaCls}>Número de solicitud</span>
                <input readOnly={ro} value={f.numero_solicitud ?? ''} onChange={(e) => poner('numero_solicitud', e.target.value || null)} aria-label="Número de solicitud" className={campoCls} />
              </label>
            </div>
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A]"><Layers className="h-3.5 w-3.5" /> Componentes ({f.componentes.length})</p>
              {f.componentes.length > 1 && (
                <button type="button" onClick={() => setAbiertos(abiertos.size ? new Set() : new Set(f.componentes.map((_, i) => i)))} className="text-[11px] font-semibold text-slate-500 hover:text-slate-700">
                  {abiertos.size ? 'Cerrar todos' : 'Abrir todos'}
                </button>
              )}
            </div>
            {f.componentes.map((c, i) => (
              <FichaComponente key={c.id ?? `n${i}`} c={c} i={i} abierto={abiertos.has(i)} soloLectura={soloLectura}
                puedeQuitar={!c.id || !idsOriginales.has(c.id) || puedeBorrar} proyecto={f} marcado={intento && conAviso.has(i)}
                onAbrir={() => alternar(i)} onCambio={(x) => ponerComp(i, x)} onQuitar={() => quitarComp(i)} />
            ))}
            {!soloLectura && (
              <button type="button" onClick={agregarComp}
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 py-3 text-sm font-semibold text-slate-500 hover:border-[#0F4C3A] hover:text-[#0F4C3A] inline-flex items-center justify-center gap-1.5">
                <Plus className="h-4 w-4" /> Agregar componente
              </button>
            )}
            {!soloLectura && !puedeBorrar && original && (
              <p className="text-[11px] text-slate-400">Para quitar un componente ya guardado pide ayuda a un administrador.</p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <label className="block">
              <span className={etiquetaCls}>Observaciones / seguimiento</span>
              <textarea readOnly={ro} rows={3} value={f.observaciones ?? ''} onChange={(e) => poner('observaciones', e.target.value || null)} aria-label="Observaciones"
                placeholder="En qué va el trámite, con quién se da seguimiento…" className={`${campoCls} resize-y`} />
            </label>
          </section>

          {!soloLectura && avisos.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 space-y-1">
              <p className="text-[11px] font-black uppercase tracking-wider text-amber-800">Revisa antes de guardar</p>
              {avisos.map((a, k) => (
                <p key={k} className={`flex items-start gap-1.5 text-xs ${a.nivel === 'error' ? 'text-red-700 font-semibold' : 'text-amber-800'}`}>
                  {a.nivel === 'error' ? <X className="h-3.5 w-3.5 flex-shrink-0 mt-px" /> : <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-px" />}
                  {a.texto}
                </p>
              ))}
              {!errores.length && <p className="text-[11px] text-amber-700/80 pt-1">Son avisos: sí puedes guardar.</p>}
            </section>
          )}
        </fieldset>
        </div>
        </SoloLectura.Provider>

        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center gap-2 flex-shrink-0">
          {error && <p role="alert" className="w-full flex items-start gap-1.5 text-xs font-semibold text-red-700"><AlertTriangle className="h-3.5 w-3.5 flex-shrink-0 mt-px" />{error}</p>}
          {puedeBorrar && original && (
            <button type="button" onClick={borrar} disabled={guardando}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40">
              <Trash2 className="h-4 w-4" /> Borrar proyecto
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={cerrar} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              {soloLectura ? 'Cerrar' : 'Cancelar'}
            </button>
            {!soloLectura && (
              <button type="submit" disabled={guardando || (!sucio && !!original)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30] shadow-md shadow-[#0F4C3A]/20 disabled:opacity-40">
                {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {original ? 'Guardar cambios' : 'Dar de alta'}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

// ── ¿Cómo funciona? ─────────────────────────────────────────────────────────

const AyudaPpi: React.FC<{ onCerrar: () => void; puedeCapturar: boolean }> = ({ onCerrar, puedeCapturar }) => {
  const extras = useContext(SituacionesExtra);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCerrar]);
  const pasos = [
    { icono: Search, titulo: 'Encuentra el proyecto', texto: 'Arriba ves el total de la cartera y cuánto toca cada año. Filtra por situación de la clave (Vigente, Pendiente de autorización…) o busca por nombre, área, enlace, clave o componente.' },
    { icono: MousePointerClick, titulo: 'Abre su ficha', texto: 'Pulsa la tarjeta. La ficha tiene tres partes: los datos del proyecto, su clave de cartera y sus componentes.' },
    { icono: Layers, titulo: 'Captura cada componente', texto: 'Pulsa un componente para abrirlo: su monto, cuánto va en cada año (2027 a 2031), de qué fuente se paga y su avance (autorizado, adjudicado, ejercido y pagado).' },
    { icono: Plus, titulo: 'Proyecto nuevo', texto: 'Con "Nuevo proyecto" das de alta otro PPI. Con "Agregar componente" le sumas renglones.' },
    { icono: Save, titulo: 'Guarda', texto: 'Si algo no cuadra (por ejemplo, lo repartido por año no da el monto) te avisa en amarillo, pero te deja guardar. Lo rojo sí hay que corregirlo.' },
  ];
  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center p-3 sm:p-4" style={{ margin: 0, backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label="Cómo funciona P.P.I." className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3 flex-shrink-0" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div>
            <h3 className="text-base font-bold">¿Cómo funciona P.P.I.?</h3>
            <p className="text-xs text-emerald-100/80 mt-0.5">Ya no se llena la hoja de 40 columnas: cada proyecto tiene su ficha.</p>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {!puedeCapturar && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
              <Lock className="h-4 w-4 flex-shrink-0 mt-px" />
              <span>Tu perfil sólo puede <b>consultar</b>. Para capturar, pide permiso de Operador a un administrador.</span>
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
              <li><b>Pendiente por adjudicar</b> = Autorizado − Adjudicado</li>
              <li><b>Pendiente por ejercer</b> = Autorizado − Ejercido</li>
              <li><b>Pendiente por pagar</b> = Autorizado − Pagado</li>
              <li><b>Totales del proyecto</b> = la suma de sus componentes</li>
            </ul>
            <div className="rounded-xl bg-white border border-slate-200 p-3 text-[12px] text-slate-600">
              <p className="font-bold text-slate-700 mb-1">Ejemplo: autorizado $100, adjudicado $80, ejercido $50, pagado $30</p>
              <p>Por adjudicar <b>$20</b> · Por ejercer <b>$50</b> · Por pagar <b>$70</b></p>
            </div>
          </section>
          <section className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Situación de la clave de cartera</p>
            <div className="flex flex-wrap gap-1.5">{[...SITUACIONES, ...extras.map((e) => e.nombre)].map((s) => <Situacion key={s} s={s} />)}</div>
            {puedeCapturar && <p className="text-[12px] text-slate-500">¿Falta una? En la ficha, pulsa <b>Situación</b> y luego <b>Agregar otra opción</b>.</p>}
          </section>
          <p className="flex items-start gap-1.5 text-[12px] text-slate-500">
            <Users className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
            Todos consultan. Administradores y operadores capturan y corrigen. Sólo un administrador borra un proyecto o un componente ya guardado.
          </p>
        </div>
      </div>
    </div>
  );
};

// ── Carga y guardado ────────────────────────────────────────────────────────

const desdeBase = (r: any): Proyecto => ({
  id: r.id, orden: num(r.orden), nombre_corto: r.nombre_corto ?? '', nombre: r.nombre ?? '',
  monto_total: r.monto_total === null || r.monto_total === undefined ? null : num(r.monto_total),
  area_requirente: r.area_requirente, enlace: r.enlace, capitulo_gasto: r.capitulo_gasto, ramo: r.ramo,
  programa_presupuestario: r.programa_presupuestario, fecha_solicitud: r.fecha_solicitud, numero_solicitud: r.numero_solicitud,
  situacion_clave: r.situacion_clave, clave_cartera: r.clave_cartera, observaciones: r.observaciones,
  componentes: ((r.ppi_componentes ?? []) as any[]).map((c) => {
    const { created_at: _c, updated_at: _u, updated_by: _b, ...resto } = c;
    return normalizarComponente(resto);
  }).sort((a, b) => a.orden - b.orden || (a.id ?? 0) - (b.id ?? 0)),
});

const registroProyecto = (p: Proyecto) => ({
  orden: p.orden,
  nombre_corto: p.nombre_corto.trim(),
  nombre: p.nombre.trim(),
  monto_total: p.monto_total,
  area_requirente: textoONulo(p.area_requirente),
  enlace: textoONulo(p.enlace),
  capitulo_gasto: textoONulo(p.capitulo_gasto),
  ramo: textoONulo(p.ramo),
  programa_presupuestario: textoONulo(p.programa_presupuestario),
  fecha_solicitud: textoONulo(p.fecha_solicitud),
  numero_solicitud: textoONulo(p.numero_solicitud),
  situacion_clave: textoONulo(p.situacion_clave),
  clave_cartera: textoONulo(p.clave_cartera),
  observaciones: textoONulo(p.observaciones),
});

const registroComponente = (c: Componente, proyectoId: number, orden: number) => ({
  proyecto_id: proyectoId,
  orden,
  descripcion: c.descripcion.trim(),
  area_requirente: textoONulo(c.area_requirente),
  enlace: textoONulo(c.enlace),
  ...Object.fromEntries(CAMPOS_MONTO.map((k) => [k, centavos(c[k])])),
  nota: textoONulo(c.nota),
});

const mensajeError = (e: { code?: string; message?: string } | null, p?: Proyecto) => {
  if (!e) return 'No se pudo guardar.';
  if (e.code === '23505') return `Ya existe un proyecto con el nombre corto "${p?.nombre_corto.trim()}". Usa otro.`;
  if (e.code === '42501') return 'Tu perfil no puede capturar en P.P.I. Pide permiso de Operador a un administrador.';
  if (e.code === '23514') return 'Hay un dato fuera de rango (por ejemplo, un monto negativo o un texto muy corto).';
  return `No se pudo guardar: ${e.message ?? 'error desconocido'}`;
};

// ── De dónde sale una barra de "Inversión por año" ─────────────────────────

const DesgloseBarra: React.FC<{
  id: string;
  anio: AnioPpi | 'sin';
  total: number;
  filas: DesgloseProyecto[];
  onCerrar: () => void;
  onAbrir: (p: Proyecto) => void;
}> = ({ id, anio, total, filas, onCerrar, onAbrir }) => {
  const sin = anio === 'sin';
  const nComp = filas.reduce((s, f) => s + f.componentes.length, 0);
  return (
    <div id={id} role="region" aria-label={sin ? 'De dónde sale lo que está sin año' : `De dónde sale la inversión de ${anio}`}
      className={`mt-3 rounded-xl border ${sin ? 'border-amber-200 bg-amber-50/40' : 'border-emerald-200 bg-emerald-50/30'}`}>
      <div className="flex items-start justify-between gap-3 px-3.5 pt-3 pb-2">
        <div>
          <p className={`text-sm font-bold ${sin ? 'text-amber-800' : 'text-[#0F4C3A]'}`}>
            {sin ? 'Sin año' : anio}: {fmt(total)}
          </p>
          <p className="text-[11px] text-slate-500">
            {sin
              ? <>Sale de {filas.length === 1 ? 'este proyecto' : `estos ${filas.length} proyectos`}: {nComp === 1 ? 'su componente tiene' : 'sus componentes tienen'} monto, pero todavía no dice{nComp === 1 ? '' : 'n'} en qué año se gasta. Abre la ficha y repártelo por año para que la barra desaparezca.</>
              : <>Sale de {filas.length} proyecto{filas.length !== 1 ? 's' : ''} ({nComp} componente{nComp !== 1 ? 's' : ''}) que tienen monto en {anio}.</>}
          </p>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar el desglose" className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="max-h-80 overflow-y-auto px-2 pb-2 space-y-1.5">
        {filas.map(({ proyecto: p, monto, componentes }) => (
          <li key={p.id ?? p.nombre_corto} className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate" title={p.nombre}>{p.nombre_corto}</p>
                <p className="text-[11px] text-slate-500 truncate">{p.area_requirente ?? 'Sin área'}{p.enlace ? ` · ${p.enlace}` : ''}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xs font-bold text-slate-800 tabular-nums" title={fmt(monto)}>{fmtCorto(monto)}</p>
                <p className="text-[10px] text-slate-400 tabular-nums">{Math.round(pct(monto, total))}% de {sin ? 'lo sin año' : anio}</p>
              </div>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${sin ? 'bg-amber-300' : 'bg-emerald-500'}`} style={{ width: `${pct(monto, total)}%` }} />
            </div>
            <ul className="mt-1.5 space-y-0.5">
              {componentes.map(({ componente: c, monto: m }, i) => {
                const repartido = sumaAnios(c);
                return (
                  <li key={c.id ?? i} className="flex items-baseline gap-2 text-[11px] text-slate-600">
                    <span className="text-slate-300">•</span>
                    <span className="flex-1 min-w-0">
                      <span className="line-clamp-2" title={c.descripcion}>{c.descripcion || `Componente ${c.orden}`}</span>
                      {sin && repartido > 0 && <span className="block text-[10px] text-amber-700">Ya repartido {fmt(repartido)} de {fmt(c.monto_total)}</span>}
                    </span>
                    <span className="tabular-nums font-semibold text-slate-700 flex-shrink-0" title={fmt(m)}>{fmt(m)}</span>
                  </li>
                );
              })}
            </ul>
            <button type="button" onClick={() => onAbrir(p)}
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F4C3A] hover:underline">
              <Eye className="h-3 w-3" /> Ver ficha de {p.nombre_corto}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

// ── Pantalla ────────────────────────────────────────────────────────────────

const TODAS = 'todas';

const PPI: React.FC<{ user: User }> = ({ user }) => {
  const puedeCapturar = user.role === UserRole.ADMIN || user.role === UserRole.OPERATOR;
  const puedeBorrar = user.role === UserRole.ADMIN;

  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [disponible, setDisponible] = useState<boolean | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [situacion, setSituacion] = useState<string>(TODAS);
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState<Proyecto | null | 'nuevo'>(null);
  const [ayuda, setAyuda] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [resaltado, setResaltado] = useState<number | null>(null);
  const [descargando, setDescargando] = useState(false);
  const [barra, setBarra] = useState<AnioPpi | 'sin' | null>(null);
  const [extras, setExtras] = useState<EstatusExtra[]>([]);
  // null: cargando; false: falta la tabla (migración 20261216000000).
  const [extrasListas, setExtrasListas] = useState<boolean | null>(null);

  const cargarExtras = useCallback(async (): Promise<EstatusExtra[]> => {
    const { data, error } = await supabase.from('ppi_situaciones').select('id, nombre, color').order('id');
    if (error) {
      console.error('Situaciones de P.P.I.:', error);
      setExtrasListas(false);
      return [];
    }
    const lista = (data ?? []) as EstatusExtra[];
    setExtras(lista);
    setExtrasListas(true);
    return lista;
  }, []);
  useEffect(() => { void cargarExtras(); }, [cargarExtras]);

  const agregarSituacion: OpcionesSituacion['onAgregar'] = async (nombre, color) => {
    const { data, error } = await supabase.from('ppi_situaciones').insert([{ nombre, color }]).select('id, nombre, color').single();
    if (error) {
      // Alguien más la agregó al mismo tiempo (o con otras mayúsculas): se usa ésa.
      if (error.code === '23505') {
        const ya = buscarEstatusExistente(nombre, SITUACIONES, await cargarExtras());
        if (ya) return { nombre: ya };
      }
      if (error.code === '42501') return { error: 'Tu usuario no puede agregar opciones.' };
      if (error.code === '23514') return { error: 'Ese nombre no se puede usar: elige otro.' };
      return { error: error.message || 'No se pudo agregar la opción.' };
    }
    setExtras((prev) => [...prev, data as EstatusExtra]);
    return { nombre: (data as EstatusExtra).nombre };
  };
  const quitarSituacion = async (e: EstatusExtra): Promise<string | null> => {
    const { data, error } = await supabase.from('ppi_situaciones').delete().eq('id', e.id).select('id');
    if (error) return error.message || 'No se pudo quitar la opción.';
    // Sin permiso, la política no borra nada y tampoco avisa.
    if (!data?.length) return 'Sólo un administrador puede quitar opciones.';
    setExtras((prev) => prev.filter((x) => x.id !== e.id));
    return null;
  };

  const cargar = useCallback(async () => {
    setCargando(true);
    setErrorCarga(null);
    const { data, error } = await supabase.from('ppi_proyectos').select('*, ppi_componentes(*)').order('orden').order('id');
    setCargando(false);
    if (error) {
      const falta = error.code === '42P01' || error.code === 'PGRST205' || /ppi_proyectos|ppi_componentes/.test(error.message ?? '');
      if (falta) setDisponible(false);
      else setErrorCarga(error.message);
      return [] as Proyecto[];
    }
    const lista = (data ?? []).map(desdeBase);
    setProyectos(lista);
    setDisponible(true);
    return lista;
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(null), 4000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  useEffect(() => {
    if (!resaltado) return;
    requestAnimationFrame(() => document.getElementById(`ppi-${resaltado}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    const t = window.setTimeout(() => setResaltado(null), 5000);
    return () => window.clearTimeout(t);
  }, [resaltado]);

  const guardar: Guardar = async (f, original) => {
    const trabajo: Proyecto = { ...f, componentes: f.componentes.map((c) => ({ ...c })) };
    // 1. El proyecto.
    if (!trabajo.id) {
      const { data, error } = await supabase.from('ppi_proyectos').insert(registroProyecto(trabajo)).select('id').single();
      if (error || !data) return { error: mensajeError(error, trabajo) };
      trabajo.id = data.id;
    } else if (!original || JSON.stringify(registroProyecto(trabajo)) !== JSON.stringify(registroProyecto(original))) {
      const { data, error } = await supabase.from('ppi_proyectos').update(registroProyecto(trabajo)).eq('id', trabajo.id).select('id');
      if (error) return { error: mensajeError(error, trabajo), trabajo };
      if (!data?.length) return { error: mensajeError({ code: '42501' }), trabajo };
    }
    const pid = trabajo.id!;
    // 2. Componentes nuevos (de un jalón).
    const nuevos = trabajo.componentes.map((c, i) => ({ c, i })).filter(({ c }) => !c.id);
    if (nuevos.length) {
      const { data, error } = await supabase.from('ppi_componentes').insert(nuevos.map(({ c, i }) => registroComponente(c, pid, i + 1))).select('id, orden');
      if (error || !data) return { error: mensajeError(error, trabajo), trabajo };
      data.forEach((r: any) => { const n = nuevos.find(({ i }) => i + 1 === r.orden); if (n) trabajo.componentes[n.i].id = r.id; });
    }
    // 3. Los que cambiaron.
    const antes = new Map((original?.componentes ?? []).map((c) => [c.id, c]));
    for (const [i, c] of trabajo.componentes.entries()) {
      if (!c.id || nuevos.some((n) => n.i === i)) continue;
      const reg = registroComponente(c, pid, i + 1);
      const prev = antes.get(c.id);
      if (prev && JSON.stringify(reg) === JSON.stringify(registroComponente(prev, pid, prev.orden))) continue;
      const { data, error } = await supabase.from('ppi_componentes').update(reg).eq('id', c.id).select('id');
      if (error) return { error: mensajeError(error, trabajo), trabajo };
      if (!data?.length) return { error: mensajeError({ code: '42501' }), trabajo };
    }
    // 4. Los que se quitaron (sólo administradores).
    const quedan = new Set(trabajo.componentes.map((c) => c.id));
    const quitar = (original?.componentes ?? []).filter((c) => c.id && !quedan.has(c.id)).map((c) => c.id!);
    if (quitar.length) {
      const { data, error } = await supabase.from('ppi_componentes').delete().in('id', quitar).select('id');
      if (error) return { error: mensajeError(error, trabajo), trabajo };
      if ((data?.length ?? 0) < quitar.length) return { error: 'Sólo un administrador puede quitar componentes ya guardados. Lo demás sí se guardó.', trabajo };
    }
    await cargar();
    setAbierto(null);
    setAviso(`Se guardó ${trabajo.nombre_corto.trim()}.`);
    setResaltado(pid);
    return { ok: true };
  };

  const borrar = async (p: Proyecto) => {
    const { data, error } = await supabase.from('ppi_proyectos').delete().eq('id', p.id!).select('id');
    if (error) return mensajeError(error, p);
    if (!data?.length) return 'Sólo un administrador puede borrar proyectos.';
    await cargar();
    setAbierto(null);
    setAviso(`Se borró ${p.nombre_corto}.`);
    return null;
  };

  // ── Resumen ──
  const todos = useMemo(() => proyectos.flatMap((p) => p.componentes), [proyectos]);
  const t = useMemo(() => totales(todos), [todos]);
  const sinAnio = useMemo(() => centavos(todos.reduce((s, c) => s + faltaRepartir(c), 0)), [todos]);
  const barras: { clave: AnioPpi | 'sin'; etiqueta: string; valor: number }[] = [
    ...ANIOS_PPI.map((a) => ({ clave: a, etiqueta: String(a), valor: t.porAnio[a] })),
    ...(sinAnio >= 1 ? [{ clave: 'sin' as const, etiqueta: 'Sin año', valor: sinAnio }] : []),
  ];
  const desglose = useMemo(() => (barra ? desgloseAnio(proyectos, barra) : []), [proyectos, barra]);
  // Si ya no queda nada en la barra abierta (p. ej. se repartió todo lo "Sin año"), se cierra sola.
  useEffect(() => { if (barra && !desglose.length) setBarra(null); }, [barra, desglose.length]);
  const vigentes = proyectos.filter((p) => tieneClave(p) && p.situacion_clave === 'Vigente');
  const montoDe = (p: Proyecto) => (p.componentes.length ? totales(p.componentes).monto : p.monto_total ?? 0);

  const situacionesUsadas = useMemo(() => {
    const otras = [...new Set(proyectos.map((p) => p.situacion_clave ?? '').filter((s) => s && !(SITUACIONES as readonly string[]).includes(s)))];
    return [...SITUACIONES, ...otras];
  }, [proyectos]);
  const usosSituacion = useMemo(() => {
    const n: Record<string, number> = {};
    proyectos.forEach((p) => { if (p.situacion_clave) n[p.situacion_clave] = (n[p.situacion_clave] ?? 0) + 1; });
    return n;
  }, [proyectos]);
  const deSituacion = (s: string) => proyectos.filter((p) => s === TODAS || (p.situacion_clave ?? '') === s);

  const q = busqueda.trim().toLowerCase();
  const visibles = deSituacion(situacion).filter((p) => !q || [
    p.nombre_corto, p.nombre, p.area_requirente, p.enlace, p.clave_cartera, p.numero_solicitud, p.situacion_clave, p.programa_presupuestario, p.observaciones,
    ...p.componentes.flatMap((c) => [c.descripcion, c.area_requirente, c.enlace]),
  ].some((v) => String(v ?? '').toLowerCase().includes(q)));

  const maxAnio = Math.max(...ANIOS_PPI.map((a) => t.porAnio[a]), sinAnio, 1);

  const descargar = async () => {
    setDescargando(true);
    try {
      const { generarExcelPpi } = await import('../utils/ppiExcel');
      const blob = await generarExcelPpi({ proyectos: visibles, usuario: user.name });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'P.P.I. AIFA.xlsx';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setDescargando(false);
    }
  };

  const nuevoOrden = Math.max(0, ...proyectos.map((p) => p.orden)) + 1;

  return (
    <SituacionesExtra.Provider value={extras}>
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="hidden sm:flex h-12 w-12 rounded-2xl text-white items-center justify-center shadow-lg flex-shrink-0" style={{ background: 'linear-gradient(135deg, #0F4C3A, #1B3A5E)' }}>
            <Landmark className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">P.P.I.</h1>
            <p className="text-slate-500 text-sm mt-0.5 max-w-2xl">
              Programas y Proyectos de Inversión · {proyectos.length} proyecto{proyectos.length !== 1 ? 's' : ''}, {todos.length} componente{todos.length !== 1 ? 's' : ''}. Pulsa una tarjeta para ver o capturar su ficha.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setAyuda(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50">
            <HelpCircle className="h-4 w-4" /> ¿Cómo funciona?
          </button>
          <button type="button" onClick={descargar} disabled={descargando || !visibles.length}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
            {descargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel
          </button>
          {puedeCapturar && (
            <button type="button" onClick={() => setAbierto('nuevo')} disabled={!disponible}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30] shadow-md shadow-[#0F4C3A]/20 disabled:opacity-40">
              <Plus className="h-4 w-4" /> Nuevo proyecto
            </button>
          )}
        </div>
      </div>

      {disponible === false && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <span>Todavía no hay datos: falta activar P.P.I. en la base de datos (migración 20261208010000_ppi.sql).</span>
        </div>
      )}
      {errorCarga && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          <span className="flex-1">No se pudo cargar P.P.I.: {errorCarga}</span>
          <button type="button" onClick={cargar} className="inline-flex items-center gap-1 font-semibold hover:underline"><RefreshCw className="h-3.5 w-3.5" /> Reintentar</button>
        </div>
      )}

      {cargando && !proyectos.length ? (
        <div className="flex items-center justify-center py-20 text-slate-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : disponible && (
        <>
          {/* Resumen de la cartera */}
          <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 xl:items-start">
            <div className="xl:col-span-2 grid grid-cols-2 gap-3">
              <div className="col-span-2 rounded-2xl p-4 text-white shadow-lg" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-200/80">Cartera total</p>
                <p className="text-3xl font-black tabular-nums mt-0.5" title={fmt(t.monto)}>{fmtCorto(t.monto)}</p>
                <p className="text-xs text-emerald-100/80 mt-1">{proyectos.length} proyectos · {todos.length} componentes</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Con clave vigente</p>
                <p className="text-xl font-black text-emerald-700 tabular-nums">{vigentes.length} <span className="text-sm font-semibold text-slate-400">de {proyectos.length}</span></p>
                <p className="text-[11px] text-slate-500 tabular-nums">{fmtCorto(vigentes.reduce((s, p) => s + montoDe(p), 0))}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Autorizado</p>
                <p className="text-xl font-black text-slate-800 tabular-nums" title={fmt(t.autorizado)}>{fmtCorto(t.autorizado)}</p>
                <p className="text-[11px] text-slate-500">{Math.round(pct(t.autorizado, t.monto))}% de la cartera</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Adjudicado</p>
                <p className="text-xl font-black text-slate-800 tabular-nums" title={fmt(t.adjudicado)}>{fmtCorto(t.adjudicado)}</p>
                <p className="text-[11px] text-slate-500">Por adjudicar {fmtCorto(t.porAdjudicar)}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Ejercido / Pagado</p>
                <p className="text-xl font-black text-slate-800 tabular-nums">{fmtCorto(t.ejercido)} <span className="text-slate-300">/</span> {fmtCorto(t.pagado)}</p>
                <p className="text-[11px] text-slate-500">Por pagar {fmtCorto(t.porPagar)}</p>
              </div>
            </div>
            <div className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0F4C3A]"><CalendarRange className="h-3.5 w-3.5" /> Inversión por año</p>
                {!barra && <p className="flex items-center gap-1 text-[11px] text-slate-400"><MousePointerClick className="h-3 w-3" /> Pulsa una barra para ver de dónde sale</p>}
              </div>
              <div className="space-y-1">
                {barras.map(({ clave, etiqueta, valor }) => {
                  const sin = clave === 'sin';
                  const activa = barra === clave;
                  return (
                    <button key={etiqueta} type="button" onClick={() => setBarra(activa ? null : clave)} disabled={!valor}
                      aria-expanded={activa} aria-controls="ppi-desglose" aria-label={`Ver de dónde salen ${fmt(valor)} de ${etiqueta}`}
                      className={`w-full flex items-center gap-3 rounded-xl px-1.5 py-1 text-left transition-all disabled:cursor-default ${activa ? (sin ? 'bg-amber-50 ring-1 ring-amber-300' : 'bg-emerald-50 ring-1 ring-emerald-300') : 'enabled:hover:bg-slate-50'} ${barra && !activa ? 'opacity-45 hover:opacity-100' : ''}`}>
                      <span className={`w-14 text-xs font-bold tabular-nums ${sin ? 'text-amber-700' : 'text-slate-600'}`}>{etiqueta}</span>
                      <div className="flex-1 h-6 rounded-lg bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-lg ${sin ? 'bg-amber-300' : 'bg-gradient-to-r from-[#0F4C3A] to-emerald-500'}`} style={{ width: `${pct(valor, maxAnio)}%` }} />
                      </div>
                      <span className="w-24 text-right text-xs font-semibold text-slate-700 tabular-nums" title={fmt(valor)}>{fmtCorto(valor)}</span>
                      <span className="w-10 text-right text-[11px] text-slate-400 tabular-nums">{Math.round(pct(valor, t.monto))}%</span>
                      <ChevronDown className={`h-3.5 w-3.5 flex-shrink-0 transition-transform ${valor ? 'text-slate-400' : 'text-transparent'} ${activa ? 'rotate-180' : ''}`} />
                    </button>
                  );
                })}
              </div>
              {barra ? (
                <DesgloseBarra id="ppi-desglose" anio={barra} total={barras.find((b) => b.clave === barra)?.valor ?? 0}
                  filas={desglose} onCerrar={() => setBarra(null)} onAbrir={(p) => setAbierto(p)} />
              ) : sinAnio >= 1 && (
                <p className="mt-3 text-[11px] text-amber-700">"Sin año" es monto de componentes que todavía no tiene repartido en qué año va. Púlsalo para ver cuáles son.</p>
              )}
            </div>
          </div>

          {/* Filtros */}
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Situación de la clave">
              {[TODAS, ...situacionesUsadas].map((s) => {
                const n = deSituacion(s).length;
                if (s !== TODAS && !n) return null;
                return (
                  <button key={s} type="button" role="tab" aria-selected={situacion === s} onClick={() => setSituacion(s)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${situacion === s ? 'bg-[#0F4C3A] text-white border-[#0F4C3A]' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                    {s === TODAS ? 'Todas' : s}
                    <span className={`tabular-nums ${situacion === s ? 'text-white/70' : 'text-slate-400'}`}>{n}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
              <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar proyecto, solicitud, área, clave…" aria-label="Buscar proyecto"
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25" />
            </div>
          </div>

          {/* Tarjetas */}
          {visibles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-400">
              {proyectos.length ? 'Nada coincide con la búsqueda.' : puedeCapturar ? 'Todavía no hay proyectos. Da de alta el primero con Nuevo proyecto.' : 'Todavía no hay proyectos.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
              {visibles.map((p) => {
                const tp = totales(p.componentes);
                const monto = p.monto_total ?? tp.monto;
                const areas = [...new Set(p.componentes.map((c) => c.area_requirente).filter(Boolean))];
                const area = p.area_requirente && !/^varias/i.test(p.area_requirente) ? p.area_requirente : areas.length > 1 ? `${areas.length} áreas requirentes` : areas[0] ?? p.area_requirente;
                const n = proyectos.indexOf(p) + 1;
                return (
                  <div key={p.id} id={`ppi-${p.id}`} role="button" tabIndex={0} aria-label={`Abrir ficha de ${p.nombre_corto}`} onClick={() => setAbierto(p)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAbierto(p); } }}
                    className={`group cursor-pointer text-left rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]/40 border bg-white p-4 shadow-sm hover:shadow-md hover:border-[#0F4C3A]/40 transition-all flex flex-col gap-3 ${p.id === resaltado ? 'border-emerald-400 ring-2 ring-emerald-300' : 'border-slate-200'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0">
                        <span className="flex h-7 w-7 rounded-lg bg-[#0F4C3A] text-white items-center justify-center text-[11px] font-black flex-shrink-0 tabular-nums">{String(n).padStart(2, '0')}</span>
                        <h3 className="font-black text-slate-900 tracking-tight leading-tight">{p.nombre_corto}</h3>
                        {p.numero_solicitud && (
                          <span className="inline-flex items-center rounded-lg bg-[#0F4C3A] px-2 py-1 text-[11px] leading-none text-emerald-50 whitespace-nowrap">
                            No. Solicitud:&nbsp;<b className="text-white tabular-nums">{p.numero_solicitud}</b>
                          </span>
                        )}
                      </div>
                      <span className="flex-shrink-0 max-w-[45%] text-right"><Situacion s={p.situacion_clave} /></span>
                    </div>
                    <p className="text-[13px] text-slate-600 leading-snug line-clamp-2" title={p.nombre}>{p.nombre}</p>
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <p className="text-2xl font-black text-[#0F4C3A] tabular-nums leading-none" title={fmt(monto)}>{fmtCorto(monto)}</p>
                        <p className="text-[11px] text-slate-500 mt-1">{p.componentes.length} componente{p.componentes.length !== 1 ? 's' : ''}{p.capitulo_gasto ? ` · Cap. ${p.capitulo_gasto}` : ''}{p.programa_presupuestario ? ` · ${p.programa_presupuestario}` : ''}</p>
                      </div>
                      <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-mono font-semibold ${tieneClave(p) ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-400'}`}>
                        <KeyRound className="h-3 w-3" /> {tieneClave(p) ? p.clave_cartera : 'Sin clave'}
                      </span>
                    </div>
                    <MiniAnios porAnio={tp.porAnio} />
                    <BarraAvance monto={tp.monto || monto} autorizado={tp.autorizado} ejercido={tp.ejercido} pagado={tp.pagado} />
                    <div className="text-[11px] text-slate-500 space-y-0.5 border-t border-slate-100 pt-2.5">
                      {area && <p className="truncate"><b className="text-slate-600">Área:</b> {area}</p>}
                      {p.enlace && <p className="truncate"><b className="text-slate-600">Enlace:</b> {p.enlace.split('\n').join(' · ')}</p>}
                      {p.observaciones && <p className="line-clamp-2 text-slate-400 italic" title={p.observaciones}>{p.observaciones}</p>}
                    </div>
                    <span className="mt-auto inline-flex items-center gap-1.5 text-xs font-bold text-[#0F4C3A] group-hover:underline">
                      {puedeCapturar ? <><Pencil className="h-3.5 w-3.5" /> Abrir ficha</> : <><Eye className="h-3.5 w-3.5" /> Ver ficha</>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <p className="flex items-start gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
            Todos consultan. Administradores y operadores capturan y corrigen; sólo un administrador borra.
          </p>
        </>
      )}

      {abierto && (
        <FichaProyecto
          key={abierto === 'nuevo' ? 'nuevo' : abierto.id}
          original={abierto === 'nuevo' ? null : abierto}
          nuevoOrden={nuevoOrden}
          puedeCapturar={puedeCapturar}
          puedeBorrar={puedeBorrar}
          onCerrar={() => setAbierto(null)}
          onGuardar={guardar}
          onBorrar={borrar}
          situaciones={{ listas: extrasListas, usos: usosSituacion, onAgregar: agregarSituacion, onQuitar: puedeBorrar ? quitarSituacion : undefined }}
        />
      )}
      {ayuda && <AyudaPpi onCerrar={() => setAyuda(false)} puedeCapturar={puedeCapturar} />}
      {aviso && (
        <div role="status" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9998] inline-flex items-center gap-2 rounded-2xl bg-slate-900 text-white px-4 py-3 text-sm font-semibold shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" /> {aviso}
        </div>
      )}
    </div>
    </SituacionesExtra.Provider>
  );
};

export default PPI;
