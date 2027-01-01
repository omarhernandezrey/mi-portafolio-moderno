/**
 * Extra del brief: la apertura del chat no pasa de 3 s, medida como la mide el visitante: del toque al diálogo
 * usable. En escritorio el robot primero vuela al centro y solo al llegar saca la tablet; luego la pantalla
 * espera a que el zoom suavizado de la cámara se asiente. Medido en el navegador (GPU, 1440×900) eso sumaba
 * 5,1 s aunque la secuencia de la máquina durase 2,9 s. Aquí se compone con el código de producción:
 * vuelo (`pasoVuelo`/`haLlegado`), máquina (`transicion`/`avanzar`) y zoom suavizado (`ZOOM_SUAVIZADO`).
 */
jest.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => undefined, useThree: () => undefined }));
jest.mock('@react-three/drei', () => ({ Environment: () => null, Lightformer: () => null }));
jest.mock('@/components/robot/RobotModel', () => ({ RobotModel: () => null }));

import { ZOOM_SUAVIZADO } from '@/components/robot/RobotScene';
import { ZOOM_LISTO } from '@/components/robot/chat/useRobotChat';
import { puntoCentro } from '@/lib/robot/companion/elegirPosicion';
import { haLlegado, OMEGA_APERTURA, pasoVuelo, TOLERANCIA_APERTURA, type EstadoVuelo } from '@/lib/robot/companion/vuelo';
import {
  ADELANTO_ZOOM_S,
  avanzar,
  CLIC_TRAS_VUELO,
  DURACION_FASE as F,
  estadoInicial,
  transicion,
  zoomObjetivo,
  type MachineState,
} from '@/lib/robot/robotMachine';

const DT = 1 / 60;
/** Lo que se come el navegador fuera de la simulación: sondeo de 50 ms de `useRobotChat` y un par de frames. */
const HOLGURA_S = 0.15;

/** Segundos del vuelo de apertura desde la esquina superior izquierda (el sitio más lejano) hasta el centro. */
function vueloAlCentro(ancho: number, alto: number): number {
  const centro = puntoCentro({ ancho, alto });
  let s: EstadoVuelo = { x: 0, y: 0, vx: 0, vy: 0 };
  let t = 0;
  while (!haLlegado(s, centro, TOLERANCIA_APERTURA) && t < 10) {
    s = pasoVuelo(s, centro, DT, OMEGA_APERTURA);
    t += DT;
  }
  return t;
}

/** Segundos del clic a la pantalla lista: chat abierto y zoom suavizado ≥ ZOOM_LISTO, como `useRobotChat`. */
function clicAPantallaLista(clic: MachineState): number {
  let s = clic;
  let zoom = 0;
  let t = 0;
  while (!(s.chatAbierto && zoom >= ZOOM_LISTO) && t < 10) {
    s = avanzar(s, DT);
    zoom += (zoomObjetivo(s) - zoom) * (1 - Math.exp(-ZOOM_SUAVIZADO * DT));
    t += DT;
  }
  return t;
}

const listo = () => transicion(estadoInicial(), { tipo: 'LISTO' });

describe('apertura del chat en escritorio (extra del brief: ≤ 3 s del toque al diálogo usable)', () => {
  it('al aterrizar tras el vuelo se abre sin repetir sorpresa y alegría: el vuelo ya es la reacción', () => {
    expect(CLIC_TRAS_VUELO).toEqual({ tipo: 'CLIC', directo: true });
    const s = transicion(listo(), CLIC_TRAS_VUELO);
    expect(s.secuencia?.fase).toBe('presentar');
  });

  it('la cámara empieza a acercarse antes de que acabe presentar y está asentada cuando se abre el chat', () => {
    let s = avanzar(transicion(listo(), CLIC_TRAS_VUELO), F.presentar - ADELANTO_ZOOM_S - 0.02);
    expect(zoomObjetivo(s)).toBe(0);
    s = avanzar(s, 0.04);
    expect(s.secuencia?.fase).toBe('presentar');
    expect(zoomObjetivo(s)).toBe(1);
    // Del arranque del acercamiento al chat abierto cabe el asentado entero del zoom suavizado.
    const asentado = Math.log(1 / (1 - ZOOM_LISTO)) / ZOOM_SUAVIZADO;
    expect(ADELANTO_ZOOM_S + F.zoom).toBeGreaterThanOrEqual(asentado);
    // Nunca antes de que empiece presentar: la cámara no se adelanta a la tablet.
    expect(ADELANTO_ZOOM_S).toBeLessThan(F.presentar);
  });

  it('el cierre no se adelanta: alejar sigue con el zoom a 0', () => {
    const abierto = avanzar(transicion(listo(), CLIC_TRAS_VUELO), 5);
    expect(abierto.chatAbierto).toBe(true);
    const cierre = transicion(abierto, { tipo: 'INTERACCION', fase: 'fin' });
    expect(cierre.secuencia?.fase).toBe('ocultar');
    expect(zoomObjetivo(cierre)).toBe(1);
    const alejando = avanzar(cierre, F.ocultar + 0.01);
    expect(alejando.secuencia?.fase).toBe('alejar');
    expect(zoomObjetivo(alejando)).toBe(0);
    // Reabrir durante el cierre vuelve a presentar en sentido apertura, y ahí sí se adelanta al final.
    const reabre = transicion(alejando, { tipo: 'CLIC' });
    expect(reabre.secuencia).toMatchObject({ fase: 'presentar', sentido: 'apertura' });
    expect(zoomObjetivo(avanzar(reabre, F.presentar - ADELANTO_ZOOM_S + 0.02))).toBe(1);
  });

  it.each([
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ])('a %i×%i el toque llega al diálogo usable en 3 s o menos', (ancho, alto) => {
    const vuelo = vueloAlCentro(ancho, alto);
    const secuencia = clicAPantallaLista(transicion(listo(), CLIC_TRAS_VUELO));
    expect(vuelo + secuencia + HOLGURA_S).toBeLessThanOrEqual(3);
  });

  it('sin vuelo (robot ya en el centro, táctil o apaisado) la secuencia completa también cabe en 3 s', () => {
    expect(clicAPantallaLista(transicion(listo(), { tipo: 'CLIC' })) + HOLGURA_S).toBeLessThanOrEqual(3);
  });
});
