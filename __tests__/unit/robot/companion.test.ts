import {
  ANCHO_CHAT_CENTRADO,
  ANCHO_MOVIL,
  MARGEN_BORDE,
  TAMANO_ESCRITORIO,
  TAMANO_MOVIL,
  candidatos,
  chatCentrado,
  chatVertical,
  orientacionChat,
  elegirPaseo,
  elegirPosicion,
  puntoCentro,
  solape,
  tamanoRobot,
  type Caja,
} from '@/lib/robot/companion/elegirPosicion';
import { haLlegado, pasoVuelo, pesosVuelo, VELOCIDAD_PESO_MAX, type EstadoVuelo } from '@/lib/robot/companion/vuelo';
import { esRutaAdmin, rutaSinCompanero } from '@/lib/robot/companion/rutas';

const ESCRITORIO = { ancho: 1229, alto: 800 };
const MOVIL = { ancho: 375, alto: 812 };

describe('orientacionChat', () => {
  it('sin teclado recalcula siempre: también cuando solo cambia el alto (ventana estrecha de escritorio)', () => {
    expect(orientacionChat(true, 600, 600, 400, false)).toBe(false);
    expect(orientacionChat(false, 600, 600, 900, false)).toBe(true);
  });

  it('girar el teléfono cambia la orientación aunque haya teclado', () => {
    expect(orientacionChat(true, 375, 812, 375, true)).toBe(false);
    expect(orientacionChat(false, 812, 375, 812, true)).toBe(true);
  });

  it('con el teclado abierto y el mismo ancho no cambia (el teclado solo cambia el alto)', () => {
    expect(orientacionChat(true, 375, 375, 300, true)).toBe(true);
    expect(orientacionChat(true, 375, 375, 320, true)).toBe(true);
  });

  it('medidas intermedias de iOS: el último resize corrige aunque tenga el mismo ancho', () => {
    // Primer resize tras girar: ancho nuevo con alto viejo (cuadrado/apaisado); el siguiente trae el alto real.
    expect(orientacionChat(true, 375, 812, 812, false)).toBe(false);
    expect(orientacionChat(false, 812, 812, 375, false)).toBe(false);
    expect(orientacionChat(false, 375, 375, 812, false)).toBe(true);
  });
});

describe('tamanoRobot y candidatos', () => {
  it('es pequeño en móvil y grande en escritorio', () => {
    expect(tamanoRobot(375)).toEqual(TAMANO_MOVIL);
    expect(tamanoRobot(ANCHO_MOVIL - 1)).toEqual(TAMANO_MOVIL);
    expect(tamanoRobot(ANCHO_MOVIL)).toEqual(TAMANO_ESCRITORIO);
  });

  it('en móvil solo usa las dos esquinas inferiores', () => {
    const c = candidatos(MOVIL);
    expect(c).toHaveLength(2);
    for (const p of c) expect(p.y).toBe(MOVIL.alto - TAMANO_MOVIL.alto - MARGEN_BORDE);
    expect(c.map((p) => p.x).sort((a, b) => a - b)).toEqual([MARGEN_BORDE, MOVIL.ancho - TAMANO_MOVIL.ancho - MARGEN_BORDE]);
  });

  it('en escritorio todos los candidatos caben dentro del viewport', () => {
    const c = candidatos(ESCRITORIO);
    expect(c.length).toBeGreaterThan(2);
    for (const p of c) {
      expect(p.x).toBeGreaterThanOrEqual(MARGEN_BORDE);
      expect(p.y).toBeGreaterThanOrEqual(MARGEN_BORDE);
      expect(p.x + TAMANO_ESCRITORIO.ancho).toBeLessThanOrEqual(ESCRITORIO.ancho - MARGEN_BORDE);
      expect(p.y + TAMANO_ESCRITORIO.alto).toBeLessThanOrEqual(ESCRITORIO.alto - MARGEN_BORDE);
    }
  });

  it('no produce NaN con medidas inválidas', () => {
    for (const p of candidatos({ ancho: Number.NaN, alto: Number.POSITIVE_INFINITY })) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
    }
  });
});

