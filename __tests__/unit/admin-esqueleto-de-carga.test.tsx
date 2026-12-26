/**
 * @jest-environment jsdom
 */

/**
 * `(dashboard)/loading.tsx` es el esqueleto de TODAS las rutas del panel que
 * no tienen el suyo (Negocio, Logs, Auditoría, Ayuda…). Tenía la forma de la
 * portada y su título, «Resumen»: al entrar en Logs se veía «Resumen» con
 * cinco indicadores que esa página no tiene.
 *
 * La portada vive en el grupo de ruta `(resumen)` con su propio esqueleto; el
 * genérico es neutro y no afirma en qué vista se está.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import CargandoPanel from '@/app/admin/(dashboard)/loading';
import CargandoResumen from '@/app/admin/(dashboard)/(resumen)/loading';

describe('Esqueletos de carga del panel', () => {
  it('el genérico no se hace pasar por la portada ni por ninguna vista', () => {
    const { container } = render(<CargandoPanel />);

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByText('Resumen')).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Cargando la vista…')).toBeInTheDocument();
  });

  it('la portada conserva el suyo, con su título y sus cinco indicadores', () => {
    render(<CargandoResumen />);

    expect(screen.getByRole('heading', { name: 'Resumen' })).toBeInTheDocument();
    expect(screen.getByText('Cargando el resumen del portafolio…')).toBeInTheDocument();
  });
});
