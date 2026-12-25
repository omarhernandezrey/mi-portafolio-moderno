'use client';

import { useCallback, useEffect, useId, useRef, type RefObject, type SyntheticEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { RUTA_POLITICA_PRIVACIDAD } from '@/data/bot-ventas';
import { usePathname } from 'next/navigation';
import { track } from '@vercel/analytics';
import { FaWhatsapp } from 'react-icons/fa';
import { buildWhatsAppUrl, getIntentMessage, type Locale } from '@/config/whatsapp';
import { MAX_CARACTERES_MENSAJE } from '@/lib/robot/chat/validation';
import type { MensajeChat } from '@/lib/robot/chat/types';
import { useFocusTrap } from './useFocusTrap';
import type { RobotChat } from './useRobotChat';

// Los dos tamaños de texto de la pantalla. Salen de variables del ámbito `.tablet-pantalla`
// (globals.css), que suben con la disposición para que el cuerpo quede en ~16 px ya proyectado en 3D.
// Ningún `text-xs`/`text-sm` suelto: se quedarían pequeños donde la pantalla encoge.
const CUERPO = 'text-[length:var(--pantalla-cuerpo)] leading-[1.4]';
const NOTA = 'text-[length:var(--pantalla-nota)] leading-[1.3]';

// Con puntero fino (ratón) los controles se compactan a 36 px para dejar sitio a la conversación;
// en táctil conservan los 44 px. `p-0`/`py-0` anulan el relleno global de botones en móvil
// (globals.css, ≤768 px), que dejaba los iconos en 4 px.
// Alturas táctiles en px, no en rem: globals.css baja `html` a 14 px en pantallas ≤375 px y `h-11` quedaría en 38,5 px.
// Foco: los iconos tocan el borde de la pantalla, que recorta lo que sobresale, así que su anillo va por dentro.
const BTN_ICONO =
  'inline-flex h-[44px] w-[44px] p-0 [@media(pointer:coarse)_and_(orientation:landscape)]:h-[52px] [@media(pointer:fine)]:h-9 [@media(pointer:fine)]:w-9 shrink-0 items-center justify-center rounded-lg text-text-main hover:bg-secondary-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40';
// El contorno es el del campo (`text-muted/60`, 3,9:1 sobre la superficie): con `primary/20` no se distinguía.
const BTN = `inline-flex min-h-[44px] min-w-[44px] [@media(pointer:fine)]:min-h-9 items-center justify-center rounded-lg border border-text-muted/60 bg-secondary-bg px-3 py-0 ${NOTA} text-text-main hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50`;
// Deshabilitado sin opacidad: superficie y tinta apagada (8,2:1), que se leen. El anillo de foco se
// separa del botón con el color de la pantalla; pegado a un botón del mismo color no se vería.
const BTN_PRIMARIO = `inline-flex min-h-[44px] min-w-[44px] [@media(pointer:fine)]:min-h-9 shrink-0 items-center justify-center rounded-lg bg-primary px-3 py-0 ${NOTA} font-semibold text-background enabled:hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-secondary-bg disabled:text-text-muted`;
// Campo de texto. Su alto mínimo es el objetivo táctil (44 px; 36 con ratón) y el contador vive dentro:
//  · vertical: una línea de texto y, debajo, el contador;
//  · horizontal: la pantalla es baja, así que el contador pasa a la derecha y la línea se centra en el alto
//    (relleno = la mitad de lo que sobra entre el alto mínimo, sin bordes, y la línea de 1,3).
const CAMPO = [
  'block w-full resize-none rounded-lg border border-text-muted/60 bg-secondary-bg px-2 [scrollbar-width:none]',
  // `!`: globals.css fuerza `textarea { font-size: 16px !important }` (evita el zoom de iOS).
  '!text-[length:var(--pantalla-cuerpo)] leading-[1.3] text-text-main placeholder:text-text-muted',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
  '[--campo-min:44px] [@media(pointer:fine)]:[--campo-min:36px] min-h-[var(--campo-min)]',
  'h-[calc(var(--pantalla-cuerpo)*1.3+var(--pantalla-nota)+11px)] pt-1 pb-[calc(var(--pantalla-nota)+5px)]',
  'group-data-[orientacion=horizontal]/pantalla:h-[calc(var(--pantalla-cuerpo)*1.3+10px)]',
  'group-data-[orientacion=horizontal]/pantalla:py-[max(4px,calc((var(--campo-min)-2px)/2-var(--pantalla-cuerpo)*0.65))]',
  'group-data-[orientacion=horizontal]/pantalla:pr-[calc(var(--pantalla-nota)*5.6+8px)]',
].join(' ');

/** Quita el prefijo de idioma de la ruta (las reglas de contexto de WhatsApp no lo llevan). */
export const sinLocale = (ruta: string | null): string => (ruta ?? '').replace(/^\/(es|en)(?=\/|$)/, '') || '/';

function Burbuja({ m, etiquetas }: { m: MensajeChat; etiquetas: { usuario: string; asistente: string; cancelado: string; error: string } }) {
  const esUsuario = m.rol === 'usuario';
  const nota = m.estado === 'cancelado' ? etiquetas.cancelado : m.estado === 'error' ? etiquetas.error : null;
  // La pantalla es estrecha en todas las disposiciones y el texto va grande: las respuestas del robot usan
  // todo el ancho del historial. Las del visitante siguen al 85 %, alineadas a la derecha.
  return (
    <li className={`flex flex-col ${esUsuario ? 'items-end' : 'items-start'}`}>
      <span className={`mb-0.5 ${NOTA} text-text-muted`}>{esUsuario ? etiquetas.usuario : etiquetas.asistente}</span>
      <p
        className={`whitespace-pre-wrap break-words rounded-2xl px-3 py-2 ${CUERPO} ${
          esUsuario ? 'max-w-[85%] bg-primary text-background' : 'max-w-full border border-primary/20 bg-secondary-bg text-text-main'
        }`}
      >
        {m.texto}
      </p>
      {nota && <span className={`mt-0.5 ${NOTA} italic text-text-muted`}>{nota}</span>}
    </li>
  );
}

const ICONO = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

/**
 * Esquinas redondeadas con el mismo radio visual (~13 px) en ambas orientaciones: los porcentajes
 * son sobre cada lado, así que se invierte la proporción en retrato (ancho 0.288 m, alto 0.498 m).
 */
const RADIO = { horizontal: 'rounded-[3%_/_4.5%]', vertical: 'rounded-[4.5%_/_2.6%]' } as const;

export interface ChatTabletProps {
  chat: RobotChat;
  /** Contenedor que el ancla de la escena proyecta sobre la pantalla de la tablet. */
  pantallaRef?: RefObject<HTMLDivElement | null>;
  /** Tablet en retrato (móvil o tablet en vertical): la pantalla es más alta que ancha. */
  vertical?: boolean;
}

/**
 * Chat dentro de la pantalla de la tablet. Siempre montado: el contenedor lo coloca y deforma
 * el ancla de la escena (sin `style` propio para no pisar su escritura imperativa) y el diálogo
 * aparece con un fundido cuando el primer plano está asentado. Texto plano: nunca se inyecta HTML.
 *
 * El diálogo lleva el ámbito `.tablet-pantalla` (globals.css): dentro, los tokens de color y de fuente
 * tienen valores fijos, así que la pantalla se ve igual con cualquiera de las diez paletas del sitio.
 */
export function ChatTablet({ chat, pantallaRef, vertical = false }: ChatTabletProps) {
  const t = useTranslations('common.robotChat');
  const locale: Locale = useLocale() === 'en' ? 'en' : 'es';
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  const hintId = useId();
  const lista = chat.pantallaLista;

  // En pantalla táctil el foco inicial va al diálogo: enfocar el campo abriría el teclado y taparía la tablet
  // antes de verla. Con ratón y teclado se escribe directamente.
  const focoInicial = useCallback(
    () => (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches ? dialogRef.current : inputRef.current),
    [],
  );
  useFocusTrap(dialogRef, lista, focoInicial);

  // Escape cierra (el robot guarda la tablet). Solo con la pantalla lista.
  const { cerrar } = chat;
  useEffect(() => {
    if (!lista) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar();
      }
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [cerrar, lista]);

  const ocupado = chat.estado === 'pensando' || chat.estado === 'respondiendo';
  const enCurso: MensajeChat | null = chat.estado === 'respondiendo' ? (chat.mensajes[chat.mensajes.length - 1] ?? null) : null;
  const completos = enCurso ? chat.mensajes.slice(0, -1) : chat.mensajes;
  const vacio = chat.borrador.trim() === '';
  // Con transporte real, el visitante ve que es una IA y que se guarda la conversación antes de escribir.
  const presentacion = !chat.desarrollo;
  const avisoDatos = !chat.desarrollo && chat.mensajes.length === 0;

  // Autoscroll al final (sin animación: respeta prefers-reduced-motion). También al quedar
  // lista la pantalla: al reabrir el chat se ve el último mensaje, no el primero.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.mensajes, chat.estado, lista]);

  const etiquetas = {
    usuario: t('roleUser'),
    asistente: t('roleAssistant'),
    cancelado: t('cancelled'),
    error: t('failed'),
  };
  const whatsappUrl = buildWhatsAppUrl(getIntentMessage(sinLocale(pathname), locale, 'service'));
  // Con ancla: el contenedor lo coloca y muestra la proyección. Sin ancla (sin WebGL, pruebas):
  // ocupa el escenario. Nunca captura clics: solo el diálogo listo los recibe.
  const contenedor = pantallaRef
    ? 'pointer-events-none invisible absolute left-0 top-0 origin-top-left'
    : 'pointer-events-none absolute inset-0';
  // Al aparecer: visibilidad inmediata (el foco inicial funciona). Al ocultarse: fundido y luego invisible.
  const estado = lista
    ? 'pointer-events-auto opacity-100 transition-opacity duration-200 motion-reduce:transition-none'
    : 'pointer-events-none invisible opacity-0 transition-[opacity,visibility] duration-200 motion-reduce:transition-none';
  const detener = (e: SyntheticEvent) => e.stopPropagation();

  return (
    <div ref={pantallaRef} className={contenedor}>
      <div
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        aria-hidden={lista ? undefined : true}
        inert={!lista}
        onClick={detener}
        onKeyDown={(e) => {
          // Escape con el foco dentro; Tab no se detiene para que la trampa de foco (en document) lo vea.
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cerrar();
          }
        }}
        onPointerDown={detener}
        data-orientacion={vertical ? 'vertical' : 'horizontal'}
        className={`tablet-pantalla group/pantalla flex h-full w-full flex-col overflow-hidden ${RADIO[vertical ? 'vertical' : 'horizontal']} bg-background outline-none text-text-main ${estado}`}
      >
        {/* En horizontal la tablet se ve más inclinada y la perspectiva aplasta la cabecera (44 → 38 px en pantalla): 52 px de maqueta la dejan en ≥44. */}
        <header className="flex h-[44px] [@media(pointer:coarse)_and_(orientation:landscape)]:h-[52px] [@media(pointer:fine)]:h-9 shrink-0 items-center justify-between gap-1 border-b border-primary/20 pl-2">
          {/* globals.css deja fuera de la pantalla su `h2 { font-size: 1.5rem !important }` de ≤375 px, que truncaba el título. */}
          <h2 id={titleId} className={`truncate ${NOTA} font-semibold text-primary`}>
            {t('dialogTitle')}
          </h2>
          <div className="flex items-center">
            {/* WhatsApp: icono oficial pequeño con un pulso suave (solo si se permite movimiento). */}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t('whatsappCta')} (${t('whatsappHint')})`}
              title={t('whatsappCta')}
              onClick={() => track('whatsapp_click', { intent: 'robot-chat', page: sinLocale(pathname) })}
              className={`${BTN_ICONO} relative`}
            >
              <span aria-hidden="true" className="absolute inset-3 rounded-full bg-whatsapp/30 motion-safe:animate-ping" />
              <FaWhatsapp aria-hidden="true" size={20} className="relative text-whatsapp" />
            </a>
            <button type="button" className={BTN_ICONO} onClick={chat.cerrar} aria-label={t('close')} title={t('close')}>
              <svg {...ICONO}>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </header>
        <p id={descId} className="sr-only">
          {t('dialogDescription')}
        </p>

        {chat.desarrollo && <p className={`shrink-0 bg-secondary-bg px-2 py-0.5 ${NOTA} text-text-muted`}>{t('devLabel')}</p>}

        {/* Región desplazable enfocable: el historial se puede leer con el teclado. */}
        <div
          ref={logRef}
          role="region"
          aria-label={t('historyLabel')}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          {/* Presentación fija: no la genera el modelo, no se guarda ni se manda al servidor. */}
          {presentacion && (
            <ol aria-label={t('roleAssistant')} className="mb-1.5 flex flex-col">
              <Burbuja m={{ id: 'presentacion', rol: 'asistente', texto: t('intro'), estado: 'ok' }} etiquetas={etiquetas} />
            </ol>
          )}
          {/* Solo los mensajes completos están en la región viva: no se anuncia token a token. */}
          <ol aria-label={t('historyLabel')} aria-live="polite" aria-relevant="additions" className="flex flex-col gap-1.5">
            {completos.map((m) => (
              <Burbuja key={m.id} m={m} etiquetas={etiquetas} />
            ))}
          </ol>
          {chat.desarrollo && completos.length === 0 && !enCurso && !ocupado && <p className={`${NOTA} text-text-muted`}>{t('empty')}</p>}
          {enCurso && (
            <ol aria-hidden="true" className="mt-1.5 flex flex-col gap-1.5">
              <Burbuja m={enCurso} etiquetas={etiquetas} />
            </ol>
          )}
          {/* Siempre montado: los lectores de pantalla anuncian el cambio de texto, no la inserción. */}
          <p role="status" className={chat.estado === 'pensando' ? `mt-1.5 ${NOTA} text-text-muted motion-safe:animate-pulse` : 'sr-only'}>
            {chat.estado === 'pensando' ? t('thinking') : ''}
          </p>
          {chat.estado === 'error' && chat.error && (
            <div role="alert" className={`mt-1.5 flex flex-col gap-1 rounded-lg border border-primary bg-secondary-bg p-2 ${CUERPO} text-text-main`}>
              <span>{t(`errors.${chat.error}`)}</span>
              <button type="button" className={`${BTN} self-start`} onClick={chat.reintentar}>
                {t('retry')}
              </button>
            </div>
          )}
        </div>

        {avisoDatos && (
          <p className={`shrink-0 border-t border-primary/20 px-2 pt-1 ${NOTA} text-text-muted`}>
            {t('dataNotice')}{' '}
            <Link
              href={RUTA_POLITICA_PRIVACIDAD}
              target="_blank"
              rel="noopener noreferrer"
              // Con ratón el enlace no reserva los 44 px táctiles: el aviso baja a una línea y deja sitio al historial.
              className="inline-flex min-h-[44px] items-center rounded-sm py-0 font-medium text-primary underline underline-offset-2 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [@media(pointer:fine)]:min-h-0"
            >
              {t('privacyLink')}
            </Link>
          </p>
        )}

        <form
          className="flex shrink-0 items-end gap-1 border-t border-primary/20 p-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ocupado && !vacio) chat.enviar();
          }}
        >
          <label htmlFor={`${titleId}-in`} className="sr-only">
            {t('inputLabel')}
          </label>
          <div className="relative min-w-0 flex-1">
            <textarea
              id={`${titleId}-in`}
              ref={inputRef}
              value={chat.borrador}
              maxLength={MAX_CARACTERES_MENSAJE}
              rows={1}
              placeholder={t('inputPlaceholder')}
              aria-describedby={hintId}
              onChange={(e) => chat.cambiarBorrador(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (!ocupado && !vacio) chat.enviar();
                }
              }}
              className={CAMPO}
            />
            <span
              id={hintId}
              className="pointer-events-none absolute bottom-0.5 right-1.5 text-[length:var(--pantalla-nota)] tabular-nums leading-none text-text-muted group-data-[orientacion=horizontal]/pantalla:bottom-auto group-data-[orientacion=horizontal]/pantalla:right-2 group-data-[orientacion=horizontal]/pantalla:top-1/2 group-data-[orientacion=horizontal]/pantalla:-translate-y-1/2"
            >
              <span className="sr-only">{t('inputHint')}. </span>
              {t('counter', { count: chat.borrador.length, max: MAX_CARACTERES_MENSAJE })}
            </span>
          </div>
          {ocupado && (
            <button type="button" className={BTN} onClick={chat.cancelar}>
              {t('cancel')}
            </button>
          )}
          <button type="submit" className={BTN_PRIMARIO} disabled={vacio || ocupado}>
            {t('send')}
          </button>
        </form>
      </div>
    </div>
  );
}
