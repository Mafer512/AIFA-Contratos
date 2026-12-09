import React, { useEffect, useRef, useState } from 'react';
import {
  X, HelpCircle, ListOrdered, TableProperties, Milestone, BellRing, CheckCircle2, ExternalLink, Lightbulb, Lock, MapPin,
} from 'lucide-react';
import { GUIAS, type AnioGuia, type AvisoGuia } from '../utils/guiaMisServicios';

// Ayuda de "Mis servicios": cómo se llena en 2026 y en 2027. Se abre con el
// botón Ayuda de la pantalla (en el año que se está viendo) y desde las
// ventanas de captura, directo en "Qué va en cada dato". El contenido vive en
// utils/guiaMisServicios.ts.

export type TemaGuia = 'pasos' | 'datos' | 'fases' | 'avisos';

const TEMAS: { id: TemaGuia; etiqueta: string; icono: React.ElementType }[] = [
  { id: 'pasos', etiqueta: 'Paso a paso', icono: ListOrdered },
  { id: 'datos', etiqueta: 'Qué va en cada dato', icono: TableProperties },
  { id: 'fases', etiqueta: 'Las 9 fases', icono: Milestone },
  { id: 'avisos', etiqueta: 'Avisos y dudas', icono: BellRing },
];

/** Texto con **negritas**. */
const Texto: React.FC<{ children: string }> = ({ children }) => (
  <>
    {children.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**')
      ? <b key={i} className="font-bold text-slate-800">{p.slice(2, -2)}</b>
      : <React.Fragment key={i}>{p}</React.Fragment>))}
  </>
);

const Lista: React.FC<{ titulo: string; items: AvisoGuia[] }> = ({ titulo, items }) => (
  <section>
    <h4 className="text-sm font-bold text-slate-800 mb-2">{titulo}</h4>
    <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
      {items.map((a) => (
        <div key={a.aviso} className="grid gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[13rem_1fr]">
          <dt className="text-[13px] font-bold text-slate-800">{a.aviso}</dt>
          <dd className="text-[13px] leading-relaxed text-slate-600"><Texto>{a.hacer}</Texto></dd>
        </div>
      ))}
    </dl>
  </section>
);

interface Props {
  anioInicial: AnioGuia;
  /** Los años que la persona puede abrir. */
  anios: readonly AnioGuia[];
  temaInicial?: TemaGuia;
  puedeCapturar: boolean;
  /** Botón para ir a donde se llena lo demás (Estatus servicios o Pagos 2027). */
  destino?: (anio: AnioGuia) => { etiqueta: string; ir: () => void } | undefined;
  onCerrar: () => void;
}

