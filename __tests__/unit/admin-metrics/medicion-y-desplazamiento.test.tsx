/**
 * @jest-environment jsdom
 */

/**
 * Tres menores de la revisión de gráficas:
 *
 * - Antes de medirse, una gráfica se pintaba al ancho supuesto del servidor
 *   (640 px): en un móvil se veía ancha y saltaba al hidratar.
 * - El mapa de contribuciones volvía al final en cada cambio de ancho, aunque
 *   el lector se hubiera desplazado a mirar meses anteriores.
 * - El sparkline del indicador se anunciaba como «Tendencia del indicador»,
 *   sin decir ninguna cifra.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { ContributionHeatmap } from '@/components/admin/metrics/ContributionHeatmap';
import { VelasSemanalesChart } from '@/components/admin/metrics/VelasSemanalesChart';
import { StatCard } from '@/components/admin/ui';
import { serieDePrueba } from './fixtures';

/** `ResizeObserver` de mentira: la prueba decide cuándo «cambia» el ancho. */
let avisarCambioDeAncho: () => void = () => undefined;
let anchoDelContenedor = 0;

class ObservadorDePrueba {
  constructor(alCambiar: () => void) {
    avisarCambioDeAncho = alCambiar;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function conObservador() {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = ObservadorDePrueba;
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ width: anchoDelContenedor, height: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect,
  );
}

afterEach(() => {
  jest.restoreAllMocks();
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  avisarCambioDeAncho = () => undefined;
  anchoDelContenedor = 0;
});

describe('Gráficas — nada se pinta a un ancho supuesto', () => {
  it('en el HTML del servidor la gráfica reserva su hueco sin verse', () => {
    const html = renderToString(<VelasSemanalesChart data={serieDePrueba(90)} />);
    const servidor = document.createElement('div');
    servidor.innerHTML = html;

    const caja = servidor.querySelector('svg[role="img"]')?.parentElement;
    expect(caja).toHaveClass('invisible', 'overflow-hidden');
    // El alto sí se reserva: el SVG sigue en el HTML con su altura.
    expect(servidor.querySelector('svg[role="img"]')).toHaveAttribute('height');
  });

  it('en cuanto se mide, se pinta al ancho real', () => {
    conObservador();
    anchoDelContenedor = 343;
    const { container } = render(<VelasSemanalesChart data={serieDePrueba(90)} />);

    const svg = container.querySelector('svg[role="img"]');
    expect(svg?.parentElement).not.toHaveClass('invisible');
    expect(svg).toHaveAttribute('width', '343');
  });

  it('sin `ResizeObserver` (navegador antiguo) se pinta igualmente', () => {
    const { container } = render(<VelasSemanalesChart data={serieDePrueba(90)} />);

    expect(container.querySelector('svg[role="img"]')?.parentElement).not.toHaveClass('invisible');
  });
});

describe('ContributionHeatmap — el desplazamiento es del lector', () => {
  function montar() {
    conObservador();
    anchoDelContenedor = 300;
    jest.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(1000);
    jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const { container } = render(<ContributionHeatmap data={serieDePrueba(120)} />);
    const caja = container.querySelector('.overflow-x-auto') as HTMLElement;
    return caja;
  }

  function cambiarAncho(nuevo: number) {
    anchoDelContenedor = nuevo;
    act(() => avisarCambioDeAncho());
  }

  it('arranca mostrando lo más reciente', () => {
    const caja = montar();
    expect(caja.scrollLeft).toBe(1000);
  });

  it('si el lector se fue a meses anteriores, un cambio de ancho no lo devuelve al final', () => {
    const caja = montar();

    caja.scrollLeft = 200;
    fireEvent.scroll(caja);
    cambiarAncho(420);

    expect(caja.scrollLeft).toBe(200);
  });

  it('si seguía al final, un cambio de ancho lo mantiene al final', () => {
    const caja = montar();

    caja.scrollLeft = 700; // 700 + 300 visibles = el final
    fireEvent.scroll(caja);
    cambiarAncho(420);

    expect(caja.scrollLeft).toBe(1000);
  });
});

describe('StatCard — el sparkline dice sus cifras', () => {
  it('anuncia de qué valor a qué valor va y cuántos puntos tiene', () => {
    render(<StatCard title="Commits" value="5" sparkline={[1, 3, 2, 5]} />);

    expect(screen.getByRole('img', { name: 'Tendencia: de 1 a 5 en 4 puntos' })).toBeInTheDocument();
  });
});

describe('VelasSemanalesChart — la escala se declara', () => {
  it('dice que las velas resumen commits diarios, no totales semanales', () => {
    render(<VelasSemanalesChart data={serieDePrueba(90)} />);

    expect(screen.getByText(/7 días de commits diarios/)).toBeInTheDocument();
    expect(screen.getByText(/mín \d+ al día/)).toBeInTheDocument();
  });
});
