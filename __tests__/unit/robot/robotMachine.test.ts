import {
  DURACION_ESTADO,
  DURACION_FASE,
  LIMITE_CONVERSACION_S,
  ENFRIAMIENTO_SORPRESA_S,
  RobotMachine,
  avanzar,
  estadoInicial,
  transicion,
  esFaseCierre,
  zoomObjetivo,
  type MachineState,
  type RobotEvent,
} from '@/lib/robot/robotMachine';

const aplicar = (s: MachineState, ...evs: RobotEvent[]) => evs.reduce(transicion, s);
const listo = () => aplicar(estadoInicial(), { tipo: 'LISTO' });

describe('robotMachine: transiciones', () => {
  it('INITIALIZING -> IDLE con LISTO y no hace nada antes', () => {
    const s0 = estadoInicial();
    expect(s0.estado).toBe('INITIALIZING');
    expect(aplicar(s0, { tipo: 'SCROLL_BRUSCO' }).estado).toBe('INITIALIZING');
    expect(aplicar(s0, { tipo: 'EMOCION', estado: 'HAPPY' }).estado).toBe('INITIALIZING');
    expect(listo().estado).toBe('IDLE');
  });

  it('un evento desconocido o malformado se ignora sin romper la máquina', () => {
    const m = new RobotMachine();
    m.dispatch({ tipo: 'LISTO' });
    const raro = { type: 'EMOCION', estado: 'HAPPY' } as unknown as RobotEvent;
    expect(() => m.dispatch(raro)).not.toThrow();
    expect(m.state.estado).toBe('IDLE');
    m.dispatch({ tipo: 'EMOCION', estado: 'HAPPY' });
    expect(m.state.estado).toBe('HAPPY');
  });

  it('el cursor lleva IDLE <-> OBSERVING', () => {
    let s = listo();
    s = aplicar(s, { tipo: 'CURSOR_ACTIVO' });
    expect(s.estado).toBe('OBSERVING');
    s = aplicar(s, { tipo: 'CURSOR_INACTIVO' });
    expect(s.estado).toBe('IDLE');
  });

  it('si el cursor ya estaba activo al llegar LISTO, entra en OBSERVING', () => {
    const s = aplicar(estadoInicial(), { tipo: 'CURSOR_ACTIVO' }, { tipo: 'LISTO' });
    expect(s.estado).toBe('OBSERVING');
  });

  it('cambiar de sección (la primera no cuenta) lleva a CURIOUS', () => {
    let s = aplicar(listo(), { tipo: 'SECCION', id: 'hero' });
    expect(s.estado).toBe('IDLE');
    s = aplicar(s, { tipo: 'SECCION', id: 'about' });
    expect(s.estado).toBe('CURIOUS');
    expect(aplicar(s, { tipo: 'SECCION', id: 'about' })).toBe(s);
  });

  it('las emociones, la conversación y la interacción entran en su estado', () => {
    expect(aplicar(listo(), { tipo: 'EMOCION', estado: 'SAD' }).estado).toBe('SAD');
    expect(aplicar(listo(), { tipo: 'CONVERSACION', fase: 'escuchar' }).estado).toBe('LISTENING');
    expect(aplicar(listo(), { tipo: 'CONVERSACION', fase: 'pensar' }).estado).toBe('THINKING');
    expect(aplicar(listo(), { tipo: 'CONVERSACION', fase: 'hablar' }).estado).toBe('SPEAKING');
    expect(aplicar(listo(), { tipo: 'INTERACCION', fase: 'presentar' }).estado).toBe('PRESENTING_TABLET');
    expect(aplicar(listo(), { tipo: 'INTERACCION', fase: 'interactuar' }).estado).toBe('INTERACTING');
  });

  it('el fin de conversación o interacción vuelve al reposo (OBSERVING si hay cursor)', () => {
    let s = aplicar(listo(), { tipo: 'CONVERSACION', fase: 'hablar' }, { tipo: 'CONVERSACION', fase: 'fin' });
    expect(s.estado).toBe('IDLE');
    s = aplicar(listo(), { tipo: 'CURSOR_ACTIVO' }, { tipo: 'INTERACCION', fase: 'interactuar' });
    expect(s.estado).toBe('INTERACTING');
    const cerrando = aplicar(s, { tipo: 'INTERACCION', fase: 'fin' });
    expect(cerrando.secuencia?.fase).toBe('ocultar');
    expect(avanzar(cerrando, 10).estado).toBe('OBSERVING');
  });
});

