/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import esCommon from '@/locales/es/common.json';
import enCommon from '@/locales/en/common.json';
import { ChatTablet } from '@/components/robot/chat/ChatTablet';
import { ANCHO_VIRTUAL_HORIZONTAL, ANCHO_VIRTUAL_VERTICAL, VisorProyecto } from '@/components/robot/chat/VisorProyecto';
import { useRobotChat, type RobotChat } from '@/components/robot/chat/useRobotChat';
import type { EventoBot, Tarjeta, TarjetaCotizacion, TarjetaProyecto } from '@/lib/bot/tarjetas';
import type { ChatTransport } from '@/lib/robot/chat/types';

// next-intl es ESM y Jest no lo transforma: se simula con los textos reales de es/common.json.
jest.mock('next-intl', () => {
  const lookup = (obj: unknown, ruta: string): unknown => ruta.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
  return {
    useLocale: () => 'es',
    useTranslations: (ns: string) => (key: string, vals?: Record<string, string | number>) => {
      const base = lookup(jest.requireActual('@/locales/es/common.json'), ns.replace(/^common\./, ''));
      const texto = String(lookup(base, key) ?? `${ns}.${key}`);
      return texto.replace(/\{(\w+)\}/g, (_m, k: string) => String(vals?.[k] ?? ''));
    },
  };
});
jest.mock('@vercel/analytics', () => ({ track: jest.fn() }));
jest.mock('next/navigation', () => ({ usePathname: () => '/es/robot-lab' }));
jest.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...resto }: { href: string; children: React.ReactNode }) => (
    <a href={`/es${href}`} {...resto}>
      {children}
    </a>
  ),
}));

const T = esCommon.robotChat;

const PROYECTO: TarjetaProyecto = { tipo: 'proyecto', id: 'tienda', titulo: 'Tienda Web', descripcion: 'Tienda en línea con pagos', demo: 'https://demo.example/tienda', marco: true };
/** Una demo que no admite marco (como la de Roxana con `X-Frame-Options: SAMEORIGIN`): el servidor la marca así. */
const SIN_MARCO: TarjetaProyecto = { tipo: 'proyecto', id: 'roxana', titulo: 'Roxana Enfermera', descripcion: 'Página de servicios de enfermería', demo: 'https://demo.example/roxana', marco: false };
const COTIZACION: TarjetaCotizacion = {
  tipo: 'cotizacion',
  servicio: 'web',
  nombre: 'Sitio web',
  precio: 'Desde $1.500 USD',
  pago: 'único',
  hasta: '$3.000 USD',
  plazo: '3 a 4 semanas',
  incluye: ['Diseño a medida', 'Hospedaje el primer año'],
  noIncluye: ['Fotografía profesional'],
  dominio: 'El dominio se paga aparte.',
  muestra: 'Hay una muestra de ejemplo.',
};

/** Transporte manejado a mano: cadenas y eventos, en el orden en que la prueba los empuja. */
function controlable() {
  const cola: Array<string | EventoBot | { fin: true }> = [];
  let despertar: (() => void) | null = null;
  const empujar = (x: (typeof cola)[number]) => {
    cola.push(x);
    despertar?.();
  };
  const transporte: ChatTransport = {
    enviar() {
      return (async function* () {
        for (;;) {
          while (cola.length === 0) await new Promise<void>((r) => (despertar = r));
          const x = cola.shift()!;
          if (typeof x === 'object' && 'fin' in x) return;
          yield x;
        }
      })();
    },
  };
  return {
    transporte,
    emitir: (x: string | EventoBot) => act(async () => empujar(x)),
    terminar: () => act(async () => empujar({ fin: true })),
  };
}

function Arnes({ transporte, vertical = false, escritorio = false }: { transporte: ChatTransport; vertical?: boolean; escritorio?: boolean }) {
  const chat = useRobotChat({ transporte, robot: null, almacen: null });
  return (
    <>
      <button type="button" onClick={chat.abrir}>
        Hablar con el asistente
      </button>
      <ChatTablet chat={chat} vertical={vertical} escritorio={escritorio} />
    </>
  );
}

const abrir = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
  return screen.findByRole('dialog');
};

