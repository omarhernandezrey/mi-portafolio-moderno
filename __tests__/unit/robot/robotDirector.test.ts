import { createRobotDirector } from '@/lib/robot/robotDirector';
import { DURACION_FASE as F, LIMITE_CONVERSACION_S, RobotMachine, type RobotEvent } from '@/lib/robot/robotMachine';

function crear() {
  const log: string[] = [];
  let base: string | null = 'Tablet_Sostener';
  const ctrl = {
    get baseActiva() {
      return base;
    },
    playBase: (n: string) => {
      base = n;
      log.push(`playBase:${n}`);
    },
    hold: (n: string) => void log.push(`hold:${n}`),
    release: (n: string) => void log.push(`release:${n}`),
    releaseDisparos: (f?: number) => void log.push(`releaseDisparos:${f}`),
    playFace: (n: string) => void log.push(`playFace:${n}`),
    stopFace: (n: string) => void log.push(`stopFace:${n}`),
  };
  const emotion = {
    express: (id: string, o?: { intensidad?: number; soloCara?: boolean }) =>
      void log.push(`express:${id}${o?.intensidad !== undefined ? `@${o.intensidad}` : ''}${o?.soloCara ? '/cara' : ''}`),
    clear: () => void log.push('clear'),
    setSoloCara: (v: boolean) => void log.push(`soloCara:${v}`),
  };
  const gaze = { setEnabled: (v: boolean) => void log.push(`gaze:${v}`) };
  const movement = { setEnabled: (v: boolean) => void log.push(`mov:${v}`) };
  const idle = { interrumpir: () => void log.push('idle.interrumpir') };
  const director = createRobotDirector({ ctrl, emotion, gaze, movement, idle });
  const m = new RobotMachine();
  m.subscribe((p, a) => director.alCambiar(p, a));
  m.dispatch({ tipo: 'LISTO' });
  log.length = 0;
  const ir = (...evs: RobotEvent[]) => evs.forEach((e) => m.dispatch(e));
  const tick = (dt: number) => m.tick(dt);
  return { m, log, ir, tick, director };
}

