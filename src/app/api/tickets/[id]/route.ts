import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin/auth';
import { leadEmbebidoParaRol } from '@/lib/admin/leadsVisibles';
import { writeAuditLog } from '@/lib/admin/audit';
import { dispatchEvent } from '@/lib/events/dispatcher';

const updateSchema = z.object({
  status: z.enum(['open', 'in_progress', 'waiting_client', 'closed']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigned_to: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin('viewer');
  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const { data: ticket, error } = await supabaseServer
      .from('tickets')
      .select('*, lead:leads(*)')
      .eq('id', id)
      .single();

    if (error || !ticket) {
      return NextResponse.json({ error: 'Ticket no encontrado' }, { status: 404 });
    }

    // Falla cerrado: rol ausente = viewer. El ticket se ve; el lead del robot, no.
    return NextResponse.json({ ...ticket, lead: leadEmbebidoParaRol(ticket.lead, auth.role ?? 'viewer') });
  } catch (error) {
    console.error('Ticket detail API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin('assistant');
  if (!auth.ok) return auth.response;

  const { id } = await params;

  try {
    const body = await req.json();
    const result = updateSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });
    }

    const { data: ticket, error } = await supabaseServer
      .from('tickets')
      .update({ ...result.data, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await writeAuditLog(auth.actor, {
      action: 'ticket.update',
      resourceType: 'ticket',
      resourceId: id,
      metadata: result.data,
    });

    if (result.data.status === 'closed') {
      await dispatchEvent('ticket.closed', {
        id: ticket.id,
        title: ticket.title,
        priority: ticket.priority,
        lead_id: ticket.lead_id,
        status: 'closed',
      }).catch((error) =>
        console.error('dispatchEvent ticket.closed error:', error)
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Ticket update API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
