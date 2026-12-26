import type { ReactNode } from 'react';
import SectionHeading from './SectionHeading';

interface PageHeaderProps {
  kicker?: ReactNode;
  /** El h1 de la página. Se pinta tal cual: el texto lo decide quien llama. */
  title: ReactNode;
  lead?: ReactNode;
  /** Dato real a la derecha del titular. */
  meta?: ReactNode;
  /** Migas u otro elemento que deba ir antes del titular. */
  before?: ReactNode;
  /** Acciones bajo la entradilla (botones `site-btn`). */
  children?: ReactNode;
  className?: string;
}

/**
 * Cabecera tipográfica de las páginas interiores. Despeja la barra fija,
 * pone el único h1 de la página y deja el fondo al lienzo: sin foto, sin
 * velo y sin partículas.
 */
export default function PageHeader({
  kicker,
  title,
  lead,
  meta,
  before,
  children,
  className,
}: PageHeaderProps) {
  return (
    <header className={className ? `site-page-header ${className}` : 'site-page-header'}>
      <div className="site-wrap">
        {before}
        <SectionHeading
          as="h1"
          size="page"
          kicker={kicker}
          title={title}
          lead={lead}
          meta={meta}
        />
        {children ? <div className="site-page-header__actions">{children}</div> : null}
      </div>
    </header>
  );
}
