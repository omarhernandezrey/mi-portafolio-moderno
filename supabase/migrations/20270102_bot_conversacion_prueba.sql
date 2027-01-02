-- Bot de ventas, segunda ronda, falla 2: las conversaciones de prueba de Omar.
--
-- Qué hace:
--   1) `conversations.is_test`: la conversación la abrió Omar con su sesión del panel (rol owner con MFA;
--      lo decide solo el servidor, src/lib/bot/sesionDueno.ts). No gasta el cupo de 3 conversaciones por IP,
--      no avisa por Telegram ni correo (salvo los avisos de gasto), no crea lead y no suma a los indicadores.
--   2) `bot_conteos_mes` deja de contar las de prueba. El cuerpo es el de 20261213 más `and not c.is_test`.
--
-- Idempotente: se puede ejecutar dos veces en el SQL Editor.
--
-- Si aún no está aplicada: el bot crea la conversación del dueño sin la marca y el cupo de la IP cuenta como
-- antes (lo deja en el registro con «conversations.is_test no existe»). El panel sí la necesita: se aplica
-- antes de desplegar el código.
--
-- Qué NO cambia: ninguna fila existente (todas quedan `is_test = false`, como reales), ninguna política RLS,
-- los permisos de la función ni el gasto, que se sigue sumando entero porque es dinero real.

begin;

alter table public.conversations
  add column if not exists is_test boolean not null default false;

comment on column public.conversations.is_test is
  'Conversación de prueba: la abrió el dueño con su sesión del panel. No gasta cupo por IP, no avisa, no crea lead y no suma a los indicadores.';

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
    and not c.is_test
    and c.created_at >= p_desde
    and (p_hasta is null or c.created_at < p_hasta);
$$;

revoke all on function public.bot_conteos_mes(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.bot_conteos_mes(timestamptz, timestamptz) to service_role;

notify pgrst, 'reload schema';

commit;
