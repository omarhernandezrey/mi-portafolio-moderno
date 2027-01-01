'use client';

import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import type { Mesh, Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimationController, ControllerSnapshot } from '@/lib/robot/animationController';
import { encontrarCara, nombresMorphDeMalla, prepararClips, validarUiVertical } from '@/lib/robot/clipPrep';
import { contrato } from '@/lib/robot/contract';
import { createRobotRig, type RobotRig } from '@/lib/robot/robotRig';
import { crearLlamaPropulsor, type LlamaPropulsor } from '@/lib/robot/thrusterMaterial';
import { zoomObjetivo, type MachineState, type RobotEvent } from '@/lib/robot/robotMachine';

export const ROBOT_GLB_URL = `/models/robotcito/${contrato.archivo}`;
export const DRACO_PATH = '/draco/';
/** Altura real del robot en metros (LEEME del contrato). */
export const ROBOT_ALTURA = 1.73;

export interface RobotApi {
  ctrl: AnimationController;
  scene: Object3D;
  snapshot: () => ControllerSnapshot;
  /** Último empuje final (clip x emoción), el canal para partículas y luz. */
  empuje: () => number;
  face: RobotRig['face'];
  gaze: RobotRig['gaze'];
  emotion: RobotRig['emotion'];
  movement: RobotRig['movement'];
  machine: RobotRig['machine'];
  /** Velocidad de vuelo (px/s, +x derecha, +y abajo) para la inercia secundaria; 0,0 al parar. */
  setVuelo: (vx: number, vy: number) => void;
  /** Orientación de la tablet al presentarla: retrato en teléfonos y tablets en vertical. */
  setVertical: (vertical: boolean) => void;
  /** Inclinación (rad) de la cabeza hacia la cámara con el chat abierto, para que los ojos asomen sobre la tablet. */
  setAsomar: (rad: number) => void;
  /** Envía un evento a la máquina de estados. */
  dispatch: (ev: RobotEvent) => void;
  /** Estado actual de la máquina. */
  estado: () => MachineState;
  /** Zoom objetivo de cámara 0..1 (`zoomObjetivo` del estado actual). */
  zoom: () => number;
  /** Zoom de cámara ya suavizado 0..1 (el que se ve en pantalla). */
  zoomSuave: () => number;
}

/** Lo que el lab cuelga de `window.__robot`. */
export type RobotDebug = Pick<
  RobotApi,
  'ctrl' | 'scene' | 'snapshot' | 'face' | 'gaze' | 'emotion' | 'movement' | 'machine' | 'dispatch' | 'estado' | 'zoom' | 'zoomSuave'
>;

interface RobotModelProps {
  /** Se llama con la API al montar y con `null` al desmontar. */
  onReady?: (api: RobotApi | null) => void;
  /** Movimiento reducido al arrancar. Si no se indica, se lee `prefers-reduced-motion`. */
  reducirInicial?: boolean;
  /** Zoom suavizado que escribe el encuadre de cámara (lo lee `RobotApi.zoomSuave`). */
  zoomSuaveRef?: MutableRefObject<number>;
}

