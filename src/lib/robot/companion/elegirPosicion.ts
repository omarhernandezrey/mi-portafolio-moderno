/**
 * Dónde se posa el robot acompañante: lógica pura, sin DOM.
 *
 * Regla (falla 8): en reposo el robot nunca tapa texto ni controles. Se prueban sitios pegados a los
 * bordes (esquinas, márgenes laterales, fila inferior y fila superior, que en móvil es el hueco de la
 * barra fija entre el logo y el menú) con una comprobación exacta de rectángulos (`tapa`). Si a tamaño
 * completo no hay ninguno libre, el robot se achica por escalones hasta un mínimo que sigue siendo un
 * objetivo táctil de 44 px; si ni así, se acopla a la esquina inferior derecha con ese tamaño mínimo.
 *
 * Coordenadas en px de viewport (como `getBoundingClientRect`), origen arriba a la izquierda.
 */

export interface Punto {
  x: number;
  y: number;
}

export interface Tamano {
  ancho: number;
  alto: number;
}

export interface Caja extends Punto, Tamano {}

/** Por debajo de este ancho de viewport el robot es pequeño y solo usa las esquinas inferiores. */
export const ANCHO_MOVIL = 768;
export const TAMANO_ESCRITORIO: Tamano = { ancho: 140, alto: 176 };
export const TAMANO_MOVIL: Tamano = { ancho: 76, alto: 96 };
/** Separación (px) del borde del viewport. */
export const MARGEN_BORDE = 16;
/**
 * Separación mínima (px) cuando con la de siempre no hay sitio. Con el tamaño mínimo (56 px de alto)
 * deja al robot dentro de la barra fija móvil de 65 px.
 */
export const MARGEN_MINIMO = 4;
/**
 * Separación de la fila superior en móvil cuando ni con `MARGEN_MINIMO` cabe: a 320 px el rem baja y la barra
 * fija mide 57 px, y el robot mínimo, 56 (falla 8).
 */
export const MARGEN_RAS = 1;
/** Tamaño mínimo en reposo: nunca por debajo de un objetivo táctil de 44 px (con la proporción del robot). */
export const TAMANO_MINIMO: Tamano = { ancho: 44, alto: (44 * TAMANO_MOVIL.alto) / TAMANO_MOVIL.ancho };
/** Escalones intermedios entre el tamaño completo y el mínimo (se usan los que quedan por encima de él). */
const ESCALAS_INTERMEDIAS = [0.78, 0.6, 0.45] as const;
/** Paso (px) entre candidatos a lo largo de cada borde. */
const PASO = 16;
/** Puntos por lado de la rejilla de muestreo de `solape`. */
const MUESTRAS = 6;
/** Peso del orden de preferencia (esquina inferior derecha primero) frente a la distancia recorrida. */
const PESO_ORDEN = 0.03;

const finito = (n: number, defecto = 0): number => (Number.isFinite(n) ? n : defecto);

export function esMovil(anchoViewport: number): boolean {
  return finito(anchoViewport) < ANCHO_MOVIL;
}

export function tamanoRobot(anchoViewport: number): Tamano {
  return esMovil(anchoViewport) ? TAMANO_MOVIL : TAMANO_ESCRITORIO;
}

/**
 * Desde este ancho (el `lg` de Tailwind) el chat se abre en el centro de la pantalla: el robot
 * vuela allí y acerca la tablet. Por debajo, el chat ocupa la pantalla completa.
 */
export const ANCHO_CHAT_CENTRADO = 1024;

export function chatCentrado(anchoViewport: number): boolean {
  return finito(anchoViewport) >= ANCHO_CHAT_CENTRADO;
}

/**
 * Teléfonos y tablets en vertical: el chat ocupa la pantalla y el robot presenta la tablet en
 * retrato (clips `*_Vertical`). En escritorio y apaisado todo sigue como antes.
 */
