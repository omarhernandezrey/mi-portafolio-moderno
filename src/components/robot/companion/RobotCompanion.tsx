'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chatCentrado, chatVertical, elegirPaseo, elegirSitio, orientacionChat, puntoCentro, tamanoRobot, type Punto, type Tamano } from '@/lib/robot/companion/elegirPosicion';
import { crearTransporteBot } from '@/lib/robot/chat/transporteBot';
import {
  haLlegado,
  OMEGA_APERTURA,
  OMEGA_VUELO,
  pasoVuelo,
  pesosVuelo,
  TOLERANCIA_APERTURA,
  type EstadoVuelo,
  type PesosVuelo,
} from '@/lib/robot/companion/vuelo';
import { CLIC_TRAS_VUELO } from '@/lib/robot/robotMachine';
import type { RobotApi } from '../RobotModel';
import { ChatTablet } from '../chat/ChatTablet';
import { useRobotChat } from '../chat/useRobotChat';
import { useRobotBridge } from '../hooks/useRobotBridge';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { TableroTextos } from '@/lib/robot/tablero/dibujar';
import { medirObstaculos } from './obstaculos';
import { vigilarReposo } from './vigilante';
import { CLASE_LIENZO_EXPANDIDO, CLASE_VELO } from './claseChat';

const CLAVES_TABLERO = [
  'enVivo', 'titulo', 'commits30', 'frente', 'sinBase', 'mediaMovil', 'porDia', 'ultimos30', 'racha', 'rachaMaxima', 'dias',
  'reposActivos', 'reposActivosPie', 'lenguajePrincipal', 'commitsSemana', 'lenguajes', 'sinDatos', 'sinDatosDetalle', 'porDiaCorto',
] as const satisfies ReadonlyArray<keyof TableroTextos>;

const RobotScene = dynamic(() => import('../RobotScene'), { ssr: false });

/** Ids reales de las secciones de la portada (en otras páginas no existen y no pasa nada). */
const SECCION_IDS = ['hero', 'about', 'education', 'contact'] as const;
/** Cada cuánto (ms) como mucho se vuelve a medir el contenido al hacer scroll o resize. */
const ESPERA_MEDIDA = 150;
/** Tras cambiar de ruta, margen para que la página nueva pinte antes de medir. */
const ESPERA_RUTA = 350;
/** Pausa (ms) entre paseos en reposo: mínima y margen aleatorio para que no parezca un metrónomo. */
const PASEO_MIN = 10000;
const PASEO_VARIACION = 4000;
const MOVIMIENTOS = ['Mover_Izquierda', 'Mover_Derecha', 'Mover_Arriba', 'Mover_Abajo'] as const;
/** Por debajo de esto el scroll da su peso por 0 (y ya lo ha escrito así). */
const UMBRAL_PESO = 0.001;
const PESOS_CERO: PesosVuelo = {
  Mover_Izquierda: 0,
  Mover_Derecha: 0,
  Mover_Arriba: 0,
  Mover_Abajo: 0,
};

const leerViewport = (): Tamano =>
  typeof window === 'undefined' ? { ancho: 1280, alto: 800 } : { ancho: window.innerWidth, alto: window.innerHeight };

interface Props {
  /** Sin WebGL o con el modelo roto: el cargador pone el respaldo. */
  onFallo: () => void;
}

/**
 * Robot que acompaña al visitante por el sitio: vuela con sus propulsores a una zona libre de la
 * pantalla (márgenes o esquinas inferiores; en móvil, solo las esquinas), en escritorio pasea de
 * vez en cuando entre los sitios libres de ambos lados, y al pulsarlo abre la
 * tablet con el chat. En escritorio, antes de abrirla vuela al centro de la pantalla y el chat
 * queda sobre un velo; en móvil y tablet ocupa la pantalla, también sobre el velo. Con el chat abierto se queda quieto:
 * solo se mueven la cara y la llama.
 */
