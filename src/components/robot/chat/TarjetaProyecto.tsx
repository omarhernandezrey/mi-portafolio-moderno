'use client';

import { useTranslations } from 'next-intl';
import { esUrlHttps, type TarjetaProyecto as DatosProyecto } from '@/lib/bot/tarjetas';
import { BTN, BTN_PRIMARIO, CUERPO, ICONO, NOTA } from './estilos';

export interface TarjetaProyectoProps {
  tarjeta: DatosProyecto;
  /** Identifica esta tarjeta dentro del historial: el visor devuelve el foco a su botón al cerrarse. */
  identidad: string;
  alVer: (tarjeta: DatosProyecto, identidad: string) => void;
}

/**
 * Un proyecto de la vitrina: título, descripción y sus acciones. Pinta exactamente lo que llega.
 *
 * - Demo que admite marco (`marco: true`, comprobado por el servidor): «Ver en vivo» dentro de la tablet y un
 *   enlace con icono para abrirla en una pestaña nueva.
 * - Si no lo admite o no se sabe (historial viejo): una sola acción, «Abrir en pestaña nueva». Nunca un visor
 *   que pinte la página de error del navegador (falla 1, segunda ronda).
 * - Sin acciones si la demo no es `https:`: ni el `href` ni el marco deben recibir otra cosa.
 */
export function TarjetaProyecto({ tarjeta, identidad, alVer }: TarjetaProyectoProps) {
  const t = useTranslations('common.robotChat');
  const demoSegura = esUrlHttps(tarjeta.demo);
  const conVisor = demoSegura && tarjeta.marco === true;
  const nombreEnlace = t('cards.project.newTab', { titulo: tarjeta.titulo });
  return (
    <li data-testid="tarjeta-proyecto" className="flex w-full flex-col gap-1 rounded-2xl border border-primary/20 bg-secondary-bg p-2">
      <p className={`${CUERPO} break-words font-semibold text-text-main`}>{tarjeta.titulo}</p>
      <p className={`${NOTA} break-words text-text-muted`}>{tarjeta.descripcion}</p>
      {demoSegura && !conVisor && (
        <div className="mt-0.5 flex items-center">
          <a
            data-testid="tarjeta-proyecto-abrir"
            href={tarjeta.demo}
            target="_blank"
            rel="noopener noreferrer"
            title={nombreEnlace}
            className={`${BTN_PRIMARIO} grow gap-1 hover:opacity-90`}
          >
            {t('cards.project.openNewTab')}
            <svg {...ICONO}>
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </a>
        </div>
      )}
      {conVisor && (
        <div className="mt-0.5 flex items-center gap-1">
          <button type="button" data-testid="tarjeta-proyecto-ver" data-tarjeta-ver={identidad} className={`${BTN_PRIMARIO} grow`} onClick={() => alVer(tarjeta, identidad)}>
            {t('cards.project.live')}
          </button>
          <a
            data-testid="tarjeta-proyecto-abrir"
            href={tarjeta.demo}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={nombreEnlace}
            title={nombreEnlace}
            className={`${BTN} shrink-0`}
          >
            <svg {...ICONO}>
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </a>
        </div>
      )}
    </li>
  );
}
