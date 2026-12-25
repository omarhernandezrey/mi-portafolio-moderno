/**
 * @jest-environment jsdom
 */

/**
 * Primitivos de las gráficas «tablero de trading» del panel: chip ▲/▼ con
 * texto, brillo SVG sin hex, punto vivo con etiqueta y contador que respeta
 * «reducir movimiento».
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import { ChipVariacion } from '@/components/admin/metrics/trading/ChipVariacion';
import { GlowFilter } from '@/components/admin/metrics/trading/GlowFilter';
import { PuntoVivo } from '@/components/admin/metrics/trading/PuntoVivo';
import { useCuentaHasta } from '@/components/admin/metrics/trading/useCuentaHasta';
import { idSvg, fechaCorta, fechaLarga, mesCorto, mesLargo } from '@/components/admin/metrics/trading/formato';

describe('ChipVariacion', () => {
  it('sube: triángulo, texto con signo y palabra para lectores; tokens de éxito', () => {
    const { container } = render(<ChipVariacion direccion="sube" texto="+12,4 %" etiqueta="frente a los 30 días previos" />);
    const chip = container.querySelector('[data-direccion="sube"]') as HTMLElement;
    expect(chip).toHaveTextContent('Sube: +12,4 % (frente a los 30 días previos)');
    expect(chip.className).toContain('text-admin-success');
    expect(chip.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('baja: usa los tokens de peligro y dice «Baja»', () => {
    const { container } = render(<ChipVariacion direccion="baja" texto="−3 %" />);
    const chip = container.querySelector('[data-direccion="baja"]') as HTMLElement;
    expect(chip).toHaveTextContent('Baja: −3 %');
    expect(chip.className).toContain('text-admin-danger');
  });

  it('sin base e igual: neutro, sin color de estado', () => {
    const { container } = render(
      <>
        <ChipVariacion direccion="sinBase" texto="Sin base" />
        <ChipVariacion direccion="igual" texto="0 %" />
      </>,
    );
    for (const chip of Array.from(container.querySelectorAll('[data-direccion]'))) {
      expect(chip.className).not.toMatch(/admin-(success|danger)/);
    }
    expect(screen.getByText(/Sin base de comparación/)).toBeInTheDocument();
  });
});

describe('GlowFilter y PuntoVivo', () => {
  it('el brillo es un filtro SVG con desenfoque y fusión, sin color propio', () => {
    const { container } = render(
      <svg>
        <GlowFilter id="g1" ancho={300} alto={100} />
      </svg>,
    );
    expect(container.querySelector('filter#g1 feGaussianBlur')).not.toBeNull();
    expect(container.querySelector('filter#g1 feMerge')).not.toBeNull();
    expect(container.innerHTML).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('el punto vivo pinta halo, núcleo con var(--chart-1) y la etiqueta en tinta', () => {
    const { container } = render(
      <svg>
        <PuntoVivo x={10} y={20} etiqueta="3,4 /día" idBrillo="g1" />
      </svg>,
    );
    const circulos = container.querySelectorAll('circle');
    expect(circulos).toHaveLength(2);
    expect(circulos[1]).toHaveAttribute('fill', 'var(--chart-1)');
    expect(circulos[1]).toHaveAttribute('filter', 'url(#g1)');
    const texto = screen.getByText('3,4 /día');
    expect(texto.getAttribute('class')).toContain('fill-admin-ink');
    expect(texto.getAttribute('fill')).toBeNull();
  });
});

describe('useCuentaHasta', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it('sin matchMedia (SSR, jsdom) devuelve el objetivo de inmediato', () => {
    const { result } = renderHook(() => useCuentaHasta(42));
    expect(result.current).toBe(42);
  });

  it('con «reducir movimiento» no anima: la cifra real está siempre', () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    const { result } = renderHook(() => useCuentaHasta(42));
    expect(result.current).toBe(42);
  });

  it('con movimiento permitido cuenta desde 0 y termina exacto en el objetivo', () => {
    jest.useFakeTimers();
    window.matchMedia = jest.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    const { result } = renderHook(() => useCuentaHasta(100, 1000));
    expect(result.current).toBe(0);
    act(() => {
      jest.advanceTimersByTime(1200);
    });
    expect(result.current).toBe(100);
    jest.useRealTimers();
  });
});

describe('formato', () => {
  it('fechas y ids', () => {
    expect(fechaCorta('2026-11-16')).toBe('16 nov');
    expect(fechaLarga('2026-11-16')).toBe('16 de noviembre de 2026');
    expect(idSvg(':r1:', 'brillo')).toBe('r1-brillo');
  });

  it('meses: el año va completo para que «jun 26» no se lea como el 26 de junio', () => {
    expect(mesCorto('2026-06-01')).toBe('jun');
    expect(mesCorto('2026-06-01', true)).toBe('jun 2026');
    expect(mesLargo('2026-06-01')).toBe('junio de 2026');
  });
});
