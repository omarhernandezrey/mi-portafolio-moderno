'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { esUrlHttps, type TarjetaProyecto } from '@/lib/bot/tarjetas';
import { BTN, BTN_ICONO, ICONO, NOTA } from './estilos';
import { useFocusTrap } from './useFocusTrap';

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
  /**
   * Escritorio: la demo se abre en una ventana propia, fija y centrada sobre la página (hasta 1100×700 px), en vez
   * de dentro de la pantalla de la tablet, que no da para verla (falla 3). Va en un portal a `document.body` porque
   * un `position: fixed` dentro del contenedor deformado por la escena se colocaría respecto a él.
   */
  flotante?: boolean;
}

/**
 * Visor de la demo en vivo dentro de la pantalla de la tablet. El `<iframe>` existe solo mientras el visor está
 * abierto. No se monta nada si la URL no es `https:` o si el servidor no comprobó que la demo admite marco
 * (`tarjeta.marco`, ver `src/lib/bot/marco.ts`): un sitio con `X-Frame-Options` pintaría una página de error.
 *
 * Aun así, la pista de abrirlo en una pestaña nueva está siempre a la vista: el sitio puede cambiar entre la
 * comprobación y la visita.
 */
export function VisorProyecto({ tarjeta, vertical, alVolver, flotante = false }: VisorProyectoProps) {
  const t = useTranslations('common.robotChat');
  const volverRef = useRef<HTMLButtonElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const ventanaRef = useRef<HTMLDivElement>(null);
  const tituloId = useId();
  const [medida, setMedida] = useState<Medida | null>(null);
  const [cargado, setCargado] = useState(false);
  const segura = esUrlHttps(tarjeta.demo) && tarjeta.marco === true;
  // La ventana flotante es un diálogo modal propio: Tab no sale de ella. Escape lo atiende el chat (cierra el visor).
  useFocusTrap(ventanaRef, flotante && segura, volverRef);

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

  // Si el área es más ancha que el ancho virtual (ventana flotante), el sitio se pinta a ese ancho: nunca se amplía.
  const anchoVirtual = Math.max(vertical ? ANCHO_VIRTUAL_VERTICAL : ANCHO_VIRTUAL_HORIZONTAL, medida?.ancho ?? 0);
  const escala = medida && medida.ancho > 0 ? medida.ancho / anchoVirtual : 1;
  const altoMarco = medida && medida.ancho > 0 ? medida.alto / escala : '100%';
  // El mismo nombre que el enlace de la tarjeta: un control, un nombre, y dice qué demo abre.
  const nombreEnlace = t('cards.project.newTab', { titulo: tarjeta.titulo });

  const contenido = (
    <div data-testid="visor-proyecto" className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between border-b border-primary/20 pl-1">
        <button ref={volverRef} type="button" data-testid="visor-volver" className={`${BTN} gap-1`} onClick={alVolver}>
          <svg {...ICONO}>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          {t('viewer.back')}
        </button>
        {/* En vertical el título pasa a su propio renglón: junto al botón no queda ancho para leerlo. */}
        <p id={tituloId} className={`${vertical ? 'order-last w-full px-1 pb-1' : 'min-w-0 flex-1 px-2'} truncate ${NOTA} font-semibold text-text-main`}>
          {tarjeta.titulo}
        </p>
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

  if (!flotante) return contenido;
  if (typeof document === 'undefined') return null;
  // `.tablet-pantalla` da a la ventana los mismos tokens fijos que la pantalla de la tablet (igual con las diez paletas).
  // z por encima del contenedor del robot (z-[9999]).
  return createPortal(
    <div className="tablet-pantalla fixed inset-0 z-[10000] flex items-center justify-center bg-background/80 p-4">
      <div
        ref={ventanaRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        className="flex h-[min(700px,86vh)] w-[min(1100px,92vw)] flex-col overflow-hidden rounded-xl border border-primary/20 bg-background text-text-main shadow-2xl"
      >
        {contenido}
      </div>
    </div>,
    document.body,
  );
}
