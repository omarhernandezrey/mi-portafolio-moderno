import type { Caja } from '@/lib/robot/companion/elegirPosicion';

/** Lo que el robot no debe tapar: texto, medios y controles. */
const SELECTOR =
  'h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,pre,code,table,figure,img,picture,video,iframe,svg,canvas,button,a,input,textarea,select,label,[role="button"],[role="link"]';
/** Barras fijas que siempre cuentan como contenido. */
const SELECTOR_BARRAS = 'header,nav,[role="banner"],[role="navigation"]';
/** Un elemento que ocupa más que esto del viewport es un fondo, no contenido. */
const FRACCION_FONDO = 0.6;
/** Tope de cajas visibles por pasada (el muestreo de `solape` crece con ellas). */
const MAX_CAJAS = 600;

/**
 * Cajas (px de viewport) del contenido visible, sin contar `excluir` (el propio robot y su chat).
 * Se busca dentro de `<main>` cuando existe; si no (portada), en todo el documento.
 */
export function medirObstaculos(excluir: HTMLElement | null): Caja[] {
  if (typeof document === 'undefined') return [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const areaFondo = vw * vh * FRACCION_FONDO;
  const raiz: ParentNode = document.querySelector('main') ?? document.body;
  // Barras primero: siempre cuentan. El tope se aplica a lo visible, no al orden del DOM,
  // para no dejar sin medir lo que está en pantalla en páginas largas.
  const elementos = [
    ...Array.from(document.querySelectorAll<HTMLElement>(SELECTOR_BARRAS)),
    ...Array.from(raiz.querySelectorAll<HTMLElement>(SELECTOR)),
  ];
  const cajas: Caja[] = [];
  for (const el of elementos) {
    if (cajas.length >= MAX_CAJAS) break;
    if (excluir?.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
    if (r.width * r.height > areaFondo) continue;
    cajas.push({ x: r.left, y: r.top, ancho: r.width, alto: r.height });
  }
  return cajas;
}
