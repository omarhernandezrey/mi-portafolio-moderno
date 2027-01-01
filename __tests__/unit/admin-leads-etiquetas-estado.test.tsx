/**
 * @jest-environment jsdom
 */

/**
 * El filtro de estado de Leads debe nombrar lo que muestran las filas
 * (StatusBadge). Este test impide que las dos listas vuelvan a divergir.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from '@testing-library/react';
import StatusBadge from '@/components/admin/ui/StatusBadge';
import { LEAD_STATUS_OPTIONS, LEAD_STATUSES } from '@/lib/admin/types';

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

  it('el formulario de alta nombra «cold» igual que el badge', () => {
    const { container } = render(<StatusBadge status="cold" />);
    const fuente = readFileSync(
      join(process.cwd(), 'src/app/admin/(dashboard)/leads/new/page.tsx'),
      'utf8'
    );
    expect(fuente).toContain(`{ value: 'cold', label: '${container.textContent}' }`);
  });
});
