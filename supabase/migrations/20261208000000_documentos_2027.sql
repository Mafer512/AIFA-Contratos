-- =============================================================================
-- Documentos 2027
--
-- QUÉ CAMBIA
-- Control consecutivo de los documentos que elabora la Gerencia de Proyectos
-- y Concursos en 2027 (memorándums, oficios, tarjetas informativas…). Cada
-- documento recibe al darse de alta su número de control interno:
-- AIFA/DO/GPyC/0001, AIFA/DO/GPyC/0002…
--
-- REGLAS
--   · El número lo pone la base (trigger), no el navegador: si dos personas
--     piden número al mismo tiempo, un candado hace que una espere a la otra.
--     Lo que mande la aplicación se ignora, y una vez asignado no cambia.
--   · Ver: cualquiera con sesión.
--   · Pedir número (dar de alta): cualquier usuario activo.
--   · Corregir un documento: sólo un superadmin.
--   · Nadie lo borra: un número de control ya dado no se vuelve a usar. Si un
--     documento no procede, el superadmin lo marca "Anulado".
--   · La fecha de elaboración tiene que ser de 2027.
--
-- "No. de servicio/adquisición" liga al servicio de estatus_2027 (o N/A).
-- Se guarda también el texto ("GPyC-001: Servicio de…") tal como estaba al
-- elaborarse el documento, por si después el servicio cambia de nombre.
--
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

create table if not exists public.documentos_2027 (
  id                 bigint generated always as identity primary key,
  consecutivo        integer not null,
  no_control         text generated always as ('AIFA/DO/GPyC/' || lpad(consecutivo::text, 4, '0')) stored,
  tipo_documento     text not null check (char_length(btrim(tipo_documento)) between 2 and 80),
  fecha_elaboracion  date not null check (fecha_elaboracion between date '2027-01-01' and date '2027-12-31'),
  asunto             text not null check (char_length(btrim(asunto)) between 3 and 500),
  servicio_id        integer references public.estatus_2027("ID") on delete set null,
  servicio_texto     text,
  destinatario       text not null check (char_length(btrim(destinatario)) between 2 and 200),
  no_empleado        text check (no_empleado is null or no_empleado ~ '^\d{1,8}$'),
  elaboro            text not null check (char_length(btrim(elaboro)) between 3 and 150),
  reviso             text check (reviso is null or reviso ~ '^[A-ZÑ]{2,10}$'),
  observacion        text,
  estado             text not null default 'Vigente' check (estado in ('Vigente', 'Anulado')),
  creado_por         uuid default auth.uid() references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  updated_by         uuid references auth.users(id) on delete set null
);

create unique index if not exists documentos_2027_consecutivo_unico on public.documentos_2027 (consecutivo);
create index if not exists documentos_2027_fecha_idx on public.documentos_2027 (fecha_elaboracion);

create or replace function public.documentos_2027_numerar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    -- Dos altas a la vez: la segunda espera a que la primera termine y ya ve su número.
    perform pg_advisory_xact_lock(hashtext('documentos_2027_consecutivo'));
    select coalesce(max(consecutivo), 0) + 1 into new.consecutivo from public.documentos_2027;
    new.creado_por := coalesce(auth.uid(), new.creado_por);
    new.created_at := now();
    new.estado := 'Vigente';
  else
    -- El número y quién lo pidió no cambian nunca.
    new.consecutivo := old.consecutivo;
    new.creado_por := old.creado_por;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

revoke all on function public.documentos_2027_numerar() from public, anon, authenticated;

drop trigger if exists documentos_2027_numerar on public.documentos_2027;
create trigger documentos_2027_numerar
  before insert or update on public.documentos_2027
  for each row execute function public.documentos_2027_numerar();

alter table public.documentos_2027 enable row level security;
revoke all on public.documentos_2027 from anon, public;
grant select, insert, update on public.documentos_2027 to authenticated;

drop policy if exists documentos_2027_ver on public.documentos_2027;
create policy documentos_2027_ver on public.documentos_2027
  for select to authenticated using (true);

-- Pedir número: cualquiera con perfil activo (current_app_role ignora bajas).
drop policy if exists documentos_2027_pedir on public.documentos_2027;
create policy documentos_2027_pedir on public.documentos_2027
  for insert to authenticated with check (public.current_app_role() is not null);

-- Corregir o anular: sólo superadmin.
drop policy if exists documentos_2027_corregir on public.documentos_2027;
create policy documentos_2027_corregir on public.documentos_2027
  for update to authenticated
  using (public.current_is_superadmin())
  with check (public.current_is_superadmin());

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select consecutivo, no_control, tipo_documento, fecha_elaboracion, asunto, destinatario, elaboro, reviso, estado
--     from public.documentos_2027 order by consecutivo;
--
-- ROLLBACK
--
--   drop table if exists public.documentos_2027;
--   drop function if exists public.documentos_2027_numerar();
-- =============================================================================
