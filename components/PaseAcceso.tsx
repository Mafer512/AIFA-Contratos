// Pase de acceso: la tarjeta que se abre al crear una cuenta o restablecer una
// contraseña, lista para mandársela a la persona. Mismo pase que el de AIFA
// Operaciones: se inclina con el cursor, los datos se copian al tocarlos y se
// envía por cualquier medio, como imagen y como mensaje.
//
// La contraseña sólo vive en memoria mientras la ventana está abierta, y puede
// mandarse aparte: entonces no va ni en el mensaje ni en la imagen.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Download, Eye, EyeOff, Image as ImageIcon, Lock, Mail, MessageSquareText, Plane, Pointer, Printer, Share2, ShieldCheck, Users, X } from 'lucide-react';
import {
  asuntoPase, barras, enlacesPase, etiquetaPassword, fechaCorta, mensajePase, nombreArchivo, pasos, primerNombre, sitio, telefono, urlEntrada,
  type Canal, type DatosPase,
} from '../utils/paseAcceso';
import { dibujarPase, matrizQR } from '../utils/paseImagen';

const IconoWhatsApp = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
);
const IconoTelegram = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" /></svg>
);

const CANALES: { id: Canal; nombre: string; color: string; icono: React.ReactNode }[] = [
  { id: 'whatsapp', nombre: 'WhatsApp', color: '#25d366', icono: <IconoWhatsApp /> },
  { id: 'correo', nombre: 'Correo', color: '#ea580c', icono: <Mail className="h-4 w-4" /> },
  { id: 'outlook', nombre: 'Outlook', color: '#0a64d6', icono: <span className="text-sm font-bold" aria-hidden="true">O</span> },
  { id: 'teams', nombre: 'Teams', color: '#5b5fc7', icono: <Users className="h-4 w-4" /> },
  { id: 'telegram', nombre: 'Telegram', color: '#229ed9', icono: <IconoTelegram /> },
  { id: 'sms', nombre: 'SMS', color: '#16a34a', icono: <MessageSquareText className="h-4 w-4" /> },
];

const ESTILOS = `
.pase-velo{animation:paseVelo .25s ease-out both}
.pase-dialogo{animation:paseSube .35s cubic-bezier(.2,.9,.3,1.1) both}
.pase-escena{perspective:1100px}
.pase-tarjeta{transform-style:preserve-3d;transition:transform .25s ease;animation:paseImprime .7s cubic-bezier(.2,.8,.2,1) .1s backwards}
.pase-brillo{opacity:0;transition:opacity .3s;background:radial-gradient(420px circle at var(--mx,50%) var(--my,0%),rgba(255,255,255,.4),transparent 45%)}
.pase-escena:hover .pase-brillo{opacity:1}
.pase-burbuja{animation:paseBurbuja 1.6s ease both}
@keyframes paseVelo{from{opacity:0}}
@keyframes paseSube{from{opacity:0;transform:translateY(24px) scale(.97)}}
@keyframes paseImprime{from{opacity:0;transform:translateY(-30px) rotateX(18deg);clip-path:inset(0 0 100% 0 round 22px)}to{clip-path:inset(0 0 0 0 round 22px)}}
@keyframes paseBurbuja{0%{opacity:0;transform:translate(-50%,6px)}15%,80%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,0)}}
@media (hover:none){.pase-brillo{display:none}}
@media (prefers-reduced-motion:reduce){.pase-velo,.pase-dialogo,.pase-tarjeta{animation:none}.pase-tarjeta{transition:none}}
`;

const copiarTexto = async (texto: string): Promise<boolean> => {
  try { await navigator.clipboard.writeText(texto); return true; } catch { /* sin permiso: se intenta a la antigua */ }
  const ta = document.createElement('textarea');
  ta.value = texto;
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* ok se queda en false */ }
  ta.remove();
  return ok;
};

const CAMPO = 'relative rounded-xl border border-slate-200 bg-slate-50 transition-colors hover:border-emerald-300 hover:bg-emerald-50';
const ROTULO = 'block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500';
const CHIP = 'rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#0F4C3A]';