describe('robotMachine: prioridades', () => {
  it('un estado de menor prioridad no pisa a uno mayor', () => {
    const hablando = aplicar(listo(), { tipo: 'CONVERSACION', fase: 'hablar' });
    expect(aplicar(hablando, { tipo: 'EMOCION', estado: 'HAPPY' }).estado).toBe('SPEAKING');
    expect(aplicar(hablando, { tipo: 'SCROLL_BRUSCO' }).estado).toBe('SPEAKING');
    expect(aplicar(hablando, { tipo: 'SECCION', id: 'a' }, { tipo: 'SECCION', id: 'b' }).estado).toBe('SPEAKING');
  });

  it('la interacción gana a la conversación y esta a las emociones', () => {
    const e = aplicar(listo(), { tipo: 'EMOCION', estado: 'HAPPY' }, { tipo: 'CONVERSACION', fase: 'escuchar' });
    expect(e.estado).toBe('LISTENING');
    expect(aplicar(e, { tipo: 'INTERACCION', fase: 'presentar' }).estado).toBe('PRESENTING_TABLET');
  });

  it('una emoción del mismo nivel sí sustituye a otra', () => {
    const s = aplicar(listo(), { tipo: 'EMOCION', estado: 'HAPPY' }, { tipo: 'EMOCION', estado: 'SAD' });
    expect(s.estado).toBe('SAD');
  });

  it('CURIOUS no pisa una emoción', () => {
    const s = aplicar(listo(), { tipo: 'SECCION', id: 'a' }, { tipo: 'EMOCION', estado: 'HAPPY' }, { tipo: 'SECCION', id: 'b' });
    expect(s.estado).toBe('HAPPY');
  });

  it('la sorpresa por scroll brusco respeta el enfriamiento', () => {
    let s = aplicar(listo(), { tipo: 'SCROLL_BRUSCO' });
    expect(s.estado).toBe('SURPRISED');
    expect(s.enfriamiento).toBe(ENFRIAMIENTO_SORPRESA_S);
    s = avanzar(s, DURACION_ESTADO.SURPRISED! + 0.1);
    expect(s.estado).toBe('IDLE');
    expect(aplicar(s, { tipo: 'SCROLL_BRUSCO' }).estado).toBe('IDLE');
    s = avanzar(s, ENFRIAMIENTO_SORPRESA_S);
    expect(aplicar(s, { tipo: 'SCROLL_BRUSCO' }).estado).toBe('SURPRISED');
  });
});

describe('robotMachine: expiración por tick', () => {
  it('los estados temporales vuelven al reposo y los demás no expiran', () => {
    let s = aplicar(listo(), { tipo: 'EMOCION', estado: 'HAPPY' });
    s = avanzar(s, DURACION_ESTADO.HAPPY! - 0.1);
    expect(s.estado).toBe('HAPPY');
    s = avanzar(s, 0.2);
    expect(s.estado).toBe('IDLE');
    let h = aplicar(listo(), { tipo: 'CONVERSACION', fase: 'hablar' });
    h = avanzar(h, LIMITE_CONVERSACION_S.SPEAKING - 1);
    expect(h.estado).toBe('SPEAKING');
  });

  it('al expirar vuelve a OBSERVING si hay cursor', () => {
    let s = aplicar(listo(), { tipo: 'CURSOR_ACTIVO' }, { tipo: 'EMOCION', estado: 'SURPRISED' });
    s = avanzar(s, 5);
    expect(s.estado).toBe('OBSERVING');
  });

  it('repetir la misma emoción reinicia el tiempo y cuenta como nueva entrada', () => {
    const a = aplicar(listo(), { tipo: 'EMOCION', estado: 'HAPPY' });
    const b = aplicar(avanzar(a, 1), { tipo: 'EMOCION', estado: 'HAPPY' });
    expect(b.entrada).toBeGreaterThan(a.entrada);
    expect(b.restante).toBe(DURACION_ESTADO.HAPPY);
  });
});

