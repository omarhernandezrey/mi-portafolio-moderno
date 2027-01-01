/**
 * Ensambla todos los controladores del robot sobre una escena ya cargada y los
 * conecta al bucle por fotograma. Sin React: lo usa `RobotModel` y los tests.
 *
 * Orden en cada fotograma (ver frameLoop): máquina -> idle -> movimiento ->
 * emoción -> mirada -> cara (onMorphs) -> mixer -> cabeza, secundario y empuje (onRetoques).
 */
import { Quaternion, type Object3D } from 'three';
import { AnimationController } from './animationController';
import { inclinarEnMundo } from './asomar';
import type { ClipsPreparados } from './clipPrep';
import { contrato, type Contrato } from './contract';
import { createRobotDirector } from './robotDirector';
import { EmotionController } from './emotionController';
import { FaceController, type CaraMalla } from './faceController';
import { createFrameLoop } from './frameLoop';
import { GazeController } from './gazeController';
import { Idle } from './idle';
import { clamp, type Rng } from './mathUtil';
import { MovementController } from './movementController';
import { Secundario, type HuesosSecundario } from './secundario';
import { RobotMachine, type RobotEvent } from './robotMachine';

export interface RigOptions {
  escena: Object3D;
  preparados: Pick<ClipsPreparados, 'clips' | 'morphsDeClip'>;
  cara: CaraMalla;
  cabeza: Object3D;
  /** En el orden del contrato: el primero es el canal de empuje. */
  propulsores: readonly Object3D[];
  /** Huesos de la inercia secundaria (`antena`, `cuerpo`, `raiz`). Sin ellos no hay secundario. */
  secundarios?: HuesosSecundario;
  rng?: Rng;
  contrato?: Contrato;
  /** Movimiento reducido desde el arranque: la base nace en Tablet_Sostener. */
  reducir?: boolean;
}

export interface RobotRig {
  ctrl: AnimationController;
  face: FaceController;
  gaze: GazeController;
  emotion: EmotionController;
  movement: MovementController;
  machine: RobotMachine;
  idle: Idle;
  /** Inercia secundaria (antena, cuerpo, raíz); `null` si no se pasaron los huesos. */
  secundario: Secundario | null;
  /** Velocidad de vuelo en px/s (+x derecha, +y abajo): la aceleración se deriva dentro. */
  setVuelo(vx: number, vy: number): void;
  /** Orientación de la tablet al presentarla: vertical (retrato) en teléfonos y tablets en vertical. */
  setVertical(vertical: boolean): void;
  /**
   * Inclinación (rad) de la cabeza hacia la cámara sobre +X de mundo, para que los ojos asomen sobre la tablet con el
   * chat abierto (falla 4). La fija `Encuadre` en cada fotograma; 0 o un valor no finito la quitan.
   */
  setAsomar(rad: number): void;
  /** Avanza un fotograma y devuelve el empuje final (clip x emoción). */
  step(dt: number): number;
  dispatch(ev: RobotEvent): void;
  dispose(): void;
}

export function createRobotRig(opts: RigOptions): RobotRig {
  const { escena, preparados, cara, cabeza, propulsores } = opts;
  const rng = opts.rng ?? Math.random;
  const ctrl = new AnimationController(escena, preparados, opts.contrato ?? contrato);
  const machine = new RobotMachine();
  const face = new FaceController({ ctrl, cara, morphsDeClip: preparados.morphsDeClip, rng });
  const gaze = new GazeController(undefined, { rng, onSacada: () => face.parpadear() });
  const emotion = new EmotionController(ctrl, face);
  const movement = new MovementController({ ctrl, onBrusco: () => {
      // Solo se arma el enfriamiento local si la máquina aceptó la sorpresa.
      const previo = machine.state.entrada;
      machine.dispatch({ tipo: 'SCROLL_BRUSCO' });
      return machine.state.estado === 'SURPRISED' && machine.state.entrada !== previo;
    } });
  const idle = new Idle({ ctrl, gaze, rng });
  const director = createRobotDirector({ ctrl, emotion, gaze, movement, idle });
  const desuscribir = machine.subscribe((previo, actual) => director.alCambiar(previo, actual));

  // Reducir inicial: RobotModel deja la base en Tablet_Sostener y el primer fotograma despacha LISTO.
  if (opts.reducir) machine.dispatch({ tipo: 'REDUCIR_MOVIMIENTO', activo: true });

  const secundario = opts.secundarios ? new Secundario(opts.secundarios, () => gaze.velocidadAngular()) : null;
  let cursorPrevio = false;
  let asomar = 0;
  const padreMundo = new Quaternion();
  const loop = createFrameLoop({
    controller: ctrl,
    cabeza,
    propulsores,
    retocados: opts.secundarios
      ? { cuaterniones: [opts.secundarios.antena, opts.secundarios.cuerpo], escalas: [opts.secundarios.raiz] }
      : undefined,
    onMorphs: (dt) => {
      // Tablet_Sostener activo (tablet en la mano) = robot listo.
      if (machine.state.estado === 'INITIALIZING' && ctrl.baseActiva === 'Tablet_Sostener') {
        machine.dispatch({ tipo: 'LISTO' });
      }
      machine.tick(dt);
      idle.tick(dt, machine.state.estado, machine.state.reducir);
      movement.tick(dt);
      emotion.tick(dt);
      gaze.setReducido(machine.state.reducir);
      face.setReducido(machine.state.reducir);
      gaze.tick(dt);
      const cursor = gaze.cursorActivo();
      if (cursor !== cursorPrevio) {
        cursorPrevio = cursor;
        machine.dispatch({ tipo: cursor ? 'CURSOR_ACTIVO' : 'CURSOR_INACTIVO' });
      }
      face.apply(dt, gaze.eyeWeights());
    },
    onRetoques: (dt, empuje) => {
      gaze.applyHead(cabeza);
      if (secundario) {
        // Con el chat abierto o movimiento reducido el secundario y la respiración van a 0 (tablet quieta).
        secundario.tick(dt, !machine.state.chatAbierto && !machine.state.reducir);
        secundario.aplicar();
      }
      // Después del secundario: el giro se mide con el cuaternión de mundo final del padre de la cabeza.
      if (asomar !== 0 && cabeza.parent) inclinarEnMundo(cabeza.quaternion, cabeza.parent.getWorldQuaternion(padreMundo), asomar);
      // Con el chat abierto el empuje queda fijo en 1: el cuerpo no se mueve mientras se lee.
      const k = machine.state.chatAbierto ? 1 : emotion.empuje();
      for (const p of propulsores) p.scale.multiplyScalar(k);
      return empuje * k;
    },
  });

  return {
    ctrl,
    face,
    gaze,
    emotion,
    movement,
    machine,
    idle,
    secundario,
    setVuelo: (vx, vy) => secundario?.setVuelo(vx, vy),
    setVertical: (v) => director.setVertical(v),
    setAsomar: (rad) => {
      asomar = Number.isFinite(rad) ? clamp(rad, -Math.PI / 2, Math.PI / 2) : 0;
    },
    step: (dt) => loop.step(Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0),
    dispatch: (ev) => machine.dispatch(ev),
    dispose: () => {
      desuscribir();
      ctrl.dispose();
    },
  };
}
