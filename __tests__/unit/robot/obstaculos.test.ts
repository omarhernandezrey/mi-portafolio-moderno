/**
 * @jest-environment jsdom
 */

/**
 * medirObstaculos (falla 8): qué cajas no debe tapar el robot en reposo. jsdom no calcula layout, así que cada
 * elemento declara su caja de viewport con `data-caja="x,y,ancho,alto"`.
 */
import { medirObstaculos } from '@/components/robot/companion/obstaculos';
import type { Caja } from '@/lib/robot/companion/elegirPosicion';

function fijarViewport(ancho: number, alto: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: ancho });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: alto });
}

function rect(x: number, y: number, ancho: number, alto: number) {
  return { x, y, left: x, top: y, right: x + ancho, bottom: y + alto, width: ancho, height: alto, toJSON: () => ({}) } as DOMRect;
}

beforeAll(() => {
  const original = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const c = this.getAttribute('data-caja');
    if (!c) return original.call(this);
    const [x, y, ancho, alto] = c.split(',').map(Number);
    return rect(x, y, ancho, alto);
  };
  // Sin texto en estas páginas: el rango no devuelve renglones.
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  }
});

afterEach(() => {
  document.body.innerHTML = '';
});

const redondear = (c: Caja) => [c.x, c.y, c.ancho, c.alto].map(Math.round);

describe('medirObstaculos', () => {
  it('lo que empezó por encima del viewport y pasa bajo la barra fija solo cuenta desde la barra (390 px, /blog)', () => {
    fijarViewport(390, 844);
    document.body.innerHTML = `
      <nav style="position: fixed" data-caja="0,0,390,65">
        <button type="button" aria-label="Ir a Inicio" data-caja="20,10,44,44"></button>
        <button type="button" aria-label="Menú" data-caja="326,10,44,44"></button>
      </nav>
      <main><a href="/blog/ensayo" data-caja="20,-144,350,482"></a></main>`;
    const cajas = medirObstaculos(null).map(redondear);
    expect(cajas).toContainEqual([20, 10, 44, 44]);
    expect(cajas).toContainEqual([326, 10, 44, 44]);
    // La tarjeta se ve de la barra (65) a su borde inferior (338): el hueco de la barra queda libre.
    expect(cajas).toContainEqual([20, 65, 350, 273]);
    expect(cajas.some(([, y, , alto]) => y < 65 && y + alto > 54 && alto > 44)).toBe(false);
  });

  it('una tarjeta enlace grande cuenta aunque ocupe más del 60 % del viewport; una imagen de fondo no', () => {
    fijarViewport(375, 667);
    document.body.innerHTML = `
      <a href="/blog/portada" data-caja="16,80,343,560">Ensayo de portada</a>
      <img alt="" src="/fondo.png" data-caja="0,0,375,667" />`;
    const cajas = medirObstaculos(null).map(redondear);
    expect(cajas).toContainEqual([16, 80, 343, 560]);
    expect(cajas).not.toContainEqual([0, 0, 375, 667]);
  });

  it('recorta a lo visible un control que se sale por un lado (carrusel)', () => {
    fijarViewport(375, 667);
    document.body.innerHTML = `
      <nav style="position: sticky" data-caja="0,0,375,64"></nav>
      <a href="/x" data-caja="300,-20,200,100"></a>`;
    const cajas = medirObstaculos(null).map(redondear);
    expect(cajas).toContainEqual([300, 64, 75, 16]);
  });

  it('no cuenta lo que está dentro del elemento excluido (el propio robot)', () => {
    fijarViewport(375, 667);
    document.body.innerHTML = `<div id="robot"><button type="button" data-caja="10,10,44,44"></button></div>`;
    expect(medirObstaculos(document.getElementById('robot'))).toEqual([]);
  });
});
