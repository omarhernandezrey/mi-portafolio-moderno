/**
 * API del admin del bot (fase 6): ajustes del interruptor y borrado de
 * conversaciones. Autenticación, roles, validación, auditoría y que ningún
 * error filtre detalles de la base.
 */
jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: { from: jest.fn() } }));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));
jest.mock('@/lib/admin/audit', () => ({ writeAuditLog: jest.fn().mockResolvedValue(undefined) }));

const mockLeer = jest.fn();
const mockGuardar = jest.fn();
jest.mock('@/lib/bot/ajustes', () => ({
  leerInterruptor: (...a: unknown[]) => mockLeer(...a),
  guardarInterruptor: (...a: unknown[]) => mockGuardar(...a),
}));
const mockInvalidar = jest.fn();
jest.mock('@/lib/bot/interruptor', () => ({ interruptorCacheado: { invalidar: () => mockInvalidar() } }));
const mockBorrar = jest.fn();
jest.mock('@/lib/bot/admin', () => ({
  esUuid: jest.requireActual('@/lib/bot/admin').esUuid,
  borrarConversacion: (...a: unknown[]) => mockBorrar(...a),
}));

const mockLiberar = jest.fn();
jest.mock('@/lib/notifications/dedupe', () => ({
  liberarAvisosPorPrefijo: (...a: unknown[]) => mockLiberar(...a),
}));

const env = { BOT_VENTAS_ENABLED: true };
jest.mock('@/config/env', () => ({
  serverEnv: {
    get BOT_VENTAS_ENABLED() {
      return env.BOT_VENTAS_ENABLED;
    },
  },
}));

import { NextRequest } from 'next/server';
import { writeAuditLog } from '@/lib/admin/audit';
import { GET, PATCH } from '@/app/api/admin/bot/ajustes/route';
import { DELETE } from '@/app/api/admin/bot/conversaciones/[id]/route';
import { EVENTOS_MARCA_CORREO } from '@/lib/bot/avisosCorreo';

const mockAudit = writeAuditLog as jest.Mock;
const ID = '3f0c2a52-6d1e-4b8a-9c57-0a1b2c3d4e5f';

function auth(role: 'owner' | 'assistant' | 'viewer' | null) {
  if (role === null) {
    mockRequireAdmin.mockResolvedValue({ ok: false, response: Response.json({ error: 'No autenticado' }, { status: 401 }) });
    return;
  }
  mockRequireAdmin.mockResolvedValue({
    ok: true,
    user: { id: 'u1' },
    role,
    email: `${role}@test.com`,
    actor: { userId: 'u1', email: `${role}@test.com`, role },
  });
}
const insuficiente = () =>
  mockRequireAdmin.mockResolvedValue({ ok: false, response: Response.json({ error: 'Permisos insuficientes' }, { status: 403 }) });

