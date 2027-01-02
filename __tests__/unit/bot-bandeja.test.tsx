/**
 * @jest-environment jsdom
 */

/**
 * Fase 6 del bot: la bandeja del admin. Indicadores sin cifras inventadas,
 * etiquetas con texto (nunca solo color) y la lista con sus no leídas.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import IndicadoresBot from '@/components/admin/bot/IndicadoresBot';
import TablaConversaciones from '@/components/admin/bot/TablaConversaciones';
import { EtiquetaEstado, nombreTemperatura } from '@/components/admin/bot/etiquetas';
import { calcularKpis, type ConteosMes, type FilaConversacion } from '@/lib/bot/admin';

const CERO: ConteosMes = { conversaciones: 0, conDatos: 0, cotizaciones: 0 };

const fila = (extra: Partial<FilaConversacion> = {}): FilaConversacion => ({
  id: '11111111-1111-4111-8111-111111111111',
  botStatus: 'open',
  temperature: 'warm',
  businessType: null,
  visitorName: null,
  ultimoMensaje: 'Mensaje de prueba',
  ultimoMensajeAt: '2026-12-13T15:00:00Z',
  noLeida: false,
  createdAt: '2026-12-13T14:00:00Z',
  ...extra,
});

describe('IndicadoresBot', () => {
  it('sin conversaciones dice «Sin datos» en vez de 0 % o una división por cero', () => {
    render(<IndicadoresBot kpis={calcularKpis({ actual: CERO, anterior: CERO, gastoMesUsd: 0 })} />);
    expect(screen.getAllByText('Sin datos')).toHaveLength(2); // tasa de captura y costo por lead
    expect(screen.getByText('US$0.00')).toBeInTheDocument();
  });

  it('sin cambio frente al mes anterior no pinta una insignia «0» junto al valor', () => {
    const { container } = render(<IndicadoresBot kpis={calcularKpis({ actual: CERO, anterior: CERO, gastoMesUsd: 0 })} />);
    expect(container.querySelector('[title="Frente al mes anterior"]')).toBeNull();
    expect(screen.getAllByText('El mes anterior: 0.').length).toBeGreaterThan(0);
  });

  it('un gasto de centavos no se muestra como cero', () => {
    render(<IndicadoresBot kpis={calcularKpis({ actual: CERO, anterior: CERO, gastoMesUsd: 0.003 })} />);
    expect(screen.getByText('Menos de US$0.01')).toBeInTheDocument();
  });

  it('si no se pudo sumar el gasto (Infinity) no pinta una cifra', () => {
    render(<IndicadoresBot kpis={calcularKpis({ actual: CERO, anterior: CERO, gastoMesUsd: Infinity })} />);
    expect(screen.queryByText(/Infinity/)).not.toBeInTheDocument();
    expect(screen.getByText('No se pudo sumar el gasto del mes.')).toBeInTheDocument();
  });
});

describe('etiquetas', () => {
  it('el estado siempre lleva texto', () => {
    render(<EtiquetaEstado estado="escalated" />);
    expect(screen.getByText('Pasada a usted')).toBeInTheDocument();
  });

  it('la temperatura empieza con mayúscula', () => {
    expect(nombreTemperatura('cold')).toMatch(/^F/);
  });
});

describe('TablaConversaciones', () => {
  it('marca las no leídas, dice «Sin dato» del negocio y enlaza al detalle', () => {
    render(<TablaConversaciones filas={[fila({ noLeida: true, visitorName: 'Ana' })]} />);
    expect(screen.getAllByText('Sin leer').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sin dato').length).toBeGreaterThan(0);
    const enlaces = screen.getAllByRole('link', { name: 'Abrir la conversación de Ana' });
    expect(enlaces[0]).toHaveAttribute('href', '/admin/bot/11111111-1111-4111-8111-111111111111');
  });

  it('una conversación de prueba lleva la etiqueta «Prueba» con texto; una real, no', () => {
    render(<TablaConversaciones filas={[fila({ esPrueba: true, visitorName: 'Omar' }), fila({ id: '22222222-2222-4222-8222-222222222222', visitorName: 'Ana' })]} />);
    expect(screen.getAllByText('Prueba').length).toBeGreaterThan(0);
    expect(screen.getAllByTitle('La abrió usted con su sesión: no cuenta en los indicadores').length).toBeGreaterThan(0);
  });

  it('el mensaje se pinta como texto, no como HTML', () => {
    const { container } = render(
      <TablaConversaciones filas={[fila({ ultimoMensaje: '<img src=x onerror="alert(1)">' })]} />,
    );
    expect(container.querySelector('img')).toBeNull();
  });
});
