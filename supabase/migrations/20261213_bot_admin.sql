-- Bot de ventas, fase 6 de 7: la bandeja del admin.
--
-- Da al panel lo que necesita para mostrar el bot en vivo y apagarlo:
--   1) `bot_settings`: el interruptor del admin (una sola fila).
--   2) Lectura de `conversations` y `messages` para `authenticated`, solo con
--      rol `assistant`, o `owner` con MFA (aal2), vía `private.bot_puede_leer()`.
--      Hace falta para que Realtime entregue eventos: Realtime evalúa las
--      políticas con el JWT del usuario.
--   3) `conversations` y `messages` en la publicación `supabase_realtime`.
--   4) `conversations.last_activity_at` (último mensaje, orden de la bandeja; no
--      `updated_at`, que cambia también al marcar leída), `last_user_message_at`
--      (último mensaje del cliente) y la columna generada `no_leida`.
--   5) `bot_ultimos_mensajes(ids)`: el último mensaje de cada conversación de
--      una página, en una sola llamada.
--   6) `bot_conteos_mes(desde, hasta)`: los indicadores los cuenta la base.
--   7) `leads.conversation_id` pasa a `on delete set null`: borrar una
--      conversación conserva su lead en la misma sentencia.
--   Las funciones de 5 y 6 solo las ejecuta `service_role`.
--
-- Idempotente: se puede ejecutar dos veces en el SQL Editor.
--
-- Por qué NO se abre a `viewer`: `handle_new_user_role` da el rol `viewer` a
-- todo usuario que se registra. Un visitante que creara una cuenta leería los
-- nombres, teléfonos y correos que dejan los clientes. Por eso la política
-- nombra `assistant` y `owner` y nunca `viewer`.
--
-- Qué NO cambia: la clave anónima sigue sin acceso (nada se concede a `anon`),
-- y nadie escribe con la clave de un usuario: sin INSERT, UPDATE ni DELETE.
-- Todas las escrituras (guardar mensajes, marcar leído, borrar, cambiar el
-- interruptor) las hace el servidor con la clave de servicio.
--
-- La página sigue leyendo con la clave de servicio; Realtime solo avisa de que
-- algo cambió y la página vuelve a leer. El contenido nunca viaja por el canal
-- hacia la interfaz.
--
-- El valor de `variant` del bot es el de VARIANTE_BOT en src/lib/bot/estado.ts;
-- __tests__/unit/bot-admin-esquema.test.ts falla si la migración se aparta.

begin;

set local lock_timeout = '5s';

-- 1) bot_settings ---------------------------------------------------------------
-- Una sola fila: `id` es siempre true. Apagado por defecto: el bot nuevo solo
-- responde cuando Omar lo enciende (y `BOT_VENTAS_ENABLED` también está activo).
create table if not exists public.bot_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid null references auth.users on delete set null
);

alter table public.bot_settings enable row level security;

-- Sin políticas: solo el servidor (clave de servicio) la lee y la escribe.
revoke all on table public.bot_settings from public, anon, authenticated;

insert into public.bot_settings (id, enabled) values (true, false)
on conflict do nothing;

-- 2) lectura del admin ----------------------------------------------------------
-- La política NO llama a `public.get_auth_role()`: 20261116 le quitó EXECUTE a
-- `authenticated` a propósito, y una política se evalúa con los permisos de
-- quien consulta («permission denied for function get_auth_role»: Realtime no
-- entregaba nada). El permiso vive en una función propia, en un esquema que la
-- API no expone, ejecutable solo por `authenticated`.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- security definer: lee `user_roles`, que `authenticated` no puede leer.
create or replace function private.bot_puede_leer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    where r.id = (select auth.uid())
      and (
        r.role = 'assistant'
        or (r.role = 'owner' and coalesce((select auth.jwt()->>'aal'), '') = 'aal2')
      )
  );
$$;

revoke all on function private.bot_puede_leer() from public, anon;
grant execute on function private.bot_puede_leer() to authenticated;

grant select on public.conversations, public.messages to authenticated;

drop policy if exists bot_admin_lee_conversaciones on public.conversations;
create policy bot_admin_lee_conversaciones
  on public.conversations
  for select
  to authenticated
  using ((select private.bot_puede_leer()));

drop policy if exists bot_admin_lee_mensajes on public.messages;
create policy bot_admin_lee_mensajes
  on public.messages
  for select
  to authenticated
  using ((select private.bot_puede_leer()));

-- 3) Realtime -------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;

-- 4) la conversación sube con cada mensaje ------------------------------------
-- `last_activity_at`: último mensaje de cualquier rol (orden de la bandeja).
-- `last_user_message_at`: último mensaje del cliente (si hay algo sin leer).
alter table public.conversations add column if not exists last_activity_at timestamptz;
alter table public.conversations add column if not exists last_user_message_at timestamptz;

