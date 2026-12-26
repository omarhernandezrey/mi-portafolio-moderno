/**
 * @jest-environment jsdom
 */

/**
 * Campana de avisos: el nombre del botón, el distintivo, los estados del panel,
 * los enlaces y el teclado. Las cuentas y los textos salen de `avisosPanel.ts`
 * (ya probado); aquí se comprueba que la interfaz los pinta tal cual.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CampanaAvisos from '@/components/admin/CampanaAvisos';
import {
  componerAvisosPanel,
  etiquetaCampana,
  type AvisosPanel,
  type DatosAvisos,
} from '@/lib/admin/avisosPanel';
import { fechaHora } from '@/lib/admin/fechaHora';

// Headless UI posiciona el panel con floating-ui, que observa tamaños; jsdom no trae `ResizeObserver`.
class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
});

const FECHA_BOT = '2026-03-10T15:00:00.000Z';
const FECHA_LEAD = '2026-03-10T14:00:00.000Z';

function datos(parcial: Partial<DatosAvisos> = {}): DatosAvisos {
  return {
    bot: {
      sinLeer: 1,
      recientes: [
        { id: 'prueba-1', botStatus: 'with_contact', visitorName: 'Cliente de prueba 1', ultimaActividad: FECHA_BOT },
      ],
    },
    leads: {
      nuevosOtrasFuentes: 1,
      nuevosVisibles: 1,
      recientes: [{ id: 'prueba-2', name: 'Lead de prueba 1', source: null, createdAt: FECHA_LEAD }],
    },
    ...parcial,
  };
}

const conAvisos = (): AvisosPanel => componerAvisosPanel(datos());

function sinAvisos(): AvisosPanel {
  return componerAvisosPanel({
    bot: { sinLeer: 0, recientes: [] },
    leads: { nuevosOtrasFuentes: 0, nuevosVisibles: 0, recientes: [] },
  });
}

const boton = (avisos: AvisosPanel | null) => screen.getByRole('button', { name: etiquetaCampana(avisos) });

describe('CampanaAvisos — botón y distintivo', () => {
  it.each([
    ['sin datos', null],
    ['sin pendientes', sinAvisos()],
    [
      'un pendiente',
      componerAvisosPanel({
        bot: null,
        leads: {
          nuevosOtrasFuentes: 1,
          nuevosVisibles: 1,
          recientes: [{ id: 'prueba-1', name: 'Lead de prueba 1', source: null, createdAt: FECHA_LEAD }],
        },
      }),
    ],
    ['varios pendientes', conAvisos()],
  ])('el nombre accesible del botón sigue a etiquetaCampana (%s)', (_nombre, avisos) => {
    render(<CampanaAvisos avisos={avisos} />);
    expect(boton(avisos)).toBeInTheDocument();
  });

  it('muestra la cifra de pendientes en el distintivo', () => {
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    expect(within(boton(avisos)).getByText(String(avisos.total))).toBeInTheDocument();
  });

  it('muestra 99+ por encima de 99', () => {
    const avisos = { ...conAvisos(), total: 128 };
    render(<CampanaAvisos avisos={avisos} />);
    expect(within(boton(avisos)).getByText('99+')).toBeInTheDocument();
  });

  it('no pinta distintivo con 0 pendientes ni con avisos nulos', () => {
    const { unmount } = render(<CampanaAvisos avisos={sinAvisos()} />);
    expect(within(boton(sinAvisos())).queryByText(/\d/)).not.toBeInTheDocument();
    unmount();
    render(<CampanaAvisos avisos={null} />);
    expect(within(boton(null)).queryByText(/\d/)).not.toBeInTheDocument();
  });

  // Medido en navegador: superpuesto y con fondo opaco, el contador tapaba el 53 % del icono a
  // 375 px y el 94 % a 1280 px. La campana dejaba de reconocerse.
  it.each([
    ['barra móvil', false],
    ['barra densa', true],
  ])('el contador va al lado del icono, en el flujo del botón, y no encima (%s)', (_nombre, denso) => {
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} denso={denso} />);
    const elBoton = boton(avisos);
    const contador = within(elBoton).getByText('avisos pendientes').parentElement;
    expect(contador?.parentElement).toBe(elBoton);
    expect(elBoton.querySelector('svg')?.nextElementSibling).toBe(contador);
    expect(elBoton.querySelector('.absolute')).toBeNull();
  });
});

describe('CampanaAvisos — panel', () => {
  it('cerrado, el panel no está en el DOM', () => {
    render(<CampanaAvisos avisos={conAvisos()} />);
    expect(screen.queryByText('Avisos')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('al abrir pinta cada fila con título, detalle, fecha y enlace, y el panel lleva admin-shell', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    const { container } = render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));

    for (const aviso of avisos.avisos) {
      const fila = await screen.findByRole('link', { name: new RegExp(aviso.titulo) });
      expect(fila).toHaveAttribute('href', aviso.href);
      expect(within(fila).getByText(aviso.titulo)).toBeInTheDocument();
      expect(within(fila).getByText(aviso.detalle)).toBeInTheDocument();
      expect(within(fila).getByText(fechaHora(aviso.fecha))).toBeInTheDocument();
    }
    // El panel cuelga de <body>, fuera del armazón: él mismo debe llevar el tema del panel.
    const panel = screen.getByRole('link', { name: /Dejó sus datos/ }).closest('.admin-shell');
    expect(panel).not.toBeNull();
    expect(container.contains(panel)).toBe(false);
  });

  it('estado: sin datos y sin fallo dice «Cargando avisos…»', async () => {
    const user = userEvent.setup();
    render(<CampanaAvisos avisos={null} />);
    await user.click(boton(null));
    expect(await screen.findByText('Cargando avisos…')).toBeInTheDocument();
  });

  it('estado: sin datos y con fallo dice que no se pudieron cargar', async () => {
    const user = userEvent.setup();
    render(<CampanaAvisos avisos={null} fallo />);
    await user.click(boton(null));
    expect(await screen.findByText('No se pudieron cargar los avisos.')).toBeInTheDocument();
    expect(screen.queryByText('Cargando avisos…')).not.toBeInTheDocument();
  });

  it('estado: con datos y con fallo conserva la lista y avisa de que no se actualizó', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} fallo />);
    await user.click(boton(avisos));
    expect(await screen.findByText('No se pudo actualizar; se muestra lo último cargado.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Dejó sus datos/ })).toBeInTheDocument();
  });

  it('estado: con datos y sin fallo no dice que no se pudo actualizar', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    await screen.findByRole('link', { name: /Dejó sus datos/ });
    expect(screen.queryByText('No se pudo actualizar; se muestra lo último cargado.')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('estado: con avisos no dice «Sin avisos pendientes.»', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    await screen.findByRole('link', { name: /Dejó sus datos/ });
    expect(screen.queryByText('Sin avisos pendientes.')).not.toBeInTheDocument();
  });

  it('estado: sin avisos pendientes lo dice', async () => {
    const user = userEvent.setup();
    const avisos = sinAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    expect(await screen.findByText('Sin avisos pendientes.')).toBeInTheDocument();
  });

  it('con hayMas muestra «Se muestran los N más recientes de T.» con sus números', async () => {
    const user = userEvent.setup();
    const recientes = Array.from({ length: 10 }, (_, i) => ({
      id: `prueba-${i + 1}`,
      botStatus: 'open',
      visitorName: `Cliente de prueba ${i + 1}`,
      ultimaActividad: `2026-03-10T${String(10 + i)}:00:00.000Z`,
    }));
    const avisos = componerAvisosPanel({
      bot: { sinLeer: 12, recientes },
      leads: { nuevosOtrasFuentes: 0, nuevosVisibles: 0, recientes: [] },
    });
    expect(avisos.hayMas).toBe(true);
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    expect(
      await screen.findByText(`Se muestran los ${avisos.avisos.length} más recientes de ${avisos.total}.`),
    ).toBeInTheDocument();
  });

  it('sin hayMas no muestra la línea de recorte', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    await screen.findByRole('link', { name: /Dejó sus datos/ });
    expect(screen.queryByText(/Se muestran los/)).not.toBeInTheDocument();
  });
});

describe('CampanaAvisos — pie', () => {
  it('«Ver conversaciones» solo aparece si el rol ve el robot', async () => {
    const user = userEvent.setup();
    const conRobot = conAvisos();
    const { unmount } = render(<CampanaAvisos avisos={conRobot} />);
    await user.click(boton(conRobot));
    expect(await screen.findByRole('link', { name: 'Ver conversaciones' })).toHaveAttribute('href', '/admin/bot');
    unmount();

    const sinRobot = componerAvisosPanel(datos({ bot: null }));
    expect(sinRobot.conversacionesSinLeer).toBeNull();
    render(<CampanaAvisos avisos={sinRobot} />);
    await user.click(boton(sinRobot));
    await screen.findByRole('link', { name: 'Ver leads nuevos' });
    expect(screen.queryByRole('link', { name: 'Ver conversaciones' })).not.toBeInTheDocument();
  });

  it('«Ver leads nuevos» apunta a los leads nuevos', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    expect(await screen.findByRole('link', { name: 'Ver leads nuevos' })).toHaveAttribute(
      'href',
      '/admin/leads?status=new',
    );
  });

  it('sin avisos cargados (null) no hay pie', async () => {
    const user = userEvent.setup();
    render(<CampanaAvisos avisos={null} />);
    await user.click(boton(null));
    await screen.findByText('Cargando avisos…');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('CampanaAvisos — teclado y cierre', () => {
  it('Enter abre; Escape cierra y el foco vuelve al botón', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    const disparador = boton(avisos);
    disparador.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('link', { name: 'Ver leads nuevos' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Ver leads nuevos' })).not.toBeInTheDocument());
    expect(disparador).toHaveFocus();
  });

  it('pulsar una fila cierra el panel', async () => {
    const user = userEvent.setup();
    const avisos = conAvisos();
    render(<CampanaAvisos avisos={avisos} />);
    await user.click(boton(avisos));
    await user.click(await screen.findByRole('link', { name: /Dejó sus datos/ }));
    await waitFor(() => expect(screen.queryByRole('link', { name: /Dejó sus datos/ })).not.toBeInTheDocument());
  });
});
