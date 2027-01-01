/**
 * Crítica de diseño 2 (P2): un 429 o un 503 se mostraban como «Revise su conexión», que culpa al visitante de un
 * fallo que no es suyo y le invita a reintentar algo que volverá a fallar. Cada causa lleva su propio código.
 */
import { ChatHttpError, ChatTimeoutError, clasificarErrorChat } from '@/lib/robot/chat/transporte';

describe('clasificarErrorChat', () => {
  it('el plazo agotado es «timeout»', () => {
    expect(clasificarErrorChat(new ChatTimeoutError(), true)).toBe('timeout');
  });

  it('un 429 sin Retry-After es «limite»: reintentar en seguida no sirve', () => {
    expect(clasificarErrorChat(new ChatHttpError(429), true)).toBe('limite');
    expect(clasificarErrorChat(new ChatHttpError(429, null), true)).toBe('limite');
  });

  it('un 429 con Retry-After es «ritmo»: es pasajero y se puede reintentar (crítica 3)', () => {
    expect(clasificarErrorChat(new ChatHttpError(429, 3), true)).toBe('ritmo');
  });

  it('Retry-After solo cuenta en un 429', () => {
    expect(clasificarErrorChat(new ChatHttpError(503, 3), true)).toBe('servidor');
  });

  it.each([500, 502, 503, 504, 400, 403, 409, 200])('un %s del servidor es «servidor», no un fallo de la conexión del visitante', (status) => {
    expect(clasificarErrorChat(new ChatHttpError(status), true)).toBe('servidor');
  });

  it('el fallo de fetch (TypeError) es «red»', () => {
    expect(clasificarErrorChat(new TypeError('Failed to fetch'), true)).toBe('red');
  });

  it('sin conexión es «red» aunque el error no sea un TypeError', () => {
    expect(clasificarErrorChat(new Error('cualquiera'), false)).toBe('red');
  });

  it('un error desconocido con conexión es «servidor»: no se culpa a la red del visitante', () => {
    expect(clasificarErrorChat(new Error('cualquiera'), true)).toBe('servidor');
    expect(clasificarErrorChat('texto suelto', true)).toBe('servidor');
  });

  it('el límite gana aunque el navegador diga que no hay conexión: la respuesta llegó', () => {
    expect(clasificarErrorChat(new ChatHttpError(429), false)).toBe('limite');
  });
});
