import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, Plus, Trash2, X } from 'lucide-react';
import {
  PALETA_ESTATUS, MAX_NOMBRE_ESTATUS, limpiarNombreEstatus, validarNombreEstatus, buscarEstatusExistente,
  colorSugeridoEstatus, type EstatusExtra,
} from '../utils/estatusOpciones';

// Lista para elegir una opción: las fijas, luego las que agregó el equipo y,
// al final, "Agregar otra opción": se escribe el nombre, se escoge un color y
// queda elegida y disponible para todos. La usan el estatus de los servicios
// (Dashboard) y la situación de la clave de cartera (P.P.I.).

interface Props {
  value: string;
  onChange: (nextValue: string) => void;
  /** Las opciones que siempre están, y su color en la lista. */
  fijas: readonly string[];
  colores: Readonly<Record<string, string>>;
  textos: {
    /** Nombre del campo ("Estatus"). */
    campo: string;
    lista: string;
    /** Encabezado de las opciones fijas. */
    fijas: string;
    /** El renglón que la deja vacía. */
    quitar: string;
    ejemplo: string;
    /** Por qué no se puede quitar una opción que usan `n`. */
    enUso: (n: number) => string;
  };
  /** Cómo se ve la opción elegida; `color` sólo viene en las agregadas. */
  pastilla: (nombre: string, color?: string) => React.ReactNode;
  /** Mensaje si el nombre nuevo no sirve; null si está bien. */
  validar?: (nombre: string) => string | null;
  /** Tamaño y esquinas del botón (por omisión, el chico de las tablas). */
  claseBoton?: string;
  /** Opciones que agregó el equipo. */
  extras?: readonly EstatusExtra[];
  /** Cuántos usan cada opción, para no dejar quitar una en uso. */
  usos?: Readonly<Record<string, number>>;
  /** Sin esto no se ofrece "Agregar otra opción". */
  onAgregar?: (nombre: string, color: string) => Promise<{ nombre: string } | { error: string }>;
  /** Sin esto no se ofrece quitar opciones (sólo administradores). */
  onQuitar?: (extra: EstatusExtra) => Promise<string | null>;
}

