import type { Caja } from '@/lib/robot/companion/elegirPosicion';

/**
 * Controles y medios que el robot no debe tapar (su caja entera cuenta). El texto se mide aparte, renglón a
 * renglón: la caja de un párrafo o de una barra fija incluye márgenes vacíos donde el robot sí cabe (falla 8:
 * en móvil, el hueco de la barra entre el logo y el menú).
 */
const SELECTOR_CONTROLES =
  'a[href],button,input,textarea,select,summary,img,video,iframe,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="img"]';
/** Texto que no se ve o no es contenido. */
const SELECTOR_IGNORADO = '[aria-hidden="true"],script,style,noscript,template';
/** Barras que pueden quedarse fijas encima del contenido (la de navegación, con fondo casi opaco y desenfoque). */
const SELECTOR_BARRAS = 'header,nav,[role="banner"],[role="navigation"]';
/** Un elemento que ocupa más que esto del viewport es un fondo, no contenido. */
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

/** Recorta un renglón por las barras fijas que lo cubren de lado a lado (arriba o abajo). `null` si queda oculto. */
function recortar(r: Rect, padre: Element, barras: readonly Barra[]): Rect | null {
  let arriba = r.top;
  let abajo = r.bottom;
  for (const b of barras) {
    if (b.el.contains(padre) || b.r.left > r.left || b.r.right < r.right) continue;
    if (b.r.top <= arriba && b.r.bottom > arriba) arriba = Math.min(abajo, b.r.bottom);
    if (b.r.bottom >= abajo && b.r.top < abajo) abajo = Math.max(arriba, b.r.top);
  }
  return abajo - arriba > 0 ? { left: r.left, right: r.right, width: r.width, top: arriba, bottom: abajo, height: abajo - arriba } : null;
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
  const agregar = (r: Rect) => {
    if (enVista(r, v) && r.width * r.height <= v.areaFondo) cajas.push({ x: r.left, y: r.top, ancho: r.width, alto: r.height });
  };

  const barras = barrasFijas(excluir, v, cache);
  for (const el of Array.from(document.querySelectorAll(SELECTOR_CONTROLES))) {
    if (cajas.length >= MAX_CAJAS) return cajas;
    if (excluir?.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (!enVista(r, v) || !visible(el, cache)) continue;
    const visibleDelControl = recortar(r, el, barras);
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
      const visibleDelRenglon = recortar(r, padre, barras);
      if (visibleDelRenglon) agregar(visibleDelRenglon);
    }
  }
  rango.detach?.();
  return cajas;
}
