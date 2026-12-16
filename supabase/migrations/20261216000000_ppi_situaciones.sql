-- =============================================================================
-- Situaciones de la clave de cartera que agrega el equipo (P.P.I.)
--
-- QUÉ CAMBIA
-- En la ficha de un proyecto de inversión, la "Situación" de la clave de
-- cartera se elige de una lista de cinco. Ahora, desde el mismo campo, quien
-- captura puede agregar otra opción, igual que con el estatus de los
-- servicios. Se guarda aquí, con su color, y la ven todos.
--
-- REGLAS
--   · Agregan administradores y operadores (los que capturan en P.P.I.).
--   · Quitar una opción, sólo administradores, y sólo si ningún proyecto la
--     usa (lo revisa un trigger aunque se borre desde la API).
--   · No se pueden repetir nombres (sin importar mayúsculas) ni usar el de una
--     situación fija.
--
-- Lo ya capturado no cambia.
--
-- REQUISITO: 20261208010000_ppi.sql
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

create table if not exists public.ppi_situaciones (
  id bigint generated always as identity primary key,
  nombre text not null,
  color text not null default '#64748B',
  creada_por uuid default auth.uid() references auth.users(id) on delete set null,
  creada_at timestamptz not null default now(),
  constraint ppi_situaciones_nombre_check check (
    nombre = btrim(nombre)
    and char_length(nombre) between 2 and 60
    and lower(nombre) not in (
      'vigente',
      'en proceso de registro',
      'pendiente de captura',
      'pendiente de elaboración',
      'pendiente de autorización',
      'todas',
      'sin situación',
      'sin situacion'
    )
  ),
  constraint ppi_situaciones_color_check check (color ~ '^#[0-9A-Fa-f]{6}$')
);

create unique index if not exists ppi_situaciones_nombre_unico on public.ppi_situaciones (lower(nombre));

alter table public.ppi_situaciones enable row level security;
revoke all on public.ppi_situaciones from anon, authenticated, public;
grant select, insert, delete on public.ppi_situaciones to authenticated;

drop policy if exists ppi_situaciones_ver on public.ppi_situaciones;
create policy ppi_situaciones_ver on public.ppi_situaciones
  for select to authenticated using (true);

drop policy if exists ppi_situaciones_agregar on public.ppi_situaciones;
create policy ppi_situaciones_agregar on public.ppi_situaciones
  for insert to authenticated
  with check (public.current_app_role() in ('ADMIN', 'OPERATOR') and creada_por = auth.uid());

drop policy if exists ppi_situaciones_quitar on public.ppi_situaciones;
create policy ppi_situaciones_quitar on public.ppi_situaciones
  for delete to authenticated
  using (public.current_app_role() = 'ADMIN');

-- Una opción en uso no se quita: esos proyectos se quedarían con una
-- situación que ya no está en la lista.
create or replace function public.ppi_situaciones_antes_de_quitar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n integer;
begin
  select count(*) into n from public.ppi_proyectos where situacion_clave = old.nombre;
  if n > 0 then
    raise exception 'La opción "%" la usan % proyecto(s). Cámbiales la situación antes de quitarla.', old.nombre, n
      using errcode = '23503';
  end if;
  return old;
end;
$$;

revoke all on function public.ppi_situaciones_antes_de_quitar() from public, anon, authenticated;

drop trigger if exists ppi_situaciones_antes_de_quitar on public.ppi_situaciones;
create trigger ppi_situaciones_antes_de_quitar
  before delete on public.ppi_situaciones
  for each row execute function public.ppi_situaciones_antes_de_quitar();

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select id, nombre, color, creada_at from public.ppi_situaciones order by id;
--   select has_table_privilege('anon', 'public.ppi_situaciones', 'SELECT');  -- false
--
-- ROLLBACK
--
--   drop table if exists public.ppi_situaciones;
--   drop function if exists public.ppi_situaciones_antes_de_quitar();
-- =============================================================================