describe('chat centrado en escritorio', () => {
  it('solo desde el ancho de escritorio grande (lg)', () => {
    expect(chatCentrado(ANCHO_CHAT_CENTRADO)).toBe(true);
    expect(chatCentrado(ANCHO_CHAT_CENTRADO - 1)).toBe(false);
    expect(chatCentrado(375)).toBe(false);
    expect(chatCentrado(Number.NaN)).toBe(false);
  });
  it('chatVertical: solo fuera del chat centrado y con alto mayor que ancho', () => {
    expect(chatVertical(375, 812)).toBe(true);
    expect(chatVertical(768, 1024)).toBe(true);
    expect(chatVertical(812, 375)).toBe(false); // móvil apaisado
    expect(chatVertical(600, 600)).toBe(false); // cuadrado: apaisado
    expect(chatVertical(1024, 1366)).toBe(false); // ≥ 1024 de ancho: chat centrado
    expect(chatVertical(1280, 800)).toBe(false);
    expect(chatVertical(Number.NaN, 800)).toBe(false);
    expect(chatVertical(375, Number.NaN)).toBe(false);
  });


  it('el punto central deja al robot en el centro del viewport', () => {
    const p = puntoCentro(ESCRITORIO);
    expect(p.x + TAMANO_ESCRITORIO.ancho / 2).toBe(ESCRITORIO.ancho / 2);
    expect(p.y + TAMANO_ESCRITORIO.alto / 2).toBe(ESCRITORIO.alto / 2);
  });

  it('nunca queda fuera del margen en un viewport diminuto', () => {
    const p = puntoCentro({ ancho: 100, alto: 100 });
    expect(p.x).toBeGreaterThanOrEqual(MARGEN_BORDE);
    expect(p.y).toBeGreaterThanOrEqual(MARGEN_BORDE);
  });
});

describe('solape', () => {
  const caja: Caja = { x: 0, y: 0, ancho: 100, alto: 100 };

  it('es 0 sin obstáculos y 1 si un obstáculo la cubre entera', () => {
    expect(solape(caja, [])).toBe(0);
    expect(solape(caja, [{ x: -10, y: -10, ancho: 200, alto: 200 }])).toBe(1);
  });

  it('mide la fracción tapada y no cuenta dos veces obstáculos anidados', () => {
    const mitad: Caja = { x: 0, y: 0, ancho: 50, alto: 100 };
    expect(solape(caja, [mitad])).toBeCloseTo(0.5);
    expect(solape(caja, [mitad, { x: 10, y: 10, ancho: 20, alto: 20 }])).toBeCloseTo(0.5);
  });

  it('ignora obstáculos vacíos o fuera de la caja', () => {
    expect(solape(caja, [{ x: 0, y: 0, ancho: 0, alto: 100 }, { x: 500, y: 500, ancho: 50, alto: 50 }])).toBe(0);
  });
});

