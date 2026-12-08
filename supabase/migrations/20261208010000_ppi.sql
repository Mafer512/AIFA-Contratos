-- =============================================================================
-- P.P.I. — Programas y Proyectos de Inversión
--
-- QUÉ CAMBIA
-- Nuevo módulo "P.P.I." (abajo de Auditoría). En lugar de la hoja de 40
-- columnas, cada proyecto tiene su ficha:
--
--   ppi_proyectos     un renglón por proyecto (PODA, RED ELÉCTRICA…): nombre,
--                     monto total del PPI, área requirente, enlace, capítulo
--                     de gasto y su clave de cartera (ramo, programa
--                     presupuestario, fecha y número de solicitud, situación,
--                     número de clave) y observaciones.
--   ppi_componentes   sus componentes: monto total de inversión, reparto por
--                     año (2027-2031), fuente de financiamiento (fiscal,
--                     ingresos propios, fideicomiso, otros) y avance
--                     financiero (autorizado, adjudicado, ejercido, pagado).
--
-- Los "pendientes" (por adjudicar, por ejercer, por pagar) no se guardan: se
-- calculan contra lo autorizado (utils/ppi.ts), así nunca quedan desfasados.
--
-- PERMISOS: ver, cualquiera con sesión; capturar y corregir, administradores
-- y operadores; borrar, sólo administradores.
--
-- Trae ya cargados los 14 proyectos de la hoja del área (diciembre 2026), sólo
-- si la tabla está vacía: correrla otra vez no los duplica.
--
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

create table if not exists public.ppi_proyectos (
  id                       bigint generated always as identity primary key,
  orden                    integer not null default 0,
  nombre_corto             text not null check (char_length(btrim(nombre_corto)) between 2 and 80),
  nombre                   text not null check (char_length(btrim(nombre)) between 3 and 500),
  monto_total              numeric(18,2) check (monto_total is null or monto_total >= 0),
  area_requirente          text,
  enlace                   text,
  capitulo_gasto           text,
  ramo                     text,
  programa_presupuestario  text,
  fecha_solicitud          text,
  numero_solicitud         text,
  situacion_clave          text,
  clave_cartera            text,
  observaciones            text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  updated_by               uuid default auth.uid() references auth.users(id) on delete set null
);

create unique index if not exists ppi_proyectos_nombre_corto_unico on public.ppi_proyectos (lower(nombre_corto));

create table if not exists public.ppi_componentes (
  id                bigint generated always as identity primary key,
  proyecto_id       bigint not null references public.ppi_proyectos(id) on delete cascade,
  orden             integer not null default 0,
  descripcion       text not null check (char_length(btrim(descripcion)) between 2 and 500),
  area_requirente   text,
  enlace            text,
  monto_total       numeric(18,2) not null default 0 check (monto_total >= 0),
  m2027             numeric(18,2) not null default 0 check (m2027 >= 0),
  m2028             numeric(18,2) not null default 0 check (m2028 >= 0),
  m2029             numeric(18,2) not null default 0 check (m2029 >= 0),
  m2030             numeric(18,2) not null default 0 check (m2030 >= 0),
  m2031             numeric(18,2) not null default 0 check (m2031 >= 0),
  fiscal            numeric(18,2) not null default 0 check (fiscal >= 0),
  ingresos_propios  numeric(18,2) not null default 0 check (ingresos_propios >= 0),
  fideicomiso       numeric(18,2) not null default 0 check (fideicomiso >= 0),
  otros             numeric(18,2) not null default 0 check (otros >= 0),
  autorizado        numeric(18,2) not null default 0 check (autorizado >= 0),
  adjudicado        numeric(18,2) not null default 0 check (adjudicado >= 0),
  ejercido          numeric(18,2) not null default 0 check (ejercido >= 0),
  pagado            numeric(18,2) not null default 0 check (pagado >= 0),
  nota              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  updated_by        uuid default auth.uid() references auth.users(id) on delete set null
);

create index if not exists ppi_componentes_proyecto_idx on public.ppi_componentes (proyecto_id, orden);

create or replace function public.ppi_sellar()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

drop trigger if exists ppi_proyectos_sellar on public.ppi_proyectos;
create trigger ppi_proyectos_sellar before insert or update on public.ppi_proyectos
  for each row execute function public.ppi_sellar();
