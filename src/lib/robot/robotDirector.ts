/**
 * Director: traduce cada transición de la máquina a llamadas sobre el
 * controlador de animación y el de emociones. Sin React ni tiempo propio.
 *
 * | Estado             | Acciones al entrar                                                        |
 * |--------------------|---------------------------------------------------------------------------|
 * | INITIALIZING       | nada (RobotModel arranca en Tablet_Sostener: tablet en la mano izquierda)  |
 * | IDLE               | emoción neutra                                                            |
 * | OBSERVING          | emoción neutra (la mirada de cursor ya está activa)                       |
 * | CURIOUS            | emoción curiosidad                                                        |
 * | SURPRISED          | emoción sorpresa                                                          |
 * | HAPPY              | emoción felicidad                                                         |
 * | GREETING / GOODBYE | emoción felicidad + playFace('Guino') (la base no cambia)                 |
 * | THINKING           | emoción pensamiento                                                       |
 * | LISTENING          | hold Gesto_Escuchar (no con chat abierto) + curiosidad solo en la cara    |
 * | SPEAKING           | hold Gesto_Hablar (no con chat abierto) + playFace('Hablar_Boca') + neutra |
 * | PLAYFUL            | emoción coqueteria                                                        |
 * | SLEEPY             | emoción sueno                                                             |
 * | SAD                | emoción tristeza con intensidad 0.5                                       |
 * | PRESENTING_TABLET  | según `secuencia.fase` (ver abajo) + cara neutra                          |
 * | INTERACTING        | cara neutra; si la tablet no estaba presentada, la presenta               |
 *
 * PRESENTING_TABLET por fase (cada fase es una entrada nueva):
 *   presentar -> playBase('Tablet_Presentar') (encadena Tablet_Conversar)
 *   zoom, ocultar, alejar -> nada (solo cámara y UI)
 *   retirar   -> playBase('Tablet_Retirar') (encadena Tablet_Sostener, el reposo)
 * Sin secuencia (entrada manual del lab) se presenta con Tablet_Presentar.
 * En reposo el robot sostiene la tablet con una mano y de vez en cuando la toca (Tablet_Sostener).
 * `tabletPresentada` (a dos manos) es true desde `presentar` hasta `retirar`. Cancelar en
 * SURPRISED/HAPPY no toca la tablet (sigue en una mano).
 * Tablet vertical (teléfonos y tablets en retrato): `setVertical(true)` hace que `presentar` use
 * Tablet_Presentar_Vertical (encadena Tablet_Conversar_Vertical) y `retirar` Tablet_Retirar_Vertical,
 * según la orientación con la que se presentó. Si la orientación cambia con la tablet presentada,
 * se vuelve a presentar con la clip de la nueva orientación (fundido de Tablet_*, sin esperar a
 * retirar); con reducir se corta a la conversación de la nueva orientación.
 * Con secuencia en curso o chat abierto (y con reducir) la mirada no sigue al cursor
 * (mira al frente) y el scroll no mueve al robot; al volver al reposo se restauran.
 *
 * Quietud en el chat: con `chatAbierto` LISTENING y SPEAKING no mantienen gestos de cuerpo (y
 * abrir el chat suelta los que hubiera); solo se anima la cara (Hablar_Boca y parpadeo).
 * Al salir: LISTENING suelta Gesto_Escuchar; SPEAKING suelta Gesto_Hablar y para Hablar_Boca.
 * Movimiento reducido: sin fases; el chat abierto corta a Tablet_Conversar y cerrar corta a
 * Tablet_Sostener, sin gestos, sin movimiento por scroll ni mirada; la cara sigue funcionando.
 */
import type { AnimationController } from './animationController';
import type { EmotionController } from './emotionController';
import type { GazeController } from './gazeController';
import type { Idle } from './idle';
import type { MovementController } from './movementController';
import { enSecuencia, type MachineState, type RobotEstado } from './robotMachine';

export type DirectorCtrl = Pick<AnimationController, 'playBase' | 'hold' | 'release' | 'releaseDisparos' | 'playFace' | 'stopFace' | 'baseActiva'>;

