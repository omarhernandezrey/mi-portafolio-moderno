/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { LanguagesBarChart } from '@/components/admin/metrics/LanguagesBarChart';
import type { LenguajeAgregado } from '@/lib/metrics/github-summary';

function lenguajes(n: number): LenguajeAgregado[] {
  const total = (n * (n + 1)) / 2;
  return Array.from({ length: n }, (_, i) => {
    const bytes = (n - i) * 1000;
    return { lenguaje: `Lang${i + 1}`, bytes, porcentaje: ((n - i) / total) * 100 };
  });
}

describe('LanguagesBarChart (barra apilada + ticker)', () => {
  it('una barra apilada con un segmento por lenguaje, en orden de color fijo', () => {
    const { container } = render(<LanguagesBarChart data={lenguajes(3)} />);
    const segmentos = Array.from(container.querySelectorAll('[data-segmento]')) as HTMLElement[];
    expect(segmentos.map((s) => s.getAttribute('data-segmento'))).toEqual(['Lang1', 'Lang2', 'Lang3']);
    expect(segmentos.map((s) => s.style.backgroundColor)).toEqual(['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)']);
  });

  it('role=img con aria-label y tabla sr-only con bytes y porcentaje', () => {
    render(<LanguagesBarChart data={lenguajes(3)} />);
    expect(screen.getByRole('img', { name: /Lang1/ })).toBeInTheDocument();
    const tabla = screen.getByRole('table');
    expect(tabla.closest('.sr-only')).not.toBeNull();
    expect(within(tabla).getAllByRole('row')).toHaveLength(4);
  });

  it('a partir del 9.º lenguaje se agrupa en «Otros» (8 colores + gris), nunca cicla colores', () => {
    const { container } = render(<LanguagesBarChart data={lenguajes(11)} />);
    const nombres = Array.from(container.querySelectorAll('[data-segmento]')).map((s) => s.getAttribute('data-segmento'));
    expect(nombres).toHaveLength(9);
    expect(nombres[8]).toBe('Otros');
    const colores = Array.from(container.querySelectorAll('[data-segmento]')).map((s) => (s as HTMLElement).style.backgroundColor);
    expect(new Set(colores).size).toBe(9);
    expect(colores[8]).toBe('var(--chart-axis)');
  });

  it('el ticker duplica la lista para el bucle, pero la copia queda oculta a lectores de pantalla', () => {
    const { container } = render(<LanguagesBarChart data={lenguajes(6)} />);
    const ticker = container.querySelector('.tr-ticker') as HTMLElement;
    expect(ticker).toHaveAttribute('data-animado', 'true');
    const copia = ticker.querySelector('.tr-ticker-copia') as HTMLElement;
    expect(copia).toHaveAttribute('aria-hidden', 'true');
    expect(within(ticker).getAllByText(/Lang1/)).toHaveLength(2);
  });

  it('con pocos lenguajes el ticker no se anima ni se duplica', () => {
    const { container } = render(<LanguagesBarChart data={lenguajes(3)} />);
    expect(container.querySelector('.tr-ticker')).toHaveAttribute('data-animado', 'false');
    expect(container.querySelector('.tr-ticker-copia')).toBeNull();
  });

  it('la cifra va en tinta y el color solo en la marca', () => {
    const { container } = render(<LanguagesBarChart data={lenguajes(3)} />);
    const item = container.querySelector('.tr-ticker-lista li') as HTMLElement;
    expect(item.querySelector('[data-marca]')).not.toBeNull();
    expect(item.innerHTML).not.toMatch(/text-\[/);
    expect(container.innerHTML).not.toMatch(/admin-(success|danger|warning|info)/);
  });

  it('sin datos: estado vacío', () => {
    render(<LanguagesBarChart data={[]} />);
    expect(screen.getByText(/Sin datos de lenguajes todavía/)).toBeInTheDocument();
  });
});