/** Abre el chat, envía un mensaje y deja la respuesta completa con las tarjetas dadas. */
async function conversacionConTarjetas(tarjetas: Tarjeta[], vertical = false, escritorio = false) {
  const user = userEvent.setup();
  const c = controlable();
  render(<Arnes transporte={c.transporte} vertical={vertical} escritorio={escritorio} />);
  await abrir(user);
  await user.type(screen.getByLabelText(T.inputLabel), 'Hola{Enter}');
  await c.emitir({ t: 'estado', clave: 'pensando' });
  await c.emitir('Mira esto');
  await c.emitir({ t: 'tarjetas', v: tarjetas });
  await c.emitir({ t: 'fin', estado: 'ok' });
  await c.terminar();
  await screen.findByTestId(tarjetas[0]!.tipo === 'proyecto' ? 'tarjeta-proyecto' : 'tarjeta-cotizacion');
  return { user, c };
}

/** Un `RobotChat` armado a mano, para casos que el hook no deja pasar (datos ya validados por `leerTarjetas`). */
function chatFalso(tarjetas: Tarjeta[]): RobotChat {
  return {
    abierto: true,
    pantallaLista: true,
    mensajes: [
      { id: 'u1', rol: 'usuario', texto: 'hola', estado: 'ok' },
      { id: 'a1', rol: 'asistente', texto: 'mira', estado: 'ok', tarjetas },
    ],
    estado: 'inactivo',
    error: null,
    actividad: null,
    desarrollo: false,
    borrador: '',
    cambiarBorrador: jest.fn(),
    enviar: jest.fn(() => 'enviado' as const),
    cancelar: jest.fn(),
    reintentar: jest.fn(),
    limpiar: jest.fn(),
    abrir: jest.fn(),
    cerrar: jest.fn(),
  };
}

describe('textos de las tarjetas y del visor', () => {
  it('es y en tienen las mismas claves en status, cards y viewer', () => {
    const forma = (o: unknown): unknown => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, forma(v)])) : typeof o);
    for (const k of ['status', 'cards', 'viewer'] as const) expect(forma(enCommon.robotChat[k])).toEqual(forma(esCommon.robotChat[k]));
  });
});

describe('indicador de estado', () => {
  it('sin actividad dice «Pensando…» y con actividad muestra la que informa el servidor', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(screen.getByLabelText(T.inputLabel), 'Cuánto cuesta{Enter}');
    expect(screen.getByText(T.thinking)).toBeInTheDocument();
    await c.emitir({ t: 'estado', clave: 'cotizando' });
    expect(screen.getByText(T.status.cotizando)).toBeInTheDocument();
    expect(screen.queryByText(T.thinking)).toBeNull();
    await c.emitir({ t: 'estado', clave: 'proyectos' });
    expect(screen.getByText(T.status.proyectos)).toBeInTheDocument();
    await c.emitir('Listo');
    expect(screen.queryByText(T.status.proyectos)).toBeNull();
  });
});