const patch = (cuerpo: unknown) =>
  new NextRequest('http://localhost/api/admin/bot/ajustes', {
    method: 'PATCH',
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
const borrar = (id: string) =>
  DELETE(new NextRequest(`http://localhost/api/admin/bot/conversaciones/${id}`, { method: 'DELETE' }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  jest.clearAllMocks();
  env.BOT_VENTAS_ENABLED = true;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('GET /api/admin/bot/ajustes', () => {
  it('exige assistant', async () => {
    auth('assistant');
    mockLeer.mockResolvedValue(false);
    await GET();
    expect(mockRequireAdmin).toHaveBeenCalledWith('assistant');
  });

  it('sin sesión: 401; rol insuficiente: 403; no lee nada', async () => {
    auth(null);
    expect((await GET()).status).toBe(401);
    insuficiente();
    expect((await GET()).status).toBe(403);
    expect(mockLeer).not.toHaveBeenCalled();
  });

  it('devuelve el interruptor y el estado de la variable de entorno', async () => {
    auth('assistant');
    mockLeer.mockResolvedValue(true);
    env.BOT_VENTAS_ENABLED = false;
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: true, envEnabled: false });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('PATCH /api/admin/bot/ajustes', () => {
  it('exige owner (un assistant no cambia el interruptor)', async () => {
    insuficiente();
    expect((await PATCH(patch({ enabled: true }))).status).toBe(403);
    expect(mockRequireAdmin).toHaveBeenCalledWith('owner');
    expect(mockGuardar).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('sin sesión: 401', async () => {
    auth(null);
    expect((await PATCH(patch({ enabled: true }))).status).toBe(401);
  });

  it.each([
    ['JSON roto', '{no'],
    ['vacío', {}],
    ['enabled como texto', { enabled: 'true' }],
    ['enabled como número', { enabled: 1 }],
    ['campo extra (strict)', { enabled: true, extra: 1 }],
    ['arreglo', [true]],
    ['nulo', null],
  ])('cuerpo inválido (%s): 400 y no guarda', async (_n, cuerpo) => {
    auth('owner');
    const res = await PATCH(patch(cuerpo));
    expect(res.status).toBe(400);
    expect(mockGuardar).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it.each([true, false])('guarda enabled=%s con el usuario, audita y responde', async (enabled) => {
    auth('owner');
    mockGuardar.mockResolvedValue(undefined);
    const res = await PATCH(patch({ enabled }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled });
    expect(mockGuardar).toHaveBeenCalledWith(expect.anything(), enabled, 'u1');
    // El chat de esta instancia nota el cambio al instante, sin esperar la caché.
    expect(mockInvalidar).toHaveBeenCalled();
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1' }),
      expect.objectContaining({ action: 'bot.settings_updated', resourceType: 'bot_settings', metadata: { enabled } }),
    );
  });

  it('si guardar falla: 500 genérico, sin detalle, sin auditar', async () => {
    auth('owner');
    mockGuardar.mockRejectedValue(new Error('bot-db guardarInterruptor: 42P01 tabla bot_settings'));
    const res = await PATCH(patch({ enabled: true }));
    expect(res.status).toBe(500);
    const texto = await res.text();
    expect(texto).not.toMatch(/bot_settings|42P01|bot-db/);
    expect(mockAudit).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/admin/bot/conversaciones/[id]', () => {
  it('exige owner: assistant, viewer y anónimo no borran ni auditan', async () => {
    insuficiente();
    expect((await borrar(ID)).status).toBe(403);
    expect(mockRequireAdmin).toHaveBeenCalledWith('owner');
    auth(null);
    expect((await borrar(ID)).status).toBe(401);
    expect(mockBorrar).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
    auth('owner');
    mockBorrar.mockResolvedValue({ existia: true, teniaLead: false });
    await borrar(ID);
    expect(mockRequireAdmin).toHaveBeenLastCalledWith('owner');
    expect(mockRequireAdmin).not.toHaveBeenCalledWith('assistant');
  });

  it.each(['abc', '123', "' or 1=1 --", '../x'])('id no uuid (%s): 400 y no borra', async (id) => {
    auth('owner');
    expect((await borrar(id)).status).toBe(400);
    expect(mockBorrar).not.toHaveBeenCalled();
  });

  it('no existía: 404 y sin auditoría', async () => {
    auth('owner');
    mockBorrar.mockResolvedValue({ existia: false, teniaLead: false });
    expect((await borrar(ID)).status).toBe(404);
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it.each([true, false])('borra, audita sin datos personales (tenia_lead=%s) y responde ok', async (teniaLead) => {
    auth('owner');
    mockBorrar.mockResolvedValue({ existia: true, teniaLead });
    const res = await borrar(ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(mockBorrar).toHaveBeenCalledWith(expect.anything(), ID);
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1' }),
      { action: 'bot.conversation_deleted', resourceType: 'bot_conversation', resourceId: ID, metadata: { tenia_lead: teniaLead } },
    );
  });

  it('borrado correcto: libera las marcas de correo de esa conversación una sola vez', async () => {
    auth('owner');
    mockBorrar.mockResolvedValue({ existia: true, teniaLead: false });
    mockLiberar.mockResolvedValue(undefined);
    await borrar(ID);
    expect(mockLiberar).toHaveBeenCalledTimes(1);
    expect(mockLiberar).toHaveBeenCalledWith(EVENTOS_MARCA_CORREO, `${ID}:`);
  });

  it('no existía: no libera nada', async () => {
    auth('owner');
    mockBorrar.mockResolvedValue({ existia: false, teniaLead: false });
    await borrar(ID);
    expect(mockLiberar).not.toHaveBeenCalled();
  });

  it('si la liberación lanza: misma respuesta que el borrado correcto', async () => {
    auth('owner');
    mockBorrar.mockResolvedValue({ existia: true, teniaLead: false });
    mockLiberar.mockRejectedValue(new Error('db caída'));
    const res = await borrar(ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('si la base falla: 500 genérico sin detalle', async () => {
    auth('owner');
    mockBorrar.mockRejectedValue(new Error('bot-db borrar: 23503 leads_conversation_id_fkey'));
    const res = await borrar(ID);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toMatch(/23503|fkey|bot-db/);
    expect(mockAudit).not.toHaveBeenCalled();
  });
});
