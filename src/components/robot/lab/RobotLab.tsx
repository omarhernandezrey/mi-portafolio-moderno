'use client';

import dynamic from 'next/dynamic';
import { useLocale } from 'next-intl';
import { usePathname } from 'next/navigation';
import { buildWhatsAppUrl, getIntentMessage, type Locale } from '@/config/whatsapp';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ControllerSnapshot } from '@/lib/robot/animationController';
import { clipsDeCapa, tipoDe } from '@/lib/robot/contract';
import type { EmocionId } from '@/lib/robot/emotionDefs';
import type { RobotEstado } from '@/lib/robot/robotMachine';
import type { RobotApi, RobotDebug } from '../RobotModel';
import { useRobotBridge } from '../hooks/useRobotBridge';
import { ChatTablet, sinLocale } from '../chat/ChatTablet';
import { useRobotChat } from '../chat/useRobotChat';
import { crearTransporteBot } from '@/lib/robot/chat/transporteBot';
import { EmotionPanel } from './EmotionPanel';
import { BTN, BTN_ACTIVO, Deslizador, Grupo } from './LabUi';
import { LiveReadout, type Lectura } from './LiveReadout';
import { MachinePanel } from './MachinePanel';

const RobotScene = dynamic(() => import('../RobotScene'), { ssr: false });

declare global {
  interface Window {
    /** Solo existe en /robot-lab: lo usa Omar para medir en el navegador. */
    __robot?: RobotDebug;
  }
}

/** Ids reales de las secciones de la página principal. */
const SECCION_IDS = ['hero', 'about', 'education', 'contact'] as const;

const BOTON_HABLAR =
  'inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const sinPrefijo = (n: string) => n.replace(/^Gesto_/, '');