const PaseAcceso: React.FC<{ datos: DatosPase; base: string; onClose: () => void }> = ({ datos: d, base, onClose }) => {
  const [conPassword, setConPassword] = useState(true);
  const [ver, setVer] = useState(false);
  const [tel, setTel] = useState('');
  const [correo, setCorreo] = useState(d.correo);
  const [estado, setEstado] = useState<{ t: string; error?: boolean } | null>(null);
  const [burbuja, setBurbuja] = useState<{ t: string; n: number } | null>(null);
  const dialogoRef = useRef<HTMLDivElement>(null);
  const tarjetaRef = useRef<HTMLElement>(null);
  const primeroRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const puedeCompartir = typeof navigator.share === 'function';
  const enlaces = enlacesPase(d, base, conPassword, tel, correo);
  const qr = useMemo(() => matrizQR(urlEntrada(base, d.correo)), [base, d.correo]);
  const anchos = useMemo(() => barras(d.correo, 32), [d.correo]);

  // La imagen se dibuja de una vez: el navegador sólo deja compartir o copiar
  // poco después del clic, y no da tiempo de hacerla en ese momento.
  const imagenes = useRef<Record<string, Promise<Blob | null>>>({});
  const imagen = useCallback((con: boolean) => {
    const k = String(con);
    imagenes.current[k] ??= dibujarPase(d, base, con).catch((e) => { console.error('No se pudo dibujar el pase:', e); return null; });
    return imagenes.current[k];
  }, [d, base]);
  useEffect(() => { imagenes.current = {}; }, [d, base]);
  useEffect(() => { void imagen(conPassword); }, [imagen, conPassword]);

  useEffect(() => {
    if (!estado) return;
    const t = window.setTimeout(() => setEstado(null), 4500);
    return () => window.clearTimeout(t);
  }, [estado]);

  // Al abrir, el foco va a la ventana; al cerrar, regresa a donde estaba.
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => primeroRef.current?.focus({ preventScroll: true }), 60);
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current(); return; }
      if (e.key !== 'Tab' || !dialogoRef.current) return;
      const f = [...dialogoRef.current.querySelectorAll<HTMLElement>('button,a[href],input,summary')].filter((n) => n.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', alTecla, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', alTecla, true);
      if (previo && document.contains(previo)) previo.focus({ preventScroll: true });
    };
  }, []);

  const copiarDato = async (texto: string, acuse: string) => {
    const ok = await copiarTexto(texto);
    setBurbuja({ t: ok ? acuse : 'No se pudo copiar', n: Date.now() });
  };
  const copiarPasswordAparte = async () => {
    const ok = await copiarTexto(d.password);
    setEstado(ok ? { t: 'Contraseña copiada: pégala en otro chat o dísela en persona.' } : { t: 'No se pudo copiar.', error: true });
  };
  const copiarMensaje = async () => {
    const ok = await copiarTexto(mensajePase(d, base, conPassword, 'plano'));
    setEstado(ok ? { t: 'Mensaje copiado: pégalo donde quieras.' } : { t: 'No se pudo copiar. Ábrelo en «Ver el mensaje que se envía» y cópialo de ahí.', error: true });
  };
  const copiarImagen = async () => {
    try {
      const png = imagen(conPassword).then((b) => { if (!b) throw new Error('sin imagen'); return b; });
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      setEstado({ t: 'Imagen copiada: pégala en WhatsApp, Teams o el correo.' });
    } catch {
      setEstado({ t: 'Este navegador no deja copiar imágenes. Usa «Descargar imagen».', error: true });
    }
  };
  const descargar = async () => {
    const b = await imagen(conPassword);
    if (!b) { setEstado({ t: 'No se pudo generar la imagen.', error: true }); return; }
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo(d);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setEstado({ t: 'Imagen descargada.' });
  };
  const imprimir = async () => {
    const w = window.open('', '_blank');
    if (!w) { setEstado({ t: 'Permite las ventanas emergentes para imprimir.', error: true }); return; }
    const b = await imagen(conPassword);
    if (!b) { w.close(); setEstado({ t: 'No se pudo generar la imagen.', error: true }); return; }
    const url = URL.createObjectURL(b);
    w.document.title = 'Pase de acceso';
    const css = w.document.createElement('style');
    css.textContent = '@page{margin:12mm}body{margin:0;display:grid;place-items:center;min-height:100vh}img{width:100%;max-width:120mm;height:auto}';
    w.document.head.appendChild(css);
    const im = w.document.createElement('img');
    im.alt = 'Pase de acceso';
    im.onload = () => { w.focus(); w.print(); window.setTimeout(() => URL.revokeObjectURL(url), 60000); };
    im.src = url;
    w.document.body.appendChild(im);
  };
  const compartir = async () => {
    const texto: ShareData = { title: asuntoPase(d), text: mensajePase(d, base, conPassword, 'chat') };
    const b = await imagen(conPassword);
    const files = b ? [new File([b], nombreArchivo(d), { type: 'image/png' })] : [];
    const conImagen = files.length > 0 && !!navigator.canShare?.({ files });
    try {
      await navigator.share(conImagen ? { ...texto, files } : texto);
      setEstado({ t: conImagen ? '¡Listo! Pase compartido.' : 'Mensaje compartido.' });
    } catch (e: any) {
      if (e?.name !== 'AbortError') setEstado({ t: 'No se pudo compartir; usa uno de los botones de abajo.', error: true });
    }
  };

  const inclinar = (e: React.PointerEvent) => {
    const t = tarjetaRef.current;
    if (!t || e.pointerType === 'touch' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Se mide la escena, que no gira: medir la tarjeta la haría temblar.
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    t.style.transform = `rotateY(${(px - 0.5) * 8}deg) rotateX(${(0.5 - py) * 6}deg)`;
    t.style.setProperty('--mx', `${px * 100}%`);
    t.style.setProperty('--my', `${py * 100}%`);
  };
  const enderezar = () => { if (tarjetaRef.current) tarjetaRef.current.style.transform = ''; };

  const etiquetas = [d.rol, d.vistas, d.servicios && `Servicios: ${d.servicios}`].filter(Boolean) as string[];
  const lista = d.listaVistas ?? [];

  return createPortal(
    <div
      className="pase-velo fixed inset-0 z-[9999] flex overflow-y-auto overscroll-contain bg-slate-950/70 p-2.5 sm:p-5 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <style>{ESTILOS}</style>
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Pase de acceso de ${d.nombre || d.correo}`}
        className="pase-dialogo relative m-auto grid w-full max-w-[460px] md:max-w-[880px] grid-cols-1 md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-6 rounded-[26px] bg-slate-50 px-4 pb-5 pt-14 md:p-6 shadow-2xl"
      >
        <button type="button" onClick={onClose} aria-label="Cerrar"
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300">
          <X className="h-4 w-4" />
        </button>

        {/* ── El pase ── */}
        <div className="min-w-0">
          <div className="pase-escena" onPointerMove={inclinar} onPointerLeave={enderezar}>
            <article ref={tarjetaRef} className="pase-tarjeta relative overflow-hidden rounded-[22px] bg-white text-slate-800 shadow-xl">
              <div className="pase-brillo pointer-events-none absolute inset-0 z-10" aria-hidden="true" />
              {burbuja && (
                <div key={burbuja.n} role="status" onAnimationEnd={() => setBurbuja(null)}
                  className="pase-burbuja pointer-events-none absolute left-1/2 top-3 z-20 whitespace-nowrap rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
                  {burbuja.t}
                </div>
              )}
              <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-4">
                <img src="/images/aifa-logo.png" alt="Aeropuerto Internacional Felipe Ángeles" className="h-11 w-auto" />
                <div className="text-right leading-tight">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{d.tipo === 'alta' ? 'Pase de acceso' : 'Nueva contraseña'}</span>
                  <b className="text-base text-[#0F4C3A]">AIFA Contratos</b>
                </div>
              </header>
              <div className="h-[5px]" style={{ background: 'linear-gradient(90deg,#00684a 0 33.3%,#B38E5D 33.3% 66.6%,#c8102e 66.6%)' }} />
              <section className="relative overflow-hidden px-5 pb-5 pt-4 text-white" style={{ background: 'linear-gradient(135deg,#0a3327,#17684f)' }}>
                <span className="absolute -right-24 -top-32 h-64 w-64 rounded-full border-2 border-white/10" aria-hidden="true" />
                <span className="absolute -right-10 -top-16 h-44 w-44 rounded-full border-2 border-white/10" aria-hidden="true" />
                <Plane className="absolute bottom-4 right-4 h-7 w-7 text-white/20" aria-hidden="true" />
                <small className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#e6cfa8]">{d.tipo === 'alta' ? 'Te damos la bienvenida' : 'Tu acceso de nuevo'}</small>
                <h3 className="mb-3 mt-1 break-words text-[22px] font-bold leading-tight text-white">{d.nombre || d.correo}</h3>
                <div className="relative flex flex-wrap gap-1.5 pr-9">
                  {etiquetas.map((t) => <span key={t} className="max-w-full truncate rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold">{t}</span>)}
                </div>
              </section>
              <div className="relative h-[22px]" aria-hidden="true">
                <span className="absolute left-[18px] right-[18px] top-1/2 border-t-2 border-dashed border-slate-200" />
                <span className="absolute -left-[11px] top-0 h-[22px] w-[22px] rounded-full bg-slate-100" />
                <span className="absolute -right-[11px] top-0 h-[22px] w-[22px] rounded-full bg-slate-100" />
              </div>

              <section className="space-y-2 px-5 py-1">
                <div className={CAMPO}>
                  <button type="button" onClick={() => copiarDato(d.correo, 'Correo copiado')} title="Toca para copiar" aria-label={`Copiar correo ${d.correo}`}
                    className="block w-full rounded-xl py-2 pl-3 pr-10 text-left">
                    <span className={ROTULO}>Correo</span>
                    <span className="block break-all font-mono text-sm font-bold text-[#0F4C3A]">{d.correo}</span>
                  </button>
                  <Copy className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </div>
                <div className={CAMPO}>
                  <button type="button" onClick={() => copiarDato(d.password, 'Contraseña copiada')} title="Toca para copiar" aria-label="Copiar contraseña"
                    className="block w-full rounded-xl py-2 pl-3 pr-20 text-left">
                    <span className={ROTULO}>{etiquetaPassword(d)}</span>
                    {conPassword
                      ? <span data-pase="password" className="block break-all font-mono text-base font-bold tracking-wide text-[#0F4C3A]">{ver ? d.password : '•'.repeat(Math.min(12, d.password.length))}</span>
                      : <span data-pase="password" className="block py-0.5 text-sm font-semibold italic text-slate-500">Te la mando aparte</span>}
                    {d.vence && <span className="block text-[11px] font-semibold text-amber-700">Vence: {d.vence}</span>}
                  </button>
                  {conPassword && (
                    <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}
                      className="absolute right-9 top-1 flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-100 hover:text-[#0F4C3A]">
                      {ver ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  )}
                  <Copy className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                </div>
              </section>

              {lista.length > 0 && (
                <div className="flex flex-wrap gap-1.5 px-5 pb-0.5 pt-1.5">
                  {lista.slice(0, 6).map((v) => <span key={v} className={CHIP}>{v}</span>)}
                  {lista.length > 6 && <span className={CHIP}>+{lista.length - 6}</span>}
                </div>
              )}

              <section className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-3.5 px-5 py-3">
                <div className="rounded-xl border border-slate-200 bg-white p-1.5">
                  <svg viewBox={`0 0 ${qr.length} ${qr.length}`} role="img" aria-label="Código QR que abre el acceso con su correo escrito" shapeRendering="crispEdges" className="block h-auto w-full">
                    <path fill="#0a3327" d={qr.flatMap((f, i) => f.map((n, j) => (n ? `M${j} ${i}h1v1h-1z` : ''))).join('')} />
                  </svg>
                </div>
                <ol className="space-y-1.5">
                  {pasos(d).map((p, i) => (
                    <li key={p} className="flex items-start gap-2 text-[12px] leading-snug text-slate-600">
                      <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-[#0F4C3A] text-[10px] font-bold text-white">{i + 1}</span>
                      <span className="min-w-0">{p}{i === 0 && <> <b className="break-words text-[#0F4C3A]">{sitio(base)}</b></>}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <footer className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 pb-3.5 pt-2.5">
                <span className="flex h-6 items-stretch gap-[2px]" aria-hidden="true">{anchos.map((w, i) => <i key={i} className="block rounded-[1px] bg-[#0F4C3A]" style={{ width: w }} />)}</span>
                <span className="text-right text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Emitido {fechaCorta()}</span>
              </footer>
            </article>
          </div>
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500"><Pointer className="h-3.5 w-3.5" />Toca el correo o la contraseña para copiarlos</p>
        </div>

        {/* ── Cómo mandárselo ── */}
        <div className="min-w-0">
          <h4 className="pr-10 text-lg font-bold text-[#0F4C3A]">Envíale su pase</h4>
          <p className="mb-3.5 pr-10 text-[13px] text-slate-500">{primerNombre(d.nombre) || d.correo} entra con estos datos. Elige cómo mandárselos.</p>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] font-semibold text-slate-700">
            <input type="checkbox" role="switch" checked={conPassword} onChange={(e) => setConPassword(e.target.checked)} className="peer sr-only" />
            <span aria-hidden="true" className="relative h-[22px] w-[38px] flex-shrink-0 rounded-full bg-slate-300 transition-colors peer-checked:bg-emerald-600 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 peer-focus-visible:ring-offset-2">
              <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-all ${conPassword ? 'left-[19px]' : 'left-[3px]'}`} />
            </span>
            Incluir la contraseña en el mensaje
          </label>
          {!conPassword && (
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <ShieldCheck className="h-4 w-4 flex-shrink-0" />
              <span className="flex-1">Mándale la contraseña por otro medio.</span>
              <button type="button" onClick={copiarPasswordAparte} className="flex-shrink-0 rounded-full bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700">Copiar contraseña</button>
            </div>
          )}

          <div className="my-3 grid grid-cols-2 gap-2">
            {([
              { id: 'pase-tel', t: 'Celular', tipo: 'tel', v: tel, set: setTel, ph: 'Opcional · 10 dígitos' },
              { id: 'pase-correo', t: 'Enviar al correo', tipo: 'email', v: correo, set: setCorreo, ph: 'Opcional' },
            ] as const).map((c) => (
              <div key={c.id} className="min-w-0">
                <label htmlFor={c.id} className={`${ROTULO} mb-1`}>{c.t}</label>
                <input id={c.id} type={c.tipo} value={c.v} placeholder={c.ph} autoComplete="off" onChange={(e) => c.set(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[13px] text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20" />
              </div>
            ))}
          </div>

          {puedeCompartir && (
            <button type="button" ref={(n) => { if (n) primeroRef.current = n; }} onClick={compartir}
              className="flex w-full items-center gap-3 rounded-2xl bg-[#0F4C3A] px-4 py-3 text-left text-white shadow-lg shadow-[#0F4C3A]/25 transition-colors hover:bg-[#0d3f30] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500">
              <Share2 className="h-5 w-5 flex-shrink-0" />
              <span><b className="block text-[15px]">Compartir pase</b><small className="block text-[11px] text-emerald-100">Imagen y mensaje a WhatsApp, Teams, correo y más</small></span>
            </button>
          )}

          <div className="my-3 grid grid-cols-3 gap-2">
            {CANALES.map((c) => {
              const href = enlaces[c.id];
              const cuerpo = <><span className="flex h-[34px] w-[34px] items-center justify-center rounded-xl text-white" style={{ background: c.color }}>{c.icono}</span>{c.nombre}</>;
              const clase = 'flex flex-col items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-1 py-2.5 text-[12px] font-semibold text-slate-700';
              // Teams abre un chat con una persona: sin su correo no hay a quién.
              if (!href) return <span key={c.id} className={`${clase} opacity-50`} title="Escribe su correo para abrir el chat">{cuerpo}</span>;
              const mismaVentana = c.id === 'correo' || c.id === 'sms';
              return (
                <a key={c.id} href={href} {...(mismaVentana ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                  ref={c.id === 'whatsapp' && !puedeCompartir ? (n) => { if (n) primeroRef.current = n; } : undefined}
                  onClick={() => setEstado({ t: c.id === 'whatsapp' && !telefono(tel) ? 'Se abrió WhatsApp: elige el contacto y envía.' : `Se abrió ${c.nombre} con el mensaje listo.` })}
                  className={`${clase} transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md`}>{cuerpo}</a>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {([
              ['Copiar mensaje', Copy, copiarMensaje], ['Copiar imagen', ImageIcon, copiarImagen],
              ['Descargar imagen', Download, descargar], ['Imprimir', Printer, imprimir],
            ] as const).map(([t, Icono, fn]) => (
              <button key={t} type="button" onClick={fn} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-1.5 py-2 text-[12px] font-semibold text-slate-700 hover:bg-slate-100">
                <Icono className="h-3.5 w-3.5" />{t}
              </button>
            ))}
          </div>

          <p role="status" aria-live="polite" className={`mt-2 min-h-[18px] text-xs font-semibold ${estado?.error ? 'text-red-700' : 'text-emerald-700'}`}>{estado?.t}</p>
          <details className="mt-1 text-[13px]">
            <summary className="cursor-pointer font-semibold text-slate-500">Ver el mensaje que se envía</summary>
            <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-sans text-[12px] text-slate-700">{mensajePase(d, base, conPassword, 'plano')}</pre>
          </details>
          <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500">
            <Lock className="mt-px h-3.5 w-3.5 flex-shrink-0" />
            Mándalo directo a la persona, no a grupos. La contraseña no se guarda en ningún lado.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default PaseAcceso;