drop trigger if exists ppi_componentes_sellar on public.ppi_componentes;
create trigger ppi_componentes_sellar before insert or update on public.ppi_componentes
  for each row execute function public.ppi_sellar();

alter table public.ppi_proyectos enable row level security;
alter table public.ppi_componentes enable row level security;
revoke all on public.ppi_proyectos, public.ppi_componentes from anon, public;
grant select, insert, update, delete on public.ppi_proyectos, public.ppi_componentes to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['ppi_proyectos', 'ppi_componentes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ver', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_ver', t);
    execute format('drop policy if exists %I on public.%I', t || '_capturar', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.current_app_role() in (%L, %L))', t || '_capturar', t, 'ADMIN', 'OPERATOR');
    execute format('drop policy if exists %I on public.%I', t || '_corregir', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.current_app_role() in (%L, %L)) with check (public.current_app_role() in (%L, %L))', t || '_corregir', t, 'ADMIN', 'OPERATOR', 'ADMIN', 'OPERATOR');
    execute format('drop policy if exists %I on public.%I', t || '_borrar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.current_app_role() = %L)', t || '_borrar', t, 'ADMIN');
  end loop;
end $$;

-- ── DATOS INICIALES ── (generado por scripts/generar_sql_ppi.mjs desde data/ppiInicial.ts; no editar a mano)
do $$
declare
  p bigint;
begin
  if exists (select 1 from public.ppi_proyectos) then return; end if;

  -- 1. PODA
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (1, 'PODA', 'Adquisición de maquinaria, vehículo y equipo especializado para la poda de áreas verdes en franjas de seguridad de calles de rodaje y pistas, área operacional y terreno natural del Aeropuerto Internacional Felipe Ángeles.', 45051496.00, 'Subdirección de Ingeniería', 'Cesar Sánchez Resendiz', '5000', '007', 'E014', null, null, 'Pendiente de captura', null, 'Se envió la FIVE y estudios pertinentes para el registro en cartera. Pendiente Clasificación de PPI. Seguimiento con la DPE-GACB')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Tractor agrícola industrial mínimo 120 HP a la toma de fuerza.', null, null, 8912625.01, 8912625.01, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 2, 'Tractor agrícola industrial mínimo 235 a 275 HP a la toma de fuerza.', null, null, 3980000.00, 3980000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 3, 'Retroexcavadora', null, null, 2500000.00, 2500000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 4, 'Camioneta de carga media/pesada de 3.5 toneladas', null, null, 1176720.00, 1176720.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 5, 'Cortadora-Barredora-Aspiradora (capacidad 30 m3)', null, null, 10645685.40, 10645685.40, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 6, 'Cortadora-Barredora-Aspiradora (capacidad 20 m3)', null, null, 17581099.20, 17581099.20, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 7, 'Cortadora agrícola rotativa', null, null, 96800.00, 96800.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 8, 'Rastrillo de 4 soles (Hilerador o cosechador)', null, null, 51000.00, 51000.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 9, 'Fumigadora Pulverizadora para Tractor', null, null, 59716.29, 59716.29, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 10, 'Equipo especializado manual (Desbrozadora y bomba de fumigación tipo mochila)', null, null, 47850.00, 47850.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null);

  -- 2. RED ELÉCTRICA
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (2, 'RED ELÉCTRICA', 'Protección y respaldo a la red eléctrica del AIFA incluyendo el área de movimiento.', 155882107.00, 'Subdirección de Ingeniería / Subdirección de Gestión Energética', 'Alan Gil García
Luis Fernando Contreras (SI)
Abraham Pacheco (SGE)', '6000/5000', '007', 'K023', '27/02/2026', '87698', 'Vigente', '2607HZI0001', 'Pendiente de realizar modificación en SCI y clasificación en transparencia. Seguimiento con la DPE-GACB.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Instalación del sistema de puesta a tierras en calles de rodaje y plataformas.', 'Subdirección de Ingeniería', null, 50377073.34, 8112912.41, 42264160.93, 0.00, 0.00, 0.00, 50377073.34, 50377073.34, null),
    (p, 2, 'Instalación del sistema de neutro corrido.', 'Subdirección de Gestión Energética', null, 25744629.94, 25744629.94, 0.00, 0.00, 0.00, 0.00, 25744629.94, 25744629.94, null),
    (p, 3, 'Plantas de emergencia (40 y 100 kw), UPS estático (6 y 500 kva) e interruptores.', 'Subdirección de Gestión Energética', null, 79760403.34, 14860868.34, 40617640.88, 24281894.11, 0.00, 0.00, 79760403.33, 79760403.33, null);

  -- 3. VEHÍCULOS
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (3, 'VEHÍCULOS', 'Programa de adquisición y renovación de vehículos 2027-2029', 14453931.00, 'Varias (ver componentes)', 'Berenice Escamilla Romero
Soledad Santiago y Juan Carlos Cruz Cruz (AVSEC)
Sebastian Macias Valle (SSO)
Hugo Cruz Bravo (SMS)
Cesar Sánchez Resendiz (SI)', '5000', '007', 'E014', '27/02/2026', '87699', 'En proceso de registro', null, 'Sin clave pendiente solventar observaciones de la UI y UPER. Clasificación de PPI. Seguimiento con la DPE-GACB')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, '9 Camionetas pick up doble cabina 4*4 Diesel Híbridas con balizamiento', 'Subdirección de Seguridad Operacional', null, 7928100.00, 5285400.00, 2642700.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 2, 'Balizamiento de camionetas de Seguridad Operacional', 'Subdirección de Seguridad de la Aviación y Subdirección de Coordinación y Seguimiento de Acuerdos (SMS)', null, 991936.64, 991936.64, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 3, '5 Camionetas pick up doble cabina 4*4 motor gasolina', 'Subdirección de Ingeniería', null, 4232996.60, 1693198.64, 1693198.64, 846599.32, 0.00, 0.00, 0.00, 0.00, null),
    (p, 4, '1 Camioneta pick up doble cabina 4*4 motor gasolina', 'Subdirección de Seguridad de la Aviación', null, 720900.00, 0.00, 720900.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 5, '2 cuatrimotos', 'Subdirección de Servicios Terrestres', null, 579997.68, 0.00, 579997.68, 0.00, 0.00, 0.00, 0.00, 0.00, null);

  -- 4. EQUIPO
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (4, 'EQUIPO', 'Adquisición y renovación de equipo tecnológico, mobiliario y equipo en el Aeropuerto Internacional Felipe Ángeles', 17436500.00, 'Subdirección de Seguridad Operacional / Subdirección de Ingeniería', 'Sebastian Macias Valle
Cesar Sánchez Resendiz', '5000', '007', 'E014', '27/02/2026', '87700', 'En proceso de registro', null, 'Sin clave pendiente solventar observaciones de la UI y UPER. Seguimiento con la DPE-GACB - REVISIÓN DEL POTIC')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Unidad de detección móvil del sistema monitoreo de superficie de pistas y calles de rodaje FOD.', 'Subdirección de Seguridad Operacional', 'Sebastian Macias Valle', 16736500.00, 0.00, 16736500.00, 0.00, 0.00, 0.00, 0.00, 0.00, null),
    (p, 2, 'Adquisición de radio para los nuevos vehículos para área operacional (14)', 'Subdirección de Ingeniería', 'Cesar Sánchez Resendiz', 700000.00, 400000.00, 250000.00, 50000.00, 0.00, 0.00, 0.00, 0.00, null);

  -- 5. FILTRO TORNILLO
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (5, 'FILTRO TORNILLO', 'Optimización del sistema de deshidratación de lodos en la PTAR A1 del Aeropuerto Internacional Felipe Ángeles', 12760225.04, 'Subdirección de Ingeniería', 'Hector Martín Zequera Brito', '5000', '007', 'E014', '27/02/2026', '87701', 'Pendiente de captura', null, 'Proyecto en proceso de FIRMAS, pendiente estudio legal y coordinar con DPE. Clasificación de PPI.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Filtro Tornillo Deshidratador de lodos', null, null, 12760225.04, 12760225.04, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, null);

  -- 6. LETREROS DE IDENTIFICACIÓN
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (6, 'LETREROS DE IDENTIFICACIÓN', 'Letreros de identificación de puestos de estacionamiento', 12190266.00, 'Subdirección de Ingeniería', 'Luis Fernando Contreras', '5000', '007', 'E014', null, null, 'Pendiente de elaboración', null, 'Proyecto por normativa (por elaborar)')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Suministro e instalación de letreros de identificación de puestos de estacionamiento', null, null, 12190266.00, 0.00, 12190266.00, 0.00, 0.00, 0.00, 0.00, 0.00, null);

  -- 7. ANTIDRONES
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (7, 'ANTIDRONES', 'Adquisición de equipamiento para la actualización del sistema de seguridad de la aviación y operacional', 2580420.00, 'Subdirección de Seguridad de la Aviación', 'Juan Carlos Cruz Cruz', '5000', '007', 'E014', '2025', '83986', 'Vigente', '2507HZI0002', 'Clave vigente, se debe de realizar una modificación por cambio de programa de ejecución. Seguimiento con la DPE-GACB')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, '3 Dispositivos portátiles antidrones', null, null, 2580420.00, 0.00, 2580420.00, 0.00, 0.00, 0.00, 2580420.00, 2580420.00, null);

  -- 8. MEJORAMIENTO
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (8, 'MEJORAMIENTO', 'Mejoramiento a la Infraestructura y equipo del AIFA', 139222495.00, 'Subdirección de Seguridad de la Aviación', 'Soledad G. Santiago', '5000/6000', '007', 'E014', '23/04/2024', '81302', 'Vigente', '2607HZI0002', 'Clave vigente, se debe de realizar una modificación por cambio de programa de ejecución, eliminación de componentes y cambio de alcance. Seguimiento con la DPE-GACB')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Instalación del cerco perimetral mixto (muro y reja) 14 km.', null, null, 134589812.00, 0.00, 0.00, 0.00, 134589812.00, 0.00, 134589812.00, 134589812.00, null),
    (p, 2, 'Adecuación de equipamiento del PIV F (combustibles)', null, null, 4632682.98, 0.00, 0.00, 4632682.98, 0.00, 0.00, 4632682.98, 4632682.98, null);

  -- 9. FOTOVOLTAICOS
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (9, 'FOTOVOLTAICOS', 'Sistema fotovoltaico en estacionamientos', 85883744.00, 'Subdirección Gestión Energética', 'Alan Gil García', '5000', '007', 'E014', null, 'PMD', 'Pendiente de autorización', null, 'Proyecto en proceso de autorización.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Luminarias Fotovoltaicas en el estacionamiento Público', null, null, 33986265.44, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 'En la hoja original las columnas de años de este componente traían texto ("Excavación en cualq…", "m2") en lugar de montos: falta capturar en qué año va.'),
    (p, 2, 'Luminarias Fotovoltaicas en el estacionamiento de empleados', null, null, 51897478.48, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 'En la hoja original las columnas de años de este componente traían texto ("Excavación en cualq…", "m2") en lugar de montos: falta capturar en qué año va.');

  -- 10. LUMINARIAS
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (10, 'LUMINARIAS', 'Alumbrado de luminarias', 53918992.00, 'Subdirección Gestión Energética', 'Alan Gil García', '5000', '007', 'E014', null, 'PMD', 'Pendiente de autorización', null, 'Proyecto en proceso de autorización.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Luminarias solares en Vialidades', null, null, 53918991.94, 0.00, 0.00, 53918991.94, 0.00, 0.00, 0.00, 0.00, null);

  -- 11. SISTEMA REDUNDANTE
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (11, 'SISTEMA REDUNDANTE', 'Sistema redundante de celdas de media tensión', 34653331.00, 'Subdirección Gestión Energética', 'Juan Santiago Hernández', '5000', '007', 'E014', null, 'PMD', 'Pendiente de autorización', null, 'Proyecto en proceso de autorización.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Suministro e instalación de Celda de media tensión para interruptor de máquina.', null, null, 8436761.17, 0.00, 0.00, 0.00, 8436761.17, 0.00, 0.00, 0.00, null),
    (p, 2, 'Suministro e instalación de Celda de media tensión para el enlace con CAPS.', null, null, 8738856.68, 0.00, 0.00, 0.00, 8738856.68, 0.00, 0.00, 0.00, null),
    (p, 3, 'Suministro e instalación de Celda de media tensión para transformador principal.', null, null, 8738856.68, 0.00, 0.00, 0.00, 8738856.68, 0.00, 0.00, 0.00, null),
    (p, 4, 'Suministro e instalación de Celda de media tensión de servicios propios.', null, null, 8738856.68, 0.00, 0.00, 0.00, 8738856.68, 0.00, 0.00, 0.00, null);

  -- 12. REEMPLAZO DE BOMBAS PAAPS, PTAR, PPE, CÁRCAMOS
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (12, 'REEMPLAZO DE BOMBAS PAAPS, PTAR, PPE, CÁRCAMOS', 'Renovación de equipos de bombeo del sistema hidráulico (PAAPS, PTARS, PPE Y CÁRCAMOS)', 152500000.00, 'Subdirección de Ingeniería', 'Hector Martín Zequera Brito', '5000', '007', 'E014', null, 'PMD', 'Pendiente de autorización', null, 'Proyecto en proceso de autorización.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Reemplazo de los equipos de bombeo y piezas especiales de los trenes de descarga de las PAAP''s', null, null, 60000000.00, 0.00, 0.00, 0.00, 0.00, 60000000.00, 0.00, 0.00, null),
    (p, 2, 'Reemplazo de equipos de bombeo y piezas especiales de los trenes de descarga de los PPE', null, null, 7500000.00, 0.00, 0.00, 0.00, 0.00, 7500000.00, 0.00, 0.00, null),
    (p, 3, 'Reemplazo de los equipos de bombeo y piezas especiales de los equipamientos de las PTAR''s', null, null, 45000000.00, 0.00, 0.00, 0.00, 0.00, 45000000.00, 0.00, 0.00, null),
    (p, 4, 'Reemplazo e instalación de equipos de bombeo y piezas especiales asociadas 40 cárcamos de rebombeo', null, null, 40000000.00, 0.00, 0.00, 0.00, 0.00, 40000000.00, 0.00, 0.00, null);

  -- 13. EQUIPO DE MOSTRADORES
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (13, 'EQUIPO DE MOSTRADORES', 'Reemplazo de equipo de mostradores', 16513351.97, 'Subdirección de Seguridad Operacional', 'Carlos Héctor Santos Páramo', '5000', '007', 'E014', null, 'PMD', 'Pendiente de autorización', null, 'Proyecto en proceso de autorización.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Reemplazo de equipo de mostradores.', null, null, 16513351.97, 0.00, 0.00, 0.00, 16513351.97, 0.00, 0.00, 0.00, null);

  -- 14. EQUIPO BHS
  insert into public.ppi_proyectos (orden, nombre_corto, nombre, monto_total, area_requirente, enlace, capitulo_gasto, ramo, programa_presupuestario, fecha_solicitud, numero_solicitud, situacion_clave, clave_cartera, observaciones)
  values (14, 'EQUIPO BHS', 'Reemplazo del equipo del BHS', 336753.74, 'Subdirección de Seguridad Operacional', 'Carlos Héctor Santos Páramo', '5000', '007', 'E014', null, 'PMD', 'Pendiente de autorización', null, 'Proyecto en proceso de autorización.')
  returning id into p;
  insert into public.ppi_componentes (proyecto_id, orden, descripcion, area_requirente, enlace, monto_total, m2027, m2028, m2029, m2030, m2031, ingresos_propios, autorizado, nota) values
    (p, 1, 'Reemplazo de lectora de etiquetas del BHS', null, null, 3022.14, 0.00, 0.00, 0.00, 3022.14, 0.00, 0.00, 0.00, null),
    (p, 2, 'Reemplazo de equipos de cómputo del BHS', null, null, 162776.85, 0.00, 0.00, 0.00, 162776.85, 0.00, 0.00, 0.00, null),
    (p, 3, 'Reemplazo de pantallas en SCADA del BHS', null, null, 67998.09, 0.00, 0.00, 0.00, 67998.09, 0.00, 0.00, 0.00, null),
    (p, 4, 'Reemplazo de pantallas en CBRA del BHS', null, null, 54398.47, 0.00, 0.00, 0.00, 54398.47, 0.00, 0.00, 0.00, null),
    (p, 5, 'Reemplazo de reguladores de voltaje del BHS', null, null, 21154.96, 0.00, 0.00, 0.00, 21154.96, 0.00, 0.00, 0.00, null),
    (p, 6, 'Reemplazo de impresoras del BHS', null, null, 27403.23, 0.00, 0.00, 0.00, 27403.23, 0.00, 0.00, 0.00, null);
end $$;
-- ── FIN DATOS INICIALES ──

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select p.orden, p.nombre_corto, p.monto_total, count(c.*) as componentes, sum(c.monto_total) as suma
--     from public.ppi_proyectos p left join public.ppi_componentes c on c.proyecto_id = p.id
--    group by p.id order by p.orden;
--
-- ROLLBACK
--
--   drop table if exists public.ppi_componentes;
--   drop table if exists public.ppi_proyectos;
--   drop function if exists public.ppi_sellar();
-- =============================================================================
