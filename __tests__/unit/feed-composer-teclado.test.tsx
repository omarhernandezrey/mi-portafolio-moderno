/**
 * @jest-environment jsdom
 */

/**
 * Los dos controles secundarios del compositor de /comunidad, a teclado.
 *
 * «Añadir imagen» es un <label> con forma de botón sobre un <input type="file">
 * oculto a la vista. Con el campo en `display: none` no se llegaba con el
 * tabulador; con `sr-only` sí se llega, pero el foco cae en un campo de 1 px y
 * el botón no se entera. El anillo solo puede pintarlo el label si el campo
 * vive DENTRO de él (`has-[:focus-visible]`), igual que las opciones de la
 * calculadora.
 */
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (k: string) => k, language: 'es', isHydrated: true }),
}));

import FeedComposer from '@/components/feed/FeedComposer';

afterEach(cleanup);

describe('FeedComposer — controles secundarios a teclado', () => {
  it('el botón de imagen contiene su campo y pinta el anillo cuando el campo tiene el foco', () => {
    const { container } = render(<FeedComposer onPosted={jest.fn()} />);
    const campo = container.querySelector<HTMLInputElement>('input[type="file"]');
    expect(campo).not.toBeNull();

    const boton = campo!.closest('label');
    expect(boton).not.toBeNull();
    expect(boton!.textContent).toContain('feed.addImage');
    expect(boton!.className).toMatch(/has-\[:focus-visible\]:outline(?:\s|$)/);
    expect(boton!.className).toMatch(/has-\[:focus-visible\]:outline-2/);
    expect(boton!.className).toMatch(/has-\[:focus-visible\]:outline-offset-2/);
  });

  it('el campo de imagen sigue en el orden de tabulación', () => {
    const { container } = render(<FeedComposer onPosted={jest.fn()} />);
    const campo = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(campo.className).not.toMatch(/(?:^|\s)hidden(?:\s|$)/);
    expect(campo.getAttribute('tabindex')).not.toBe('-1');
  });

  it('el estado «deshabilitado» lo lleva el campo, no un aria-disabled en el label', () => {
    const { container } = render(<FeedComposer onPosted={jest.fn()} />);
    const campo = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(campo.closest('label')!.hasAttribute('aria-disabled')).toBe(false);
  });

  it('el botón de enlace es un desplegable: aria-expanded, sin aria-pressed, y solo apunta al campo cuando existe', async () => {
    const usuario = userEvent.setup();
    const { container } = render(<FeedComposer onPosted={jest.fn()} />);
    // El botón se llama igual que el campo que despliega; se busca por rol.
    const enlace = screen.getByRole('button', { name: 'feed.linkPlaceholder' });

    expect(enlace.hasAttribute('aria-pressed')).toBe(false);
    expect(enlace.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('#feed-composer-link')).toBeNull();
    expect(enlace.hasAttribute('aria-controls')).toBe(false);

    await usuario.click(enlace);

    expect(enlace.getAttribute('aria-expanded')).toBe('true');
    expect(enlace.getAttribute('aria-controls')).toBe('feed-composer-link');
    expect(container.querySelector('#feed-composer-link')).not.toBeNull();
  });
});
