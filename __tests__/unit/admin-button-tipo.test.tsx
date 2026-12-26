/**
 * @jest-environment jsdom
 */

/**
 * Un `<button>` sin `type` es `submit` por defecto en HTML: dentro de un
 * `<form>`, un botón de «Limpiar», «Mostrar secreto» o «Quitar línea» envía el
 * formulario. `AdminButton` es `button` salvo que se pida `submit`.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AdminButton } from '@/components/admin/ui/AdminButton';

describe('AdminButton — no envía el formulario salvo que se le pida', () => {
  it('sin `type` es `button` y no dispara el envío', () => {
    const alEnviar = jest.fn((evento: React.FormEvent) => evento.preventDefault());
    render(
      <form onSubmit={alEnviar}>
        <AdminButton>Limpiar</AdminButton>
      </form>,
    );

    const boton = screen.getByRole('button', { name: 'Limpiar' });
    expect(boton).toHaveAttribute('type', 'button');
    fireEvent.click(boton);
    expect(alEnviar).not.toHaveBeenCalled();
  });

  it('con `type="submit"` envía el formulario', () => {
    const alEnviar = jest.fn((evento: React.FormEvent) => evento.preventDefault());
    render(
      <form onSubmit={alEnviar}>
        <AdminButton type="submit">Guardar</AdminButton>
      </form>,
    );

    const boton = screen.getByRole('button', { name: 'Guardar' });
    expect(boton).toHaveAttribute('type', 'submit');
    fireEvent.click(boton);
    expect(alEnviar).toHaveBeenCalledTimes(1);
  });
});
