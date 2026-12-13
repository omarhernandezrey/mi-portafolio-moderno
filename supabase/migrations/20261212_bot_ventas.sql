-- Bot de ventas, fase 3 de 7: base de datos.
--
-- Amplía `conversations`, `messages` y `leads` (ya existen desde el chat
-- retirado en T-25) con lo que necesita el bot nuevo, y cierra la lectura
-- anónima. Idempotente: se puede ejecutar dos veces en el SQL Editor.
--
-- Estado antes de esta migración (comprobado el 2026-12-12):
--   - RLS activo y 0 políticas en las tres tablas: solo service_role accede.
--   - 20261116_harden_legacy_grants.sql ya revocó INSERT/UPDATE/DELETE, pero
--     anon y authenticated conservan SELECT, REFERENCES y TRIGGER. RLS los
--     frena hoy; esta migración quita también el permiso (segunda barrera).
--   - Todo el código usa supabaseServer (service role); nada usa la clave
--     anónima contra estas tablas.
--
-- No toca los datos del chat viejo. Las columnas nuevas quedan en NULL en las
-- filas existentes: los contadores reciben su DEFAULT 0 en un paso aparte
-- para que las conversaciones viejas no aparenten haber costado 0.
--
-- Los valores de cada CHECK son los de src/lib/bot/estado.ts;
-- __tests__/unit/bot-db-esquema.test.ts falla si se separan.
--
-- Fuera de esta fase, a propósito: política de lectura para el admin y
-- Realtime (fase 6, la bandeja), y la retención a 90 días, que ya hace
-- src/app/api/cron/database-cleanup/route.ts.

begin;

-- Tablas pequeñas, pero si algo las tiene bloqueadas mejor fallar que esperar.
set local lock_timeout = '5s';

-- 1) conversations ------------------------------------------------------------
alter table public.conversations
  add column if not exists bot_status text,
  add column if not exists temperature text,
  add column if not exists business_type text,
  add column if not exists start_page text,
  add column if not exists referrer text,
  add column if not exists device text,
  add column if not exists ip_hash text,
  add column if not exists quoted_service text,
  add column if not exists quoted_price_cop integer,
  add column if not exists gift_description text,
  add column if not exists gift_given_at timestamptz,
  add column if not exists discount_price_cop integer,
  add column if not exists discount_given_at timestamptz,
  add column if not exists tokens_in integer,
  add column if not exists tokens_out integer,
  add column if not exists cost_usd numeric(10, 6),
  add column if not exists read_at timestamptz;

alter table public.conversations
  alter column tokens_in set default 0,
  alter column tokens_out set default 0,
  alter column cost_usd set default 0;

alter table public.conversations drop constraint if exists conversations_bot_status_check;
alter table public.conversations add constraint conversations_bot_status_check
  check (bot_status in ('open', 'with_contact', 'escalated', 'closed'));

alter table public.conversations drop constraint if exists conversations_temperature_check;
alter table public.conversations add constraint conversations_temperature_check
  check (temperature in ('cold', 'warm', 'hot'));

alter table public.conversations drop constraint if exists conversations_device_check;
alter table public.conversations add constraint conversations_device_check
  check (device in ('mobile', 'desktop'));

-- Huella sha256 en hexadecimal para el límite por IP; la IP nunca se guarda.
alter table public.conversations drop constraint if exists conversations_ip_hash_check;
alter table public.conversations add constraint conversations_ip_hash_check
  check (ip_hash ~ '^[0-9a-f]{64}$');

alter table public.conversations drop constraint if exists conversations_textos_check;
alter table public.conversations add constraint conversations_textos_check
  check (
    char_length(business_type) <= 100
    and char_length(start_page) <= 300
    and char_length(referrer) <= 500
    and char_length(quoted_service) <= 100
    and char_length(gift_description) <= 300
  );

alter table public.conversations drop constraint if exists conversations_cifras_check;
alter table public.conversations add constraint conversations_cifras_check
  check (
    quoted_price_cop > 0
    and discount_price_cop > 0
    and tokens_in >= 0
    and tokens_out >= 0
    and cost_usd >= 0
  );

-- Un regalo y una rebaja por conversación: la fecha y su dato van juntos.
alter table public.conversations drop constraint if exists conversations_concesiones_check;
alter table public.conversations add constraint conversations_concesiones_check
  check (
    (gift_given_at is null) = (gift_description is null)
    and (discount_given_at is null) = (discount_price_cop is null)
  );

-- Límite de conversaciones por IP y día.
create index if not exists idx_conversations_ip_hash_created
  on public.conversations (ip_hash, created_at)
  where ip_hash is not null;

-- Bandeja del admin: conversaciones del bot, más recientes primero.
create index if not exists idx_conversations_variant_updated
  on public.conversations (variant, updated_at desc);

-- 2) messages -----------------------------------------------------------------
-- Costo por respuesta, para el tope diario y mensual. Los mensajes del
-- visitante quedan en NULL. El índice por created_at ya existe.
alter table public.messages
  add column if not exists model text,
  add column if not exists tokens_in integer,
  add column if not exists tokens_out integer,
  add column if not exists cost_usd numeric(10, 6);

alter table public.messages drop constraint if exists messages_costo_check;
alter table public.messages add constraint messages_costo_check
  check (
    char_length(model) <= 100
    and tokens_in >= 0
    and tokens_out >= 0
    and cost_usd >= 0
  );

-- 3) leads --------------------------------------------------------------------
-- Fecha de la autorización de datos en el propio lead.
alter table public.leads
  add column if not exists consent_at timestamptz;

-- Se conservan las cuatro fuentes de antes; `sales_bot` es la del bot nuevo.
alter table public.leads drop constraint if exists leads_source_check;
alter table public.leads add constraint leads_source_check
  check (source in ('contact_form', 'budget_calculator', 'chatbot', 'manual', 'sales_bot'));

-- Deduplicación por correo y teléfono. Sin UNIQUE: los datos viejos pueden
-- tener repetidos y no se borran.
create index if not exists idx_leads_email_lower
  on public.leads (lower(email));

create index if not exists idx_leads_phone
  on public.leads (phone)
  where phone is not null;

-- 4) permisos -----------------------------------------------------------------
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.leads enable row level security;

revoke all on table public.conversations, public.messages, public.leads
from public, anon, authenticated;

commit;