export default function RobotCompanion({ onFallo }: Props) {
  const t = useTranslations('common.robotChat');
  const locale = useLocale() === 'en' ? 'en' : 'es';
  const pathname = usePathname();
  const reducir = useReducedMotion();
  const contenedorRef = useRef<HTMLDivElement>(null);
  const robotRef = useRef<HTMLDivElement>(null);
  const pantallaRef = useRef<HTMLDivElement>(null);
  const [api, setApi] = useState<RobotApi | null>(null);
  const apiRef = useRef<RobotApi | null>(null);
  const [viewport, setViewport] = useState<Tamano>(leerViewport);
  // Orientación de la tablet: retrato en móvil/tablet vertical. Se recalcula con cada medida, salvo con
  // el teclado virtual abierto (campo editable con foco en pantalla táctil) y el mismo ancho: el teclado
  // solo cambia el alto. `orientation: portrait` no sirve: en Android también cambia con el teclado.
  const [vertical, setVertical] = useState(() => chatVertical(viewport.ancho, viewport.alto));
  const anchoOrientacionRef = useRef(viewport.ancho);
  useEffect(() => {
    const el = document.activeElement;
    const editable = el instanceof HTMLElement && (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement);
    const tactil = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    setVertical((previo) => orientacionChat(previo, anchoOrientacionRef.current, viewport.ancho, viewport.alto, tactil && editable));
    anchoOrientacionRef.current = viewport.ancho;
  }, [viewport]);
  useEffect(() => {
    api?.setVertical(vertical);
  }, [api, vertical]);
  const [expandido, setExpandido] = useState(false);
  const expandidoRef = useRef(false);
  const reducirRef = useRef(reducir);
  useEffect(() => {
    reducirRef.current = reducir;
  }, [reducir]);

  // Vuelo: estado vivo en refs (lo escribe el rAF, no React).
  const vueloRef = useRef<EstadoVuelo | null>(null);
  const objetivoRef = useRef<Punto | null>(null);
  const rafRef = useRef<number | null>(null);
  const ultimoRef = useRef(0);
  const pesosRef = useRef<PesosVuelo>(PESOS_CERO);
  /** Vuela al centro para abrir el chat: al llegar saca la tablet. Mientras, no se recoloca. */
  const abrirAlLlegarRef = useRef(false);
  /** Sitio donde estaba antes de volar al centro: al cerrar el chat se vuelve ahí (o a uno mejor). */
  const sitioPrevioRef = useRef<Punto | null>(null);
  /**
   * Escala en reposo (falla 8): si a tamaño completo no hay sitio que no tape texto ni botones, el robot se
   * achica (hasta un mínimo táctil de 44 px). El ref lo lee la búsqueda de sitio; el estado, el render.
   */
  const [escala, setEscala] = useState(1);
  const escalaRef = useRef(1);
  const escalaPreviaRef = useRef(1);
  const fijarEscala = useCallback((e: number) => {
    escalaRef.current = e;
    setEscala((previa) => (previa === e ? previa : e));
  }, []);

  // Transporte real: habla con POST /api/bot/chat (el bot de ventas).
  const transporte = useMemo(() => crearTransporteBot({ idioma: locale }), [locale]);
  const chat = useRobotChat({ transporte, robot: api });
  const cerrarChat = chat.cerrar;
  // Tablero de actividad de la tablet: textos traducidos y el idioma para los números.
  const tablero = useMemo(
    () => ({
      locale,
      textos: Object.fromEntries(CLAVES_TABLERO.map((k) => [k, t(`tablero.${k}`)])) as unknown as TableroTextos,
    }),
    [locale, t],
  );
  useRobotBridge(api, { elementoRef: robotRef, seccionIds: SECCION_IDS });

  const alListo = useCallback((nueva: RobotApi | null) => {
    apiRef.current = nueva;
    setApi(nueva);
  }, []);

  const pintar = useCallback((p: Punto) => {
    const el = contenedorRef.current;
    if (el) el.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
  }, []);

  const aplicarPesos = useCallback((pesos: PesosVuelo) => {
    const a = apiRef.current;
    if (!a) return;
    // Arriba/Abajo también los usa el scroll. Cada canal tiene un solo dueño: si el scroll lo
    // está usando, es suyo (y lo deja a 0 al terminar); si no, lo escribe el vuelo. Así ningún
    // peso del vuelo se queda pegado cuando el scroll empieza a mitad de trayecto.
    const scroll = a.movement.pesos();
    const enviados = { ...pesosRef.current };
    for (const n of MOVIMIENTOS) {
      const delScroll = n === 'Mover_Arriba' ? scroll.arriba : n === 'Mover_Abajo' ? scroll.abajo : 0;
      if (delScroll >= UMBRAL_PESO) {
        enviados[n] = 0;
        continue;
      }
      // Igual que el scroll: se escribe si hay peso o si acaba de bajar a 0.
      if (pesos[n] > 0 || enviados[n] > 0) a.ctrl.setMoveWeight(n, pesos[n]);
      enviados[n] = pesos[n];
    }
    pesosRef.current = enviados;
  }, []);

  /**
   * Para el vuelo: apaga los pesos y, al posarse, dispara `Propulsion_Fin` (también si se corta a
   * mitad por el movimiento reducido): `Propulsion_Inicio` se queda fijado en su último fotograma
   * hasta que lo retira el `Fin`. Con `apagar = false` (se abre la tablet en pleno vuelo) no se
   * apaga: el `Fin` deja el robot ~9 cm más abajo y el marco de la tablet no cabría en el encuadre.
   */
  const aterrizar = useCallback(
    (apagar = true) => {
      if (rafRef.current === null) return;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      aplicarPesos(PESOS_CERO);
      apiRef.current?.setVuelo(0, 0);
      if (apagar) apiRef.current?.ctrl.fire('Propulsion_Fin');
    },
    [aplicarPesos],
  );

  const paso = useCallback(
    (ahora: number) => {
      const s = vueloRef.current;
      const objetivo = objetivoRef.current;
      if (!s || !objetivo) return;
      const dt = (ahora - ultimoRef.current) / 1000;
      ultimoRef.current = ahora;
      // El vuelo para abrir el chat es más rígido y aterriza antes: el visitante ya pulsó y espera la tablet.
      const abrir = abrirAlLlegarRef.current;
      const sig = pasoVuelo(s, objetivo, dt, abrir ? OMEGA_APERTURA : OMEGA_VUELO);
      vueloRef.current = sig;
      pintar(sig);
      apiRef.current?.setVuelo(sig.vx, sig.vy);
      if (abrir ? haLlegado(sig, objetivo, TOLERANCIA_APERTURA) : haLlegado(sig, objetivo)) {
        vueloRef.current = { ...objetivo, vx: 0, vy: 0 };
        pintar(objetivo);
        aterrizar();
        if (abrir) {
          abrirAlLlegarRef.current = false;
          // El vuelo ya fue la reacción al toque: va directo a presentar la tablet.
          apiRef.current?.dispatch(CLIC_TRAS_VUELO);
        }
        return;
      }
      aplicarPesos(pesosVuelo(sig.vx, sig.vy));
      rafRef.current = requestAnimationFrame(paso);
    },
    [aplicarPesos, aterrizar, pintar],
  );

  /** Arranca el vuelo hacia `objetivoRef` si no está ya en el aire. */
  const despegar = useCallback(
    (a: RobotApi) => {
      if (rafRef.current !== null) return;
      a.ctrl.fire('Propulsion_Inicio');
      ultimoRef.current = performance.now();
      rafRef.current = requestAnimationFrame(paso);
    },
    [paso],
  );

  /** Mide el contenido, elige sitio y tamaño y, si cambia, vuela (o salta, con movimiento reducido). */
  const recolocar = useCallback(() => {
    if (expandidoRef.current || abrirAlLlegarRef.current) return;
    const vp = leerViewport();
    // El centro es solo para conversar: al contraerse se parte del sitio (y del tamaño) que tenía antes.
    const volviendo = sitioPrevioRef.current !== null;
    const actual = sitioPrevioRef.current ?? objetivoRef.current;
    sitioPrevioRef.current = null;
    const sitio = elegirSitio({
      viewport: vp,
      obstaculos: medirObstaculos(contenedorRef.current),
      actual,
      escala: volviendo ? escalaPreviaRef.current : escalaRef.current,
    });
    fijarEscala(sitio.escala);
    const destino: Punto = { x: sitio.x, y: sitio.y };
    const previo = objetivoRef.current;
    if (previo && previo.x === destino.x && previo.y === destino.y) return;
    objetivoRef.current = destino;
    const a = apiRef.current;
    // Primera colocación, sin robot todavía o con movimiento reducido: sin vuelo.
    if (!vueloRef.current || !a || reducirRef.current) {
      aterrizar();
      vueloRef.current = { ...destino, vx: 0, vy: 0 };
      pintar(destino);
      return;
    }
    despegar(a);
  }, [aterrizar, despegar, fijarEscala, pintar]);

  /**
   * Pulsar el robot. En escritorio, con el robot posado y sin movimiento reducido, primero vuela
   * al centro y al llegar saca la tablet; en el resto de casos la saca donde está.
   */
  const clic = useCallback(() => {
    const a = apiRef.current;
    if (!a || abrirAlLlegarRef.current) return;
    const vp = leerViewport();
    // Escritorio: el lienzo ocupa la pantalla; pulsar fuera de la tablet (que no propaga) cierra, como el velo.
    if (expandidoRef.current && chatCentrado(vp.ancho) && a.estado().chatAbierto) {
      cerrarChat();
      return;
    }
    const actual = vueloRef.current;
    if (expandidoRef.current || !actual || reducirRef.current || !chatCentrado(vp.ancho)) {
      a.dispatch({ tipo: 'CLIC' });
      return;
    }
    // Va a conversar: vuelve a su tamaño completo mientras vuela al centro; al cerrar recupera el de antes.
    const centro = puntoCentro(vp);
    if (haLlegado(actual, centro) && escalaRef.current === 1) {
      a.dispatch({ tipo: 'CLIC' });
      return;
    }
    sitioPrevioRef.current = objetivoRef.current;
    escalaPreviaRef.current = escalaRef.current;
    fijarEscala(1);
    objetivoRef.current = centro;
    abrirAlLlegarRef.current = true;
    despegar(a);
  }, [despegar, cerrarChat, fijarEscala]);

  // El panel crece mientras hay secuencia (abrir o guardar la tablet) o chat abierto; ahí no se vuela.
  useEffect(() => {
    if (!api) return;
    const crece = (m: { secuencia: unknown; chatAbierto: boolean }) => m.secuencia !== null || m.chatAbierto;
    const fijar = (v: boolean) => {
      if (v && rafRef.current !== null) {
        // Se queda donde va: aterriza ya en su destino.
        const o = objetivoRef.current;
        if (o) vueloRef.current = { ...o, vx: 0, vy: 0 };
        aterrizar(false);
      }
      expandidoRef.current = v;
      setExpandido(v);
    };
    fijar(crece(api.estado()));
    return api.machine.subscribe((_previo, actual) => fijar(crece(actual)));
  }, [api, aterrizar]);

  // Al contraerse, vuelve a su sitio (o a uno mejor si el contenido cambió).
  useEffect(() => {
    if (expandido) return;
    const o = objetivoRef.current;
    if (o) pintar(o);
    recolocar();
  }, [expandido, pintar, recolocar]);

  // Scroll y resize: medición acotada a una cada ESPERA_MEDIDA ms, con pasada final.
  useEffect(() => {
    let espera: number | null = null;
    let pendiente = false;
    const programar = () => {
      if (espera !== null) {
        pendiente = true;
        return;
      }
      recolocar();
      espera = window.setTimeout(function fin() {
        espera = null;
        if (pendiente) {
          pendiente = false;
          programar();
        }
      }, ESPERA_MEDIDA);
    };
    const alRedimensionar = () => {
      // Solo re-renderiza si cambia la medida (el tamaño del robot depende del ancho).
      const vp = leerViewport();
      setViewport((prev) => (prev.ancho === vp.ancho && prev.alto === vp.alto ? prev : vp));
      programar();
    };
    window.addEventListener('scroll', programar, { passive: true });
    window.addEventListener('resize', alRedimensionar);
    return () => {
      window.removeEventListener('scroll', programar);
      window.removeEventListener('resize', alRedimensionar);
      if (espera !== null) window.clearTimeout(espera);
    };
  }, [recolocar]);

  // Paseo en reposo (solo escritorio): cada 10–14 s cambia a otro sitio libre, a izquierda o
  // derecha, para que el robot acompañe por toda la pantalla y no se quede siempre en el mismo lado.
  // No pasea en vuelo, con la tablet fuera, con movimiento reducido ni con la pestaña oculta.
  useEffect(() => {
    let id: number | null = null;
    const programar = () => {
      id = window.setTimeout(pasear, PASEO_MIN + Math.random() * PASEO_VARIACION);
    };
    function pasear() {
      const a = apiRef.current;
      const quieto = rafRef.current === null && !expandidoRef.current && !abrirAlLlegarRef.current;
      if (a && vueloRef.current && quieto && !reducirRef.current && !document.hidden) {
        const destino = elegirPaseo({
          viewport: leerViewport(),
          obstaculos: medirObstaculos(contenedorRef.current),
          actual: objetivoRef.current,
          azar: Math.random,
        });
        if (destino) {
          // El paseo elige el mayor tamaño con sitio libre: es también como el robot recupera su tamaño.
          fijarEscala(destino.escala);
          objetivoRef.current = { x: destino.x, y: destino.y };
          despegar(a);
        }
      }
      programar();
    }
    programar();
    return () => {
      if (id !== null) window.clearTimeout(id);
    };
  }, [despegar, fijarEscala]);

  // Vigilia en reposo: el contenido que entra animado se mueve después del último scroll.
  useEffect(
    () =>
      vigilarReposo({
        quieto: () => rafRef.current === null && !expandidoRef.current && !abrirAlLlegarRef.current && vueloRef.current !== null,
        comprobar: recolocar,
      }),
    [recolocar],
  );

  // Ruta nueva: contenido nuevo.
  useEffect(() => {
    const id = window.setTimeout(recolocar, ESPERA_RUTA);
    return () => window.clearTimeout(id);
  }, [pathname, recolocar]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const base = tamanoRobot(viewport.ancho);
  const tamano = { ancho: base.ancho * escala, alto: base.alto * escala };
  // Con el chat abierto el diálogo es el único interlocutor: el robot sale del orden de foco.
  const botonActivo = api !== null && !chat.abierto;

  return (
    <>
      {expandido && (
        // Velo: apaga la página detrás del chat en cualquier ancho. Pulsarlo equivale a la X.
        <div
          aria-hidden="true"
          onClick={cerrarChat}
          className={CLASE_VELO}
        />
      )}
      <div
        ref={contenedorRef}
        className={
          expandido
            ? CLASE_LIENZO_EXPANDIDO
            : 'pointer-events-none fixed left-0 top-0 z-[9999]'
        }
        style={expandido ? undefined : { width: tamano.ancho, height: tamano.alto }}
      >
        <div
          ref={robotRef}
          role="button"
          tabIndex={botonActivo ? 0 : -1}
          aria-label={t('companionLabel')}
          aria-expanded={chat.abierto}
          aria-haspopup="dialog"
          aria-hidden={botonActivo ? undefined : true}
          data-testid="robot-companion"
          onClick={clic}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              clic();
            }
          }}
          className={`absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            api ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
          }`}
        >
          <RobotScene className="h-full w-full" onReady={alListo} onUnsupported={onFallo} onError={onFallo} pantallaRef={pantallaRef} escritorio={chatCentrado(viewport.ancho)} vertical={vertical} tablero={tablero} tableroCubierto={chat.pantallaLista} />
        </div>
        {api && <ChatTablet chat={chat} pantallaRef={pantallaRef} vertical={vertical} escritorio={chatCentrado(viewport.ancho)} />}
      </div>
    </>
  );
}
