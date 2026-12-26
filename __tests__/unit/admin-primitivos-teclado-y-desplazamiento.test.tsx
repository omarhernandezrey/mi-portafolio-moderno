/**
 * @jest-environment jsdom
 */

/**
 * Tres fallos de primitivos que la revisión encontró y que no se veían en el
 * laboratorio:
 *
 * - `Tabs`: la pestaña activa se traía a la vista midiendo con `offsetLeft`,
 *   que se cuenta desde el antepasado posicionado y no desde la lista. Con la
 *   barra lateral de escritorio (240 px) la lista se corría sola y escondía
 *   las primeras pestañas.
 * - `Tabs`: todas las pestañas apuntaban con `aria-controls` a un panel, pero
 *   solo existe el de la pestaña activa.
 * - `DataTable`: con `onRowClick`, la fila de escritorio solo respondía al
 *   ratón.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DataTable, TabPanel, Tabs } from '@/components/admin/ui';

const PESTANAS = [
  { id: 'uno', label: 'Uno' },
  { id: 'dos', label: 'Dos' },
  { id: 'tres', label: 'Tres' },
];

/** jsdom no maqueta: se le dicta la geometría que tendría la página real. */
function maquetar({ lista, pestana }: { lista: number; pestana: number }) {
  const rect = (left: number, width: number) =>
    ({ left, right: left + width, width, top: 0, bottom: 0, height: 0, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute('role') === 'tablist') return rect(lista, 300);
    if (this.getAttribute('role') === 'tab') return rect(pestana, 80);
    return rect(0, 0);
  });
  // `offsetLeft` real: distancia al antepasado posicionado, aquí la página.
  jest.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('role') === 'tab' ? pestana : 0;
  });
  jest.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(80);
  jest.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Tabs — la pestaña activa a la vista', () => {
  it('no corre la lista si la pestaña ya se ve, aunque la lista empiece tras la barra lateral', () => {
    maquetar({ lista: 240, pestana: 250 });
    render(<Tabs items={PESTANAS} activeId="uno" onChange={() => undefined} ariaLabel="Prueba" />);

    expect(screen.getByRole('tablist').scrollLeft).toBe(0);
  });

  it('corre la lista lo justo cuando la pestaña activa queda fuera por la derecha', () => {
    maquetar({ lista: 240, pestana: 640 });
    render(<Tabs items={PESTANAS} activeId="tres" onChange={() => undefined} ariaLabel="Prueba" />);

    // 400 px dentro de la lista + 80 de ancho + 16 de margen − 300 visibles.
    expect(screen.getByRole('tablist').scrollLeft).toBe(196);
  });
});

describe('Tabs — aria-controls', () => {
  it('solo la pestaña activa apunta a un panel, y ese panel existe', () => {
    render(
      <>
        <Tabs items={PESTANAS} activeId="dos" onChange={() => undefined} ariaLabel="Prueba" />
        <TabPanel tabId="uno" activeId="dos">Contenido uno</TabPanel>
        <TabPanel tabId="dos" activeId="dos">Contenido dos</TabPanel>
      </>,
    );

    const activa = screen.getByRole('tab', { name: 'Dos' });
    expect(activa).toHaveAttribute('aria-controls', 'panel-dos');
    expect(document.getElementById('panel-dos')).toHaveTextContent('Contenido dos');
    expect(screen.getByRole('tab', { name: 'Uno' })).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('tab', { name: 'Tres' })).not.toHaveAttribute('aria-controls');
  });
});

interface Fila {
  id: string;
  nombre: string;
}

const FILAS: Fila[] = [
  { id: 'a', nombre: 'Alfa' },
  { id: 'b', nombre: 'Beta' },
];

function tabla(onRowClick: (fila: Fila) => void, onAccion: () => void = () => undefined) {
  return (
    <DataTable<Fila>
      caption="Filas de prueba"
      columns={[{ id: 'nombre', header: 'Nombre', cell: (f) => f.nombre, mobile: 'primary' }]}
      rows={FILAS}
      rowKey={(f) => f.id}
      onRowClick={onRowClick}
      actions={() => (
        <button type="button" onClick={onAccion}>
          Editar
        </button>
      )}
    />
  );
}

describe('DataTable — la fila clicable también se abre con teclado', () => {
  it('la fila de escritorio recibe el foco y responde a Enter y a Espacio', () => {
    const alAbrir = jest.fn();
    render(tabla(alAbrir));

    const fila = within(screen.getByRole('table')).getByText('Beta').closest('tr');
    expect(fila).not.toBeNull();
    expect(fila).toHaveAttribute('tabindex', '0');

    fireEvent.keyDown(fila as HTMLElement, { key: 'Enter' });
    fireEvent.keyDown(fila as HTMLElement, { key: ' ' });

    expect(alAbrir).toHaveBeenCalledTimes(2);
    expect(alAbrir).toHaveBeenLastCalledWith(FILAS[1]);
  });

  it('una acción de la fila no abre además la fila', () => {
    const alAbrir = jest.fn();
    const alEditar = jest.fn();
    render(tabla(alAbrir, alEditar));

    const fila = within(screen.getByRole('table')).getByText('Alfa').closest('tr') as HTMLElement;
    const editar = within(fila).getByRole('button', { name: 'Editar' });
    fireEvent.click(editar);
    fireEvent.keyDown(editar, { key: 'Enter' });

    expect(alEditar).toHaveBeenCalledTimes(1);
    expect(alAbrir).not.toHaveBeenCalled();
  });

  it('sin `onRowClick` la fila no entra en el orden de tabulación', () => {
    render(
      <DataTable<Fila>
        caption="Filas de prueba"
        columns={[{ id: 'nombre', header: 'Nombre', cell: (f) => f.nombre, mobile: 'primary' }]}
        rows={FILAS}
        rowKey={(f) => f.id}
      />,
    );

    const fila = within(screen.getByRole('table')).getByText('Alfa').closest('tr');
    expect(fila).not.toHaveAttribute('tabindex');
  });
});
