// Quien abre su pase de acceso (enlace o código QR) llega con ?correo=… y el
// login se lo pone ya escrito. Se lee una sola vez, al cargar, y se borra de la
// barra de direcciones para que no quede en el historial ni al compartirla.
import { leerCorreoDelEnlace } from '../utils/paseAcceso';

let correo = '';

if (typeof window !== 'undefined') {
  const leido = leerCorreoDelEnlace(window.location.href);
  if (leido) {
    correo = leido.correo;
    try { window.history.replaceState(window.history.state, '', leido.limpia); } catch { /* sin historial no pasa nada */ }
  }
}

export const correoDelEnlace = (): string => correo;

/** Ya entró: si luego cierra sesión, el login sale vacío como siempre. */
export const olvidarCorreoDelEnlace = (): void => { correo = ''; };
