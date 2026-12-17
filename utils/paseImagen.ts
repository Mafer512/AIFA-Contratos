// La imagen del pase de acceso (PNG), dibujada en un canvas para poder
// compartirla, copiarla, descargarla o imprimirla. Tiene que decir lo mismo que
// el pase en pantalla (components/PaseAcceso.tsx).
import qrcode from 'qrcode-generator';
import { barras, etiquetaPassword, fechaCorta, pasos, sitio, urlEntrada, type DatosPase } from './paseAcceso.ts';

const LOGO = '/images/aifa-logo.png';
const C = {
  verde: '#0F4C3A', verdeOsc: '#0a3327', verdeCla: '#17684f',
  f1: '#00684a', f2: '#B38E5D', f3: '#c8102e',
  tx: '#334155', mu: '#64748b', bd: '#e2e8f0',
};

/**
 * Cuadros del QR que abre el login con el correo escrito. Se calcula aquí
 * mismo: ningún dato sale a un servicio de códigos.
 */
export const matrizQR = (texto: string): boolean[][] => {
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, f) => Array.from({ length: n }, (_, c) => qr.isDark(f, c)));
};

const cargarImagen = (src: string) => new Promise<HTMLImageElement | null>((res) => {
  const im = new Image();
  im.onload = () => res(im);
  im.onerror = () => res(null);
  im.src = src;
});

const fuente = (peso: number, px: number, mono = false) =>
  `${peso} ${px}px ${mono ? 'Consolas, "Roboto Mono", Menlo, "Courier New", monospace' : 'Inter, "Segoe UI", system-ui, sans-serif'}`;

type Ctx = CanvasRenderingContext2D;

const redondo = (x: Ctx, X: number, Y: number, w: number, h: number, r: number) => {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + w, Y, X + w, Y + h, r);
  x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r);
  x.arcTo(X, Y, X + w, Y, r);
  x.closePath();
};

