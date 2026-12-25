/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SerieTemporalChart, type VistaDeSerie } from '@/components/admin/metrics/SerieTemporalChart';

const DIAS: VistaDeSerie = {
  clave: 'dia',
  etiqueta: 'Día',
  granularidad: 'dia',
  data: [
    { fecha: '2026-12-11', valor: 2 },
    { fecha: '2026-12-12', valor: 0 },
    { fecha: '2026-12-13', valor: 5 },
    { fecha: '2026-12-14', valor: 1 },
    { fecha: '2026-12-15', valor: 3 },
  ],
};

const MESES: VistaDeSerie = {
  clave: 'mes',
  etiqueta: 'Mes',
  granularidad: 'mes',
  data: [
    { fecha: '2026-10-01', valor: 9 },
    { fecha: '2026-11-01', valor: 14 },
    { fecha: '2026-12-01', valor: 11 },
  ],
};

const LEADS = ['lead', 'leads'] as const;

describe('SerieTemporalChart', () => {
  it('rotula la gráfica, la expone como imagen con su total y dibuja una barra por punto con valor', () => {
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" subtitulo="Formulario y calculadora" vistas={[DIAS]} unidad={LEADS} />);
    expect(screen.getByRole('heading', { name: 'Leads recibidos' })).toBeInTheDocument();
    expect(screen.getByText('Formulario y calculadora')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Leads recibidos.*11 leads/ })).toBeInTheDocument();
    // El día sin leads no pinta barra: un cero no es una marca.
    expect(container.querySelectorAll('[data-barra]')).toHaveLength(4);
    container.querySelectorAll('[data-barra]').forEach((b) => expect(b).toHaveAttribute('fill', 'var(--chart-1)'));
  });

  it('en reposo la fila de lectura da el último punto y el total del periodo', () => {
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} />);
    const lectura = container.querySelector('[data-lectura="ultimo"]')!;
    expect(lectura).toHaveTextContent('Hoy');
    expect(lectura).toHaveTextContent('3 leads');
    expect(lectura).toHaveTextContent('11 en 5 días');
  });

  it('lleva el eje de valores a la derecha con el último valor marcado', () => {
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} />);
    expect(container.querySelector('[data-eje-valores]')).not.toBeNull();
    expect(container.querySelector('[data-etiqueta-eje="ultimo"]')).toHaveTextContent('3');
  });

  it('con el teclado se recorre punto a punto: aparece la cruz y la lectura cambia', () => {
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} />);
    const slider = screen.getByRole('slider', { name: 'Explorar la serie' });
    fireEvent.focus(slider);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(container.querySelector('[data-cruz]')).not.toBeNull();
    const lectura = container.querySelector('[data-lectura="cursor"]')!;
    expect(lectura).toHaveTextContent('14 dic');
    expect(lectura).toHaveTextContent('1 lead');
    expect(lectura).not.toHaveTextContent('1 leads');
    fireEvent.keyDown(slider, { key: 'Escape' });
    expect(container.querySelector('[data-cruz]')).toBeNull();
  });

  it('con varias vistas ofrece el selector y cambia la serie al elegir otra', () => {
    render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS, MESES]} unidad={LEADS} />);
    const grupo = screen.getByRole('group', { name: 'Agrupar por' });
    expect(within(grupo).getAllByRole('button')).toHaveLength(2);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
    fireEvent.click(within(grupo).getByRole('button', { name: 'Mes' }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
    expect(screen.getByRole('img', { name: /34 leads/ })).toBeInTheDocument();
  });

  it('con una sola vista no pinta selector', () => {
    render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} />);
    expect(screen.queryByRole('group', { name: 'Agrupar por' })).toBeNull();
  });

  it('la tabla para lectores de pantalla trae una fila por punto, ceros incluidos', () => {
    render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} />);
    const tabla = screen.getByRole('table');
    expect(tabla.closest('.sr-only')).not.toBeNull();
    const filas = within(tabla).getAllByRole('row');
    expect(filas).toHaveLength(6);
    expect(filas[2]).toHaveTextContent('12 de diciembre de 2026');
    expect(filas[2]).toHaveTextContent('0');
  });

  it('sin registros dice que no hay, no dibuja una gráfica plana', () => {
    const vacia: VistaDeSerie = { ...DIAS, data: DIAS.data.map((p) => ({ ...p, valor: 0 })) };
    render(<SerieTemporalChart titulo="Leads recibidos" vistas={[vacia]} unidad={LEADS} mensajeVacio="Aún no llegan leads." />);
    expect(screen.getByText('Aún no llegan leads.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('en moneda escribe el importe completo en la lectura y los meses por su nombre', () => {
    const facturado: VistaDeSerie = {
      ...MESES,
      data: [
        { fecha: '2026-11-01', valor: 1_200_000 },
        { fecha: '2026-12-01', valor: 850_000 },
      ],
    };
    const { container } = render(
      <SerieTemporalChart titulo="Facturado en COP" vistas={[facturado]} formato={{ tipo: 'moneda', moneda: 'COP' }} />,
    );
    const lectura = container.querySelector('[data-lectura="ultimo"]')!;
    expect(lectura).toHaveTextContent('Este mes');
    expect(lectura.textContent).toMatch(/850\.000/);
    const filas = within(screen.getByRole('table')).getAllByRole('row');
    expect(filas[1]).toHaveTextContent('noviembre de 2026');
  });

  it('la forma «area» dibuja la línea y su relleno en vez de barras', () => {
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} forma="area" />);
    expect(container.querySelector('[data-linea]')).toHaveAttribute('stroke', 'var(--chart-1)');
    expect(container.querySelector('[data-area]')).not.toBeNull();
    expect(container.querySelectorAll('[data-barra]')).toHaveLength(0);
  });

  it('la etiqueta del cursor no recorta marcas de fecha: las que pisa se ocultan', () => {
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" vistas={[DIAS]} unidad={LEADS} />);
    const marcas = () => Array.from(container.querySelectorAll('[data-marca-fecha]')).map((el) => el.textContent);
    const enReposo = marcas();
    expect(enReposo).toContain('15 dic');

    // La primera flecha enciende la cruz en el último punto; la segunda la lleva al 14.
    const slider = screen.getByRole('slider', { name: 'Explorar la serie' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });

    // La etiqueta del cursor ocupa ese hueco: su propia marca no se repite debajo.
    expect(container.querySelector('[data-etiqueta-eje="cursor-fecha"]')).toHaveTextContent('14 dic');
    expect(marcas()).not.toContain('14 dic');
    expect(marcas().length).toBeLessThan(enReposo.length);
  });

  it('en enero la marca del mes es el año, como en un gráfico de mercado', () => {
    const cambioDeAnio: VistaDeSerie = {
      clave: 'mes',
      etiqueta: 'Mes',
      granularidad: 'mes',
      data: [
        { fecha: '2026-11-01', valor: 4 },
        { fecha: '2026-12-01', valor: 6 },
        { fecha: '2027-01-01', valor: 2 },
      ],
    };
    const { container } = render(<SerieTemporalChart titulo="Leads recibidos" vistas={[cambioDeAnio]} unidad={LEADS} />);
    const marcas = Array.from(container.querySelectorAll('[data-marca-fecha]')).map((el) => el.textContent);
    expect(marcas).toEqual(['nov', 'dic', '2027']);
  });

  it('no trae colores sueltos: solo tokens', () => {
    const fuente = fs.readFileSync(path.join(process.cwd(), 'src/components/admin/metrics/SerieTemporalChart.tsx'), 'utf8');
    expect(fuente).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(fuente).not.toMatch(/admin-(success|danger|warning|info)/);
  });
});