describe('elegirPosicion', () => {
  it('sin obstáculos se posa en la esquina inferior derecha', () => {
    const p = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    expect(p).toEqual({ x: ESCRITORIO.ancho - TAMANO_ESCRITORIO.ancho - MARGEN_BORDE, y: ESCRITORIO.alto - TAMANO_ESCRITORIO.alto - MARGEN_BORDE });
  });

  it('evita el contenido: con la columna derecha ocupada se va a la izquierda', () => {
    const derecha: Caja = { x: ESCRITORIO.ancho / 2, y: 0, ancho: ESCRITORIO.ancho / 2, alto: ESCRITORIO.alto };
    const p = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [derecha] });
    expect(p.x).toBe(MARGEN_BORDE);
    expect(solape({ ...p, ...TAMANO_ESCRITORIO }, [derecha])).toBe(0);
  });

  it('busca el hueco libre del margen cuando el resto está tapado', () => {
    // Todo tapado salvo una franja a media altura del margen izquierdo.
    const t = TAMANO_ESCRITORIO;
    const hueco = candidatos(ESCRITORIO).find((c) => c.x === MARGEN_BORDE && c.y > 200 && c.y < 400)!;
    const obstaculos: Caja[] = [
      { x: 0, y: 0, ancho: ESCRITORIO.ancho, alto: hueco.y - 1 },
      { x: 0, y: hueco.y + t.alto + 1, ancho: ESCRITORIO.ancho, alto: ESCRITORIO.alto },
      { x: hueco.x + t.ancho + 1, y: 0, ancho: ESCRITORIO.ancho, alto: ESCRITORIO.alto },
    ];
    expect(elegirPosicion({ viewport: ESCRITORIO, obstaculos })).toEqual(hueco);
  });

  it('en móvil elige entre las esquinas inferiores', () => {
    const derecha: Caja = { x: 200, y: 600, ancho: 175, alto: 212 };
    const p = elegirPosicion({ viewport: MOVIL, obstaculos: [derecha] });
    expect(p).toEqual({ x: MARGEN_BORDE, y: MOVIL.alto - TAMANO_MOVIL.alto - MARGEN_BORDE });
  });

  it('histéresis: no se mueve por una mejora pequeña', () => {
    const esquina = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    // Un obstáculo que tapa un poco la esquina actual: sigue compensando quedarse.
    const pequeno: Caja = { x: esquina.x, y: esquina.y, ancho: 20, alto: 20 };
    expect(elegirPosicion({ viewport: ESCRITORIO, obstaculos: [pequeno], actual: esquina })).toEqual(esquina);
  });

  it('no se queda tapando contenido si hay un sitio libre, aunque la mejora sea pequeña', () => {
    const esquina = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    // Una franja fina sobre la cabeza: tapa una fila de muestras (1/6), menos que la histéresis.
    const franja: Caja = { x: esquina.x, y: esquina.y, ancho: TAMANO_ESCRITORIO.ancho, alto: 20 };
    const p = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [franja], actual: esquina });
    expect(p).not.toEqual(esquina);
    expect(solape({ ...p, ...TAMANO_ESCRITORIO }, [franja])).toBe(0);
  });

  it('se va si el sitio actual queda tapado', () => {
    const esquina = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    const tapa: Caja = { x: esquina.x - 10, y: esquina.y - 10, ancho: 300, alto: 300 };
    expect(elegirPosicion({ viewport: ESCRITORIO, obstaculos: [tapa], actual: esquina })).not.toEqual(esquina);
  });

  it('se recoloca si el sitio actual se sale tras un resize', () => {
    const fuera = { x: 1100, y: 600 };
    const p = elegirPosicion({ viewport: MOVIL, obstaculos: [], actual: fuera });
    expect(p.x + TAMANO_MOVIL.ancho).toBeLessThanOrEqual(MOVIL.ancho);
  });

  it('ignora un actual con NaN', () => {
    const p = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [], actual: { x: Number.NaN, y: 0 } });
    expect(Number.isFinite(p.x)).toBe(true);
  });
});

describe('elegirPaseo', () => {
  const azarFijo = (v: number) => () => v;

  it('tras pasear, recolocar (scroll) lo deja en el sitio nuevo si sigue libre', () => {
    for (let i = 0; i < 10; i++) {
      const origen = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
      const nuevo = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual: origen, azar: azarFijo(i / 10) });
      expect(nuevo).not.toBeNull();
      expect(elegirPosicion({ viewport: ESCRITORIO, obstaculos: [], actual: nuevo })).toEqual(nuevo);
    }
  });

  it('en escritorio sin obstáculos acaba visitando ambos lados y varias alturas', () => {
    const vistos = new Set<string>();
    let actual = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    for (let i = 0; i < 40; i++) {
      actual = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual, azar: azarFijo((i * 0.37) % 1) }) ?? actual;
      vistos.add(`${actual.x < ESCRITORIO.ancho / 2 ? 'izq' : 'der'}:${Math.round(actual.y)}`);
    }
    const lados = new Set([...vistos].map((k) => k.split(':')[0]));
    expect(lados).toEqual(new Set(['izq', 'der']));
    expect(vistos.size).toBeGreaterThanOrEqual(4);
  });

  it('nunca devuelve el sitio actual', () => {
    const actual = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    for (const v of [0, 0.25, 0.5, 0.99]) {
      const p = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual, azar: azarFijo(v) });
      expect(p).not.toBeNull();
      expect(p).not.toEqual(actual);
    }
  });

  it('solo pasea a sitios libres: no se posa sobre el contenido', () => {
    // Columna derecha entera ocupada: el paseo se queda en el margen izquierdo.
    const columna: Caja = { x: ESCRITORIO.ancho / 2, y: 0, ancho: ESCRITORIO.ancho / 2, alto: ESCRITORIO.alto };
    const actual = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [columna] });
    for (const v of [0, 0.3, 0.6, 0.99]) {
      const p = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [columna], actual, azar: azarFijo(v) });
      expect(p).not.toBeNull();
      expect(p!.x).toBeLessThan(ESCRITORIO.ancho / 2);
      expect(solape({ ...p!, ...TAMANO_ESCRITORIO }, [columna])).toBe(0);
    }
  });

  it('se queda quieto si no hay otro sitio libre', () => {
    const todo: Caja = { x: 0, y: 0, ancho: ESCRITORIO.ancho, alto: ESCRITORIO.alto };
    const actual = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [todo] });
    expect(elegirPaseo({ viewport: ESCRITORIO, obstaculos: [todo], actual, azar: azarFijo(0.5) })).toBeNull();
  });

  it('en móvil no pasea: el robot pequeño se queda en su esquina', () => {
    const actual = elegirPosicion({ viewport: MOVIL, obstaculos: [] });
    expect(elegirPaseo({ viewport: MOVIL, obstaculos: [], actual, azar: azarFijo(0.5) })).toBeNull();
  });

  it('tolera un azar fuera de rango', () => {
    const actual = elegirPosicion({ viewport: ESCRITORIO, obstaculos: [] });
    for (const v of [-1, 1, 7, Number.NaN]) {
      expect(elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual, azar: azarFijo(v) })).not.toBeNull();
    }
  });
});