describe('tarjeta de proyecto', () => {
  it('pinta título, descripción, el botón «Ver en vivo» y el enlace a pestaña nueva', async () => {
    await conversacionConTarjetas([PROYECTO]);
    const tarjeta = screen.getByTestId('tarjeta-proyecto');
    expect(within(tarjeta).getByText('Tienda Web')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Tienda en línea con pagos')).toBeInTheDocument();
    expect(within(tarjeta).getByTestId('tarjeta-proyecto-ver')).toHaveTextContent(T.cards.project.live);
    const enlace = within(tarjeta).getByTestId('tarjeta-proyecto-abrir');
    expect(enlace).toHaveAttribute('href', PROYECTO.demo);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
    expect(enlace).toHaveAccessibleName('Abrir Tienda Web en una pestaña nueva');
    // En una lista con nombre, bajo la burbuja del asistente (mismo <li>).
    const lista = screen.getByRole('list', { name: T.cards.label });
    expect(lista).toContainElement(tarjeta);
    expect(lista.closest('li')).toHaveTextContent('Mira esto');
  });

  it('antes de abrir no hay ningún iframe en el documento', async () => {
    await conversacionConTarjetas([PROYECTO]);
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.queryByTestId('visor-proyecto')).toBeNull();
  });

  // Falla 1 (segunda ronda): nunca más un visor con error.
  it('si la demo no admite marco, no hay «Ver en vivo»: la acción principal es abrirla en una pestaña nueva', async () => {
    await conversacionConTarjetas([SIN_MARCO]);
    const tarjeta = screen.getByTestId('tarjeta-proyecto');
    expect(within(tarjeta).queryByTestId('tarjeta-proyecto-ver')).toBeNull();
    expect(within(tarjeta).queryByRole('button')).toBeNull();
    const enlace = within(tarjeta).getByTestId('tarjeta-proyecto-abrir');
    expect(enlace).toHaveTextContent(T.cards.project.openNewTab);
    expect(enlace).toHaveAttribute('href', SIN_MARCO.demo);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(tarjeta).getAllByRole('link')).toHaveLength(1);
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('una tarjeta guardada sin el dato (historial viejo) tampoco ofrece el visor', async () => {
    const { marco: _sin, ...vieja } = PROYECTO;
    render(<ChatTablet chat={chatFalso([vieja as TarjetaProyecto])} />);
    const tarjeta = await screen.findByTestId('tarjeta-proyecto');
    expect(within(tarjeta).queryByTestId('tarjeta-proyecto-ver')).toBeNull();
    expect(within(tarjeta).getByTestId('tarjeta-proyecto-abrir')).toHaveTextContent(T.cards.project.openNewTab);
  });
});

describe('tarjeta de cotización', () => {
  it('pinta nombre, precio, «hasta», pago y plazo como pares rótulo–valor, lo incluido a la vista y el resto plegado', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const tarjeta = screen.getByTestId('tarjeta-cotizacion');
    expect(within(tarjeta).getByText('Sitio web')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Desde $1.500 USD')).toHaveClass('tabular-nums', 'font-bold');
    expect(within(tarjeta).getByText('hasta $3.000 USD')).toBeInTheDocument();
    // Pago y plazo: el rótulo es de interfaz y el valor es el del servidor, sin reformular.
    const rotuloPago = within(tarjeta).getByText(T.cards.quote.paymentLabel);
    expect(rotuloPago.tagName).toBe('DT');
    expect(rotuloPago.nextElementSibling).toHaveTextContent(/^único$/);
    const rotuloPlazo = within(tarjeta).getByText(T.cards.quote.termLabel);
    expect(rotuloPlazo.tagName).toBe('DT');
    expect(rotuloPlazo.nextElementSibling).toHaveTextContent(/^3 a 4 semanas$/);
    // Lo incluido se lee sin abrir nada: es lo que el visitante compara con el precio.
    const detalle = tarjeta.querySelector('details')!;
    expect(detalle).not.toHaveAttribute('open');
    expect(within(detalle).getByText(T.cards.quote.seeAll).tagName).toBe('SUMMARY');
    expect(within(tarjeta).getByText(T.cards.quote.includedLabel)).toBeInTheDocument();
    expect(detalle.contains(within(tarjeta).getByText('Diseño a medida'))).toBe(false);
    expect(detalle.contains(within(tarjeta).getByText('Hospedaje el primer año'))).toBe(false);
    // «No incluye» queda siempre a la vista, fuera del plegable y después de él.
    expect(within(detalle).queryByText(T.cards.quote.notIncluded)).toBeNull();
    const noIncluye = within(tarjeta).getByText(T.cards.quote.notIncluded);
    expect(noIncluye).toBeVisible();
    expect(detalle.compareDocumentPosition(noIncluye) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(detalle.contains(within(tarjeta).getByText('Fotografía profesional'))).toBe(false);
    expect(within(detalle).getByText('El dominio se paga aparte.')).toBeInTheDocument();
    // Crítica 3: la muestra es un argumento de venta; va a la vista, justo antes de la llamada a la acción.
    const muestra = within(tarjeta).getByText('Hay una muestra de ejemplo.');
    expect(detalle.contains(muestra)).toBe(false);
    expect(muestra).toHaveClass('text-text-main');
    expect(muestra.nextElementSibling).toBe(within(tarjeta).getByRole('link', { name: `${T.whatsappCta} (${T.whatsappHint})` }));
  });

  it('con solo la muestra (sin más inclusiones ni dominio) no hay plegable', async () => {
    await conversacionConTarjetas([{ ...COTIZACION, incluye: ['Uno'], dominio: null }]);
    const tarjeta = screen.getByTestId('tarjeta-cotizacion');
    expect(tarjeta.querySelector('details')).toBeNull();
    expect(within(tarjeta).getByText('Hay una muestra de ejemplo.')).toBeVisible();
  });

  it('con más de tres inclusiones muestra las tres primeras y pliega el resto', async () => {
    const incluye = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco'];
    await conversacionConTarjetas([{ ...COTIZACION, incluye, dominio: null, muestra: null }]);
    const tarjeta = screen.getByTestId('tarjeta-cotizacion');
    const detalle = tarjeta.querySelector('details')!;
    for (const e of incluye.slice(0, 3)) expect(detalle.contains(within(tarjeta).getByText(e))).toBe(false);
    for (const e of incluye.slice(3)) expect(detalle.contains(within(tarjeta).getByText(e))).toBe(true);
    // Al abrir, el resto no queda huérfano: lleva su propio rótulo.
    expect(within(detalle).getByText(T.cards.quote.alsoIncluded)).toBeInTheDocument();
  });

  it('«Ver todo el detalle» responde al pasar el puntero, con el mismo subrayado que el enlace del chat', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const resumen = within(screen.getByTestId('tarjeta-cotizacion')).getByText(T.cards.quote.seeAll);
    expect(resumen.tagName).toBe('SUMMARY');
    expect(resumen).toHaveClass('hover:underline', 'underline-offset-2');
    // Crítica 3: en primario y negrita pesaba igual que la llamada a la acción; es secundario, en tinta apagada.
    expect(resumen).toHaveClass('text-text-muted');
    expect(resumen).not.toHaveClass('text-primary');
    expect(resumen).not.toHaveClass('font-semibold');
  });

  it('sin «hasta», sin plazo y sin nada que plegar, no pinta esas líneas ni el plegable', async () => {
    await conversacionConTarjetas([{ ...COTIZACION, hasta: null, plazo: null, incluye: ['Uno'], noIncluye: [], dominio: null, muestra: null }]);
    const tarjeta = screen.getByTestId('tarjeta-cotizacion');
    expect(within(tarjeta).queryByText(/^hasta /)).toBeNull();
    expect(within(tarjeta).queryByText(T.cards.quote.termLabel)).toBeNull();
    expect(within(tarjeta).queryByText(T.cards.quote.notIncluded)).toBeNull();
    expect(tarjeta.querySelector('details')).toBeNull();
    expect(within(tarjeta).getByText('Uno')).toBeVisible();
  });
});

describe('tarjeta de cotización: jerarquía y salida', () => {
  it('el precio pesa más que el cuerpo por escala y negrita, en la tinta del texto: el primario queda para las acciones', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const precio = within(screen.getByTestId('tarjeta-cotizacion')).getByText('Desde $1.500 USD');
    expect(precio.className).toContain('text-[length:calc(var(--pantalla-cuerpo)*1.35)]');
    expect(precio).toHaveClass('font-bold', 'text-text-main', 'tabular-nums');
    expect(precio).not.toHaveClass('text-primary');
    // Cypress (bot.cy.ts, «las tarjetas se leen…») mide el precio proyectado con este mismo selector.
    const porSelector = document.querySelectorAll('[data-testid="tarjeta-cotizacion"] > div:first-child > p:nth-of-type(2)');
    expect(Array.from(porSelector)).toEqual([precio]);
  });

  it('el nombre del servicio, el pago y el plazo van al tamaño del cuerpo; los rótulos, en la nota apagada', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const tarjeta = screen.getByTestId('tarjeta-cotizacion');
    const nombre = within(tarjeta).getByText('Sitio web');
    expect(nombre.className).toContain('text-[length:var(--pantalla-cuerpo)]');
    expect(nombre).toHaveClass('font-semibold', 'text-text-main');
    for (const rotulo of [T.cards.quote.paymentLabel, T.cards.quote.termLabel]) {
      const dt = within(tarjeta).getByText(rotulo);
      expect(dt.className).toContain('text-[length:var(--pantalla-nota)]');
      expect(dt).toHaveClass('text-text-muted');
      expect(dt.nextElementSibling!.className).toContain('text-[length:var(--pantalla-cuerpo)]');
      expect(dt.nextElementSibling).toHaveClass('text-text-main');
    }
  });

  it('el resumen del plegable es un bloque de 44 px en táctil y 40 px con puntero fino', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const resumen = within(screen.getByTestId('tarjeta-cotizacion')).getByText(T.cards.quote.seeAll);
    expect(resumen.className).toContain('min-h-[48px]');
    expect(resumen.className).toContain('[@media(pointer:fine)]:min-h-10');
    expect(resumen.className).toMatch(/(^|\s)flex(\s|$)/);
  });

  it('la nota lleva text-wrap pretty y un ancho máximo de 65ch', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const nota = within(screen.getByTestId('tarjeta-cotizacion')).getByText('Hay una muestra de ejemplo.');
    expect(nota.className).toContain('[text-wrap:pretty]');
    expect(nota.className).toContain('max-w-[65ch]');
  });

  it('al pie hay un enlace a WhatsApp con la misma cadena y la misma URL que la cabecera', async () => {
    await conversacionConTarjetas([COTIZACION]);
    const tarjeta = screen.getByTestId('tarjeta-cotizacion');
    const nombre = `${T.whatsappCta} (${T.whatsappHint})`;
    const enlace = within(tarjeta).getByRole('link', { name: nombre });
    const cabecera = within(screen.getByRole('dialog').querySelector('header')!).getByRole('link', { name: nombre });
    expect(enlace.getAttribute('href')).toBe(cabecera.getAttribute('href'));
    expect(enlace).toHaveTextContent(T.whatsappCta);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace.getAttribute('rel')).toBe('noopener noreferrer');
    expect(enlace.className).toContain('min-h-[48px]');
    // Crítica 3: la cotización cierra con una llamada a la acción de verdad, no con un enlace fino como el plegable:
    // botón primario a todo el ancho, con el icono de WhatsApp.
    expect(enlace).toHaveClass('bg-primary', 'w-full', 'font-semibold');
    expect(enlace.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    // Es lo último de la tarjeta.
    expect(tarjeta.lastElementChild).toBe(enlace);
  });
});

