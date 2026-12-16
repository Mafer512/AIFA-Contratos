/**
 * Nieve de bienvenida, sólo en diciembre (la misma de AIFA Operaciones).
 *
 * Unos segundos de copos cuando aparece la pantalla de acceso y al entrar;
 * después se desvanece y se quita sola: no queda nada corriendo.
 *   · No se puede tocar (pointer-events: none): nunca tapa un botón.
 *   · Un solo <canvas>, con los copos dibujados una vez y repetidos.
 *   · Arranca cuando el navegador está desocupado y se pausa si la pestaña no
 *     se ve. Esc la quita.
 *   · Si el equipo va lento, pone la mitad de los copos; si sigue lento, se va.
 *   · No aparece si el sistema pide «reducir movimiento».
 */

const DURACION = 9000; // ms nevando
const DESVANECER = 1800; // ms para irse

const CUADROS_MUESTRA = 40;
const CUADRO_LENTO = 45; // ms por cuadro (menos de ~22 por segundo)

/** Capas de profundidad: los copos cercanos son más grandes, rápidos y difusos. */
const CAPAS = [
  { radio: 1.4, difuso: 0.6, velocidad: 38, opacidad: 0.6, parte: 0.5 },
  { radio: 2.3, difuso: 1.0, velocidad: 60, opacidad: 0.85, parte: 0.35 },
  { radio: 3.4, difuso: 2.4, velocidad: 92, opacidad: 0.95, parte: 0.15 },
];

interface Copo {
  capa: number;
  x: number;
  y: number;
  v: number;
  a: number;
  fase: number;
  giro: number;
  dx: number;
}

/** ¿Toca nevar? Sólo en diciembre. */
export const esTemporadaDeNieve = (fecha: Date = new Date()): boolean => fecha.getMonth() === 11;

/** Cuántos copos para una pantalla de ancho × alto (menos en el teléfono). */
export const cuantosCopos = (ancho: number, alto: number): number =>
  Math.max(24, Math.min(110, Math.round((ancho * alto) / 16000)));

/** Qué hacer según lo que tardó en promedio cada cuadro de la última muestra. */
export const ajustePorLentitud = (msPorCuadro: number, yaReducida: boolean): 'seguir' | 'reducir' | 'terminar' => {
  if (msPorCuadro <= CUADRO_LENTO) return 'seguir';
  return yaReducida ? 'terminar' : 'reducir';
};

