import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileStack, Plus, Search, X, Loader2, CheckCircle2, AlertTriangle, Info, Pencil, Copy, ClipboardCheck,
  Download, Lock, Ban, Hash,
} from 'lucide-react';
import { numeroFolio } from '../utils/servicio2027';
import {
  TIPOS_DOCUMENTO, OTRO, NA, GRUPOS_DESTINATARIO, formatoControl, siguienteConsecutivo, etiquetaServicio,
  listaDestinatarios, formaVacia, validarDocumento, registroDocumento, formaDe, buscarPersona, revisoSugerido,
  DESTINATARIOS_BASE, type Documento2027, type FormaDocumento, type PersonaDoc,
} from '../utils/documentos2027';

// Documentos 2027: el control consecutivo de documentos de la GPyC. Todos ven
// la tabla; cualquiera pide su número con "Nuevo" y llena una ficha; sólo un
// superadmin corrige o anula. El número (AIFA/DO/GPyC/0001…) lo pone la base.

type DatosDocumento = ReturnType<typeof registroDocumento> & { estado?: 'Vigente' | 'Anulado' };

interface Props {
  documentos: Documento2027[];
  /** null mientras carga; false si falta la tabla (migración). */
  disponible: boolean | null;
  servicios: Record<string, any>[];
  personas: PersonaDoc[];
  /** Subdirecciones y gerencias que ya están en los servicios. */
  areas: string[];
  puedePedir: boolean;
  esSuperAdmin: boolean;
  /** Quien está usando el sistema, para llenar "Elaboró" de entrada. */
  yo: { nombre: string; noEmpleado: string; reviso: string };
  usuario: string;
  onCrear: (datos: DatosDocumento) => Promise<{ doc?: Documento2027; error?: string }>;
  onActualizar: (doc: Documento2027, datos: DatosDocumento) => Promise<string | null>;
}

const etiquetaCls = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5';
const campoCls = 'w-full px-3 py-2.5 text-sm border rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25 focus:border-[#0F4C3A]';

const fechaCorta = (iso: string) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : '—';
};

// ── Ficha ───────────────────────────────────────────────────────────────────

