import type { Caja } from '@/lib/robot/companion/elegirPosicion';

/**
 * Controles y medios que el robot no debe tapar (su caja entera cuenta). El texto se mide aparte, renglón a
 * renglón: la caja de un párrafo o de una barra fija incluye márgenes vacíos donde el robot sí cabe (falla 8:
 * en móvil, el hueco de la barra entre el logo y el menú).
 */
const SELECTOR_CONTROLES =
  'a[href],button,input,textarea,select,summary,img,video,iframe,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="img"]';
/** Medios: los únicos que pueden ser un fondo. Un enlace o un botón cuenta siempre, por grande que sea (falla 8:
 * la tarjeta de portada del blog, que es un enlace, ocupaba más del 60 % de la pantalla y el robot se posaba encima). */
const SELECTOR_MEDIOS = 'img,video,iframe,[role="img"]';
/** Texto que no se ve o no es contenido. */
const SELECTOR_IGNORADO = '[aria-hidden="true"],script,style,noscript,template';
/** Barras que pueden quedarse fijas encima del contenido (la de navegación, con fondo casi opaco y desenfoque). */
const SELECTOR_BARRAS = 'header,nav,[role="banner"],[role="navigation"]';
/** Un medio que ocupa más que esto del viewport es un fondo, no contenido. */
const FRACCION_FONDO = 0.6;
/** Tope de cajas por pasada: acota el coste de la búsqueda de sitio en páginas muy densas. */
const MAX_CAJAS = 2000;

/** Lo que hace falta de un `DOMRect` (sin depender de su constructor). */
interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface Vista {
  vw: number;
  vh: number;
  areaFondo: number;
}

function enVista(r: Rect, v: Vista): boolean {
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < v.vh && r.left < v.vw;
}

/** ¿Se ve? `visibility: hidden` (p. ej. el menú móvil cerrado) no tapa nada. La opacidad no se mira a propósito:
 * el contenido que aparece con un fundido al entrar en pantalla cuenta desde antes de verse. */
function visible(el: Element, cache: Map<Element, boolean>): boolean {
  const previo = cache.get(el);
  if (previo !== undefined) return previo;
  const valor = !el.closest(SELECTOR_IGNORADO) && (typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true }));
  cache.set(el, valor);
  return valor;
}

interface Barra {
  el: Element;
  r: Rect;
}

/** Barras fijas (o pegadas) visibles: lo que pasa por debajo de ellas no se lee y no cuenta. */
function barrasFijas(excluir: HTMLElement | null, v: Vista, cache: Map<Element, boolean>): Barra[] {
  const barras: Barra[] = [];
  for (const el of Array.from(document.querySelectorAll(SELECTOR_BARRAS))) {
    if (excluir?.contains(el)) continue;
    const posicion = getComputedStyle(el).position;
    if (posicion !== 'fixed' && posicion !== 'sticky') continue;
    const r = el.getBoundingClientRect();
    if (enVista(r, v) && visible(el, cache)) barras.push({ el, r });
  }
  return barras;
}

/**
 * Lo que se ve de una caja: primero se recorta al viewport y después a las barras fijas que la cubren de lado a lado
 * (arriba o abajo). Recortar antes al viewport importa: una tarjeta que empieza por encima de la pantalla y pasa bajo
 * la barra no debe contar en el hueco de la barra (falla 8, 390 px en /blog). `null` si no se ve nada.
 */
function recortar(r: Rect, padre: Element, barras: readonly Barra[], v: Vista): Rect | null {
  const izquierda = Math.max(r.left, 0);
  const derecha = Math.min(r.right, v.vw);
  let arriba = Math.max(r.top, 0);
  let abajo = Math.min(r.bottom, v.vh);
  for (const b of barras) {
    if (b.el.contains(padre) || b.r.left > izquierda || b.r.right < derecha) continue;
    if (b.r.top <= arriba && b.r.bottom > arriba) arriba = Math.min(abajo, b.r.bottom);
    if (b.r.bottom >= abajo && b.r.top < abajo) abajo = Math.max(arriba, b.r.top);
  }
  if (abajo - arriba <= 0 || derecha - izquierda <= 0) return null;
  return { left: izquierda, right: derecha, width: derecha - izquierda, top: arriba, bottom: abajo, height: abajo - arriba };
}

/**
 * Cajas (px de viewport) del contenido visible —cada renglón de texto, cada control y cada imagen—, sin contar
 * `excluir` (el propio robot y su chat).
 */
export function medirObstaculos(excluir: HTMLElement | null): Caja[] {
  if (typeof document === 'undefined' || !document.body) return [];
  const v: Vista = { vw: window.innerWidth, vh: window.innerHeight, areaFondo: window.innerWidth * window.innerHeight * FRACCION_FONDO };
  const cache = new Map<Element, boolean>();
  const cajas: Caja[] = [];
  const agregar = (r: Rect) => cajas.push({ x: r.left, y: r.top, ancho: r.width, alto: r.height });

  const barras = barrasFijas(excluir, v, cache);
  for (const el of Array.from(document.querySelectorAll(SELECTOR_CONTROLES))) {
    if (cajas.length >= MAX_CAJAS) return cajas;
    if (excluir?.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (!enVista(r, v) || !visible(el, cache)) continue;
    // El fondo se decide por la caja entera, no por lo que se ve: no deja de serlo al desplazar la página.
    if (r.width * r.height > v.areaFondo && el.matches(SELECTOR_MEDIOS)) continue;
    const visibleDelControl = recortar(r, el, barras, v);
    if (visibleDelControl) agregar(visibleDelControl);
  }

  const rango = document.createRange();
  const recorrido = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let nodo = recorrido.nextNode(); nodo; nodo = recorrido.nextNode()) {
    if (cajas.length >= MAX_CAJAS) break;
    const padre = nodo.parentElement;
    if (!padre || !nodo.textContent?.trim() || excluir?.contains(padre)) continue;
    // Descarte barato antes de pedir los renglones: el padre entero fuera de pantalla.
    if (!enVista(padre.getBoundingClientRect(), v) || !visible(padre, cache)) continue;
    rango.selectNodeContents(nodo);
    for (const r of Array.from(rango.getClientRects())) {
      if (!enVista(r, v)) continue;
      const visibleDelRenglon = recortar(r, padre, barras, v);
      if (visibleDelRenglon) agregar(visibleDelRenglon);
    }
  }
  rango.detach?.();
  return cajas;
}
