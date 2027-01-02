/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import esCommon from '@/locales/es/common.json';
import enCommon from '@/locales/en/common.json';
import { ChatTablet, GUARDA_CONFIRMAR_MS } from '@/components/robot/chat/ChatTablet';
import { useRobotChat, DEBOUNCE_ESCUCHA_MS } from '@/components/robot/chat/useRobotChat';
import type { RobotApi } from '@/components/robot/RobotModel';
import type { EventoBot } from '@/lib/bot/tarjetas';
import type { ChatTransport } from '@/lib/robot/chat/types';
import { ChatHttpError } from '@/lib/robot/chat/transporte';
import { AVISO_AUTORIZACION, RUTA_POLITICA_PRIVACIDAD } from '@/data/bot-ventas';
import { RobotMachine, type RobotEvent } from '@/lib/robot/robotMachine';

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

// La confirmación de borrado ignora toques durante GUARDA_CONFIRMAR_MS, medidos con performance.now. El reloj se
// adelanta a mano: con temporizadores falsos userEvent se cuelga. Por defecto corre el reloj real; congelar() lo
// detiene, para que los milisegundos reales del test (unos 100 entre dos clics en local, más en un CI cargado) no
// cuenten.
const ahoraReal = performance.now.bind(performance);
const reloj = (() => {
  let extra = 0;
  let congeladoEn: number | null = null;
  return {
    adelantar: (ms: number) => {
      extra += ms;
    },
    congelar: () => {
      congeladoEn = ahoraReal();
    },
    ahora: () => (congeladoEn ?? ahoraReal()) + extra,
    reiniciar: () => {
      extra = 0;
      congeladoEn = null;
    },
  };
})();
let espiaReloj: jest.SpyInstance<number, []> | null = null;
beforeEach(() => {
  reloj.reiniciar();
  espiaReloj = jest.spyOn(performance, 'now').mockImplementation(() => reloj.ahora());
});
afterEach(() => {
  espiaReloj?.mockRestore();
  espiaReloj = null;
});
// next-intl/navigation es ESM: el Link con idioma se simula con un ancla.
jest.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...resto }: { href: string; children: React.ReactNode }) => (
    <a href={`/es${href}`} {...resto}>
      {children}
    </a>
  ),
}));

const T = esCommon.robotChat;
const EN = enCommon.robotChat;
/** Los enlaces que abren pestaña lo dicen en su nombre (WCAG G201); el texto visible va primero. */
const PRIVACIDAD = `${T.privacyLink} ${T.newTab}`;

/** Transporte manejado a mano desde la prueba. */
function controlable(desarrollo = false) {
  const reinicios = { n: 0 };
  const cola: Array<{ tipo: 'tok'; v: string } | { tipo: 'ev'; v: EventoBot } | { tipo: 'fin' } | { tipo: 'err'; e: Error }> = [];
  let despertar: (() => void) | null = null;
  const empujar = (x: (typeof cola)[number]) => {
    cola.push(x);
    despertar?.();
  };
  const llamadas: Array<{ historial: unknown; signal: AbortSignal }> = [];
  const transporte: ChatTransport = {
    desarrollo,
    reiniciarSesion: () => void reinicios.n++,
    enviar(historial, { signal }) {
      llamadas.push({ historial, signal });
      return (async function* () {
        for (;;) {
          while (cola.length === 0) await new Promise<void>((r) => (despertar = r));
          const x = cola.shift()!;
          if (x.tipo === 'tok' || x.tipo === 'ev') yield x.v;
          else if (x.tipo === 'err') throw x.e;
          else return;
        }
      })();
    },
  };
  return {
    transporte,
    reinicios,
    llamadas,
    token: (v: string) => act(async () => empujar({ tipo: 'tok', v })),
    evento: (v: EventoBot) => act(async () => empujar({ tipo: 'ev', v })),
    terminar: () => act(async () => empujar({ tipo: 'fin' })),
    // Lo que lanza `fetch` cuando no hay red.
    fallar: (e: unknown = new TypeError('Failed to fetch')) => act(async () => empujar({ tipo: 'err', e })),
  };
}

function robotFalso(zoom = { valor: 1 }) {
  const machine = new RobotMachine();
  machine.dispatch({ tipo: 'LISTO' });
  const eventos: RobotEvent[] = [];
  const api = {
    machine,
    dispatch: (e: RobotEvent) => {
      eventos.push(e);
      machine.dispatch(e);
    },
    estado: () => machine.state,
    zoomSuave: () => zoom.valor,
  } as unknown as RobotApi;
  return { api, machine, eventos };
}

function Arnes({ transporte, robot = null, vertical = false }: { transporte: ChatTransport; robot?: RobotApi | null; vertical?: boolean }) {
  const chat = useRobotChat({ transporte, robot, almacen: null });
  return (
    <>
      <button type="button" onClick={chat.abrir}>
        Hablar con el asistente
      </button>
      <ChatTablet chat={chat} vertical={vertical} />
    </>
  );
}

const abrir = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
  return screen.findByRole('dialog');
};
const entrada = () => screen.getByLabelText(T.inputLabel);

