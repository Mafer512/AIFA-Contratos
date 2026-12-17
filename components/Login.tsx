import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, Mail, AlertTriangle, CheckCircle, Key, Eye, EyeOff, ShieldCheck, Info } from 'lucide-react';
import { supabase } from '../services/supabaseClient';
import { urlRetorno } from '../services/authLink';
import { nieveDeBienvenida } from '../utils/nieve';
import { correoDelEnlace, olvidarCorreoDelEnlace } from '../services/enlaceAcceso';

// Foto nocturna del AIFA, recortada para el panel y para la franja del celular.
const FOTO_PANEL = '/images/login-aifa-noche.webp';
const FOTO_CELULAR = '/images/login-aifa-noche-cel.webp';

// === COMPONENTE DE LOGO (IMAGEN PNG) ===
const AifaLogo = ({ className = "h-32 w-auto" }: { className?: string }) => (
  <img
    src="/images/aifa-logo.png"
    alt="Logotipo AIFA"
    className={className}
  />
);

type HighlightItem = {
  icon: React.ElementType;
  title: string;
};

const LOGIN_HIGHLIGHTS: HighlightItem[] = [
  {
    icon: ShieldCheck,
    title: 'Control Estratégico'
  },
  {
    icon: CheckCircle,
    title: 'Procesos Integrados'
  },
  {
    icon: Info,
    title: 'Insights Inteligentes'
  }
];

/** Lo que ve quien intenta entrar con una cuenta dada de baja. */
const CUENTA_DE_BAJA = {
  title: 'Cuenta dada de baja',
  detail: 'Esta cuenta ya no tiene acceso al sistema. Si crees que es un error, comunícate con el administrador.',
};

/** Lo que ve quien entra con una contraseña temporal que ya venció. */
const TEMPORAL_VENCIDA = {
  title: 'Tu contraseña temporal venció',
  detail: 'Ya no sirve. Pide a un superadmin que te dé otra.',
};

interface LoginProps {
  onLoginSuccess: () => void;
  externalSuccessMessage?: string;
  /** La sesión se cerró porque la cuenta fue dada de baja. */
  cuentaDadaDeBaja?: boolean;
  /** La sesión se cerró porque entró con una contraseña temporal vencida. */
  temporalVencida?: boolean;
}