describe('visor del proyecto', () => {
  it('«Ver en vivo» monta un solo iframe con sandbox, título y referrerPolicy, y oculta el formulario', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    const marcos = document.querySelectorAll('iframe');
    expect(marcos).toHaveLength(1);
    const marco = screen.getByTestId('visor-marco');
    expect(marco).toBe(marcos[0]);
    expect(marco).toHaveAttribute('src', PROYECTO.demo);
    expect(marco).toHaveAttribute('title', 'Demo en vivo de Tienda Web');
    expect(marco).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
    expect(marco).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(screen.queryByLabelText(T.inputLabel)).toBeNull();
    expect(screen.queryByRole('button', { name: T.send })).toBeNull();
    expect(screen.queryByTestId('tarjeta-proyecto')).toBeNull();
    // La cabecera del diálogo con su botón de cerrar sigue.
    expect(screen.getByRole('button', { name: T.close })).toBeInTheDocument();
    expect(screen.getByTestId('visor-volver')).toHaveFocus();
    expect(screen.getByText(T.viewer.hint)).toBeInTheDocument();
  });

  it('el enlace a pestaña nueva del visor se llama igual que el de la tarjeta, con el título', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    const enlace = within(screen.getByTestId('visor-proyecto')).getByRole('link');
    expect(enlace).toHaveAttribute('href', PROYECTO.demo);
    expect(enlace).toHaveAccessibleName('Abrir Tienda Web en una pestaña nueva');
  });

  it('«Cargando…» hasta que el marco dispara onLoad; la pista sigue a la vista', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    expect(screen.getByText(T.viewer.loading)).toHaveAttribute('role', 'status');
    fireEvent.load(screen.getByTestId('visor-marco'));
    expect(screen.queryByText(T.viewer.loading)).toBeNull();
    expect(screen.getByText(T.viewer.hint)).toBeInTheDocument();
  });

  it('«Volver al chat» desmonta el iframe y devuelve el foco a la tarjeta que lo abrió', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    await user.click(screen.getByTestId('visor-volver'));
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByLabelText(T.inputLabel)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('tarjeta-proyecto-ver')).toHaveFocus());
  });

  it('Escape con el visor abierto cierra solo el visor; el siguiente cierra el chat', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('visor-proyecto')).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Escape con el foco fuera del diálogo (manejador del documento) también cierra solo el visor', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByTestId('visor-proyecto')).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('la trampa de foco sigue funcionando con el visor abierto', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    const d = screen.getByRole('dialog');
    const enfocables = Array.from(d.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'));
    const ultimo = enfocables[enfocables.length - 1]!;
    ultimo.focus();
    await user.tab();
    expect(enfocables[0]).toHaveFocus();
  });

  it('al cerrar el chat el visor se cierra y no reaparece al reabrir', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    await user.click(screen.getByRole('button', { name: T.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.querySelector('iframe')).toBeNull();
    await abrir(user);
    expect(screen.queryByTestId('visor-proyecto')).toBeNull();
    expect(screen.getByLabelText(T.inputLabel)).toBeInTheDocument();
  });

  it('una demo que no es https: no hay acciones ni visor', () => {
    const insegura: TarjetaProyecto = { ...PROYECTO, demo: 'http://demo.example/tienda' };
    render(<ChatTablet chat={chatFalso([insegura])} />);
    expect(screen.getByText('Tienda Web')).toBeInTheDocument();
    expect(screen.queryByTestId('tarjeta-proyecto-ver')).toBeNull();
    expect(screen.queryByTestId('tarjeta-proyecto-abrir')).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('VisorProyecto no monta nada si la demo no admite marco (o no se sabe)', () => {
    const { container, rerender } = render(<VisorProyecto tarjeta={SIN_MARCO} vertical alVolver={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
    const { marco: _sin, ...vieja } = PROYECTO;
    rerender(<VisorProyecto tarjeta={vieja as TarjetaProyecto} vertical alVolver={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('VisorProyecto no monta nada con una URL que no es https', () => {
    const { container } = render(<VisorProyecto tarjeta={{ ...PROYECTO, demo: 'javascript:alert(1)' }} vertical alVolver={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('visor en escritorio: ventana flotante (falla 3, demo ≥700×420)', () => {
  const abrirFlotante = async () => {
    const r = await conversacionConTarjetas([PROYECTO], false, true);
    await r.user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    return r;
  };
  const tablet = () => screen.getByLabelText(T.inputLabel).closest<HTMLElement>('[role="dialog"]')!;

  it('la demo se abre fuera de la tablet, en un diálogo propio con el título del proyecto', async () => {
    await abrirFlotante();
    const visor = screen.getByTestId('visor-proyecto');
    const flotante = visor.closest<HTMLElement>('[role="dialog"]')!;
    expect(flotante).not.toBe(tablet());
    expect(tablet().contains(visor)).toBe(false);
    expect(flotante).toHaveAttribute('aria-modal', 'true');
    expect(flotante).toHaveAccessibleName('Tienda Web');
    expect(within(flotante).getByTestId('visor-marco')).toHaveAttribute('src', PROYECTO.demo);
  });

  it('la ventana mide hasta 1100×700 px (92 % del ancho y 86 % del alto) y lleva los colores fijos de la pantalla', async () => {
    await abrirFlotante();
    const flotante = screen.getByTestId('visor-proyecto').closest<HTMLElement>('[role="dialog"]')!;
    expect(flotante).toHaveClass('w-[min(1100px,92vw)]', 'h-[min(700px,86vh)]');
    expect(flotante.closest('.tablet-pantalla')).not.toBeNull();
  });

  it('la tablet sigue mostrando la conversación, queda inerte y vuelve a responder al cerrar', async () => {
    const { user } = await abrirFlotante();
    expect(screen.getByLabelText(T.inputLabel)).toBeInTheDocument();
    expect(screen.getByTestId('tarjeta-proyecto')).toBeInTheDocument();
    expect(tablet()).toHaveAttribute('inert');
    await user.click(screen.getByTestId('visor-volver'));
    expect(screen.queryByTestId('visor-proyecto')).toBeNull();
    expect(tablet()).not.toHaveAttribute('inert');
    await waitFor(() => expect(screen.getByTestId('tarjeta-proyecto-ver')).toHaveFocus());
  });

  it('el foco empieza en «Volver al chat» y Tab no sale de la ventana', async () => {
    const { user } = await abrirFlotante();
    const flotante = screen.getByTestId('visor-proyecto').closest<HTMLElement>('[role="dialog"]')!;
    expect(screen.getByTestId('visor-volver')).toHaveFocus();
    const enfocables = Array.from(flotante.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'));
    enfocables[enfocables.length - 1]!.focus();
    await user.tab();
    expect(enfocables[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(enfocables[enfocables.length - 1]).toHaveFocus();
  });

  it('Escape cierra solo la ventana y el foco vuelve a «Ver en vivo»', async () => {
    const { user } = await abrirFlotante();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('visor-proyecto')).toBeNull();
    expect(tablet()).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('tarjeta-proyecto-ver')).toHaveFocus());
  });

  it('sin `escritorio` el visor sigue dentro de la tablet', async () => {
    const { user } = await conversacionConTarjetas([PROYECTO]);
    await user.click(screen.getByTestId('tarjeta-proyecto-ver'));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog').contains(screen.getByTestId('visor-proyecto'))).toBe(true);
  });
});

describe('escala del marco', () => {
  const original = global.ResizeObserver;
  let avisar: ((ancho: number, alto: number) => void) | null = null;
  beforeEach(() => {
    global.ResizeObserver = class {
      constructor(private readonly cb: ResizeObserverCallback) {
        avisar = (width, height) => this.cb([{ contentRect: { width, height } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });
  afterEach(() => {
    global.ResizeObserver = original;
    avisar = null;
  });

  it('en vertical pinta a 390 px y escala al ancho disponible; el alto compensa la escala', () => {
    render(<VisorProyecto tarjeta={PROYECTO} vertical alVolver={() => undefined} />);
    act(() => avisar?.(195, 300));
    const marco = screen.getByTestId('visor-marco');
    expect(ANCHO_VIRTUAL_VERTICAL).toBe(390);
    expect(marco.style.width).toBe('390px');
    expect(marco.style.height).toBe('600px');
    expect(marco.style.transform).toBe('scale(0.5)');
    expect(marco.style.transformOrigin).toBe('top left');
  });

  it('en horizontal pinta a 1024 px', () => {
    render(<VisorProyecto tarjeta={PROYECTO} vertical={false} alVolver={() => undefined} />);
    act(() => avisar?.(512, 256));
    const marco = screen.getByTestId('visor-marco');
    expect(ANCHO_VIRTUAL_HORIZONTAL).toBe(1024);
    expect(marco.style.width).toBe('1024px');
    expect(marco.style.transform).toBe('scale(0.5)');
    expect(marco.style.height).toBe('512px');
  });

  it('si el área es más ancha que el ancho virtual no se amplía: escala 1 y el marco ocupa el ancho', () => {
    render(<VisorProyecto tarjeta={PROYECTO} vertical={false} alVolver={() => undefined} />);
    act(() => avisar?.(1098, 600));
    const marco = screen.getByTestId('visor-marco');
    expect(marco.style.width).toBe('1098px');
    expect(marco.style.transform).toBe('scale(1)');
    expect(marco.style.height).toBe('600px');
  });

  it('sin ResizeObserver no hay escala (k = 1)', () => {
    // @ts-expect-error simula un entorno sin ResizeObserver
    delete global.ResizeObserver;
    render(<VisorProyecto tarjeta={PROYECTO} vertical alVolver={() => undefined} />);
    const marco = screen.getByTestId('visor-marco');
    expect(marco.style.transform).toBe('scale(1)');
    expect(marco.style.height).toBe('100%');
  });
});
