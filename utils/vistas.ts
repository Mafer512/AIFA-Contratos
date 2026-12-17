// Qué vistas del tablero puede ver cada persona.
//
// profiles.modulos guarda la lista de llaves permitidas ("2026.pagos",
// "ppi"…). null quiere decir "todas": así estaban todas las cuentas
// antes de que existiera el permiso y nadie pierde acceso al aplicarlo.
// Historial y Accesos no están aquí: siguen siendo sólo de administradores.
//
// Para agregar una vista nueva al tablero, agrégala también a GRUPOS_VISTAS;
// las cuentas con modulos = null la verán sola, las demás hasta que un
// administrador se la dé.

export interface Vista { id: string; etiqueta: string }
export interface GrupoVistas { id: string; etiqueta: string; detalle: string; vistas: Vista[] }

export const GRUPOS_VISTAS: GrupoVistas[] = [
  {
    id: '2025', etiqueta: '2025', detalle: 'Histórico',
    vistas: [
      { id: '2025.resumen', etiqueta: 'Resumen' },
      { id: '2025.estatus', etiqueta: 'Estatus servicios' },
      { id: '2025.contratos', etiqueta: 'Gestión Contratos' },
    ],
  },
  {
    id: '2026', etiqueta: '2026', detalle: 'Activo',
    vistas: [
      { id: '2026.mis', etiqueta: 'Mis servicios' },
      { id: '2026.resumen', etiqueta: 'Resumen' },
      { id: '2026.estatus', etiqueta: 'Estatus servicios' },
      { id: '2026.pagos', etiqueta: 'Pagos 2026' },
      { id: '2026.gantt', etiqueta: 'Diagrama Gantt' },
    ],
  },
  {
    id: '2027', etiqueta: '2027', detalle: 'Anteproyecto',
    vistas: [
      // En 2027 "Estatus servicios" se fusionó con "Mis servicios".
      { id: '2027.mis', etiqueta: 'Mis servicios' },
      { id: '2027.resumen', etiqueta: 'Resumen' },
      { id: '2027.gantt', etiqueta: 'Diagrama Gantt' },
      { id: '2027.pagos', etiqueta: 'Pagos 2027' },
      { id: '2027.documentos', etiqueta: 'Documentos 2027' },
    ],
  },
  {
    id: 'reportes', etiqueta: 'Reportes', detalle: 'Consultas',
    vistas: [
      { id: 'reportes.gastoEfectuado', etiqueta: 'Gasto Efectuado 2026' },
      { id: 'reportes.historicoServicios', etiqueta: 'Histórico de Servicios' },
      { id: 'reportes.anteproyecto', etiqueta: 'Anteproyecto' },
      { id: 'reportes.paaas', etiqueta: 'PAAAS' },
      { id: 'reportes.deductivas', etiqueta: 'Deductivas' },
    ],
  },
  {
    id: 'ppi', etiqueta: 'P.P.I.', detalle: 'Programas y Proyectos de Inversión',
    vistas: [{ id: 'ppi', etiqueta: 'P.P.I.' }],
  },
];

export const TODAS_LAS_VISTAS: string[] = GRUPOS_VISTAS.flatMap((g) => g.vistas.map((v) => v.id));

/** Vistas que ya no existen y la que las reemplaza: quien tenía la vieja ve la nueva. */
const REEMPLAZOS: Record<string, string> = { '2027.estatus': '2027.mis' };

/**
 * Pantallas retiradas del tablero: nadie las ve, aunque su lista las traiga o
 * vea "todas". Auditoría se quitó el 16 de diciembre de 2026 a petición del
 * área; lo capturado sigue en la base (tablas auditoria_*) y su pantalla en
 * components/Auditoria.tsx.
 */
const RETIRADAS: readonly string[] = ['auditoria'];

export const puedeVer = (modulos: readonly string[] | null | undefined, vista: string): boolean =>
  !RETIRADAS.includes(vista) && (!modulos || modulos.includes(vista) || modulos.some((m) => REEMPLAZOS[m] === vista));

/**
 * La lista que se guarda: sin repetidos ni llaves desconocidas, en el orden
 * del menú. Si quedan todas, null ("todas", incluidas las que se agreguen
 * después).
 */
export const normalizarModulos = (modulos: readonly string[] | null | undefined): string[] | null => {
  if (!modulos) return null;
  const set = new Set(modulos.map((m) => REEMPLAZOS[m] ?? m));
  const lista = TODAS_LAS_VISTAS.filter((v) => set.has(v));
  return lista.length === TODAS_LAS_VISTAS.length ? null : lista;
};

