import { IDLE_MAX_S, IDLE_MIN_S, Idle, MIRAR_TABLET_S } from '@/lib/robot/idle';
import type { RobotEstado } from '@/lib/robot/robotMachine';

function secuencia(valores: number[]) {
  let i = 0;
  return () => valores[i++ % valores.length];
}

function crear(rng: () => number = secuencia([0.5, 0.1, 0.9, 0.4, 0.7])) {
  const log: string[] = [];
  const ctrl = {
    hold: (n: string) => void log.push(`hold:${n}`),
    release: (n: string) => void log.push(`release:${n}`),
    playFace: (n: string) => void log.push(`playFace:${n}`),
  };
  const gaze = {
    setReposo: () => void log.push('reposo'),
    clearReposo: () => void log.push('clearReposo'),
  };
  const idle = new Idle({ ctrl, gaze, rng });
  const correr = (seg: number, estado: RobotEstado = 'IDLE', reducido = false) => {
    for (let t = 0; t < seg - 1e-9; t += 0.1) idle.tick(0.1, estado, reducido);
  };
  return { idle, log, correr };
}

const iniciales = (log: string[]) => log.filter((l) => l === 'reposo' || l === 'hold:Gesto_Curioso' || l === 'playFace:Guino');

describe('Idle', () => {
  it('no hace nada antes del mínimo y lo hace dentro de la ventana 8-15 s', () => {
    const { log, correr } = crear(() => 0.5);
    correr(IDLE_MIN_S - 0.5);
    expect(log).toHaveLength(0);
    correr(IDLE_MAX_S - IDLE_MIN_S + 1);
    expect(iniciales(log).length).toBeGreaterThanOrEqual(1);
  });

  it('nunca repite la misma micro-acción dos veces seguidas', () => {
    const { log, correr } = crear(Math.random);
    correr(IDLE_MAX_S * 60);
    const acciones = iniciales(log);
    expect(acciones.length).toBeGreaterThan(10);
    for (let i = 1; i < acciones.length; i++) expect(acciones[i]).not.toBe(acciones[i - 1]);
  });

  it('mirar la tablet usa la mirada de reposo y la suelta al terminar', () => {
    const { log, correr } = crear(() => 0); // rng 0 -> primera candidata: mirarTablet
    correr(IDLE_MIN_S + 0.2);
    expect(log).toContain('reposo');
    correr(MIRAR_TABLET_S + 0.3);
    expect(log).toContain('clearReposo');
  });

  it('en OBSERVING no mira la tablet (la mirada es del cursor)', () => {
    const { log, correr } = crear(Math.random);
    correr(IDLE_MAX_S * 40, 'OBSERVING');
    expect(log).not.toContain('reposo');
  });

  it('se pausa fuera del reposo y no avanza la cuenta atrás', () => {
    const { log, correr } = crear(() => 0.5);
    correr(IDLE_MAX_S * 10, 'SPEAKING');
    correr(IDLE_MAX_S * 10, 'IDLE', true);
    expect(log).toHaveLength(0);
    correr(IDLE_MIN_S - 0.5);
    expect(log).toHaveLength(0);
  });

  it('interrumpe la micro-acción en curso al salir del reposo', () => {
    const { log, correr, idle } = crear(() => 0); // mirarTablet
    correr(IDLE_MIN_S + 0.2);
    expect(idle.enCurso).toBe('mirarTablet');
    correr(0.1, 'THINKING');
    expect(idle.enCurso).toBeNull();
    expect(log).toContain('clearReposo');
  });
});
