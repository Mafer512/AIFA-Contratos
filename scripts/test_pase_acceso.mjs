// Pase de acceso que se manda al crear una cuenta o restablecer la contraseña.
//   node --experimental-strip-types scripts/test_pase_acceso.mjs
import {
  mensajePase, enlacesPase, urlEntrada, leerCorreoDelEnlace, sitio, telefono, nombreArchivo, barras, pasos, etiquetaPassword, asuntoPase,
} from '../utils/paseAcceso.ts';
import { matrizQR } from '../utils/paseImagen.ts';
import { nombresDeVistas, TODAS_LAS_VISTAS } from '../utils/vistas.ts';

let fallos = 0;
const ok = (nombre, real, esperado) => {
  const bien = JSON.stringify(real) === JSON.stringify(esperado);
  if (!bien) fallos++;
  console.log(`${bien ? 'OK  ' : 'FALLA'} ${nombre}${bien ? '' : ` → ${JSON.stringify(real)} (esperado ${JSON.stringify(esperado)})`}`);
};

const BASE = 'https://contratos.ejemplo.mx/';
const CLAVE = 'K7*m_Qx&9#a?';
const alta = { tipo: 'alta', nombre: 'José Pérez García', correo: 'jose.perez+x@aifa.mx', password: CLAVE, rol: 'Operador', vistas: '2 de 18 vistas', vence: '24 de dic, 10:00' };
const temporal = { ...alta, tipo: 'temporal', vence: '18 de dic, 14:30' };
const definitiva = { ...alta, tipo: 'definitiva', vence: undefined };
const altaSinMarca = { ...alta, vence: undefined };

// ── Mensaje ──
const m = mensajePase(alta, BASE, true);
ok('saluda por su nombre', m.includes('Hola, José. Ya tienes cuenta en la plataforma.'), true);
ok('trae correo y contraseña tal cual', [m.includes('Correo: jose.perez+x@aifa.mx\n'), m.includes(`Contraseña temporal: ${CLAVE}\n`)], [true, true]);
ok('dice su acceso', m.includes('Acceso: Operador · 2 de 18 vistas'), true);
ok('sólo en los chats el título va en negritas', [m.includes('*Acceso a AIFA'), mensajePase(alta, BASE, true, 'chat').includes('*Acceso a AIFA Contratos*')], [false, true]);
for (const d of [alta, temporal, definitiva]) {
  const s = mensajePase(d, BASE, false) + JSON.stringify(Object.values(enlacesPase(d, BASE, false, '5512345678', 'a@b.mx')).map(decodeURIComponent));
  ok(`${d.tipo}: contraseña aparte → no sale en ningún lado`, [s.includes(CLAVE), s.includes('por separado')], [false, true]);
}
const t = mensajePase(temporal, BASE, true);
ok('temporal: dice cuándo vence y que pedirá otra', [t.includes('Vence: 18 de dic, 14:30'), t.includes('se abrirá una ventana para que crees tu propia contraseña')], [true, true]);
ok('alta: igual, y ya no manda a «¿Olvidaste…?»', [m.includes('Vence: 24 de dic'), m.includes('se abrirá una ventana'), m.includes('Olvidaste')], [true, true, false]);
const s = mensajePase(altaSinMarca, BASE, true);
ok('si no quedó marcada no promete la ventana', [s.includes('ventana'), s.includes('Vence'), pasos(altaSinMarca)[2]], [false, false, '¡Listo! Ya puedes trabajar']);
ok('definitiva: no la llama temporal', [mensajePase(definitiva, BASE, true).includes('temporal'), etiquetaPassword(definitiva)], [false, 'Contraseña']);
ok('asunto según el caso', [asuntoPase(alta), asuntoPase(temporal)], ['Tu acceso a AIFA Contratos', 'Tu nueva contraseña de AIFA Contratos']);
ok('tres pasos siempre', [alta, temporal, definitiva].map((d) => pasos(d).length), [3, 3, 3]);
ok('sin nombre no queda un hueco', mensajePase({ ...alta, nombre: '' }, BASE, true).includes('Hola. Ya tienes'), true);

// ── Enlace y QR ──
const url = urlEntrada(BASE, alta.correo);
ok('el enlace lleva el correo, nunca la contraseña', [url, url.includes(CLAVE)], [`${BASE}?correo=jose.perez%2Bx%40aifa.mx`, false]);
ok('ida y vuelta, y la dirección queda limpia', leerCorreoDelEnlace(`${url}&x=1#y`), { correo: alta.correo, limpia: '/?x=1#y' });
ok('sin el dato no toca nada', leerCorreoDelEnlace(`${BASE}#access_token=abc&type=recovery`), null);
ok('lo que no es correo se descarta', ['<script>alert(1)</script>@a.b', 'hola', `${'a'.repeat(200)}@a.mx`].map((v) => leerCorreoDelEnlace(`${BASE}?correo=${encodeURIComponent(v)}`).correo), ['', '', '']);
const qr = matrizQR(url);
ok('QR cuadrado y con sus tres esquinas', [qr.every((f) => f.length === qr.length), qr[0][0], qr[0][qr.length - 1], qr[qr.length - 1][0], qr[qr.length - 1][qr.length - 1] !== undefined], [true, true, true, true, true]);
ok('dirección legible', sitio(BASE), 'contratos.ejemplo.mx');

// ── Medios ──
const e = enlacesPase(alta, BASE, true, '55 1234 5678', 'jose@aifa.mx');
ok('celular de 10 dígitos lleva lada 52', [telefono('55 1234 5678'), telefono('+1 (555) 123-4567'), telefono('')], ['525512345678', '15551234567', '']);
ok('WhatsApp al celular, o a elegir contacto', [e.whatsapp.startsWith('https://wa.me/525512345678?text='), enlacesPase(alta, BASE, true, '', '').whatsapp.startsWith('https://wa.me/?text=')], [true, true]);
ok('los símbolos de la contraseña sobreviven en el enlace', new URL(e.whatsapp).searchParams.get('text').includes(CLAVE), true);
ok('Outlook: destinatario y contraseña completos', [new URL(e.outlook).searchParams.get('to'), new URL(e.outlook).searchParams.get('body').includes(CLAVE)], ['jose@aifa.mx', true]);
ok('Teams sólo con un correo válido', [e.teams.includes('users=jose%40aifa.mx'), enlacesPase(alta, BASE, true, '', 'jose').teams], [true, '']);
ok('nombre de la imagen', nombreArchivo(alta), 'pase-acceso-jose.perez-x.png');
ok('barras iguales para la misma persona', [JSON.stringify(barras('a@b', 9)) === JSON.stringify(barras('a@b', 9)), barras('a@b', 50).every((n) => n >= 1 && n <= 4)], [true, true]);

// ── Vistas con nombre ──
ok('todas las vistas: sin lista', [nombresDeVistas(null), nombresDeVistas(TODAS_LAS_VISTAS)], [[], []]);
ok('con año cuando hace falta', nombresDeVistas(['ppi', '2026.resumen', '2026.pagos', 'reportes.paaas']), ['2026 · Resumen', 'Pagos 2026', 'PAAAS', 'P.P.I.']);

console.log(fallos ? `\n${fallos} FALLAS` : '\nTODO OK');
process.exit(fallos ? 1 : 0);
