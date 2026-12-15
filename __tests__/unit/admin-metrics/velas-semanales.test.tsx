/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { VelasSemanalesChart } from '@/components/admin/metrics/VelasSemanalesChart';
import { velasSemanales } from '@/lib/metrics/series';
import { serieDePrueba } from './fixtures';

const DATOS = serieDePrueba(90);

describe('VelasSemanalesChart', () => {
  it('rotula «Commits por semana» y dibuja una vela por semana completa (máx. 13)', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    expect(screen.getByRole('heading', { name: 'Commits por semana' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-vela]')).toHaveLength(velasSemanales(DATOS, 13).length);
    expect(container.querySelectorAll('[data-vela]')).toHaveLength(12); // 90 días = 12 semanas completas
  });

  it('role=img con aria-label y tabla sr-only con apertura, cierre, máximo, mínimo y total', () => {
    render(<VelasSemanalesChart data={DATOS} />);
    expect(screen.getByRole('img', { name: /Commits por semana/ })).toBeInTheDocument();
    const tabla = screen.getByRole('table');
    expect(tabla.closest('.sr-only')).not.toBeNull();
    const filas = within(tabla).getAllByRole('row');
    expect(filas).toHaveLength(13); // cabecera + 12
    const v = velasSemanales(DATOS, 13)[0];
    expect(filas[1]).toHaveTextContent(String(v.total));
  });

  it('las velas alcistas y bajistas se distinguen por forma (relleno / hueco), con leyenda en texto', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const direcciones = new Set(Array.from(container.querySelectorAll('[data-vela]')).map((el) => el.getAttribute('data-vela')));
    expect(direcciones.has('sube')).toBe(true);
    expect(direcciones.has('baja')).toBe(true);
    expect(screen.getByText(/Relleno: cierra igual o por encima/)).toBeInTheDocument();
    expect(screen.getByText(/Hueco: cierra por debajo/)).toBeInTheDocument();
  });

  it('usa solo el color de serie, nunca los de estado ni hex', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const svg = container.querySelector('svg[role="img"]')!.outerHTML;
    expect(svg).toContain('var(--chart-1)');
    expect(svg).not.toMatch(/admin-(success|danger|warning|info)/);
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(container.innerHTML).not.toMatch(/(?:text|bg|border)-admin-(success|danger)/);
  });

  it('el teclado recorre las semanas y el tooltip dice la semana y el total', () => {
    render(<VelasSemanalesChart data={DATOS} />);
    const slider = screen.getByRole('slider');
    fireEvent.focus(slider);
    expect(screen.getByTestId('velas-tooltip')).toHaveTextContent(/Semana del/);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(screen.getByTestId('velas-tooltip')).toHaveTextContent(/commits/);
  });

  it('con menos de 7 días: estado vacío honesto', () => {
    render(<VelasSemanalesChart data={DATOS.slice(-6)} />);
    expect(screen.getByText(/al menos 7 días de actividad/)).toBeInTheDocument();
    expect(screen.queryByRole('slider')).toBeNull();
  });
});