const Login: React.FC<LoginProps> = ({ onLoginSuccess, externalSuccessMessage, cuentaDadaDeBaja, temporalVencida }) => {
  // Quien abre su pase de acceso llega con el correo ya escrito.
  const [email, setEmail] = useState(correoDelEnlace);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  // Restablecimiento de contraseña: se maneja aparte del envío del formulario
  // para no disparar la validación del campo de contraseña, que aquí sobra.
  const [isSendingReset, setIsSendingReset] = useState(false);

  // Estado para mensajes de error más detallados
  const [errorHeader, setErrorHeader] = useState('');
  const [errorDetail, setErrorDetail] = useState('');

  const [successMessage, setSuccessMessage] = useState('');
  const [successTitle, setSuccessTitle] = useState('Registro Exitoso');
  const [showApiKeyHelp, setShowApiKeyHelp] = useState(false);

  // En diciembre nieva unos segundos al aparecer esta pantalla y al entrar.
  useEffect(() => {
    nieveDeBienvenida();
    return nieveDeBienvenida;
  }, []);

  useEffect(() => {
    if (!externalSuccessMessage) return;
    setSuccessMessage(externalSuccessMessage);
    setSuccessTitle('Cuenta confirmada');
    setErrorHeader('');
    setErrorDetail('');
    setShowApiKeyHelp(false);
  }, [externalSuccessMessage]);

  useEffect(() => {
    if (!cuentaDadaDeBaja) return;
    setErrorHeader(CUENTA_DE_BAJA.title);
    setErrorDetail(CUENTA_DE_BAJA.detail);
    setSuccessMessage('');
  }, [cuentaDadaDeBaja]);

  useEffect(() => {
    if (!temporalVencida) return;
    setErrorHeader(TEMPORAL_VENCIDA.title);
    setErrorDetail(TEMPORAL_VENCIDA.detail);
    setSuccessMessage('');
  }, [temporalVencida]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorHeader('');
    setErrorDetail('');
    setSuccessMessage('');
    setShowApiKeyHelp(false);

    const normalizedEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) throw error;

      if (data.session) {
        olvidarCorreoDelEnlace();
        onLoginSuccess();
      }
    } catch (err: any) {
      console.error("Auth error full object:", err);

      const msg = err.message || '';
      const msgLower = msg.toLowerCase();

      if (msgLower.includes("invalid api key") || msgLower.includes("jwt")) {
        setErrorHeader("Error de Configuración");
        setErrorDetail("La API Key de Supabase es inválida o ha expirado.");
        setShowApiKeyHelp(true);
      } else if (msgLower.includes("invalid login credentials")) {
        setErrorHeader("Credenciales Inválidas");
        setErrorDetail("La contraseña es incorrecta o no ha confirmado su correo electrónico todavía. Por favor, busque el correo de confirmación en su bandeja de entrada o Spam. Si le dieron una contraseña temporal, revise en su pase cuándo vence: si ya venció, pida otra.");
      } else if (msgLower.includes("banned")) {
        setErrorHeader(CUENTA_DE_BAJA.title);
        setErrorDetail(CUENTA_DE_BAJA.detail);
      } else if (msgLower.includes("user already registered")) {
        setErrorHeader("Usuario Existente");
        setErrorDetail("Este correo electrónico ya está registrado. Por favor, inicie sesión.");
      } else if (msgLower.includes("rate limit")) {
        setErrorHeader("Demasiados intentos");
        setErrorDetail("Por favor espere unos momentos antes de intentar de nuevo.");
      } else {
        setErrorHeader("Error de Autenticación");
        setErrorDetail(msg || 'Ocurrió un error inesperado. Verifique su conexión.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * "Olvidé mi contraseña": manda el correo de restablecimiento a la dirección
   * escrita arriba.
   *
   * El acuse es el mismo exista o no la cuenta, y es a propósito: si dijera
   * "ese correo no está registrado", cualquiera podría usar esta pantalla para
   * averiguar quién tiene cuenta en el sistema.
   */
  const handleForgotPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();

    setErrorHeader('');
    setErrorDetail('');
    setSuccessMessage('');
    setShowApiKeyHelp(false);

    if (!normalizedEmail) {
      setErrorHeader('Falta tu correo');
      setErrorDetail('Escribe tu correo en el campo de arriba y vuelve a pulsar "¿Olvidaste tu contraseña?".');
      return;
    }

    setIsSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: urlRetorno(),
      });
      if (error) throw error;

      setSuccessTitle('Revisa tu correo');
      setSuccessMessage(`Si ${normalizedEmail} tiene una cuenta, le llegará un enlace para crear una contraseña nueva. Revisa también la carpeta de Spam.`);
    } catch (err: any) {
      console.error('Error enviando restablecimiento:', err);
      const msgLower = (err?.message ?? '').toLowerCase();
      if (msgLower.includes('rate limit')) {
        setErrorHeader('Demasiados intentos');
        setErrorDetail('Ya se enviaron varios correos. Espera unos minutos antes de volver a intentarlo.');
      } else {
        setErrorHeader('No se pudo enviar el correo');
        setErrorDetail(err?.message ?? 'Intenta de nuevo en unos momentos.');
      }
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0B3A2A] via-[#072619] to-[#04140D] p-4 md:p-0 font-sans">
      <div className="flex w-full max-w-6xl bg-white rounded-3xl shadow-2xl overflow-hidden md:min-h-[min(720px,100vh)]">

        {/* ─── LEFT PANEL: el AIFA de noche ────────────────────── */}
        <div className="hidden md:flex w-[52%] relative flex-col text-white text-center overflow-hidden bg-[#04140D]">
          <style>{`
            @keyframes loginFotoAcercar {
              from { transform: scale(1.08); }
              to   { transform: scale(1); }
            }
            .login-foto { animation: loginFotoAcercar 14s ease-out both; }
            @media (prefers-reduced-motion: reduce) { .login-foto { animation: none; } }
          `}</style>
          <div
            className="login-foto absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${FOTO_PANEL})` }}
            aria-hidden="true"
          />
          {/* Verde institucional arriba y abajo, para que se lea el texto */}
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to bottom, rgba(3,24,16,0.88) 0%, rgba(4,32,21,0.72) 36%, rgba(4,32,21,0.08) 54%, rgba(4,32,21,0.35) 70%, rgba(3,20,13,0.94) 100%)' }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col items-center justify-between flex-1 py-10 px-6 lg:px-10">
            <div className="flex flex-col items-center gap-6 w-full">
              <div className="px-6 py-4 bg-white rounded-2xl shadow-2xl w-full max-w-[230px] flex justify-center">
                <AifaLogo className="h-24 w-full object-contain" />
              </div>
              <h1 className="text-3xl lg:text-[2.2rem] font-black tracking-[0.2em] pl-[0.2em] text-white drop-shadow-lg leading-tight">
                AIFA<br />
                <span className="text-[#D9B480]">CONTRATOS</span>
              </h1>
            </div>

            <div className="w-full max-w-md">
              <div className="grid grid-cols-3 gap-2">
                {LOGIN_HIGHLIGHTS.map((item) => (
                  <div key={item.title} className="flex flex-col items-center gap-2">
                    <div className="h-10 w-10 rounded-xl bg-[#0F4C3A]/80 border border-[#D9B480]/50 flex items-center justify-center">
                      <item.icon className="h-5 w-5 text-[#D9B480]" />
                    </div>
                    <span className="text-xs font-semibold text-white leading-snug">{item.title}</span>
                  </div>
                ))}
              </div>
              <div className="h-px my-5 bg-gradient-to-r from-transparent via-[#D9B480]/60 to-transparent" />
              <p className="text-xs text-white/80">Aeropuerto Internacional Felipe Ángeles</p>
              <p className="text-[11px] text-white/60 mt-1">Transparencia · Control · Impacto</p>
            </div>
          </div>
        </div>

        {/* ─── RIGHT PANEL (form) ──────────────────────────────── */}
        <div className="w-full md:w-[48%] bg-white flex flex-col justify-center relative">

          {/* Top accent bar */}
          <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#0F4C3A] via-[#1a7a5e] to-[#B38E5D]" />

          {/* Celular: la misma foto en una franja, con el logo encima */}
          <div
            className="md:hidden h-44 mt-1 flex items-center justify-center bg-[#04140D] bg-cover bg-center"
            style={{ backgroundImage: `linear-gradient(rgba(4,32,21,0.35), rgba(4,32,21,0.35)), url(${FOTO_CELULAR})` }}
          >
            <div className="bg-white shadow-xl rounded-2xl px-6 py-3">
              <AifaLogo className="h-20 w-auto" />
            </div>
          </div>

          <div className="px-8 xl:px-14 py-8 md:py-10 flex flex-col justify-center flex-1">
            <div className="max-w-sm mx-auto w-full">

              {/* Header */}
              <div className="mb-8 space-y-2">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0F4C3A]/10 text-[#0F4C3A] text-[10px] font-black uppercase tracking-[0.4em] border border-[#0F4C3A]/20">
                  Acceso AIFA
                </div>
                <h2 className="text-[1.9rem] font-extrabold text-slate-900 tracking-tight leading-snug mt-3">
                  Bienvenido de nuevo
                </h2>
                <p className="text-slate-500 text-sm leading-relaxed">
                  Ingresa con tus credenciales para consultar contratos, pagos y observaciones.
                </p>
              </div>

              {showApiKeyHelp && (
                <div className="mb-5 bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900">
                  <p className="font-semibold flex items-center gap-2 uppercase tracking-[0.2em]"><Key className="h-4 w-4"/> Verifique API Key</p>
                  <p className="text-xs mt-1 leading-snug text-amber-800/90">Asegúrese de que la clave en <code className="bg-white px-1.5 py-0.5 rounded-md border border-amber-200/70">supabaseClient.ts</code> sea correcta.</p>
                </div>
              )}

              <form onSubmit={handleAuth} className="space-y-5">

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.35em] mb-2">Correo</label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-[#0F4C3A] transition-colors" />
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#0F4C3A] focus:ring-2 focus:ring-[#0F4C3A]/12 outline-none transition-all placeholder:text-slate-400"
                      placeholder="correo@ejemplo.com" required />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.35em] mb-2">Contraseña</label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-[#0F4C3A] transition-colors" />
                    <input type={showPassword ? "text" : "password"} autoFocus={!!correoDelEnlace()} value={password} onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-11 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#0F4C3A] focus:ring-2 focus:ring-[#0F4C3A]/12 outline-none transition-all [&::-ms-reveal]:hidden [&::-webkit-credentials-auto-fill-button]:hidden placeholder:text-slate-400"
                      placeholder="••••••••" required minLength={6} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F4C3A] transition-colors">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="flex justify-end mt-2">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={isSendingReset || isLoading}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F4C3A] disabled:opacity-60 transition-colors"
                    >
                      {isSendingReset
                        ? <div className="animate-spin rounded-full h-3 w-3 border-2 border-slate-300 border-t-[#0F4C3A]" />
                        : <Key className="h-3.5 w-3.5" />}
                      {isSendingReset ? 'Enviando...' : '¿Olvidaste tu contraseña?'}
                    </button>
                  </div>
                </div>

                {errorHeader && (
                  <div className="bg-red-50 p-4 rounded-xl border border-red-100">
                    <div className="flex items-center gap-2 text-red-700 font-bold text-sm mb-1">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0" /><span>{errorHeader}</span>
                    </div>
                    <p className="text-red-600 text-xs ml-6 leading-relaxed">{errorDetail}</p>
                  </div>
                )}

                {successMessage && (
                  <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-white to-emerald-50 p-4 shadow-sm">
                    <div className="absolute -top-10 -right-10 h-24 w-24 bg-emerald-200/40 blur-3xl" aria-hidden="true" />
                    <div className="relative flex items-start gap-3">
                      <div className="h-9 w-9 flex items-center justify-center rounded-full bg-emerald-100 text-emerald-600 flex-shrink-0">
                        <CheckCircle className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-emerald-800 tracking-wide uppercase">{successTitle}</h4>
                        <p className="text-emerald-700 text-xs leading-relaxed mt-1">{successMessage}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Submit button */}
                <button type="submit" disabled={isLoading}
                  className="group w-full mt-1 py-4 bg-[#0F4C3A] hover:bg-[#0d3f30] disabled:opacity-70 text-white font-bold rounded-2xl transition-all duration-200 shadow-lg shadow-[#0F4C3A]/25 hover:shadow-[#0F4C3A]/40 flex justify-center items-center gap-3 uppercase tracking-[0.35em] text-sm">
                  {isLoading ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/40 border-t-white" />
                      Procesando
                    </>
                  ) : (
                    <>
                      Ingresar
                      <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>
              </form>

              {/* Ya no hay alta propia: las cuentas las crea un administrador
                  desde Accesos → Usuarios. */}
              <div className="mt-8 pt-5 border-t border-slate-100 text-center">
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                  <ShieldCheck className="h-3.5 w-3.5 flex-shrink-0" />
                  ¿Necesitas una cuenta? Solicítala a un administrador del sistema.
                </p>
              </div>

            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Login;
