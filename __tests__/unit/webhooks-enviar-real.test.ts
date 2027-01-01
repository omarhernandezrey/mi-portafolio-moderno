/**
 * Sin mocks de node:https: el lookup seguro corta antes de abrir conexión y el
 * plazo único cubre también un DNS lento.
 */
import { enviarWebhook } from '@/lib/webhooks/enviar';
import { DestinoBloqueadoError } from '@/lib/webhooks/ssrf';

const OPC = { headers: { 'Content-Type': 'application/json' }, body: '{}' };

describe('enviarWebhook con https.request real', () => {
  it('un nombre que resuelve a loopback falla con DestinoBloqueadoError', async () => {
    await expect(
      enviarWebhook('https://ejemplo.invalid/', {
        ...OPC,
        resolver: async () => [{ address: '127.0.0.1', family: 4 }],
      }),
    ).rejects.toBeInstanceOf(DestinoBloqueadoError);
  });

  it('un DNS lento agota el plazo único', async () => {
    const inicio = Date.now();
    await expect(
      enviarWebhook('https://ejemplo.invalid/', {
        ...OPC,
        timeoutMs: 150,
        resolver: () => new Promise(() => undefined),
      }),
    ).rejects.toThrow(/Tiempo de espera/);
    expect(Date.now() - inicio).toBeLessThan(2000);
  });
});
