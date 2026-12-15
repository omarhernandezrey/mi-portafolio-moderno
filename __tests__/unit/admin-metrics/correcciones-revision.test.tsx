/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useCuentaHasta } from '@/components/admin/metrics/trading/useCuentaHasta';
import { formatearVariacion } from '@/lib/metrics/series';
import { LanguagesBarChart } from '@/components/admin/metrics/LanguagesBarChart';
import { ActividadTradingChart } from '@/components/admin/metrics/ActividadTradingChart';
import { ContributionHeatmap } from '@/components/admin/metrics/ContributionHeatmap';
import StatCard from '@/components/admin/ui/StatCard';
import { serieDePrueba } from './fixtures';

// jsdom no trae PointerEvent: sin esto clientX/pointerType no llegan al manejador.
class PointerEventPolyfill extends MouseEvent {
  pointerType: string;
  constructor(type: string, init: MouseEventInit & { pointerType?: string } = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? 'mouse';
  }
}
(window as unknown as { PointerEvent: unknown }).PointerEvent = PointerEventPolyfill;

describe('useCuentaHasta: sin parpadeo y solo en el primer montaje', () => {
  let cuadros: Array<(t: number) => void>;
  let ahora: number;
  beforeEach(() => {
    cuadros = [];
    ahora = 0;
    jest.spyOn(performance, 'now').mockImplementation(() => ahora);
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => cuadros.push(cb));
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('al cambiar el objetivo tras terminar, salta al nuevo valor sin pasar por 0', () => {
    const { result, rerender } = renderHook(({ v }) => useCuentaHasta(v), { initialProps: { v: 10 } });
    ahora = 2000;
    act(() => { cuadros.splice(0).forEach((cb) => cb(2000)); });
    expect(result.current).toBe(10);
    cuadros.length = 0;
    rerender({ v: 20 });
    expect(result.current).toBe(20);
    expect(cuadros).toHaveLength(0);
  });
});

describe('formatearVariacion: el signo sale del valor redondeado', () => {
  it('±0,04 no muestra signo', () => {
    expect(formatearVariacion(0.04, 'es-CO')).toBe('0 %');
    expect(formatearVariacion(-0.04, 'es-CO')).toBe('0 %');
  });
  it('mantiene signos reales', () => {
    expect(formatearVariacion(12.34, 'es-CO')).toBe('+12,3 %');
    expect(formatearVariacion(-0.06, 'es-CO')).toBe('−0,1 %');
  });
});

describe('Ticker de lenguajes: pausable (WCAG 2.2.2)', () => {
  const datos = Array.from({ length: 6 }, (_, i) => ({ lenguaje: `L${i}`, bytes: 100 - i, porcentaje: 16 }));
  it('botón de pausa de 44 px con etiqueta que alterna el estado', () => {
    const { container } = render(<LanguagesBarChart data={datos} />);
    const boton = screen.getByRole('button', { name: /Pausar/ });
    expect(boton.className).toContain('min-h-11');
    fireEvent.click(boton);
    expect(container.querySelector('.tr-ticker')).toHaveAttribute('data-pausado', 'true');
    expect(screen.getByRole('button', { name: /Reanudar/ })).toBeInTheDocument();
  });
  it('sin ticker animado no hay botón', () => {
    render(<LanguagesBarChart data={datos.slice(0, 2)} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Halo en bucle limitado', () => {
  it('el sparkline del StatCard y el mapa de calor no pulsan sin fin', () => {
    const a = render(<StatCard title="x" value="1" sparkline={[1, 2, 3]} />);
    expect(a.container.querySelector('.tr-halo')).toBeNull();
    const b = render(<ContributionHeatmap data={serieDePrueba(30)} />);
    expect(b.container.querySelector('.tr-halo')).toBeNull();
  });
});

describe('ActividadTradingChart', () => {
  it('con menos días que la ventana rotula el n real', () => {
    render(<ActividadTradingChart data={serieDePrueba(12)} variacion30={null} />);
    expect(screen.getByText(/en los últimos 12 días/)).toBeInTheDocument();
  });
  it('el trazo animado va sin filtro y la copia con brillo es estática debajo', () => {
    const { container } = render(<ActividadTradingChart data={serieDePrueba(40)} variacion30={5} />);
    const animado = container.querySelector('path.tr-trazo')!;
    expect(animado).not.toHaveAttribute('filter');
    expect(container.querySelectorAll('path[filter]')).toHaveLength(1);
    expect(container.querySelector('path[filter]')!.className.baseVal).not.toContain('tr-trazo');
  });
});

describe('ContributionHeatmap: huecos entre celdas', () => {
  it('conserva el índice anterior en los huecos', () => {
    const { container } = render(<ContributionHeatmap data={serieDePrueba(30)} />);
    const slider = screen.getByRole('slider');
    jest.spyOn(slider, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 300, height: 105, right: 300, bottom: 105, x: 0, y: 0, toJSON() {} });
    const celdas = container.querySelectorAll('[data-dia]');
    const c = celdas[celdas.length - 1];
    const x = Number(c.getAttribute('x')) + 6;
    const y = Number(c.getAttribute('y')) + 6;
    fireEvent.pointerMove(slider, { clientX: x, clientY: y, pointerType: 'mouse' });
    const antes = screen.getByTestId('heatmap-lectura').textContent;
    expect(antes).toMatch(/commits/);
    // Un lugar de la rejilla sin celda (antes del primer día o después del último).
    const ocupadas = new Set(Array.from(celdas).map((n) => `${Number(n.getAttribute('x')) / 15},${Number(n.getAttribute('y')) / 15}`));
    let vacio: [number, number] | null = null;
    for (let col = 0; col < 6 && !vacio; col++) for (let fila = 0; fila < 7; fila++) if (!ocupadas.has(`${col},${fila}`)) { vacio = [col, fila]; break; }
    expect(vacio).not.toBeNull();
    fireEvent.pointerMove(slider, { clientX: vacio![0] * 15 + 6, clientY: vacio![1] * 15 + 6, pointerType: 'mouse' });
    expect(screen.getByTestId('heatmap-lectura').textContent).toBe(antes);
  });
});
