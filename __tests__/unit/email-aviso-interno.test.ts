/** `sendInternalNotification`: nunca lanza y dice si el correo salió; Resend simulado, sin red. */
const mockSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: (...a: unknown[]) => mockSend(...a) } })),
}));

jest.mock('@/config/env', () => ({
  serverEnv: { RESEND_API_KEY: 're_clave_de_prueba' },
  clientEnv: { NEXT_PUBLIC_CALCOM_CONSULT_URL: 'https://cal.example.com/x' },
}));

import { serverEnv } from '@/config/env';
import { sendInternalNotification } from '@/lib/chatbot/email';

const mockEnv = serverEnv as { RESEND_API_KEY: string };

const correo = { subject: 'Asunto', html: '<p>hola</p>', text: 'hola' };

beforeEach(() => {
  mockSend.mockReset();
  mockEnv.RESEND_API_KEY = 're_clave_de_prueba';
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('sendInternalNotification', () => {
  it('sin RESEND_API_KEY: no envía y no lanza', async () => {
    mockEnv.RESEND_API_KEY = '';
    const r = await sendInternalNotification(correo);
    expect(r.sent).toBe(false);
    expect(r.reason).toBeTruthy();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('éxito: { sent: true } y manda asunto, html, texto y replyTo cuando lo hay', async () => {
    mockSend.mockResolvedValue({ data: { id: 'x' }, error: null });
    const r = await sendInternalNotification({ ...correo, replyTo: 'ana@example.com' });
    expect(r).toEqual({ sent: true });
    const arg = mockSend.mock.calls[0][0];
    expect(arg).toMatchObject({ subject: 'Asunto', html: '<p>hola</p>', text: 'hola', replyTo: 'ana@example.com' });
    expect(arg.to).toHaveLength(1);
  });

  it('sin replyTo no manda la clave', async () => {
    mockSend.mockResolvedValue({ data: {}, error: null });
    await sendInternalNotification(correo);
    expect(mockSend.mock.calls[0][0]).not.toHaveProperty('replyTo');
  });

  it('error devuelto por Resend: { sent: false, reason } sin volcar el cuerpo del correo', async () => {
    mockSend.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'detalle con <p>hola</p>' } });
    const r = await sendInternalNotification(correo);
    expect(r).toEqual({ sent: false, reason: 'validation_error' });
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toContain('hola');
  });

  // El texto libre del proveedor puede traer la dirección de destino o parte del correo: no sale de aquí.
  it('error de Resend sin nombre: motivo genérico, nunca el texto del proveedor', async () => {
    mockSend.mockResolvedValue({ data: null, error: { message: 'rechazado: buzon-de-destino lleno' } });
    const r = await sendInternalNotification(correo);
    expect(r).toEqual({ sent: false, reason: 'error-resend' });
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toContain('buzon-de-destino');
  });

  it('excepción: { sent: false, reason } y no se propaga', async () => {
    mockSend.mockRejectedValue(new TypeError('red caída: <p>hola</p>'));
    const r = await sendInternalNotification(correo);
    expect(r).toEqual({ sent: false, reason: 'TypeError' });
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toContain('hola');
  });
});