describe('robotMachine: reducir movimiento', () => {
  it('saca de OBSERVING/CURIOUS y bloquea sorpresa, curiosidad y observación', () => {
    let s = aplicar(listo(), { tipo: 'CURSOR_ACTIVO' });
    s = aplicar(s, { tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    expect(s.estado).toBe('IDLE');
    expect(s.reducir).toBe(true);
    s = aplicar(s, { tipo: 'CURSOR_ACTIVO' });
    expect(s.estado).toBe('IDLE');
    s = aplicar(s, { tipo: 'SCROLL_BRUSCO' });
    expect(s.estado).toBe('IDLE');
    s = aplicar(s, { tipo: 'SECCION', id: 'a' }, { tipo: 'SECCION', id: 'b' });
    expect(s.estado).toBe('IDLE');
  });

  it('las emociones y la conversación siguen funcionando', () => {
    const s = aplicar(listo(), { tipo: 'REDUCIR_MOVIMIENTO', activo: true }, { tipo: 'EMOCION', estado: 'HAPPY' });
    expect(s.estado).toBe('HAPPY');
  });

  it('desactivarlo permite volver a observar', () => {
    const s = aplicar(listo(), { tipo: 'REDUCIR_MOVIMIENTO', activo: true }, { tipo: 'REDUCIR_MOVIMIENTO', activo: false });
    expect(aplicar(s, { tipo: 'CURSOR_ACTIVO' }).estado).toBe('OBSERVING');
  });
});

describe('RobotMachine (envoltorio)', () => {
  it('avisa solo en nuevas entradas o al cambiar reducir, y permite desuscribirse', () => {
    const m = new RobotMachine();
    const fn = jest.fn();
    const baja = m.subscribe(fn);
    m.dispatch({ tipo: 'LISTO' });
    expect(fn).toHaveBeenCalledTimes(1);
    m.dispatch({ tipo: 'CURSOR_INACTIVO' }); // sin cambio de estado
    m.tick(0.5);
    expect(fn).toHaveBeenCalledTimes(1);
    m.dispatch({ tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    expect(fn).toHaveBeenCalledTimes(2);
    baja();
    m.dispatch({ tipo: 'EMOCION', estado: 'HAPPY' });
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('robotMachine: secuencia de clic', () => {
  const clic = () => aplicar(listo(), { tipo: 'CLIC' });
  const F = DURACION_FASE;
  const EPS = 0.01;

  it('avanza sorpresa -> alegria -> presentar -> zoom -> chat abierto con los tiempos de DURACION_FASE', () => {
    let s = clic();
    expect([s.estado, s.secuencia?.fase, s.chatAbierto]).toEqual(['SURPRISED', 'sorpresa', false]);
    s = avanzar(s, F.sorpresa - EPS);
    expect(s.estado).toBe('SURPRISED');
    s = avanzar(s, 2 * EPS);
    expect([s.estado, s.secuencia?.fase]).toEqual(['HAPPY', 'alegria']);
    const entradaAlegria = s.entrada;
    s = avanzar(s, F.alegria);
    // La tablet ya va en la mano: sin fase de sacarla de la maletica.
    expect([s.estado, s.secuencia?.fase]).toEqual(['PRESENTING_TABLET', 'presentar']);
    expect(s.entrada).toBeGreaterThan(entradaAlegria); // cada fase es una entrada nueva
    s = avanzar(s, F.presentar);
    expect([s.estado, s.secuencia?.fase]).toEqual(['PRESENTING_TABLET', 'zoom']);
    s = avanzar(s, F.zoom);
    expect([s.estado, s.secuencia, s.chatAbierto]).toEqual(['INTERACTING', null, true]);
  });

  it('las duraciones de las fases de la tablet igualan a sus clips y no hay fases sacar ni guardar', () => {
    expect([F.presentar, F.retirar]).toEqual([1.5, 1.5]);
    expect(Object.keys(F)).not.toContain('sacar');
    expect(Object.keys(F)).not.toContain('guardar');
    expect([F.sorpresa, F.alegria, F.zoom, F.ocultar, F.alejar]).toEqual([0.4, 0.5, 0.3, 0.25, 0.5]);
  });

  it('la apertura entera (sorpresa, alegría, presentar y zoom) dura 3 s o menos (extra del brief)', () => {
    const apertura = F.sorpresa + F.alegria + F.presentar + F.zoom;
    expect(apertura).toBeLessThanOrEqual(3);
    // Y lo que dura de verdad la máquina: del clic al chat abierto.
    let s = clic();
    let t = 0;
    while (!s.chatAbierto && t < 10) {
      s = avanzar(s, 0.05);
      t += 0.05;
    }
    expect(t).toBeLessThanOrEqual(3 + 0.05);
  });

  it('las emociones dentro de la secuencia no expiran por DURACION_ESTADO', () => {
    const s = avanzar(clic(), F.sorpresa - EPS);
    expect(s.estado).toBe('SURPRISED');
    expect(s.restante).toBeNull();
  });

  it('un doble CLIC es idempotente (no reinicia ni cambia nada)', () => {
    const s = avanzar(clic(), 0.3);
    expect(aplicar(s, { tipo: 'CLIC' })).toBe(s);
    const chat = avanzar(clic(), 10);
    expect(aplicar(chat, { tipo: 'CLIC' })).toBe(chat);
  });

  it('INTERACCION presentar con el chat abierto lo cierra (chatAbierto=false)', () => {
    const chat = avanzar(clic(), 10);
    const s = aplicar(chat, { tipo: 'INTERACCION', fase: 'presentar' });
    expect([s.estado, s.secuencia, s.chatAbierto]).toEqual(['PRESENTING_TABLET', null, false]);
  });

  it('CLIC con la tablet ya presentada a mano abre el chat sin repetir la secuencia', () => {
    const manual = aplicar(listo(), { tipo: 'INTERACCION', fase: 'presentar' });
    expect(manual.estado).toBe('PRESENTING_TABLET');
    const s = aplicar(manual, { tipo: 'CLIC' });
    expect([s.estado, s.secuencia, s.chatAbierto]).toEqual(['INTERACTING', null, true]);
  });

  it('un tick enorme (dt=10) no se salta el estado final', () => {
    const s = avanzar(clic(), 10);
    expect([s.estado, s.secuencia, s.chatAbierto, s.restante]).toEqual(['INTERACTING', null, true, null]);
  });

  it('CLIC directo empieza en presentar (sin sorpresa ni alegria)', () => {
    const s = aplicar(listo(), { tipo: 'CLIC', directo: true });
    expect([s.estado, s.secuencia?.fase]).toEqual(['PRESENTING_TABLET', 'presentar']);
  });

  it('cancelar en sorpresa o alegria vuelve directo al reposo y se puede reiniciar', () => {
    for (const dt of [0, F.sorpresa + EPS]) {
      const c = aplicar(avanzar(clic(), dt), { tipo: 'INTERACCION', fase: 'fin' });
      expect([c.estado, c.secuencia, c.chatAbierto]).toEqual(['IDLE', null, false]);
      expect(aplicar(c, { tipo: 'CLIC' }).secuencia?.fase).toBe('sorpresa');
    }
  });

  it('cancelar desde presentar, zoom o el chat entra en la fase de cierre que corresponde', () => {
    const base = F.sorpresa + F.alegria;
    const casos: [number, string, string][] = [
      [base + EPS, 'presentar', 'retirar'],
      [base + F.presentar + EPS, 'zoom', 'alejar'],
      [10, 'chat', 'ocultar'],
    ];
    for (const [dt, origen, destino] of casos) {
      const c = aplicar(avanzar(clic(), dt), { tipo: 'INTERACCION', fase: 'fin' });
      expect([origen, c.estado, c.secuencia?.fase, c.secuencia?.sentido, c.chatAbierto]).toEqual([origen, 'PRESENTING_TABLET', destino, 'cierre', false]);
    }
  });

  it('el cierre completo recorre ocultar -> alejar -> retirar -> reposo (sin guardar la tablet)', () => {
    let s = aplicar(avanzar(clic(), 10), { tipo: 'INTERACCION', fase: 'fin' });
    const orden = ['ocultar', 'alejar', 'retirar'] as const;
    orden.forEach((fase, i) => {
      expect([s.secuencia?.fase, esFaseCierre(fase)]).toEqual([fase, true]);
      s = avanzar(s, (s.secuencia?.restante ?? 0) - EPS);
      expect(s.secuencia?.fase).toBe(fase);
      s = avanzar(s, 2 * EPS);
      if (i < orden.length - 1) expect(s.secuencia?.fase).toBe(orden[i + 1]);
    });
    expect([s.estado, s.secuencia, s.chatAbierto]).toEqual(['IDLE', null, false]);
    expect(avanzar(aplicar(avanzar(clic(), 10), { tipo: 'INTERACCION', fase: 'fin' }), 10).estado).toBe('IDLE');
  });

  it('un CLIC durante el cierre reabre en presentar y termina en el chat abierto', () => {
    const cierre = aplicar(avanzar(clic(), 10), { tipo: 'INTERACCION', fase: 'fin' });
    const enFase = (fase: string) => {
      let s = cierre;
      while (s.secuencia?.fase !== fase) s = avanzar(s, F[s.secuencia?.fase as keyof typeof F] + EPS * 0);
      return s;
    };
    for (const fase of ['ocultar', 'alejar', 'retirar']) {
      expect([fase, aplicar(enFase(fase), { tipo: 'CLIC' }).secuencia?.fase]).toEqual([fase, 'presentar']);
    }
    const r = aplicar(enFase('retirar'), { tipo: 'CLIC' });
    expect([r.secuencia?.fase, r.secuencia?.sentido]).toEqual(['presentar', 'apertura']);
    // y la reapertura termina en el chat abierto
    expect(avanzar(r, 10).chatAbierto).toBe(true);
  });

  it('durante el cierre los eventos de menor prioridad y un segundo fin se ignoran', () => {
    const cierre = aplicar(avanzar(clic(), 10), { tipo: 'INTERACCION', fase: 'fin' });
    expect(aplicar(cierre, { tipo: 'INTERACCION', fase: 'fin' })).toBe(cierre);
    for (const ev of [{ tipo: 'SCROLL_BRUSCO' }, { tipo: 'EMOCION', estado: 'SAD' }, { tipo: 'CONVERSACION', fase: 'hablar' }] as RobotEvent[]) {
      expect(aplicar(cierre, ev).estado).toBe('PRESENTING_TABLET');
    }
  });

  it('cancelar con SPEAKING dentro del chat entra en ocultar', () => {
    const s = aplicar(avanzar(clic(), 10), { tipo: 'CONVERSACION', fase: 'hablar' }, { tipo: 'INTERACCION', fase: 'fin' });
    expect([s.estado, s.chatAbierto, s.secuencia?.fase]).toEqual(['PRESENTING_TABLET', false, 'ocultar']);
  });

  it('con reducir, cerrar vuelve directo al reposo y reducir a mitad del cierre corta', () => {
    const chat = aplicar(listo(), { tipo: 'REDUCIR_MOVIMIENTO', activo: true }, { tipo: 'CLIC' });
    expect(aplicar(chat, { tipo: 'INTERACCION', fase: 'fin' })).toMatchObject({ estado: 'IDLE', secuencia: null, chatAbierto: false });
    const cierre = aplicar(avanzar(clic(), 10), { tipo: 'INTERACCION', fase: 'fin' });
    const cortado = aplicar(avanzar(cierre, 1), { tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    expect([cortado.estado, cortado.secuencia, cortado.chatAbierto]).toEqual(['IDLE', null, false]);
  });

  it('un CLIC durante INITIALIZING se aplica tras LISTO', () => {
    let s = aplicar(estadoInicial(), { tipo: 'CLIC' });
    expect(s.estado).toBe('INITIALIZING');
    expect(s.pendiente).toEqual({ directo: false });
    s = aplicar(s, { tipo: 'LISTO' });
    expect([s.estado, s.secuencia?.fase, s.pendiente]).toEqual(['SURPRISED', 'sorpresa', null]);
    // el último gana
    const d = aplicar(estadoInicial(), { tipo: 'CLIC' }, { tipo: 'CLIC', directo: true }, { tipo: 'LISTO' });
    expect(d.secuencia?.fase).toBe('presentar');
  });

  it('INTERACCION fin durante INITIALIZING descarta el CLIC pendiente', () => {
    const s = aplicar(estadoInicial(), { tipo: 'CLIC' }, { tipo: 'INTERACCION', fase: 'fin' }, { tipo: 'LISTO' });
    expect([s.estado, s.secuencia]).toEqual(['IDLE', null]);
  });

  it('con reducir el CLIC salta directo al chat sin secuencia', () => {
    const s = aplicar(listo(), { tipo: 'REDUCIR_MOVIMIENTO', activo: true }, { tipo: 'CLIC' });
    expect([s.estado, s.secuencia, s.chatAbierto]).toEqual(['INTERACTING', null, true]);
  });

  it('activar reducir a mitad de la secuencia termina al instante en el chat', () => {
    const s = aplicar(avanzar(clic(), 0.9), { tipo: 'REDUCIR_MOVIMIENTO', activo: true });
    expect([s.estado, s.secuencia, s.chatAbierto]).toEqual(['INTERACTING', null, true]);
  });

  it('los eventos de menor prioridad se ignoran durante la secuencia y con el chat abierto', () => {
    const molestos: RobotEvent[] = [
      { tipo: 'SCROLL_BRUSCO' },
      { tipo: 'EMOCION', estado: 'SAD' },
      { tipo: 'SECCION', id: 'b' },
      { tipo: 'CONVERSACION', fase: 'hablar' },
    ];
    const base = aplicar(listo(), { tipo: 'SECCION', id: 'a' }, { tipo: 'CLIC' });
    for (const ev of molestos) expect(aplicar(base, ev).estado).toBe('SURPRISED');
    const sacando = avanzar(clic(), F.sorpresa + F.alegria + EPS);
    expect(aplicar(sacando, { tipo: 'EMOCION', estado: 'HAPPY' }).estado).toBe('PRESENTING_TABLET');
    const chat = avanzar(base, 10);
    for (const ev of molestos.slice(0, 3)) expect(aplicar(chat, ev).estado).toBe('INTERACTING');
    expect(aplicar(chat, { tipo: 'CURSOR_ACTIVO' }).estado).toBe('INTERACTING');
  });

  it('dentro del chat la conversación entra y su fin vuelve a INTERACTING', () => {
    let s = avanzar(clic(), 10);
    for (const [fase, estado] of [['escuchar', 'LISTENING'], ['pensar', 'THINKING'], ['hablar', 'SPEAKING']] as const) {
      s = aplicar(s, { tipo: 'CONVERSACION', fase });
      expect([s.estado, s.chatAbierto]).toEqual([estado, true]);
    }
    s = aplicar(s, { tipo: 'EMOCION', estado: 'HAPPY' });
    expect(s.estado).toBe('SPEAKING');
    s = aplicar(s, { tipo: 'CONVERSACION', fase: 'fin' });
    expect([s.estado, s.chatAbierto]).toEqual(['INTERACTING', true]);
    expect(avanzar(s, 1000).estado).toBe('INTERACTING');
  });

  it("INTERACCION 'interactuar' abre el chat", () => {
    expect(aplicar(listo(), { tipo: 'INTERACCION', fase: 'interactuar' }).chatAbierto).toBe(true);
  });

  it('zoomObjetivo: 1 en zoom, ocultar y con chat; 0 al cerrar (alejar) y en reposo', () => {
    const hastaZoom = F.sorpresa + F.alegria + F.presentar + EPS;
    expect(zoomObjetivo(listo())).toBe(0);
    expect(zoomObjetivo(clic())).toBe(0);
    expect(zoomObjetivo(avanzar(clic(), hastaZoom))).toBe(1);
    const chat = avanzar(clic(), 10);
    expect(zoomObjetivo(chat)).toBe(1);
    const cierre = aplicar(chat, { tipo: 'INTERACCION', fase: 'fin' });
    expect(cierre.secuencia?.fase).toBe('ocultar');
    expect(zoomObjetivo(cierre)).toBe(1);
    expect(zoomObjetivo(avanzar(cierre, F.ocultar + EPS))).toBe(0); // alejar
    expect(zoomObjetivo(aplicar(listo(), { tipo: 'REDUCIR_MOVIMIENTO', activo: true }))).toBe(0);
    expect(zoomObjetivo(aplicar(chat, { tipo: 'REDUCIR_MOVIMIENTO', activo: true }))).toBe(1);
  });
});

describe('robotMachine: watchdog de conversación', () => {
  const clic = () => aplicar(listo(), { tipo: 'CLIC' });
  const chat = () => avanzar(clic(), 10);
  const conv = (s: MachineState, fase: 'escuchar' | 'pensar' | 'hablar') => aplicar(s, { tipo: 'CONVERSACION', fase });

  it('los límites son los esperados', () => {
    expect(LIMITE_CONVERSACION_S).toEqual({ LISTENING: 30, THINKING: 25, SPEAKING: 45 });
  });

  it.each([
    ['escuchar', 'LISTENING'],
    ['pensar', 'THINKING'],
    ['hablar', 'SPEAKING'],
  ] as const)('%s: expira al reposo sin chat abierto', (fase, estado) => {
    let s = conv(listo(), fase);
    expect(s.restante).toBe(LIMITE_CONVERSACION_S[estado]);
    s = avanzar(s, LIMITE_CONVERSACION_S[estado] - 0.1);
    expect(s.estado).toBe(estado);
    s = avanzar(s, 0.2);
    expect(s.estado).toBe('IDLE');
    expect(s.restante).toBeNull();
  });

  it('expira a OBSERVING si hay cursor', () => {
    const s = avanzar(conv(aplicar(listo(), { tipo: 'CURSOR_ACTIVO' }), 'hablar'), 100);
    expect(s.estado).toBe('OBSERVING');
  });

  it.each([
    ['escuchar', 'LISTENING'],
    ['pensar', 'THINKING'],
    ['hablar', 'SPEAKING'],
  ] as const)('%s: con el chat abierto expira a INTERACTING y lo mantiene abierto', (fase, estado) => {
    const s = avanzar(conv(chat(), fase), LIMITE_CONVERSACION_S[estado] + 0.1);
    expect([s.estado, s.chatAbierto, s.restante]).toEqual(['INTERACTING', true, null]);
    expect(avanzar(s, 1000).estado).toBe('INTERACTING');
  });

  it('cada evento de conversación reinicia el plazo', () => {
    let s = conv(chat(), 'escuchar');
    s = avanzar(s, 25);
    s = conv(s, 'escuchar'); // repetir la fase solo reinicia el plazo
    expect(s.restante).toBe(LIMITE_CONVERSACION_S.LISTENING);
    s = avanzar(s, 25);
    expect(s.estado).toBe('LISTENING');
    s = conv(s, 'pensar'); // cambiar de fase también
    expect(s.restante).toBe(LIMITE_CONVERSACION_S.THINKING);
    s = avanzar(s, 24);
    expect(s.estado).toBe('THINKING');
  });

  it('repetir la fase en curso no genera una nueva entrada (el director no re-entra)', () => {
    const a = conv(chat(), 'escuchar');
    expect(conv(a, 'escuchar').entrada).toBe(a.entrada);
  });

  it('el watchdog notifica a los oyentes con una nueva entrada', () => {
    const m = new RobotMachine();
    m.dispatch({ tipo: 'LISTO' });
    m.dispatch({ tipo: 'CONVERSACION', fase: 'pensar' });
    const fn = jest.fn();
    m.subscribe(fn);
    m.tick(LIMITE_CONVERSACION_S.THINKING + 1);
    expect(m.state.estado).toBe('IDLE');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('la secuencia de clic no se ve afectada por el watchdog', () => {
    expect(avanzar(clic(), 1000).estado).toBe('INTERACTING');
  });
});
