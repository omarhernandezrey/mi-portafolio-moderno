import { Link } from '@/i18n/navigation';

interface CiudadEnlace {
  id: string;
  name: string;
}

interface CiudadesListaProps {
  ciudades: readonly CiudadEnlace[];
  /** Servicio cuya landing de ciudad se enlaza: `/servicios/<servicioId>/<ciudad>`. */
  servicioId: string;
  /** Nombre accesible de la lista. */
  etiqueta: string;
}

/**
 * Enlaces a las landings de ciudad en columnas con líneas finas. Cada enlace
 * ocupa la fila entera (≥44px de alto) y no lleva icono repetido.
 */
export default function CiudadesLista({ ciudades, servicioId, etiqueta }: CiudadesListaProps) {
  return (
    <ul aria-label={etiqueta} className="columns-2 gap-x-6 md:columns-4 md:gap-x-8">
      {ciudades.map((ciudad) => (
        <li key={ciudad.id} className="break-inside-avoid border-t border-[color:var(--site-line)]">
          <Link
            href={`/servicios/${servicioId}/${ciudad.id}`}
            className="flex min-h-11 items-center py-2 text-[0.9375rem] font-semibold text-text-main underline decoration-transparent decoration-1 underline-offset-4 transition-colors duration-base hover:decoration-[color:var(--primary-color)]"
          >
            {ciudad.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
