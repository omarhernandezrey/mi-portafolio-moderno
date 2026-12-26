/**
 * @jest-environment jsdom
 */

/**
 * Gesto del panel «terminal de mercado» en las gráficas de serie: el eje de
 * valores va a la derecha, el último valor queda marcado sobre ese eje con una
 * etiqueta rellena y, al explorar, una cruz lleva la lectura a los dos ejes.
 * Todo sale de la serie real: aquí se comprueba contra los datos de entrada.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ActividadTradingChart } from '@/components/admin/metrics/ActividadTradingChart';
import { VelasSemanalesChart } from '@/components/admin/metrics/VelasSemanalesChart';
import { escalaBonita } from '@/components/admin/metrics/trading/escala';
import { anchoEtiqueta, cajaDeFecha, tapaMarca } from '@/components/admin/metrics/trading/EtiquetaEje';
import { fechaCorta } from '@/components/admin/metrics/trading/formato';
import { Segmented } from '@/components/admin/ui';
import { mediaMovil, velasSemanales } from '@/lib/metrics/series';
import { serieDePrueba } from './fixtures';

const DATOS = serieDePrueba(90);
const coma = (n: number) => n.toFixed(1).replace('.', ',');
const num = (el: Element | null, atributo: string) => Number(el?.getAttribute(atributo));

describe('escalaBonita', () => {
  it('empieza en 0, cubre el máximo y reparte marcas iguales (3 o 4)', () => {
    for (const maximo of [0.29, 0.8, 3.4, 7, 12.6, 48, 130]) {
      const { max, ticks } = escalaBonita(maximo);
      expect(ticks[0]).toBe(0);
      expect(ticks[ticks.length - 1]).toBe(max);
      expect(max).toBeGreaterThanOrEqual(maximo);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(4);
      const pasos = ticks.slice(1).map((t, i) => Number((t - ticks[i]).toFixed(6)));
      expect(new Set(pasos).size).toBe(1);
    }
  });

  it('con `entera` nunca parte una unidad', () => {
    for (const maximo of [1, 2, 3, 7, 23]) {
      const { ticks } = escalaBonita(maximo, { entera: true });
      expect(ticks.every(Number.isInteger)).toBe(true);
    }
    expect(escalaBonita(1, { entera: true }).ticks).toEqual([0, 1]);
  });

  it('sin actividad no divide por cero: deja una escala mínima legible', () => {
    expect(escalaBonita(0).max).toBeGreaterThan(0);
    expect(escalaBonita(Number.NaN).max).toBeGreaterThan(0);
  });

  it('dice cuántos decimales necesita la marca más fina', () => {
    expect(escalaBonita(3.4).decimales).toBe(0);
    expect(escalaBonita(1.2).decimales).toBe(1);
    expect(escalaBonita(0.12).decimales).toBe(2);
  });
});

describe('Segmented', () => {
  it('es un grupo de botones con `aria-pressed`; 44 px al tacto y compacto con puntero fino', () => {
    const alCambiar = jest.fn();
    render(
      <Segmented
        ariaLabel="Ventana de tiempo"
        value={30}
        onChange={alCambiar}
        options={[
          { value: 30, label: '30 d' },
          { value: 90, label: '90 d' },
        ]}
      />,
    );
    expect(screen.getByRole('group', { name: 'Ventana de tiempo' })).toBeInTheDocument();
    const b30 = screen.getByRole('button', { name: '30 d' });
    const b90 = screen.getByRole('button', { name: '90 d' });
    expect(b30).toHaveAttribute('aria-pressed', 'true');
    expect(b90).toHaveAttribute('aria-pressed', 'false');
    expect(b30.className).toContain('min-h-11');
    expect(b30.className).toContain('[@media(pointer:fine)]:min-h-7');
    fireEvent.click(b90);
    expect(alCambiar).toHaveBeenCalledWith(90);
  });
});

describe('ActividadTradingChart · eje derecho, último valor y cruz', () => {
  it('las marcas del eje de valores quedan a la derecha del último punto', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    const cxUltimo = num(container.querySelector('[data-punto-vivo] circle'), 'cx');
    const marcas = container.querySelectorAll('[data-eje-valores] text');
    expect(marcas.length).toBeGreaterThanOrEqual(2);
    marcas.forEach((m) => {
      expect(num(m, 'x')).toBeGreaterThan(cxUltimo);
      expect(m.getAttribute('text-anchor')).toBe('start');
    });
  });

  it('el último valor va en una etiqueta rellena sobre el eje, con texto en tinta y no en el color de la serie', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    const etiqueta = container.querySelector('[data-punto-vivo] [data-etiqueta-eje="ultimo"]')!;
    expect(etiqueta).not.toBeNull();
    expect(etiqueta.querySelector('rect')).toHaveAttribute('fill', 'var(--chart-1)');
    const texto = etiqueta.querySelector('text')!;
    expect(texto.textContent).toBe(`${coma(mediaMovil(DATOS.map((d) => d.commits), 7).at(-1)!)} /día`);
    expect(texto.getAttribute('fill')).toBeNull();
    expect(texto.getAttribute('class')).toContain('fill-admin-bg');
    expect(container.querySelector('[data-punto-vivo] [data-linea-ultimo]')).not.toBeNull();
  });

  it('en reposo no hay cruz; la lectura fija dice el último día real', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    expect(container.querySelector('[data-cruz]')).toBeNull();
    const ultimo = DATOS[DATOS.length - 1];
    const lectura = container.querySelector('[data-lectura="ultimo"]')!;
    expect(lectura).toHaveTextContent(fechaCorta(ultimo.fecha));
    expect(lectura).toHaveTextContent(`${ultimo.commits} commits`);
  });

  it('al explorar, la cruz lleva la fecha al eje de abajo y la media al eje de la derecha', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    const slider = screen.getByRole('slider');
    fireEvent.focus(slider);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });

    const visibles = DATOS.slice(-30);
    const mm = mediaMovil(DATOS.map((d) => d.commits), 7).slice(-30);
    const i = 28;

    const cruz = container.querySelector('[data-cruz]')!;
    expect(cruz.querySelectorAll('line')).toHaveLength(2);
    expect(cruz.querySelector('[data-etiqueta-eje="cursor-valor"] text')?.textContent).toBe(coma(mm[i]));
    expect(cruz.querySelector('[data-etiqueta-eje="cursor-fecha"] text')?.textContent).toBe(fechaCorta(visibles[i].fecha));
    expect(container.querySelector('[data-lectura="ultimo"]')).toBeNull();
    expect(screen.getByTestId('actividad-tooltip')).toHaveTextContent(`${visibles[i].commits} commits`);

    fireEvent.keyDown(slider, { key: 'Escape' });
    expect(container.querySelector('[data-cruz]')).toBeNull();
  });

  it('explica las dos marcas con una leyenda en texto', () => {
    render(<ActividadTradingChart data={DATOS} />);
    expect(screen.getByText('Media de 7 días')).toBeInTheDocument();
    expect(screen.getByText('Commits del día')).toBeInTheDocument();
  });

  it('las etiquetas de los ejes no usan hex ni colores de estado', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    fireEvent.focus(screen.getByRole('slider'));
    const svg = container.querySelector('svg[role="img"]')!.outerHTML;
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(svg).not.toMatch(/admin-(success|danger|warning|info)/);
  });
});

describe('VelasSemanalesChart · eje derecho, último cierre y cruz', () => {
  const velas = velasSemanales(DATOS, 13);

  it('las marcas del eje quedan a la derecha de la última vela y son enteras', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const velasDom = container.querySelectorAll('[data-vela]');
    const xUltima = num(velasDom[velasDom.length - 1].querySelector('line'), 'x1');
    const marcas = container.querySelectorAll('[data-eje-valores] text');
    expect(marcas.length).toBeGreaterThanOrEqual(2);
    marcas.forEach((m) => {
      expect(num(m, 'x')).toBeGreaterThan(xUltima);
      expect(m.textContent).toMatch(/^\d+$/);
    });
  });

  it('el cierre de la última semana va en la etiqueta rellena del eje', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const etiqueta = container.querySelector('[data-etiqueta-eje="ultimo"]')!;
    expect(etiqueta.querySelector('rect')).toHaveAttribute('fill', 'var(--chart-1)');
    expect(etiqueta.querySelector('text')?.textContent).toBe(String(velas[velas.length - 1].cierre));
  });

  it('en reposo la lectura fija resume la última semana real', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const ultima = velas[velas.length - 1];
    const lectura = container.querySelector('[data-lectura="ultimo"]')!;
    expect(lectura).toHaveTextContent(/Última semana/);
    expect(lectura).toHaveTextContent(`${ultima.total} commits`);
    expect(container.querySelector('[data-cruz]')).toBeNull();
  });

  it('al explorar, la cruz marca la semana abajo y su cierre a la derecha', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const slider = screen.getByRole('slider');
    fireEvent.focus(slider);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    const i = velas.length - 2;
    const cruz = container.querySelector('[data-cruz]')!;
    expect(cruz.querySelectorAll('line')).toHaveLength(2);
    expect(cruz.querySelector('[data-etiqueta-eje="cursor-valor"] text')?.textContent).toBe(String(velas[i].cierre));
    expect(cruz.querySelector('[data-etiqueta-eje="cursor-fecha"] text')?.textContent).toBe(fechaCorta(velas[i].desde));
    expect(container.querySelector('[data-lectura="ultimo"]')).toBeNull();
  });
});

describe('etiqueta del cursor sobre el eje de fechas', () => {
  it('su caja va centrada en el punto y se corre para no salirse del lienzo', () => {
    const ancho = anchoEtiqueta('30 nov');
    expect(cajaDeFecha(100, '30 nov', [0, 300])).toEqual([100 - ancho / 2, 100 + ancho / 2]);
    expect(cajaDeFecha(2, '30 nov', [0, 300])).toEqual([0, ancho]);
    expect(cajaDeFecha(299, '30 nov', [0, 300])).toEqual([300 - ancho, 300]);
  });

  it('tapa las marcas que pisa, aunque sea a medias, y deja las demás', () => {
    const caja = cajaDeFecha(100, '30 nov', [0, 300]);
    expect(tapaMarca(100, '30 nov', caja)).toBe(true);
    expect(tapaMarca(caja[1] + 6, '1 dic', caja)).toBe(true);
    expect(tapaMarca(200, '8 dic', caja)).toBe(false);
  });

  it('al explorar la gráfica principal no deja marcas a medias bajo la etiqueta', () => {
    const { container } = render(<ActividadTradingChart data={DATOS} />);
    const marcas = () => container.querySelectorAll('[data-marca-fecha]').length;
    const enReposo = marcas();
    expect(enReposo).toBeGreaterThan(1);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Explorar la serie día a día' }), { key: 'ArrowLeft' });
    expect(marcas()).toBeLessThan(enReposo);
  });

  it('al explorar las velas tampoco', () => {
    const { container } = render(<VelasSemanalesChart data={DATOS} />);
    const marcas = () => container.querySelectorAll('[data-marca-fecha]').length;
    const enReposo = marcas();
    expect(enReposo).toBeGreaterThan(1);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Explorar las semanas' }), { key: 'ArrowLeft' });
    expect(marcas()).toBeLessThan(enReposo);
  });
});