export default function RobotLab() {
  const apiRef = useRef<RobotApi | null>(null);
  const [listo, setListo] = useState(false);
  const [sinWebGL, setSinWebGL] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snap, setSnap] = useState<ControllerSnapshot | null>(null);
  const [empuje, setEmpuje] = useState(1);
  const [pesos, setPesos] = useState<Record<string, number>>({});
  const [api, setApi] = useState<RobotApi | null>(null);
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [reducirSim, setReducirSim] = useState(false);
  const robotRef = useRef<HTMLDivElement>(null);
  const pantallaRef = useRef<HTMLDivElement>(null);
  const [expandido, setExpandido] = useState(false);
  const locale: Locale = useLocale() === 'en' ? 'en' : 'es';
  const pathname = usePathname();

  // Transporte real del bot de ventas (POST /api/bot/chat). Sin clave o con el bot apagado, el servidor responde el texto de respaldo.
  const transporte = useMemo(() => crearTransporteBot({ idioma: locale }), [locale]);
  const chat = useRobotChat({ transporte, robot: api });

  useRobotBridge(api, { elementoRef: robotRef, seccionIds: SECCION_IDS, reducirForzado: reducirSim });

  // El escenario crece mientras hay secuencia (apertura o cierre) o chat abierto.
  useEffect(() => {
    if (!api) {
      const id = setTimeout(() => setExpandido(false), 0);
      return () => clearTimeout(id);
    }
    const crece = (m: { secuencia: unknown; chatAbierto: boolean }) => m.secuencia !== null || m.chatAbierto;
    const inicial = setTimeout(() => setExpandido(crece(api.estado())), 0);
    const baja = api.machine.subscribe((_previo, actual) => setExpandido(crece(actual)));
    return () => {
      clearTimeout(inicial);
      baja();
    };
  }, [api]);

  const alListo = useCallback((api: RobotApi | null) => {
    apiRef.current = api;
    setApi(api);
    setListo(api !== null);
    if (api) {
      const { ctrl, snapshot, scene, face, gaze, emotion, movement, machine, dispatch, estado, zoom, zoomSuave } = api;
      window.__robot = { ctrl, snapshot, scene, face, gaze, emotion, movement, machine, dispatch, estado, zoom, zoomSuave };
    } else {
      delete window.__robot;
    }
  }, []);

  useEffect(
    () => () => {
      delete window.__robot;
    },
    [],
  );

  useEffect(() => {
    if (!listo) return;
    const id = window.setInterval(() => {
      const api = apiRef.current;
      if (!api) return;
      setSnap(api.snapshot());
      setEmpuje(api.empuje());
      const m = api.machine.state;
      const em = api.emotion.estado();
      const g = api.gaze.estado();
      const mv = api.movement.pesos();
      setLectura({
        estado: m.estado,
        restante: m.restante,
        emocion: em.id,
        intensidad: em.intensidad,
        giroGrados: g.giroGrados,
        inclinacionGrados: g.inclinacionGrados,
        empuje: api.empuje(),
        scrollAbajo: mv.abajo,
        scrollArriba: mv.arriba,
        reducir: m.reducir,
        secuencia: m.secuencia,
        chatAbierto: m.chatAbierto,
        zoom: api.zoom(),
      });
    }, 150);
    return () => window.clearInterval(id);
  }, [listo]);

  const ctrl = () => apiRef.current?.ctrl;
  const activos = new Set(snap?.acciones.map((a) => a.clip) ?? []);
  const peso = (n: string) => pesos[n] ?? 1;

  const base = clipsDeCapa('base');
  const movimiento = clipsDeCapa('movimiento');
  const gestos = clipsDeCapa('gesto');
  const cara = clipsDeCapa('cara');

  function alternarHold(n: string) {
    const c = ctrl();
    if (!c) return;
    if (c.isActive(n)) c.release(n);
    else c.hold(n, peso(n));
  }

  function cambiarPeso(n: string, v: number) {
    setPesos((p) => ({ ...p, [n]: v }));
    const c = ctrl();
    if (c?.isActive(n)) c.setWeight(n, v);
  }

  return (
    <main className="min-h-screen bg-background text-text-main">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 lg:flex-row">
        <div className="flex flex-col gap-3 lg:sticky lg:top-24 lg:h-[calc(100vh-7rem)] lg:w-[45%]">
          {/* Hueco fijo en el banco; el escenario sale de él (panel vertical) mientras dura la tablet. */}
          <div className="relative h-[60vh] min-h-[320px] lg:h-auto lg:flex-1">
            <div
              className={
                expandido
                  ? 'fixed inset-0 z-[10000] lg:inset-auto lg:bottom-24 lg:right-6 lg:h-[min(85vh,calc(100dvh-11.5rem))] lg:w-[min(30rem,calc(100vw-3rem))]'
                  : 'absolute inset-0'
              }
            >
              <div
                ref={robotRef}
                role="button"
                tabIndex={0}
                aria-label={chat.abierto ? 'Robot: chat abierto' : 'Robot: clic para hablar con el asistente'}
                aria-expanded={chat.abierto}
                onClick={() => apiRef.current?.dispatch({ tipo: 'CLIC' })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    apiRef.current?.dispatch({ tipo: 'CLIC' });
                  }
                }}
                className="absolute inset-0 overflow-hidden rounded-xl bg-secondary-bg outline outline-1 outline-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <RobotScene
                  className="h-full w-full"
                  onReady={alListo}
                  onUnsupported={() => setSinWebGL(true)}
                  onError={(e) => setError(e.message)}
                  pantallaRef={pantallaRef}
                />
              </div>
              {/* Sin robot (cargando, sin WebGL) no hay ancla: el chat ocupa el escenario. */}
              <ChatTablet chat={chat} pantallaRef={api ? pantallaRef : undefined} />
            </div>
          </div>
          {api ? (
            <button
              type="button"
              onClick={chat.abrir}
              aria-haspopup="dialog"
              aria-expanded={chat.abierto}
              className={BOTON_HABLAR}
            >
              Hablar con el asistente
            </button>
          ) : (
            <a
              href={buildWhatsAppUrl(getIntentMessage(sinLocale(pathname), locale, 'service'))}
              target="_blank"
              rel="noopener noreferrer"
              className={BOTON_HABLAR}
            >
              Hablar con el asistente
            </a>
          )}
          <div className="rounded-xl border border-primary/20 bg-card-bg p-3 font-mono text-xs text-text-muted">
            {/* Solo los avisos de carga/error se anuncian; la lectura en vivo cambia cada 150 ms. */}
            <div role="status" aria-live="polite">
              {sinWebGL && <p>Sin WebGL.</p>}
              {error && <p className="text-primary">Error: {error}</p>}
              {!listo && !sinWebGL && !error && <p>Cargando robot…</p>}
            </div>
            <div aria-live="off">
              <LiveReadout lectura={lectura} snap={snap} />
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3">
          <h1 className="text-lg font-semibold text-primary">Banco de pruebas del robot</h1>

          <Grupo titulo="Base">
            {base.map((n) => (
              <button
                key={n}
                type="button"
                className={`${BTN} ${snap?.base === n ? BTN_ACTIVO : ''}`}
                aria-pressed={snap?.base === n}
                onClick={() => ctrl()?.playBase(n)}
              >
                {n}
              </button>
            ))}
          </Grupo>

          <Grupo titulo="Movimiento">
            {movimiento.map((n) =>
              tipoDe(n) === 'mantener' ? (
                <Deslizador
                  key={n}
                  etiqueta={n}
                  valor={pesos[n] ?? 0}
                  onChange={(v) => {
                    setPesos((p) => ({ ...p, [n]: v }));
                    ctrl()?.setMoveWeight(n, v);
                  }}
                />
              ) : (
                <button
                  key={n}
                  type="button"
                  className={`${BTN} ${activos.has(n) ? BTN_ACTIVO : ''}`}
                  onClick={() => ctrl()?.fire(n)}
                >
                  {n}
                </button>
              ),
            )}
          </Grupo>

          <Grupo titulo="Gestos">
            {gestos.map((n) =>
              tipoDe(n) === 'disparo' ? (
                <button
                  key={n}
                  type="button"
                  className={`${BTN} ${activos.has(n) ? BTN_ACTIVO : ''}`}
                  onClick={() => ctrl()?.fire(n)}
                >
                  {sinPrefijo(n)}
                </button>
              ) : (
                <div key={n} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <button
                    type="button"
                    className={`${BTN} ${activos.has(n) ? BTN_ACTIVO : ''}`}
                    aria-pressed={activos.has(n)}
                    onClick={() => alternarHold(n)}
                  >
                    {sinPrefijo(n)} ({tipoDe(n)})
                  </button>
                  <Deslizador etiqueta="peso" valor={peso(n)} onChange={(v) => cambiarPeso(n, v)} />
                </div>
              ),
            )}
          </Grupo>

          <Grupo titulo="Cara (clips)">
            {cara.map((n) => (
              <button
                key={n}
                type="button"
                className={`${BTN} ${activos.has(n) ? BTN_ACTIVO : ''}`}
                onClick={() => {
                  const c = ctrl();
                  if (!c) return;
                  if (tipoDe(n) === 'bucle' && c.isFaceRunning(n)) c.stopFace(n);
                  else c.playFace(n);
                }}
              >
                {n}
              </button>
            ))}
          </Grupo>

          <MachinePanel actual={lectura ? lectura.estado : null} onEvento={(ev) => apiRef.current?.dispatch(ev)} />

          <EmotionPanel
            actual={(lectura?.emocion as EmocionId | undefined) ?? null}
            onExpresar={(id, i) => apiRef.current?.emotion.express(id, { intensidad: i })}
            onLimpiar={() => apiRef.current?.emotion.clear()}
          />

          <Grupo titulo="Accesibilidad y scroll">
            <label className="flex min-h-[44px] items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={reducirSim}
                onChange={(e) => setReducirSim(e.target.checked)}
                className="h-5 w-5 accent-primary"
              />
              Reducir movimiento (simulado)
            </label>
            <p className="w-full text-xs text-text-muted">
              Desplázate por la columna: el robot reacciona a la velocidad real del scroll de la ventana.
            </p>
          </Grupo>

          <div
            aria-label="Zona de scroll de prueba"
            className="h-[120vh] rounded-xl border border-dashed border-primary/30 p-3 text-xs text-text-muted"
          >
            Zona de scroll de prueba (120 vh). Desplaza rápido para disparar SCROLL_BRUSCO.
          </div>
        </div>
      </div>
    </main>
  );
}
