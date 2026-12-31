import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { notifyTelegram } from '@/lib/chatbot/telegram';
import { requireAdmin } from '@/lib/admin/auth';
import { writeAuditLog } from '@/lib/admin/audit';
import { dispatchEvent } from '@/lib/events/dispatcher';
import { respuestaErrorBd } from '@/lib/admin/errorBd';

/**
 * Confirmación manual de pago (por ejemplo desde el admin tras verificar Wompi/Nequi).
 * PROTEGIDA: solo roles assistant+ — NUNCA expuesta al público ni al cliente.
 * Nota: los pagos reales del cliente se confirman vía onboarding con token.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin('assistant');
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const { leadId, amount, method } = body;

    if (!leadId || !amount || !method) {
      return NextResponse.json({ error: 'Missing required fields (leadId, amount, method)' }, { status: 400 });
    }

    // Append de nota de pago SIN destruir el contexto original del lead
    const { data: current, error: errorLectura } = await supabaseServer
      .from('leads')
      .select('notes')
      .eq('id', leadId)
      .maybeSingle();

    if (errorLectura) return respuestaErrorBd(errorLectura, 'payment/confirm');
    if (!current) {
      return NextResponse.json({ error: 'Lead no encontrado' }, { status: 404 });
    }

    const paymentNote = `[${new Date().toISOString().split('T')[0]}] PAGO CONFIRMADO: ${amount} vía ${method} (por ${auth.email})`;
    const notes = current.notes
      ? `${current.notes}\n${paymentNote}`
      : paymentNote;

    // Transición atómica: solo la primera confirmación pasa el lead a `paid`
    // y fija `paid_at`. Una reconfirmación (o dos peticiones a la vez) no
    // vuelve a fila aquí, así que no repite `lead.paid` ni pisa la fecha.
    const { data: transicion, error: errorTransicion } = await supabaseServer
      .from('leads')
      .update({ status: 'paid', paid_at: new Date().toISOString() })
      .eq('id', leadId)
      .neq('status', 'paid')
      .select('id');

    if (errorTransicion) return respuestaErrorBd(errorTransicion, 'payment/confirm');
    const esTransicion = Array.isArray(transicion) && transicion.length > 0;

    // La nota se añade siempre: cada confirmación registra su pago.
    const { data, error } = await supabaseServer
      .from('leads')
      .update({ notes })
      .eq('id', leadId)
      .select('name, email')
      .single();

    if (error) return respuestaErrorBd(error, 'payment/confirm');

    const notificationText = `
💰 *¡PAGO CONFIRMADO!*
-------------------------
👤 *Cliente:* ${data?.name || 'No especificado'}
📧 *Email:* ${data?.email || 'No especificado'}
💵 *Monto:* ${amount}
💳 *Método:* ${method}
✍️ *Registrado por:* ${auth.email}
-------------------------
El estado del lead ha sido actualizado a 'paid'.
    `.trim();

    await notifyTelegram(notificationText);

    await writeAuditLog(auth.actor, {
      action: 'lead.payment_confirm',
      resourceType: 'lead',
      resourceId: leadId,
      metadata: { amount, method },
    });

    // Solo en la transición real: reconfirmar un lead ya pagado no repite webhooks.
    if (esTransicion) {
      await dispatchEvent('lead.paid', {
        id: leadId,
        name: data?.name ?? null,
        email: data?.email ?? null,
        amount,
        method,
        status: 'paid',
        confirmed_by: auth.email,
      }).catch((error) => console.error('dispatchEvent lead.paid error:', error));
    }

    return NextResponse.json({
      success: true,
      message: 'Payment confirmed and notified successfully'
    });

  } catch (error) {
    console.error('Payment confirmation endpoint error:', error);
    return NextResponse.json({ error: 'Internal server error processing payment confirmation' }, { status: 500 });
  }
}
