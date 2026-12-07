-- =============================================================================
-- Pagos 2027
--
-- QUÉ CAMBIA
-- Los pagos de 2027 ya no se capturan en una hoja de 80 columnas: cada
-- contrato tiene una ficha de pagos en "Pagos 2027". Cada servicio de
-- estatus_2027 es un contrato y de ahí se heredan número interno (GPyC),
-- nombre, estatus, proveedor, número de contrato, montos, vigencia y monto
-- máximo ("Monto Máximo 2027"). Aquí sólo se guarda lo propio de los pagos:
--
--   pagos_2027_contrato  un renglón por servicio: tipo de contrato (abierto /
--                        cerrado), monto P.A.A.A.S., monto adjudicado,
--                        monto mínimo, factor del anexo administrativo y
--                        observaciones.
--   pagos_2027_mensual   un renglón por servicio y mes: programado en el
--                        calendario de pagos, preventivos, correctivos
--                        detectados, correctivos y deductivas.
--
-- Lo pagado, el remanente, el saldo y el avance no se guardan: se calculan
-- (utils/pagos2027.ts), así nunca quedan desfasados.
--
-- Ambas cuelgan del servicio (servicio_id → estatus_2027."ID"): si el
-- servicio se borra, sus pagos se van con él.
--
-- PERMISOS: leer, cualquiera con sesión. Capturar, quien puede editar ese
-- servicio (la misma regla que estatus_2027: ADMIN todo; OPERATOR los suyos o
-- los que no tienen responsable). Borrar, sólo ADMIN.
--
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

create table if not exists public.pagos_2027_contrato (
  servicio_id       integer primary key references public.estatus_2027("ID") on delete cascade,
  tipo_contrato     text check (tipo_contrato is null or tipo_contrato in ('Abierto', 'Cerrado')),
  monto_paaas       numeric(18,2) check (monto_paaas is null or monto_paaas >= 0),
  monto_adjudicado  numeric(18,2) check (monto_adjudicado is null or monto_adjudicado >= 0),
  monto_minimo      numeric(18,2) check (monto_minimo is null or monto_minimo >= 0),
  factor            text,
  observaciones     text,
  updated_at        timestamptz not null default now(),
  updated_by        uuid default auth.uid() references auth.users(id) on delete set null
);

create table if not exists public.pagos_2027_mensual (
  servicio_id             integer not null references public.estatus_2027("ID") on delete cascade,
  mes                     smallint not null check (mes between 1 and 12),
  programado              numeric(18,2) not null default 0 check (programado >= 0),
  preventivos             numeric(18,2) not null default 0 check (preventivos >= 0),
  correctivos_detectados  numeric(18,2) not null default 0 check (correctivos_detectados >= 0),
  correctivos             numeric(18,2) not null default 0 check (correctivos >= 0),
  deductivas              numeric(18,2) not null default 0 check (deductivas >= 0),
  updated_at              timestamptz not null default now(),
  updated_by              uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (servicio_id, mes),
  -- Lo pagado del mes no puede quedar negativo.
  constraint pagos_2027_mensual_pagado_no_negativo
    check (preventivos + correctivos_detectados + correctivos - deductivas >= 0)
);

-- Quién y cuándo, puestos por la base (no por el navegador).
create or replace function public.pagos_2027_sellar()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

drop trigger if exists pagos_2027_contrato_sellar on public.pagos_2027_contrato;
create trigger pagos_2027_contrato_sellar before insert or update on public.pagos_2027_contrato
  for each row execute function public.pagos_2027_sellar();
drop trigger if exists pagos_2027_mensual_sellar on public.pagos_2027_mensual;
create trigger pagos_2027_mensual_sellar before insert or update on public.pagos_2027_mensual
  for each row execute function public.pagos_2027_sellar();

-- La misma regla para capturar que el servicio del que cuelga.
create or replace function public.puede_capturar_pagos_2027(p_servicio integer)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select public.puede_editar_servicio(e."Responsable") from public.estatus_2027 e where e."ID" = p_servicio), false)
$$;

revoke all on function public.puede_capturar_pagos_2027(integer) from public, anon;
grant execute on function public.puede_capturar_pagos_2027(integer) to authenticated;

alter table public.pagos_2027_contrato enable row level security;
alter table public.pagos_2027_mensual enable row level security;
revoke all on public.pagos_2027_contrato, public.pagos_2027_mensual from anon, public;
grant select, insert, update, delete on public.pagos_2027_contrato, public.pagos_2027_mensual to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['pagos_2027_contrato', 'pagos_2027_mensual'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ver', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_ver', t);
    execute format('drop policy if exists %I on public.%I', t || '_capturar', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.puede_capturar_pagos_2027(servicio_id))', t || '_capturar', t);
    execute format('drop policy if exists %I on public.%I', t || '_corregir', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.puede_capturar_pagos_2027(servicio_id)) with check (public.puede_capturar_pagos_2027(servicio_id))', t || '_corregir', t);
    execute format('drop policy if exists %I on public.%I', t || '_borrar', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.current_app_role() = %L)', t || '_borrar', t, 'ADMIN');
  end loop;
end $$;

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select * from public.pagos_2027_contrato limit 5;
--   select servicio_id, mes, programado, preventivos, correctivos_detectados, correctivos, deductivas
--     from public.pagos_2027_mensual order by servicio_id, mes limit 24;
--
-- ROLLBACK
--
--   drop table if exists public.pagos_2027_mensual;
--   drop table if exists public.pagos_2027_contrato;
--   drop function if exists public.puede_capturar_pagos_2027(integer);
--   drop function if exists public.pagos_2027_sellar();
-- =============================================================================
