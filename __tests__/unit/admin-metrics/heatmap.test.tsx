/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ContributionHeatmap } from '@/components/admin/metrics/ContributionHeatmap';
import { sequentialStep } from '@/lib/charts/palette';
import { serieDePrueba } from './fixtures';

const DATOS = serieDePrueba(120);
const MAX = Math.max(...DATOS.map((d) => d.commits));

describe('ContributionHeatmap', () => {
  it('una celda por día con la rampa secuencial; los días sin commits son hueco neutro', () => {
    const { container } = render(<ContributionHeatmap data={DATOS} />);
    const celdas = Array.from(container.querySelectorAll('[data-dia]')) as SVGElement[];
    expect(celdas).toHaveLength(DATOS.length);
    const conCommits = DATOS.find((d) => d.commits === MAX)!;
    const celda = container.querySelector(`[data-dia="${conCommits.fecha}"]`)!;
    expect(celda.getAttribute('fill')).toBe(sequentialStep(1));
    const vacio = DATOS.find((d) => d.commits === 0)!;
    expect(container.querySelector(`[data-dia="${vacio.fecha}"]`)!.getAttribute('fill')).toBe('var(--chart-grid)');
  });

  it('brillo suave solo en los días más altos y halo en el día de hoy', () => {
    const { container } = render(<ContributionHeatmap data={DATOS} />);
    const brillantes = container.querySelectorAll('g[data-brillo] [data-dia]');
    expect(brillantes.length).toBeGreaterThan(0);
    for (const c of Array.from(brillantes)) {
      const n = Number(c.getAttribute('data-commits'));
      expect(n / MAX).toBeGreaterThanOrEqual(0.75);
    }
    const hoy = container.querySelector('[data-hoy]');
    expect(hoy).not.toBeNull();
    expect(hoy!.getAttribute('data-hoy')).toBe(DATOS[DATOS.length - 1].fecha);
  });

  it('role=img con aria-label y tabla sr-only con los días con commits', () => {
    render(<ContributionHeatmap data={DATOS} />);
    expect(screen.getByRole('img', { name: /Mapa de contribuciones/ })).toBeInTheDocument();
    const tabla = screen.getByRole('table');
    expect(tabla.closest('.sr-only')).not.toBeNull();
    expect(within(tabla).getAllByRole('row')).toHaveLength(DATOS.filter((d) => d.commits > 0).length + 1);
  });

  it('el teclado recorre los días y la lectura muestra fecha y commits', () => {
    render(<ContributionHeatmap data={DATOS} />);
    const slider = screen.getByRole('slider');
    fireEvent.focus(slider);
    const ultimo = DATOS[DATOS.length - 1];
    expect(screen.getByTestId('heatmap-lectura')).toHaveTextContent(`${ultimo.commits} commits`);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' }); // una semana atrás
    expect(screen.getByTestId('heatmap-lectura')).toHaveTextContent(`${DATOS[DATOS.length - 8].commits} commits`);
  });

  it('solo usa tokens de datos (sin hex ni colores de estado)', () => {
    const { container } = render(<ContributionHeatmap data={DATOS} />);
    const svg = container.querySelector('svg[role="img"]')!.outerHTML;
    expect(svg).not.toMatch(/admin-(success|danger|warning|info)/);
    // la rampa secuencial llega de palette.ts; los demás colores son variables
    const sinRampa = svg.replace(/#[0-9a-fA-F]{6}\b/g, (m) => (new RegExp(m, 'i').test(['#024e44','#05675a','#008171','#0f9b89','#3bb5a1','#59ceba','#76e9d4'].join()) ? '' : m));
    expect(sinRampa).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('sin datos no revienta: mapa vacío con mensaje', () => {
    render(<ContributionHeatmap data={[]} />);
    expect(screen.getByText(/Sin actividad registrada/)).toBeInTheDocument();
  });
});
