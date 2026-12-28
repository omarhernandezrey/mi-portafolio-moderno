/**
 * @jest-environment jsdom
 */

/**
 * Panel «Lead» del detalle de /admin/bot. El lead se busca por `conversation_id`; antes del lead propio por
 * conversación (#19) los datos se guardaban en un lead existente del mismo contacto, sin enlace. El panel decía
 * entonces «el cliente aún no dejó celular o correo» aunque sí los dejó. Esa frase solo vale sin ningún contacto.
 */
import '@testing-library/jest-dom';
import { render, screen, within } from '@testing-library/react';
import type { ConversacionDetalle, DetalleConversacion, LeadEnlazado } from '@/lib/bot/admin';

const ID = '6f1c2a4e-1b2c-4d3e-8f90-123456789abc';
const TEXTO_SIN_CONTACTO = 'Sin lead: el cliente aún no dejó celular o correo.';

let detalle: DetalleConversacion | null = null;

jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: {} }));
jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => 'owner',
  nivelAalActual: async () => 'aal2',
}));
jest.mock('@/lib/admin/mfa', () => ({ recibeEventosEnVivo: () => false }));
jest.mock('@/lib/bot/admin', () => ({
  ...jest.requireActual('@/lib/bot/admin'),
  detalleConversacion: async () => detalle,
  marcarLeida: async () => undefined,
}));
// Piezas de cliente ajenas a la prueba (router, Realtime, avisos).
jest.mock('@/components/admin/SincronizarAvisos', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/bot/BandejaEnVivo', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/bot/AccionesConversacion', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/LeadActions', () => ({ __esModule: true, default: () => null }));

import ConversacionBotPage from '@/app/admin/(dashboard)/bot/[id]/page';

function conversacion(parcial: Partial<ConversacionDetalle> = {}): ConversacionDetalle {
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
    ...parcial,
  };
}

async function panelLead(parcial: Partial<ConversacionDetalle>, lead: LeadEnlazado | null = null) {
  detalle = { conversacion: conversacion(parcial), mensajes: [], lead };
  render(await ConversacionBotPage({ params: Promise.resolve({ id: ID }) }));
  const seccion = screen.getByRole('heading', { name: 'Lead' }).closest('section');
  if (!seccion) throw new Error('sin panel «Lead»');
  return within(seccion);
}

describe('detalle de /admin/bot — panel «Lead» sin lead enlazado', () => {
  it('sin celular ni correo dice que el cliente aún no los dejó', async () => {
    const panel = await panelLead({ botStatus: 'open', consentAt: null, visitorName: null });
    expect(panel.getByText(TEXTO_SIN_CONTACTO)).toBeInTheDocument();
    expect(panel.queryByRole('link')).not.toBeInTheDocument();
  });

  it.each([
    ['solo celular', { visitorPhone: '3000000000' }],
    ['solo correo', { visitorEmail: 'cliente@example.com' }],
  ])('con %s no dice que faltan sus datos y lleva a Leads', async (_caso, contacto) => {
    const panel = await panelLead(contacto);
    expect(panel.queryByText(/aún no dejó/)).not.toBeInTheDocument();
    expect(panel.getByText(/no tiene un lead enlazado/)).toBeInTheDocument();
    expect(panel.getByText(/El cliente sí dejó sus datos/)).toBeInTheDocument();
    expect(panel.getByRole('link', { name: 'Buscar en Leads' })).toHaveAttribute('href', '/admin/leads');
  });

  it('con lead enlazado enlaza al lead y no muestra ningún «sin lead»', async () => {
    const panel = await panelLead({ visitorPhone: '3000000000' }, { id: 'lead-1', status: 'new' });
    expect(panel.getByRole('link', { name: 'Ver el lead completo' })).toHaveAttribute('href', '/admin/leads/lead-1');
    expect(panel.queryByText(/[Ss]in lead/)).not.toBeInTheDocument();
  });
});
