/**
 * @jest-environment jsdom
 *
 * La tarjeta de cotización en inglés: textos del servidor en inglés y etiquetas de `en/common.json`.
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { TarjetaCotizacion } from '@/components/robot/chat/TarjetaCotizacion';
import enCommon from '@/locales/en/common.json';
import type { TarjetaCotizacion as DatosCotizacion } from '@/lib/bot/tarjetas';
import { datosDeCotizacion, tarjetaDeCotizacion } from '@/lib/bot/herramientas';

// next-intl es ESM y Jest no lo transforma: se simula con los textos reales de en/common.json.
jest.mock('next-intl', () => {
  const lookup = (obj: unknown, ruta: string): unknown => ruta.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
  return {
    useLocale: () => 'en',
    useTranslations: (ns: string) => (key: string, vals?: Record<string, string | number>) => {
      const base = lookup(jest.requireActual('@/locales/en/common.json'), ns.replace(/^common\./, ''));
      const texto = String(lookup(base, key) ?? `${ns}.${key}`);
      return texto.replace(/\{(\w+)\}/g, (_m, k: string) => String(vals?.[k] ?? ''));
    },
  };
});

jest.mock('@vercel/analytics', () => ({ track: jest.fn() }));
jest.mock('next/navigation', () => ({ usePathname: () => '/en/services' }));

const Q = enCommon.robotChat.cards.quote;

describe('tarjeta de cotización en inglés', () => {
  const tarjeta = tarjetaDeCotizacion(datosDeCotizacion('ecommerce', 'USD')) as DatosCotizacion;

  it('pinta servicio, precio, pago y plazo en inglés', () => {
    render(<TarjetaCotizacion tarjeta={tarjeta} />);
    const el = screen.getByTestId('tarjeta-cotizacion');
    expect(within(el).getByText('Online store with cart and payments')).toBeInTheDocument();
    expect(within(el).getByText(Q.paymentLabel).nextElementSibling).toHaveTextContent(/^one-time$/);
    expect(within(el).getByText(Q.termLabel).nextElementSibling).toHaveTextContent(/^12 business days from when the photos and texts arrive$/);
  });

  it('el detalle lleva inclusiones, lo que no incluye, dominio y muestra en inglés, sin Wompi', () => {
    render(<TarjetaCotizacion tarjeta={tarjeta} />);
    const el = screen.getByTestId('tarjeta-cotizacion');
    expect(within(el).getByText(Q.seeAll)).toBeInTheDocument();
    expect(within(el).getByText(Q.includedLabel)).toBeInTheDocument();
    expect(within(el).getByText('Online payment gateway')).toBeInTheDocument();
    expect(within(el).getByText(Q.notIncluded)).toBeInTheDocument();
    expect(within(el).getByText('Domain')).toBeInTheDocument();
    expect(within(el).getByText(/^The domain is not included/)).toBeInTheDocument();
    expect(within(el).getByText(/at no cost before you pay/)).toBeInTheDocument();
    expect(el.textContent).not.toMatch(/wompi/i);
  });

  it('un precio «desde» dice «up to» con el tope', () => {
    const desde = tarjetaDeCotizacion(datosDeCotizacion('seoTecnico', 'USD')) as DatosCotizacion;
    render(<TarjetaCotizacion tarjeta={desde} />);
    expect(screen.getByText(/^up to \$/)).toBeInTheDocument();
    expect(screen.getByText(/^from \$/)).toBeInTheDocument();
  });
});