const SelectorOpciones: React.FC<Props> = ({
  value, onChange, fijas, colores, textos, pastilla, validar = validarNombreEstatus, claseBoton, extras = [], usos = {}, onAgregar, onQuitar,
}) => {
  const [abierto, setAbierto] = useState(false);
  const [agregando, setAgregando] = useState(false);
  const [nombre, setNombre] = useState('');
  const [color, setColor] = useState<string>(PALETA_ESTATUS[0]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [quitando, setQuitando] = useState<number | null>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const botonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const actual = String(value ?? '').trim();
  const extraActual = extras.find((e) => e.nombre === actual) ?? null;
  const existente = agregando ? buscarEstatusExistente(nombre, fijas, extras) : null;

  const cerrar = useCallback(() => {
    setAbierto(false);
    setAgregando(false);
    setNombre('');
    setError(null);
  }, []);

  // Fijo a la ventana: la tabla tiene su propio scroll y recortaría el panel.
  // Si abajo no cabe, se abre hacia arriba.
  const colocar = useCallback(() => {
    const b = botonRef.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const ancho = Math.min(300, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
    const abajo = window.innerHeight - r.bottom - 8;
    const arriba = r.top - 8;
    if (abajo < 360 && arriba > abajo) {
      setPos({ position: 'fixed', left, width: ancho, bottom: window.innerHeight - r.top + 6, maxHeight: Math.max(200, arriba - 8) });
    } else {
      setPos({ position: 'fixed', left, width: ancho, top: r.bottom + 6, maxHeight: Math.max(200, abajo - 8) });
    }
  }, []);

  useEffect(() => {
    if (!abierto) return;
    colocar();
    // Si el servicio ya tiene una opción agregada, queda abajo: se muestra de entrada.
    requestAnimationFrame(() => panelRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || botonRef.current?.contains(t)) return;
      cerrar();
    };
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    window.addEventListener('resize', colocar);
    window.addEventListener('scroll', colocar, true);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('resize', colocar);
      window.removeEventListener('scroll', colocar, true);
    };
  }, [abierto, colocar, cerrar]);

  const elegir = (v: string) => {
    if (v !== actual) onChange(v);
    cerrar();
  };

  const abrirFormulario = () => {
    setAgregando(true);
    setNombre('');
    setError(null);
    setColor(colorSugeridoEstatus(extras));
  };

  const agregar = async () => {
    if (!onAgregar || guardando) return;
    if (existente) { elegir(existente); return; }
    const limpio = limpiarNombreEstatus(nombre);
    const invalido = validar(limpio);
    if (invalido) { setError(invalido); return; }
    setGuardando(true);
    setError(null);
    const r = await onAgregar(limpio, color);
    setGuardando(false);
    if ('error' in r) { setError(r.error); return; }
    elegir(r.nombre);
  };

  const quitar = async (e: EstatusExtra) => {
    if (!onQuitar || quitando !== null) return;
    if (!window.confirm(`¿Quitar la opción "${e.nombre}"?\n\nYa no aparecerá en la lista para nadie.`)) return;
    setQuitando(e.id);
    const err = await onQuitar(e);
    setQuitando(null);
    if (err) window.alert(err);
  };

  const fila = (label: string, dot: string, activa: boolean) => (
    <>
      <span className="h-2.5 w-2.5 rounded-full flex-shrink-0 ring-1 ring-black/10" style={{ backgroundColor: dot }} />
      <span className={`flex-1 min-w-0 text-[12px] leading-snug ${activa ? 'font-bold text-[#0F4C3A]' : 'text-slate-700'}`}>{label}</span>
      {activa && <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-[#0F4C3A]" />}
    </>
  );

  return (
    <div className="w-full min-w-[200px]" onClick={(e) => e.stopPropagation()}>
      <button
        ref={botonRef}
        type="button"
        aria-label={textos.campo}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        className={`w-full flex items-center justify-center gap-1 border bg-white text-left ${claseBoton ?? 'rounded-md px-1.5 py-1'} transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/40 ${abierto ? 'border-[#0F4C3A]' : 'border-slate-300 hover:border-slate-400'}`}
      >
        <span className="flex-1 min-w-0 flex justify-center">
          {actual ? pastilla(actual, extraActual?.color) : <span className="text-xs text-slate-500">— Seleccionar —</span>}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 flex-shrink-0 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && createPortal(
        <div
          ref={panelRef}
          role="listbox"
          aria-label={textos.lista}
          className="z-[10050] flex flex-col rounded-xl border border-slate-200 bg-white text-left shadow-2xl overflow-hidden"
          style={pos}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-1.5">
            <p className="px-2 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{textos.fijas}</p>
            {fijas.map((opt) => (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={opt === actual}
                onClick={() => elegir(opt)}
                className={`w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${opt === actual ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
              >
                {fila(opt, colores[opt] ?? '#94A3B8', opt === actual)}
              </button>
            ))}

            {extras.length > 0 && (
              <>
                <p className="px-2 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Agregadas por el equipo</p>
                {extras.map((e) => {
                  const enUso = usos[e.nombre] ?? 0;
                  return (
                    <div key={e.id} className={`group flex items-center rounded-lg transition-colors ${e.nombre === actual ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={e.nombre === actual}
                        onClick={() => elegir(e.nombre)}
                        className="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 text-left"
                      >
                        {fila(e.nombre, e.color, e.nombre === actual)}
                      </button>
                      {onQuitar && (
                        <button
                          type="button"
                          onClick={() => quitar(e)}
                          disabled={enUso > 0 || quitando !== null}
                          aria-label={`Quitar la opción ${e.nombre}`}
                          title={enUso > 0
                            ? textos.enUso(enUso)
                            : 'Quitar esta opción de la lista'}
                          className="mr-1 p-1.5 rounded-md text-slate-300 hover:text-red-600 hover:bg-red-50 disabled:hover:bg-transparent disabled:hover:text-slate-300 disabled:cursor-not-allowed opacity-60 group-hover:opacity-100 focus:opacity-100"
                        >
                          {quitando === e.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {actual && (
              <button
                type="button"
                onClick={() => elegir('')}
                className="w-full mt-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-slate-500 hover:bg-slate-50"
              >
                <X className="h-3 w-3 flex-shrink-0" />
                {textos.quitar}
              </button>
            )}
          </div>

          {onAgregar && (
            <div className="border-t border-slate-100 bg-slate-50/70 p-2">
              {!agregando ? (
                <button
                  type="button"
                  onClick={abrirFormulario}
                  className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#0F4C3A]/40 bg-white px-2 py-2 text-[12px] font-bold text-[#0F4C3A] hover:bg-emerald-50 hover:border-[#0F4C3A] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar otra opción
                </button>
              ) : (
                <form
                  // Sin stopPropagation el envío sube por React hasta la ficha que
                  // contiene al selector, y la guardaría y cerraría completa.
                  onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void agregar(); }}
                  className="space-y-2"
                >
                  <input
                    autoFocus
                    value={nombre}
                    maxLength={MAX_NOMBRE_ESTATUS}
                    onChange={(e) => { setNombre(e.target.value); setError(null); }}
                    placeholder={textos.ejemplo}
                    aria-label="Nombre de la nueva opción"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-[#0F4C3A] focus:outline-none focus:ring-2 focus:ring-[#0F4C3A]/20"
                  />
                  {!existente && (
                    <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Color">
                      {PALETA_ESTATUS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          role="radio"
                          aria-checked={color === c}
                          aria-label={`Color ${c}`}
                          onClick={() => setColor(c)}
                          className={`h-5 w-5 rounded-full transition-transform ${color === c ? 'ring-2 ring-offset-1 ring-slate-700 scale-110' : 'hover:scale-110'}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  )}
                  {existente && (
                    <p className="text-[11px] text-slate-600">Ya existe <strong>{existente}</strong>: se elegirá esa.</p>
                  )}
                  {error && (
                    <p role="alert" className="flex items-start gap-1 text-[11px] font-medium text-red-600">
                      <AlertCircle className="h-3.5 w-3.5 flex-shrink-0 mt-px" />
                      {error}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setAgregando(false); setError(null); }}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardando || !limpiarNombreEstatus(nombre)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F4C3A] text-white text-[11px] font-bold hover:bg-[#0d3f30] disabled:opacity-50"
                    >
                      {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                      {existente ? 'Elegir' : 'Agregar y elegir'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};

export default SelectorOpciones;
