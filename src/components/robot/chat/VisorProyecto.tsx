'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { esUrlHttps, type TarjetaProyecto } from '@/lib/bot/tarjetas';
import { BTN, BTN_ICONO, ICONO, NOTA } from './estilos';

/**
 * Ancho (px) al que el sitio de la demo cree que está. La pantalla de la tablet es estrecha: se pinta el sitio
 * a un ancho de teléfono (vertical) o de portátil (horizontal) y se encoge con `transform: scale`, de modo que
 * la demo muestre su diseño real en vez de uno comprimido. Ajustables tras ver capturas.
 */
export const ANCHO_VIRTUAL_VERTICAL = 390;
export const ANCHO_VIRTUAL_HORIZONTAL = 1024;

interface Medida {
  ancho: number;
  alto: number;
}

export interface VisorProyectoProps {
  tarjeta: TarjetaProyecto;
  /** Pantalla vertical (teléfono) u horizontal: decide el ancho virtual y la composición de la barra. */
  vertical: boolean;
  alVolver: () => void;
}

/**
 * Visor de la demo en vivo dentro de la pantalla de la tablet. El `<iframe>` existe solo mientras el visor está
 * abierto. Si la URL no es `https:` no se monta nada.
 *
 * No se puede saber desde aquí si un sitio se deja incrustar (cabeceras `X-Frame-Options`/CSP): por eso la
 * pista de abrirlo en una pestaña nueva está siempre a la vista.
 */
export function VisorProyecto({ tarjeta, vertical, alVolver }: VisorProyectoProps) {
  const t = useTranslations('common.robotChat');
  const volverRef = useRef<HTMLButtonElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState<Medida | null>(null);
  const [cargado, setCargado] = useState(false);
  const segura = esUrlHttps(tarjeta.demo);

  // Al abrir, el foco va a «Volver al chat».
  useEffect(() => {
    if (segura) volverRef.current?.focus({ preventScroll: true });
  }, [segura]);

  // Mide el área disponible. Sin `ResizeObserver` (entornos viejos, pruebas) se queda sin escala: k = 1.
  useEffect(() => {
    const el = areaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver((entradas) => {
      const caja = entradas[0]?.contentRect;
      if (!caja) return;
      setMedida((previa) => (previa && previa.ancho === caja.width && previa.alto === caja.height ? previa : { ancho: caja.width, alto: caja.height }));
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, [segura]);

  if (!segura) return null;

  const anchoVirtual = vertical ? ANCHO_VIRTUAL_VERTICAL : ANCHO_VIRTUAL_HORIZONTAL;
  const escala = medida && medida.ancho > 0 ? medida.ancho / anchoVirtual : 1;
  const altoMarco = medida && medida.ancho > 0 ? medida.alto / escala : '100%';
  // El mismo nombre que el enlace de la tarjeta: un control, un nombre, y dice qué demo abre.
  const nombreEnlace = t('cards.project.newTab', { titulo: tarjeta.titulo });

  return (
    <div data-testid="visor-proyecto" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between border-b border-primary/20 pl-1">
        <button ref={volverRef} type="button" data-testid="visor-volver" className={`${BTN} gap-1`} onClick={alVolver}>
          <svg {...ICONO}>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          {t('viewer.back')}
        </button>
        {/* En vertical el título pasa a su propio renglón: junto al botón no queda ancho para leerlo. */}
        <p className={`${vertical ? 'order-last w-full px-1 pb-1' : 'min-w-0 flex-1 px-2'} truncate ${NOTA} font-semibold text-text-main`}>{tarjeta.titulo}</p>
        <a href={tarjeta.demo} target="_blank" rel="noopener noreferrer" aria-label={nombreEnlace} title={nombreEnlace} className={BTN_ICONO}>
          <svg {...ICONO}>
            <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
          </svg>
        </a>
      </div>

      <div ref={areaRef} className="relative min-h-0 flex-1 overflow-hidden">
        <iframe
          data-testid="visor-marco"
          src={tarjeta.demo}
          title={t('viewer.frameTitle', { titulo: tarjeta.titulo })}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="no-referrer"
          onLoad={() => setCargado(true)}
          className="block max-w-none border-0"
          style={{ width: anchoVirtual, height: altoMarco, transform: `scale(${escala})`, transformOrigin: 'top left' }}
        />
      </div>

      <p className={`shrink-0 border-t border-primary/20 px-2 py-1 ${NOTA} text-text-muted`}>
        <span role="status">{cargado ? '' : t('viewer.loading')}</span> {t('viewer.hint')}
      </p>
    </div>
  );
}
