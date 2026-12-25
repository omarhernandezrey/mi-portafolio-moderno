/**
 * @jest-environment jsdom
 */

/**
 * Primitivos de composición del panel: los que dan la misma forma a todas las
 * vistas (cabecera con vuelta, panel con título, barra de filtros, secciones
 * de formulario, lista de detalle).
 *
 * Como en `admin-primitives.test.tsx`, no se comprueban clases: se comprueba
 * lo que se rompe en silencio, que aquí es la semántica — regiones con nombre,
 * niveles de encabezado, el nombre accesible de un control sin etiqueta
 * visible y que un dato ausente se diga en vez de dejar un hueco.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import {
  DataTable,
  DetailList,
  FilterBar,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  Panel,
  Select,
} from '@/components/admin/ui';

describe('PageHeader', () => {
  it('con `back` ofrece una vuelta con nombre y el título sigue siendo el h1', () => {
    render(<PageHeader title="Lead de prueba" back={{ href: '/admin/leads', label: 'Leads' }} />);

    expect(screen.getByRole('link', { name: 'Volver a Leads' })).toHaveAttribute('href', '/admin/leads');
    expect(screen.getByRole('heading', { level: 1, name: 'Lead de prueba' })).toBeInTheDocument();
  });

  it('sin `back` no pinta ningún enlace', () => {
    render(<PageHeader title="Leads" />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

describe('Panel', () => {
  it('es una región nombrada por su título, de nivel 2 por defecto', () => {
    render(
      <Panel title="Actividad" description="Últimos movimientos.">
        <p>cuerpo</p>
      </Panel>,
    );

    const region = screen.getByRole('region', { name: 'Actividad' });
    expect(within(region).getByRole('heading', { level: 2, name: 'Actividad' })).toBeInTheDocument();
    expect(within(region).getByText('Últimos movimientos.')).toBeInTheDocument();
    expect(within(region).getByText('cuerpo')).toBeInTheDocument();
  });

  it('baja el título a nivel 3 cuando cuelga de otra sección', () => {
    render(
      <Panel title="Notas" level={3}>
        <p>cuerpo</p>
      </Panel>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Notas' })).toBeInTheDocument();
  });

  it('pinta las acciones dentro de la región', () => {
    render(
      <Panel title="Facturas" actions={<button type="button">Exportar</button>}>
        <p>cuerpo</p>
      </Panel>,
    );

    const region = screen.getByRole('region', { name: 'Facturas' });
    expect(within(region).getByRole('button', { name: 'Exportar' })).toBeInTheDocument();
  });
});

describe('FilterBar', () => {
  it('es un formulario de búsqueda con nombre y reenvía sus atributos', () => {
    render(
      <FilterBar label="Filtrar leads" method="get" action="/admin/leads">
        <Input label="Buscar" hideLabel name="q" />
      </FilterBar>,
    );

    const barra = screen.getByRole('search', { name: 'Filtrar leads' });
    expect(barra).toHaveAttribute('method', 'get');
    expect(barra).toHaveAttribute('action', '/admin/leads');
    expect(within(barra).getByRole('textbox', { name: 'Buscar' })).toHaveAttribute('name', 'q');
  });
});

describe('controles con la etiqueta oculta', () => {
  it('Input conserva su nombre accesible aunque la etiqueta no se vea', () => {
    render(<Input label="Buscar" hideLabel />);

    expect(screen.getByRole('textbox', { name: 'Buscar' })).toBeInTheDocument();
    expect(screen.getByText('Buscar')).toHaveClass('sr-only');
  });

  it('Select conserva su nombre accesible aunque la etiqueta no se vea', () => {
    render(<Select label="Estado" hideLabel options={[{ value: 'new', label: 'Nuevo' }]} />);

    expect(screen.getByRole('combobox', { name: 'Estado' })).toBeInTheDocument();
    expect(screen.getByText('Estado')).toHaveClass('sr-only');
  });
});

describe('FormSection', () => {
  it('agrupa sus campos en una región con su encabezado', () => {
    render(
      <FormSection title="Datos de contacto" description="Cómo ubicar al cliente.">
        <Input label="Correo" />
      </FormSection>,
    );

    const seccion = screen.getByRole('region', { name: 'Datos de contacto' });
    expect(within(seccion).getByRole('heading', { level: 2, name: 'Datos de contacto' })).toBeInTheDocument();
    expect(within(seccion).getByText('Cómo ubicar al cliente.')).toBeInTheDocument();
    expect(within(seccion).getByRole('textbox', { name: 'Correo' })).toBeInTheDocument();
  });
});

describe('FormActions', () => {
  it('pinta las acciones y, si la hay, la nota que las acompaña', () => {
    render(
      <FormActions note="Los campos con asterisco son obligatorios.">
        <button type="submit">Guardar</button>
      </FormActions>,
    );

    expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
    expect(screen.getByText('Los campos con asterisco son obligatorios.')).toBeInTheDocument();
  });
});

describe('DetailList', () => {
  it('pinta cada dato como par término y definición', () => {
    render(
      <DetailList
        items={[
          { label: 'Correo', value: 'a@ejemplo.test' },
          { label: 'Empresa', value: 'Empresa de prueba' },
        ]}
      />,
    );

    const terminos = screen.getAllByRole('term');
    const definiciones = screen.getAllByRole('definition');
    expect(terminos.map((t) => t.textContent)).toEqual(['Correo', 'Empresa']);
    expect(definiciones.map((d) => d.textContent)).toEqual(['a@ejemplo.test', 'Empresa de prueba']);
  });

  it('un dato ausente se dice, no deja un hueco', () => {
    render(
      <DetailList
        items={[
          { label: 'Teléfono', value: null },
          { label: 'Empresa', value: '' },
          { label: 'Presupuesto', value: 0 },
        ]}
      />,
    );

    const definiciones = screen.getAllByRole('definition');
    expect(definiciones.map((d) => d.textContent)).toEqual(['Sin dato', 'Sin dato', '0']);
  });
});

describe('DataTable con pie', () => {
  it('pinta el pie una vez por presentación: bajo las tarjetas y dentro de la tabla', () => {
    render(
      <DataTable
        caption="Clientes de prueba"
        columns={[{ id: 'nombre', header: 'Cliente', cell: (f: { id: string; nombre: string }) => f.nombre }]}
        rows={[{ id: 'p1', nombre: 'Cliente de prueba A' }]}
        rowKey={(f) => f.id}
        footer={<p>Mostrando 1–1 de 1</p>}
      />,
    );

    expect(screen.getAllByText('Mostrando 1–1 de 1')).toHaveLength(2);
  });

  it('sin filas y con estado vacío no pinta el pie', () => {
    render(
      <DataTable
        caption="Clientes de prueba"
        columns={[{ id: 'nombre', header: 'Cliente', cell: (f: { id: string; nombre: string }) => f.nombre }]}
        rows={[]}
        rowKey={(f) => f.id}
        empty={<p>Sin clientes</p>}
        footer={<p>Mostrando 0 de 0</p>}
      />,
    );

    expect(screen.getByText('Sin clientes')).toBeInTheDocument();
    expect(screen.queryByText('Mostrando 0 de 0')).not.toBeInTheDocument();
  });
});
