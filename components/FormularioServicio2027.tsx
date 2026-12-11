import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Loader2, CheckCircle2, Briefcase, CircleDollarSign, Gavel, FileSignature, CalendarRange, StickyNote,
  Package, Wrench, ChevronDown, AlertTriangle, Info, Plus, Trash2, HelpCircle, History, Undo2,
} from 'lucide-react';
import { FASES } from '../utils/avanceFase';
import {
  camposDisponibles, columnasFaltantes, valoresIniciales, textoNoFecha, cambiosFicha,
  registroNuevo, validarFicha, estatusGeneral, TIPOS_CONTRATACION,
  type CampoFicha, type SeccionFicha, type ValoresFicha, type TipoContratacion, type EstatusGeneral,
} from '../utils/servicio2027';
import {
  CAMPOS_CONTRATO_EXTRA, borradorDe, borradorNuevo, cambiosContratos, sinCambiosContratos, validarContratos, tituloContrato,
  type BorradorContrato, type CambiosContratos, type ContratoExtra,
} from '../utils/contratosExtra';
import { formatoMoneda } from '../utils/pagos2027';
import {
  CAMPOS_CONVOCATORIA, MOTIVOS, SE_CONSERVA, archivarConvocatoria, fechaCorta, hayConvocatoria, tituloConvocatoria,
  type Convocatoria,
} from '../utils/convocatorias';

// Ficha para dar de alta o editar un servicio (o adquisición) de 2027 sin
// tocar la tabla: cada dato en su campo, con el tipo que le toca (fecha,
// moneda, opciones…). Al guardar sólo se mandan las columnas que cambiaron.

interface Props {
  modo: 'nuevo' | 'editar';
  /** La fila de estatus_2027 (al editar). */
  row?: Record<string, any>;
  anio: number;
  /** Las columnas que de verdad tiene la tabla. */
  columnas: string[];
  tipoInicial?: TipoContratacion;
  responsableInicial?: string;
  responsables: string[];
  /** Operador con responsable: sus servicios quedan a su nombre. */
  responsableFijo?: boolean;
  /** Valores que ya existen en la tabla, para sugerir al escribir (por columna). */
  sugerencias: Record<string, string[]>;
  /** El número interno que probablemente le tocará a uno nuevo (lo asigna la base). */
  folioSiguiente?: string;
  renderEstatus: (valor: string, onChange: (v: string) => void) => React.ReactNode;
  onCerrar: () => void;
  /** Abre la guía de qué va en cada campo, encima de la ficha. */
  onAyuda?: () => void;
  /** Contratos adicionales del servicio (el 2, el 3…). */
  contratosExtra?: ContratoExtra[];
  /** null: cargando; false: falta la tabla (migración 20261209000000). */
  contratosDisponibles?: boolean | null;
  /** Lo pagado a un contrato adicional en Pagos 2027 (0 si nada). */
  pagadoContrato?: (id: string) => number;
  /** Con pagos registrados, sólo un administrador puede quitar un contrato. */
  puedeQuitarContrato?: (id: string) => boolean;
  /** Convocatorias anteriores del servicio (la 1ª, la 2ª…). */
  convocatorias?: Convocatoria[];
  /** null: cargando; false: falta la tabla (migración 20261211000000). */
  convocatoriasDisponibles?: boolean | null;
  /** Guarda. Devuelve el mensaje de error, o null si salió bien. */
  onGuardar: (datos: Record<string, any>, contratos: CambiosContratos | null, convocatoria: Convocatoria | null) => Promise<string | null>;
}

/** De dónde lee y a dónde escribe un campo: el servicio o un contrato adicional. */
interface Origen {
  valores: ValoresFicha;
  poner: (col: string, v: string | boolean) => void;
  error: (col: string) => string | undefined;
  id: (col: string) => string;
  row: Record<string, any>;
}

const SECCIONES: { id: SeccionFicha; titulo: string; icono: React.ElementType; ayuda?: string }[] = [
  { id: 'identificacion', titulo: 'Identificación', icono: Briefcase },
  { id: 'estatus', titulo: 'Estatus y montos', icono: CircleDollarSign },
  { id: 'procedimiento', titulo: 'Procedimiento de contratación', icono: Gavel },
  { id: 'contrato', titulo: 'Contrato', icono: FileSignature },
  { id: 'cronograma', titulo: 'Cronograma (Diagrama de Gantt)', icono: CalendarRange, ayuda: 'Estas fechas las va llenando "Avanzar fase". Aquí sólo se corrigen si alguna quedó mal.' },
  { id: 'notas', titulo: 'Observaciones', icono: StickyNote },
];

