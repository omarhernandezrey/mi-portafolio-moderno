/**
 * Dónde se posa el robot acompañante: lógica pura, sin DOM.
 *
 * Se evalúan unos pocos sitios candidatos (márgenes laterales a varias alturas y esquinas
 * inferiores; en móvil solo las esquinas) y se elige el que menos tapa el contenido visible.
 * El solape se mide muestreando una rejilla de puntos dentro de la caja del robot: así un
 * texto dentro de un enlace dentro de una tarjeta cuenta una sola vez.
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
/** Alturas (fracción del alto libre) de los candidatos laterales en escritorio. */
const ALTURAS_LATERALES = [0.2, 0.45, 0.7] as const;
/** Puntos por lado de la rejilla de muestreo. */
const MUESTRAS = 6;
/** Peso de la distancia recorrida (fracción de la diagonal) frente al solape (0..1). */
export const PESO_DISTANCIA = 0.15;
/** Ventaja de quedarse donde está: evita saltos por diferencias pequeñas. */
export const HISTERESIS = 0.12;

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

/** Esquina superior izquierda que deja al robot en el centro del viewport. */
export function puntoCentro(viewport: Tamano): Punto {
  const { ancho, alto } = tamanoRobot(viewport.ancho);
  return {
    x: Math.max(MARGEN_BORDE, (finito(viewport.ancho) - ancho) / 2),
    y: Math.max(MARGEN_BORDE, (finito(viewport.alto) - alto) / 2),
  };
}

/** Esquinas superiores izquierdas de los sitios donde puede posarse el robot. */
export function candidatos(viewport: Tamano): Punto[] {
  const { ancho, alto } = tamanoRobot(viewport.ancho);
  const izquierda = MARGEN_BORDE;
  const derecha = Math.max(MARGEN_BORDE, finito(viewport.ancho) - ancho - MARGEN_BORDE);
  const abajo = Math.max(MARGEN_BORDE, finito(viewport.alto) - alto - MARGEN_BORDE);
  const esquinas: Punto[] = [
    { x: derecha, y: abajo },
    { x: izquierda, y: abajo },
  ];
  if (esMovil(viewport.ancho)) return esquinas;
  const libre = Math.max(0, abajo - MARGEN_BORDE);
  const laterales = ALTURAS_LATERALES.flatMap((f) => {
    const y = MARGEN_BORDE + libre * f;
    return [
      { x: derecha, y },
      { x: izquierda, y },
    ];
  });
  return [...esquinas, ...laterales];
}

function contiene(c: Caja, x: number, y: number): boolean {
  return x >= c.x && x <= c.x + c.ancho && y >= c.y && y <= c.y + c.alto;
}

/** Fracción (0..1) de la caja tapada por algún obstáculo. */
export function solape(caja: Caja, obstaculos: readonly Caja[]): number {
  const relevantes = obstaculos.filter(
    (o) => o.ancho > 0 && o.alto > 0 && o.x < caja.x + caja.ancho && o.x + o.ancho > caja.x && o.y < caja.y + caja.alto && o.y + o.alto > caja.y,
  );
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
}

function dentro(p: Punto, t: Tamano, viewport: Tamano): boolean {
  return p.x >= 0 && p.y >= 0 && p.x + t.ancho <= viewport.ancho && p.y + t.alto <= viewport.alto;
}

/**
 * Elige la esquina superior izquierda de la caja del robot: menor solape con el contenido,
 * penalizando la distancia al sitio actual y con histéresis a favor de quedarse.
 */
export function elegirPosicion({ viewport, obstaculos, actual }: EntradaPosicion): Punto {
  const vp: Tamano = { ancho: Math.max(0, finito(viewport.ancho)), alto: Math.max(0, finito(viewport.alto)) };
  const t = tamanoRobot(vp.ancho);
  const lista = candidatos(vp);
  const origen = actual && Number.isFinite(actual.x) && Number.isFinite(actual.y) ? actual : null;
  const diagonal = Math.hypot(vp.ancho, vp.alto) || 1;

  const puntuar = (p: Punto): number => {
    const tapado = solape({ ...p, ...t }, obstaculos);
    const distancia = origen ? Math.hypot(p.x - origen.x, p.y - origen.y) / diagonal : 0;
    return tapado + PESO_DISTANCIA * distancia;
  };

  let mejor = lista[0];
  let mejorPuntos = puntuar(mejor);
  for (const p of lista.slice(1)) {
    const puntos = puntuar(p);
    if (puntos < mejorPuntos) {
      mejor = p;
      mejorPuntos = puntos;
    }
  }
  // Quedarse solo compensa si el sitio actual sigue dentro de la pantalla.
  if (origen && dentro(origen, t, vp) && puntuar(origen) - HISTERESIS <= mejorPuntos) return origen;
  return mejor;
}

/** Solape máximo (0..1) para que un sitio cuente como libre al pasear. */
export const SOLAPE_PASEO = 0.02;
/** Distancia mínima (px) para que un paseo sea un cambio de sitio visible. */
const DISTANCIA_PASEO = 48;

export interface EntradaPaseo extends EntradaPosicion {
  actual: Punto | null;
  /** Fuente de azar en [0, 1) (inyectable para los tests). */
  azar: () => number;
}

/**
 * Paseo: en reposo, el robot no se queda siempre en el mejor sitio, sino que vuela a otro sitio
 * libre elegido al azar (los dos márgenes, a varias alturas, y las esquinas). Nunca se posa sobre
 * contenido. En móvil no pasea: el robot pequeño cambiando de esquina distraería. Devuelve `null`
 * si no hay otro sitio libre.
 */
export function elegirPaseo({ viewport, obstaculos, actual, azar }: EntradaPaseo): Punto | null {
  const vp: Tamano = { ancho: Math.max(0, finito(viewport.ancho)), alto: Math.max(0, finito(viewport.alto)) };
  if (esMovil(vp.ancho)) return null;
  const t = tamanoRobot(vp.ancho);
  const origen = actual && Number.isFinite(actual.x) && Number.isFinite(actual.y) ? actual : null;
  const libres = candidatos(vp).filter(
    (p) =>
      solape({ ...p, ...t }, obstaculos) <= SOLAPE_PASEO &&
      (!origen || Math.hypot(p.x - origen.x, p.y - origen.y) >= DISTANCIA_PASEO),
  );
  if (libres.length === 0) return null;
  const r = finito(azar());
  const fraccion = Math.min(Math.max(r - Math.floor(r), 0), 0.999999);
  return libres[Math.floor(fraccion * libres.length)];
}
