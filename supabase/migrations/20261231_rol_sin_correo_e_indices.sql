-- Roles y rendimiento: el alta de usuarios deja de asignar `owner`, y se resuelven
-- las políticas y claves foráneas que marcaba el linter de rendimiento de Supabase.
--
-- Idempotente: se puede ejecutar dos veces en el SQL Editor. Todo va en una transacción.
--
-- 1) handle_new_user_role (trigger `on_auth_user_created`, AFTER INSERT en auth.users)
--    Hasta ahora daba `owner` a una dirección concreta escrita en la función y `viewer` a
--    cualquier otra. Desde aquí todo usuario nuevo entra como `viewer`. La fila `owner` que
--    ya existe en public.user_roles no se toca (ON CONFLICT y ningún UPDATE), y el panel
--    sigue exigiendo además la allowlist del servidor.
--    Si algún día hiciera falta dar `owner` a una cuenta, se hace a mano y por id, nunca
--    por correo:  update public.user_roles set role = 'owner' where id = '<uuid>';
--    Se mantienen SECURITY DEFINER y search_path vacío. CREATE OR REPLACE conserva el
--    dueño y los permisos actuales; el REVOKE de abajo solo lo deja explícito.
--
--    Nota sobre 20261116_harden_legacy_grants.sql: su comentario dice que esta función no
--    está enganchada a ningún trigger. Sí lo está (`on_auth_user_created`, activo). Revocar
--    EXECUTE a los roles de la API no afecta al trigger: Postgres no comprueba ese permiso
--    al disparar. Esa migración no se edita porque ya está aplicada; la corrección queda aquí.
--
-- 2) Índices para tres claves foráneas sin índice (advisor `unindexed_foreign_keys`).
--    Tablas pequeñas: se crean sin CONCURRENTLY, dentro de la transacción.
--
-- 3) Políticas que llamaban a auth.uid() por fila (advisor `auth_rls_initplan`).
--    Se envuelve en (select auth.uid()) para que se evalúe una vez por consulta. Solo cambia
--    la expresión USING: el nombre, el comando (SELECT), los roles y el sentido quedan igual.
--
-- Qué NO cambia: tablas, columnas, datos, permisos de tablas ni los índices sin uso que
-- también lista el linter (con este volumen no compensan el riesgo de borrarlos).

begin;

-- 1) Alta de usuarios: siempre viewer.
create or replace function public.handle_new_user_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_roles (id, email, role)
  values (new.id, new.email, 'viewer'::public.user_role)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user_role() from public, anon, authenticated;

-- 2) Índices de claves foráneas.
create index if not exists admin_audit_logs_actor_id_idx on public.admin_audit_logs (actor_id);
create index if not exists bot_settings_updated_by_idx on public.bot_settings (updated_by);
create index if not exists content_versions_actor_id_idx on public.content_versions (actor_id);

-- 3) Políticas con auth.uid() evaluado una vez.
alter policy "Users can view own role" on public.user_roles
  using ((select auth.uid()) = id);

alter policy "Owners can read audit logs" on public.admin_audit_logs
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.id = (select auth.uid())
        and ur.role = 'owner'::public.user_role
    )
  );

alter policy "Owners pueden leer el historial de contenido" on public.content_versions
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.id = (select auth.uid())
        and ur.role = 'owner'::public.user_role
    )
  );

commit;
