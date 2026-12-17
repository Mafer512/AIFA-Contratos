// Pase de acceso: lo que se le manda a una persona para que entre al sistema
// cuando se le crea la cuenta o se le restablece la contraseña.
//
// Aquí sólo va lo que se puede probar sin pantalla: el mensaje, los enlaces a
// cada medio y la dirección que abre el login con su correo ya escrito. La
// imagen se dibuja en utils/paseImagen.ts y la ventana es
// components/PaseAcceso.tsx.

/**
 * alta        cuenta nueva: al entrar le pide la suya.
 * temporal    restablecida por 24 horas: al entrar le pide la suya.
 * definitiva  restablecida y se queda así.
 */
export type TipoPase = 'alta' | 'temporal' | 'definitiva';

export interface DatosPase {
  tipo: TipoPase;
  nombre: string;
  correo: string;
  password: string;
  /** "Operador", "Administrador"… */
  rol?: string;
  /** "Todas las vistas", "3 de 18 vistas"… */
  vistas?: string;
  /** Las vistas por su nombre, cuando no son todas. */
  listaVistas?: string[];
  /** Área o persona cuyos servicios ve; vacío si ve todos. */
  servicios?: string;
  /**
   * Cuándo deja de servir, ya escrito: "18 de dic, 14:30". Si lo trae, al
   * entrar el sistema abre la ventana para escoger la suya.
   */
  vence?: string;
}

export type Canal = 'whatsapp' | 'correo' | 'outlook' | 'teams' | 'telegram' | 'sms';

const PARAMETRO = 'correo';
const MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

export const primerNombre = (n: string): string => n.trim().split(/\s+/)[0] ?? '';

export const fechaCorta = (d: Date = new Date()): string =>
  `${String(d.getDate()).padStart(2, '0')} ${MESES[d.getMonth()]} ${d.getFullYear()}`;

/** La dirección del login con el correo ya escrito. Nunca lleva la contraseña. */
export const urlEntrada = (base: string, correo: string): string =>
  `${base}?${PARAMETRO}=${encodeURIComponent(correo)}`;

/** "https://contratos.opn-nlu.com/" → "contratos.opn-nlu.com" */
export const sitio = (base: string): string => base.replace(/^https?:\/\//, '').replace(/\/$/, '');

/**
 * Lee el correo con el que llegó alguien desde su pase y devuelve también la
 * dirección limpia. Sólo se acepta algo con forma de correo: lo que venga en
 * la dirección lo pudo escribir cualquiera.
 */
export const leerCorreoDelEnlace = (href: string): { correo: string; limpia: string } | null => {
  let url: URL;
  try { url = new URL(href); } catch { return null; }
  if (!url.searchParams.has(PARAMETRO)) return null;
  const v = (url.searchParams.get(PARAMETRO) ?? '').trim().toLowerCase();
  url.searchParams.delete(PARAMETRO);
  return { correo: v.length <= 120 && esCorreo(v) ? v : '', limpia: `${url.pathname}${url.search}${url.hash}` };
};

export const esCorreo = (v: string): boolean => /^[^@\s<>"']+@[^@\s<>"']+\.[^@\s<>"']+$/.test(v);

export const etiquetaPassword = (d: DatosPase): string =>
  d.tipo === 'definitiva' ? 'Contraseña' : 'Contraseña temporal';

/** Los tres pasos que lleva el pase. */
export const pasos = (d: DatosPase): string[] => [
  'Escanea el código o entra a',
  'Escribe tu correo y tu contraseña',
  d.vence ? 'Crea tu propia contraseña en la ventana que se abre' : '¡Listo! Ya puedes trabajar',
];

/**
 * El texto que se manda. En los chats el título va en negritas; los datos
 * nunca llevan formato porque la contraseña puede traer * o _.
 */
export const mensajePase = (d: DatosPase, base: string, conPassword: boolean, formato: 'chat' | 'plano' = 'plano'): string => {
  const titulo = 'Acceso a AIFA Contratos';
  const nombre = primerNombre(d.nombre);
  const l = [
    `✈️ ${formato === 'chat' ? `*${titulo}*` : titulo}`,
    '',
    `Hola${nombre ? `, ${nombre}` : ''}. ${d.tipo === 'alta' ? 'Ya tienes cuenta en la plataforma.' : 'Se restableció tu contraseña de la plataforma.'}`,
    '',
    `🌐 Entra aquí: ${urlEntrada(base, d.correo)}`,
    `👤 Correo: ${d.correo}`,
    conPassword
      ? `🔑 ${etiquetaPassword(d)}: ${d.password}`
      : `🔑 Tu ${etiquetaPassword(d).toLowerCase()} te la mando por separado.`,
  ];
  if (d.vence) l.push(`⏳ Vence: ${d.vence}`);
  if (d.vence) l.push('', 'Al entrar se abrirá una ventana para que crees tu propia contraseña.');
  const acceso = [d.rol, d.vistas].filter(Boolean).join(' · ');
  if (acceso) l.push('', `Acceso: ${acceso}`);
  return l.join('\n');
};

export const asuntoPase = (d: DatosPase): string =>
  d.tipo === 'alta' ? 'Tu acceso a AIFA Contratos' : 'Tu nueva contraseña de AIFA Contratos';

/** Sólo dígitos, con la lada 52 si es un celular de México a 10 dígitos. */
export const telefono = (v: string): string => {
  const t = v.replace(/\D/g, '');
  return t.length === 10 ? `52${t}` : t;
};

/** El enlace de cada medio con el mensaje ya puesto. '' = falta un dato. */
export const enlacesPase = (d: DatosPase, base: string, conPassword: boolean, tel: string, correo: string): Record<Canal, string> => {
  const chat = encodeURIComponent(mensajePase(d, base, conPassword, 'chat'));
  const plano = encodeURIComponent(mensajePase(d, base, conPassword, 'plano'));
  const asunto = encodeURIComponent(asuntoPase(d));
  const t = telefono(tel);
  const c = esCorreo(correo.trim()) ? encodeURIComponent(correo.trim()) : '';
  return {
    whatsapp: `https://wa.me/${t}?text=${chat}`,
    correo: `mailto:${c}?subject=${asunto}&body=${plano}`,
    outlook: `https://outlook.office.com/mail/deeplink/compose?${c ? `to=${c}&` : ''}subject=${asunto}&body=${plano}`,
    teams: c ? `https://teams.microsoft.com/l/chat/0/0?users=${c}&message=${plano}` : '',
    telegram: `https://t.me/share/url?url=${encodeURIComponent(urlEntrada(base, d.correo))}&text=${chat}`,
    sms: `sms:${t ? `+${t}` : ''}?&body=${plano}`,
  };
};

export const nombreArchivo = (d: DatosPase): string =>
  `pase-acceso-${(d.correo.split('@')[0] || 'aifa').replace(/[^\w.-]+/g, '-')}.png`;

/** Anchos de las barras del pie: de adorno, siempre las mismas para cada quien. */
export const barras = (semilla: string, n: number): number[] => {
  let h = 2166136261;
  for (let i = 0; i < semilla.length; i++) h = Math.imul(h ^ semilla.charCodeAt(i), 16777619);
  h >>>= 0;
  return Array.from({ length: n }, () => {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return 1 + (h % 4);
  });
};
