/** @jest-environment jsdom */
import '@testing-library/jest-dom';
import { render } from '@testing-library/react';
import { CountBadge } from '@/components/admin/ui';

describe('CountBadge', () => {
  it.each([0, -3, NaN, Infinity, -Infinity])('no pinta nada con %s', (n) => {
    const { container } = render(<CountBadge count={n} label="algo" />);
    expect(container).toBeEmptyDOMElement();
  });

  // Texto exacto (`textContent`), no `toHaveTextContent`: ese casa por subcadena y «99+» contiene «99».
  const cifra = (container: HTMLElement) => container.querySelector('[aria-hidden="true"]')?.textContent;

  it.each([1, 99])('pinta la cifra %s tal cual (el tope exacto no lleva «+»)', (n) => {
    const { container } = render(<CountBadge count={n} label="sin leer" />);
    expect(cifra(container)).toBe(String(n));
  });

  it('muestra 99+ por encima de 99', () => {
    const { container } = render(<CountBadge count={100} label="sin leer" />);
    expect(cifra(container)).toBe('99+');
  });

  it('respeta un max propio', () => {
    expect(cifra(render(<CountBadge count={10} max={9} label="sin leer" />).container)).toBe('9+');
    expect(cifra(render(<CountBadge count={9} max={9} label="sin leer" />).container)).toBe('9');
  });

  it('pone la etiqueta para lectores y oculta la cifra', () => {
    const { container, getByText } = render(<CountBadge count={3} label="3 conversaciones sin leer" />);
    const etiqueta = getByText('3 conversaciones sin leer');
    expect(etiqueta).toHaveClass('sr-only');
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('3');
  });

  it('fusiona className', () => {
    const { container } = render(<CountBadge count={2} label="x" className="ml-auto shrink-0" />);
    const raiz = container.firstElementChild as HTMLElement;
    expect(raiz).toHaveClass('ml-auto', 'shrink-0', 'rounded-chip');
  });
});