describe('robotDirector', () => {
  it('cada estado de emoción llama a su emoción', () => {
    const casos: [RobotEvent, string][] = [
      [{ tipo: 'EMOCION', estado: 'HAPPY' }, 'express:felicidad'],
      [{ tipo: 'EMOCION', estado: 'SURPRISED' }, 'express:sorpresa'],
      [{ tipo: 'EMOCION', estado: 'SAD' }, 'express:tristeza@0.5'],
      [{ tipo: 'EMOCION', estado: 'SLEEPY' }, 'express:sueno'],
      [{ tipo: 'EMOCION', estado: 'PLAYFUL' }, 'express:coqueteria'],
      [{ tipo: 'CONVERSACION', fase: 'pensar' }, 'express:pensamiento'],
    ];
    for (const [ev, esperado] of casos) {
      const { log, ir } = crear();
      ir(ev);
      expect(log).toContain(esperado);
    }
  });

  it('GREETING guiña además de sonreír', () => {
    const { log, ir } = crear();
    ir({ tipo: 'EMOCION', estado: 'GREETING' });
    expect(log).toEqual(expect.arrayContaining(['express:felicidad', 'playFace:Guino']));
  });

  it('LISTENING mantiene Gesto_Escuchar y lo suelta al salir', () => {
    const { log, ir } = crear();
    ir({ tipo: 'CONVERSACION', fase: 'escuchar' });
    expect(log).toEqual(expect.arrayContaining(['hold:Gesto_Escuchar', 'express:curiosidad/cara']));
    log.length = 0;
    ir({ tipo: 'CONVERSACION', fase: 'fin' });
    expect(log).toContain('release:Gesto_Escuchar');
  });

  it('con el chat abierto LISTENING y SPEAKING no mantienen gestos de cuerpo, solo la cara', () => {
    const { log, ir, tick } = crear();
    ir({ tipo: 'CLIC' });
    tick(10);
    log.length = 0;
    ir({ tipo: 'CONVERSACION', fase: 'escuchar' });
    expect(log).toContain('express:curiosidad/cara');
    expect(log).not.toContain('hold:Gesto_Escuchar');
    ir({ tipo: 'CONVERSACION', fase: 'hablar' });
    expect(log).toEqual(expect.arrayContaining(['playFace:Hablar_Boca', 'express:neutra']));
    expect(log).not.toContain('hold:Gesto_Hablar');
  });

  it('con el chat abierto las emociones van solo a la cara y se liberan al cerrarlo', () => {
    const { log, ir, tick } = crear();
    ir({ tipo: 'CLIC' });
    tick(10);
    expect(log.filter((l) => l === 'soloCara:true')).toHaveLength(1);
    log.length = 0;
    ir({ tipo: 'INTERACCION', fase: 'fin' });
    tick(10);
    expect(log).toContain('soloCara:false');
  });

  it('SPEAKING mantiene Gesto_Hablar y Hablar_Boca, y los para al salir', () => {
    const { log, ir } = crear();
    ir({ tipo: 'CONVERSACION', fase: 'hablar' });
    expect(log).toEqual(expect.arrayContaining(['hold:Gesto_Hablar', 'playFace:Hablar_Boca', 'express:neutra']));
    log.length = 0;
    ir({ tipo: 'CONVERSACION', fase: 'fin' });
    expect(log).toEqual(expect.arrayContaining(['release:Gesto_Hablar', 'stopFace:Hablar_Boca', 'express:neutra']));
  });

  it('presentar la tablet y retirarla al terminar', () => {
    const { log, ir } = crear();
    ir({ tipo: 'INTERACCION', fase: 'presentar' });
    expect(log).toContain('playBase:Tablet_Presentar');
    log.length = 0;
    ir({ tipo: 'INTERACCION', fase: 'fin' });
    expect(log).toContain('playBase:Tablet_Retirar');
  });

  it('presentar retira Propulsion_Fin: el robot vuelve a flotar y la tablet queda donde la encuadra la cámara', () => {
    for (const vertical of [false, true]) {
      const { log, ir, director } = crear();
      director.setVertical(vertical);
      ir({ tipo: 'INTERACCION', fase: 'presentar' });
      expect(log).toContain('release:Propulsion_Fin');
    }
  });

  it('saliendo de INTERACTING manual retira la tablet a una mano y no la guarda', () => {
    const { log, ir, tick } = crear();
    ir({ tipo: 'INTERACCION', fase: 'interactuar' }, { tipo: 'INTERACCION', fase: 'fin' });
    tick(F.ocultar + F.alejar + 0.01);
    expect(log).toContain('playBase:Tablet_Retirar');
    log.length = 0;
    tick(F.retirar + 0.01);
    expect(log.filter((l) => l.startsWith('playBase'))).toEqual([]);
  });

  it('INTERACTING presenta la tablet solo si no estaba presentada', () => {
    const solo = crear();
    solo.ir({ tipo: 'INTERACCION', fase: 'interactuar' });
    expect(solo.log.filter((l) => l === 'playBase:Tablet_Presentar')).toHaveLength(1);
    const seguido = crear();
    seguido.ir({ tipo: 'INTERACCION', fase: 'presentar' });
    seguido.log.length = 0;
    seguido.ir({ tipo: 'INTERACCION', fase: 'interactuar' });
    expect(seguido.log).not.toContain('playBase:Tablet_Presentar');
  });

  it('no retira una tablet que no se presentó', () => {
    const { log, ir } = crear();
    ir({ tipo: 'CONVERSACION', fase: 'hablar' }, { tipo: 'CONVERSACION', fase: 'fin' });
    expect(log).not.toContain('playBase:Tablet_Retirar');
  });

  it('interrumpe el idle al salir del reposo, no al volver', () => {
    const { log, ir } = crear();
    ir({ tipo: 'EMOCION', estado: 'HAPPY' });
    expect(log).toContain('idle.interrumpir');
    log.length = 0;
    ir({ tipo: 'CURSOR_ACTIVO' }); // HAPPY se mantiene
    ir({ tipo: 'CURSOR_INACTIVO' });
    expect(log).not.toContain('idle.interrumpir');
  });

  it('reducir movimiento: solo cara, sin mirada ni scroll', () => {
    const { log, ir, m } = crear();
    ir({ tipo: 'CONVERSACION', fase: 'hablar' });
    log.length = 0;
    ir({ tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    expect(log).toEqual(
      expect.arrayContaining([
        'soloCara:true',
        'gaze:false',
        'mov:false',
        'idle.interrumpir',
        'release:Gesto_Escuchar',
        'release:Gesto_Hablar',
        'clear',
      ]),
    );
    log.length = 0;
    ir({ tipo: 'CONVERSACION', fase: 'escuchar' });
    expect(log).not.toContain('hold:Gesto_Escuchar');
    expect(log).toContain('express:curiosidad/cara');
    expect(m.state.reducir).toBe(true);
    log.length = 0;
    ir({ tipo: 'REDUCIR_MOVIMIENTO', activo: false });
    expect(log).toEqual(expect.arrayContaining(['soloCara:false', 'gaze:true', 'mov:true']));
  });

  it('reducir movimiento retira con fundido corto los disparos en vuelo', () => {
    const { log, ir } = crear();
    ir({ tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    expect(log).toContain('releaseDisparos:0.2');
  });

  it('reducido corta a Tablet_Conversar al abrir y a Tablet_Sostener al cerrar, sin fases intermedias', () => {
    const { log, ir } = crear();
    ir({ tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    log.length = 0;
    ir({ tipo: 'CLIC' });
    expect(log.filter((l) => l.startsWith('playBase'))).toEqual(['playBase:Tablet_Conversar']);
    log.length = 0;
    ir({ tipo: 'INTERACCION', fase: 'fin' });
    expect(log.filter((l) => l.startsWith('playBase'))).toEqual(['playBase:Tablet_Sostener']);
  });

  describe('tablet en vertical', () => {
    const bases = (log: string[]) => log.filter((l) => l.startsWith('playBase'));

    it('presentar en vertical usa Tablet_Presentar_Vertical y retirar su variante', () => {
      const { log, ir, director } = crear();
      director.setVertical(true);
      ir({ tipo: 'INTERACCION', fase: 'presentar' });
      expect(bases(log)).toEqual(['playBase:Tablet_Presentar_Vertical']);
      log.length = 0;
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(bases(log)).toEqual(['playBase:Tablet_Retirar_Vertical']);
    });

    it('sin setVertical todo sigue apaisado', () => {
      const { log, ir } = crear();
      ir({ tipo: 'INTERACCION', fase: 'presentar' });
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(bases(log)).toEqual(['playBase:Tablet_Presentar', 'playBase:Tablet_Retirar']);
    });

    it('retirar usa la orientación con la que se presentó, aunque cambie después sin tablet presentada', () => {
      const { log, ir, director } = crear();
      director.setVertical(true);
      ir({ tipo: 'INTERACCION', fase: 'presentar' });
      log.length = 0;
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(bases(log)).toEqual(['playBase:Tablet_Retirar_Vertical']);
    });

    it('reorientar con la tablet presentada vuelve a presentarla en la nueva orientación', () => {
      const { log, ir, tick, director } = crear();
      ir({ tipo: 'INTERACCION', fase: 'interactuar' });
      log.length = 0;
      director.setVertical(true);
      expect(bases(log)).toEqual(['playBase:Tablet_Presentar_Vertical']);
      log.length = 0;
      director.setVertical(true); // sin cambio: nada
      expect(bases(log)).toEqual([]);
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      tick(F.ocultar + F.alejar + 0.01);
      expect(bases(log)).toEqual(['playBase:Tablet_Retirar_Vertical']);
    });

    it('reorientar de vertical a apaisado con el chat abierto', () => {
      const { log, ir, director } = crear();
      director.setVertical(true);
      ir({ tipo: 'INTERACCION', fase: 'interactuar' });
      log.length = 0;
      director.setVertical(false);
      expect(bases(log)).toEqual(['playBase:Tablet_Presentar']);
    });

    it('girar durante el cierre no relanza Presentar y retirar usa la orientación presentada', () => {
      const { log, ir, tick, director } = crear();
      ir({ tipo: 'INTERACCION', fase: 'interactuar' });
      ir({ tipo: 'INTERACCION', fase: 'fin' }); // cierre: ocultar
      log.length = 0;
      director.setVertical(true);
      expect(bases(log)).toEqual([]);
      tick(F.ocultar + F.alejar + 0.01);
      expect(bases(log)).toEqual(['playBase:Tablet_Retirar']);
    });

    it('con la tablet guardada, reorientar no toca ninguna base', () => {
      const { log, director } = crear();
      director.setVertical(true);
      director.setVertical(false);
      expect(bases(log)).toEqual([]);
    });

    it('reducido: corta a Tablet_Conversar_Vertical al abrir y al reorientar', () => {
      const { log, ir, director } = crear();
      ir({ tipo: 'REDUCIR_MOVIMIENTO', activo: true });
      director.setVertical(true);
      log.length = 0;
      ir({ tipo: 'CLIC' });
      expect(bases(log)).toEqual(['playBase:Tablet_Conversar_Vertical']);
      log.length = 0;
      director.setVertical(false);
      expect(bases(log)).toEqual(['playBase:Tablet_Conversar']);
      log.length = 0;
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(bases(log)).toEqual(['playBase:Tablet_Sostener']);
    });

    it('INTERACTING no vuelve a presentar si ya está en la variante vertical', () => {
      const { log, ir, director } = crear();
      director.setVertical(true);
      ir({ tipo: 'INTERACCION', fase: 'presentar' });
      log.length = 0;
      ir({ tipo: 'INTERACCION', fase: 'interactuar' });
      expect(bases(log)).toEqual([]);
    });
  });

  describe('secuencia de clic', () => {
    const hastaPresentar = F.sorpresa + F.alegria + 0.01;
    const hastaZoom = hastaPresentar + F.presentar;
    const bases = (log: string[]) => log.filter((l) => l.startsWith('playBase'));
    const presentarN = (log: string[]) => log.filter((l) => l === 'playBase:Tablet_Presentar').length;

    it('apertura: la tablet ya está en la mano, Presentar una sola vez y nada en zoom ni chat', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      expect(log).toContain('express:sorpresa');
      expect(bases(log)).toEqual([]);
      tick(F.sorpresa + 0.01);
      expect(log).toContain('express:felicidad');
      tick(F.alegria);
      expect(bases(log)).toEqual(['playBase:Tablet_Presentar']);
      expect(log).not.toContain('playBase:Tablet_Sacar');
      tick(F.presentar);
      tick(F.zoom);
      expect(presentarN(log)).toBe(1);
      expect(log).not.toContain('playBase:Tablet_Retirar');
    });

    it('cierre: Retirar en retirar y nunca Guardar, desde el chat abierto', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      tick(10);
      log.length = 0;
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(bases(log)).toEqual([]); // ocultar
      tick(F.ocultar + 0.01);
      expect(bases(log)).toEqual([]); // alejar
      tick(F.alejar);
      expect(bases(log)).toEqual(['playBase:Tablet_Retirar']);
      tick(F.retirar);
      expect(bases(log)).toEqual(['playBase:Tablet_Retirar']);
      expect(log).not.toContain('playBase:Tablet_Guardar');
    });

    it('cancelar desde presentar la retira a una mano; con SPEAKING suelta el gesto', () => {
      const b = crear();
      b.ir({ tipo: 'CLIC' });
      b.tick(hastaPresentar);
      b.log.length = 0;
      b.ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(bases(b.log)).toEqual(['playBase:Tablet_Retirar']);

      const c = crear();
      c.ir({ tipo: 'CLIC' });
      c.tick(10);
      c.ir({ tipo: 'CONVERSACION', fase: 'hablar' });
      c.log.length = 0;
      c.ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(c.log).toEqual(expect.arrayContaining(['release:Gesto_Hablar', 'stopFace:Hablar_Boca']));
    });

    it('un CLIC durante retirar vuelve a presentar', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      tick(10);
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      tick(F.ocultar + F.alejar + 0.01); // retirar
      log.length = 0;
      ir({ tipo: 'CLIC' });
      expect(bases(log)).toEqual(['playBase:Tablet_Presentar']);
    });

    it('cancelar en SURPRISED o HAPPY no reproduce ninguna base', () => {
      for (const dt of [0.1, F.sorpresa + 0.1]) {
        const { log, ir, tick } = crear();
        ir({ tipo: 'CLIC' });
        tick(dt);
        ir({ tipo: 'INTERACCION', fase: 'fin' });
        expect(bases(log)).toEqual([]);
      }
    });

    it('no retira ni re-presenta entre INTERACTING y la conversación', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      tick(10);
      log.length = 0;
      ir({ tipo: 'CONVERSACION', fase: 'escuchar' }, { tipo: 'CONVERSACION', fase: 'hablar' }, { tipo: 'CONVERSACION', fase: 'fin' });
      expect(bases(log)).toEqual([]);
    });

    it('un dt grande directo al chat presenta la tablet una vez', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      tick(10);
      expect(presentarN(log)).toBe(1);
    });

    it('mirada y scroll se desactivan durante la secuencia y el chat, y se restauran al terminar el cierre', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      expect(log).toEqual(expect.arrayContaining(['gaze:false', 'mov:false']));
      tick(hastaZoom);
      tick(10);
      expect(log.filter((l) => l === 'gaze:false')).toHaveLength(1); // sin repetir
      log.length = 0;
      ir({ tipo: 'INTERACCION', fase: 'fin' });
      expect(log).not.toContain('gaze:true'); // sigue el cierre
      tick(10);
      expect(log).toEqual(expect.arrayContaining(['gaze:true', 'mov:true']));
    });

    it('no restaura la mirada al pasar de la secuencia al chat', () => {
      const { log, ir, tick } = crear();
      ir({ tipo: 'CLIC' });
      log.length = 0;
      tick(10);
      expect(log).not.toContain('gaze:true');
    });
  });

  it('el watchdog suelta los gestos de escuchar y de hablar al expirar', () => {
    const a = crear();
    a.ir({ tipo: 'CONVERSACION', fase: 'escuchar' });
    a.log.length = 0;
    a.tick(LIMITE_CONVERSACION_S.LISTENING + 1);
    expect(a.log).toContain('release:Gesto_Escuchar');

    const b = crear();
    b.ir({ tipo: 'CONVERSACION', fase: 'hablar' });
    b.log.length = 0;
    b.tick(LIMITE_CONVERSACION_S.SPEAKING + 1);
    expect(b.log).toEqual(expect.arrayContaining(['release:Gesto_Hablar', 'stopFace:Hablar_Boca']));
  });

  it('con el chat abierto, el watchdog suelta el gesto pero no retira la tablet', () => {
    const c = crear();
    c.ir({ tipo: 'CLIC' });
    c.tick(10);
    c.ir({ tipo: 'CONVERSACION', fase: 'hablar' });
    c.log.length = 0;
    c.tick(LIMITE_CONVERSACION_S.SPEAKING + 1);
    expect(c.log).toContain('release:Gesto_Hablar');
    expect(c.log).not.toContain('playBase:Tablet_Retirar');
    expect(c.m.state.estado).toBe('INTERACTING');
  });
});
