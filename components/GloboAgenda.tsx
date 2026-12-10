import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Building2, CalendarDays, ClipboardCheck, Flag, FolderOpen, Gavel, MapPin, Megaphone, MessagesSquare,
  PenLine, Search, Timer, UserRound, type LucideIcon,
} from 'lucide-react';

/** Lo que la barra de agenda sabe de cada evento (viene en `resource`). */
export interface EventoAgenda {
  title: string;
  start: Date;
  resource?: {
    color?: string;
    type?: string;
    serviceName?: string;
    gerencia?: string;
    responsable?: string;
    estatus?: string;
    colorEstatus?: string;
    folio?: string;
  };
}

const COLOR_BASE = '#3B82F6';

const ICONOS: [RegExp, LucideIcon][] = [
  [/diferimiento/, Timer],
  [/fallo/, Gavel],
  [/convocatoria|publicaci/, Megaphone],
  [/visita/, MapPin],
  [/junta/, MessagesSquare],
  [/apertura/, FolderOpen],
  [/firma|formalizaci/, PenLine],
  [/inicio|t[eé]rmino|vigencia/, Flag],
  [/validaci|evaluaci/, ClipboardCheck],
  [/mercado/, Search],
];
const iconoDe = (tipo?: string): LucideIcon => {
  const t = (tipo ?? '').toLowerCase();
  return ICONOS.find(([patron]) => patron.test(t))?.[1] ?? CalendarDays;
};

const MARGEN = 12;
const SEPARACION = 10;

/**
 * Globo que aparece debajo de su botón al pasar el cursor o al llegar con el
 * teclado. Va en un portal para que la barra no lo recorte, no se sale de la
 * pantalla y la flecha siempre apunta al botón. En pantallas táctiles no se
 * abre: ahí el toque hace lo suyo.
 */
export const Globo: React.FC<{
  contenido: React.ReactNode;
  oscuro?: boolean;
  children: React.ReactElement<{ 'aria-describedby'?: string }>;
}> = ({ contenido, oscuro = false, children }) => {
  const id = useId();
  const ancla = useRef<HTMLSpanElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const espera = useRef<number | undefined>(undefined);
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; flecha: number } | null>(null);

  const cerrar = useCallback(() => {
    window.clearTimeout(espera.current);
    setAbierto(false);
    setPos(null);
  }, []);
  const abrir = (demora: number) => {
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => setAbierto(true), demora);
  };
  useEffect(() => () => window.clearTimeout(espera.current), []);

  useLayoutEffect(() => {
    if (!abierto || !ancla.current || !caja.current) return;
    const r = ancla.current.getBoundingClientRect();
    const ancho = caja.current.offsetWidth;
    const centro = r.left + r.width / 2;
    const left = Math.max(MARGEN, Math.min(centro - ancho / 2, window.innerWidth - ancho - MARGEN));
    setPos({ left, top: r.bottom + SEPARACION, flecha: Math.max(18, Math.min(centro - left, ancho - 18)) });
  }, [abierto, contenido]);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    window.addEventListener('resize', cerrar);
    return () => {
      window.removeEventListener('keydown', tecla);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto, cerrar]);

  return (
    <span
      ref={ancla}
      className="inline-flex min-w-0"
      onPointerEnter={(e) => { if (e.pointerType !== 'touch') abrir(90); }}
      onPointerLeave={cerrar}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) abrir(0); }}
      onBlur={cerrar}
      onClick={cerrar}
    >
      {React.cloneElement(children, { 'aria-describedby': abierto ? id : undefined })}
      {abierto && createPortal(
        <div
          ref={caja}
          id={id}
          role="tooltip"
          className="pointer-events-none fixed z-[9999]"
          style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, maxWidth: `calc(100vw - ${MARGEN * 2}px)`, visibility: pos ? 'visible' : 'hidden' }}
        >
          <div className={pos ? 'globo-entrada' : undefined} style={{ transformOrigin: `${pos?.flecha ?? 0}px top` }}>
            <span
              aria-hidden
              className={`absolute -top-[5px] h-3 w-3 rotate-45 rounded-tl-[3px] ${oscuro ? 'bg-[#0D2B1E]' : 'border-l border-t border-slate-200 bg-white'}`}
              style={{ left: (pos?.flecha ?? 0) - 6 }}
            />
            {contenido}
          </div>
        </div>,
        document.body,
      )}
    </span>
  );
};

