/**
 * @jest-environment jsdom
 */

/**
 * El filtro de estado de Leads debe nombrar lo que muestran las filas
 * (StatusBadge). Este test impide que las dos listas vuelvan a divergir.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import StatusBadge from '@/components/admin/ui/StatusBadge';
import { LEAD_STATUS_OPTIONS, LEAD_STATUSES, type LeadStatus } from '@/lib/admin/types';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('@/lib/admin/client-fetch', () => ({ adminFetch: jest.fn() }));

import NuevoLeadPage from '@/app/admin/(dashboard)/leads/new/page';

describe('etiquetas de estado de leads', () => {
  it('cubre todos los estados de lead', () => {
    expect(LEAD_STATUS_OPTIONS.map((o) => o.value)).toEqual([...LEAD_STATUSES]);
  });

  it.each(LEAD_STATUS_OPTIONS.map((o) => [o.value, o.label]))(
    'la opción del filtro «%s» coincide con la etiqueta del badge',
    (value, label) => {
      const { container, unmount } = render(<StatusBadge status={value} />);
      expect(container.textContent).toBe(label);
      unmount();
    }
  );

  it('el formulario de alta ofrece Nuevo, Contactado y Frío con las etiquetas del badge', () => {
    render(<NuevoLeadPage />);
    const opciones = within(screen.getByLabelText('Estado inicial')).getAllByRole('option');
    expect(opciones.map((o) => (o as HTMLOptionElement).value)).toEqual(['new', 'contacted', 'cold']);
    for (const opcion of opciones) {
      const valor = (opcion as HTMLOptionElement).value as LeadStatus;
      const { container, unmount } = render(<StatusBadge status={valor} />);
      expect(opcion.textContent).toBe(container.textContent);
      unmount();
    }
  });
});
