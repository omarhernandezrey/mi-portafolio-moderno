import { obtenerDependencias } from '@/lib/bot/dependencias';
import { manejarChat } from '@/lib/bot/manejador';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Segundos: cubre el plazo del turno (15 s) con holgura para la base de datos. */
export const maxDuration = 30;

export async function POST(req: Request): Promise<Response> {
  return manejarChat(req, obtenerDependencias());
}
