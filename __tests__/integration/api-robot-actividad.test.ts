/**
 * `GET /api/robot/actividad`: la actividad de GitHub que enseña la tablet del robot.
 *
 *  - lee con el cliente anon (no el de service role) la última fila por repo;
 *  - responde solo agregados, sin nombres de repositorios, con caché de una hora;
 *  - ante cualquier fallo devuelve 503 genérico, sin detalles internos y sin caché.
 */
const mockObtener = jest.fn();
jest.mock('@/lib/metrics/github-metrics-query', () => ({
  obtenerUltimasMetricasPorRepo: (...a: unknown[]) => mockObtener(...a),
}));
const mockCliente = { from: jest.fn() };
jest.mock('@/lib/supabase/public', () => ({ crearClientePublico: () => mockCliente }));
jest.mock('@/lib/supabaseServer', () => {
  throw new Error('la ruta pública no debe importar el cliente de service role');
});

import { GET, dynamic } from '@/app/api/robot/actividad/route';
import { ActividadSchema } from '@/lib/robot/tablero/esquema';
import { hoyEnBogota } from '@/lib/github';

beforeEach(() => {
  mockObtener.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('GET /api/robot/actividad', () => {
  it('200 con el DTO, caché de una hora y sin nombres de repos', async () => {
    mockObtener.mockResolvedValue([
      { repo: 'omar/repo-secreto', daily_activity: [{ fecha: hoyEnBogota(), commits: 6 }], languages_bytes: { TypeScript: 10 } },
    ]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=3600');
    const cuerpo = await res.json();
    expect(ActividadSchema.safeParse(cuerpo).success).toBe(true);
    expect(cuerpo.commits30).toBe(6);
    expect(JSON.stringify(cuerpo)).not.toContain('repo-secreto');
    expect(mockObtener).toHaveBeenCalledWith(mockCliente);
    // Dinámica: un 503 nunca se prerenderiza ni se guarda; la caché la da el CDN solo en 200.
    expect(dynamic).toBe('force-dynamic');
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=3600');
  });

  it('el DTO lleva el día de la última captura (respalda el «EN VIVO» del tablero)', async () => {
    mockObtener.mockResolvedValue([
      { repo: 'a', daily_activity: [], languages_bytes: {}, captured_at: '2026-12-13' },
      { repo: 'b', daily_activity: [], languages_bytes: {}, captured_at: '2026-12-14' },
    ]);
    const cuerpo = await (await GET()).json();
    expect(cuerpo.actualizado).toBe('2026-12-14');
  });

  it('503 genérico si la consulta falla (null), lanza o no hay filas', async () => {
    for (const impl of [() => Promise.resolve(null), () => Promise.reject(new Error('password=hunter2 en la base')), () => Promise.resolve([])]) {
      mockObtener.mockImplementationOnce(impl);
      const res = await GET();
      expect(res.status).toBe(503);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      const texto = JSON.stringify(await res.json());
      expect(texto).not.toContain('hunter2');
      expect(texto).toBe('{"error":"No disponible"}');
    }
  });
});
