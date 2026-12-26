import React from 'react';
import Link from 'next/link';
import { clsx } from 'clsx';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-field font-semibold transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-50';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  // El primario es la única superficie rellena del panel: se reserva para la
  // acción principal de cada vista. `danger` usa sus tokens de estado.
  primary:
    'border border-primary bg-primary text-background shadow-e1 hover:bg-primary/90',
  secondary:
    'border border-admin-line bg-admin-raised text-admin-ink hover:border-text-muted/50 hover:bg-admin-line/70',
  ghost:
    'border border-transparent text-text-muted hover:bg-admin-raised hover:text-admin-ink',
  danger:
    'border border-admin-danger/30 bg-admin-danger/10 text-admin-danger hover:bg-admin-danger/15',
};

// T-29: las dos tallas suben a min-h-11 (44px) — el objetivo táctil mínimo
// que CLAUDE.md exige sin negociación. Antes `sm` quedaba en ~32px real.
const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 py-2 text-xs',
  md: 'min-h-11 px-3.5 py-2 text-label',
  // Solo icono: cuadrado de 44 px. El botón necesita `aria-label` y el icono
  // va a 20 px (18 es la talla de un icono que acompaña a un texto).
  icon: 'h-11 w-11 shrink-0 p-0',
};

export function adminButtonClasses({
  variant = 'secondary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return clsx(BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className);
}

interface AdminButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}

export function AdminButton({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  // En HTML un <button> sin `type` es `submit`: dentro de un formulario, un
  // «Limpiar» o un «Quitar línea» lo enviaría. Aquí hay que pedir el envío.
  type = 'button',
  ...props
}: AdminButtonProps) {
  return (
    <button
      type={type}
      className={adminButtonClasses({ variant, size, className })}
      {...props}
    >
      {icon}
      {children}
    </button>
  );
}

interface AdminButtonLinkProps
  extends React.ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
}

export function AdminButtonLink({
  variant = 'secondary',
  size = 'md',
  icon,
  className,
  children,
  ...props
}: AdminButtonLinkProps) {
  return (
    <Link
      className={adminButtonClasses({ variant, size, className })}
      {...props}
    >
      {icon}
      {children}
    </Link>
  );
}