/** "Todas", "Ninguna", "Sólo P.P.I.", "3 de 18 vistas". */
export const resumenModulos = (modulos: readonly string[] | null | undefined): string => {
  const n = normalizarModulos(modulos);
  if (!n) return 'Todas las vistas';
  if (!n.length) return 'Ninguna vista';
  if (n.length === 1) {
    const v = GRUPOS_VISTAS.flatMap((g) => g.vistas.map((x) => ({ g, x }))).find(({ x }) => x.id === n[0]);
    return v ? `Sólo ${v.g.vistas.length > 1 ? `${v.g.etiqueta} · ` : ''}${v.x.etiqueta}` : '1 vista';
  }
  return `${n.length} de ${TODAS_LAS_VISTAS.length} vistas`;
};

/** Los nombres de las vistas asignadas ("2026 · Resumen"). Vacío si son todas. */
export const nombresDeVistas = (modulos: readonly string[] | null | undefined): string[] => {
  const n = normalizarModulos(modulos);
  if (!n) return [];
  return GRUPOS_VISTAS.flatMap((g) => g.vistas.filter((v) => n.includes(v.id))
    .map((v) => (Number(g.id) > 0 && !v.etiqueta.includes(g.etiqueta) ? `${g.etiqueta} · ${v.etiqueta}` : v.etiqueta)));
};

// ── Del estado del tablero a la llave de la vista ───────────────────────────

const TAB_2025: Record<string, string> = { overview: '2025.resumen', serviciosStatus: '2025.estatus', contracts: '2025.contratos' };

/**
 * La vista que el tablero está mostrando. null = una pantalla que no se
 * controla por aquí (Historial, Accesos).
 */
export const vistaActual = (activeTab: string, anioView: string, reportesView: string): string | null => {
  if (TAB_2025[activeTab]) return TAB_2025[activeTab];
  if (activeTab === '2026' || activeTab === '2027') return `${activeTab}.${anioView}`;
  if (activeTab === 'reportes') return `reportes.${reportesView}`;
  if (activeTab === 'ppi') return 'ppi';
  return null;
};

/** Cómo llegar a una vista: el estado que hay que poner en el tablero. */
export const destinoDeVista = (vista: string): { tab: string; anioView?: string; reportesView?: string } => {
  const de2025 = Object.entries(TAB_2025).find(([, v]) => v === vista);
  if (de2025) return { tab: de2025[0] };
  const [grupo, sub] = vista.split('.');
  if (grupo === '2026' || grupo === '2027') return { tab: grupo, anioView: sub };
  if (grupo === 'reportes') return { tab: 'reportes', reportesView: sub };
  return { tab: vista };
};

/**
 * La primera vista que puede ver, prefiriendo la que se pide (p. ej. "Mis
 * servicios" para quien tiene responsable). null si no tiene ninguna.
 */
export const primeraVista = (modulos: readonly string[] | null | undefined, preferidas: string[] = []): string | null =>
  [...preferidas, ...TODAS_LAS_VISTAS].find((v) => TODAS_LAS_VISTAS.includes(v) && puedeVer(modulos, v)) ?? null;

/**
 * En qué orden buscar la pantalla con la que abre el tablero: el Resumen del
 * año en curso ("Mis servicios" para quien tiene servicios asignados), lo demás
 * de ese año, el resto y, hasta el final, los años que ya pasaron. Si el año en
 * curso todavía no tiene módulo, cuenta el más reciente que haya.
 */
export const vistasDeInicio = (conServicios: boolean, hoy: Date = new Date()): string[] => {
  const anios = GRUPOS_VISTAS.map((g) => Number(g.id)).filter((a) => a > 0);
  const anio = Math.max(...anios.filter((a) => a <= hoy.getFullYear()), Math.min(...anios));
  const anioDe = (v: string) => Number(v.split('.')[0]);
  const delAnio = TODAS_LAS_VISTAS.filter((v) => anioDe(v) === anio);
  const pasadas = TODAS_LAS_VISTAS.filter((v) => anioDe(v) < anio);
  const resto = TODAS_LAS_VISTAS.filter((v) => !delAnio.includes(v) && !pasadas.includes(v));
  const primero = [...(conServicios ? [`${anio}.mis`] : []), `${anio}.resumen`];
  return [...new Set([...primero, ...delAnio, ...resto, ...pasadas])];
};