/** Texto corto para botones que sólo tienen ícono. */
export const GloboTexto: React.FC<{ titulo: string; detalle?: string }> = ({ titulo, detalle }) => (
  <div className="relative rounded-xl bg-[#0D2B1E] px-3.5 py-2.5 shadow-[0_12px_32px_-8px_rgba(13,43,30,0.55)]">
    <p className="text-xs font-bold leading-tight text-white">{titulo}</p>
    {detalle && <p className="mt-1 text-[11px] leading-tight text-emerald-100/75">{detalle}</p>}
  </div>
);

const TARJETA = 'relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_45px_-12px_rgba(15,23,42,0.28)]';

const Dato: React.FC<{ icono: LucideIcon; etiqueta: string; children: React.ReactNode }> = ({ icono: Icono, etiqueta, children }) => (
  <div className="flex items-start gap-2.5">
    <Icono className="mt-px h-3.5 w-3.5 flex-shrink-0 text-slate-400" />
    <dt className="w-[76px] flex-shrink-0 text-[11px] leading-snug text-slate-500">{etiqueta}</dt>
    <dd className="min-w-0 flex-1 text-[11px] font-semibold leading-snug text-slate-700">{children}</dd>
  </div>
);

/** Un evento: qué es, cuándo, de qué servicio y quién lo lleva. */
export const TarjetaEvento: React.FC<{ evento: EventoAgenda; dia: string }> = ({ evento, dia }) => {
  const r = evento.resource ?? {};
  const color = r.color ?? COLOR_BASE;
  const Icono = iconoDe(r.type);
  return (
    <div className={`${TARJETA} w-80 max-w-full`}>
      <div className="flex items-center gap-3 px-4 py-3" style={{ background: `linear-gradient(135deg, ${color}26, ${color}0D)` }}>
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl text-white shadow-sm" style={{ backgroundColor: color }}>
          <Icono className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-extrabold leading-tight text-slate-900">{r.type ?? evento.title}</p>
          <p className="mt-0.5 text-[11px] leading-tight text-slate-600">
            <span className="font-bold">{dia}</span> · {format(evento.start, "EEEE d 'de' MMMM", { locale: es })}
          </p>
        </div>
      </div>
      <div className="px-4 pb-3.5 pt-3">
        {r.folio && <p className="mb-1 text-[10px] font-bold tracking-wide text-[#8A6A3F]">{r.folio}</p>}
        <p className="line-clamp-5 text-[13px] font-semibold leading-snug text-slate-800">{r.serviceName ?? evento.title}</p>
        {(r.estatus || r.gerencia || r.responsable) && (
          <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
            {r.estatus && (
              <Dato icono={ClipboardCheck} etiqueta="Estatus">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ backgroundColor: r.colorEstatus ?? '#94A3B8' }} />
                  {r.estatus}
                </span>
              </Dato>
            )}
            {r.responsable && <Dato icono={UserRound} etiqueta="Responsable">{r.responsable}</Dato>}
            {r.gerencia && <Dato icono={Building2} etiqueta="Gerencia">{r.gerencia}</Dato>}
          </dl>
        )}
      </div>
    </div>
  );
};

const MAX_LISTA = 6;

/** Los que no cupieron en la barra («+N más»). */
export const ListaEventos: React.FC<{ eventos: EventoAgenda[]; dia: string }> = ({ eventos, dia }) => (
  <div className={`${TARJETA} w-80 max-w-full`}>
    <p className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-slate-800">
      {eventos.length === 1 ? 'Un evento más' : `${eventos.length} eventos más`} · {dia}
    </p>
    <ul className="space-y-2.5 px-4 py-3">
      {eventos.slice(0, MAX_LISTA).map((ev, i) => {
        const color = ev.resource?.color ?? COLOR_BASE;
        const Icono = iconoDe(ev.resource?.type);
        return (
          <li key={i} className="flex items-start gap-2.5">
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg text-white" style={{ backgroundColor: color }}>
              <Icono className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold leading-tight text-slate-900">{ev.resource?.type ?? ev.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-600">{ev.resource?.serviceName}</p>
            </div>
          </li>
        );
      })}
    </ul>
    {eventos.length > MAX_LISTA && (
      <p className="border-t border-slate-100 px-4 py-2 text-[11px] font-semibold text-slate-500">
        y {eventos.length - MAX_LISTA} más en el calendario
      </p>
    )}
  </div>
);
