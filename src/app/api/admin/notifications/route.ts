import { NextResponse } from 'next/server';

import { requireAdmin } from '@/lib/admin/auth';
import { leerAvisosPanel } from '@/lib/admin/avisosPanelLectura';
import { supabaseServer } from '@/lib/supabaseServer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SIN_CACHE = { 'Cache-Control': 'no-store' } as const;

/** Lo pendiente para el rol que pregunta (campana y contadores del menú). Sin parámetros de entrada. */
export async function GET() {
  const auth = await requireAdmin('viewer');
  if (!auth.ok) return auth.response;

  try {
    // Falla cerrado: un rol ausente se trata como `viewer`, el que menos ve (igual que las rutas vecinas).
    const avisos = await leerAvisosPanel(supabaseServer, auth.role ?? 'viewer');
    return NextResponse.json(avisos, { headers: SIN_CACHE });
  } catch (error) {
    // El mensaje del Error ya es solo un código (`avisos-db …` / `bot-db …`): nunca el de la base.
    console.error('[avisos] no se pudieron leer:', error instanceof Error ? error.message : 'error');
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500, headers: SIN_CACHE });
  }
}
