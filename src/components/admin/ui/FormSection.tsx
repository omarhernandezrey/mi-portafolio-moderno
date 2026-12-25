import React, { useId } from 'react';

export interface FormSectionProps {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  /** Columnas de la rejilla de campos desde `sm`. En móvil siempre es una. */
  columns?: 1 | 2;
  className?: string;
}

/**
 * Sección de un formulario largo: el encabezado a la izquierda y los campos a
 * la derecha desde `lg`; apilados por debajo. Varias secciones seguidas se
 * separan con un filete, sin tarjetas dentro de la tarjeta.
 *
 * Un campo que deba ocupar las dos columnas lleva
 * `containerClassName="sm:col-span-2"`.
 */
export function FormSection({
  title,
  description,
  children,
  columns = 2,
  className = '',
}: FormSectionProps) {
  const id = useId();

  return (
    <section
      aria-labelledby={id}
      className={`grid grid-cols-1 gap-4 border-t border-admin-line pt-5 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-8 ${className}`}
    >
      <div className="min-w-0">
        <h2 id={id} className="text-sm font-semibold leading-tight text-admin-ink">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-text-muted">{description}</p>
        )}
      </div>
      <div
        className={`grid min-w-0 grid-cols-1 gap-4 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}
      >
        {children}
      </div>
    </section>
  );
}

export interface FormActionsProps {
  children: React.ReactNode;
  /** Texto de apoyo a la izquierda: qué pasa al guardar, campos obligatorios. */
  note?: React.ReactNode;
  className?: string;
}

/**
 * Pie de formulario: la acción principal a la derecha y la de salida a su
 * lado. En móvil se apilan con la principal arriba, al alcance del pulgar.
 */
export function FormActions({ children, note, className = '' }: FormActionsProps) {
  return (
    <div
      className={`flex flex-col gap-3 border-t border-admin-line pt-4 sm:flex-row sm:items-center ${className}`}
    >
      {note && <p className="text-xs leading-relaxed text-text-muted">{note}</p>}
      <div className="flex flex-col-reverse gap-2 sm:ml-auto sm:flex-row sm:items-center">{children}</div>
    </div>
  );
}
