// Cartera de P.P.I. tal como venía en la hoja del área (diciembre 2026).
// De aquí salen los datos iniciales de la migración 20261208010000_ppi.sql
// (scripts/generar_sql_ppi.mjs) y la prueba que confirma que cada proyecto
// suma lo mismo que la hoja (scripts/test_ppi.mjs).
//
// Montos por componente: [monto total, 2027, 2028, 2029, 2030, 2031].
// Fuente y avance sólo donde la hoja traía algo (ingresos propios y
// autorizado); lo demás va en cero.

export interface ComponenteInicial {
  descripcion: string;
  area?: string;
  enlace?: string;
  montos: [number, number, number, number, number, number];
  ingresosPropios?: number;
  autorizado?: number;
  nota?: string;
}

export interface ProyectoInicial {
  nombreCorto: string;
  nombre: string;
  montoTotal: number;
  area: string;
  enlace: string;
  capitulo: string;
  ramo: string;
  programa: string;
  fechaSolicitud: string | null;
  numeroSolicitud: string | null;
  situacion: string;
  clave: string | null;
  observaciones: string;
  componentes: ComponenteInicial[];
}

const EN_AUTORIZACION = 'Proyecto en proceso de autorización.';
const SIN_ANIO = 'En la hoja original las columnas de años de este componente traían texto ("Excavación en cualq…", "m2") en lugar de montos: falta capturar en qué año va.';

