/**
 * @jest-environment jsdom
 */

/**
 * Borrar una conversación del bot destruye la transcripción de un cliente y no se deshace. Solo `owner`
 * puede hacerlo; `assistant` sigue atendiendo (WhatsApp, estado del lead) pero no ve el botón de borrar.
 */
import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import type { ConversacionDetalle, DetalleConversacion } from '@/lib/bot/admin';

const ID = '6f1c2a4e-1b2c-4d3e-8f90-123456789abc';

let rol: 'owner' | 'assistant' | 'viewer' | null = 'owner';
const mockAcciones = jest.fn((_props: { puedeBorrar: boolean }) => null);
const mockLeadActions = jest.fn((_props: { canEdit: boolean }) => null);

jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: {} }));
jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rol,
  nivelAalActual: async () => 'aal2',
}));
jest.mock('@/lib/admin/mfa', () => ({ recibeEventosEnVivo: () => false }));
jest.mock('@/lib/bot/admin', () => ({
  ...jest.requireActual('@/lib/bot/admin'),
  detalleConversacion: async (): Promise<DetalleConversacion> => ({
    conversacion: conversacion(),
    mensajes: [],
    lead: { id: '9a8b7c6d-1111-4222-8333-444455556666', status: 'contacted' },
  }),
  marcarLeida: async () => undefined,
}));
jest.mock('@/components/admin/SincronizarAvisos', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/bot/BandejaEnVivo', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/bot/AccionesConversacion', () => ({
  __esModule: true,
  default: (props: { puedeBorrar: boolean }) => mockAcciones(props),
}));
jest.mock('@/components/admin/LeadActions', () => ({
  __esModule: true,
  default: (props: { canEdit: boolean }) => mockLeadActions(props),
}));

import ConversacionBotPage from '@/app/admin/(dashboard)/bot/[id]/page';

function conversacion(): ConversacionDetalle {
  return {
    id: ID,
    sessionId: 's',
    variante: 'sales_bot',
    idioma: 'es',
    botStatus: 'with_contact',
    temperature: 'hot',
    quotedService: null,
    quotedPriceCop: null,
    giftGivenAt: null,
    giftDescription: null,
    discountGivenAt: null,
    discountPriceCop: null,
    consentAt: '2026-03-10T10:00:00.000Z',
    visitorName: 'Cliente de prueba',
    visitorPhone: null,
    visitorEmail: null,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    businessType: null,
    summary: null,
    device: null,
    startPage: null,
    referrer: null,
    readAt: '2026-03-10T10:05:00.000Z',
    createdAt: '2026-03-10T09:50:00.000Z',
    ultimaActividad: '2026-03-10T10:00:00.000Z',
    noLeida: false,
    ultimoMensajeClienteAt: '2026-03-10T10:00:00.000Z',
  };
}

async function pintar(conRol: typeof rol) {
  rol = conRol;
  render(await ConversacionBotPage({ params: Promise.resolve({ id: ID }) }));
}

beforeEach(() => jest.clearAllMocks());

describe('detalle de /admin/bot — quién puede borrar la conversación', () => {
  it('owner ve el botón de borrar', async () => {
    await pintar('owner');
    expect(mockAcciones).toHaveBeenLastCalledWith(expect.objectContaining({ puedeBorrar: true }));
  });

  it('assistant no ve el botón de borrar, pero sigue pudiendo cambiar el estado del lead', async () => {
    await pintar('assistant');
    expect(mockAcciones).toHaveBeenLastCalledWith(expect.objectContaining({ puedeBorrar: false }));
    expect(mockLeadActions).toHaveBeenLastCalledWith(expect.objectContaining({ canEdit: true }));
  });

  it('sin rol: ni borrar ni editar', async () => {
    await pintar(null);
    expect(mockAcciones).toHaveBeenLastCalledWith(expect.objectContaining({ puedeBorrar: false }));
    expect(mockLeadActions).toHaveBeenLastCalledWith(expect.objectContaining({ canEdit: false }));
  });
});
