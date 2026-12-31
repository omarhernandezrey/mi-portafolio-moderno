import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import crypto from 'crypto';
import { requireAdmin } from '@/lib/admin/auth';
import { writeAuditLog } from '@/lib/admin/audit';
import { assertSafeWebhookUrl } from '@/lib/webhooks/ssrf';
import { enviarWebhook } from '@/lib/webhooks/enviar';

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin('owner');
  if (!auth.ok) return auth.response;

  const { id } = await params;

  const { data: webhook, error } = await supabaseServer
    .from('webhooks')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !webhook) {
    return NextResponse.json({ error: 'Webhook no encontrado' }, { status: 404 });
  }

  const safety = await assertSafeWebhookUrl(webhook.url);
  if (!safety.ok) {
    return NextResponse.json({ error: `Destino bloqueado: ${safety.error}` }, { status: 400 });
  }

  const timestamp = Date.now();
  const payload = {
    event: 'ping',
    payload: {
      webhook_id: id,
      message: 'Test ping from Admin Suite — Omar Hernández Portfolio',
    },
    timestamp,
  };

  const body = JSON.stringify(payload);
  const signature = crypto
    .createHmac('sha256', webhook.secret)
    .update(body)
    .digest('hex');

  let responseStatus: number | null = null;
  let responseBody: string | null = null;
  let errorMsg: string | null = null;

  try {
    // `enviarWebhook` conecta a la IP ya validada y no sigue redirecciones:
    // un destino con IP pública no puede llevar la petición a una dirección
    // interna, y el cuerpo de una respuesta ajena no acaba en
    // `webhook_logs.response_body`. El cuerpo se limita a 1000 caracteres.
    const res = await enviarWebhook(webhook.url, {
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': `sha256=${signature}`,
        'X-Webhook-Event': 'ping',
        'X-Webhook-ID': id,
        'X-Webhook-Timestamp': timestamp.toString(),
      },
      body,
      timeoutMs: 10000,
      maxCaracteres: 1000,
    });

    responseStatus = res.status;
    responseBody = res.body;
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : 'Timeout o error de red';
  }

  await supabaseServer.from('webhook_logs').insert({
    webhook_id: id,
    event_type: 'ping',
    payload,
    response_status: responseStatus,
    response_body: responseBody,
    error: errorMsg,
    attempt: 1,
  });

  const success = !errorMsg && responseStatus !== null && responseStatus < 400;

  await writeAuditLog(auth.actor, {
    action: 'webhook.test',
    resourceType: 'webhook',
    resourceId: id,
    metadata: { success, status: responseStatus, error: errorMsg },
  });

  return NextResponse.json({
    success,
    status: responseStatus,
    error: errorMsg,
  });
}
