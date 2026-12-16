-- =============================================================================
-- Cierre de seguridad (auditoría del 16 de diciembre de 2026)
--
-- QUÉ CAMBIA
--   1. Sin sesión no se toca ninguna tabla: se le quitan a "anon" los permisos
--      que le quedaban.
--   2. Tener sesión ya no basta para leer: hace falta un perfil activo. Una
--      cuenta sin perfil o dada de baja no ve nada.
--   3. El Historial y la bitácora de accesos los firma la base: nombre, rol y
--      hora ya no dependen de lo que mande el navegador.
--   4. El PAAAS 2026 vive aquí (antes en el proyecto de AIFA-OPERACIONES, donde
--      se podía modificar sin sesión). Los renglones se cargan aparte.
--
-- Lo capturado no cambia.
--
-- REQUISITO: 20261022000000_permisos_por_usuario.sql
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

-- ── 1. PAAAS 2026 ───────────────────────────────────────────────────────────

create table if not exists public.paaas_2026 (
  id                             integer primary key,
  tipo_registro                  text not null check (tipo_registro in ('independiente', 'grupo', 'subpartida')),
  grupo_id                       integer references public.paaas_2026(id),
  cucop                          text,
  concepto                       text not null,
  valor_total_estimado_compra    numeric(18,2),
  valor_estimado_compras_mipymes numeric(18,2),
  cantidad                       numeric(14,2),
  unidad_medida                  integer,
  entidad_federativa             integer,
  t1                             numeric(18,2),
  t2                             numeric(18,2),
  t3                             numeric(18,2),
  t4                             numeric(18,2),
  fecha_estimada_procedimiento   text,
  plurianualidad                 integer,
  ejercicios_fiscales            integer,
  monto_ejercer_presente_anio    numeric(18,2),
  comentario_1                   text,
  comentario_2                   text,
  comentario_3                   text,
  created_at                     timestamptz default now()
);

create index if not exists idx_paaas_2026_grupo_id on public.paaas_2026 (grupo_id);

alter table public.paaas_2026 enable row level security;
revoke all on public.paaas_2026 from anon, authenticated, public;
grant select, update on public.paaas_2026 to authenticated;

drop policy if exists paaas_2026_ver on public.paaas_2026;
create policy paaas_2026_ver on public.paaas_2026
  for select to authenticated using (true);

drop policy if exists paaas_2026_corregir on public.paaas_2026;
create policy paaas_2026_corregir on public.paaas_2026
  for update to authenticated
  using ((select public.current_app_role()) in ('ADMIN', 'OPERATOR'))
  with check ((select public.current_app_role()) in ('ADMIN', 'OPERATOR'));

-- ── 2. Tablas que el tablero no usa y se leían sin sesión ───────────────────
-- Quedan de sólo consulta para quien tenga perfil. Sus datos se conservan.

do $$
declare
  t text;
begin
  foreach t in array array['Histórico', 'mediciones_coda', 'Enero 2026 Comercial'] loop
    if to_regclass(format('public.%I', t)) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists solo_consulta on public.%I', t);
    execute format('create policy solo_consulta on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

-- ── 3. Nada sin sesión; con sesión, sólo con perfil activo ──────────────────
-- La política es restrictiva: se suma a las que ya hay, no las reemplaza.
-- profiles queda fuera porque cada quien lee su renglón para saber si su
-- cuenta fue dada de baja.

do $$
declare
  t record;
begin
  for t in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('revoke all on public.%I from anon, public', t.relname);
  end loop;

  for t in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and c.relrowsecurity and c.relname <> 'profiles'
  loop
    execute format('drop policy if exists solo_con_perfil on public.%I', t.relname);
    execute format(
      'create policy solo_con_perfil on public.%I as restrictive for all to authenticated
         using ((select public.current_app_role()) is not null)',
      t.relname);
  end loop;
end $$;

-- ── 4. Historial firmado por la base ────────────────────────────────────────
-- Las funciones del servidor (service_role) y el editor SQL no traen usuario:
-- lo que escriben se respeta.

create or replace function public.change_history_firmar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  yo public.profiles%rowtype;
begin
  if auth.uid() is null then
    return new;
  end if;
  select * into yo from public.profiles where id = auth.uid();
  new.changed_by := auth.uid()::text;
  new.changed_by_name := coalesce(nullif(btrim(yo.full_name), ''), yo.email);
  new.changed_by_role := yo.role;
  new.created_at := now();
  return new;
end;
$$;

revoke all on function public.change_history_firmar() from public, anon, authenticated;

drop trigger if exists change_history_firmar_trg on public.change_history;
create trigger change_history_firmar_trg
  before insert on public.change_history
  for each row execute function public.change_history_firmar();

-- ── 5. Bitácora de accesos firmada por la base ──────────────────────────────

create or replace function public.access_logs_firmar()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  yo public.profiles%rowtype;
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select * into yo from public.profiles where id = auth.uid();
    new.user_id := auth.uid();
    new.user_email := yo.email;
    new.user_name := coalesce(nullif(btrim(yo.full_name), ''), yo.email);
    new.user_role := yo.role;
    new.login_at := now();
    new.last_seen_at := now();
    new.logout_at := null;
    new.logout_reason := null;
    return new;
  end if;

  new.user_id := old.user_id;
  new.user_email := old.user_email;
  new.user_name := old.user_name;
  new.user_role := old.user_role;
  new.login_at := old.login_at;
  new.user_agent := old.user_agent;
  new.platform := old.platform;
  new.last_seen_at := now();
  if new.logout_at is distinct from old.logout_at then
    new.logout_at := case when new.logout_at is null then old.logout_at else now() end;
  end if;
  return new;
end;
$$;

revoke all on function public.access_logs_firmar() from public, anon, authenticated;

drop trigger if exists access_logs_firmar_trg on public.access_logs;
create trigger access_logs_firmar_trg
  before insert or update on public.access_logs
  for each row execute function public.access_logs_firmar();

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   -- Debe salir vacío: ninguna tabla con permisos para quien no tiene sesión.
--   select table_name, privilege_type from information_schema.role_table_grants
--    where table_schema = 'public' and grantee = 'anon';
--
-- ROLLBACK
--
--   Punto 3, tabla por tabla:  drop policy solo_con_perfil on public.<tabla>;
--   Puntos 4 y 5:
--     drop trigger if exists change_history_firmar_trg on public.change_history;
--     drop trigger if exists access_logs_firmar_trg on public.access_logs;
--     drop function if exists public.change_history_firmar();
--     drop function if exists public.access_logs_firmar();
-- =============================================================================
