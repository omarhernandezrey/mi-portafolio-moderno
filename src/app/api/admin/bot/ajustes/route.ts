import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { serverEnv } from '@/config/env';
import { writeAuditLog } from '@/lib/admin/audit';
import { requireAdmin } from '@/lib/admin/auth';
import { guardarInterruptor, leerInterruptor } from '@/lib/bot/ajustes';
import { interruptorCacheado } from '@/lib/bot/interruptor';
import { supabaseServer } from '@/lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIN_CACHE = { 'Cache-Control': 'no-store' } as const;

const cuerpoSchema = z.strictObject({ enabled: z.boolean() });

/** Estado del interruptor del admin y de la variable de entorno que manda sobre él. */
export async function GET() {
  const auth = await requireAdmin('assistant');
  if (!auth.ok) return auth.response;

  const enabled = await leerInterruptor(supabaseServer);
  return NextResponse.json({ enabled, envEnabled: serverEnv.BOT_VENTAS_ENABLED }, { headers: SIN_CACHE });
}

/** Enciende o apaga el bot. Solo `owner`; queda en la auditoría. */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin('owner');
  if (!auth.ok) return auth.response;

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 });
  }
  const r = cuerpoSchema.safeParse(json);
  if (!r.success) return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 });

  try {
    await guardarInterruptor(supabaseServer, r.data.enabled, auth.actor.userId);
    interruptorCacheado.invalidar();
  } catch (error) {
    console.error('[admin/bot/ajustes] no se pudo guardar:', error instanceof Error ? error.message : 'error');
    return NextResponse.json({ error: 'No se pudo guardar el ajuste' }, { status: 500 });
  }

  await writeAuditLog(auth.actor, {
    action: 'bot.settings_updated',
    resourceType: 'bot_settings',
    metadata: { enabled: r.data.enabled },
  });
  return NextResponse.json({ enabled: r.data.enabled }, { headers: SIN_CACHE });
}