const FichaDocumento: React.FC<{
  doc: Documento2027 | null;
  siguiente: number;
  servicios: { id: number; etiqueta: string }[];
  destinatarios: Record<string, string[]>;
  personas: PersonaDoc[];
  yo: Props['yo'];
  esSuperAdmin: boolean;
  onCerrar: () => void;
  onCrear: Props['onCrear'];
  onActualizar: Props['onActualizar'];
}> = ({ doc, siguiente, servicios, destinatarios, personas, yo, esSuperAdmin, onCerrar, onCrear, onActualizar }) => {
  const todosLosDestinos = useMemo(() => Object.values(destinatarios).flat(), [destinatarios]);
  const inicial = useMemo<FormaDocumento>(
    () => (doc ? formaDe(doc, todosLosDestinos) : formaVacia({ elaboro: yo.nombre, noEmpleado: yo.noEmpleado, reviso: yo.reviso })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [f, setF] = useState<FormaDocumento>(inicial);
  const [anulado, setAnulado] = useState(doc?.estado === 'Anulado');
  const [errores, setErrores] = useState<Partial<Record<keyof FormaDocumento, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [creado, setCreado] = useState<Documento2027 | null>(null);
  const [copiado, setCopiado] = useState(false);
  // "Revisó" se llena solo con las siglas del jefe mientras nadie lo escriba a mano.
  const revisoAuto = useRef(!doc);

  const sucio = !creado && (JSON.stringify(f) !== JSON.stringify(inicial) || anulado !== (doc?.estado === 'Anulado'));
  const cerrar = () => {
    if (sucio && !guardando && !window.confirm('Tienes cambios sin guardar. ¿Salir de todos modos?')) return;
    onCerrar();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) cerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const poner = <K extends keyof FormaDocumento>(k: K, v: FormaDocumento[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setErrores((p) => { const { [k]: _, ...r } = p; return r; });
    setError(null);
  };

  // Elaboró ↔ No. de empleado ↔ Revisó, con la ficha del personal 2027.
  const alElegirPersona = (q: { nombre?: string; noEmpleado?: string }) => {
    const p = buscarPersona(personas, q);
    if (!p) return;
    setF((x) => ({
      ...x,
      elaboro: q.nombre !== undefined ? x.elaboro : p.nombre,
      noEmpleado: q.noEmpleado !== undefined ? x.noEmpleado : p.noEmpleado,
      reviso: revisoAuto.current ? revisoSugerido(p) || x.reviso : x.reviso,
    }));
  };

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validarDocumento(f);
    setErrores(errs);
    if (Object.keys(errs).length) { setError('Revisa los campos marcados.'); return; }
    const servicio = servicios.find((s) => String(s.id) === f.servicioId);
    const datos: DatosDocumento = registroDocumento(f, servicio?.etiqueta ?? null);
    setGuardando(true);
    setError(null);
    if (doc) {
      const err = await onActualizar(doc, { ...datos, estado: anulado ? 'Anulado' : 'Vigente' });
      setGuardando(false);
      if (err) { setError(err); return; }
      onCerrar();
      return;
    }
    const r = await onCrear(datos);
    setGuardando(false);
    if (r.error || !r.doc) { setError(r.error ?? 'No se pudo guardar.'); return; }
    setCreado(r.doc);
  };

  const copiar = async () => {
    if (!creado) return;
    try { await navigator.clipboard.writeText(creado.no_control); setCopiado(true); window.setTimeout(() => setCopiado(false), 2000); }
    catch { window.prompt('Copia el número de control:', creado.no_control); }
  };

  const err = (k: keyof FormaDocumento) => errores[k] && <p className="text-[11px] font-medium text-red-600 mt-1">{errores[k]}</p>;
  const borde = (k: keyof FormaDocumento) => (errores[k] ? 'border-red-300' : 'border-slate-200');

  return (
    <div className="fixed inset-0 z-[9997] flex items-center justify-center p-2 sm:p-4" style={{ backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={cerrar}>
      <form role="dialog" aria-modal="true" aria-label={doc ? 'Corregir documento' : 'Nuevo documento'} noValidate onSubmit={guardar} onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3 flex-shrink-0" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div className="min-w-0">
            <h3 className="text-base font-bold">{doc ? 'Corregir documento' : creado ? 'Número asignado' : 'Nuevo documento'}</h3>
            <p className="text-xs text-emerald-100/80 mt-0.5">
              {doc ? 'Sólo un superadmin puede corregir. El número de control no cambia.' : 'Llena los datos y guarda: el número de control se asigna solo.'}
            </p>
          </div>
          <button type="button" onClick={cerrar} aria-label="Cerrar" className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
        </div>

        {creado ? (
          <div className="flex-1 overflow-y-auto px-6 py-8 text-center space-y-4">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"><CheckCircle2 className="h-7 w-7" /></span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">No. Control Interno</p>
              <p className="mt-1 font-mono text-3xl font-black text-[#0F4C3A]">{creado.no_control}</p>
            </div>
            <p className="text-sm text-slate-600">{creado.tipo_documento} · {fechaCorta(creado.fecha_elaboracion)} · {creado.asunto}</p>
            <button type="button" onClick={copiar} className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold ${copiado ? 'bg-emerald-600 text-white' : 'bg-[#0F4C3A] text-white hover:bg-[#0d3f30]'}`}>
              {copiado ? <ClipboardCheck className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copiado ? '¡Copiado!' : 'Copiar número'}
            </button>
            <p className="text-[11px] text-slate-400">Ya aparece en la tabla para todos.</p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
              <Hash className="h-5 w-5 text-[#0F4C3A] flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">No. Control Interno</p>
                <p className="font-mono text-lg font-black text-[#0F4C3A]">{doc ? doc.no_control : formatoControl(siguiente)}</p>
              </div>
              {!doc && <span className="ml-auto text-[11px] text-slate-500 text-right">Se asigna al guardar<br />(si alguien guarda antes, toca el siguiente)</span>}
            </div>

            <div>
              <span className={etiquetaCls}>Tipo de documento</span>
              <div role="radiogroup" aria-label="Tipo de documento" className="flex flex-wrap gap-2">
                {[...TIPOS_DOCUMENTO, OTRO].map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={f.tipo === t} onClick={() => poner('tipo', t)}
                    className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${f.tipo === t ? 'border-[#0F4C3A] bg-emerald-50 text-[#0F4C3A] ring-2 ring-[#0F4C3A]/15' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                    {t === OTRO ? 'Otro…' : t}
                  </button>
                ))}
              </div>
              {err('tipo')}
              {f.tipo === OTRO && (
                <div className="mt-2">
                  <input aria-label="Otro tipo de documento" autoFocus value={f.tipoOtro} onChange={(e) => poner('tipoOtro', e.target.value)} placeholder="Ej. Circular" maxLength={80} className={`${campoCls} ${borde('tipoOtro')}`} />
                  {err('tipoOtro')}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-4">
              <div>
                <label htmlFor="d27-fecha" className={etiquetaCls}>Fecha de elaboración</label>
                <input id="d27-fecha" type="date" min="2027-01-01" max="2027-12-31" value={f.fecha} onChange={(e) => poner('fecha', e.target.value)} className={`${campoCls} ${borde('fecha')}`} />
                {err('fecha')}
              </div>
              <div>
                <label htmlFor="d27-asunto" className={etiquetaCls}>Asunto</label>
                <input id="d27-asunto" value={f.asunto} onChange={(e) => poner('asunto', e.target.value)} placeholder="Ej. Seguimiento de contrato" maxLength={500} className={`${campoCls} ${borde('asunto')}`} />
                {err('asunto')}
              </div>
            </div>

            <div>
              <label htmlFor="d27-servicio" className={etiquetaCls}>No. de servicio / adquisición</label>
              <select id="d27-servicio" value={f.servicioId} onChange={(e) => poner('servicioId', e.target.value)} className={`${campoCls} border-slate-200`}>
                <option value="">{NA} — no se relaciona con un servicio o adquisición</option>
                {servicios.map((s) => <option key={s.id} value={s.id}>{s.etiqueta}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="d27-dest" className={etiquetaCls}>Destinatario</label>
              <select id="d27-dest" value={f.destinatario} onChange={(e) => poner('destinatario', e.target.value)} className={`${campoCls} ${borde('destinatario')}`}>
                <option value="">— A quién va dirigido —</option>
                {GRUPOS_DESTINATARIO.filter((g) => destinatarios[g]?.length).map((g) => (
                  <optgroup key={g} label={g}>
                    {destinatarios[g].map((a) => <option key={a} value={a}>{a}</option>)}
                  </optgroup>
                ))}
                <option value={OTRO}>Otro…</option>
              </select>
              {err('destinatario')}
              {f.destinatario === OTRO && (
                <div className="mt-2">
                  <input aria-label="Otro destinatario" autoFocus value={f.destinatarioOtro} onChange={(e) => poner('destinatarioOtro', e.target.value)} placeholder="Nombre del área o persona" maxLength={200} className={`${campoCls} ${borde('destinatarioOtro')}`} />
                  {err('destinatarioOtro')}
                  <p className="text-[11px] text-slate-400 mt-1">Al guardarlo, queda en la lista para los siguientes documentos.</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_9rem_8rem] gap-4">
              <div>
                <label htmlFor="d27-elaboro" className={etiquetaCls}>Elaboró</label>
                <input id="d27-elaboro" list="d27-personas" value={f.elaboro}
                  onChange={(e) => { poner('elaboro', e.target.value); alElegirPersona({ nombre: e.target.value }); }}
                  placeholder="Nombre completo" maxLength={150} className={`${campoCls} ${borde('elaboro')}`} />
                <datalist id="d27-personas">{personas.map((p) => <option key={p.nombre} value={p.nombre}>{p.noEmpleado ? `No. ${p.noEmpleado}` : ''}</option>)}</datalist>
                {err('elaboro')}
              </div>
              <div>
                <label htmlFor="d27-empleado" className={etiquetaCls}>No. de empleado</label>
                <input id="d27-empleado" inputMode="numeric" value={f.noEmpleado}
                  onChange={(e) => { poner('noEmpleado', e.target.value); alElegirPersona({ noEmpleado: e.target.value }); }}
                  placeholder="1685" maxLength={8} className={`${campoCls} ${borde('noEmpleado')} tabular-nums`} />
                {err('noEmpleado')}
              </div>
              <div>
                <label htmlFor="d27-reviso" className={etiquetaCls}>Revisó</label>
                <input id="d27-reviso" value={f.reviso}
                  onChange={(e) => { revisoAuto.current = false; poner('reviso', e.target.value.toUpperCase()); }}
                  placeholder="DEMI" maxLength={10} className={`${campoCls} ${borde('reviso')} font-mono uppercase`} />
                {err('reviso') ?? <p className="text-[11px] text-slate-400 mt-1">Siglas del jefe inmediato</p>}
              </div>
            </div>
            <p className="flex items-start gap-1.5 text-[11px] text-slate-400 -mt-2">
              <Info className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
              Elige el nombre de la lista (personal 2027) o escribe el número de empleado: lo demás se llena solo, incluidas las siglas del jefe inmediato.
            </p>

            <div>
              <label htmlFor="d27-obs" className={etiquetaCls}>Observación</label>
              <textarea id="d27-obs" rows={2} value={f.observacion} onChange={(e) => poner('observacion', e.target.value)} placeholder="Algo que convenga saber de este documento (opcional)." className={`${campoCls} border-slate-200 resize-y`} />
            </div>

            {doc && esSuperAdmin && (
              <label className={`flex items-start gap-3 rounded-2xl border px-4 py-3 cursor-pointer ${anulado ? 'border-red-300 bg-red-50' : 'border-slate-200'}`}>
                <input type="checkbox" checked={anulado} onChange={(e) => setAnulado(e.target.checked)} className="mt-0.5 h-4 w-4 accent-red-600" />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800"><Ban className="h-4 w-4 text-red-600" /> Anular este documento</span>
                  <span className="block text-[11px] text-slate-500">Se queda en la tabla, tachado. El número de control no se vuelve a usar.</span>
                </span>
              </label>
            )}
          </div>
        )}

        <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 sm:px-6 py-3 flex flex-col-reverse sm:flex-row sm:items-center gap-2 sm:justify-end">
          {error && <p role="alert" className="sm:mr-auto flex items-start gap-1.5 text-sm font-medium text-red-600"><AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" /> {error}</p>}
          {creado ? (
            <button type="button" onClick={onCerrar} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30]">Listo</button>
          ) : (
            <>
              <button type="button" onClick={cerrar} className="px-3 py-2.5 text-sm font-semibold text-slate-500 hover:text-slate-700">Cancelar</button>
              <button type="submit" disabled={guardando} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30] disabled:opacity-60 shadow-md shadow-[#0F4C3A]/20">
                {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {guardando ? 'Guardando…' : doc ? 'Guardar corrección' : 'Agregar documento'}
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
};

// ── Pantalla ────────────────────────────────────────────────────────────────

const Documentos2027: React.FC<Props> = ({
  documentos, disponible, servicios, personas, areas, puedePedir, esSuperAdmin, yo, usuario, onCrear, onActualizar,
}) => {
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<Documento2027 | null>(null);
  const [tipo, setTipo] = useState<string>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [verAnulados, setVerAnulados] = useState(true);
  const [descargando, setDescargando] = useState(false);
  const [nuevoId, setNuevoId] = useState<number | null>(null);

  const listaServicios = useMemo(() => servicios
    .map((r) => ({ id: Number(r.ID), folio: String(r['No. GPYC'] ?? '').trim(), etiqueta: etiquetaServicio(r['No. GPYC'], r['Nombre del Servicio.']) }))
    .filter((s) => Number.isFinite(s.id))
    .sort((a, b) => (numeroFolio(a.folio) ?? Infinity) - (numeroFolio(b.folio) ?? Infinity) || a.id - b.id), [servicios]);
  const etiquetaPorId = useMemo(() => new Map(listaServicios.map((s) => [s.id, s.etiqueta])), [listaServicios]);

  const destinatarios = useMemo(
    () => listaDestinatarios(DESTINATARIOS_BASE, areas, documentos.map((d) => d.destinatario)),
    [areas, documentos],
  );

  const servicioDe = (d: Documento2027) => (d.servicio_id ? etiquetaPorId.get(d.servicio_id) ?? d.servicio_texto ?? NA : d.servicio_texto || NA);

  const ordenados = useMemo(() => [...documentos].sort((a, b) => a.consecutivo - b.consecutivo), [documentos]);
  const q = busqueda.trim().toLowerCase();
  const visibles = ordenados.filter((d) => {
    if (!verAnulados && d.estado === 'Anulado') return false;
    if (tipo !== 'todos') {
      const esConocido = (TIPOS_DOCUMENTO as readonly string[]).includes(d.tipo_documento);
      if (tipo === OTRO ? esConocido : d.tipo_documento !== tipo) return false;
    }
    return !q || [d.no_control, d.tipo_documento, d.asunto, servicioDe(d), d.destinatario, d.elaboro, d.no_empleado, d.reviso, d.observacion]
      .some((v) => String(v ?? '').toLowerCase().includes(q));
  });
  const cuenta = (t: string) => documentos.filter((d) => (t === 'todos' ? true : t === OTRO ? !(TIPOS_DOCUMENTO as readonly string[]).includes(d.tipo_documento) : d.tipo_documento === t)).length;

  useEffect(() => {
    if (!nuevoId) return;
    requestAnimationFrame(() => document.getElementById(`doc27-${nuevoId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    const t = window.setTimeout(() => setNuevoId(null), 6000);
    return () => window.clearTimeout(t);
  }, [nuevoId]);

  const descargar = async () => {
    setDescargando(true);
    try {
      const { generarExcelDocumentos } = await import('../utils/documentosExcel');
      const blob = await generarExcelDocumentos({
        anio: 2027, usuario,
        renglones: visibles.map((d) => ({
          consecutivo: d.consecutivo, control: d.no_control, tipo: d.tipo_documento, fecha: String(d.fecha_elaboracion).slice(0, 10),
          asunto: d.asunto, servicio: servicioDe(d), destinatario: d.destinatario, noEmpleado: d.no_empleado ?? '',
          elaboro: d.elaboro, reviso: d.reviso ?? '', observacion: d.observacion ?? '', anulado: d.estado === 'Anulado',
        })),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Documentos 2027 GPyC.xlsx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setDescargando(false);
    }
  };

  const columnas = ['No.', 'No. Control Interno', 'Tipo de Documento', 'Fecha de elaboración', 'Asunto', 'No. De Servicio/Adquisición', 'Destinatario', 'No. De empleado', 'Elaboró', 'Revisó', 'Observación'];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="hidden sm:flex h-12 w-12 rounded-2xl text-white items-center justify-center shadow-lg flex-shrink-0" style={{ background: 'linear-gradient(135deg, #0F4C3A, #1B3A5E)' }}>
            <FileStack className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Documentos 2027</h1>
            <p className="text-slate-500 text-sm mt-0.5 max-w-2xl">
              {documentos.length} documento{documentos.length !== 1 ? 's' : ''} · Control consecutivo de los documentos de la Gerencia de Proyectos y Concursos. Pide tu número con <b>Nuevo</b>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={descargar} disabled={descargando || !visibles.length}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40">
            {descargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Excel
          </button>
          {puedePedir && (
            <button type="button" onClick={() => setCreando(true)} disabled={!disponible}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F4C3A] text-white text-sm font-bold hover:bg-[#0d3f30] shadow-md shadow-[#0F4C3A]/20 disabled:opacity-40">
              <Plus className="h-4 w-4" /> Nuevo
            </button>
          )}
        </div>
      </div>

      {disponible === false && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <span>Todavía no se pueden registrar documentos: falta activar Documentos 2027 en la base de datos (migración 20261208000000).</span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Tipo de documento">
          {(['todos', ...TIPOS_DOCUMENTO, OTRO] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tipo === t} onClick={() => setTipo(t)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${tipo === t ? 'bg-[#0F4C3A] text-white border-[#0F4C3A]' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
              {t === 'todos' ? 'Todos' : t === OTRO ? 'Otros' : t}
              <span className={`tabular-nums ${tipo === t ? 'text-white/70' : 'text-slate-400'}`}>{cuenta(t)}</span>
            </button>
          ))}
          <label className="ml-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer select-none">
            <input type="checkbox" checked={verAnulados} onChange={(e) => setVerAnulados(e.target.checked)} className="accent-[#0F4C3A] h-3.5 w-3.5" /> Mostrar anulados
          </label>
        </div>
        <div className="relative lg:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar número, asunto, destinatario…" aria-label="Buscar documento" className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/25" />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1200px] text-sm">
            <thead>
              <tr className="bg-[#14532D] text-white">
                {columnas.map((c) => <th key={c} className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-center whitespace-nowrap">{c}</th>)}
                {esSuperAdmin && <th className="px-3 py-3 text-[11px] font-bold uppercase tracking-wide text-center"><span className="sr-only">Corregir</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibles.length === 0 ? (
                <tr><td colSpan={columnas.length + (esSuperAdmin ? 1 : 0)} className="px-4 py-12 text-center text-sm text-slate-400">
                  {documentos.length === 0 ? (puedePedir ? 'Todavía no hay documentos. Pide el primer número con Nuevo.' : 'Todavía no hay documentos.') : 'Nada coincide con la búsqueda.'}
                </td></tr>
              ) : visibles.map((d) => {
                const anulado = d.estado === 'Anulado';
                return (
                  <tr key={d.id} id={`doc27-${d.id}`} className={`${d.id === nuevoId ? 'bg-emerald-50' : 'hover:bg-slate-50/70'} ${anulado ? 'text-slate-400' : 'text-slate-700'}`}>
                    <td className="px-3 py-2.5 text-center tabular-nums">{d.consecutivo}</td>
                    <td className={`px-3 py-2.5 text-center font-mono font-semibold whitespace-nowrap ${anulado ? 'line-through' : 'text-[#0F4C3A]'}`}>{d.no_control}</td>
                    <td className="px-3 py-2.5 text-center">{d.tipo_documento}</td>
                    <td className="px-3 py-2.5 text-center tabular-nums whitespace-nowrap">{fechaCorta(d.fecha_elaboracion)}</td>
                    <td className={`px-3 py-2.5 ${anulado ? 'line-through' : ''}`}>{d.asunto}</td>
                    <td className="px-3 py-2.5 text-[13px]">{servicioDe(d)}</td>
                    <td className="px-3 py-2.5 text-center">{d.destinatario}</td>
                    <td className="px-3 py-2.5 text-center tabular-nums">{d.no_empleado || '—'}</td>
                    <td className="px-3 py-2.5 text-center">{d.elaboro}</td>
                    <td className="px-3 py-2.5 text-center font-mono">{d.reviso || '—'}</td>
                    <td className="px-3 py-2.5 text-[13px]">
                      {anulado && <span className="mr-1.5 inline-flex rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">Anulado</span>}
                      {d.observacion || (anulado ? '' : '—')}
                    </td>
                    {esSuperAdmin && (
                      <td className="px-2 py-2.5 text-center">
                        <button type="button" onClick={() => setEditando(d)} aria-label={`Corregir ${d.no_control}`} title="Corregir o anular (sólo superadmin)"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#0F4C3A] hover:bg-emerald-50"><Pencil className="h-4 w-4" /></button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-slate-400">
        <Lock className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
        Todos ven la tabla. Cualquiera pide número con Nuevo; sólo un superadmin puede corregir o anular un documento. Un número de control nunca se vuelve a usar.
      </p>

      {(creando || editando) && (
        <FichaDocumento
          doc={editando}
          siguiente={siguienteConsecutivo(documentos)}
          servicios={listaServicios}
          destinatarios={destinatarios}
          personas={personas}
          yo={yo}
          esSuperAdmin={esSuperAdmin}
          onCerrar={() => { setCreando(false); setEditando(null); }}
          onCrear={async (datos) => {
            const r = await onCrear(datos);
            if (r.doc) setNuevoId(r.doc.id);
            return r;
          }}
          onActualizar={onActualizar}
        />
      )}
    </div>
  );
};

export default Documentos2027;
