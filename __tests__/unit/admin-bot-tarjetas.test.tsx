/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen } from '@testing-library/react';
import TarjetasMensaje from '@/components/admin/bot/TarjetasMensaje';
import type { Tarjeta } from '@/lib/bot/tarjetas';

const PROYECTO: Tarjeta = { tipo: 'proyecto', id: 'tienda', titulo: 'Tienda Web', descripcion: 'd', demo: 'https://demo.example/tienda' };
const COTI: Tarjeta = {
  tipo: 'cotizacion',
  servicio: 'web',
  nombre: 'Sitio web',
  precio: 'Desde $1.500 USD',
  pago: 'único',
  hasta: null,
  plazo: null,
  incluye: [],
  noIncluye: [],
  dominio: null,
  muestra: null,
};

describe('TarjetasMensaje (panel /admin/bot/[id])', () => {
  it('no pinta nada sin tarjetas', () => {
    const { container } = render(<TarjetasMensaje tarjetas={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('una línea por tarjeta: proyecto con enlace a la demo y cotización con precio', () => {
    render(<TarjetasMensaje tarjetas={[PROYECTO, COTI]} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(/Tarjeta de proyecto:/)).toBeInTheDocument();
    const enlace = screen.getByRole('link', { name: 'Tienda Web' });
    expect(enlace).toHaveAttribute('href', 'https://demo.example/tienda');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Tarjeta de cotización: Sitio web — Desde $1.500 USD');
  });

  it('una demo que no es https no se vuelve enlace', () => {
    render(<TarjetasMensaje tarjetas={[{ ...PROYECTO, demo: 'javascript:alert(1)' } as Tarjeta]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/Tienda Web/)).toBeInTheDocument();
  });

  it('la página de la conversación usa el componente bajo cada burbuja', () => {
    const fuente = fs.readFileSync(path.join(process.cwd(), 'src/app/admin/(dashboard)/bot/[id]/page.tsx'), 'utf8');
    expect(fuente).toContain('<TarjetasMensaje tarjetas={m.tarjetas}');
  });
});
