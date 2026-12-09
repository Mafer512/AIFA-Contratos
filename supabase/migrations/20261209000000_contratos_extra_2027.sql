-- =============================================================================
-- Contratos adicionales 2027
--
-- QUÉ CAMBIA
-- Un servicio o adquisición de 2027 tiene su contrato en estatus_2027 y sus
-- pagos en pagos_2027_contrato / pagos_2027_mensual. Algunos tienen más de un
-- contrato en el año: esos contratos adicionales (el 2, el 3…) viven aquí.
--
--   contratos_extra_2027          un renglón por contrato adicional: proveedor,
--                                 número, firma, vigencia, requisitos para
--                                 liberar pago, y sus montos para Pagos 2027.
--   contratos_extra_2027_mensual  un renglón por contrato y mes, con las mismas
--                                 columnas que pagos_2027_mensual.
--
-- El contrato principal NO se mueve: lo ya capturado queda igual.
--
-- El id lo manda la aplicación (uuid): si se corta la red a medio guardar y se
-- vuelve a intentar, el contrato no se duplica.
--
-- PERMISOS: leer, cualquiera con sesión. Capturar, quien puede editar ese
-- servicio (la misma regla que Pagos 2027). Quitar un contrato: quien puede
-- editar el servicio mientras el contrato no tenga pagos; ya con pagos, sólo
-- ADMIN. Si el servicio se borra, sus contratos y pagos se van con él.
--
-- REQUISITO: 20261207000000_pagos_2027.sql (usa sus funciones).
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

create table if not exists public.contratos_extra_2027 (
  id                     uuid primary key default gen_random_uuid(),
  servicio_id            integer not null references public.estatus_2027("ID") on delete cascade,
  orden                  integer not null default 1,
  -- Contrato (Mis servicios 2027)
  proveedor              text,
  no_contrato            text,
  fecha_firma            date,
  vigencia_inicio        date,
  vigencia_termino       date,
  garantia_cumplimiento  boolean not null default false,
  poliza_rc              boolean not null default false,
  garantia_calidad       boolean not null default false,
  -- Montos (Pagos 2027)
  tipo_contrato          text check (tipo_contrato is null or tipo_contrato in ('Abierto', 'Cerrado')),
  monto_maximo           numeric(18,2) check (monto_maximo is null or monto_maximo >= 0),
  monto_minimo           numeric(18,2) check (monto_minimo is null or monto_minimo >= 0),
  monto_adjudicado       numeric(18,2) check (monto_adjudicado is null or monto_adjudicado >= 0),
  monto_paaas            numeric(18,2) check (monto_paaas is null or monto_paaas >= 0),
  factor                 text,
  observaciones          text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  updated_by             uuid default auth.uid() references auth.users(id) on delete set null,
  constraint contratos_extra_2027_vigencia
    check (vigencia_inicio is null or vigencia_termino is null or vigencia_termino >= vigencia_inicio)
);

create index if not exists contratos_extra_2027_servicio_idx on public.contratos_extra_2027 (servicio_id, orden);

create table if not exists public.contratos_extra_2027_mensual (
  contrato_id             uuid not null references public.contratos_extra_2027(id) on delete cascade,
  mes                     smallint not null check (mes between 1 and 12),
  programado              numeric(18,2) not null default 0 check (programado >= 0),
  preventivos             numeric(18,2) not null default 0 check (preventivos >= 0),
  correctivos_detectados  numeric(18,2) not null default 0 check (correctivos_detectados >= 0),
  correctivos             numeric(18,2) not null default 0 check (correctivos >= 0),
  deductivas              numeric(18,2) not null default 0 check (deductivas >= 0),
  updated_at              timestamptz not null default now(),
  updated_by              uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (contrato_id, mes),
  -- Lo pagado del mes no puede quedar negativo.
  constraint contratos_extra_2027_mensual_pagado_no_negativo
    check (preventivos + correctivos_detectados + correctivos - deductivas >= 0)
);

-- Quién y cuándo, puestos por la base (la misma función de Pagos 2027).
drop trigger if exists contratos_extra_2027_sellar on public.contratos_extra_2027;
create trigger contratos_extra_2027_sellar before insert or update on public.contratos_extra_2027
  for each row execute function public.pagos_2027_sellar();
