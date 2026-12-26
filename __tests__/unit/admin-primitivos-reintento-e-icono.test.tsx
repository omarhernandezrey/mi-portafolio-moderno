/**
 * @jest-environment jsdom
 */

/**
 * Dos huecos de los primitivos que obligaban a cada página a componer a mano:
 *
 * - `ErrorState` solo sabía recargar la página. Las páginas con su propio
 *   `cargar()` y la frontera de error (`reset`) tenían que reconstruir el
 *   aviso con `EmptyState` + botón, y cada una lo hacía un poco distinto.
 * - No había botón de solo icono: se parcheaba con `h-11 w-11 !px-0`, y
 *   `RowReorderActions` repetía cuatro `<button>` a mano con iconos de 15 px.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ArrowUp } from 'lucide-react';
import { AdminButton, ErrorState, RowReorderActions } from '@/components/admin/ui';

describe('ErrorState — «Reintentar» configurable', () => {
  it('con `onRetry` llama a esa función en vez de recargar la página', () => {
    const reintentar = jest.fn();
    render(<ErrorState title="No se pudieron cargar las skills" onRetry={reintentar} />);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(reintentar).toHaveBeenCalledTimes(1);
  });

  it('el fallo se anuncia: el aviso es una alerta con su título', () => {
    render(<ErrorState title="No se pudo cargar el resumen" onRetry={() => {}} />);

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar el resumen');
  });
});

describe('AdminButton — talla de solo icono', () => {
  it('`size="icon"` es un cuadrado de 44 px sin relleno lateral', () => {
    render(<AdminButton size="icon" aria-label="Subir Proyecto X" icon={<ArrowUp size={20} />} />);

    const boton = screen.getByRole('button', { name: 'Subir Proyecto X' });
    expect(boton).toHaveClass('h-11', 'w-11', 'shrink-0', 'p-0');
    expect(boton).not.toHaveClass('px-3.5');
  });
});

describe('RowReorderActions — iconos legibles al tacto', () => {
  it('los cuatro botones llevan un icono de 20 px que no se anuncia', () => {
    render(
      <RowReorderActions
        disableUp={false}
        disableDown={false}
        busy={false}
        label="Hito Y"
        onUp={() => {}}
        onDown={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    );

    const botones = screen.getAllByRole('button');
    expect(botones).toHaveLength(4);
    for (const boton of botones) {
      const icono = boton.querySelector('svg');
      expect(icono).toHaveAttribute('width', '20');
      expect(icono).toHaveAttribute('aria-hidden', 'true');
      expect(boton).toHaveClass('h-11', 'w-11');
    }
  });
});