-- Relleno de las filas que ya existían. Con el trigger de updated_at apagado
-- mientras tanto, para no reescribir esa columna en todas las filas. Una
-- segunda ejecución no encuentra filas por rellenar y no cambia nada.
alter table public.conversations disable trigger trg_conversations_updated_at;

update public.conversations c
set last_activity_at = coalesce(
  (select max(m.created_at) from public.messages m where m.conversation_id = c.id),
  c.created_at,
  now()
)
where c.last_activity_at is null;

update public.conversations c
set last_user_message_at = u.ultimo
from (
  select m.conversation_id, max(m.created_at) as ultimo
  from public.messages m
  where m.role = 'user'
  group by m.conversation_id
) u
where u.conversation_id = c.id
  and c.last_user_message_at is distinct from u.ultimo;

alter table public.conversations enable trigger trg_conversations_updated_at;

alter table public.conversations alter column last_activity_at set default now();
alter table public.conversations alter column last_activity_at set not null;

-- Sin leer: nunca abierta, o el cliente escribió después de abrirla. Un
-- mensaje del bot no la vuelve no leída. Generada: nadie la escribe a mano.
alter table public.conversations add column if not exists no_leida boolean
  generated always as (
    read_at is null
    or (last_user_message_at is not null and read_at < last_user_message_at)
  ) stored;

create index if not exists idx_conversations_bot_actividad
  on public.conversations (last_activity_at desc)
  where variant = 'sales_bot';

create index if not exists idx_messages_conversacion_fecha
  on public.messages (conversation_id, created_at desc);

-- Corre con el rol que inserta (el servidor); no es security definer.
-- `greatest` evita que un mensaje con hora anterior la haga retroceder.
create or replace function public.bot_tocar_conversacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.conversations
  set last_activity_at = greatest(last_activity_at, new.created_at),
      last_user_message_at = case
        when new.role = 'user' then greatest(coalesce(last_user_message_at, new.created_at), new.created_at)
        else last_user_message_at
      end
  where id = new.conversation_id;
  return new;
end;
$$;

revoke all on function public.bot_tocar_conversacion() from public, anon, authenticated;

drop trigger if exists trg_messages_tocar_conversacion on public.messages;
create trigger trg_messages_tocar_conversacion
  after insert on public.messages
  for each row execute function public.bot_tocar_conversacion();

-- 5) último mensaje de cada conversación de una página -------------------------
-- Uno por conversación, sin importar cuán largas sean (un `limit` sobre todos
-- los mensajes de la página dejaba conversaciones sin su último mensaje).
-- Solo el servidor (service_role) la llama.
create or replace function public.bot_ultimos_mensajes(p_ids uuid[])
returns table (conversation_id uuid, content text, created_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select distinct on (m.conversation_id) m.conversation_id, left(m.content, 400), m.created_at
  from public.messages m
  where m.conversation_id = any(p_ids)
  order by m.conversation_id, m.created_at desc;
$$;

revoke all on function public.bot_ultimos_mensajes(uuid[]) from public, anon, authenticated;
grant execute on function public.bot_ultimos_mensajes(uuid[]) to service_role;

-- 6) indicadores de un mes ----------------------------------------------------------
-- La base cuenta; la página ya no descarga las filas. «Con datos» = with_contact,
-- o celular o correo no vacíos. `p_hasta` nulo = sin límite superior.
create or replace function public.bot_conteos_mes(p_desde timestamptz, p_hasta timestamptz)
returns table (conversaciones bigint, con_datos bigint, cotizaciones bigint)
language sql
stable
set search_path = ''
as $$
  select
    count(*),
    count(*) filter (
      where c.bot_status = 'with_contact'
        or nullif(btrim(c.visitor_phone, E' \t\r\n'), '') is not null
        or nullif(btrim(c.visitor_email, E' \t\r\n'), '') is not null
    ),
    count(*) filter (where nullif(btrim(c.quoted_service, E' \t\r\n'), '') is not null)
  from public.conversations c
  where c.variant = 'sales_bot'
    and c.created_at >= p_desde
    and (p_hasta is null or c.created_at < p_hasta);
$$;

revoke all on function public.bot_conteos_mes(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.bot_conteos_mes(timestamptz, timestamptz) to service_role;

-- 7) borrar una conversación conserva su lead -----------------------------------
-- Con `on delete set null`, borrar la conversación desenlaza el lead en la
-- misma sentencia: no hay un paso intermedio que pueda quedar a medias.
alter table public.leads drop constraint if exists leads_conversation_id_fkey;
alter table public.leads
  add constraint leads_conversation_id_fkey
  foreign key (conversation_id) references public.conversations (id) on delete set null;

commit;