export function chatVertical(anchoViewport: number, altoViewport: number): boolean {
  if (!Number.isFinite(anchoViewport) || !Number.isFinite(altoViewport)) return false;
  return !chatCentrado(anchoViewport) && altoViewport > anchoViewport;
}

/**
 * Orientación de la tablet tras un cambio de viewport. Se recalcula con cada medida (así un
 * resize intermedio de iOS o una ventana estrecha que solo cambia de alto se corrigen), salvo con
 * el teclado virtual abierto y el ancho intacto: el teclado solo reduce el alto y no debe girar la
 * tablet a mitad de la conversación. Girar el aparato cambia el ancho y sí recalcula.
 */
export function orientacionChat(previo: boolean, anchoPrevio: number, ancho: number, alto: number, tecladoAbierto: boolean): boolean {
  if (tecladoAbierto && ancho === anchoPrevio) return previo;
  return chatVertical(ancho, alto);
}

/** Esquina superior izquierda que deja una caja de tamaño `t` (el robot, por defecto) en el centro del viewport. */
export function puntoCentro(viewport: Tamano, t: Tamano = tamanoRobot(viewport.ancho)): Punto {
  return {
    x: Math.max(MARGEN_BORDE, (finito(viewport.ancho) - finito(t.ancho)) / 2),
    y: Math.max(MARGEN_BORDE, (finito(viewport.alto) - finito(t.alto)) / 2),
  };
}

/**
 * Escalas del robot en reposo, de mayor a menor. La última deja la caja en `TAMANO_MINIMO`.
 * Móvil: 76×96 → 59×75 → 44×56. Escritorio: 140×176 → 109×137 → 84×106 → 63×79 → 44×56.
 */
export function escalasRobot(anchoViewport: number): number[] {
  const base = tamanoRobot(anchoViewport);
  const minima = Math.max(TAMANO_MINIMO.ancho / base.ancho, TAMANO_MINIMO.alto / base.alto);
  // Sin escalones casi iguales al mínimo: no se notan y solo alargan la búsqueda.
  return [1, ...ESCALAS_INTERMEDIAS.filter((e) => e > minima + 0.05), minima];
}

function conEscala(base: Tamano, escala: number): Tamano {
  return { ancho: base.ancho * escala, alto: base.alto * escala };
}

type Zona = 'esquina' | 'lateral' | 'fila';
interface Candidato extends Punto {
  zona: Zona;
  /** Con el margen de siempre (los que usa el paseo). */
  holgado: boolean;
}

/** Sitios para una caja de tamaño `t`, en orden de preferencia. */
function candidatosDe(viewport: Tamano, t: Tamano): Candidato[] {
  const vw = Math.max(0, finito(viewport.ancho));
  const vh = Math.max(0, finito(viewport.alto));
  const lista: Candidato[] = [];
  // En móvil solo esquinas y fila superior: los márgenes y la fila inferior son huecos que se mueven con el
  // scroll y harían saltar al robot de uno a otro; el hueco de la barra fija no se mueve.
  const movil = esMovil(vw);
  const serie = (margen: number, holgado: boolean) => {
    const izquierda = margen;
    const derecha = Math.max(margen, vw - t.ancho - margen);
    const abajo = Math.max(margen, vh - t.alto - margen);
    if (holgado) lista.push({ x: derecha, y: abajo, zona: 'esquina', holgado }, { x: izquierda, y: abajo, zona: 'esquina', holgado });
    if (movil) return;
    // Márgenes laterales, de abajo arriba.
    for (let y = abajo - PASO; y >= margen; y -= PASO) {
      lista.push({ x: derecha, y, zona: 'lateral', holgado }, { x: izquierda, y, zona: 'lateral', holgado });
    }
    if (!holgado) lista.push({ x: derecha, y: abajo, zona: 'esquina', holgado }, { x: izquierda, y: abajo, zona: 'esquina', holgado });
    // Fila inferior, de derecha a izquierda.
    for (let x = derecha - PASO; x > izquierda; x -= PASO) lista.push({ x, y: abajo, zona: 'fila', holgado });
  };
  serie(MARGEN_BORDE, true);
  // Fila superior pegada al borde: en móvil, el hueco de la barra fija entre el logo y el menú.
  for (const margen of movil ? [MARGEN_MINIMO, MARGEN_RAS] : [MARGEN_MINIMO]) {
    const derechaMin = Math.max(margen, vw - t.ancho - margen);
    for (let x = derechaMin; x >= margen; x -= PASO) lista.push({ x, y: margen, zona: 'fila', holgado: false });
  }
  if (!movil) serie(MARGEN_MINIMO, false);
  return lista;
}

