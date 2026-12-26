import React from 'react';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { AdminButton } from './AdminButton';

/**
 * T-30: subir/bajar/editar/eliminar de una fila reordenable — markup
 * idéntico copiado carácter a carácter entre `contenido/page.tsx` y
 * `educacion/page.tsx` (cada uno con su propia función local del mismo
 * tamaño). Un solo primitivo para los dos.
 *
 * Son cuatro `AdminButton` de solo icono: 44 px al tacto, icono de 20 px y el
 * mismo estado deshabilitado que cualquier otro botón del panel.
 */
interface RowReorderActionsProps {
  disableUp: boolean;
  disableDown: boolean;
  busy: boolean;
  label: string;
  onUp: () => void;
  onDown: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export default function RowReorderActions({
  disableUp,
  disableDown,
  busy,
  label,
  onUp,
  onDown,
  onEdit,
  onDelete,
}: RowReorderActionsProps) {
  return (
    <>
      <AdminButton
        size="icon"
        onClick={onUp}
        disabled={disableUp || busy}
        aria-label={`Subir ${label}`}
        icon={<ArrowUp size={20} aria-hidden="true" />}
      />
      <AdminButton
        size="icon"
        onClick={onDown}
        disabled={disableDown || busy}
        aria-label={`Bajar ${label}`}
        icon={<ArrowDown size={20} aria-hidden="true" />}
      />
      <AdminButton
        size="icon"
        onClick={onEdit}
        aria-label={`Editar ${label}`}
        icon={<Pencil size={20} aria-hidden="true" />}
      />
      <AdminButton
        size="icon"
        variant="danger"
        onClick={onDelete}
        aria-label={`Eliminar ${label}`}
        icon={<Trash2 size={20} aria-hidden="true" />}
      />
    </>
  );
}