drop trigger if exists contratos_extra_2027_mensual_sellar on public.contratos_extra_2027_mensual;
create trigger contratos_extra_2027_mensual_sellar before insert or update on public.contratos_extra_2027_mensual
  for each row execute function public.pagos_2027_sellar();

-- ¿Quien llama puede capturar en este contrato? La regla del servicio del que cuelga.
create or replace function public.puede_capturar_contrato_extra_2027(p_contrato uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select public.puede_capturar_pagos_2027(c.servicio_id) from public.contratos_extra_2027 c where c.id = p_contrato), false)
$$;

-- ¿Ya se le pagó algo?
create or replace function public.contrato_extra_2027_con_pagos(p_contrato uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.contratos_extra_2027_mensual m
     where m.contrato_id = p_contrato
       and m.preventivos + m.correctivos_detectados + m.correctivos + m.deductivas > 0
  )
$$;

revoke all on function public.puede_capturar_contrato_extra_2027(uuid) from public, anon;
revoke all on function public.contrato_extra_2027_con_pagos(uuid) from public, anon;
grant execute on function public.puede_capturar_contrato_extra_2027(uuid) to authenticated;
grant execute on function public.contrato_extra_2027_con_pagos(uuid) to authenticated;

alter table public.contratos_extra_2027 enable row level security;
alter table public.contratos_extra_2027_mensual enable row level security;
revoke all on public.contratos_extra_2027, public.contratos_extra_2027_mensual from anon, public;
grant select, insert, update, delete on public.contratos_extra_2027, public.contratos_extra_2027_mensual to authenticated;

drop policy if exists contratos_extra_2027_ver on public.contratos_extra_2027;
create policy contratos_extra_2027_ver on public.contratos_extra_2027
  for select to authenticated using (true);
drop policy if exists contratos_extra_2027_capturar on public.contratos_extra_2027;
create policy contratos_extra_2027_capturar on public.contratos_extra_2027
  for insert to authenticated with check (public.puede_capturar_pagos_2027(servicio_id));
drop policy if exists contratos_extra_2027_corregir on public.contratos_extra_2027;
create policy contratos_extra_2027_corregir on public.contratos_extra_2027
  for update to authenticated
  using (public.puede_capturar_pagos_2027(servicio_id))
  with check (public.puede_capturar_pagos_2027(servicio_id));
drop policy if exists contratos_extra_2027_quitar on public.contratos_extra_2027;
create policy contratos_extra_2027_quitar on public.contratos_extra_2027
  for delete to authenticated
  using (
    public.current_app_role() = 'ADMIN'
    or (public.puede_capturar_pagos_2027(servicio_id) and not public.contrato_extra_2027_con_pagos(id))
  );

drop policy if exists contratos_extra_2027_mensual_ver on public.contratos_extra_2027_mensual;
create policy contratos_extra_2027_mensual_ver on public.contratos_extra_2027_mensual
  for select to authenticated using (true);
drop policy if exists contratos_extra_2027_mensual_capturar on public.contratos_extra_2027_mensual;
create policy contratos_extra_2027_mensual_capturar on public.contratos_extra_2027_mensual
  for insert to authenticated with check (public.puede_capturar_contrato_extra_2027(contrato_id));
drop policy if exists contratos_extra_2027_mensual_corregir on public.contratos_extra_2027_mensual;
create policy contratos_extra_2027_mensual_corregir on public.contratos_extra_2027_mensual
  for update to authenticated
  using (public.puede_capturar_contrato_extra_2027(contrato_id))
  with check (public.puede_capturar_contrato_extra_2027(contrato_id));
drop policy if exists contratos_extra_2027_mensual_borrar on public.contratos_extra_2027_mensual;
create policy contratos_extra_2027_mensual_borrar on public.contratos_extra_2027_mensual
  for delete to authenticated using (public.current_app_role() = 'ADMIN');

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select * from public.contratos_extra_2027 limit 5;
--   select has_table_privilege('anon', 'public.contratos_extra_2027', 'SELECT');  -- false
--
-- ROLLBACK
--
--   drop table if exists public.contratos_extra_2027_mensual;
--   drop table if exists public.contratos_extra_2027;
--   drop function if exists public.puede_capturar_contrato_extra_2027(uuid);
--   drop function if exists public.contrato_extra_2027_con_pagos(uuid);
-- =============================================================================
