-- =============================================================================
-- Convocatorias anteriores 2027 (historial del procedimiento de contratación)
--
-- QUÉ CAMBIA
-- Cuando una convocatoria se declara desierta o se cancela y hay que lanzar
-- otra, la ficha del servicio pulsa "Nueva convocatoria": los datos de la
-- convocatoria que termina (tipo y número de procedimiento y sus fechas) se
-- guardan aquí y los campos del servicio quedan libres para la nueva.
--
-- La convocatoria vigente NO se mueve: sigue en estatus_2027, igual que
-- antes. Aquí sólo viven las anteriores (la 1ª, la 2ª…).
--
-- El id lo manda la aplicación (uuid): si se corta la red a medio guardar y se
-- vuelve a intentar, la convocatoria no se duplica.
--
-- PERMISOS: leer, cualquiera con sesión. Agregar, quien puede editar ese
-- servicio. Es historial: corregir o borrar, sólo ADMIN. Si el servicio se
-- borra, su historial se va con él.
--
-- REQUISITO: 20261207000000_pagos_2027.sql (usa sus funciones).
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

create table if not exists public.convocatorias_2027 (
  id                   uuid primary key default gen_random_uuid(),
  servicio_id          integer not null references public.estatus_2027("ID") on delete cascade,
  numero               smallint not null check (numero >= 1),
  motivo               text,
  tipo_procedimiento   text,
  no_procedimiento     text,
  publicacion          date,
  visita               date,
  junta                date,
  apertura             date,
  fallo                date,
  diferimiento         date,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  updated_by           uuid default auth.uid() references auth.users(id) on delete set null,
  constraint convocatorias_2027_numero_unico unique (servicio_id, numero)
);

-- Quién y cuándo, puestos por la base (la misma función de Pagos 2027).
drop trigger if exists convocatorias_2027_sellar on public.convocatorias_2027;
create trigger convocatorias_2027_sellar before insert or update on public.convocatorias_2027
  for each row execute function public.pagos_2027_sellar();

alter table public.convocatorias_2027 enable row level security;
revoke all on public.convocatorias_2027 from anon, public;
grant select, insert, update, delete on public.convocatorias_2027 to authenticated;

drop policy if exists convocatorias_2027_ver on public.convocatorias_2027;
create policy convocatorias_2027_ver on public.convocatorias_2027
  for select to authenticated using (true);
drop policy if exists convocatorias_2027_agregar on public.convocatorias_2027;
create policy convocatorias_2027_agregar on public.convocatorias_2027
  for insert to authenticated with check (public.puede_capturar_pagos_2027(servicio_id));
drop policy if exists convocatorias_2027_corregir on public.convocatorias_2027;
create policy convocatorias_2027_corregir on public.convocatorias_2027
  for update to authenticated
  using (public.current_app_role() = 'ADMIN')
  with check (public.current_app_role() = 'ADMIN');
drop policy if exists convocatorias_2027_borrar on public.convocatorias_2027;
create policy convocatorias_2027_borrar on public.convocatorias_2027
  for delete to authenticated using (public.current_app_role() = 'ADMIN');

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select * from public.convocatorias_2027 order by servicio_id, numero limit 10;
--   select has_table_privilege('anon', 'public.convocatorias_2027', 'SELECT');  -- false
--
-- ROLLBACK
--
--   drop table if exists public.convocatorias_2027;
-- =============================================================================
