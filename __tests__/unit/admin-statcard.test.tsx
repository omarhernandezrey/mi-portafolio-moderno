/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import StatCard from '@/components/admin/ui/StatCard';

describe('StatCard (estilo tablero)', () => {
  it('mantiene la API: título, valor, descripción', () => {
    render(<StatCard title="Commits" value="42" description="30 días" />);
    expect(screen.getByText('Commits')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('30 días')).toBeInTheDocument();
  });

  it('valores no enteros se muestran tal cual', () => {
    render(<StatCard title="Líneas" value="1,2k" />);
    expect(screen.getByText('1,2k')).toBeInTheDocument();
  });

  it('chip de variación con dirección y texto (nunca solo color)', () => {
    const { container } = render(<StatCard title="x" value="1" trend={{ value: '+5%', direction: 'up', label: 'vs. mes previo' }} />);
    const chip = container.querySelector('[data-direccion]')!;
    expect(chip).toHaveAttribute('data-direccion', 'sube');
    expect(chip).toHaveTextContent('+5%');
    expect(chip).toHaveTextContent('Sube');
  });

  it('trend como string es neutral', () => {
    const { container } = render(<StatCard title="x" value="1" trend="estable" />);
    expect(container.querySelector('[data-direccion]')).toHaveAttribute('data-direccion', 'igual');
  });

  it('sparkline: serie en color de serie, con punto final y halo, sin tono de estado', () => {
    const { container } = render(<StatCard title="x" value="1" color="danger" sparkline={[1, 3, 2, 5]} />);
    const svg = container.querySelector('svg[role="img"]')!;
    expect(svg.querySelector('polyline')).toHaveAttribute('stroke', 'var(--chart-1)');
    expect(svg.querySelectorAll('circle')).toHaveLength(2);
    expect(svg.outerHTML).not.toMatch(/currentColor|admin-danger/);
  });

  it('enVivo muestra la marca; por defecto no', () => {
    const { rerender } = render(<StatCard title="x" value="1" />);
    expect(screen.queryByText('En vivo')).toBeNull();
    rerender(<StatCard title="x" value="1" enVivo />);
    expect(screen.getByText('En vivo')).toBeInTheDocument();
  });
});