/** Esquinas superiores izquierdas de los sitios donde puede posarse el robot (por defecto, a tamaño completo). */
export function candidatos(viewport: Tamano, t: Tamano = tamanoRobot(viewport.ancho)): Punto[] {
  return candidatosDe(viewport, t).map(({ x, y }) => ({ x, y }));
}

function contiene(c: Caja, x: number, y: number): boolean {
  return x >= c.x && x <= c.x + c.ancho && y >= c.y && y <= c.y + c.alto;
}

function corta(a: Caja, o: Caja): boolean {
  return o.ancho > 0 && o.alto > 0 && o.x < a.x + a.ancho && o.x + o.ancho > a.x && o.y < a.y + a.alto && o.y + o.alto > a.y;
}

/** ¿La caja tapa algún obstáculo, aunque sea un renglón fino? Comprobación exacta (solo tocar el borde no cuenta). */
export function tapa(caja: Caja, obstaculos: readonly Caja[]): boolean {
  return obstaculos.some((o) => corta(caja, o));
}

/** Fracción (0..1) de la caja tapada por algún obstáculo, por muestreo. Solo para elegir el mal menor. */
export function solape(caja: Caja, obstaculos: readonly Caja[]): number {
  const relevantes = obstaculos.filter((o) => corta(caja, o));
  if (relevantes.length === 0) return 0;
  let tapados = 0;
  for (let i = 0; i < MUESTRAS; i++) {
    const x = caja.x + (caja.ancho * (i + 0.5)) / MUESTRAS;
    for (let j = 0; j < MUESTRAS; j++) {
      const y = caja.y + (caja.alto * (j + 0.5)) / MUESTRAS;
      if (relevantes.some((o) => contiene(o, x, y))) tapados++;
    }
  }
  return tapados / (MUESTRAS * MUESTRAS);
}

export interface EntradaPosicion {
  viewport: Tamano;
  obstaculos: readonly Caja[];
  /** Dónde está ahora (esquina superior izquierda). `null` al arrancar. */
  actual?: Punto | null;
  /** Escala con la que está ahora (1 si se omite). */
  escala?: number;
}

/** Sitio elegido: esquina superior izquierda y escala de la caja del robot. */
export interface Sitio extends Punto {
  escala: number;
  /** Sin ningún sitio libre: esquina inferior derecha (o la menos tapada) con el tamaño mínimo. */
  acoplado: boolean;
}

function dentro(p: Punto, t: Tamano, viewport: Tamano): boolean {
  return p.x >= 0 && p.y >= 0 && p.x + t.ancho <= viewport.ancho && p.y + t.alto <= viewport.alto;
}

function normalizar(viewport: Tamano): Tamano {
  return { ancho: Math.max(0, finito(viewport.ancho)), alto: Math.max(0, finito(viewport.alto)) };
}

function origenValido(actual: Punto | null | undefined): Punto | null {
  return actual && Number.isFinite(actual.x) && Number.isFinite(actual.y) ? actual : null;
}