const etiquetaCls = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5';
const campoCls = 'w-full px-3 py-2.5 text-sm border rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25 focus:border-[#0F4C3A] disabled:bg-slate-50 disabled:text-slate-500';

const COLOR_GENERAL: Record<EstatusGeneral, string> = {
  Adjudicado: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'En proceso': 'bg-amber-100 text-amber-800 border-amber-200',
  Cancelado: 'bg-slate-800 text-white border-slate-700',
  'Sin estatus': 'bg-white/15 text-white border-white/30',
};

const moneda = (t: string) => {
  const n = Number(String(t).replace(/[$,\s]/g, ''));
  return t.trim() && Number.isFinite(n) ? n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }) : '';
};

const FormularioServicio2027: React.FC<Props> = ({
  modo, row = {}, anio, columnas, tipoInicial, responsableInicial, responsables, responsableFijo,
  sugerencias, folioSiguiente, renderEstatus, contratosExtra = [], contratosDisponibles = null, pagadoContrato, puedeQuitarContrato,
  convocatorias = [], convocatoriasDisponibles = null, onCerrar, onAyuda, onGuardar,
}) => {
  const campos = useMemo(() => camposDisponibles(columnas), [columnas]);
  const faltantes = useMemo(() => columnasFaltantes(columnas), [columnas]);
  const inicial = useMemo<ValoresFicha>(() => {
    const v = valoresIniciales(row, campos);
    if (modo === 'nuevo') {
      if (tipoInicial) v['Tipo de contratación'] = tipoInicial;
      if (responsableInicial) v['Responsable'] = responsableInicial;
    }
    return v;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [valores, setValores] = useState<ValoresFicha>(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [verCronograma, setVerCronograma] = useState(false);
  const cuerpoRef = useRef<HTMLDivElement | null>(null);
  const [extrasInicial, setExtrasInicial] = useState<BorradorContrato[]>(() => contratosExtra.map(borradorDe));
  const [extras, setExtras] = useState<BorradorContrato[]>(extrasInicial);
  // Si la ficha se abrió antes de que terminaran de cargar los contratos.
  useEffect(() => {
    if (!contratosDisponibles || extrasInicial.length || extras.length || !contratosExtra.length) return;
    const b = contratosExtra.map(borradorDe);
    setExtrasInicial(b);
    setExtras(b);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contratosDisponibles]);
  const cambiosExtras = useMemo(() => cambiosContratos(extrasInicial, extras), [extrasInicial, extras]);

  // ── Nueva convocatoria ──
  // La vigente pasa al historial al guardar; mientras, se puede deshacer.
  const [nuevaConv, setNuevaConv] = useState<{ convocatoria: Convocatoria; antes: ValoresFicha } | null>(null);
  const [pidiendoMotivo, setPidiendoMotivo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const historial = nuevaConv ? [...convocatorias, nuevaConv.convocatoria] : convocatorias;
  const numeroVigente = historial.length + 1;

  const sucio = useMemo(
    () => Object.keys(cambiosFicha(campos, inicial, valores, columnas)).length > 0 || !sinCambiosContratos(cambiosExtras) || !!nuevaConv,
    [campos, inicial, valores, columnas, cambiosExtras, nuevaConv],
  );

  const cerrar = () => {
    if (sucio && !guardando && !window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
    onCerrar();
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      // El selector de estatus usa Escape para cerrarse a sí mismo.
      if (e.key === 'Escape' && !e.defaultPrevented) cerrar();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const poner = (col: string, v: string | boolean) => {
    setValores((p) => ({ ...p, [col]: v }));
    quitarError(col);
  };
  const quitarError = (clave: string) => {
    if (errores[clave]) setErrores((p) => { const { [clave]: _, ...resto } = p; return resto; });
    setErrorGeneral(null);
  };

  // ── Contratos adicionales ──
  const agregarContrato = () => {
    const b = borradorNuevo(extras, crypto.randomUUID());
    setExtras((p) => [...p, b]);
    setErrorGeneral(null);
    requestAnimationFrame(() => {
      const caja = document.getElementById(`f27-contrato-${b.id}`);
      caja?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      caja?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
    });
  };
  const quitarContrato = (b: BorradorContrato, i: number) => {
    const escrito = Object.values(b.valores).some((v) => v === true || (typeof v === 'string' && v.trim()));
    const pagado = pagadoContrato?.(b.id) ?? 0;
    if (escrito || !b.nuevo) {
      const numero = String(b.valores.no_contrato ?? '').trim();
      const aviso = `¿Quitar el ${tituloContrato(i)}${numero ? ` (${numero})` : ''}?`
        + (b.nuevo ? '' : ` Se borra al pulsar "Guardar cambios"${pagado > 0 ? `, junto con sus pagos registrados (${formatoMoneda(pagado)})` : ', junto con su calendario de pagos'}.`);
      if (!window.confirm(aviso)) return;
    }
    setExtras((p) => p.filter((x) => x.id !== b.id));
    setErrores((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith(`${b.id}|`))));
    setErrorGeneral(null);
  };

  const abrirConvocatoria = () => {
    const { convocatoria, valores: siguientes } = archivarConvocatoria(valores, {
      id: crypto.randomUUID(), servicioId: Number(row.ID), numero: numeroVigente, motivo,
    });
    setNuevaConv({ convocatoria, antes: valores });
    setValores(siguientes);
    setPidiendoMotivo(false);
    setMotivo('');
    setErrores((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !CAMPOS_CONVOCATORIA.some((c) => c.col === k))));
    setErrorGeneral(null);
    requestAnimationFrame(() => document.getElementById('f27-convocatoria-vigente')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };
  const deshacerConvocatoria = () => {
    if (!nuevaConv) return;
    // Regresa lo que tenía la convocatoria; lo demás que se haya escrito se queda.
    const devueltos = Object.fromEntries(CAMPOS_CONVOCATORIA.filter((c) => c.col in nuevaConv.antes).map((c) => [c.col, nuevaConv.antes[c.col]]));
    setValores((p) => ({ ...p, ...devueltos }));
    setNuevaConv(null);
  };

  const tipo = (valores['Tipo de contratación'] as TipoContratacion) || tipoInicial || 'Servicio';
  const general = estatusGeneral(valores['Estatus']);
  const fechasCronograma = campos.filter((c) => c.seccion === 'cronograma');
  const llenasCronograma = fechasCronograma.filter((c) => valores[c.col]).length;

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = { ...validarFicha(campos, valores), ...validarContratos(extras, valores['No. de contrato']) };
    setErrores(errs);
    if (Object.keys(errs).length) {
      if (fechasCronograma.some((c) => errs[c.col])) setVerCronograma(true);
      setErrorGeneral(`Revisa ${Object.keys(errs).length === 1 ? 'el campo marcado' : `los ${Object.keys(errs).length} campos marcados`}.`);
      requestAnimationFrame(() => cuerpoRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      return;
    }
    const datos = modo === 'nuevo' ? registroNuevo(campos, valores, columnas) : cambiosFicha(campos, inicial, valores, columnas);
    const contratos = sinCambiosContratos(cambiosExtras) ? null : cambiosExtras;
    if (modo === 'editar' && !Object.keys(datos).length && !contratos && !nuevaConv) { onCerrar(); return; }
    setGuardando(true);
    setErrorGeneral(null);
    const err = await onGuardar(datos, contratos, nuevaConv?.convocatoria ?? null);
    setGuardando(false);
    if (err) { setErrorGeneral(err); return; }
    onCerrar();
  };

  const idCampo = (col: string) => `f27-${col.replace(/[^a-z0-9]+/gi, '-')}`;
  const delServicio: Origen = { valores, poner, error: (col) => errores[col], id: idCampo, row };
  const delContrato = (b: BorradorContrato): Origen => ({
    valores: b.valores,
    poner: (col, v) => {
      setExtras((p) => p.map((x) => (x.id === b.id ? { ...x, valores: { ...x.valores, [col]: v } } : x)));
      quitarError(`${b.id}|${col}`);
    },
    error: (col) => errores[`${b.id}|${col}`],
    id: (col) => idCampo(`${b.id}-${col}`),
    row: {},
  });

  const control = (c: CampoFicha, o: Origen) => {
    const { poner } = o;
    const id = o.id(c.col);
    const v = o.valores[c.col];
    const texto = typeof v === 'string' ? v : '';
    const err = o.error(c.col);
    const borde = err ? 'border-red-300' : 'border-slate-200';
    const comunes = { id, 'aria-invalid': err ? true : undefined } as const;
    switch (c.tipo) {
      case 'tipoContratacion':
        return (
          <div role="radiogroup" aria-label={c.etiqueta} className="grid grid-cols-2 gap-2">
            {TIPOS_CONTRATACION.map((t) => {
              const activo = tipo === t;
              const Icono = t === 'Adquisición' ? Package : Wrench;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  onClick={() => poner(c.col, t)}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors ${activo ? 'border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] ring-2 ring-[#0F4C3A]/15' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                  <Icono className="h-4 w-4" /> {t}
                </button>
              );
            })}
          </div>
        );
      case 'responsable':
        return (
          <select {...comunes} value={texto} disabled={responsableFijo} onChange={(e) => poner(c.col, e.target.value)} className={`${campoCls} ${borde}`}>
            <option value="">— Sin asignar —</option>
            {(texto && !responsables.includes(texto) ? [texto, ...responsables] : responsables).map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        );
      case 'opciones':
        return (
          <select {...comunes} value={texto} onChange={(e) => poner(c.col, e.target.value)} className={`${campoCls} ${borde}`}>
            <option value="">— Selecciona —</option>
            {(texto && !c.opciones?.includes(texto) ? [texto, ...(c.opciones ?? [])] : c.opciones ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        );
      case 'estatus':
        return (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="sm:w-80">{renderEstatus(texto, (n) => poner(c.col, n))}</div>
            <span className="text-[11px] text-slate-500">
              Estatus general: <b className="text-slate-700">{general}</b>
            </span>
          </div>
        );
      case 'moneda':
        return (
          <>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">$</span>
              <input {...comunes} inputMode="decimal" value={texto} onChange={(e) => poner(c.col, e.target.value)} placeholder={c.placeholder} className={`${campoCls} ${borde} pl-7 tabular-nums`} />
            </div>
            {!err && moneda(texto) && <p className="text-[11px] text-slate-400 mt-1">{moneda(texto)}</p>}
          </>
        );
      case 'fecha':
      case 'fechaTexto': {
        const viejo = textoNoFecha(c, o.row);
        return (
          <>
            <input {...comunes} type="date" value={texto} onChange={(e) => poner(c.col, e.target.value)} className={`${campoCls} ${borde}`} />
            {viejo && !texto && <p className="text-[11px] text-slate-400 mt-1">Antes decía «{viejo}». Elige una fecha para reemplazarlo.</p>}
          </>
        );
      }
      case 'folio':
        return (
          <div id={id} className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-sm">
            {texto
              ? <span className="font-mono font-bold text-[#0F4C3A]">{texto}</span>
              : <span className="text-slate-500">Se asigna solo al guardar{modo === 'nuevo' && folioSiguiente ? <> (será <b className="font-mono text-slate-700">{folioSiguiente}</b>)</> : ''}</span>}
          </div>
        );
      case 'notas':
        return <textarea {...comunes} rows={3} value={texto} onChange={(e) => poner(c.col, e.target.value)} className={`${campoCls} ${borde} resize-y`} placeholder="Algo que convenga saber de este servicio." />;
      default: {
        const lista = c.sugerencias ?? sugerencias[c.col === 'proveedor' ? 'Proveedor' : c.col];
        return (
          <>
            <input
              {...comunes}
              value={texto}
              list={lista?.length ? `${id}-lista` : undefined}
              inputMode={c.tipo === 'cucop' ? 'numeric' : undefined}
              autoFocus={c.col === 'Nombre del Servicio.' && modo === 'nuevo'}
              onChange={(e) => poner(c.col, e.target.value)}
              placeholder={c.placeholder}
              className={`${campoCls} ${borde} ${c.tipo === 'alfanumerico' || c.tipo === 'cucop' ? 'font-mono' : ''}`}
            />
            {!!lista?.length && <datalist id={`${id}-lista`}>{lista.map((o) => <option key={o} value={o} />)}</datalist>}
          </>
        );
      }
    }
  };

  const filaDe = (c: CampoFicha, o: Origen) => (
    <div key={c.col} className={c.ancho === 'completo' ? 'sm:col-span-2' : undefined}>
      {c.tipo !== 'tipoContratacion' && <label htmlFor={o.id(c.col)} className={etiquetaCls}>{c.etiqueta}</label>}
      {control(c, o)}
      {o.error(c.col) && <p className="text-[11px] font-medium text-red-600 mt-1">{o.error(c.col)}</p>}
    </div>
  );
  const fila = (c: CampoFicha) => filaDe(c, delServicio);

  const casillasDe = (casillas: CampoFicha[], o: Origen) => (
    <fieldset className="sm:col-span-2">
      <legend className={etiquetaCls}>Requisitos para liberar pago</legend>
      <div className="flex flex-wrap gap-2">
        {casillas.map((c) => (
          <label key={c.col} className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${o.valores[c.col] ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-white border-slate-200 text-slate-600'}`}>
            <input type="checkbox" checked={o.valores[c.col] === true} onChange={(e) => o.poner(c.col, e.target.checked)} className="accent-[#0F4C3A] h-4 w-4" />
            {c.etiqueta}
          </label>
        ))}
      </div>
    </fieldset>
  );

  /** Los contratos 2, 3… y el botón para agregar otro, debajo del principal. */
  const contratosAdicionales = () => (
    <div className="mt-4 space-y-3">
      {extras.map((b, i) => {
        const o = delContrato(b);
        const pagado = pagadoContrato?.(b.id) ?? 0;
        const quitable = b.nuevo || (puedeQuitarContrato?.(b.id) ?? true);
        return (
          <div key={b.id} id={`f27-contrato-${b.id}`} role="group" aria-label={tituloContrato(i)} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-800">
                {tituloContrato(i)}
                {b.nuevo && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">Nuevo</span>}
                {pagado > 0 && <span className="text-[11px] font-semibold text-slate-500">Pagado: {formatoMoneda(pagado)}</span>}
              </p>
              {quitable ? (
                <button type="button" onClick={() => quitarContrato(b, i)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-3.5 w-3.5" /> Quitar
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">Ya tiene pagos: sólo un administrador lo puede quitar.</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {CAMPOS_CONTRATO_EXTRA.filter((c) => c.tipo !== 'casilla').map((c) => filaDe(c, o))}
              {casillasDe(CAMPOS_CONTRATO_EXTRA.filter((c) => c.tipo === 'casilla'), o)}
            </div>
          </div>
        );
      })}
      {contratosDisponibles === false ? (
        <p className="flex items-start gap-1.5 text-[11px] text-slate-400">
          <Info className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
          Para registrar más de un contrato falta activarlo en la base de datos (migración 20261209000000).
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <button type="button" onClick={agregarContrato} disabled={!contratosDisponibles} className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40">
            <Plus className="h-3.5 w-3.5" /> Agregar otro contrato
          </button>
          <span className="text-[11px] text-slate-400">
            {extras.length ? 'Sus montos y pagos se registran en Pagos 2027.' : 'Sólo si tuvo más de un contrato en el año.'}
          </span>
        </div>
      )}
    </div>
  );

  /** Lo que se capturó de una convocatoria anterior, en renglones cortos. */
  const tarjetaConvocatoria = (c: Convocatoria, pendiente: boolean) => {
    const datos = CAMPOS_CONVOCATORIA
      .map((x) => ({ etiqueta: x.etiqueta, valor: x.fecha ? fechaCorta(c[x.campo]) : (c[x.campo] ?? '') }))
      .filter((x) => x.valor);
    return (
      <li key={c.id} className={`rounded-2xl border p-3.5 ${pendiente ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200 bg-slate-50/70'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-slate-800">{tituloConvocatoria(c.numero)}</span>
          {c.motivo && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">{c.motivo}</span>}
          {pendiente && (
            <>
              <span className="text-[11px] font-semibold text-amber-700">Pasa al historial al pulsar "Guardar cambios"</span>
              <button type="button" onClick={deshacerConvocatoria} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-white">
                <Undo2 className="h-3.5 w-3.5" /> Deshacer
              </button>
            </>
          )}
        </div>
        {datos.length > 0 && (
          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
            {datos.map((d) => (
              <div key={d.etiqueta} className="flex gap-1.5 text-xs min-w-0">
                <dt className="text-slate-500 flex-shrink-0">{d.etiqueta}:</dt>
                <dd className="font-semibold text-slate-700 min-w-0 break-all">{d.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </li>
    );
  };

  /** Arriba de la sección: las convocatorias anteriores. */
  const historialConvocatorias = () => historial.length > 0 && (
    <div className="mb-4">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
        <History className="h-3.5 w-3.5" /> Convocatorias anteriores
      </p>
      <ol className="space-y-2">
        {convocatorias.map((c) => tarjetaConvocatoria(c, false))}
        {nuevaConv && tarjetaConvocatoria(nuevaConv.convocatoria, true)}
      </ol>
    </div>
  );

  /** Abajo de la sección: el botón, y al pulsarlo, por qué termina la vigente. */
  const botonConvocatoria = () => {
    if (modo === 'nuevo') return null;
    if (convocatoriasDisponibles === false) {
      return (
        <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-400">
          <Info className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
          Para registrar otra convocatoria falta activarlo en la base de datos (migración 20261211000000).
        </p>
      );
    }
    if (nuevaConv) return null;
    if (pidiendoMotivo) {
      return (
        <div role="group" aria-label="Nueva convocatoria" className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-sm font-bold text-slate-800">¿Por qué termina la {tituloConvocatoria(numeroVigente)}?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {MOTIVOS.map((m) => (
              <button key={m} type="button" aria-pressed={motivo === m} onClick={() => setMotivo(motivo === m ? '' : m)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${motivo === m ? 'border-[#0F4C3A] bg-[#0F4C3A] text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                {m}
              </button>
            ))}
          </div>
          <input
            aria-label="Motivo"
            value={(MOTIVOS as readonly string[]).includes(motivo) ? '' : motivo}
            onChange={(e) => setMotivo(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); abrirConvocatoria(); } }}
            placeholder="Otro motivo (opcional)"
            maxLength={200}
            className={`${campoCls} border-slate-200 mt-2`}
          />
          <p className="mt-2 text-[11px] text-slate-500">
            Sus datos y fechas pasan al historial y los campos quedan en blanco para la {tituloConvocatoria(numeroVigente + 1)}.
            El tipo de procedimiento se conserva. Si cambia la fase, ajusta el Estatus.
          </p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => { setPidiendoMotivo(false); setMotivo(''); }} className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-700">Cancelar</button>
            <button type="button" onClick={abrirConvocatoria} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0d3f30]">
              <Plus className="h-3.5 w-3.5" /> Abrir la {tituloConvocatoria(numeroVigente + 1)}
            </button>
          </div>
        </div>
      );
    }
    const vacia = !hayConvocatoria(valores);
    return (
      <div className="mt-3 flex flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
        <span className="text-[11px] text-slate-400">
          {vacia ? 'Primero captura los datos de la convocatoria actual.' : '¿Se declaró desierta o se canceló? Lanza otra sin perder estas fechas.'}
        </span>
        <button type="button" onClick={() => setPidiendoMotivo(true)} disabled={vacia || !convocatoriasDisponibles}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0d3f30] disabled:opacity-40">
          <Plus className="h-3.5 w-3.5" /> Nueva convocatoria
        </button>
      </div>
    );
  };

  const titulo = modo === 'nuevo'
    ? (tipo === 'Adquisición' ? 'Nueva adquisición' : 'Nuevo servicio')
    : `Editar ${tipo === 'Adquisición' ? 'adquisición' : 'servicio'}`;
  const subtitulo = modo === 'nuevo'
    ? `Se agrega a ${anio}. Lo demás (fases, contrato) se puede llenar después.`
    : String(row['Nombre del Servicio.'] ?? '');

  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center p-2 sm:p-4" style={{ margin: 0, backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={cerrar}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        noValidate
        onSubmit={guardar}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3 flex-shrink-0" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold leading-snug">{titulo}</h3>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${COLOR_GENERAL[general]}`}>{general}</span>
            </div>
            {subtitulo && <p className="text-xs text-emerald-100/80 mt-0.5 leading-snug line-clamp-2">{subtitulo}</p>}
          </div>
          <div className="flex flex-shrink-0 items-center gap-2">
            {onAyuda && (
              <button type="button" onClick={onAyuda} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-bold hover:bg-white/20">
                <HelpCircle className="h-4 w-4 text-[#E2C799]" /> Ayuda
              </button>
            )}
            <button type="button" onClick={cerrar} aria-label="Cerrar" className="w-8 h-8 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div ref={cuerpoRef} className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {faltantes.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <Info className="h-4 w-4 flex-shrink-0 mt-px" />
              <span>
                Todavía no se pueden capturar <b>{faltantes.join(', ')}</b>: falta activarlos en la base de datos
                (migración 20261123000000). Lo demás se guarda normal.
              </span>
            </p>
          )}

          {SECCIONES.map((s) => {
            const deSeccion = campos.filter((c) => c.seccion === s.id);
            if (!deSeccion.length) return null;
            const Icono = s.icono;
            const casillas = deSeccion.filter((c) => c.tipo === 'casilla');
            const resto = deSeccion.filter((c) => c.tipo !== 'casilla');

            if (s.id === 'cronograma') {
              return (
                <section key={s.id} className="rounded-2xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setVerCronograma((x) => !x)}
                    aria-expanded={verCronograma}
                    className="w-full flex items-center gap-2 px-4 py-3 text-left"
                  >
                    <Icono className="h-4 w-4 text-[#0F4C3A]" />
                    <span className="text-sm font-bold text-slate-800">{s.titulo}</span>
                    <span className="text-[11px] text-slate-400">{llenasCronograma} de {fechasCronograma.length} fechas</span>
                    <ChevronDown className={`ml-auto h-4 w-4 text-slate-400 transition-transform ${verCronograma ? 'rotate-180' : ''}`} />
                  </button>
                  {verCronograma && (
                    <div className="border-t border-slate-100 px-4 py-4 space-y-3">
                      <p className="text-[11px] text-slate-500">{s.ayuda}</p>
                      {FASES.map((f, i) => {
                        const deFase = resto.filter((c) => c.fase === i);
                        if (!deFase.length) return null;
                        return (
                          <div key={f.estatus} className="grid grid-cols-1 sm:grid-cols-[minmax(0,12rem)_1fr_1fr] gap-x-3 gap-y-2 items-start">
                            <p className="text-xs font-bold text-slate-700 sm:pt-7">{i + 1}. {f.estatus}</p>
                            {deFase.map(fila)}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            }

            return (
              <section key={s.id} id={s.id === 'procedimiento' ? 'f27-convocatoria-vigente' : undefined}>
                <h4 className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-800 mb-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-[#0F4C3A]"><Icono className="h-4 w-4" /></span>
                  {s.id === 'contrato' && extras.length > 0 ? 'Contrato 1' : s.titulo}
                  {s.id === 'procedimiento' && historial.length > 0 && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">{tituloConvocatoria(numeroVigente)} · vigente</span>
                  )}
                </h4>
                {s.id === 'procedimiento' && historialConvocatorias()}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {resto.map(fila)}
                  {casillas.length > 0 && casillasDe(casillas, delServicio)}
                </div>
                {s.id === 'contrato' && contratosAdicionales()}
                {s.id === 'procedimiento' && botonConvocatoria()}
              </section>
            );
          })}
        </div>

        <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 sm:px-6 py-3 flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:justify-end">
          {errorGeneral && (
            <p role="alert" className="sm:mr-auto flex items-start gap-1.5 text-sm font-medium text-red-600">
              <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" /> {errorGeneral}
            </p>
          )}
          <button type="button" onClick={cerrar} className="px-3 py-2.5 text-sm font-semibold text-slate-500 hover:text-slate-700">Cancelar</button>
          <button type="submit" disabled={guardando} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30] disabled:opacity-60 shadow-md shadow-[#0F4C3A]/20">
            {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            {guardando ? 'Guardando…' : modo === 'nuevo' ? `Agregar ${tipo === 'Adquisición' ? 'adquisición' : 'servicio'}` : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default FormularioServicio2027;