/** Lee la preferencia del sistema una sola vez (arranque). Sin matchMedia: false. */
function leerReducirDelSistema(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function RobotModel({ onReady, reducirInicial, zoomSuaveRef }: RobotModelProps) {
  const { scene: original, animations } = useGLTF(ROBOT_GLB_URL, DRACO_PATH, false);
  const rigRef = useRef<RobotRig | null>(null);
  const empujeRef = useRef(1);
  const llamaRef = useRef<LlamaPropulsor | null>(null);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);
  const zoomSuaveRefLocal = useRef(zoomSuaveRef);
  useEffect(() => {
    zoomSuaveRefLocal.current = zoomSuaveRef;
  }, [zoomSuaveRef]);
  // Solo cuenta el valor del arranque: los cambios posteriores los despacha el bridge.
  const reducirInicialRef = useRef(reducirInicial);

  // Instancia propia: el mixer y los retoques no tocan el objeto cacheado por useGLTF.
  const escena = useMemo(() => {
    const copia = cloneSkinned(original);
    // three calcula una sola vez la esfera envolvente de cada SkinnedMesh con la pose de ese
    // instante: la tablet guardada (hueso a escala 0) queda con radio 0 y se descarta para siempre.
    // El robot ocupa el encuadre entero: no se gana nada recortándolo por frustum.
    copia.traverse((o) => {
      if ((o as Mesh).isMesh) o.frustumCulled = false;
    });
    return copia;
  }, [original]);

  const { cara, preparados } = useMemo(() => {
    const malla = encontrarCara(escena);
    return { cara: malla, preparados: prepararClips(animations, contrato, nombresMorphDeMalla(malla)) };
  }, [animations, escena]);

  // La interfaz vertical de la tablet (morph `UI_Vertical`) no es imprescindible: si el GLB no la
  // trae como dice el contrato se avisa en consola y la tablet sigue funcionando.
  useEffect(() => {
    const problemas = validarUiVertical(escena, preparados.clips, contrato);
    if (problemas.length > 0) console.warn('[RobotModel] Interfaz vertical de la tablet:', problemas);
  }, [escena, preparados]);

  useEffect(() => {
    const cabeza = escena.getObjectByName('cabeza');
    const propulsores = contrato.propulsores.map((n) => escena.getObjectByName(n));
    if (!cabeza || propulsores.some((p) => !p)) {
      throw new Error('Faltan los huesos cabeza o propulsores en el GLB');
    }
    const reducir = reducirInicialRef.current ?? leerReducirDelSistema();
    const antena = escena.getObjectByName('antena');
    const cuerpo = escena.getObjectByName('cuerpo');
    const raiz = escena.getObjectByName('raiz');
    const secundarios = antena && cuerpo && raiz ? { antena, cuerpo, raiz } : undefined;
    const rig = createRobotRig({ escena, preparados, cara, cabeza, propulsores: propulsores as Object3D[], reducir, secundarios });
    // Reposo: la tablet empieza en la mano izquierda (el rig despacha LISTO al ver esta base activa).
    rig.ctrl.playBase('Tablet_Sostener', 0);
    rigRef.current = rig;
    onReadyRef.current?.({
      ctrl: rig.ctrl,
      scene: escena,
      snapshot: () => rig.ctrl.snapshot(),
      empuje: () => empujeRef.current,
      face: rig.face,
      gaze: rig.gaze,
      emotion: rig.emotion,
      movement: rig.movement,
      machine: rig.machine,
      setVuelo: rig.setVuelo,
      setVertical: rig.setVertical,
      setAsomar: rig.setAsomar,
      dispatch: rig.dispatch,
      estado: () => rig.machine.state,
      zoom: () => zoomObjetivo(rig.machine.state),
      zoomSuave: () => zoomSuaveRefLocal.current?.current ?? zoomObjetivo(rig.machine.state),
    });
    return () => {
      rigRef.current = null;
      onReadyRef.current?.(null);
      rig.dispose();
    };
  }, [escena, preparados, cara]);

  // Llama de los propulsores: copias de los materiales RB_Energia* con el shader parcheado.
  useEffect(() => {
    const llama = crearLlamaPropulsor(escena);
    llamaRef.current = llama;
    return () => {
      llamaRef.current = null;
      llama.dispose();
    };
  }, [escena]);

  useFrame(({ clock }, delta) => {
    const rig = rigRef.current;
    if (rig) empujeRef.current = rig.step(Math.min(delta, 0.1));
    llamaRef.current?.actualizar(clock.elapsedTime, empujeRef.current, rig?.machine.state.reducir ?? false);
  }, -1);

  return <primitive object={escena} />;
}