describe('ChatTablet', () => {
  it('cerrado queda oculto para la accesibilidad y abre un diálogo accesible', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    const d = await abrir(user);
    expect(d).toHaveAttribute('aria-modal', 'true');
    const titulo = d.getAttribute('aria-labelledby')!;
    expect(document.getElementById(titulo)).toHaveTextContent(T.dialogTitle);
  });

  it('marca la orientación del diálogo y solo en retrato invierte la proporción de las esquinas', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Arnes transporte={controlable().transporte} />);
    const horizontal = await abrir(user);
    expect(horizontal).toHaveAttribute('data-orientacion', 'horizontal');
    expect(horizontal.className).toContain('rounded-[3%_/_4.5%]');
    unmount();
    render(<Arnes transporte={controlable().transporte} vertical />);
    const vertical = await abrir(user);
    expect(vertical).toHaveAttribute('data-orientacion', 'vertical');
    expect(vertical.className).toContain('rounded-[4.5%_/_2.6%]');
  });

  it('el foco inicial va al input y Escape cierra devolviendo el foco al botón que lo abrió', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const opener = screen.getByRole('button', { name: 'Hablar con el asistente' });
    await abrir(user);
    expect(entrada()).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(opener).toHaveFocus();
  });

  it('atrapa el foco: Tab desde el último elemento vuelve al primero y Shift+Tab al revés', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const d = await abrir(user);
    const items = within(d).getAllByRole('button').concat(within(d).getAllByRole('link'), [entrada()]);
    expect(items.length).toBeGreaterThan(3);
    const primero = within(d).getAllByRole('link')[0];
    await user.type(entrada(), 'a'); // habilita Enviar, el último elemento enfocable
    const ultimo = within(d).getByRole('button', { name: T.send });
    ultimo.focus();
    await user.tab();
    expect(primero).toHaveFocus();
    await user.tab({ shift: true });
    expect(ultimo).toHaveFocus();
  });

  it('envía con Enter, muestra el streaming y deja el mensaje completo', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    expect(screen.getByText('Hola')).toBeInTheDocument();
    expect(screen.getByText(T.thinking)).toBeInTheDocument();
    expect(c.llamadas).toHaveLength(1);
    expect(c.llamadas[0]!.historial).toEqual([{ rol: 'usuario', texto: 'Hola' }]);
    expect(entrada()).toHaveValue('');

    await c.token('Buen');
    expect(screen.queryByText(T.thinking)).toBeNull();
    expect(screen.getByText('Buen')).toBeInTheDocument();
    // El mensaje a medias no está en la región viva.
    const log = screen.getByRole('list', { name: T.historyLabel });
    expect(log).toHaveAttribute('aria-live', 'polite');
    expect(within(log).queryByText('Buen')).toBeNull();
    // Mientras responde, enviar está deshabilitado y Cancelar visible.
    expect(screen.getByRole('button', { name: T.send })).toBeDisabled();
    expect(screen.getByRole('button', { name: T.cancel })).toBeInTheDocument();

    await c.token('os días');
    await c.terminar();
    await waitFor(() => expect(within(screen.getByRole('list', { name: T.historyLabel })).getByText('Buenos días')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: T.cancel })).toBeNull();
  });

  it('Shift+Enter hace salto de línea y no envía; el botón se habilita solo con texto', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    const enviar = screen.getByRole('button', { name: T.send });
    expect(enviar).toBeDisabled();
    await user.type(entrada(), 'a{Shift>}{Enter}{/Shift}b');
    expect(entrada()).toHaveValue('a\nb');
    expect(c.llamadas).toHaveLength(0);
    expect(enviar).toBeEnabled();
    expect(screen.getByText('3/1000')).toBeInTheDocument();
    await user.clear(entrada());
    expect(enviar).toBeDisabled();
    await user.type(entrada(), '   ');
    expect(enviar).toBeDisabled();
  });

  it('el límite del textarea es 1000 caracteres', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    await abrir(user);
    expect(entrada()).toHaveAttribute('maxlength', '1000');
  });

  it('Cancelar mientras piensa vuelve a un estado usable', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await user.click(screen.getByRole('button', { name: T.cancel }));
    expect(c.llamadas[0]!.signal.aborted).toBe(true);
    expect(screen.queryByText(T.thinking)).toBeNull();
    expect(screen.queryByRole('button', { name: T.cancel })).toBeNull();
    await user.type(entrada(), 'otra');
    expect(screen.getByRole('button', { name: T.send })).toBeEnabled();
  });

  it('Cancelar durante la respuesta conserva el texto parcial marcado como cancelado', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.token('parcial');
    await user.click(screen.getByRole('button', { name: T.cancel }));
    expect(screen.getByText('parcial')).toBeInTheDocument();
    expect(screen.getByText(T.cancelled)).toBeInTheDocument();
  });

  it('un error muestra el aviso con Reintentar, que repite sin duplicar el mensaje', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.fallar();
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(T.errors.red);
    await user.click(within(alerta).getByRole('button', { name: T.retry }));
    expect(c.llamadas).toHaveLength(2);
    expect(c.llamadas[1]!.historial).toEqual([{ rol: 'usuario', texto: 'hola' }]);
    await c.token('ya sí');
    await c.terminar();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getAllByText('hola')).toHaveLength(1);
    expect(screen.getByText('ya sí')).toBeInTheDocument();
  });

  it('un 503 dice que el servicio no está disponible (no culpa a la conexión) y deja reintentar', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.fallar(new ChatHttpError(503));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(T.errors.servidor);
    expect(alerta).not.toHaveTextContent(T.errors.red);
    expect(within(alerta).getByRole('button', { name: T.retry })).toBeEnabled();
  });

  it('un 429 explica el límite, no ofrece Reintentar (volvería a fallar) y deja la salida por WhatsApp', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.fallar(new ChatHttpError(429));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(T.errors.limite);
    expect(within(alerta).queryByRole('button', { name: T.retry })).toBeNull();
    expect(within(alerta).getByRole('link')).toHaveAttribute('href', expect.stringContaining('wa.me'));
  });

  it('un 429 pasajero (con Retry-After) pide un momento y sí deja reintentar (crítica 3)', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.fallar(new ChatHttpError(429, 3));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(T.errors.ritmo);
    expect(alerta).not.toHaveTextContent(T.errors.limite);
    expect(within(alerta).getByRole('button', { name: T.retry })).toBeEnabled();
  });

  it('el texto de un fallo del servidor no pide esperar minutos mientras ofrece Reintentar (crítica 3)', () => {
    expect(T.errors.servidor).not.toMatch(/minuto/i);
    expect(EN.errors.servidor).not.toMatch(/minute/i);
  });

  it('el aviso de error no lleva el borde primario (se confundía con el campo enfocado) sino el de contorno sobrio', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.fallar();
    // Con el borde del primario el aviso se confundía con el campo enfocado, que lleva ese mismo borde.
    // Tras la crítica de diseño el borde es el del campo (`text-muted/60`), más sobrio que el color de error a pleno.
    const clases = (await screen.findByRole('alert')).className.split(/\s+/);
    expect(clases).toContain('border-text-muted/60');
    expect(clases).not.toContain('border-primary');
  });

  it('una respuesta vacía se trata como error recuperable', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.terminar();
    expect(await screen.findByRole('alert')).toHaveTextContent(T.errors.vacio);
  });

  it('el HTML del mensaje se muestra como texto y el componente no usa dangerouslySetInnerHTML', async () => {
    const user = userEvent.setup();
    const c = controlable();
    const { container } = render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.click(entrada());
    await user.paste('<b>negrita</b> <img src=x onerror="alert(1)">');
    await user.keyboard('{Enter}');
    await c.token('<script>alert(1)</script>');
    await c.terminar();
    expect(screen.getByText('<b>negrita</b> <img src=x onerror="alert(1)">')).toBeInTheDocument();
    expect(container.ownerDocument.querySelector('b, img, script')).toBeNull();
    // Todo el directorio, no una lista fija: las tarjetas y el visor también pintan textos que vienen del servidor.
    const dir = join(process.cwd(), 'src/components/robot/chat');
    const archivos = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
    expect(archivos).toEqual(
      expect.arrayContaining(['ChatTablet.tsx', 'useRobotChat.ts', 'TarjetaProyecto.tsx', 'TarjetaCotizacion.tsx', 'VisorProyecto.tsx']),
    );
    for (const f of archivos) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src).not.toContain('dangerouslySetInnerHTML');
    }
  });

  it('la ruta de la política en el aviso de autorización del robot es un enlace que abre la política', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'me interesa{Enter}');
    await c.token(`¿Me deja su nombre y su WhatsApp?\n\n${AVISO_AUTORIZACION}`);
    await c.terminar();
    const burbuja = screen.getByText(/Al enviarlos autoriza/).closest('p')!;
    const enlace = within(burbuja).getByRole('link', { name: `${RUTA_POLITICA_PRIVACIDAD} ${T.newTab}` });
    expect(enlace.getAttribute('href')).toBe(`/es${RUTA_POLITICA_PRIVACIDAD}`);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace.getAttribute('rel')).toContain('noopener');
    // El resto del aviso sigue como texto, sin perder nada (el aviso de pestaña nueva es solo para lectores de pantalla).
    const visible = burbuja.cloneNode(true) as HTMLElement;
    visible.querySelectorAll('.sr-only').forEach((n) => n.remove());
    expect(visible.textContent).toBe(`¿Me deja su nombre y su WhatsApp?\n\n${AVISO_AUTORIZACION}`);
  });

  it('lo que escribe el visitante nunca se convierte en enlace, aunque nombre la ruta', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    await user.type(entrada(), 'lea /privacidad{Enter}');
    await c.token('Con gusto.');
    await c.terminar();
    const propio = within(d).getByText('lea /privacidad');
    expect(within(propio).queryByRole('link')).toBeNull();
  });

  it('muestra la etiqueta de transporte de desarrollo solo cuando corresponde', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Arnes transporte={controlable(true).transporte} />);
    await abrir(user);
    expect(screen.getByText(T.devLabel)).toBeInTheDocument();
    unmount();
    render(<Arnes transporte={controlable(false).transporte} />);
    await abrir(user);
    expect(screen.queryByText(T.devLabel)).toBeNull();
  });

  it('ofrece un único enlace a WhatsApp en la cabecera, con rótulo visible y las funciones de config', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    await abrir(user);
    const enlaces = screen.getAllByRole('link').filter((l) => l.getAttribute('href')?.startsWith('https://wa.me/'));
    expect(enlaces).toHaveLength(1);
    const a = screen.getByRole('link', { name: new RegExp(`^${T.whatsappCta} \\(`) });
    expect(a.closest('header')).not.toBeNull();
    expect(a.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    expect(a).toHaveAttribute('title', T.whatsappCta);
    // Rótulo visible junto al icono (extra del brief) y contenido en el nombre accesible (WCAG 2.5.3).
    expect(a.textContent).toBe(T.whatsappLabel);
    expect(a.getAttribute('aria-label')).toContain(T.whatsappLabel);
    // El área táctil sigue siendo de 44 px.
    expect(a.className).toContain('h-[44px]');
    expect(a.className).toContain('min-w-[44px]');
  });

  it('el pulso del icono de WhatsApp late tres veces al abrir, solo si se permite movimiento, y el clic se registra', async () => {
    const { track } = jest.requireMock('@vercel/analytics') as { track: jest.Mock };
    track.mockClear();
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const halo = () => document.querySelector<HTMLElement>('a[href^="https://wa.me/"] span[data-halo]');
    const animaciones = () => (halo()?.className ?? '').split(/\s+/).filter((c) => c.includes('animate-'));
    // Cerrada, la tablet sigue montada: si el pulso corriera ahí, se agotaría antes de que el visitante la abra.
    expect(halo()).not.toBeNull();
    expect(animaciones()).toEqual([]);
    // Sin latido no hay disco: antes el fondo del halo quedaba pintado, quieto, detrás del icono.
    expect(halo()!.className).not.toMatch(/bg-whatsapp/);
    await abrir(user);
    // El fondo solo existe mientras late, y `forwards` lo deja en el último fotograma (opacidad 0), no en el primero.
    expect(halo()!.className.split(/\s+/)).toContain('motion-safe:bg-whatsapp/30');
    expect(halo()!.className.split(/\s+/).filter((c) => c.includes('bg-') && !c.startsWith('motion-safe:'))).toEqual([]);
    // WCAG 2.2.2: nada que se mueva solo más de 5 s. Tres latidos de 1 s, solo con movimiento permitido, y queda quieto.
    expect(animaciones()).toEqual(['motion-safe:animate-[ping_1s_cubic-bezier(0,0,0.2,1)_3_forwards]']);
    const a = screen.getByRole('link', { name: new RegExp(`^${T.whatsappCta} \\(`) });
    await user.click(a);
    expect(track).toHaveBeenCalledWith('whatsapp_click', expect.objectContaining({ intent: 'robot-chat' }));
    // Al cerrar se retira y al volver a abrir late de nuevo.
    await user.click(screen.getByRole('button', { name: T.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(animaciones()).toEqual([]);
    await abrir(user);
    expect(animaciones()).toEqual(['motion-safe:animate-[ping_1s_cubic-bezier(0,0,0.2,1)_3_forwards]']);
  });

  it('con transporte real y sin mensajes muestra la presentación y el aviso de datos con enlace a /privacidad', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} />);
    const d = await abrir(user);
    expect(within(d).getByText(T.intro)).toBeInTheDocument();
    expect(within(d).getByText(T.dataNotice)).toBeInTheDocument();
    expect(within(d).queryByText(T.empty)).toBeNull();
    const enlace = within(d).getByRole('link', { name: PRIVACIDAD });
    expect(enlace.getAttribute('href')).toMatch(/\/privacidad$/);
    // En línea con el aviso (una caja atómica lo mandaba a un renglón aparte y de 44 px de alto):
    // el área táctil sale del relleno vertical, que no separa los renglones, y con ratón se quita.
    const clasesEnlace = enlace.className.split(/\s+/);
    expect(clasesEnlace).toContain('inline');
    expect(clasesEnlace).toContain('pt-[22px]');
    expect(clasesEnlace).toContain('[@media(pointer:fine)]:py-0');
    expect(enlace.className).not.toMatch(/inline-flex|min-h-\[44px\]/);
  });

  it('el anillo de foco del enlace de privacidad rodea el texto, no el relleno táctil', async () => {
    // En el enlace, el anillo crecería con el relleno (unos 16 px por arriba y por abajo) y pisaría los renglones vecinos.
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} />);
    const d = await abrir(user);
    const enlace = within(d).getByRole('link', { name: PRIVACIDAD });
    const clasesEnlace = enlace.className.split(/\s+/);
    expect(clasesEnlace).toContain('group/enlace');
    expect(clasesEnlace).toContain('focus-visible:outline-none');
    expect(clasesEnlace.filter((c) => /(^|:)ring-/.test(c))).toEqual([]);
    const texto = within(enlace).getByText(T.privacyLink);
    expect(texto).not.toBe(enlace);
    const clasesTexto = texto.className.split(/\s+/);
    expect(clasesTexto).toContain('group-focus-visible/enlace:ring-2');
    expect(clasesTexto).toContain('group-focus-visible/enlace:ring-primary');
    // Sin relleno propio: el anillo queda pegado a las letras.
    expect(clasesTexto.filter((c) => /(^|:)p[xytblr]?-/.test(c))).toEqual([]);
  });

  it.each([
    ['vertical', true],
    ['apaisado y escritorio', false],
  ])('en %s el relleno táctil del enlace va hacia arriba, sobre el saludo', async (_nombre, vertical) => {
    // Los arranques van justo debajo del aviso y se pintan encima: lo que el enlace asomara por abajo no recibiría
    // el toque (con la franja fija pasaba lo mismo con el formulario y el área real se quedaba en unos 33 px).
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} vertical={vertical} />);
    const d = await abrir(user);
    const clasesEnlace = within(d).getByRole('link', { name: PRIVACIDAD }).className.split(/\s+/);
    expect(clasesEnlace).toContain('pt-[22px]');
    expect(clasesEnlace).toContain('pb-[6px]');
    expect(clasesEnlace).not.toContain('py-[16px]');
    expect(clasesEnlace).toContain('[@media(pointer:fine)]:py-0');
  });

  it.each([
    ['vertical', true],
    ['apaisado y escritorio', false],
  ])('el relleno táctil del enlace va en píxeles en %s: no depende del tamaño de la raíz', async (_nombre, vertical) => {
    // Por debajo de 768 px de ancho la raíz del sitio mide 14 px: un relleno en `rem` (`pt-7`) se quedaba
    // en 24,5 px y el área táctil medida en el teléfono bajaba a 42 px.
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} vertical={vertical} />);
    const d = await abrir(user);
    const clasesEnlace = within(d).getByRole('link', { name: PRIVACIDAD }).className.split(/\s+/);
    const rellenos = clasesEnlace.filter((c) => /^p[xytblr]?-/.test(c));
    expect(rellenos.length).toBeGreaterThan(0);
    for (const clase of rellenos) expect(clase).toMatch(/^p[xytblr]?-\[\d+px\]$/);
  });

  it('la presentación es fija: no se envía al servidor ni se cuenta como mensaje', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    expect(c.llamadas[0]!.historial).toEqual([{ rol: 'usuario', texto: 'Hola' }]);
    expect(screen.getByText(T.intro)).toBeInTheDocument();
  });

  it('sin conversación el saludo se lee desde arriba; tras la pregunta va al final y la respuesta se lee desde su inicio', async () => {
    // En apaisado el saludo no cabe entero: abierto por el final se veía sin su primer renglón. La respuesta
    // tampoco: bajar al final en cada token la dejaba leída desde el último renglón (F3).
    const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(2000);
    // Cada burbuja 100 px más abajo que la anterior, por orden en el documento.
    const arriba = jest.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
      return this.dataset.mensaje ? Array.from(document.querySelectorAll('[data-mensaje]')).indexOf(this) * 100 : 0;
    });
    try {
      const user = userEvent.setup();
      const c = controlable(false);
      render(<Arnes transporte={c.transporte} />);
      const d = await abrir(user);
      const historial = within(d).getByRole('region', { name: T.historyLabel });
      historial.scrollTop = 120; // como si viniera desplazado
      await user.type(entrada(), 'Hol');
      expect(historial.scrollTop).toBe(120); // escribir no mueve lo que el visitante está leyendo
      await user.type(entrada(), 'a{Enter}');
      expect(historial.scrollTop).toBe(2000);
      await c.token('Buenos días');
      expect(historial.scrollTop).toBe(196); // saludo, pregunta, respuesta: inicio de la tercera burbuja menos el margen
      await c.token(', ¿en qué le ayudo?');
      await c.evento({ t: 'tarjetas', v: [{ tipo: 'proyecto', id: 'tienda', titulo: 'Tienda Web', descripcion: 'Tienda en línea', demo: 'https://demo.example/tienda' }] });
      await c.terminar();
      expect(historial.scrollTop).toBe(196); // los tokens, las tarjetas y el cierre no la mueven
      await user.type(entrada(), 'Una web{Enter}');
      expect(historial.scrollTop).toBe(2000);
      await c.token('Con gusto.');
      expect(historial.scrollTop).toBe(396);
    } finally {
      alto.mockRestore();
      arriba.mockRestore();
    }
  });

  it('al abrir sin conversación el historial queda arriba aunque el saludo sea más alto que la pantalla', async () => {
    const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(300);
    try {
      const user = userEvent.setup();
      render(<Arnes transporte={controlable(false).transporte} />);
      const d = await abrir(user);
      expect(within(d).getByRole('region', { name: T.historyLabel }).scrollTop).toBe(0);
    } finally {
      alto.mockRestore();
    }
  });

  it('con transporte de desarrollo no hay presentación ni aviso: queda el texto actual y la etiqueta de eco', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(true).transporte} />);
    const d = await abrir(user);
    expect(within(d).queryByText(T.intro)).toBeNull();
    expect(within(d).queryByText(T.dataNotice)).toBeNull();
    expect(within(d).queryByRole('link', { name: PRIVACIDAD })).toBeNull();
    expect(within(d).getByText(T.empty)).toBeInTheDocument();
    expect(within(d).getByText(T.devLabel)).toBeInTheDocument();
  });

  it('sin conversación la cabecera solo ofrece WhatsApp y cerrar (no hay nada que reiniciar)', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const d = await abrir(user);
    expect(within(d).queryByRole('button', { name: /borrar|clear/i })).toBeNull();
    expect(d.querySelector('[data-testid="robot-chat-clear"]')).toBeNull();
    const cabecera = d.querySelector('header')!;
    expect(within(cabecera).getAllByRole('button')).toHaveLength(1);
    expect(within(cabecera).getAllByRole('link')).toHaveLength(1);
  });

  it('bajo el saludo ofrece tres botones de arranque que envían su texto y desaparecen al empezar', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    const grupo = within(d).getByRole('group', { name: T.starters.label });
    // Justo después del saludo, dentro del historial.
    expect(within(d).getByText(T.intro).compareDocumentPosition(grupo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(d).getByRole('region', { name: T.historyLabel }).contains(grupo)).toBe(true);
    const botones = within(grupo).getAllByRole('button');
    expect(botones.map((b) => b.textContent)).toEqual([T.starters.pagina, T.starters.tienda, T.starters.trabajos]);
    for (const b of botones) expect(b).toHaveAttribute('type', 'button');
    await user.click(botones[1]!);
    expect(c.llamadas).toHaveLength(1);
    expect(c.llamadas[0]!.historial).toEqual([{ rol: 'usuario', texto: T.starters.tienda }]);
    expect(within(d).queryByRole('group', { name: T.starters.label })).toBeNull();
  });

  it('los arranques no aparecen con el transporte de desarrollo (no hay saludo)', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(true).transporte} />);
    const d = await abrir(user);
    expect(within(d).queryByRole('group', { name: T.starters.label })).toBeNull();
  });

  it('con conversación, «Nueva conversación» al final del historial la vacía, reinicia la sesión y vuelve al saludo', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    const cabecera = d.querySelector('header')!;
    const historial = within(d).getByRole('region', { name: T.historyLabel });
    expect(within(d).queryByRole('button', { name: T.restart })).toBeNull();
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('Buenos días');
    await c.terminar();
    // Ya no está en la cabecera (le quitaba sitio al título): va dentro del historial, con el rótulo visible.
    expect(within(cabecera).queryByRole('button', { name: T.restart })).toBeNull();
    const reiniciar = within(historial).getByRole('button', { name: T.restart });
    expect(reiniciar).toHaveTextContent(T.restart);
    // 48 y no 44: proyectada sobre la tablet la pantalla encoge ~1 % y 44 px medían 43,6 en un teléfono de 375 px.
    expect(reiniciar.className).toMatch(/min-h-\[48px\]/);
    // Crítica 2: es una acción secundaria y destructiva; con el primario y en negrita competía con las respuestas.
    expect(reiniciar).toHaveClass('text-text-muted');
    expect(reiniciar).not.toHaveClass('text-primary');
    expect(reiniciar).not.toHaveClass('font-semibold');
    // El rótulo visible ya es su nombre accesible: un aria-label igual solo lo duplica.
    expect(reiniciar).not.toHaveAttribute('aria-label');
    // Crítica 3: borrar no se deshace (y abre una conversación nueva, que cuenta para el límite): pide confirmación.
    await user.click(reiniciar);
    const confirmacion = within(historial).getByRole('group', { name: T.restartConfirm.question });
    expect(within(d).getByText('Hola')).toBeInTheDocument();
    expect(c.reinicios.n).toBe(0);
    // El foco va a la salida que no destruye nada.
    expect(within(confirmacion).getByRole('button', { name: T.restartConfirm.cancel })).toHaveFocus();
    for (const b of within(confirmacion).getAllByRole('button')) expect(b.className).toMatch(/min-h-\[48px\]/);
    // Quien confirma de verdad primero lee la pregunta: pasa más que la guarda contra el doble toque.
    reloj.adelantar(GUARDA_CONFIRMAR_MS);
    await user.click(within(confirmacion).getByRole('button', { name: T.restartConfirm.confirm }));
    expect(within(d).queryByText('Hola')).toBeNull();
    expect(within(d).queryByText('Buenos días')).toBeNull();
    expect(c.reinicios.n).toBe(1);
    expect(within(d).queryByRole('group', { name: T.restartConfirm.question })).toBeNull();
    expect(within(d).getByText(T.intro)).toBeInTheDocument();
    expect(within(d).getByRole('group', { name: T.starters.label })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: T.restart })).toBeNull();
    // El botón desaparece: el foco no se pierde en el documento, vuelve al campo.
    expect(entrada()).toHaveFocus();
  });

  it('cancelar la confirmación deja la conversación intacta y devuelve el foco a «Nueva conversación»', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('Buenos días');
    await c.terminar();
    await user.click(within(d).getByRole('button', { name: T.restart }));
    await user.click(within(d).getByRole('button', { name: T.restartConfirm.cancel }));
    expect(within(d).queryByRole('group', { name: T.restartConfirm.question })).toBeNull();
    expect(within(d).getByText('Hola')).toBeInTheDocument();
    expect(c.reinicios.n).toBe(0);
    expect(within(d).getByRole('button', { name: T.restart })).toHaveFocus();
  });

  it('Escape en la confirmación la cancela sin cerrar el chat', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('Buenos días');
    await c.terminar();
    await user.click(within(d).getByRole('button', { name: T.restart }));
    await user.keyboard('{Escape}');
    expect(within(d).queryByRole('group', { name: T.restartConfirm.question })).toBeNull();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(d).getByText('Hola')).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: T.restart })).toHaveFocus();
  });

  // Crítica 4 (medido en producción a 375 y 1440): «Sí, borrar» aparece bajo el punto donde estaba «Nueva
  // conversación», así que el segundo toque de un doble toque (o el segundo clic de un doble clic) borraba.
  it('un segundo toque inmediato no atraviesa la confirmación: la conversación sigue y la pregunta también', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('Buenos días');
    await c.terminar();
    // Con el reloj congelado, el segundo toque llega en el mismo instante que el primero: la prueba no depende de lo
    // que tarde la máquina entre los dos clics.
    reloj.congelar();
    await user.click(within(d).getByRole('button', { name: T.restart }));
    const confirmar = within(d).getByRole('button', { name: T.restartConfirm.confirm });
    await user.click(confirmar);
    expect(c.reinicios.n).toBe(0);
    expect(within(d).getByText('Hola')).toBeInTheDocument();
    expect(within(d).getByRole('group', { name: T.restartConfirm.question })).toBeInTheDocument();
    // Pasada la guarda, confirmar sí borra: la guarda no deja el botón inservible. Con el reloj congelado, (c + 500) - c
    // puede dar 499,99… en coma flotante (medido: 24 % de las veces con c entre 7,7 y 8,2 s), así que se adelanta 1 ms más.
    reloj.adelantar(GUARDA_CONFIRMAR_MS + 1);
    await user.click(confirmar);
    expect(c.reinicios.n).toBe(1);
    expect(within(d).queryByText('Hola')).toBeNull();
  });

  it('la burbuja del visitante es un tinte del primario con la tinta del texto: en sólido parecía un botón (crítica 3)', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    await c.terminar();
    const burbuja = within(d).getByText('Hola');
    expect(burbuja).toHaveClass('bg-primary/15', 'border', 'border-primary/40', 'text-text-main');
    expect(burbuja).not.toHaveClass('bg-primary');
    expect(burbuja).not.toHaveClass('text-background');
  });

  it('el saludo no lleva el rótulo «Asistente»: es la primera línea y se lo comía a los arranques a 375 px', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    const saludo = within(d).getByText(T.intro).closest('ol')!;
    // La lista sigue nombrada para los lectores de pantalla; lo que se quita es el rótulo visible.
    expect(saludo).toHaveAttribute('aria-label', T.roleAssistant);
    expect(within(saludo).queryByText(T.roleAssistant)).toBeNull();
    // Las respuestas reales sí lo conservan.
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('Buenos días');
    await c.terminar();
    const respuesta = within(d).getByText('Buenos días').closest('li')!;
    // Crítica 3: el rótulo de rol va solo para lectores de pantalla en todos los mensajes, no en unos sí y en otros
    // no. El rol ya lo dicen la alineación y la forma de la burbuja.
    expect(within(respuesta).getByText(T.roleAssistant)).toHaveClass('sr-only');
    const propio = within(d).getByText('Hola').closest('li')!;
    expect(within(propio).getByText(T.roleUser)).toHaveClass('sr-only');
  });

  it('el título del chat va en la tinta del texto: el primario queda para las acciones', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const d = await abrir(user);
    const titulo = within(d).getByRole('heading', { level: 2 });
    expect(titulo).toHaveClass('text-text-main');
    expect(titulo).not.toHaveClass('text-primary');
  });

  it('toda la pantalla trata de usted: ningún texto del chat tutea', () => {
    const textos: string[] = [];
    const recoger = (o: unknown): void => {
      if (typeof o === 'string') textos.push(o);
      else if (o && typeof o === 'object') Object.values(o).forEach(recoger);
    };
    recoger(T);
    const tuteo = /(?<!\p{L})(tú|tu|tus|ti|te|contigo|escribe|revisa|inténtalo|ábrelo|pulsa|toca|mira|cuéntame|dime|quieres|puedes|tienes|necesitas)(?!\p{L})/iu;
    expect(textos.filter((x) => tuteo.test(x))).toEqual([]);
    // Y no se quedó sin sustituto: el campo sigue invitando a escribir.
    expect(T.inputPlaceholder).toBe('Escriba aquí…');
  });

  it('en pantalla táctil el foco inicial va al diálogo y no al campo (no abre el teclado)', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q === '(pointer: coarse)',
      media: q,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      const user = userEvent.setup();
      render(<Arnes transporte={controlable().transporte} />);
      const d = await abrir(user);
      expect(d).toHaveFocus();
      expect(entrada()).not.toHaveFocus();
    } finally {
      window.matchMedia = original;
    }
  });

  it('los botones de acción miden al menos 44 px (clases de tamaño táctil)', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const d = await abrir(user);
    for (const b of within(d).getAllByRole('button')) expect(b.className).toMatch(/min-h-\[(44|48)px\]|h-\[44px\] w-\[44px\]/);
  });
});