const GuiaMisServicios: React.FC<Props> = ({ anioInicial, anios, temaInicial = 'pasos', puedeCapturar, destino, onCerrar }) => {
  const [anio, setAnio] = useState<AnioGuia>(anioInicial);
  const [tema, setTema] = useState<TemaGuia>(temaInicial);
  const cuerpo = useRef<HTMLDivElement | null>(null);
  const caja = useRef<HTMLDivElement | null>(null);
  const guia = GUIAS[anio];
  const salida = destino?.(anio);

  useEffect(() => { cuerpo.current?.scrollTo({ top: 0 }); }, [anio, tema]);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    caja.current?.focus({ preventScroll: true });
    return () => antes?.focus?.({ preventScroll: true });
  }, []);

  // En captura y sin dejarlo pasar: si la guía está encima de una ficha a
  // medio llenar, Escape cierra sólo la guía.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onCerrar();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onCerrar]);

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center p-2 sm:p-4" style={{ margin: 0, backgroundColor: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(3px)' }} onClick={onCerrar}>
      <div
        ref={caja}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Ayuda: cómo se llena Mis servicios"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl h-[92vh] sm:h-[min(760px,90vh)] flex flex-col overflow-hidden focus:outline-none"
      >
        <div className="flex-shrink-0 text-white" style={{ background: 'linear-gradient(120deg, #0F4C3A, #1B3A5E)' }}>
          <div className="px-5 sm:px-6 pt-4 pb-3 flex items-start justify-between gap-3">
            <h3 className="flex items-center gap-2 text-base font-bold leading-snug"><HelpCircle className="h-5 w-5 flex-shrink-0 text-[#E2C799]" /> ¿Cómo se llena Mis servicios?</h3>
            <button type="button" onClick={onCerrar} aria-label="Cerrar la ayuda" className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="px-5 sm:px-6 pb-4 flex flex-col sm:flex-row sm:items-center gap-3">
            {anios.length > 1 && (
              <div role="tablist" aria-label="Año" className="flex flex-shrink-0 self-start gap-1 rounded-xl bg-white/10 p-1">
                {anios.map((a) => (
                  <button key={a} type="button" role="tab" aria-selected={anio === a} onClick={() => setAnio(a)}
                    className={`rounded-lg px-5 py-1.5 text-sm font-bold tabular-nums transition-colors ${anio === a ? 'bg-white text-[#0F4C3A]' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}>
                    {a}
                  </button>
                ))}
              </div>
            )}
            <p className="text-[13px] leading-relaxed text-emerald-50/90 [&_b]:text-white"><Texto>{guia.resumen}</Texto></p>
          </div>
        </div>

        <div role="tablist" aria-label="Temas de ayuda" className="flex-shrink-0 flex gap-1 overflow-x-auto border-b border-slate-200 px-3 sm:px-5">
          {TEMAS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tema === t.id} onClick={() => setTema(t.id)}
              className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-[13px] font-bold transition-colors ${tema === t.id ? 'border-[#0F4C3A] text-[#0F4C3A]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
              <t.icono className="h-4 w-4" /> {t.etiqueta}
            </button>
          ))}
        </div>

        <div ref={cuerpo} className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {!puedeCapturar && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-800">
              <Lock className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>Tu perfil sólo puede <b>consultar</b>, así que no verás los botones para llenar. Si te toca capturar, pide permiso de Operador a un administrador.</span>
            </p>
          )}

          {tema === 'pasos' && (
            <ol className="space-y-5">
              {guia.pasos.map((p, i) => (
                <li key={p.titulo} className="flex gap-3.5">
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#0F4C3A] text-sm font-black text-white">{i + 1}</span>
                  <div className="min-w-0 pt-1">
                    <p className="text-sm font-bold text-slate-800">{p.titulo}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600"><Texto>{p.texto}</Texto></p>
                    {p.tip && (
                      <p className="mt-1.5 flex items-start gap-1.5 text-[12px] leading-relaxed text-amber-800">
                        <Lightbulb className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-500" /> <span><Texto>{p.tip}</Texto></span>
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {tema === 'datos' && guia.grupos.map((g) => (
            <section key={g.titulo}>
              <h4 className="text-sm font-bold text-slate-800">{g.titulo}</h4>
              <p className="mb-2 mt-0.5 flex items-start gap-1.5 text-[12px] text-slate-500"><MapPin className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-[#B38E5D]" /> <span><Texto>{g.donde}</Texto></span></p>
              <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {g.datos.map((d) => (
                  <div key={d.dato} className="grid gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[13rem_1fr]">
                    <dt className="text-[13px] font-bold text-slate-800">
                      {d.dato}
                      {d.obligatorio && <span className="ml-1.5 inline-block rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">Obligatorio</span>}
                    </dt>
                    <dd className="min-w-0 text-[13px] leading-relaxed text-slate-600">
                      <Texto>{d.como}</Texto>
                      {d.ejemplo && <span className="mt-1 block break-words text-[12px] text-slate-500">Ejemplo: <span className="font-mono text-slate-700">{d.ejemplo}</span></span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}

          {tema === 'fases' && (
            <>
              <p className="text-[13px] leading-relaxed text-slate-600">
                Cada fase tiene una fecha de inicio y una de término. <b>No las escribas una por una:</b> al pulsar el botón de la tarjeta se llenan solas el término de esa fase y el inicio de la siguiente.
              </p>
              <ol className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                {guia.fases.map((f, i) => (
                  <li key={f.nombre} className="flex gap-3 px-4 py-3">
                    <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-[13px] font-black text-[#0F4C3A]">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-[13px] font-bold text-slate-800">{f.nombre}</p>
                        <span className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500">{f.area === 'DO' ? 'D.O.' : 'D.A.'}</span>
                      </div>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-slate-500">Empieza: {f.empieza} · Termina: {f.termina}</p>
                      <p className="mt-0.5 text-[12px] text-slate-600">Al terminar, pulsa <b className="text-[#0F4C3A]">{f.boton}</b></p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="text-[12px] text-slate-500">D.O.: Dirección de Operación. D.A.: Dirección de Administración.</p>
            </>
          )}

          {tema === 'avisos' && (
            <>
              <Lista titulo="Lo que dicen los avisos de la tarjeta" items={guia.avisos} />
              <Lista titulo="Dudas comunes" items={guia.dudas} />
            </>
          )}
        </div>

        <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 sm:px-6 py-3 flex flex-wrap items-center justify-end gap-2">
          {salida && (
            <button type="button" onClick={salida.ir} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:text-[#0F4C3A] hover:bg-slate-50">
              <ExternalLink className="h-4 w-4" /> {salida.etiqueta}
            </button>
          )}
          <button type="button" onClick={onCerrar} className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C3A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0d3f30]">
            <CheckCircle2 className="h-4 w-4" /> Entendido
          </button>
        </div>
      </div>
    </div>
  );
};

export default GuiaMisServicios;
