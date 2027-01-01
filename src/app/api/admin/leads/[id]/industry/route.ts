import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseServer } from '@/lib/supabaseServer';
import { requireAdmin } from '@/lib/admin/auth';
import { writeAuditLog } from '@/lib/admin/audit';
import { respuestaErrorBd } from '@/lib/admin/errorBd';

const EsquemaId = z.string().uuid();
const EsquemaCuerpo = z.object({ industry: z.string().trim().min(1).max(80) });

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin('assistant');
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!EsquemaId.safeParse(id).success) {
    return NextResponse.json({ error: 'Identificador inválido' }, { status: 400 });
  }

  try {
    const cuerpo = EsquemaCuerpo.safeParse(await req.json().catch(() => null));
    if (!cuerpo.success) {
      return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
    }
    const { industry } = cuerpo.data;

    const { data, error } = await supabaseServer
      .from('leads')
      .update({ industry })
      .eq('id', id)
      .select('id');

    if (error) return respuestaErrorBd(error, 'admin/leads/[id]/industry');

    if (!data || data.length === 0) {
      return NextResponse.json({ error: 'Lead no encontrado' }, { status: 404 });
    }

    await writeAuditLog(auth.actor, {
      action: 'lead.industry_update',
      resourceType: 'lead',
      resourceId: id,
      metadata: { industry },
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Lead industry update error:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