export const PPI_INICIAL: ProyectoInicial[] = [
  {
    nombreCorto: 'PODA',
    nombre: 'Adquisición de maquinaria, vehículo y equipo especializado para la poda de áreas verdes en franjas de seguridad de calles de rodaje y pistas, área operacional y terreno natural del Aeropuerto Internacional Felipe Ángeles.',
    montoTotal: 45051496, area: 'Subdirección de Ingeniería', enlace: 'Cesar Sánchez Resendiz',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: null,
    situacion: 'Pendiente de captura', clave: null,
    observaciones: 'Se envió la FIVE y estudios pertinentes para el registro en cartera. Pendiente Clasificación de PPI. Seguimiento con la DPE-GACB',
    componentes: [
      { descripcion: 'Tractor agrícola industrial mínimo 120 HP a la toma de fuerza.', montos: [8912625.01, 8912625.01, 0, 0, 0, 0] },
      { descripcion: 'Tractor agrícola industrial mínimo 235 a 275 HP a la toma de fuerza.', montos: [3980000, 3980000, 0, 0, 0, 0] },
      { descripcion: 'Retroexcavadora', montos: [2500000, 2500000, 0, 0, 0, 0] },
      { descripcion: 'Camioneta de carga media/pesada de 3.5 toneladas', montos: [1176720, 1176720, 0, 0, 0, 0] },
      { descripcion: 'Cortadora-Barredora-Aspiradora (capacidad 30 m3)', montos: [10645685.4, 10645685.4, 0, 0, 0, 0] },
      { descripcion: 'Cortadora-Barredora-Aspiradora (capacidad 20 m3)', montos: [17581099.2, 17581099.2, 0, 0, 0, 0] },
      { descripcion: 'Cortadora agrícola rotativa', montos: [96800, 96800, 0, 0, 0, 0] },
      { descripcion: 'Rastrillo de 4 soles (Hilerador o cosechador)', montos: [51000, 51000, 0, 0, 0, 0] },
      { descripcion: 'Fumigadora Pulverizadora para Tractor', montos: [59716.29, 59716.29, 0, 0, 0, 0] },
      { descripcion: 'Equipo especializado manual (Desbrozadora y bomba de fumigación tipo mochila)', montos: [47850, 47850, 0, 0, 0, 0] },
    ],
  },
  {
    nombreCorto: 'RED ELÉCTRICA',
    nombre: 'Protección y respaldo a la red eléctrica del AIFA incluyendo el área de movimiento.',
    montoTotal: 155882107, area: 'Subdirección de Ingeniería / Subdirección de Gestión Energética',
    enlace: 'Alan Gil García\nLuis Fernando Contreras (SI)\nAbraham Pacheco (SGE)',
    capitulo: '6000/5000', ramo: '007', programa: 'K023', fechaSolicitud: '27/02/2026', numeroSolicitud: '87698',
    situacion: 'Vigente', clave: '2607HZI0001',
    observaciones: 'Pendiente de realizar modificación en SCI y clasificación en transparencia. Seguimiento con la DPE-GACB.',
    componentes: [
      { descripcion: 'Instalación del sistema de puesta a tierras en calles de rodaje y plataformas.', area: 'Subdirección de Ingeniería', montos: [50377073.34, 8112912.41, 42264160.93, 0, 0, 0], ingresosPropios: 50377073.34, autorizado: 50377073.34 },
      { descripcion: 'Instalación del sistema de neutro corrido.', area: 'Subdirección de Gestión Energética', montos: [25744629.94, 25744629.94, 0, 0, 0, 0], ingresosPropios: 25744629.94, autorizado: 25744629.94 },
      { descripcion: 'Plantas de emergencia (40 y 100 kw), UPS estático (6 y 500 kva) e interruptores.', area: 'Subdirección de Gestión Energética', montos: [79760403.34, 14860868.34, 40617640.88, 24281894.11, 0, 0], ingresosPropios: 79760403.33, autorizado: 79760403.33 },
    ],
  },
  {
    nombreCorto: 'VEHÍCULOS',
    nombre: 'Programa de adquisición y renovación de vehículos 2027-2029',
    montoTotal: 14453931, area: 'Varias (ver componentes)',
    enlace: 'Berenice Escamilla Romero\nSoledad Santiago y Juan Carlos Cruz Cruz (AVSEC)\nSebastian Macias Valle (SSO)\nHugo Cruz Bravo (SMS)\nCesar Sánchez Resendiz (SI)',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: '27/02/2026', numeroSolicitud: '87699',
    situacion: 'En proceso de registro', clave: null,
    observaciones: 'Sin clave pendiente solventar observaciones de la UI y UPER. Clasificación de PPI. Seguimiento con la DPE-GACB',
    componentes: [
      { descripcion: '9 Camionetas pick up doble cabina 4*4 Diesel Híbridas con balizamiento', area: 'Subdirección de Seguridad Operacional', montos: [7928100, 5285400, 2642700, 0, 0, 0] },
      { descripcion: 'Balizamiento de camionetas de Seguridad Operacional', area: 'Subdirección de Seguridad de la Aviación y Subdirección de Coordinación y Seguimiento de Acuerdos (SMS)', montos: [991936.64, 991936.64, 0, 0, 0, 0] },
      { descripcion: '5 Camionetas pick up doble cabina 4*4 motor gasolina', area: 'Subdirección de Ingeniería', montos: [4232996.6, 1693198.64, 1693198.64, 846599.32, 0, 0] },
      { descripcion: '1 Camioneta pick up doble cabina 4*4 motor gasolina', area: 'Subdirección de Seguridad de la Aviación', montos: [720900, 0, 720900, 0, 0, 0] },
      { descripcion: '2 cuatrimotos', area: 'Subdirección de Servicios Terrestres', montos: [579997.68, 0, 579997.68, 0, 0, 0] },
    ],
  },
  {
    nombreCorto: 'EQUIPO',
    nombre: 'Adquisición y renovación de equipo tecnológico, mobiliario y equipo en el Aeropuerto Internacional Felipe Ángeles',
    montoTotal: 17436500, area: 'Subdirección de Seguridad Operacional / Subdirección de Ingeniería',
    enlace: 'Sebastian Macias Valle\nCesar Sánchez Resendiz',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: '27/02/2026', numeroSolicitud: '87700',
    situacion: 'En proceso de registro', clave: null,
    observaciones: 'Sin clave pendiente solventar observaciones de la UI y UPER. Seguimiento con la DPE-GACB - REVISIÓN DEL POTIC',
    componentes: [
      { descripcion: 'Unidad de detección móvil del sistema monitoreo de superficie de pistas y calles de rodaje FOD.', area: 'Subdirección de Seguridad Operacional', enlace: 'Sebastian Macias Valle', montos: [16736500, 0, 16736500, 0, 0, 0] },
      { descripcion: 'Adquisición de radio para los nuevos vehículos para área operacional (14)', area: 'Subdirección de Ingeniería', enlace: 'Cesar Sánchez Resendiz', montos: [700000, 400000, 250000, 50000, 0, 0] },
    ],
  },
  {
    nombreCorto: 'FILTRO TORNILLO',
    nombre: 'Optimización del sistema de deshidratación de lodos en la PTAR A1 del Aeropuerto Internacional Felipe Ángeles',
    montoTotal: 12760225.04, area: 'Subdirección de Ingeniería', enlace: 'Hector Martín Zequera Brito',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: '27/02/2026', numeroSolicitud: '87701',
    situacion: 'Pendiente de captura', clave: null,
    observaciones: 'Proyecto en proceso de FIRMAS, pendiente estudio legal y coordinar con DPE. Clasificación de PPI.',
    componentes: [
      { descripcion: 'Filtro Tornillo Deshidratador de lodos', montos: [12760225.04, 12760225.04, 0, 0, 0, 0] },
    ],
  },
  {
    nombreCorto: 'LETREROS DE IDENTIFICACIÓN',
    nombre: 'Letreros de identificación de puestos de estacionamiento',
    montoTotal: 12190266, area: 'Subdirección de Ingeniería', enlace: 'Luis Fernando Contreras',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: null,
    situacion: 'Pendiente de elaboración', clave: null,
    observaciones: 'Proyecto por normativa (por elaborar)',
    componentes: [
      { descripcion: 'Suministro e instalación de letreros de identificación de puestos de estacionamiento', montos: [12190266, 0, 12190266, 0, 0, 0] },
    ],
  },
  {
    nombreCorto: 'ANTIDRONES',
    nombre: 'Adquisición de equipamiento para la actualización del sistema de seguridad de la aviación y operacional',
    montoTotal: 2580420, area: 'Subdirección de Seguridad de la Aviación', enlace: 'Juan Carlos Cruz Cruz',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: '2025', numeroSolicitud: '83986',
    situacion: 'Vigente', clave: '2507HZI0002',
    observaciones: 'Clave vigente, se debe de realizar una modificación por cambio de programa de ejecución. Seguimiento con la DPE-GACB',
    componentes: [
      { descripcion: '3 Dispositivos portátiles antidrones', montos: [2580420, 0, 2580420, 0, 0, 0], ingresosPropios: 2580420, autorizado: 2580420 },
    ],
  },
  {
    nombreCorto: 'MEJORAMIENTO',
    nombre: 'Mejoramiento a la Infraestructura y equipo del AIFA',
    montoTotal: 139222495, area: 'Subdirección de Seguridad de la Aviación', enlace: 'Soledad G. Santiago',
    capitulo: '5000/6000', ramo: '007', programa: 'E014', fechaSolicitud: '23/04/2024', numeroSolicitud: '81302',
    situacion: 'Vigente', clave: '2607HZI0002',
    observaciones: 'Clave vigente, se debe de realizar una modificación por cambio de programa de ejecución, eliminación de componentes y cambio de alcance. Seguimiento con la DPE-GACB',
    componentes: [
      { descripcion: 'Instalación del cerco perimetral mixto (muro y reja) 14 km.', montos: [134589812, 0, 0, 0, 134589812, 0], ingresosPropios: 134589812, autorizado: 134589812 },
      { descripcion: 'Adecuación de equipamiento del PIV F (combustibles)', montos: [4632682.98, 0, 0, 4632682.98, 0, 0], ingresosPropios: 4632682.98, autorizado: 4632682.98 },
    ],
  },
  {
    nombreCorto: 'FOTOVOLTAICOS',
    nombre: 'Sistema fotovoltaico en estacionamientos',
    montoTotal: 85883744, area: 'Subdirección Gestión Energética', enlace: 'Alan Gil García',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: 'PMD',
    situacion: 'Pendiente de autorización', clave: null, observaciones: EN_AUTORIZACION,
    componentes: [
      { descripcion: 'Luminarias Fotovoltaicas en el estacionamiento Público', montos: [33986265.44, 0, 0, 0, 0, 0], nota: SIN_ANIO },
      { descripcion: 'Luminarias Fotovoltaicas en el estacionamiento de empleados', montos: [51897478.48, 0, 0, 0, 0, 0], nota: SIN_ANIO },
    ],
  },
  {
    nombreCorto: 'LUMINARIAS',
    nombre: 'Alumbrado de luminarias',
    montoTotal: 53918992, area: 'Subdirección Gestión Energética', enlace: 'Alan Gil García',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: 'PMD',
    situacion: 'Pendiente de autorización', clave: null, observaciones: EN_AUTORIZACION,
    componentes: [
      { descripcion: 'Luminarias solares en Vialidades', montos: [53918991.94, 0, 0, 53918991.94, 0, 0] },
    ],
  },
  {
    nombreCorto: 'SISTEMA REDUNDANTE',
    nombre: 'Sistema redundante de celdas de media tensión',
    montoTotal: 34653331, area: 'Subdirección Gestión Energética', enlace: 'Juan Santiago Hernández',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: 'PMD',
    situacion: 'Pendiente de autorización', clave: null, observaciones: EN_AUTORIZACION,
    componentes: [
      { descripcion: 'Suministro e instalación de Celda de media tensión para interruptor de máquina.', montos: [8436761.17, 0, 0, 0, 8436761.17, 0] },
      { descripcion: 'Suministro e instalación de Celda de media tensión para el enlace con CAPS.', montos: [8738856.68, 0, 0, 0, 8738856.68, 0] },
      { descripcion: 'Suministro e instalación de Celda de media tensión para transformador principal.', montos: [8738856.68, 0, 0, 0, 8738856.68, 0] },
      { descripcion: 'Suministro e instalación de Celda de media tensión de servicios propios.', montos: [8738856.68, 0, 0, 0, 8738856.68, 0] },
    ],
  },
  {
    nombreCorto: 'REEMPLAZO DE BOMBAS PAAPS, PTAR, PPE, CÁRCAMOS',
    nombre: 'Renovación de equipos de bombeo del sistema hidráulico (PAAPS, PTARS, PPE Y CÁRCAMOS)',
    montoTotal: 152500000, area: 'Subdirección de Ingeniería', enlace: 'Hector Martín Zequera Brito',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: 'PMD',
    situacion: 'Pendiente de autorización', clave: null, observaciones: EN_AUTORIZACION,
    componentes: [
      { descripcion: "Reemplazo de los equipos de bombeo y piezas especiales de los trenes de descarga de las PAAP's", montos: [60000000, 0, 0, 0, 0, 60000000] },
      { descripcion: 'Reemplazo de equipos de bombeo y piezas especiales de los trenes de descarga de los PPE', montos: [7500000, 0, 0, 0, 0, 7500000] },
      { descripcion: "Reemplazo de los equipos de bombeo y piezas especiales de los equipamientos de las PTAR's", montos: [45000000, 0, 0, 0, 0, 45000000] },
      { descripcion: 'Reemplazo e instalación de equipos de bombeo y piezas especiales asociadas 40 cárcamos de rebombeo', montos: [40000000, 0, 0, 0, 0, 40000000] },
    ],
  },
  {
    nombreCorto: 'EQUIPO DE MOSTRADORES',
    nombre: 'Reemplazo de equipo de mostradores',
    montoTotal: 16513351.97, area: 'Subdirección de Seguridad Operacional', enlace: 'Carlos Héctor Santos Páramo',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: 'PMD',
    situacion: 'Pendiente de autorización', clave: null, observaciones: EN_AUTORIZACION,
    componentes: [
      { descripcion: 'Reemplazo de equipo de mostradores.', montos: [16513351.97, 0, 0, 0, 16513351.97, 0] },
    ],
  },
  {
    nombreCorto: 'EQUIPO BHS',
    nombre: 'Reemplazo del equipo del BHS',
    montoTotal: 336753.74, area: 'Subdirección de Seguridad Operacional', enlace: 'Carlos Héctor Santos Páramo',
    capitulo: '5000', ramo: '007', programa: 'E014', fechaSolicitud: null, numeroSolicitud: 'PMD',
    situacion: 'Pendiente de autorización', clave: null, observaciones: EN_AUTORIZACION,
    componentes: [
      { descripcion: 'Reemplazo de lectora de etiquetas del BHS', montos: [3022.14, 0, 0, 0, 3022.14, 0] },
      { descripcion: 'Reemplazo de equipos de cómputo del BHS', montos: [162776.85, 0, 0, 0, 162776.85, 0] },
      { descripcion: 'Reemplazo de pantallas en SCADA del BHS', montos: [67998.09, 0, 0, 0, 67998.09, 0] },
      { descripcion: 'Reemplazo de pantallas en CBRA del BHS', montos: [54398.47, 0, 0, 0, 54398.47, 0] },
      { descripcion: 'Reemplazo de reguladores de voltaje del BHS', montos: [21154.96, 0, 0, 0, 21154.96, 0] },
      { descripcion: 'Reemplazo de impresoras del BHS', montos: [27403.23, 0, 0, 0, 27403.23, 0] },
    ],
  },
];
