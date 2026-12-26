/**
 * Protección contra duplicados de T-17 (`notification_log`). `reclamarAviso`
 * distingue "primera vez" (insert ok) de "ya avisado" (23505) de un error
 * real (que sí debe propagarse, no tratarse como "ya avisado").
 */
const mockInsert = jest.fn();
const mockDeleteEq1 = jest.fn();
const mockDeleteEq2 = jest.fn();
const mockDeleteIn = jest.fn();
const mockDeleteLike = jest.fn();

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: jest.fn(() => ({
      insert: mockInsert,
      delete: () => ({ eq: mockDeleteEq1, in: mockDeleteIn }),
    })),
  },
}));

import { liberarAviso, liberarAvisosPorPrefijo, reclamarAviso } from '@/lib/notifications/dedupe';

beforeEach(() => {
  mockInsert.mockReset();
  mockDeleteEq1.mockReset();
  mockDeleteEq2.mockReset();
  mockDeleteEq1.mockReturnValue({ eq: mockDeleteEq2 });
  mockDeleteEq2.mockResolvedValue({ error: null });
  mockDeleteIn.mockReset();
  mockDeleteLike.mockReset();
  mockDeleteIn.mockReturnValue({ like: mockDeleteLike });
  mockDeleteLike.mockResolvedValue({ error: null });
});

describe('reclamarAviso', () => {
  it('primera vez (insert ok): true, hay que avisar', async () => {
    mockInsert.mockResolvedValue({ error: null });
    expect(await reclamarAviso('streak_warning', '2026-11-16')).toBe(true);
  });

  it('ya existía (23505): false, no se vuelve a avisar', async () => {
    mockInsert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } });
    expect(await reclamarAviso('streak_warning', '2026-11-16')).toBe(false);
  });

  it('un error real (no 23505) se propaga, no se trata como "ya avisado"', async () => {
    mockInsert.mockResolvedValue({ error: { code: '42501', message: 'permission denied' } });
    await expect(reclamarAviso('streak_warning', '2026-11-16')).rejects.toThrow('permission denied');
  });
});

describe('liberarAviso', () => {
  it('borra por event + dedupe_key', async () => {
    await liberarAviso('vitals_regression', 'LCP:mobile');
    expect(mockDeleteEq1).toHaveBeenCalledWith('event', 'vitals_regression');
    expect(mockDeleteEq2).toHaveBeenCalledWith('dedupe_key', 'LCP:mobile');
  });

  it('un error al borrar se propaga', async () => {
    mockDeleteEq2.mockResolvedValueOnce({ error: { message: 'boom' } });
    await expect(liberarAviso('vitals_regression', 'LCP:mobile')).rejects.toThrow('boom');
  });
});

describe('liberarAvisosPorPrefijo', () => {
  it('borra las filas de esos eventos cuya clave empieza por el prefijo', async () => {
    await liberarAvisosPorPrefijo(['a', 'b'], 'conv-1:');
    expect(mockDeleteIn).toHaveBeenCalledWith('event', ['a', 'b']);
    expect(mockDeleteLike).toHaveBeenCalledWith('dedupe_key', 'conv-1:%');
  });

  it('escapa % _ y \\ del prefijo para que no actúen como comodines', async () => {
    await liberarAvisosPorPrefijo(['a'], 'x%y_z\\:');
    expect(mockDeleteLike).toHaveBeenCalledWith('dedupe_key', 'x\\%y\\_z\\\\:%');
  });

  it('sin eventos o con prefijo vacío no borra nada (nunca «todo»)', async () => {
    await liberarAvisosPorPrefijo([], 'conv-1:');
    await liberarAvisosPorPrefijo(['a'], '');
    expect(mockDeleteIn).not.toHaveBeenCalled();
  });

  it('un error al borrar se propaga', async () => {
    mockDeleteLike.mockResolvedValueOnce({ error: { message: 'boom' } });
    await expect(liberarAvisosPorPrefijo(['a'], 'conv-1:')).rejects.toThrow('boom');
  });
});
