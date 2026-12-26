import type { ReactNode } from 'react';

type HeadingTag = 'h1' | 'h2' | 'h3';

interface SectionHeadingProps {
  /** Rótulo corto sobre el titular. Solo donde ya existía; no se añaden nuevos. */
  kicker?: ReactNode;
  title: ReactNode;
  /** Entradilla, una o dos frases. */
  lead?: ReactNode;
  /** Dato real que acompaña al titular (un conteo, una fecha). Nunca adorno. */
  meta?: ReactNode;
  as?: HeadingTag;
  id?: string;
  /** `page` para el h1 de una página interior; `sm` para un bloque dentro de una sección. */
  size?: 'section' | 'page' | 'sm';
  className?: string;
}

const CLASE_POR_TAMANO: Record<NonNullable<SectionHeadingProps['size']>, string> = {
  section: 'site-title',
  page: 'site-title site-title--page',
  sm: 'site-title site-title--sm',
};

/**
 * Encabezado de sección del sitio público: a la izquierda sobre la rejilla,
 * titular en Fraunces recto, entradilla con medida de lectura y, si existe,
 * un dato real a la derecha. Sin estado ni efectos: sirve igual en un
 * componente de servidor que en uno de cliente.
 */
export default function SectionHeading({
  kicker,
  title,
  lead,
  meta,
  as: Tag = 'h2',
  id,
  size = 'section',
  className,
}: SectionHeadingProps) {
  return (
    <header className={className ? `site-heading ${className}` : 'site-heading'}>
      <div className="site-heading__main">
        {kicker ? <p className="site-kicker">{kicker}</p> : null}
        <Tag id={id} className={CLASE_POR_TAMANO[size]}>
          {title}
        </Tag>
        {lead ? <p className="site-lead">{lead}</p> : null}
      </div>
      {meta ? <div className="site-heading__meta">{meta}</div> : null}
    </header>
  );
}
