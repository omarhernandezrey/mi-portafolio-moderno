import { supabaseServer } from '@/lib/supabaseServer';
import crypto from 'crypto';
import { assertSafeWebhookUrl, DestinoBloqueadoError } from '@/lib/webhooks/ssrf';
import { enviarWebhook, mensajeErrorEnvio } from '@/lib/webhooks/enviar';
import type { WebhookEvent } from '@/lib/webhooks/events';

export type { WebhookEvent } from '@/lib/webhooks/events';

export async function dispatchEvent(event: WebhookEvent, payload: Record<string, unknown>) {
  // 1. Buscar webhooks activos suscritos a este evento
  const { data: webhooks, error } = await supabaseServer
    .from('webhooks')
    .select('*')
    .eq('active', true)
    .contains('events', [event]);

  if (error) {
    console.error('Error fetching webhooks:', error);
    return;
  }

  if (!webhooks || webhooks.length === 0) return;

  // 2. Disparar cada webhook de forma asíncrona
  const dispatchPromises = (webhooks as { id: string; url: string; secret: string }[]).map(webhook =>
    sendWebhookRequest(webhook, event, payload)
  );

  await Promise.allSettled(dispatchPromises);
}

async function sendWebhookRequest(webhook: { id: string; url: string; secret: string }, event: WebhookEvent, payload: Record<string, unknown>, attempt = 1) {
  const timestamp = Date.now();
  const body = JSON.stringify({
    event,
    payload,
    timestamp
  });

  // Firmar el payload con el secreto del webhook usando HMAC-SHA256
  const signature = crypto
    .createHmac('sha256', webhook.secret)
    .update(body)
    .digest('hex');
  const safety = await assertSafeWebhookUrl(webhook.url);
  if (!safety.ok) {
    console.error(`Webhook ${webhook.id} bloqueado por SSRF: ${safety.error}`);
    await supabaseServer.from('webhook_logs').insert({
      webhook_id: webhook.id,
      event_type: event,
      payload,
      error: `Destino bloqueado: ${safety.error}`,
      attempt,
    });
    return;
  }

  try {
    // `enviarWebhook` conecta a la IP ya validada (lookup seguro) y NO sigue
    // redirecciones: un 302 de un destino con IP pública, p. ej. hacia la
    // metadata de la nube, se registra como lo que es, una respuesta 3xx.
    // Timeout de 10 segundos y cuerpo de respuesta limitado a 1000 caracteres.
    const res = await enviarWebhook(webhook.url, {
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': `sha256=${signature}`,
        'X-Webhook-Timestamp': timestamp.toString(),
        'X-Webhook-Event': event,
        'X-Webhook-ID': webhook.id,
        'User-Agent': 'OmarPortafolio-Webhook/1.0'
      },
      body,
      timeoutMs: 10000,
      maxCaracteres: 1000,
    });

    // Registrar log
    await supabaseServer.from('webhook_logs').insert({
      webhook_id: webhook.id,
      event_type: event,
      payload,
      response_status: res.status,
      response_body: res.body, // ya limitado a 1000 caracteres
      attempt
    });

    // Política de reintentos (si falla con 5xx o timeout)
    const ok = res.status >= 200 && res.status < 300;
    if (!ok && res.status >= 500 && attempt < 3) {
      await wait(Math.pow(2, attempt) * 1000); // 2s, 4s...
      return sendWebhookRequest(webhook, event, payload, attempt + 1);
    }

  } catch (err: unknown) {
    const errorMessage = mensajeErrorEnvio(err);
    const code = (err as { code?: unknown } | null)?.code;
    console.error(`Webhook ${webhook.id} delivery failed (${typeof code === 'string' ? code : 'sin código'}):`, errorMessage);

    await supabaseServer.from('webhook_logs').insert({
      webhook_id: webhook.id,
      event_type: event,
      payload,
      error: errorMessage,
      attempt
    });

    // Un destino bloqueado por la política no mejora al reintentar.
    if (err instanceof DestinoBloqueadoError) return;

    if (attempt < 3) {
      await wait(Math.pow(2, attempt) * 1000);
      return sendWebhookRequest(webhook, event, payload, attempt + 1);
    }
  }
}

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
