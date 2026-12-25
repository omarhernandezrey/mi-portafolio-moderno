import { cn } from '@/lib/utils';

/**
 * `cn` fusiona clases con tailwind-merge. Sin conocer los tokens propios del
 * proyecto, tomaba `text-label` por un color y lo descartaba al llegar
 * `text-admin-ink`: el tamaño del texto se perdía sin avisar.
 */
describe('cn — tokens propios del proyecto', () => {
  it.each(['kicker', 'label', 'metric', 'metric-sm', 'section', '2xs', '3xs', '4xs'])(
    'conserva el tamaño text-%s junto a un color de texto',
    (token) => {
      expect(cn(`text-${token} font-semibold text-admin-ink`)).toBe(
        `text-${token} font-semibold text-admin-ink`,
      );
    },
  );

  it('un tamaño posterior pisa al anterior, sea propio o de Tailwind', () => {
    expect(cn('text-label', 'text-sm')).toBe('text-sm');
    expect(cn('text-sm', 'text-2xs')).toBe('text-2xs');
  });

  it('los radios por rol se pisan entre sí y con los de Tailwind', () => {
    expect(cn('rounded-card', 'rounded-none')).toBe('rounded-none');
    expect(cn('rounded-xl', 'rounded-field')).toBe('rounded-field');
  });

  it('las sombras de elevación se pisan entre sí', () => {
    expect(cn('shadow-e3', 'shadow-none')).toBe('shadow-none');
    expect(cn('shadow-e1', 'shadow-e4')).toBe('shadow-e4');
  });

  it('un color de texto sigue pisando a otro color de texto', () => {
    expect(cn('text-admin-muted', 'text-admin-ink')).toBe('text-admin-ink');
  });
});
