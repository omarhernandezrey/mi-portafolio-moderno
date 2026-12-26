/**
 * @jest-environment jsdom
 */

/**
 * AdminNav (T-08): el cajón móvil (abrir/cerrar, Escape, foco) y el
 * interruptor de área Portafolio/Negocio no se rompieron al introducir
 * `area`. `framer-motion` se sustituye por un paso directo sin animación:
 * en jsdom no hay nada que ganar simulando la transición, y así la prueba
 * no depende de temporizadores de spring.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const mockUsePathname = jest.fn();
jest.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
}));

const mockSignOut = jest.fn().mockResolvedValue({ error: null });
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signOut: mockSignOut } }),
}));

jest.mock('framer-motion', () => {
  const stripMotionProps = ({ initial, animate, exit, transition, ...rest }: Record<string, unknown>) => rest;
  return {
    motion: {
      div: ({ children, ...props }: Record<string, unknown>) => (
        <div {...stripMotionProps(props)}>{children as React.ReactNode}</div>
      ),
    },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

// Headless UI posiciona el panel de la campana con floating-ui, que observa tamaños; jsdom no trae `ResizeObserver`.
class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
});

// Las pruebas montan `AdminNav` sin `ToastProvider` ni red: el sondeo de avisos se simula.
const mockUseAvisosPanel = jest.fn();
jest.mock('@/hooks/useAvisosPanel', () => ({
  useAvisosPanel: (opciones: unknown) => mockUseAvisosPanel(opciones),
}));

import AdminNav from '@/components/admin/AdminNav';
import { componerAvisosPanel, etiquetaCampana, type AvisosPanel } from '@/lib/admin/avisosPanel';

const SIN_AVISOS = { avisos: null, fallo: false };

beforeEach(() => {
  mockUseAvisosPanel.mockReset();
  mockUseAvisosPanel.mockReturnValue(SIN_AVISOS);
  mockUsePathname.mockReturnValue('/admin');
  mockSignOut.mockClear();
});

describe('AdminNav — cajón móvil', () => {
  it('empieza cerrado y se abre al pulsar el botón de menú', () => {
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));

    expect(screen.getByRole('dialog', { name: 'Navegación de administración' })).toBeInTheDocument();
  });

  it('se cierra con el botón de cerrar y devuelve el foco al botón de abrir', async () => {
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú de administración' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Abrir menú de administración' })).toHaveFocus()
    );
  });

  it('se cierra con Escape', () => {
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('al abrirse, mueve el foco dentro del cajón (al botón de cerrar)', async () => {
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Cerrar menú de administración' })).toHaveFocus()
    );
  });

  it('un enlace de navegación dentro del cajón también lo cierra', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    const dialog = screen.getByRole('dialog');
    const enlaceLeads = within(dialog).getAllByRole('link', { name: /Leads/i })[0];
    fireEvent.click(enlaceLeads);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('AdminNav — interruptor de área', () => {
  it('en /admin muestra la pestaña Portafolio activa y solo sus destinos', () => {
    mockUsePathname.mockReturnValue('/admin');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    const pestañaPortafolio = screen.getAllByRole('link', { name: 'Portafolio' })[0];
    expect(pestañaPortafolio).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: /^Leads$/ })).not.toBeInTheDocument();
  });

  it('en /admin/negocio muestra la pestaña Negocio activa y sus destinos (p. ej. Leads)', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    const pestañaNegocio = screen.getAllByRole('link', { name: 'Negocio' })[0];
    expect(pestañaNegocio).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link', { name: /^Leads$/ }).length).toBeGreaterThan(0);
  });

  it('Bot de ventas: lo ven owner y assistant en Negocio; un viewer no', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    const { unmount } = render(<AdminNav role="assistant" userEmail="omar@example.com" />);
    expect(screen.getAllByRole('link', { name: /Bot de ventas/ }).length).toBeGreaterThan(0);
    unmount();
    render(<AdminNav role="viewer" userEmail="omar@example.com" />);
    expect(screen.queryByRole('link', { name: /Bot de ventas/ })).not.toBeInTheDocument();
  });

  it('un viewer en Negocio no ve destinos solo-owner (p. ej. Facturación)', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="viewer" userEmail="omar@example.com" />);

    expect(screen.queryByRole('link', { name: /Facturación/ })).not.toBeInTheDocument();
  });

  it('el buscador de leads no aparece en Portafolio (no tiene nada que buscar todavía)', () => {
    mockUsePathname.mockReturnValue('/admin');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.queryByLabelText('Buscar leads')).not.toBeInTheDocument();
  });

  it('el buscador de leads sí aparece en Negocio', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.getAllByLabelText('Buscar leads').length).toBeGreaterThan(0);
  });
});

describe('AdminNav — grupo Sistema transversal (T-32)', () => {
  it('en Portafolio también se ven los destinos de Sistema (antes solo vivían en Negocio)', () => {
    mockUsePathname.mockReturnValue('/admin');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.getAllByRole('link', { name: /Webhooks/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Logs de API/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Ayuda/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /^Docs$/ })).not.toBeInTheDocument();
  });

  it('en Negocio siguen viéndose los mismos destinos de Sistema', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.getAllByRole('link', { name: /Webhooks/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Ayuda/ }).length).toBeGreaterThan(0);
  });

  it('los dos "Resumen" se distinguen por nombre: «Resumen del portafolio» y «Resumen de negocio»', () => {
    mockUsePathname.mockReturnValue('/admin');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);
    expect(screen.getAllByRole('link', { name: /Resumen del portafolio/ }).length).toBeGreaterThan(0);

    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);
    expect(screen.getAllByRole('link', { name: /Resumen de negocio/ }).length).toBeGreaterThan(0);
  });
});

describe('AdminNav — avisos del panel', () => {
  const avisosCon = (
    conversaciones: number | null,
    leads: number,
  ): AvisosPanel =>
    componerAvisosPanel({
      bot:
        conversaciones === null
          ? null
          : {
              sinLeer: conversaciones,
              recientes: [
                {
                  id: 'prueba-1',
                  botStatus: 'open',
                  visitorName: 'Cliente de prueba 1',
                  ultimaActividad: '2026-03-10T15:00:00.000Z',
                },
              ],
            },
      leads: {
        nuevosOtrasFuentes: leads,
        nuevosVisibles: leads,
        recientes: [],
      },
    });

  const devolver = (avisos: AvisosPanel | null, fallo = false) =>
    mockUseAvisosPanel.mockReturnValue({ avisos, fallo });

  it('el hook recibe la ruta actual y, sin avisos de ejemplo, avisosFijos undefined', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(mockUseAvisosPanel).toHaveBeenCalledWith({ ruta: '/admin/negocio', avisosFijos: undefined });
  });

  it('con avisosDeEjemplo el hook recibe ese mismo objeto', () => {
    const ejemplo = avisosCon(3, 2);
    render(<AdminNav role="owner" userEmail="omar@example.com" avisosDeEjemplo={ejemplo} />);

    expect(mockUseAvisosPanel).toHaveBeenCalledWith({ ruta: '/admin', avisosFijos: ejemplo });
  });

  it('en Negocio, Bot de ventas y Leads muestran su contador en el riel y en el cajón', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    devolver(avisosCon(3, 2));
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    // Riel de escritorio.
    expect(screen.getByRole('link', { name: 'Bot de ventas 3 conversaciones sin leer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Leads 2 leads nuevos' })).toBeInTheDocument();

    // Cajón móvil: ahora cada enlace existe dos veces.
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    const cajon = screen.getByRole('dialog');
    expect(within(cajon).getByRole('link', { name: 'Bot de ventas 3 conversaciones sin leer' })).toBeInTheDocument();
    expect(within(cajon).getByRole('link', { name: 'Leads 2 leads nuevos' })).toBeInTheDocument();
  });

  it('cada contador del menú pinta su cifra exacta (distinta entre entradas) en el riel y en el cajón', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    devolver(avisosCon(3, 5));
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    const cifra = (contenedor: HTMLElement, nombre: RegExp) =>
      within(contenedor).getByRole('link', { name: nombre }).querySelector('span[aria-hidden="true"]')?.textContent;

    // Riel de escritorio.
    expect(cifra(document.body, /^Bot de ventas/)).toBe('3');
    expect(cifra(document.body, /^Leads/)).toBe('5');

    // Cajón móvil.
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menú de administración' }));
    const cajon = screen.getByRole('dialog');
    expect(cifra(cajon, /^Bot de ventas/)).toBe('3');
    expect(cifra(cajon, /^Leads/)).toBe('5');
  });

  it.each([
    ['de escritorio', 0],
    ['móvil', 1],
  ])('la campana %s recibe `fallo` y avisa de que no se pudo actualizar', async (_nombre, indice) => {
    const avisos = avisosCon(3, 2);
    devolver(avisos, true);
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    const campanas = screen.getAllByRole('button', { name: etiquetaCampana(avisos) });
    expect(campanas).toHaveLength(2);
    fireEvent.click(campanas[indice]);

    expect(await screen.findByText('No se pudo actualizar; se muestra lo último cargado.')).toBeInTheDocument();
  });

  it('sin pendientes no hay contadores en el menú', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    devolver(avisosCon(0, 0));
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.getByRole('link', { name: 'Bot de ventas' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Leads' })).toBeInTheDocument();
    expect(screen.queryByText(/sin leer|leads? nuevos?/)).not.toBeInTheDocument();
  });

  it('con conversacionesSinLeer null no hay contador del robot, pero sí el de leads', () => {
    mockUsePathname.mockReturnValue('/admin/negocio');
    devolver(avisosCon(null, 2));
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.getByRole('link', { name: 'Bot de ventas' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Leads 2 leads nuevos' })).toBeInTheDocument();
  });

  it('en Portafolio no hay contadores de menú, pero la campana muestra el total', () => {
    mockUsePathname.mockReturnValue('/admin');
    const avisos = avisosCon(3, 2);
    devolver(avisos);
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    expect(screen.queryByRole('link', { name: /Bot de ventas|Leads/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: etiquetaCampana(avisos) })).toHaveLength(2);
    expect(screen.getAllByText('5', { selector: '[aria-hidden="true"]' }).length).toBeGreaterThan(0);
  });

  it('hay dos campanas (escritorio y móvil) con el mismo nombre accesible', () => {
    const avisos = avisosCon(3, 2);
    devolver(avisos);
    render(<AdminNav role="owner" userEmail="omar@example.com" />);

    const campanas = screen.getAllByRole('button', { name: etiquetaCampana(avisos) });
    expect(campanas).toHaveLength(2);
    expect(campanas[0]).toHaveAccessibleName(campanas[1].getAttribute('aria-label') ?? '');
  });
});
