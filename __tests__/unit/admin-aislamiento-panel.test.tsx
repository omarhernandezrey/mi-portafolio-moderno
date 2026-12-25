/**
 * @jest-environment jsdom
 */

/**
 * El panel vive dentro de `.admin-shell` y el sitio público declara reglas
 * globales de elemento (`a`, `button`) que le alcanzan igual. Dos defectos
 * medidos con un `:hover` real se quedan aquí bajo guardia:
 *
 * 1. `a:hover, button:hover { color: var(--text-color) }` pesa (0,1,1) y le
 *    ganaba al `text-*` de cualquier botón del panel: el primario pasaba a
 *    tinta clara sobre naranja (contraste 1,98).
 * 2. El menú de fila se portalea a `<body>`: sin `admin-shell` en el propio
 *    panel flotante los tokens `--admin-*` no resuelven y sale sin tema.
 */

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RowActionItem, RowActionsMenu } from '@/components/admin/ui';

// Headless UI posiciona el menú con floating-ui, que observa tamaños; jsdom no
// trae `ResizeObserver`.
class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
});

const css = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');

/** Selectores de toda regla cuyo bloque repinta `color` con el cursor encima. */
function selectoresDeHoverGlobal(): string[] {
  const reglas = css.match(/[^{}]+\{[^{}]*\}/g) ?? [];
  return reglas
    .map((regla) => {
      const [selector, cuerpo] = regla.split('{');
      return { selector: selector.replace(/\/\*[\s\S]*?\*\//g, '').trim(), cuerpo };
    })
    .filter(({ selector }) => /(^|,)\s*(a|button):hover/.test(selector))
    .filter(({ cuerpo }) => /(^|[;\s])color\s*:/.test(cuerpo))
    .flatMap(({ selector }) => selector.split(',').map((s) => s.trim()));
}

describe('aislamiento del panel frente a las reglas globales del sitio', () => {
  it('la regla global de hover existe y excluye al panel en cada selector', () => {
    const selectores = selectoresDeHoverGlobal();
    expect(selectores.length).toBeGreaterThan(0);
    for (const selector of selectores) {
      expect(selector).toContain(':not(:where(.admin-shell *))');
    }
  });

  it('la exclusión no sube la especificidad: no usa `:not(.admin-shell …)` a secas', () => {
    for (const selector of selectoresDeHoverGlobal()) {
      expect(selector).not.toMatch(/:not\(\.admin-shell/);
    }
  });

  it('el menú de fila, portaleado fuera del armazón, lleva el tema del panel', async () => {
    const user = userEvent.setup();
    render(
      <RowActionsMenu label="Cliente de prueba">
        <RowActionItem icon={<span aria-hidden="true" />} onClick={() => undefined}>
          Abrir
        </RowActionItem>
      </RowActionsMenu>,
    );

    await user.click(screen.getByRole('button', { name: 'Más acciones para Cliente de prueba' }));

    const menu = await screen.findByRole('menu');
    expect(menu.classList.contains('admin-shell')).toBe(true);
    expect(menu.closest('.admin-shell')).toBe(menu);
  });
});