export interface DirectorDeps {
  ctrl: DirectorCtrl;
  emotion: Pick<EmotionController, 'express' | 'clear' | 'setSoloCara'>;
  gaze: Pick<GazeController, 'setEnabled'>;
  movement?: Pick<MovementController, 'setEnabled'>;
  idle?: Pick<Idle, 'interrumpir'>;
}

export interface RobotDirector {
  /** Orientación de la tablet al presentarla (retrato en móvil vertical). Reorienta si ya está presentada. */
  setVertical(vertical: boolean): void;
  alCambiar(previo: MachineState, actual: MachineState): void;
}

const REPOSO: ReadonlySet<RobotEstado> = new Set(['IDLE', 'OBSERVING']);

export function createRobotDirector(deps: DirectorDeps): RobotDirector {
  const { ctrl, emotion, gaze, movement, idle } = deps;
  let tabletPresentada = false;
  /** Mirada y movimiento por scroll bloqueados (secuencia, chat abierto o reducir). */
  let controlesBloqueados = false;
  /** Emociones solo en la cara (reducir o chat abierto): sin gestos de cuerpo. */
  let soloCara = false;

  /** Orientación pedida para la próxima presentación y la de la tablet ya presentada. */
  let vertical = false;
  let verticalPresentada = false;

  const clips = (v: boolean) =>
    v
      ? ({ presentar: 'Tablet_Presentar_Vertical', conversar: 'Tablet_Conversar_Vertical', retirar: 'Tablet_Retirar_Vertical' } as const)
      : ({ presentar: 'Tablet_Presentar', conversar: 'Tablet_Conversar', retirar: 'Tablet_Retirar' } as const);

  const BASES_PRESENTADA: ReadonlySet<string> = new Set(['Tablet_Presentar', 'Tablet_Conversar', 'Tablet_Presentar_Vertical', 'Tablet_Conversar_Vertical']);
  const estaPresentada = () => tabletPresentada || (ctrl.baseActiva !== null && BASES_PRESENTADA.has(ctrl.baseActiva));

  /** Fundido (s) con el que el robot se vuelve a encender al presentar la tablet. */
  const FUNDIDO_ENCENDER_S = 0.4;

  const presentar = () => {
    // `Propulsion_Fin` deja el robot apagado y ~9 cm más abajo hasta el próximo despegue. Con la tablet
    // presentada flota: el encuadre de cámara (RobotScene) cuenta con esa altura para que quepa el marco.
    ctrl.release('Propulsion_Fin', FUNDIDO_ENCENDER_S);
    ctrl.playBase(clips(vertical).presentar);
    verticalPresentada = vertical;
    tabletPresentada = true;
  };

  const retirar = () => {
    ctrl.playBase(clips(verticalPresentada).retirar);
    tabletPresentada = false;
  };

  function sincronizarControles(m: MachineState): void {
    // Con el chat abierto el cuerpo queda quieto: se sueltan los gestos de conversación en curso.
    if (m.chatAbierto) soltarGestosPropios();
    // Las emociones (p. ej. «pensar» al recibir un mensaje) siguen en la cara, no en el cuerpo.
    const cara = m.reducir || m.chatAbierto;
    if (cara !== soloCara) {
      soloCara = cara;
      emotion.setSoloCara(cara);
    }
    const bloquear = m.reducir || m.secuencia !== null || m.chatAbierto;
    if (bloquear === controlesBloqueados) return;
    controlesBloqueados = bloquear;
    gaze.setEnabled(!bloquear);
    movement?.setEnabled(!bloquear);
  }

  function soltarGestosPropios(): void {
    ctrl.release('Gesto_Escuchar');
    ctrl.release('Gesto_Hablar');
  }

  /** Fundido corto (s) con el que se retiran los disparos en vuelo al activar reducir. */
  const FUNDIDO_REDUCIR_S = 0.2;
  function pararDisparos(): void {
    ctrl.releaseDisparos(FUNDIDO_REDUCIR_S);
  }

  /** Corte directo a una base (sin fundido) si no es ya la activa. */
  function cortarA(base: string): void {
    if (ctrl.baseActiva !== base) ctrl.playBase(base, 0);
  }

  function aplicarReduccion(actual: MachineState): void {
    if (!actual.reducir) return;
    idle?.interrumpir();
    soltarGestosPropios();
    pararDisparos();
    emotion.clear();
    tabletPresentada = actual.chatAbierto;
    if (actual.chatAbierto) verticalPresentada = vertical;
    cortarA(actual.chatAbierto ? clips(vertical).conversar : 'Tablet_Sostener');
  }

  function salir(previo: RobotEstado, siguiente: RobotEstado, reducido: boolean): void {
    if (previo === 'LISTENING' && siguiente !== 'LISTENING') ctrl.release('Gesto_Escuchar');
    if (previo === 'SPEAKING' && siguiente !== 'SPEAKING') {
      ctrl.release('Gesto_Hablar');
      ctrl.stopFace('Hablar_Boca');
    }
    // Respaldo: se sale de la interacción con la tablet presentada sin haber pasado por retirar.
    if (enSecuencia(previo) && !enSecuencia(siguiente) && estaPresentada()) {
      tabletPresentada = false;
      if (reducido) cortarA('Tablet_Sostener');
      else retirar();
    }
  }

  /** PRESENTING_TABLET: la acción depende de la fase de la secuencia. */
  function entrarPresentando(actual: MachineState): void {
    if (actual.reducir) return;
    switch (actual.secuencia?.fase) {
      case 'presentar':
        presentar();
        return;
      case 'retirar':
        retirar();
        return;
      case undefined:
        if (!estaPresentada()) presentar();
        return;
      default: // zoom, ocultar, alejar: solo cámara y UI
        return;
    }
  }

  function entrar(estado: RobotEstado, actual: MachineState): void {
    const reducido = actual.reducir;
    switch (estado) {
      case 'IDLE':
      case 'OBSERVING':
        return emotion.express('neutra');
      case 'CURIOUS':
        return emotion.express('curiosidad');
      case 'SURPRISED':
        return emotion.express('sorpresa');
      case 'HAPPY':
        return emotion.express('felicidad');
      case 'GREETING':
      case 'GOODBYE':
        emotion.express('felicidad');
        return ctrl.playFace('Guino');
      case 'THINKING':
        return emotion.express('pensamiento');
      case 'LISTENING':
        if (!reducido && !actual.chatAbierto) ctrl.hold('Gesto_Escuchar');
        return emotion.express('curiosidad', { soloCara: true });
      case 'SPEAKING':
        if (!reducido && !actual.chatAbierto) ctrl.hold('Gesto_Hablar');
        ctrl.playFace('Hablar_Boca');
        return emotion.express('neutra');
      case 'PLAYFUL':
        return emotion.express('coqueteria');
      case 'SLEEPY':
        return emotion.express('sueno');
      case 'SAD':
        return emotion.express('tristeza', { intensidad: 0.5 });
      case 'PRESENTING_TABLET':
        entrarPresentando(actual);
        return emotion.express('neutra');
      case 'INTERACTING':
        if (!estaPresentada()) {
          if (reducido) {
            cortarA(clips(vertical).conversar);
            verticalPresentada = vertical;
            tabletPresentada = true;
          } else presentar();
        }
        return emotion.express('neutra');
      case 'INITIALIZING':
        return;
    }
  }

  let ultimo: MachineState | null = null;

  return {
    setVertical(v) {
      if (v === vertical) return;
      vertical = v;
      // Con la tablet guardada (o retirándose) solo se recuerda: la próxima presentación ya sale bien.
      if (!tabletPresentada || verticalPresentada === v) return;
      // Cierre en curso (zoom, ocultar, alejar): la tablet sale con la orientación en que está; retirar la usará.
      if (ultimo?.secuencia?.sentido === 'cierre') return;
      verticalPresentada = v;
      if (ultimo?.reducir) cortarA(clips(v).conversar);
      else ctrl.playBase(clips(v).presentar);
    },
    alCambiar(previo, actual) {
      ultimo = actual;
      sincronizarControles(actual);
      if (actual.reducir !== previo.reducir) aplicarReduccion(actual);
      if (actual.entrada === previo.entrada) return;
      if (!REPOSO.has(actual.estado)) idle?.interrumpir();
      salir(previo.estado, actual.estado, actual.reducir);
      entrar(actual.estado, actual);
    },
  };
}