/** Deja puesta la letra más grande con la que cabe; si ni así, recorta. */
const ajustar = (x: Ctx, texto: string, max: number, peso: number, px: number, min: number, mono = false): string => {
  let t = px;
  x.font = fuente(peso, t, mono);
  while (t > min && x.measureText(texto).width > max) { t -= 2; x.font = fuente(peso, t, mono); }
  if (x.measureText(texto).width <= max) return texto;
  let s = texto;
  while (s.length > 1 && x.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
};

/** Texto con espacio entre letras. X es la izquierda, o la derecha si se pide. */
const espaciado = (x: Ctx, texto: string, X: number, Y: number, sep: number, derecha = false) => {
  const letras = [...texto];
  const ancho = letras.reduce((a, c) => a + x.measureText(c).width + sep, -sep);
  let cx = derecha ? X - ancho : X;
  x.textAlign = 'left';
  letras.forEach((c) => { x.fillText(c, cx, Y); cx += x.measureText(c).width + sep; });
};

const envolver = (x: Ctx, texto: string, max: number): string[] => {
  const lineas: string[] = [];
  let l = '';
  texto.split(/\s+/).forEach((p) => {
    const prueba = l ? `${l} ${p}` : p;
    if (l && x.measureText(prueba).width > max) { lineas.push(l); l = p; } else l = prueba;
  });
  if (l) lineas.push(l);
  return lineas;
};

const W = 1080, X0 = 60, Y0 = 60, CW = 960, MARGEN = 48;

/** Acomoda las etiquetas de vistas en dos renglones como mucho. */
const acomodarVistas = (x: Ctx, lista: string[]) => {
  x.font = fuente(600, 22);
  const tope = X0 + CW - MARGEN;
  const puestas: { t: string; x: number; fila: number; w: number }[] = [];
  let cx = X0 + MARGEN, fila = 0;
  for (let i = 0; i < lista.length; i++) {
    const w = x.measureText(lista[i]).width + 30;
    // Se aparta lugar para el "+N" mientras falten etiquetas por poner.
    const reserva = fila === 1 && i < lista.length - 1 ? 80 : 0;
    if (cx + w + reserva > tope) {
      if (fila === 1) {
        puestas.push({ t: `+${lista.length - i}`, x: cx, fila, w: x.measureText(`+${lista.length - i}`).width + 30 });
        break;
      }
      fila = 1; cx = X0 + MARGEN;
    }
    puestas.push({ t: lista[i], x: cx, fila, w });
    cx += w + 10;
  }
  return { puestas, filas: puestas.length ? fila + 1 : 0 };
};

export const dibujarPase = async (d: DatosPase, base: string, conPassword: boolean): Promise<Blob | null> => {
  const cv = document.createElement('canvas');
  const x = cv.getContext('2d');
  if (!x) return null;
  // Sin esto la primera imagen podría salir con otra letra.
  await Promise.all([500, 600, 700].map((p) => document.fonts?.load(`${p} 24px Inter`).catch(() => undefined)));
  const logo = await cargarImagen(LOGO);

  // El alto depende de si el nombre ocupa dos renglones y de cuántas vistas lleve.
  const { puestas, filas } = acomodarVistas(x, d.listaVistas ?? []);
  const nombre = d.nombre || d.correo;
  x.font = fuente(700, 64);
  const dos = x.measureText(nombre).width > CW - 120;
  const yFranja = Y0 + 170, yBanda = yFranja + 12, hBanda = dos ? 330 : 272;
  const yPerfo = yBanda + hBanda + 30;
  const yDatos = yPerfo + 40, hDato = 128, sepDato = 18;
  const finDatos = yDatos + hDato * 2 + sepDato;
  const yVistas = finDatos + 30;
  const yQR = filas ? yVistas + filas * 50 + 20 : finDatos + 40;
  const ladoQR = 250, cajaQR = ladoQR + 30;
  const yPie = yQR + cajaQR + 56;
  const CH = yPie + 92 - Y0;
  const H = Y0 + CH + 60;
  cv.width = W; cv.height = H;
  x.textBaseline = 'alphabetic';

  const fondo = x.createLinearGradient(0, 0, W, H);
  fondo.addColorStop(0, '#e9f1ed'); fondo.addColorStop(1, '#d8e5de');
  x.fillStyle = fondo; x.fillRect(0, 0, W, H);

  x.save();
  x.shadowColor = 'rgba(10,51,39,.28)'; x.shadowBlur = 50; x.shadowOffsetY = 18;
  redondo(x, X0, Y0, CW, CH, 44); x.fillStyle = '#fff'; x.fill();
  x.restore();
  x.save();
  redondo(x, X0, Y0, CW, CH, 44); x.clip();

  // Encabezado
  if (logo) { const lh = 104; x.drawImage(logo, X0 + 40, Y0 + 34, lh * (logo.width / logo.height), lh); }
  x.fillStyle = C.mu; x.font = fuente(700, 22);
  espaciado(x, d.tipo === 'alta' ? 'PASE DE ACCESO' : 'NUEVA CONTRASEÑA', X0 + CW - 40, Y0 + 82, 4, true);
  x.fillStyle = C.verde; x.font = fuente(700, 40); x.textAlign = 'right';
  x.fillText('AIFA Contratos', X0 + CW - 40, Y0 + 130);

  [C.f1, C.f2, C.f3].forEach((c, i) => { x.fillStyle = c; x.fillRect(X0 + (i * CW) / 3, yFranja, CW / 3 + 1, 12); });

  // Banda con el nombre
  const g = x.createLinearGradient(X0, yBanda, X0 + CW, yBanda + hBanda);
  g.addColorStop(0, C.verdeOsc); g.addColorStop(1, C.verdeCla);
  x.fillStyle = g; x.fillRect(X0, yBanda, CW, hBanda);
  x.strokeStyle = 'rgba(255,255,255,.09)'; x.lineWidth = 4;
  [[300, -40], [210, 10], [130, 50]].forEach(([r, dy]) => { x.beginPath(); x.arc(X0 + CW - 60, yBanda + dy, r, 0, Math.PI * 2); x.stroke(); });
  x.fillStyle = '#e6cfa8'; x.font = fuente(700, 24);
  espaciado(x, d.tipo === 'alta' ? 'TE DAMOS LA BIENVENIDA' : 'TU ACCESO DE NUEVO', X0 + MARGEN, yBanda + 72, 5);
  x.fillStyle = '#fff'; x.textAlign = 'left';
  const tam = dos ? 54 : 64;
  x.font = fuente(700, tam);
  const renglones = dos ? envolver(x, nombre, CW - 120) : [nombre];
  if (renglones.length > 2) renglones.splice(1, renglones.length, renglones.slice(1).join(' '));
  renglones.forEach((l, i) => x.fillText(ajustar(x, l, CW - 120, 700, tam, 36), X0 + MARGEN, yBanda + 148 + i * (tam + 8)));
  let cx = X0 + MARGEN;
  [d.rol, d.vistas, d.servicios && `Servicios: ${d.servicios}`].forEach((t) => {
    if (!t) return;
    const libre = X0 + CW - 40 - cx - 36;
    if (libre < 120) return;
    const txt = ajustar(x, t, Math.min(420, libre), 600, 24, 18);
    const w = x.measureText(txt).width + 36, y = yBanda + hBanda - 78;
    redondo(x, cx, y, w, 46, 23);
    x.fillStyle = 'rgba(255,255,255,.14)'; x.fill();
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#fff'; x.fillText(txt, cx + 18, y + 32);
    cx += w + 12;
  });
  x.restore();

  // Perforación: se "recorta" con el color del fondo.
  [X0, X0 + CW].forEach((px, i) => {
    const giro = i * Math.PI;
    x.beginPath(); x.arc(px, yPerfo, 26, giro - Math.PI / 2, giro + Math.PI / 2);
    x.fillStyle = fondo; x.fill();
  });
  x.strokeStyle = C.bd; x.lineWidth = 3; x.setLineDash([14, 12]);
  x.beginPath(); x.moveTo(X0 + 44, yPerfo); x.lineTo(X0 + CW - 44, yPerfo); x.stroke(); x.setLineDash([]);

  // Correo y contraseña, a todo lo ancho: los correos son largos.
  const ancho = CW - MARGEN * 2;
  const dato = (y: number, etiqueta: string, valor: string, o: { aparte?: boolean; nota?: string } = {}) => {
    redondo(x, X0 + MARGEN, y, ancho, hDato, 26); x.fillStyle = '#f8fafc'; x.fill();
    x.strokeStyle = C.bd; x.lineWidth = 2; x.stroke();
    x.fillStyle = C.mu; x.font = fuente(700, 20);
    espaciado(x, etiqueta.toUpperCase(), X0 + MARGEN + 28, y + 44, 3);
    if (o.nota) { x.fillStyle = '#b45309'; x.font = fuente(700, 22); x.textAlign = 'right'; x.fillText(o.nota, X0 + MARGEN + ancho - 28, y + 44); x.textAlign = 'left'; }
    if (o.aparte) {
      x.fillStyle = C.mu; x.font = `italic ${fuente(600, 30)}`;
      x.fillText(valor, X0 + MARGEN + 28, y + 96);
    } else {
      x.fillStyle = C.verde;
      x.fillText(ajustar(x, valor, ancho - 56, 700, 44, 24, true), X0 + MARGEN + 28, y + 98);
    }
  };
  dato(yDatos, 'Correo', d.correo);
  dato(yDatos + hDato + sepDato, etiquetaPassword(d), conPassword ? d.password : 'Te la mando aparte',
    { aparte: !conPassword, nota: d.vence && `Vence: ${d.vence}` });

  // Vistas
  x.font = fuente(600, 22);
  puestas.forEach((p) => {
    const y = yVistas + p.fila * 50;
    redondo(x, p.x, y, p.w, 40, 20); x.fillStyle = '#ecf5f1'; x.fill();
    x.fillStyle = C.verde; x.fillText(p.t, p.x + 15, y + 28);
  });

  // QR
  redondo(x, X0 + MARGEN, yQR, cajaQR, cajaQR, 28); x.fillStyle = '#fff'; x.fill();
  x.strokeStyle = C.bd; x.lineWidth = 2; x.stroke();
  const m = matrizQR(urlEntrada(base, d.correo));
  // Cuadros de tamaño entero: con bordes difusos algunos lectores fallan.
  const cuadro = Math.floor(ladoQR / m.length), real = cuadro * m.length;
  const ox = X0 + MARGEN + Math.round((cajaQR - real) / 2), oy = yQR + Math.round((cajaQR - real) / 2);
  x.fillStyle = C.verdeOsc;
  m.forEach((f, i) => f.forEach((negro, j) => { if (negro) x.fillRect(ox + j * cuadro, oy + i * cuadro, cuadro, cuadro); }));

  // Pasos
  const px0 = X0 + MARGEN + cajaQR + 40, maxP = X0 + CW - MARGEN - px0 - 56;
  const [p1, p2, p3] = pasos(d);
  let py = yQR + 12;
  [[[p1, 500], [sitio(base), 700]], [[p2, 500]], [[p3, 500]]].forEach((partes, i) => {
    x.beginPath(); x.arc(px0 + 20, py + 18, 20, 0, Math.PI * 2); x.fillStyle = C.verde; x.fill();
    x.fillStyle = '#fff'; x.font = fuente(700, 22); x.textAlign = 'center'; x.fillText(String(i + 1), px0 + 20, py + 26); x.textAlign = 'left';
    let j = 0;
    (partes as [string, number][]).forEach(([t, peso]) => {
      x.font = fuente(peso, 28); x.fillStyle = peso === 700 ? C.verde : C.tx;
      (peso === 700 ? [ajustar(x, t, maxP, 700, 28, 18)] : envolver(x, t, maxP)).forEach((l) => { x.fillText(l, px0 + 56, py + 28 + j * 36); j++; });
    });
    py += j * 36 + 26;
  });

  // Pie
  x.strokeStyle = '#eef2f6'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(X0, yPie - 26); x.lineTo(X0 + CW, yPie - 26); x.stroke();
  let bx = X0 + MARGEN;
  x.fillStyle = C.verde;
  barras(d.correo, 46).forEach((w) => { x.fillRect(bx, yPie, w * 2.5, 60); bx += w * 2.5 + 5; });
  x.fillStyle = C.mu; x.font = fuente(700, 20);
  espaciado(x, `EMITIDO ${fechaCorta()}`, X0 + CW - MARGEN, yPie + 38, 3, true);

  return new Promise((res) => { try { cv.toBlob(res, 'image/png'); } catch { res(null); } });
};
