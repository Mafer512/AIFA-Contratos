import React from 'react';
import { Eye, EyeOff, LayoutGrid } from 'lucide-react';
import { GRUPOS_VISTAS, TODAS_LAS_VISTAS, normalizarModulos, resumenModulos } from '../utils/vistas';

// Qué vistas ve una persona. Se usa al dar de
// alta y en la fila de cada usuario (Accesos → Usuarios). No guarda nada: el
// que lo usa decide cuándo.

export interface Permisos {
  /** null = todas las vistas. */
  modulos: string[] | null;
  /** Del módulo de Auditoría, ya retirado: se conserva tal como estaba. */
  areaAuditoria: boolean;
}

interface Props {
  valor: Permisos;
  onCambio: (p: Permisos) => void;
  deshabilitado?: boolean;
}

const Casilla: React.FC<{ marcada: boolean; parcial?: boolean; className?: string }> = ({ marcada, parcial, className = '' }) => (
  <span aria-hidden="true" className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border transition-colors ${
    marcada || parcial ? 'border-[#0F4C3A] bg-[#0F4C3A]' : 'border-slate-300 bg-white'} ${className}`}>
    {marcada ? (
      <svg viewBox="0 0 12 12" className="h-3 w-3 text-white"><path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    ) : parcial ? <span className="h-0.5 w-2 rounded bg-white" /> : null}
  </span>
);

const SelectorPermisos: React.FC<Props> = ({ valor, onCambio, deshabilitado }) => {
  const elegidas = new Set(valor.modulos ?? TODAS_LAS_VISTAS);
  const poner = (ids: string[], si: boolean) => {
    const n = new Set(elegidas);
    ids.forEach((id) => (si ? n.add(id) : n.delete(id)));
    onCambio({ ...valor, modulos: normalizarModulos([...n]) });
  };

  const presets: { id: string; etiqueta: string; icono: React.ElementType; aplicar: () => void; activo: boolean }[] = [
    { id: 'todas', etiqueta: 'Todas', icono: LayoutGrid, activo: valor.modulos === null, aplicar: () => onCambio({ ...valor, modulos: null }) },
    { id: 'ninguna', etiqueta: 'Ninguna', icono: EyeOff, activo: valor.modulos?.length === 0, aplicar: () => onCambio({ ...valor, modulos: [] }) },
  ];

  return (
    <fieldset disabled={deshabilitado} className="space-y-3 disabled:opacity-60">
      {/* Atajos */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Vistas</span>
        {presets.map((p) => (
          <button key={p.id} type="button" onClick={p.aplicar}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              p.activo ? 'border-[#0F4C3A] bg-[#0F4C3A] text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
            <p.icono className="h-3.5 w-3.5" /> {p.etiqueta}
          </button>
        ))}
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Eye className="h-3.5 w-3.5" /> {resumenModulos(valor.modulos)}
        </span>
      </div>

      {/* Vistas por grupo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {GRUPOS_VISTAS.map((g) => {
          const ids = g.vistas.map((v) => v.id);
          const n = ids.filter((id) => elegidas.has(id)).length;
          const todas = n === ids.length;
          return (
            <div key={g.id} className={`rounded-2xl border p-3 transition-colors ${n ? 'border-[#0F4C3A]/25 bg-emerald-50/30' : 'border-slate-200 bg-white'}`}>
              <button type="button" onClick={() => poner(ids, !todas)} aria-pressed={todas}
                className="w-full flex items-center gap-2.5 text-left">
                <Casilla marcada={todas} parcial={n > 0 && !todas} />
                <span className="flex-1 min-w-0">
                  <span className="text-sm font-bold text-slate-800">{g.etiqueta}</span>
                  <span className="ml-1.5 text-[11px] text-slate-400">{g.detalle}</span>
                </span>
                {ids.length > 1 && <span className="text-[11px] font-semibold tabular-nums text-slate-400">{n}/{ids.length}</span>}
              </button>
              {ids.length > 1 && (
                <div className="mt-2 ml-1.5 pl-4 border-l border-slate-200 space-y-0.5">
                  {g.vistas.map((v) => {
                    const si = elegidas.has(v.id);
                    return (
                      <button key={v.id} type="button" role="checkbox" aria-checked={si} onClick={() => poner([v.id], !si)}
                        className="w-full flex items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white">
                        <Casilla marcada={si} />
                        <span className={`text-xs ${si ? 'font-semibold text-slate-700' : 'text-slate-500'}`}>{v.etiqueta}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {valor.modulos?.length === 0 && (
        <p className="text-[11px] text-slate-500">Sin vistas, la persona entra y ve un aviso de que aún no tiene módulos asignados.</p>
      )}
    </fieldset>
  );
};

export default SelectorPermisos;
