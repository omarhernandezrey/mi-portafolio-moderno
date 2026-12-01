import { EmotionController } from '@/lib/robot/emotionController';

function crear() {
  const log: string[] = [];
  const ctrl = {
    fire: (n: string) => void log.push(`fire:${n}`),
    hold: (n: string) => void log.push(`hold:${n}`),
    release: (n: string) => void log.push(`release:${n}`),
    playFace: (n: string) => void log.push(`playFace:${n}`),
  };
  const face = { setEmocion: (id: string) => void log.push(`cara:${id}`) };
  return { log, emo: new EmotionController(ctrl, face) };
}

describe('EmotionController', () => {
  it('pensamiento lanza su gesto de cuerpo por defecto', () => {
    const { log, emo } = crear();
    emo.express('pensamiento');
    expect(log).toContain('cara:pensamiento');
    expect(log).toContain('hold:Gesto_Pensar');
  });

  it('con solo cara activo (chat abierto o reducir) no mueve el cuerpo', () => {
    const { log, emo } = crear();
    emo.setSoloCara(true);
    for (const id of ['pensamiento', 'felicidad', 'sorpresa', 'curiosidad', 'coqueteria'] as const) emo.express(id);
    expect(log.some((l) => l.startsWith('fire:') || l.startsWith('hold:'))).toBe(false);
    expect(log).toContain('cara:pensamiento');
  });

  it('activar solo cara suelta el gesto mantenido en curso', () => {
    const { log, emo } = crear();
    emo.express('pensamiento');
    expect(log).toContain('hold:Gesto_Pensar');
    log.length = 0;
    emo.setSoloCara(true);
    expect(log).toContain('release:Gesto_Pensar');
  });
});