describe('correcciones de la crítica de diseño', () => {
  const regionDe = (d: HTMLElement) => within(d).getByRole('region', { name: T.historyLabel });

  it('el aviso de datos va dentro del historial desplazable, tras el saludo y antes de los arranques, con su enlace', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} />);
    const d = await abrir(user);
    const region = regionDe(d);
    const aviso = within(region).getByText(T.dataNotice, { exact: false });
    expect(d.querySelector('form')!.contains(aviso)).toBe(false);
    expect(within(region).getByRole('link', { name: PRIVACIDAD })).toBeInTheDocument();
    const arranques = within(region).getByRole('group', { name: T.starters.label });
    // Antes de los arranques: en un teléfono de 375 px, tras ellos quedaba bajo el pliegue y se podía escribir sin verlo.
    expect(aviso.compareDocumentPosition(arranques) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const saludo = within(region).getByText(T.intro);
    expect(saludo.compareDocumentPosition(aviso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Sigue siendo una franja de aviso, no un hermano fijo del formulario.
    expect(aviso.closest('[role="region"]')).toBe(region);
  });

  it('en vertical los arranques van en dos columnas: los dos de venta caben en la primera fila', async () => {
    // A 375 px, en fila libre «Quiero una página» ocupaba sola la primera fila y los otros dos quedaban bajo el pliegue.
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} vertical />);
    const d = await abrir(user);
    const grupo = within(d).getByRole('group', { name: T.starters.label });
    expect(grupo.className.split(/\s+/)).toEqual(expect.arrayContaining(['grid', 'grid-cols-2']));
    const [primero, segundo] = within(grupo).getAllByRole('button');
    expect(primero).toHaveTextContent(T.starters.pagina);
    expect(segundo).toHaveTextContent(T.starters.tienda);
    // Si el rótulo no cabe, parte en dos renglones centrados dentro de los 44 px en vez de desbordar.
    expect(primero!.className.split(/\s+/)).toContain('text-center');
  });

  it('en apaisado y escritorio los arranques siguen en fila libre', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} />);
    const d = await abrir(user);
    const clases = within(d).getByRole('group', { name: T.starters.label }).className.split(/\s+/);
    expect(clases).toEqual(expect.arrayContaining(['flex', 'flex-wrap']));
    expect(clases).not.toContain('grid');
  });

  it('el historial marca con una máscara solo el borde que tiene contenido fuera de vista', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable(false).transporte} />);
    const d = await abrir(user);
    const region = regionDe(d);
    const medir = (alto: number, visible: number, arriba: number) => {
      Object.defineProperty(region, 'scrollHeight', { configurable: true, value: alto });
      Object.defineProperty(region, 'clientHeight', { configurable: true, value: visible });
      Object.defineProperty(region, 'scrollTop', { configurable: true, writable: true, value: arriba });
      fireEvent.scroll(region);
    };
    medir(1000, 200, 0);
    expect(region).toHaveAttribute('data-desborde', 'abajo');
    expect(region.className).toContain('[mask-image:');
    medir(1000, 200, 300);
    expect(region).toHaveAttribute('data-desborde', 'ambos');
    medir(1000, 200, 800);
    expect(region).toHaveAttribute('data-desborde', 'arriba');
    medir(200, 200, 0);
    expect(region).not.toHaveAttribute('data-desborde');
    expect(region.className).not.toContain('[mask-image:');
    // Sin colores: la máscara usa el token de tinta, nunca un literal.
    const src = readFileSync(join(process.cwd(), 'src/components/robot/chat/ChatTablet.tsx'), 'utf8');
    expect(src).not.toMatch(/mask-image:[^'`]*(#[0-9a-fA-F]{3,8}|black|white|rgb)/);
  });

  it('«Nueva conversación» solo sale con un mensaje del visitante y con el robot quieto', async () => {
    const user = userEvent.setup();
    const c = controlable(false);
    render(<Arnes transporte={c.transporte} />);
    const d = await abrir(user);
    expect(within(d).queryByRole('button', { name: T.restart })).toBeNull();
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('parcial');
    expect(within(d).queryByRole('button', { name: T.restart })).toBeNull();
    await c.terminar();
    expect(within(regionDe(d)).getByRole('button', { name: T.restart })).toBeInTheDocument();
  });

  it('el error usa la escala de nota, un borde sobrio, «Reintentar» primario y una salida por WhatsApp', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'hola{Enter}');
    await c.fallar();
    const alerta = await screen.findByRole('alert');
    expect(alerta.className).toContain('var(--pantalla-nota)');
    expect(alerta.className).not.toContain('var(--pantalla-cuerpo)');
    expect(alerta.className).not.toContain('var(--error-color)');
    const reintentar = within(alerta).getByRole('button', { name: T.retry });
    expect(reintentar.className).toContain('bg-primary');
    const wa = within(alerta).getByRole('link', { name: `${T.whatsappCta} (${T.whatsappHint})` });
    expect(wa.getAttribute('href')).toMatch(/^https:\/\/wa\.me\//);
    expect(wa).toHaveAttribute('target', '_blank');
    expect(wa.getAttribute('rel')).toContain('noopener');
    expect(wa.className).toMatch(/min-h-\[48px\]/);
  });

  it('Enviar y el campo pasan de 44 px con margen en táctil (48 px) y el ratón no baja de lo que había', () => {
    const estilos = readFileSync(join(process.cwd(), 'src/components/robot/chat/estilos.ts'), 'utf8');
    expect(estilos).toMatch(/BTN_PRIMARIO = `[^`]*min-h-\[48px\][^`]*\[@media\(pointer:fine\)\]:min-h-9/);
  });

  it('con ratón los botones de la cabecera suben un escalón (h-10)', () => {
    const estilos = readFileSync(join(process.cwd(), 'src/components/robot/chat/estilos.ts'), 'utf8');
    const icono = /BTN_ICONO =\s*'([^']*)'/.exec(estilos)![1]!;
    const cabecera = /BTN_CABECERA =\s*'([^']*)'/.exec(estilos)![1]!;
    for (const clases of [icono, cabecera]) {
      expect(clases).toContain('[@media(pointer:fine)]:h-10');
      expect(clases).not.toContain('[@media(pointer:fine)]:h-9');
    }
    expect(icono).toContain('[@media(pointer:fine)]:w-10');
    const chat = readFileSync(join(process.cwd(), 'src/components/robot/chat/ChatTablet.tsx'), 'utf8');
    expect(chat).toContain('[@media(pointer:fine)]:h-10 shrink-0 items-center justify-between');
  });
});

describe('useRobotChat con robot', () => {
  const avanzar = (m: RobotMachine, s: number) => act(() => m.tick(s));

  it('abre cuando la máquina abre el chat (suscripción) y Cerrar despacha INTERACCION fin', async () => {
    const user = userEvent.setup();
    const { api, machine, eventos } = robotFalso();
    render(<Arnes transporte={controlable().transporte} robot={api} />);
    await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
    expect(eventos).toContainEqual({ tipo: 'CLIC' });
    expect(screen.queryByRole('dialog')).toBeNull(); // la secuencia de clic aún no ha terminado
    await avanzar(machine, 10);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(machine.state.chatAbierto).toBe(true);

    await user.click(screen.getByRole('button', { name: T.close }));
    expect(eventos).toContainEqual({ tipo: 'INTERACCION', fase: 'fin' });
    expect(machine.state.chatAbierto).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('si la máquina cierra el chat por otra vía, la UI se cierra y cancela lo que haya en vuelo', async () => {
    const user = userEvent.setup();
    const { api, machine } = robotFalso();
    const c = controlable();
    render(<Arnes transporte={c.transporte} robot={api} />);
    await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
    await avanzar(machine, 10);
    await screen.findByRole('dialog');
    await user.type(entrada(), 'hola{Enter}');
    act(() => machine.dispatch({ tipo: 'INTERACCION', fase: 'fin' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(c.llamadas[0]!.signal.aborted).toBe(true);
  });

  it('la pantalla permanece oculta e inerte hasta que el primer plano está asentado', async () => {
    const user = userEvent.setup();
    const zoom = { valor: 0.3 };
    const { api, machine } = robotFalso(zoom);
    render(<Arnes transporte={controlable().transporte} robot={api} />);
    await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
    await avanzar(machine, 10);
    expect(machine.state.chatAbierto).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    zoom.valor = 1;
    expect(await screen.findByRole('dialog', undefined, { timeout: 2000 })).not.toHaveAttribute('inert');
  });

  it('reiniciar retira el texto a medias y vuelve a pensar; el siguiente trozo vuelve a hablar', async () => {
    const user = userEvent.setup();
    const { api, machine, eventos } = robotFalso();
    const c = controlable();
    render(<Arnes transporte={c.transporte} robot={api} />);
    await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
    await avanzar(machine, 10);
    await screen.findByRole('dialog');
    eventos.length = 0;

    await user.type(entrada(), 'hola{Enter}');
    await c.token('Déjeme buscarle un trabajo.');
    expect(machine.state.estado).toBe('SPEAKING');
    await c.evento({ t: 'reiniciar' });
    expect(screen.queryByText('Déjeme buscarle un trabajo.')).toBeNull();
    expect(screen.getByText(T.thinking)).toBeInTheDocument();
    expect(machine.state.estado).toBe('THINKING');
    await c.token('Mire este trabajo.');
    expect(machine.state.estado).toBe('SPEAKING');
    expect(eventos.filter((e) => e.tipo === 'CONVERSACION' && e.fase === 'hablar')).toHaveLength(2);
    await c.terminar();
    const log = screen.getByRole('list', { name: T.historyLabel });
    await waitFor(() => expect(within(log).getByText('Mire este trabajo.')).toBeInTheDocument());
    expect(within(log).queryByText(/Déjeme/)).toBeNull();
  });

  it('mapea pensar -> hablar (primer token) -> fin al terminar, y fin al cancelar o fallar', async () => {
    const user = userEvent.setup();
    const { api, machine, eventos } = robotFalso();
    const c = controlable();
    render(<Arnes transporte={c.transporte} robot={api} />);
    await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
    await avanzar(machine, 10);
    await screen.findByRole('dialog');
    eventos.length = 0;

    await user.type(entrada(), 'hola{Enter}');
    expect(machine.state.estado).toBe('THINKING');
    await c.token('a');
    expect(machine.state.estado).toBe('SPEAKING');
    await c.token('b');
    expect(eventos.filter((e) => e.tipo === 'CONVERSACION' && e.fase === 'hablar')).toHaveLength(1);
    await c.terminar();
    await waitFor(() => expect(machine.state.estado).toBe('INTERACTING'));

    await user.type(entrada(), 'otra{Enter}');
    expect(machine.state.estado).toBe('THINKING');
    await user.click(screen.getByRole('button', { name: T.cancel }));
    expect(machine.state.estado).toBe('INTERACTING');

    await user.type(entrada(), 'y otra{Enter}');
    await c.fallar();
    await screen.findByRole('alert');
    expect(machine.state.estado).toBe('INTERACTING');
  });

  it('escribir despacha escuchar una sola vez tras la pausa (debounce) y vaciar el campo hace fin', async () => {
    jest.useFakeTimers();
    try {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      const { api, machine, eventos } = robotFalso();
      render(<Arnes transporte={controlable().transporte} robot={api} />);
      await user.click(screen.getByRole('button', { name: 'Hablar con el asistente' }));
      await avanzar(machine, 10);
      await screen.findByRole('dialog');
      eventos.length = 0;

      await user.type(entrada(), 'hola');
      expect(eventos.filter((e) => e.tipo === 'CONVERSACION')).toHaveLength(0);
      await act(async () => {
        jest.advanceTimersByTime(DEBOUNCE_ESCUCHA_MS + 10);
      });
      expect(eventos.filter((e) => e.tipo === 'CONVERSACION')).toEqual([{ tipo: 'CONVERSACION', fase: 'escuchar' }]);
      expect(machine.state.estado).toBe('LISTENING');

      await user.clear(entrada());
      expect(machine.state.estado).toBe('INTERACTING');
    } finally {
      jest.useRealTimers();
    }
  });

  it('sin robot el chat funciona igual (apertura inmediata)', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} robot={null} />);
    expect(await abrir(user)).toBeInTheDocument();
  });
});

describe('ChatTablet: pantalla aislada', () => {
  const clases = (el: Element): string[] => (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
  /** Un token exacto, no una subcadena: `max-w-full` no casa con `max-w-full-algo`. */
  const tiene = (el: Element, token: string) => clases(el).includes(token);

  it('el diálogo lleva el ámbito fijo de la pantalla y el fondo de la pantalla, no el de tarjeta', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const d = await abrir(user);
    expect(tiene(d, 'tablet-pantalla')).toBe(true);
    expect(tiene(d, 'bg-background')).toBe(true);
    expect(tiene(d, 'bg-card-bg')).toBe(false);
  });

  it('«Enviar» deshabilitado no se atenúa con opacidad: cambia de superficie y de color de texto', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    const d = await abrir(user);
    const enviar = within(d).getByRole('button', { name: T.send });
    expect(enviar).toBeDisabled();
    expect(enviar.className).not.toContain('disabled:opacity-');
    expect(tiene(enviar, 'disabled:bg-secondary-bg')).toBe(true);
    expect(tiene(enviar, 'disabled:text-text-muted')).toBe(true);
    // Con la superficie del campo se confundiría con él: lleva contorno propio, reservado siempre para no moverse.
    expect(tiene(enviar, 'border')).toBe(true);
    expect(tiene(enviar, 'border-transparent')).toBe(true);
    expect(tiene(enviar, 'disabled:border-text-muted/40')).toBe(true);
  });

  it('el campo se distingue de la pantalla: superficie propia y contorno apagado al 60 %', async () => {
    const user = userEvent.setup();
    render(<Arnes transporte={controlable().transporte} />);
    await abrir(user);
    const campo = entrada();
    expect(tiene(campo, 'bg-secondary-bg')).toBe(true);
    expect(tiene(campo, 'border-text-muted/60')).toBe(true);
    expect(tiene(campo, 'bg-background')).toBe(false);
    expect(tiene(campo, 'border-primary/20')).toBe(false);
  });

  describe('lo que se escribe se ve entero: el campo crece y el contador no lo tapa', () => {
    it('el campo no reserva sitio para el contador y su alto sale de los renglones que pide el texto', async () => {
      const user = userEvent.setup();
      render(<Arnes transporte={controlable().transporte} vertical />);
      await abrir(user);
      const campo = entrada();
      expect(clases(campo).some((c) => c.includes('--pantalla-nota'))).toBe(false);
      expect(clases(campo).some((c) => c.startsWith('h-[') && c.includes('var(--campo-lineas)'))).toBe(true);
      expect(tiene(campo, 'min-h-[var(--campo-min)]')).toBe(true);
      // Las medidas del campo las declara la hoja (`.tablet-pantalla`), no una clase del componente.
      expect(clases(campo).filter((c) => c.includes('[--campo-'))).toEqual([]);
    });

    it('pide de uno a tres renglones con la pantalla en vertical y vuelve a uno al vaciarlo', async () => {
      // jsdom no maqueta: se le da al campo el alto de renglón y el alto que pediría su texto.
      const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(0);
      try {
        const user = userEvent.setup();
        render(<Arnes transporte={controlable().transporte} vertical />);
        await abrir(user);
        const campo = entrada();
        campo.style.lineHeight = '20px';
        campo.style.padding = '0';
        const renglones = () => campo.style.getPropertyValue('--campo-lineas');
        alto.mockReturnValue(40);
        await user.type(campo, 'a');
        expect(renglones()).toBe('2');
        alto.mockReturnValue(100);
        await user.type(campo, 'b');
        expect(renglones()).toBe('3');
        alto.mockReturnValue(20);
        await user.clear(campo);
        expect(renglones()).toBe('1');
      } finally {
        alto.mockRestore();
      }
    });

    it('con la pantalla apaisada, que es baja, no pasa de dos renglones', async () => {
      const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(0);
      try {
        const user = userEvent.setup();
        render(<Arnes transporte={controlable().transporte} />);
        await abrir(user);
        const campo = entrada();
        campo.style.lineHeight = '20px';
        campo.style.padding = '0';
        alto.mockReturnValue(100);
        await user.type(campo, 'a');
        expect(campo.style.getPropertyValue('--campo-lineas')).toBe('2');
      } finally {
        alto.mockRestore();
      }
    });

    it('vacío es un renglón aunque el marcador de posición pida más', async () => {
      // Chrome cuenta el marcador de posición en `scrollHeight`: con «Cancelar» al lado el campo se estrecha,
      // el marcador se parte en dos y el campo, ya vacío, se quedaba en dos renglones después de enviar.
      const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(0);
      try {
        const user = userEvent.setup();
        render(<Arnes transporte={controlable().transporte} vertical />);
        await abrir(user);
        const campo = entrada();
        campo.style.lineHeight = '20px';
        campo.style.padding = '0';
        alto.mockReturnValue(40);
        await user.type(campo, 'a');
        expect(campo.style.getPropertyValue('--campo-lineas')).toBe('2');
        await user.clear(campo); // el alto simulado sigue pidiendo dos renglones
        expect(campo.style.getPropertyValue('--campo-lineas')).toBe('1');
      } finally {
        alto.mockRestore();
      }
    });

    it('vuelve a medir cuando cambia el ancho del campo sin que cambie el texto', async () => {
      // Pasa al aparecer o irse «Cancelar» y al cambiar el tamaño de la pantalla.
      const avisos: ResizeObserverCallback[] = [];
      let desconectados = 0;
      const original = globalThis.ResizeObserver;
      class ObservadorDePrueba {
        constructor(aviso: ResizeObserverCallback) {
          avisos.push(aviso);
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {
          desconectados += 1;
        }
      }
      globalThis.ResizeObserver = ObservadorDePrueba as unknown as typeof ResizeObserver;
      const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(0);
      // Los cuadros de animación se guardan y se corren a mano.
      const cuadros = new Map<number, FrameRequestCallback>();
      let ultimoCuadro = 0;
      const pedir = jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
        ultimoCuadro += 1;
        cuadros.set(ultimoCuadro, cb);
        return ultimoCuadro;
      });
      const cancelar = jest.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
        cuadros.delete(id);
      });
      const correrCuadros = () =>
        act(() => {
          const pendientes = [...cuadros.values()];
          cuadros.clear();
          for (const cuadro of pendientes) cuadro(0);
        });
      try {
        const user = userEvent.setup();
        const { unmount } = render(<Arnes transporte={controlable().transporte} vertical />);
        await abrir(user);
        const campo = entrada();
        const renglones = () => campo.style.getPropertyValue('--campo-lineas');
        const cambiaElAncho = (ancho: number) =>
          act(() => {
            // Solo el observador vivo: los de efectos ya limpiados no avisan en un navegador.
            avisos.at(-1)?.([{ target: campo, contentRect: { width: ancho } } as unknown as ResizeObserverEntry], {} as ResizeObserver);
          });
        campo.style.lineHeight = '20px';
        campo.style.padding = '0';
        alto.mockReturnValue(60);
        await user.type(campo, 'a');
        expect(renglones()).toBe('3');
        cuadros.clear();

        // El campo se ensancha: el mismo texto cabe ahora en un renglón. No se mide dentro del aviso del
        // observador (cambiar ahí el alto del campo observado es un error «ResizeObserver loop»), sino en el
        // cuadro siguiente.
        alto.mockReturnValue(20);
        cambiaElAncho(180);
        expect(renglones()).toBe('3');
        expect(cuadros.size).toBe(1);
        correrCuadros();
        expect(renglones()).toBe('1');

        // El mismo ancho otra vez (lo que avisa el observador cuando solo cambió el alto): no se mide.
        cambiaElAncho(180);
        expect(cuadros.size).toBe(0);

        // Dos cambios de ancho antes de pintar: una sola medición, con el último.
        alto.mockReturnValue(60);
        cambiaElAncho(150);
        cambiaElAncho(120);
        expect(cuadros.size).toBe(1);
        correrCuadros();
        expect(renglones()).toBe('3');

        // Al desmontar no queda ni observador ni medición pendiente.
        cambiaElAncho(200);
        expect(cuadros.size).toBe(1);
        unmount();
        expect(cuadros.size).toBe(0);
        expect(desconectados).toBe(avisos.length);
        expect(desconectados).toBeGreaterThan(0);
      } finally {
        alto.mockRestore();
        pedir.mockRestore();
        cancelar.mockRestore();
        globalThis.ResizeObserver = original;
      }
    });

    it('al escribir al final deja el último renglón a la vista', async () => {
      const alto = jest.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(0);
      try {
        const user = userEvent.setup();
        render(<Arnes transporte={controlable().transporte} vertical />);
        await abrir(user);
        const campo = entrada();
        campo.style.lineHeight = '20px';
        campo.style.padding = '0';
        alto.mockReturnValue(200); // diez renglones: no caben en los tres del campo
        await user.type(campo, 'a');
        expect(campo.scrollTop).toBe(200);
      } finally {
        alto.mockRestore();
      }
    });

    it('el contador solo se ve al acercarse al límite; antes queda para los lectores de pantalla', async () => {
      const user = userEvent.setup();
      render(<Arnes transporte={controlable().transporte} vertical />);
      await abrir(user);
      const contador = () => document.getElementById(entrada().getAttribute('aria-describedby')!)!;
      await user.type(entrada(), 'abc');
      expect(contador()).toHaveTextContent('3/1000');
      expect(tiene(contador(), 'sr-only')).toBe(true);
      // Pegado de una vez: teclear 800 caracteres uno a uno alargaría la prueba sin aportar nada.
      await user.clear(entrada());
      await user.click(entrada());
      await user.paste('a'.repeat(800));
      expect(contador()).toHaveTextContent('800/1000');
      expect(tiene(contador(), 'sr-only')).toBe(false);
      expect(tiene(contador(), 'text-[length:var(--pantalla-nota)]')).toBe(true);
      expect(tiene(contador(), 'absolute')).toBe(false);
    });

    it('cerca del tope el contador gana énfasis y al llegar dice que es el límite', async () => {
      const user = userEvent.setup();
      render(<Arnes transporte={controlable().transporte} vertical />);
      const d = await abrir(user);
      const contador = () => document.getElementById(entrada().getAttribute('aria-describedby')!)!;
      const aviso = T.limitReached.replace('{max}', '1000');
      await user.click(entrada());
      await user.paste('a'.repeat(949));
      expect(tiene(contador(), 'text-text-muted')).toBe(true);
      expect(tiene(contador(), 'text-text-main')).toBe(false);
      await user.type(entrada(), 'a');
      expect(contador()).toHaveTextContent('950/1000');
      expect(tiene(contador(), 'text-text-main')).toBe(true);
      expect(tiene(contador(), 'font-semibold')).toBe(true);
      expect(tiene(contador(), 'text-text-muted')).toBe(false);
      expect(within(d).queryByText(aviso)).toBeNull();
      // A los 1000 el campo deja de aceptar: se dice con palabras, no solo con el número.
      await user.paste('a'.repeat(50));
      expect(contador()).toHaveTextContent(T.counterAtLimit.replace('{count}', '1000').replace('{max}', '1000'));
      const anuncio = within(d).getByText(aviso);
      expect(anuncio).toHaveAttribute('role', 'status');
      expect(tiene(anuncio, 'sr-only')).toBe(true);
    });
  });

  describe('todo el texto sale de las dos variables de tamaño', () => {
    const TAMANO_SUELTO = /(^|:)!?text-(xs|sm|base|lg)$/;

    const sinTamanosSueltos = (d: HTMLElement) => {
      const sueltos: string[] = [];
      for (const el of [d, ...Array.from(d.querySelectorAll('*'))]) {
        for (const token of clases(el)) if (TAMANO_SUELTO.test(token)) sueltos.push(`${el.tagName.toLowerCase()}: ${token}`);
      }
      expect(sueltos).toEqual([]);
    };

    const titulo = (d: HTMLElement) => document.getElementById(d.getAttribute('aria-labelledby')!)!;

    it('sin mensajes (presentación y aviso de datos)', async () => {
      const user = userEvent.setup();
      render(<Arnes transporte={controlable().transporte} />);
      const d = await abrir(user);
      sinTamanosSueltos(d);
      expect(tiene(screen.getByText(T.intro), 'text-[length:var(--pantalla-cuerpo)]')).toBe(true);
      expect(tiene(titulo(d), 'text-[length:var(--pantalla-cuerpo)]')).toBe(true);
      expect(tiene(entrada(), '!text-[length:var(--pantalla-cuerpo)]')).toBe(true);
    });

    it('el título va al tamaño de cuerpo en apaisado y al de nota en vertical, donde no cabría entero', async () => {
      // Apaisada, la proyección dejaba el título de nota en ~11 px: era el texto más débil de la pantalla.
      const user = userEvent.setup();
      const { unmount } = render(<Arnes transporte={controlable().transporte} />);
      const apaisado = titulo(await abrir(user));
      expect(tiene(apaisado, 'text-[length:var(--pantalla-cuerpo)]')).toBe(true);
      expect(tiene(apaisado, 'text-[length:var(--pantalla-nota)]')).toBe(false);
      expect(tiene(apaisado, 'truncate')).toBe(true);
      unmount();
      render(<Arnes transporte={controlable().transporte} vertical />);
      const vertical = titulo(await abrir(user));
      expect(tiene(vertical, 'text-[length:var(--pantalla-nota)]')).toBe(true);
      expect(tiene(vertical, 'text-[length:var(--pantalla-cuerpo)]')).toBe(false);
      // A 375 px, junto a WhatsApp y Cerrar, quedaba en «Asistente de O…»: en vertical parte en dos renglones,
      // que caben en los 44 px de la cabecera, en vez de cortarse.
      expect(tiene(vertical, 'line-clamp-2')).toBe(true);
      expect(tiene(vertical, 'truncate')).toBe(false);
    });

    it('tras un intercambio completo', async () => {
      const user = userEvent.setup();
      const c = controlable();
      render(<Arnes transporte={c.transporte} />);
      const d = await abrir(user);
      await user.type(entrada(), 'Hola{Enter}');
      await c.token('Buenos días');
      await c.terminar();
      sinTamanosSueltos(d);
      expect(tiene(screen.getByText('Buenos días'), 'text-[length:var(--pantalla-cuerpo)]')).toBe(true);
      expect(tiene(titulo(d), 'text-[length:var(--pantalla-cuerpo)]')).toBe(true);
      expect(tiene(entrada(), '!text-[length:var(--pantalla-cuerpo)]')).toBe(true);
    });
  });

  it('la burbuja del asistente usa todo el ancho siempre; la del visitante conserva el 85 %', async () => {
    const user = userEvent.setup();
    const c = controlable();
    render(<Arnes transporte={c.transporte} />);
    await abrir(user);
    await user.type(entrada(), 'Hola{Enter}');
    await c.token('Buenos días');
    await c.terminar();
    const asistente = screen.getByText('Buenos días');
    expect(tiene(asistente, 'max-w-full')).toBe(true);
    expect(tiene(asistente, 'max-w-[85%]')).toBe(false);
    const visitante = screen.getByText('Hola');
    expect(tiene(visitante, 'max-w-[85%]')).toBe(true);
    expect(tiene(visitante, 'max-w-full')).toBe(false);
  });
});
