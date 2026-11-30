-- =============================================================================
-- 2027: volver a numerar los servicios desde GPyC-001, seguidos
--
-- POR QUÉ
-- Al numerar por primera vez (20261126000000) se respetaron los "No. GPYC"
-- que ya traían algunos servicios, así que la numeración de 2027 no empezaba
-- en 001 y quedó con huecos. 2027 es un programa nuevo: su numeración no
-- tiene que seguir la de años anteriores.
--
-- QUÉ HACE
-- Numera todos los servicios de estatus_2027 de nuevo: GPyC-001, GPyC-002…
-- sin huecos, en el orden en que se dieron de alta (fecha de alta y, si
-- empatan, su ID). Los que se agreguen después siguen con el siguiente número
-- (lo sigue poniendo el trigger estatus_2027_folio_gpyc).
--
-- No toca "updated_at" ni la bitácora: esos triggers se apagan sólo durante
-- este paso, igual que el del número (que no deja cambiarlo).
--
-- Correrla otra vez vuelve a numerar con el mismo orden; sólo cambia algo si
-- se borró algún servicio (cierra el hueco).
-- =============================================================================

begin;

do $$
declare
  apagados text[] := array[]::text[];
  t text;
begin
  foreach t in array array['estatus_2027_touch_updated_at', 'estatus_2027_audit_trg', 'estatus_2027_folio_gpyc'] loop
    if exists (select 1 from pg_trigger where tgrelid = 'public.estatus_2027'::regclass and tgname = t and not tgisinternal) then
      execute format('alter table public.estatus_2027 disable trigger %I', t);
      apagados := apagados || t;
    end if;
  end loop;

  -- Primero se vacían, para que el índice único no choque a medio camino.
  update public.estatus_2027 set "No. GPYC" = null where "No. GPYC" is not null;

  update public.estatus_2027 e
     set "No. GPYC" = 'GPyC-' || lpad(n.num::text, 3, '0')
    from (
      select "ID", row_number() over (order by created_at nulls last, "ID") as num
        from public.estatus_2027
    ) n
   where e."ID" = n."ID";

  foreach t in array apagados loop
    execute format('alter table public.estatus_2027 enable trigger %I', t);
  end loop;
end $$;

commit;

-- =============================================================================
-- VERIFICACIÓN
--
--   select "No. GPYC", "Nombre del Servicio.", created_at
--     from public.estatus_2027 order by "No. GPYC";
--   -- Deben ir de GPyC-001 al total, sin huecos:
--   select count(*), min("No. GPYC"), max("No. GPYC") from public.estatus_2027;
-- =============================================================================
