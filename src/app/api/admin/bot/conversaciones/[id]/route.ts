import { NextRequest, NextResponse } from 'next/server';

import { writeAuditLog } from '@/lib/admin/audit';
import { requireAdmin } from '@/lib/admin/auth';
import { borrarConversacion, esUuid } from '@/lib/bot/admin';
import { EVENTOS_MARCA_CORREO } from '@/lib/bot/avisosCorreo';
import { liberarAvisosPorPrefijo } from '@/lib/notifications/dedupe';
import { supabaseServer } from '@/lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Borra una conversación del bot. El lead enlazado se conserva, sin enlace.
 * La auditoría no lleva datos del cliente: solo el id y si tenía lead.
 * Solo `owner`: borra la transcripción de un cliente y no se deshace. El
 * middleware deja pasar a `assistant` en `/api/admin/bot`; la barrera es esta.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin('owner');
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!esUuid(id)) return NextResponse.json({ error: 'Identificador inválido' }, { status: 400 });

  let resultado;
  try {
    resultado = await borrarConversacion(supabaseServer, id);
  } catch (error) {
    console.error('[admin/bot/conversaciones] no se pudo borrar:', error instanceof Error ? error.message : 'error');
    return NextResponse.json({ error: 'No se pudo borrar la conversación' }, { status: 500 });
  }
  if (!resultado.existia) return NextResponse.json({ error: 'Conversación no encontrada' }, { status: 404 });

  // Mejor esfuerzo: la conversación ya no existe; un fallo aquí no cambia la respuesta.
  try {
    await liberarAvisosPorPrefijo(EVENTOS_MARCA_CORREO, `${id}:`);
  } catch (error) {
    console.error('[admin/bot/conversaciones] no se liberaron las marcas de correo:', error instanceof Error ? error.name : 'error');
  }

  await writeAuditLog(auth.actor, {
    action: 'bot.conversation_deleted',
    resourceType: 'bot_conversation',
    resourceId: id,
    metadata: { tenia_lead: resultado.teniaLead },
  });
  return NextResponse.json({ ok: true });
}
