-- =============================================================================
-- Quien recibe una cuenta nueva escoge su contraseña la primera vez que entra
--
-- QUÉ CAMBIA
-- Al crear una cuenta en Accesos → Usuarios, la contraseña que puso el
-- administrador queda marcada como temporal, igual que las que da un superadmin
-- (20261103000000_password_temporal.sql). Al entrar con ella, el sistema abre
-- la ventana "Crea tu contraseña" y no deja pasar hasta que escoja la suya.
--
-- VENCE EN 7 DÍAS, no en 24 horas: a una cuenta nueva puede tocarle un fin de
-- semana o un puente antes de estrenarse. Si vence, un superadmin le da otra.
--
-- QUIÉN PUEDE LLAMARLA
-- Cualquier administrador activo, pero sólo para una cuenta recién creada (15
-- minutos) en la que nadie ha entrado todavía. Sin ese límite serviría para
-- hacerle vencer la contraseña a cualquiera, y eso es sólo del superadmin.
--
-- IDEMPOTENTE: se puede correr más de una vez.
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.marcar_password_temporal(uuid, uuid, integer)') is null then
    raise exception 'Aquí no están las contraseñas temporales: éste no es el proyecto de Contratos. No se cambió nada.';
  end if;
end $$;

create or replace function public.marcar_alta_temporal(p_user uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v timestamptz;
begin
  if public.current_app_role() is distinct from 'ADMIN' then
    raise exception 'Sólo un administrador puede dar de alta usuarios.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from auth.users u
     where u.id = p_user
       and u.created_at > now() - interval '15 minutes'
       and u.last_sign_in_at is null
  ) then
    raise exception 'Esa cuenta no está recién creada.' using errcode = '42501';
  end if;

  perform public.marcar_password_temporal(p_user, auth.uid());
  update public.passwords_temporales
     set vence = now() + interval '7 days'
   where user_id = p_user
  returning vence into v;
  return v;
end;
$$;

revoke all on function public.marcar_alta_temporal(uuid) from public, anon;
grant execute on function public.marcar_alta_temporal(uuid) to authenticated;

commit;

-- Para que la aplicación la vea de inmediato.
notify pgrst, 'reload schema';

-- VERIFICACIÓN: debe decir "Listo".
select case when has_function_privilege('authenticated', 'public.marcar_alta_temporal(uuid)', 'execute')
             and not has_function_privilege('anon', 'public.marcar_alta_temporal(uuid)', 'execute')
            then 'Listo' else 'Revisar permisos' end as resultado;

-- REVERTIR: drop function if exists public.marcar_alta_temporal(uuid);
