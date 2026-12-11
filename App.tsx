import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import ResetPassword from './components/ResetPassword';
import ErrorBoundary from './components/ErrorBoundary';
import { Screen, User, UserRole, BeforeInstallPromptEvent } from './types';
import { supabase } from './services/supabaseClient';
import { authLink, esFlujoRecovery, alDetectarRecovery, limpiarRecovery } from './services/authLink';
import { startAccessSession, endAccessSession, touchAccessSession, forgetAccessSession } from './services/accessLog';

const INACTIVITY_TIMEOUT_MS  = 10 * 60 * 1000; // 10 min → auto logout
const INACTIVITY_WARNING_MS  =  8 * 60 * 1000; //  8 min → show warning
const WARNING_COUNTDOWN_SECS = 120;             //  2 min countdown

const App: React.FC = () => {
  const [currentScreen, setCurrentScreen] = useState<Screen>(
    esFlujoRecovery() ? Screen.RESET_PASSWORD : Screen.LOGIN
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!esFlujoRecovery());
  // Mientras esté en pie, syncSession no puede mandar a nadie al dashboard: la
  // sesión que abre el enlace sirve sólo para cambiar la contraseña.
  const recoveryRef = useRef(esFlujoRecovery());
  const [recoveryLinkError, setRecoveryLinkError] = useState<string | null>(authLink.error);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [cuentaDeBaja, setCuentaDeBaja] = useState(false);
  // Contraseña temporal: hasta cuándo vale la que trae, o que ya venció.
  const [temporalVence, setTemporalVence] = useState<string | null>(null);
  const [temporalVencida, setTemporalVencida] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [isStandaloneMode, setIsStandaloneMode] = useState(false);
  const forceLoginRef = useRef(false);
  const authTimeoutRef = useRef<number | null>(null);

  // ── Inactivity timeout ─────────────────────────────────────────────────
  const [inactivityWarning, setInactivityWarning] = useState(false);
  const [inactivityCountdown, setInactivityCountdown] = useState(WARNING_COUNTDOWN_SECS);
  const inactivityLogoutTimerRef  = useRef<number | null>(null);
  const inactivityWarningTimerRef = useRef<number | null>(null);
  const inactivityCountdownRef    = useRef<number | null>(null);
  const lastActivityThrottleRef   = useRef(0);

  const clearInactivityTimers = useCallback(() => {
    if (inactivityLogoutTimerRef.current  !== null) { window.clearTimeout(inactivityLogoutTimerRef.current);  inactivityLogoutTimerRef.current  = null; }
    if (inactivityWarningTimerRef.current !== null) { window.clearTimeout(inactivityWarningTimerRef.current); inactivityWarningTimerRef.current = null; }
    if (inactivityCountdownRef.current    !== null) { window.clearInterval(inactivityCountdownRef.current);   inactivityCountdownRef.current    = null; }
  }, []);

  const handleInactivityLogout = useCallback(async () => {
    clearInactivityTimers();
    setInactivityWarning(false);
    try { await endAccessSession('INACTIVIDAD'); } catch (_) {}
    try { await supabase.auth.signOut(); } catch (_) {}
    forceLoginRef.current = false;
    setCurrentUser(null);
    setCurrentScreen(Screen.LOGIN);
    setAuthNotice('Tu sesión fue cerrada por inactividad. Vuelve a iniciar sesión.');
    setLoading(false);
  }, [clearInactivityTimers]);

  const resetInactivityTimer = useCallback(() => {
    if (currentScreen !== Screen.DASHBOARD) return;
    const now = Date.now();
    // Throttle: only re-arm if > 5 s since last reset to avoid flooding
    if (now - lastActivityThrottleRef.current < 5_000) return;
    lastActivityThrottleRef.current = now;

    clearInactivityTimers();
    setInactivityWarning(false);
    setInactivityCountdown(WARNING_COUNTDOWN_SECS);

    inactivityWarningTimerRef.current = window.setTimeout(() => {
      setInactivityWarning(true);
      setInactivityCountdown(WARNING_COUNTDOWN_SECS);
      let secs = WARNING_COUNTDOWN_SECS;
      inactivityCountdownRef.current = window.setInterval(() => {
        secs -= 1;
        setInactivityCountdown(secs);
        if (secs <= 0) {
          if (inactivityCountdownRef.current !== null) window.clearInterval(inactivityCountdownRef.current);
        }
      }, 1_000);
    }, INACTIVITY_WARNING_MS);

    inactivityLogoutTimerRef.current = window.setTimeout(() => {
      handleInactivityLogout();
    }, INACTIVITY_TIMEOUT_MS);
  }, [currentScreen, clearInactivityTimers, handleInactivityLogout]);

  // Red de seguridad del restablecimiento.
  //
  // Si Supabase avisó de PASSWORD_RECOVERY antes de que React montara —que es
  // lo normal, porque lo emite mientras se inicializa—, el aviso quedó guardado
  // en authLink. Aquí se recoge, y de paso se queda escuchando por si llega
  // mientras la pantalla ya está en pie. Sin esto, la persona acababa dentro
  // del dashboard con su contraseña vieja intacta.
  useEffect(() => {
    const entrarEnRecuperacion = () => {
      recoveryRef.current = true;
      setCurrentScreen(Screen.RESET_PASSWORD);
      setLoading(false);
    };

    if (esFlujoRecovery()) entrarEnRecuperacion();
    return alDetectarRecovery(entrarEnRecuperacion);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const scheduleAuthFallback = () => {
      if (authTimeoutRef.current !== null) {
        window.clearTimeout(authTimeoutRef.current);
      }
      authTimeoutRef.current = window.setTimeout(() => {
        if (!isMounted) return;
        console.warn('Auth initialization excedió el tiempo límite, mostrando pantalla de inicio.');
        forceLoginRef.current = false;
        setCurrentUser(null);
        setCurrentScreen(Screen.LOGIN);
        setAuthNotice('No se pudo recuperar la sesión automáticamente. Puedes iniciar sesión manualmente.');
        setLoading(false);
      }, 12000);
    };

    const clearAuthFallback = () => {
      if (authTimeoutRef.current !== null) {
        window.clearTimeout(authTimeoutRef.current);
        authTimeoutRef.current = null;
      }
    };

    const url = new URL(window.location.href);

    // authLink leyó esto antes de que Supabase borrara el hash; leerlo otra vez
    // aquí ya no serviría de nada.
    const isSignupConfirmation = authLink.signup;

    if (isSignupConfirmation) {
      forceLoginRef.current = true;
      setAuthNotice('¡Tu correo fue confirmado con éxito! Ya puedes acceder al sistema.');
      setCurrentScreen(Screen.LOGIN);
      setCurrentUser(null);
      setLoading(false);
      clearAuthFallback();

      const cleanUrl = `${url.origin}${url.pathname}`;
      window.setTimeout(() => {
        window.history.replaceState({}, document.title, cleanUrl);
      }, 0);
    }

    scheduleAuthFallback();

    const initAuth = async () => {
      if (forceLoginRef.current) return;
      if (recoveryRef.current || esFlujoRecovery()) { clearAuthFallback(); setLoading(false); return; }

      try {
        const { data, error } = await supabase.auth.getSession();

        if (!isMounted) return;

        if (error) {
          console.error('Error obteniendo sesión inicial:', error);
          forceLoginRef.current = false;
          setCurrentUser(null);
          setCurrentScreen(Screen.LOGIN);
          setLoading(false);
          clearAuthFallback();
          return;
        }

        clearAuthFallback();
        syncSession(data.session);
      } catch (error) {
        console.error('Excepción durante initAuth:', error);
        if (!isMounted) return;
        forceLoginRef.current = false;
        setCurrentUser(null);
        setCurrentScreen(Screen.LOGIN);
        setLoading(false);
        clearAuthFallback();
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (_event === 'PASSWORD_RECOVERY') {
        recoveryRef.current = true;
        setCurrentScreen(Screen.RESET_PASSWORD);
        setLoading(false);
        clearAuthFallback();
        return;
      }

      if (forceLoginRef.current) {
        if (session) {
          try {
            await supabase.auth.signOut();
          } catch (error) {
            console.error('Error closing confirmation session:', error);
          }
          return;
        }
        setCurrentUser(null);
        setCurrentScreen(Screen.LOGIN);
        setLoading(false);
        forceLoginRef.current = false;
        clearAuthFallback();
        return;
      }

      clearAuthFallback();
      syncSession(session);
    });

    return () => {
      isMounted = false;
      clearAuthFallback();
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const checkStandaloneMode = () => {
      const isStandaloneDisplay = window.matchMedia('(display-mode: standalone)').matches;
      const nav = window.navigator as Navigator & { standalone?: boolean };
      const isIOSStandalone = nav.standalone === true;
      setIsStandaloneMode(isStandaloneDisplay || isIOSStandalone);
    };

    checkStandaloneMode();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      setIsStandaloneMode(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleDisplayModeChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleDisplayModeChange);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      setInstallPromptEvent(promptEvent);
      setShowInstallPrompt(true);
    };

    const handleAppInstalled = () => {
      setInstallPromptEvent(null);
      setShowInstallPrompt(false);
      setIsStandaloneMode(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleDisplayModeChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(handleDisplayModeChange);
      }
    };
  }, []);

  const syncSession = async (session: Session | null) => {
    if (authTimeoutRef.current !== null) {
      window.clearTimeout(authTimeoutRef.current);
      authTimeoutRef.current = null;
    }

    if (!session) {
      // Sin sesión no hay a quién registrarle el latido.
      forgetAccessSession();
      setCurrentUser(null);
      setCurrentScreen(Screen.LOGIN);
      setLoading(false);
      return;
    }

    // El enlace del correo también abre sesión. Si se dejara pasar, la persona
    // entraría al sistema sin haber cambiado nada y su contraseña seguiría
    // siendo la que no recuerda.
    if (recoveryRef.current || esFlujoRecovery()) {
      recoveryRef.current = true;
      setCurrentScreen(Screen.RESET_PASSWORD);
      setLoading(false);
      return;
    }

    const { user } = session;
    const meta = user.user_metadata ?? {};

    let fullName = meta.full_name || user.email?.split('@')[0] || 'Usuario';
    // El rol sólo sale de profiles. user_metadata lo escribe el navegador al
    // registrarse, así que leerlo de ahí dejaba a cualquiera presentarse como
    // ADMIN. Sin perfil válido, la cuenta entra con lo mínimo: solo lectura.
    let role: UserRole = UserRole.VIEWER;
    let responsable: string | null = null;
    let isSuperAdmin = false;
    let avatar: string | undefined;
    let modulos: string[] | null = null;
    let areaAuditoria = false;

    try {
      const leerPerfil = (columnas: string) => supabase
        .schema('public')
        .from('profiles')
        .select(columnas)
        .eq('id', user.id)
        .maybeSingle<{ full_name: string | null; role: string | null; responsable: string | null; is_superadmin?: boolean; baja_at?: string | null; photo_url?: string | null; modulos?: string[] | null; area_auditoria?: boolean }>();

      // Sin las migraciones del superadmin o de bajas, esas columnas no
      // existen y PostgREST rechazaría el select entero: todos entrarían como
      // Solo lectura. Por eso se reintenta con menos columnas (42703).
      let { data: profile, error } = await leerPerfil('full_name, role, responsable, is_superadmin, baja_at, photo_url, modulos, area_auditoria');
      for (const cols of ['full_name, role, responsable, is_superadmin, baja_at, photo_url', 'full_name, role, responsable, is_superadmin, baja_at', 'full_name, role, responsable, is_superadmin', 'full_name, role, responsable']) {
        if (error?.code !== '42703') break;
        ({ data: profile, error } = await leerPerfil(cols));
      }

      if (error) {
        console.error('Error fetching profile data:', error.message);
      }

      // Dada de baja con una sesión que seguía viva (el bloqueo impide volver
      // a entrar, pero no tumba un token ya emitido): fuera, con el porqué.
      if (profile?.baja_at) {
        setCuentaDeBaja(true);
        try { await supabase.auth.signOut(); } catch (_) {}
        setCurrentUser(null);
        setCurrentScreen(Screen.LOGIN);
        setLoading(false);
        return;
      }

      if (profile) {
        if (profile.full_name && typeof profile.full_name === 'string') {
          fullName = profile.full_name;
        }

        if (profile.role) {
          const normalizedRole = String(profile.role).toUpperCase();
          const validRoles = Object.values(UserRole) as string[];
          if (validRoles.includes(normalizedRole)) {
            role = normalizedRole as UserRole;
          }
        }

        responsable = profile.responsable ?? null;
        isSuperAdmin = role === UserRole.ADMIN && profile.is_superadmin === true;
        avatar = profile.photo_url || undefined;
        // Sin la migración de permisos estas columnas no llegan: todas las
        // vistas y nadie captura en Auditoría (la base tampoco lo dejaría).
        modulos = Array.isArray(profile.modulos) ? profile.modulos : null;
        areaAuditoria = profile.area_auditoria === true;
      }
    } catch (error) {
      console.error('Unexpected error fetching profile:', error);
    }

    // Entró con la contraseña temporal que le dio un superadmin: antes de
    // pasar escoge la suya. Si ya venció, la base la invalida en ese momento y
    // aquí se le saca con el porqué. Sin la migración la función no existe y
    // se entra como siempre.
    try {
      const { data: temporal } = await supabase.rpc('revisar_mi_password_temporal');
      if (temporal?.pendiente) {
        if (temporal.vencida) {
          setTemporalVencida(true);
          try { await supabase.auth.signOut(); } catch (_) {}
          setCurrentUser(null);
          setCurrentScreen(Screen.LOGIN);
          setLoading(false);
          return;
        }
        setTemporalVence(String(temporal.vence));
        setCurrentScreen(Screen.PASSWORD_TEMPORAL);
        setLoading(false);
        return;
      }
    } catch (error) {
      console.error('No se pudo revisar la contraseña temporal:', error);
    }
    setTemporalVence(null);

    const appUser: User = {
      id: user.id,
      email: user.email || '',
      name: fullName,
      role,
      responsable,
      isSuperAdmin,
      avatar,
      modulos,
      areaAuditoria,
    };

    setCurrentUser(appUser);
    setCurrentScreen(Screen.DASHBOARD);
    setAuthNotice(null);
    setCuentaDeBaja(false);
    setTemporalVencida(false);
    setLoading(false);

    // Bitácora de accesos. Va sin await: si Supabase tarda, el dashboard ya
    // está en pantalla y no hay razón para hacerlo esperar por una bitácora.
    void startAccessSession(appUser);
  };

  /**
   * Fin del restablecimiento.
   *
   * Cierra la sesión temporal del enlace a propósito: obliga a estrenar la
   * contraseña nueva y confirma que quedó bien guardada, en vez de dejar a la
   * persona dentro sin haberla usado nunca.
   */
  const handleResetDone = async (mensaje: string) => {
    recoveryRef.current = false;
    limpiarRecovery();
    setRecoveryLinkError(null);

    try { await supabase.auth.signOut(); } catch (_) {}

    // Fuera el token del enlace, para que recargar no reabra esta pantalla.
    try {
      const url = new URL(window.location.href);
      window.history.replaceState({}, document.title, `${url.origin}${url.pathname}`);
    } catch (_) {}

    setCurrentUser(null);
    setAuthNotice(mensaje || null);
    setCurrentScreen(Screen.LOGIN);
    setLoading(false);
  };

  /**
   * Ya escogió su contraseña: a diferencia del enlace del correo, aquí sí
   * entra directo, porque acaba de demostrar que conocía la temporal.
   * syncSession vuelve a revisar con la base que ya no sea la temporal.
   */
  const handleTemporalDone = async () => {
    const { data } = await supabase.auth.getSession();
    await syncSession(data.session);
  };

  const handleLoginSuccess = () => {
    // This is primarily redundant with onAuthStateChange, but kept for manual flow if needed
    // The state listener will handle the screen switch.
  };

  const handleLogout = async () => {
    try {
      await endAccessSession('MANUAL');
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    } finally {
      forceLoginRef.current = false;
      setCurrentUser(null);
      setCurrentScreen(Screen.LOGIN);
      setAuthNotice(null);
      setLoading(false);
    }
  };

  const handleInstallClick = async () => {
    if (!installPromptEvent) return;
    try {
      await installPromptEvent.prompt();
      await installPromptEvent.userChoice;
    } catch (error) {
      console.error('Error al resolver la instalación PWA:', error);
    } finally {
      setShowInstallPrompt(false);
      setInstallPromptEvent(null);
    }
  };

  const handleDismissInstallPrompt = () => {
    setShowInstallPrompt(false);
  };

  // Start / stop inactivity monitoring based on screen
  useEffect(() => {
    if (currentScreen !== Screen.DASHBOARD) {
      clearInactivityTimers();
      setInactivityWarning(false);
      return;
    }
    const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click', 'wheel'] as const;
    const onActivity = () => resetInactivityTimer();
    EVENTS.forEach(ev => window.addEventListener(ev, onActivity, { passive: true }));
    // Arm the timer on mount
    lastActivityThrottleRef.current = 0; // force first arm
    resetInactivityTimer();
    return () => {
      EVENTS.forEach(ev => window.removeEventListener(ev, onActivity));
      clearInactivityTimers();
    };
  }, [currentScreen, resetInactivityTimer, clearInactivityTimers]);

  // Último latido de la bitácora al ocultar o cerrar la pestaña.
  //
  // No cierra la sesión: al ocultarse no sabemos si se van o sólo cambian de
  // pestaña. Sólo acerca last_seen_at al momento real, para que el tiempo en
  // línea no se quede corto por hasta un minuto cuando cierran el navegador
  // sin pasar por "Cerrar Sesión".
  useEffect(() => {
    if (currentScreen !== Screen.DASHBOARD) return;
    const onHide = () => touchAccessSession();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [currentScreen]);

  useEffect(() => {
    return () => {
      if (authTimeoutRef.current !== null) {
        window.clearTimeout(authTimeoutRef.current);
        authTimeoutRef.current = null;
      }
      clearInactivityTimers();
    };
  }, [clearInactivityTimers]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="flex flex-col items-center">
          {/* NEW CONTRACT-PLANE LOGO FOR LOADING SCREEN */}
          <svg viewBox="0 0 240 120" className="h-24 w-auto mb-6 opacity-80" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="goldGradLoad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#C5A065" />
                <stop offset="100%" stopColor="#997842" />
              </linearGradient>
              <linearGradient id="greenGradLoad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0F4C3A" />
                <stop offset="100%" stopColor="#082E23" />
              </linearGradient>
            </defs>
            <path d="M60 20 H 100 L 120 40 V 100 A 5 5 0 0 1 115 105 H 60 A 5 5 0 0 1 55 100 V 25 A 5 5 0 0 1 60 20" fill="white" stroke="url(#greenGradLoad)" strokeWidth="4"/>
            <path d="M100 20 V 40 H 120" fill="#E2E8F0" stroke="none" />
            <path d="M 90 90 C 110 90, 140 60, 160 50 L 190 45 L 180 55 L 165 60 L 195 75 L 185 85 L 150 75 C 130 85, 110 100, 90 90 Z" fill="url(#goldGradLoad)" stroke="white" strokeWidth="2"/>
          </svg>
          
          <div className="h-2 w-32 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-[#B38E5D] animate-[loading_1s_ease-in-out_infinite]"></div>
          </div>
          <style>{`
            @keyframes loading {
              0% { width: 0%; margin-left: 0; }
              50% { width: 100%; margin-left: 0; }
              100% { width: 0%; margin-left: 100%; }
            }
          `}</style>
        </div>
      </div>
    );
  }

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return m > 0 ? `${m}:${String(s).padStart(2, '0')} min` : `${s} segundos`;
  };

  return (
    <div className="antialiased text-slate-900">
      {currentScreen === Screen.RESET_PASSWORD && (
        <ResetPassword onDone={handleResetDone} linkError={recoveryLinkError} />
      )}
      {currentScreen === Screen.PASSWORD_TEMPORAL && (
        <ResetPassword onDone={handleTemporalDone} temporal={{ vence: temporalVence, onSalir: handleLogout }} />
      )}
      {currentScreen === Screen.LOGIN && (
        <Login onLoginSuccess={handleLoginSuccess} externalSuccessMessage={authNotice ?? undefined} cuentaDadaDeBaja={cuentaDeBaja} temporalVencida={temporalVencida} />
      )}
      {currentScreen === Screen.DASHBOARD && currentUser && (
        // Un fallo dentro del dashboard ya no puede borrar la aplicación
        // entera: se queda acotado aquí y se enseña qué pasó.
        <ErrorBoundary nombre="el panel">
          <Dashboard user={currentUser} onLogout={handleLogout} />
        </ErrorBoundary>
      )}

      {/* ── Inactivity warning modal ─────────────────────────────────── */}
      {inactivityWarning && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ backgroundColor: 'rgba(15,76,58,0.55)', backdropFilter: 'blur(4px)' }}
          aria-modal="true"
          role="dialog"
          aria-labelledby="inactivity-title"
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full mx-4 overflow-hidden">
            {/* Accent bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#0F4C3A] to-[#B38E5D]" />
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                  <svg className="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                </div>
                <div>
                  <h2 id="inactivity-title" className="text-base font-bold text-slate-800">¿Sigues ahí?</h2>
                  <p className="text-xs text-slate-500">Detectamos inactividad en tu sesión</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 mb-5">
                Por seguridad, la sesión se cerrará automáticamente en{' '}
                <span className="font-bold text-[#0F4C3A]">{formatCountdown(inactivityCountdown)}</span>
                {' '}si no hay actividad.
              </p>
              {/* Countdown progress bar */}
              <div className="w-full bg-slate-100 rounded-full h-1.5 mb-5 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-1000"
                  style={{
                    width: `${Math.round((inactivityCountdown / WARNING_COUNTDOWN_SECS) * 100)}%`,
                    backgroundColor: inactivityCountdown > 60 ? '#0F4C3A' : inactivityCountdown > 30 ? '#D97706' : '#DC2626',
                  }}
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    lastActivityThrottleRef.current = 0;
                    resetInactivityTimer();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#0F4C3A] text-white text-sm font-semibold hover:bg-[#0c3b2d] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C3A]"
                >
                  Continuar sesión
                </button>
                <button
                  onClick={handleInactivityLogout}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-medium hover:bg-slate-50 transition-colors focus:outline-none"
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {!isStandaloneMode && showInstallPrompt && installPromptEvent && (
        // En el panel sube un poco para no quedar debajo del botón de ayuda.
        <div className={`fixed ${currentScreen === Screen.DASHBOARD ? 'bottom-24' : 'bottom-6'} right-6 z-50 max-w-xs rounded-2xl border border-slate-200 bg-white p-4 shadow-xl`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-800">Instala AIFA Contratos</p>
              <p className="mt-1 text-xs text-slate-500">Agrega el acceso directo con el icono actualizado y usa la app a pantalla completa.</p>
            </div>
            <button
              type="button"
              className="text-xs font-medium text-slate-400 transition hover:text-slate-600"
              onClick={handleDismissInstallPrompt}
            >
              Cerrar
            </button>
          </div>
          <button
            type="button"
            className="mt-3 w-full rounded-xl bg-[#0F4C3A] px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-[#0c3b2d] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#B38E5D]"
            onClick={handleInstallClick}
          >
            Instalar ahora
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