/** El candidato más cercano a `origen` (o el primero en preferencia, sin origen). */
function masCercano<T extends Punto>(lista: readonly T[], origen: Punto | null, diagonal: number, coste: (p: T) => number = () => 0): T {
  let mejor = lista[0];
  let mejorCoste = Number.POSITIVE_INFINITY;
  lista.forEach((p, i) => {
    const distancia = origen ? Math.hypot(p.x - origen.x, p.y - origen.y) / diagonal : 0;
    const c = coste(p) + distancia + (PESO_ORDEN * i) / lista.length;
    if (c < mejorCoste) {
      mejor = p;
      mejorCoste = c;
    }
  });
  return mejor;
}

/**
 * Elige dónde se posa el robot y con qué tamaño. Si su sitio actual sigue libre, se queda (sin cambiar de
 * tamaño: no se mueve sin necesidad). Si no, el mayor tamaño que tenga algún sitio libre y, entre esos, el
 * más cercano. Sin ningún sitio libre, se acopla con el tamaño mínimo donde menos tape.
 */
export function elegirSitio({ viewport, obstaculos, actual, escala }: EntradaPosicion): Sitio {
  const vp = normalizar(viewport);
  const base = tamanoRobot(vp.ancho);
  const escalas = escalasRobot(vp.ancho);
  const origen = origenValido(actual);
  const escalaActual = Number.isFinite(escala) && (escala as number) > 0 ? (escala as number) : 1;
  const diagonal = Math.hypot(vp.ancho, vp.alto) || 1;

  if (origen) {
    const t = conEscala(base, escalaActual);
    if (dentro(origen, t, vp) && !tapa({ ...origen, ...t }, obstaculos)) return { x: origen.x, y: origen.y, escala: escalaActual, acoplado: false };
  }

  for (const e of escalas) {
    const t = conEscala(base, e);
    const libres = candidatosDe(vp, t).filter((p) => !tapa({ ...p, ...t }, obstaculos));
    if (libres.length > 0) {
      const p = masCercano(libres, origen, diagonal);
      return { x: p.x, y: p.y, escala: e, acoplado: false };
    }
  }

  const minima = escalas[escalas.length - 1];
  const t = conEscala(base, minima);
  const p = masCercano(candidatosDe(vp, t), origen, diagonal, (c) => solape({ ...c, ...t }, obstaculos));
  return { x: p.x, y: p.y, escala: minima, acoplado: true };
}

/** Distancia mínima (px) para que un paseo sea un cambio de sitio visible. */
const DISTANCIA_PASEO = 48;

export interface EntradaPaseo extends EntradaPosicion {
  actual: Punto | null;
  /** Fuente de azar en [0, 1) (inyectable para los tests). */
  azar: () => number;
}

/**
 * Paseo: en reposo, el robot no se queda siempre en el mejor sitio, sino que vuela a otro sitio libre
 * elegido al azar (los dos márgenes, a varias alturas, y las esquinas inferiores), con el mayor tamaño que
 * tenga alguno libre. Nunca se posa sobre contenido. En móvil no pasea: el robot pequeño cambiando de sitio
 * distraería. Devuelve `null` si no hay otro sitio libre.
 */
export function elegirPaseo({ viewport, obstaculos, actual, azar }: EntradaPaseo): Sitio | null {
  const vp = normalizar(viewport);
  if (esMovil(vp.ancho)) return null;
  const base = tamanoRobot(vp.ancho);
  const origen = origenValido(actual);
  for (const e of escalasRobot(vp.ancho)) {
    const t = conEscala(base, e);
    const libres = candidatosDe(vp, t).filter(
      (p) =>
        p.holgado &&
        p.zona !== 'fila' &&
        !tapa({ ...p, ...t }, obstaculos) &&
        (!origen || Math.hypot(p.x - origen.x, p.y - origen.y) >= DISTANCIA_PASEO),
    );
    if (libres.length === 0) continue;
    const r = finito(azar());
    const fraccion = Math.min(Math.max(r - Math.floor(r), 0), 0.999999);
    const p = libres[Math.floor(fraccion * libres.length)];
    return { x: p.x, y: p.y, escala: e, acoplado: false };
  }
  return null;
}
