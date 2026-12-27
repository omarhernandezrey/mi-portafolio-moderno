-- Bot de ventas: tarjetas en los mensajes del asistente.
--
-- Añade `messages.attachments` (jsonb, nula si el mensaje no lleva tarjetas): las tarjetas de proyecto y de
-- cotización que el bot mostró con ese mensaje, para que la bandeja del admin las pinte como las vio el cliente.
-- La aplicación las valida al leerlas; la base no impone forma.
--
-- Idempotente: se puede ejecutar dos veces en el SQL Editor.
-- La aplicación funciona sin ella: mientras la columna no exista, guarda los mensajes sin tarjetas (y lo avisa
-- en el registro del servidor). Se aplica junto al merge de esta entrega para que ningún mensaje caiga en ese camino.
--
-- Qué NO cambia: sin índice, sin valor por defecto, sin tocar RLS ni permisos. La columna nueva hereda los de la
-- tabla (`authenticated`: SELECT; `service_role`: todo).

begin;

alter table public.messages
  add column if not exists attachments jsonb;

comment on column public.messages.attachments is
  'Tarjetas del mensaje (proyectos y cotización), validadas por la aplicación; nula si no hay.';

-- Que la API REST conozca la columna en cuanto se aplica.
notify pgrst, 'reload schema';

commit;