const prefiereQuieto = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const dibujarCopo = (radio: number, difuso: number): HTMLCanvasElement | null => {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(radio * 2 + difuso * 2 + 8);
  const g = c.getContext('2d');
  if (!g) return null;
  const m = c.width / 2;
  // Un halo azul claro: sobre el blanco se ve como copo y no como mancha gris.
  g.shadowColor = 'rgba(110,165,225,0.7)';
  g.shadowBlur = 3 + difuso;
  const gr = g.createRadialGradient(m, m, 0, m, m, radio + difuso);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop((radio / (radio + difuso)) * 0.6, 'rgba(255,255,255,0.75)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(m, m, radio + difuso, 0, Math.PI * 2);
  g.fill();
  return c;
};

let activa = false;
let enEspera = false;

const nevar = (): void => {
  if (activa) return;
  const lienzo = document.createElement('canvas');
  const g = lienzo.getContext('2d');
  if (!g) return;
  activa = true;
  lienzo.className = 'aifa-nieve';
  lienzo.setAttribute('aria-hidden', 'true');
  lienzo.style.cssText =
    'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000;opacity:0;transition:opacity .9s ease';
  document.body.appendChild(lienzo);

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let W = 0;
  let H = 0;
  const medir = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    lienzo.width = Math.round(W * dpr);
    lienzo.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  medir();

  const sprites = CAPAS.map((c) => dibujarCopo(c.radio, c.difuso));
  const total = cuantosCopos(W, H);
  let copos: Copo[] = CAPAS.flatMap((c, capa) =>
    Array.from({ length: Math.round(total * c.parte) }, () => ({
      capa,
      x: Math.random() * W,
      y: Math.random() * H * 1.15 - H * 0.2, // ya nevando desde el primer cuadro
      v: c.velocidad * (0.75 + Math.random() * 0.5),
      a: c.opacidad * (0.7 + Math.random() * 0.3),
      fase: Math.random() * Math.PI * 2,
      giro: 0.6 + Math.random() * 0.9,
      dx: 0,
    })),
  );

  let puntero: { x: number; y: number } | null = null;
  let previo = 0;
  let vida = 0;
  let cuadro = 0;
  let parado = false;
  let yendose = false;
  let reducida = false;
  let muestra = 0;
  let cuadros = 0;

  const terminar = (rapido: boolean) => {
    if (parado) return;
    parado = true;
    window.cancelAnimationFrame(cuadro);
    window.removeEventListener('pointermove', alMover);
    window.removeEventListener('keydown', alTecla);
    window.removeEventListener('resize', medir);
    document.removeEventListener('visibilitychange', alVer);
    const quitar = () => {
      lienzo.remove();
      activa = false;
    };
    if (!rapido) {
      quitar();
      return;
    }
    lienzo.style.transition = 'opacity .35s ease';
    lienzo.style.opacity = '0';
    window.setTimeout(quitar, 400);
  };

  const pedir = () => {
    window.cancelAnimationFrame(cuadro);
    cuadro = window.requestAnimationFrame(paso);
  };
  const alMover = (e: PointerEvent) => {
    puntero = { x: e.clientX, y: e.clientY };
  };
  const alTecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') terminar(true);
  };
  const alVer = () => {
    if (document.hidden || parado) return;
    previo = 0;
    pedir();
  };

  function paso(t: number) {
    if (parado || document.hidden) return; // se retoma al volver a la pestaña
    const ms = previo ? t - previo : 16;
    previo = t;
    vida += Math.min(ms, 250);
    const dt = Math.min(ms / 1000, 0.05);

    muestra += ms;
    cuadros += 1;
    if (cuadros === CUADROS_MUESTRA) {
      const ajuste = ajustePorLentitud(muestra / cuadros, reducida);
      muestra = 0;
      cuadros = 0;
      if (ajuste === 'terminar') {
        terminar(true);
        return;
      }
      if (ajuste === 'reducir') {
        reducida = true;
        copos = copos.filter((_, i) => i % 2 === 0);
      }
    }

    if (vida > DURACION && !yendose) {
      yendose = true;
      lienzo.style.transition = `opacity ${DESVANECER}ms ease`;
      lienzo.style.opacity = '0';
    }
    if (vida > DURACION + DESVANECER) {
      terminar(false);
      return;
    }

    const viento = Math.sin(vida / 2600) * 14 + Math.sin(vida / 900) * 4; // ráfagas suaves
    g!.clearRect(0, 0, W, H);
    for (const c of copos) {
      const prof = (c.capa + 1) / CAPAS.length;
      c.fase += dt * c.giro;
      // Se apartan un poco del puntero (más los cercanos) y vuelven solos.
      if (puntero) {
        const ex = c.x - puntero.x;
        const ey = c.y - puntero.y;
        const d2 = ex * ex + ey * ey;
        if (d2 < 9000) c.dx += (ex / Math.sqrt(d2 + 1)) * 60 * prof * dt;
      }
      c.dx *= 0.94;
      c.x += (Math.sin(c.fase) * 12 + viento) * prof * dt + c.dx;
      c.y += c.v * dt;
      if (c.y > H + 8) {
        if (yendose) continue;
        c.y = -8;
        c.x = Math.random() * W;
      }
      if (c.x > W + 8) c.x = -8;
      else if (c.x < -8) c.x = W + 8;
      const s = sprites[c.capa];
      if (!s || c.y < -8) continue;
      g!.globalAlpha = c.a;
      g!.drawImage(s, c.x - s.width / 2, c.y - s.height / 2);
    }
    g!.globalAlpha = 1;
    pedir();
  }

  window.addEventListener('pointermove', alMover, { passive: true });
  window.addEventListener('keydown', alTecla);
  window.addEventListener('resize', medir, { passive: true });
  document.addEventListener('visibilitychange', alVer);
  window.requestAnimationFrame(() => {
    if (!parado) lienzo.style.opacity = '1';
  });
  pedir();
};

/** Nieva un momento, cuando el navegador esté desocupado. Fuera de diciembre no hace nada. */
export const nieveDeBienvenida = (): void => {
  if (activa || enEspera || !esTemporadaDeNieve() || prefiereQuieto()) return;
  enEspera = true;
  const ir = () => {
    enEspera = false;
    nevar();
  };
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(ir, { timeout: 1500 });
  else window.setTimeout(ir, 400);
};
