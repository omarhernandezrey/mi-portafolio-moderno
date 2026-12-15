/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ActividadTradingChart } from '@/components/admin/metrics/ActividadTradingChart';
import { serieDePrueba } from './fixtures';

const DATOS = serieDePrueba(90);

describe('ActividadTradingChart', () => {
  it('no repite el total ni la variación: ya están en la tarjeta KPI de cabecera', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    expect(screen.queryByTestId('actividad-cifra')).toBeNull();
    expect(container.querySelector('[data-direccion]')).toBeNull();
    expect(screen.getByText(/Commits por día · últimos 30 días/)).toBeInTheDocument();
  });

  it('role=img con aria-label y tabla sr-only con los datos de la ventana', () => {
    render(<ActividadTradingChart data={DATOS} />);
    const img = screen.getByRole('img', { name: /Commits por día de los últimos 30 días/ });
    expect(img).toBeInTheDocument();
    const tabla = screen.getByRole('table', { name: /Commits por día/ });
    expect(tabla.closest('.sr-only')).not.toBeNull();
    expect(within(tabla).getAllByRole('row')).toHaveLength(31); // cabecera + 30
  });

  it('selector 30 d / 90 d: cambia ventana, tabla y rótulo', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    const b30 = screen.getByRole('button', { name: '30 d' });
    const b90 = screen.getByRole('button', { name: '90 d' });
    expect(b30).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(b90);
    expect(b90).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(91);
    expect(screen.getByText(/Commits por día · últimos 90 días/)).toBeInTheDocument();
    expect(container.querySelector('[data-banda-30]')).not.toBeNull();
  });

  it('objetivos táctiles de 44 px en el selector', () => {
    render(<ActividadTradingChart data={DATOS} />);
    expect(screen.getByRole('button', { name: '30 d' }).className).toContain('min-h-11');
  });

  it('último punto con halo y etiqueta «/día» con la media móvil real', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    expect(container.querySelector('[data-punto-vivo]')).not.toBeNull();
    const ultimos7 = DATOS.slice(-7).reduce((s, d) => s + d.commits, 0) / 7;
    expect(container.querySelector('[data-punto-vivo] text')?.textContent).toBe(`${ultimos7.toFixed(1).replace('.', ',')} /día`);
  });

  it('el teclado explora la serie y muestra el tooltip', () => {
    render(<ActividadTradingChart data={DATOS} />);
    const slider = screen.getByRole('slider');
    fireEvent.focus(slider);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(screen.getByTestId('actividad-tooltip')).toHaveTextContent(/commits/);
    fireEvent.keyDown(slider, { key: 'Escape' });
    expect(screen.queryByTestId('actividad-tooltip')).toBeNull();
  });

  it('solo usa tokens de serie: ni hex ni colores de estado dentro del SVG', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    const svg = container.querySelector('svg[role="img"]')!.outerHTML;
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(svg).not.toMatch(/admin-(success|danger|warning|info)/);
    expect(svg).toContain('var(--chart-1)');
  });

  it('sin datos: estado vacío en lugar de una gráfica vacía', () => {
    render(<ActividadTradingChart data={[]} />);
    expect(screen.getByText(/Sin actividad registrada/)).toBeInTheDocument();
    expect(screen.queryByRole('slider')).toBeNull();
  });
});
