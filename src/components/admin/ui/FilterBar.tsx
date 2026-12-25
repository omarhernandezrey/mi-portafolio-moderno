import React from 'react';

export interface FilterBarProps
  extends Omit<React.FormHTMLAttributes<HTMLFormElement>, 'role' | 'aria-label'> {
  /** Nombre accesible de la barra: «Filtrar leads». */
  label: string;
  children: React.ReactNode;
}

/**
 * Barra de filtros de una lista: búsqueda, selectores y, si la vista filtra en
 * el servidor, su botón de enviar. Una sola fila desde `sm`; en móvil cada
 * control ocupa el ancho completo para conservar el objetivo táctil.
 *
 * Es un `<form role="search">`: las vistas de servidor le pasan `method` y
 * `action`; las de cliente, `onSubmit`. Los controles van con `hideLabel`
 * (el nombre sigue existiendo para el lector de pantalla) y el que deba
 * crecer lleva `containerClassName="sm:flex-1"`.
 */
export function FilterBar({ label, children, className = '', ...props }: FilterBarProps) {
  return (
    <form
      role="search"
      aria-label={label}
      className={`flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end ${className}`}
      {...props}
    >
      {children}
    </form>
  );
}
