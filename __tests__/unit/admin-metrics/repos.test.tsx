/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { RepoCommitsBarChart } from '@/components/admin/metrics/RepoCommitsBarChart';

const REPOS = [
  { repo: 'omarhernandezrey/portafolio', commits: 20 },
  { repo: 'omarhernandezrey/otro-repo', commits: 5 },
  { repo: 'omarhernandezrey/vacio', commits: 0 },
];

describe('RepoCommitsBarChart', () => {
  it('una barra por repo con commits, proporcional al máximo, con degradado y extremo con brillo', () => {
    const { container } = render(<RepoCommitsBarChart data={REPOS} />);
    const barras = Array.from(container.querySelectorAll('[data-barra]')) as HTMLElement[];
    expect(barras).toHaveLength(2); // el repo con 0 commits no se dibuja
    expect(barras[0].style.width).toBe('100%');
    expect(barras[1].style.width).toBe('25%');
    expect(barras[0].style.background).toContain('linear-gradient');
    expect(barras[0].style.background).toContain('var(--chart-1)');
    expect(container.querySelector('[data-extremo]')).not.toBeNull();
  });

  it('colores por identidad con assignSeriesColors, en orden fijo', () => {
    const { container } = render(<RepoCommitsBarChart data={REPOS} />);
    const marcas = Array.from(container.querySelectorAll('[data-marca]')) as HTMLElement[];
    expect(marcas.map((m) => m.style.backgroundColor)).toEqual(['var(--chart-1)', 'var(--chart-2)']);
  });

  it('la cifra va en tinta, no en el color de la serie', () => {
    render(<RepoCommitsBarChart data={REPOS} />);
    const cifra = within(screen.getByRole('img')).getByText('20');
    expect(cifra.className).toContain('text-admin-ink');
    expect(cifra.getAttribute('style') ?? '').not.toContain('chart');
  });

  it('role=img con aria-label y tabla sr-only', () => {
    render(<RepoCommitsBarChart data={REPOS} />);
    expect(screen.getByRole('img', { name: /Commits por repositorio/ })).toBeInTheDocument();
    const tabla = screen.getByRole('table');
    expect(tabla.closest('.sr-only')).not.toBeNull();
    expect(within(tabla).getAllByRole('row')).toHaveLength(3);
  });

  it('del 9.º repo en adelante se agrupa en «Otros» con el gris recesivo', () => {
    const muchos = Array.from({ length: 10 }, (_, i) => ({ repo: `u/r${i + 1}`, commits: 10 - i }));
    const { container } = render(<RepoCommitsBarChart data={muchos} />);
    const marcas = Array.from(container.querySelectorAll('[data-marca]')) as HTMLElement[];
    expect(marcas).toHaveLength(9);
    expect(marcas[8].style.backgroundColor).toBe('var(--chart-axis)');
    expect(within(screen.getByRole('img')).getByText('Otros')).toBeInTheDocument();
  });

  it('sin commits: estado vacío', () => {
    render(<RepoCommitsBarChart data={[{ repo: 'a/b', commits: 0 }]} />);
    expect(screen.getByText(/Sin commits en ningún repositorio/)).toBeInTheDocument();
  });
});
