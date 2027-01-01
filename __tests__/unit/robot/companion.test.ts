import {
  ANCHO_CHAT_CENTRADO,
  ANCHO_MOVIL,
  MARGEN_BORDE,
  MARGEN_MINIMO,
  TAMANO_MINIMO,
  TAMANO_ESCRITORIO,
  TAMANO_MOVIL,
  candidatos,
  chatCentrado,
  chatVertical,
  orientacionChat,
  elegirPaseo,
  elegirSitio,
  escalasRobot,
  puntoCentro,
  solape,
  tamanoRobot,
  tapa,
  type Caja,
  type Tamano,
} from '@/lib/robot/companion/elegirPosicion';
import { haLlegado, pasoVuelo, pesosVuelo, VELOCIDAD_PESO_MAX, type EstadoVuelo } from '@/lib/robot/companion/vuelo';
import { esRutaAdmin, rutaSinCompanero } from '@/lib/robot/companion/rutas';

const ESCRITORIO = { ancho: 1229, alto: 800 };
const MOVIL = { ancho: 375, alto: 812 };
/** Posición elegida (sin escala): para las pruebas que solo miran dónde se posa. */
const sitio = (e: Parameters<typeof elegirSitio>[0]) => {
  const { x, y } = elegirSitio(e);
  return { x, y };
};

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

  it('las dos esquinas inferiores van primero, también en móvil', () => {
    const c = candidatos(MOVIL);
    const abajo = MOVIL.alto - TAMANO_MOVIL.alto - MARGEN_BORDE;
    expect(c.slice(0, 2)).toEqual([
      { x: MOVIL.ancho - TAMANO_MOVIL.ancho - MARGEN_BORDE, y: abajo },
      { x: MARGEN_BORDE, y: abajo },
    ]);
  });

  it('en escritorio todos los candidatos caben dentro del viewport', () => {
    const c = candidatos(ESCRITORIO);
    expect(c.length).toBeGreaterThan(2);
    for (const p of c) {
      expect(p.x).toBeGreaterThanOrEqual(MARGEN_MINIMO);
      expect(p.y).toBeGreaterThanOrEqual(MARGEN_MINIMO);
      expect(p.x + TAMANO_ESCRITORIO.ancho).toBeLessThanOrEqual(ESCRITORIO.ancho - MARGEN_MINIMO);
      expect(p.y + TAMANO_ESCRITORIO.alto).toBeLessThanOrEqual(ESCRITORIO.alto - MARGEN_MINIMO);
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

describe('elegirSitio: posición', () => {
  it('sin obstáculos se posa en la esquina inferior derecha', () => {
    const p = sitio({ viewport: ESCRITORIO, obstaculos: [] });
    expect(p).toEqual({ x: ESCRITORIO.ancho - TAMANO_ESCRITORIO.ancho - MARGEN_BORDE, y: ESCRITORIO.alto - TAMANO_ESCRITORIO.alto - MARGEN_BORDE });
  });

  it('evita el contenido: con la columna derecha ocupada se va a la izquierda', () => {
    const derecha: Caja = { x: ESCRITORIO.ancho / 2, y: 0, ancho: ESCRITORIO.ancho / 2, alto: ESCRITORIO.alto };
    const p = sitio({ viewport: ESCRITORIO, obstaculos: [derecha] });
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
    expect(sitio({ viewport: ESCRITORIO, obstaculos })).toEqual(hueco);
  });

  it('en móvil elige entre las esquinas inferiores', () => {
    const derecha: Caja = { x: 200, y: 600, ancho: 175, alto: 212 };
    const p = sitio({ viewport: MOVIL, obstaculos: [derecha] });
    expect(p).toEqual({ x: MARGEN_BORDE, y: MOVIL.alto - TAMANO_MOVIL.alto - MARGEN_BORDE });
  });

  it('histéresis: si su sitio sigue libre no se mueve, aunque haya otro antes en el orden', () => {
    const margen = candidatos(ESCRITORIO).find((c) => c.x === MARGEN_BORDE && c.y > 200)!;
    expect(sitio({ viewport: ESCRITORIO, obstaculos: [], actual: margen })).toEqual(margen);
  });

  it('nunca se queda tapando contenido: ni un recuadro pequeño en su sitio actual', () => {
    const esquina = sitio({ viewport: ESCRITORIO, obstaculos: [] });
    const pequeno: Caja = { x: esquina.x, y: esquina.y, ancho: 20, alto: 20 };
    const p = sitio({ viewport: ESCRITORIO, obstaculos: [pequeno], actual: esquina });
    expect(p).not.toEqual(esquina);
    expect(tapa({ ...p, ...TAMANO_ESCRITORIO }, [pequeno])).toBe(false);
  });

  it('no se queda tapando contenido si hay un sitio libre, aunque la mejora sea pequeña', () => {
    const esquina = sitio({ viewport: ESCRITORIO, obstaculos: [] });
    // Una franja fina sobre la cabeza: tapa una fila de muestras (1/6), menos que la histéresis.
    const franja: Caja = { x: esquina.x, y: esquina.y, ancho: TAMANO_ESCRITORIO.ancho, alto: 20 };
    const p = sitio({ viewport: ESCRITORIO, obstaculos: [franja], actual: esquina });
    expect(p).not.toEqual(esquina);
    expect(tapa({ ...p, ...TAMANO_ESCRITORIO }, [franja])).toBe(false);
  });

  it('se va si el sitio actual queda tapado', () => {
    const esquina = sitio({ viewport: ESCRITORIO, obstaculos: [] });
    const encima: Caja = { x: esquina.x - 10, y: esquina.y - 10, ancho: 300, alto: 300 };
    expect(sitio({ viewport: ESCRITORIO, obstaculos: [encima], actual: esquina })).not.toEqual(esquina);
  });

  it('se recoloca si el sitio actual se sale tras un resize', () => {
    const fuera = { x: 1100, y: 600 };
    const p = sitio({ viewport: MOVIL, obstaculos: [], actual: fuera });
    expect(p.x + TAMANO_MOVIL.ancho).toBeLessThanOrEqual(MOVIL.ancho);
  });

  it('ignora un actual con NaN', () => {
    const p = sitio({ viewport: ESCRITORIO, obstaculos: [], actual: { x: Number.NaN, y: 0 } });
    expect(Number.isFinite(p.x)).toBe(true);
  });
});

/** Cuatro cajas que tapan todo el viewport menos `hueco`. */
function todoMenos(vp: Tamano, hueco: Caja): Caja[] {
  return [
    { x: 0, y: 0, ancho: vp.ancho, alto: hueco.y },
    { x: 0, y: hueco.y + hueco.alto, ancho: vp.ancho, alto: vp.alto - hueco.y - hueco.alto },
    { x: 0, y: hueco.y, ancho: hueco.x, alto: hueco.alto },
    { x: hueco.x + hueco.ancho, y: hueco.y, ancho: vp.ancho - hueco.x - hueco.ancho, alto: hueco.alto },
  ];
}

const caja = (r: { x: number; y: number; escala: number }, vp: Tamano): Caja => {
  const base = tamanoRobot(vp.ancho);
  return { x: r.x, y: r.y, ancho: base.ancho * r.escala, alto: base.alto * r.escala };
};

const ALTO_BARRA_MOVIL = 64;

/**
 * Página sintética: barra fija (móvil: logo y menú en los extremos; escritorio: logo, enlaces y botón),
 * y una columna centrada de renglones de texto con huecos entre secciones. `desplazamiento` simula el scroll.
 */
function pagina(vp: Tamano, desplazamiento: number): Caja[] {
  const cajas: Caja[] = [];
  if (vp.ancho < 1024) {
    cajas.push({ x: 16, y: 10, ancho: 44, alto: 44 }, { x: vp.ancho - 60, y: 10, ancho: 44, alto: 44 });
  } else {
    cajas.push({ x: 32, y: 18, ancho: 120, alto: 36 }, { x: vp.ancho / 2 - 260, y: 24, ancho: 520, alto: 24 }, { x: vp.ancho - 172, y: 16, ancho: 140, alto: 40 });
  }
  const columna = Math.min(1152, vp.ancho);
  const relleno = vp.ancho < 768 ? 16 : 24;
  const x = (vp.ancho - columna) / 2 + relleno;
  const ancho = columna - 2 * relleno;
  const arriba = vp.ancho < 1024 ? ALTO_BARRA_MOVIL : 72;
  for (let y = arriba + 8 - (desplazamiento % 260); y < vp.alto; y += 26) {
    // Cada 260 px, un hueco de 52 px entre secciones.
    const enSeccion = ((y + desplazamiento) % 260 + 260) % 260;
    if (enSeccion > 208) continue;
    if (y + 20 <= arriba) continue;
    cajas.push({ x, y: Math.max(y, arriba), ancho, alto: 20 });
  }
  return cajas;
}

describe('tapa: comprobación exacta (falla 8)', () => {
  const robot: Caja = { x: 0, y: 0, ancho: 100, alto: 100 };

  it('detecta un renglón fino que cae entre las muestras de la rejilla', () => {
    const renglon: Caja = { x: -10, y: 30, ancho: 200, alto: 4 };
    expect(solape(robot, [renglon])).toBe(0);
    expect(tapa(robot, [renglon])).toBe(true);
  });

  it('no cuenta obstáculos vacíos, fuera o que solo tocan el borde', () => {
    expect(tapa(robot, [])).toBe(false);
    expect(tapa(robot, [{ x: 0, y: 0, ancho: 0, alto: 50 }])).toBe(false);
    expect(tapa(robot, [{ x: 100, y: 0, ancho: 40, alto: 40 }])).toBe(false);
    expect(tapa(robot, [{ x: 300, y: 300, ancho: 40, alto: 40 }])).toBe(false);
  });
});

describe('elegirSitio: nunca tapa contenido (falla 8)', () => {
  it('las escalas bajan hasta un tamaño que sigue siendo un objetivo táctil de 44 px', () => {
    for (const ancho of [320, 375, 768, 1280]) {
      const escalas = escalasRobot(ancho);
      expect(escalas[0]).toBe(1);
      for (let i = 1; i < escalas.length; i++) expect(escalas[i]).toBeLessThan(escalas[i - 1]);
      const minimo = caja({ x: 0, y: 0, escala: escalas[escalas.length - 1] }, { ancho, alto: 800 });
      expect(minimo.ancho).toBeGreaterThanOrEqual(44);
      expect(minimo.alto).toBeGreaterThanOrEqual(44);
      expect(minimo.ancho).toBeCloseTo(TAMANO_MINIMO.ancho, 0);
    }
  });

  it('si a tamaño completo no cabe en ningún sitio libre, se achica', () => {
    const vp = MOVIL;
    const escalas = escalasRobot(vp.ancho);
    const medio = escalas[1];
    const t = { ancho: TAMANO_MOVIL.ancho * medio, alto: TAMANO_MOVIL.alto * medio };
    // Hueco justo para el tamaño intermedio en la esquina inferior derecha.
    const hueco: Caja = { x: vp.ancho - MARGEN_BORDE - t.ancho - 1, y: vp.alto - MARGEN_BORDE - t.alto - 1, ancho: t.ancho + 2, alto: t.alto + 2 };
    const r = elegirSitio({ viewport: vp, obstaculos: todoMenos(vp, hueco) });
    expect(r.acoplado).toBe(false);
    expect(r.escala).toBe(medio);
    expect(tapa(caja(r, vp), todoMenos(vp, hueco))).toBe(false);
  });

  it('en móvil, con la página llena de texto, se acopla en el hueco de la barra fija sin tapar el logo ni el menú', () => {
    for (const vp of [{ ancho: 320, alto: 568 }, { ancho: 375, alto: 667 }, { ancho: 430, alto: 932 }]) {
      const obstaculos: Caja[] = [{ x: 16, y: 10, ancho: 44, alto: 44 }, { x: vp.ancho - 60, y: 10, ancho: 44, alto: 44 }];
      for (let y = ALTO_BARRA_MOVIL; y < vp.alto; y += 22) obstaculos.push({ x: 16, y, ancho: vp.ancho - 32, alto: 20 });
      const r = elegirSitio({ viewport: vp, obstaculos });
      const c = caja(r, vp);
      expect(r.acoplado).toBe(false);
      expect(tapa(c, obstaculos)).toBe(false);
      expect(c.y + c.alto).toBeLessThanOrEqual(ALTO_BARRA_MOVIL);
      expect(Math.min(c.ancho, c.alto)).toBeGreaterThanOrEqual(44);
      // Pegado al lado del menú: la esquina superior derecha.
      expect(c.x).toBeGreaterThan(vp.ancho / 2);
    }
  });

  it('a 320 px, donde el rem baja y la barra fija mide 57 px, también cabe en el hueco de la barra', () => {
    // Medido en /: nav 0,0,320,57; el texto empieza justo debajo de la barra.
    const vp = { ancho: 320, alto: 568 };
    const barra = 57;
    const obstaculos: Caja[] = [{ x: 14, y: 9, ancho: 39, alto: 39 }, { x: 267, y: 9, ancho: 39, alto: 39 }];
    for (let y = barra; y < vp.alto; y += 22) obstaculos.push({ x: 14, y, ancho: vp.ancho - 28, alto: 17 });
    const r = elegirSitio({ viewport: vp, obstaculos });
    const c = caja(r, vp);
    expect(r.acoplado).toBe(false);
    expect(tapa(c, obstaculos)).toBe(false);
    expect(c.y + c.alto).toBeLessThanOrEqual(barra);
    expect(Math.min(c.ancho, c.alto)).toBeGreaterThanOrEqual(44);
  });

  it('barrido de 320 a 1440 px y varias alturas de scroll: en reposo no tapa nada y no se sale', () => {
    const anchos: Array<[number, number]> = [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1280, 800], [1440, 900]];
    for (const [ancho, alto] of anchos) {
      const vp = { ancho, alto };
      let actual: { x: number; y: number } | null = null;
      let escala: number | undefined;
      for (let d = 0; d < 2600; d += 130) {
        const obstaculos = pagina(vp, d);
        const r = elegirSitio({ viewport: vp, obstaculos, actual, escala });
        const c = caja(r, vp);
        expect({ ancho, d, acoplado: r.acoplado }).toEqual({ ancho, d, acoplado: false });
        expect({ ancho, d, tapa: tapa(c, obstaculos) }).toEqual({ ancho, d, tapa: false });
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.ancho).toBeLessThanOrEqual(ancho);
        expect(c.y + c.alto).toBeLessThanOrEqual(alto);
        actual = { x: r.x, y: r.y };
        escala = r.escala;
      }
    }
  });

  it('histéresis: si su sitio sigue libre no se mueve ni cambia de tamaño', () => {
    const escalas = escalasRobot(MOVIL.ancho);
    const pequeno = escalas[escalas.length - 1];
    const actual = { x: 200, y: MARGEN_MINIMO };
    const r = elegirSitio({ viewport: MOVIL, obstaculos: [], actual, escala: pequeno });
    expect(r).toEqual({ ...actual, escala: pequeno, acoplado: false });
  });

  it('crece otra vez si su sitio se tapa y ahora cabe grande en otro', () => {
    const escalas = escalasRobot(MOVIL.ancho);
    const actual = { x: 200, y: MARGEN_MINIMO };
    const encima: Caja = { x: 0, y: 0, ancho: MOVIL.ancho, alto: 100 };
    const r = elegirSitio({ viewport: MOVIL, obstaculos: [encima], actual, escala: escalas[escalas.length - 1] });
    expect(r.escala).toBe(1);
    expect(tapa(caja(r, MOVIL), [encima])).toBe(false);
  });

  it('sin ningún sitio libre se acopla a la esquina inferior derecha con el tamaño mínimo, dentro de la pantalla', () => {
    for (const vp of [MOVIL, ESCRITORIO]) {
      const todo: Caja = { x: 0, y: 0, ancho: vp.ancho, alto: vp.alto };
      const r = elegirSitio({ viewport: vp, obstaculos: [todo] });
      const escalas = escalasRobot(vp.ancho);
      const c = caja(r, vp);
      expect(r.acoplado).toBe(true);
      expect(r.escala).toBe(escalas[escalas.length - 1]);
      expect(c.x + c.ancho).toBeCloseTo(vp.ancho - MARGEN_BORDE, 5);
      expect(c.y + c.alto).toBeCloseTo(vp.alto - MARGEN_BORDE, 5);
    }
  });
});

describe('puntoCentro con tamaño', () => {
  it('centra la caja del tamaño dado', () => {
    const t: Tamano = { ancho: 100, alto: 50 };
    expect(puntoCentro(ESCRITORIO, t)).toEqual({ x: (ESCRITORIO.ancho - 100) / 2, y: (ESCRITORIO.alto - 50) / 2 });
  });
});

describe('elegirPaseo', () => {
  const azarFijo = (v: number) => () => v;

  it('tras pasear, recolocar (scroll) lo deja en el sitio nuevo si sigue libre', () => {
    for (let i = 0; i < 10; i++) {
      const origen = sitio({ viewport: ESCRITORIO, obstaculos: [] });
      const nuevo = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual: origen, azar: azarFijo(i / 10) });
      expect(nuevo).not.toBeNull();
      const { x, y, escala } = nuevo!;
      expect(sitio({ viewport: ESCRITORIO, obstaculos: [], actual: { x, y }, escala })).toEqual({ x, y });
    }
  });

  it('en escritorio sin obstáculos acaba visitando ambos lados y varias alturas', () => {
    const vistos = new Set<string>();
    let actual = sitio({ viewport: ESCRITORIO, obstaculos: [] });
    for (let i = 0; i < 40; i++) {
      actual = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual, azar: azarFijo((i * 0.37) % 1) }) ?? actual;
      vistos.add(`${actual.x < ESCRITORIO.ancho / 2 ? 'izq' : 'der'}:${Math.round(actual.y)}`);
    }
    const lados = new Set([...vistos].map((k) => k.split(':')[0]));
    expect(lados).toEqual(new Set(['izq', 'der']));
    expect(vistos.size).toBeGreaterThanOrEqual(4);
  });

  it('nunca devuelve el sitio actual', () => {
    const actual = sitio({ viewport: ESCRITORIO, obstaculos: [] });
    for (const v of [0, 0.25, 0.5, 0.99]) {
      const p = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [], actual, azar: azarFijo(v) });
      expect(p).not.toBeNull();
      expect(p).not.toEqual(actual);
    }
  });

  it('solo pasea a sitios libres: no se posa sobre el contenido', () => {
    // Columna derecha entera ocupada: el paseo se queda en el margen izquierdo.
    const columna: Caja = { x: ESCRITORIO.ancho / 2, y: 0, ancho: ESCRITORIO.ancho / 2, alto: ESCRITORIO.alto };
    const actual = sitio({ viewport: ESCRITORIO, obstaculos: [columna] });
    for (const v of [0, 0.3, 0.6, 0.99]) {
      const p = elegirPaseo({ viewport: ESCRITORIO, obstaculos: [columna], actual, azar: azarFijo(v) });
      expect(p).not.toBeNull();
      expect(p!.x).toBeLessThan(ESCRITORIO.ancho / 2);
      expect(tapa({ ...p!, ...TAMANO_ESCRITORIO }, [columna])).toBe(false);
    }
  });

  it('solo pasea a sitios exactamente libres: ni un renglón fino entre muestras', () => {
    const renglones: Caja[] = [];
    for (let y = 0; y < ESCRITORIO.alto; y += 30) renglones.push({ x: 0, y, ancho: ESCRITORIO.ancho / 2, alto: 3 });
    const actual = sitio({ viewport: ESCRITORIO, obstaculos: renglones });
    for (const v of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) {
      const p = elegirPaseo({ viewport: ESCRITORIO, obstaculos: renglones, actual, azar: azarFijo(v) });
      expect(p).not.toBeNull();
      expect(tapa(caja(p!, ESCRITORIO), renglones)).toBe(false);
    }
  });

  it('se queda quieto si no hay otro sitio libre', () => {
    const todo: Caja = { x: 0, y: 0, ancho: ESCRITORIO.ancho, alto: ESCRITORIO.alto };
    const actual = sitio({ viewport: ESCRITORIO, obstaculos: [todo] });
    expect(elegirPaseo({ viewport: ESCRITORIO, obstaculos: [todo], actual, azar: azarFijo(0.5) })).toBeNull();
  });

  it('en móvil no pasea: el robot pequeño se queda en su esquina', () => {
    const actual = sitio({ viewport: MOVIL, obstaculos: [] });
    expect(elegirPaseo({ viewport: MOVIL, obstaculos: [], actual, azar: azarFijo(0.5) })).toBeNull();
  });

  it('tolera un azar fuera de rango', () => {
    const actual = sitio({ viewport: ESCRITORIO, obstaculos: [] });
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