describe('vuelo', () => {
  it('llega al objetivo sin pasarse (resorte crítico)', () => {
    let s: EstadoVuelo = { x: 0, y: 0, vx: 0, vy: 0 };
    const objetivo = { x: 1000, y: -400 };
    let maxX = 0;
    for (let i = 0; i < 300 && !haLlegado(s, objetivo); i++) {
      s = pasoVuelo(s, objetivo, 1 / 60);
      maxX = Math.max(maxX, s.x);
    }
    expect(haLlegado(s, objetivo)).toBe(true);
    expect(maxX).toBeLessThanOrEqual(objetivo.x + 0.5);
  });

  it('acota dt y tolera valores no finitos', () => {
    const s = pasoVuelo({ x: Number.NaN, y: 0, vx: 0, vy: 0 }, { x: 10, y: 10 }, Number.POSITIVE_INFINITY);
    expect(Object.values(s).every(Number.isFinite)).toBe(true);
    const congelado = pasoVuelo({ x: 0, y: 0, vx: 0, vy: 0 }, { x: 10, y: 10 }, -1);
    expect(congelado).toEqual({ x: 0, y: 0, vx: 0, vy: 0 });
  });

  it('reparte los pesos por dirección y los acota a 1', () => {
    expect(pesosVuelo(-VELOCIDAD_PESO_MAX / 2, 0)).toEqual({ Mover_Izquierda: 0.5, Mover_Derecha: 0, Mover_Arriba: 0, Mover_Abajo: 0 });
    expect(pesosVuelo(5000, -5000)).toEqual({ Mover_Izquierda: 0, Mover_Derecha: 1, Mover_Arriba: 1, Mover_Abajo: 0 });
    expect(pesosVuelo(0, 0)).toEqual({ Mover_Izquierda: 0, Mover_Derecha: 0, Mover_Arriba: 0, Mover_Abajo: 0 });
  });
});

describe('rutas', () => {
  it.each([
    ['/admin', true],
    ['/admin/proyectos', true],
    ['/robot-lab', true],
    ['/en/robot-lab', true],
    ['/', false],
    ['/en', false],
    ['/blog/mi-post', false],
    ['/administracion', false],
    [null, false],
  ])('rutaSinCompanero(%p) = %p', (ruta, esperado) => {
    expect(rutaSinCompanero(ruta)).toBe(esperado);
  });

  it('esRutaAdmin solo para el panel', () => {
    expect(esRutaAdmin('/admin/x')).toBe(true);
    expect(esRutaAdmin('/blog')).toBe(false);
    expect(esRutaAdmin(undefined)).toBe(false);
  });
});
