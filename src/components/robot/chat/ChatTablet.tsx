'use client';

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type SyntheticEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { RUTA_POLITICA_PRIVACIDAD } from '@/data/bot-ventas';
import { FaWhatsapp } from 'react-icons/fa';
import { decidirDesplazamiento, posicionAncla } from '@/lib/robot/chat/desplazamiento';
import { ENLACES_INTERNOS_CHAT, partirEnlacesInternos } from '@/lib/robot/chat/enlaces';
import { MAX_CARACTERES_MENSAJE } from '@/lib/robot/chat/validation';
import type { MensajeChat } from '@/lib/robot/chat/types';
import { esUrlHttps, type Tarjeta, type TarjetaProyecto as DatosProyecto } from '@/lib/bot/tarjetas';
import { EnlaceWhatsApp, sinLocale, useWhatsApp } from './enlaceWhatsApp';
import { BTN, BTN_CABECERA, BTN_CONFIRMAR, BTN_ICONO, BTN_PRIMARIO, BTN_TEXTO, BTN_TEXTO_SECUNDARIO, CUERPO, ICONO, NOTA } from './estilos';
import { TarjetaCotizacion } from './TarjetaCotizacion';
import { TarjetaProyecto } from './TarjetaProyecto';
import { useFocusTrap } from './useFocusTrap';
import { VisorProyecto } from './VisorProyecto';
import type { RobotChat } from './useRobotChat';

// Campo de texto. Con un renglón mide el objetivo táctil (44 px; 36 con ratón): sus medidas (`--campo-min`,
// `--campo-relleno`) las declara el ámbito `.tablet-pantalla` en globals.css. Crece con lo que se escribe
// (`--campo-lineas`, que fija `useRenglonesDelCampo`) y, pasado el máximo, se desplaza por dentro.
// Nada se pinta encima del texto: el contador va fuera del campo.
const CAMPO = [
  'block w-full resize-none rounded-lg border border-text-muted/60 bg-secondary-bg px-2 [scrollbar-width:none]',
  // `!`: globals.css fuerza `textarea { font-size: 16px !important }` (evita el zoom de iOS).
  '!text-[length:var(--pantalla-cuerpo)] leading-[1.3] text-text-main placeholder:text-text-muted',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
  'min-h-[var(--campo-min)] py-[var(--campo-relleno)]',
  'h-[calc(var(--campo-lineas)*var(--pantalla-cuerpo)*1.3+var(--campo-relleno)*2+2px)]',
].join(' ');

/** Botones de arranque bajo el saludo (claves de `robotChat.starters`). */
const ARRANQUES = ['pagina', 'tienda', 'trabajos'] as const;

/** Renglones que llega a mostrar el campo antes de desplazarse por dentro. La pantalla apaisada es baja. */
const MAX_RENGLONES_CAMPO = { vertical: 3, horizontal: 2 } as const;
/** El contador solo se enseña cuando ya queda poco: antes ocupaba sitio en un campo estrecho sin decir nada. */
const CONTADOR_VISIBLE_DESDE = Math.floor(MAX_CARACTERES_MENSAJE * 0.8);
/** Con el tope encima gana peso y tinta de cuerpo; en el tope lo dice con palabras, no solo con la cifra. */
const CONTADOR_ENFASIS_DESDE = Math.floor(MAX_CARACTERES_MENSAJE * 0.95);
/**
 * «Sí, borrar» aparece bajo el punto donde estaba «Nueva conversación» (medido en producción a 375 y a 1440): el
 * segundo toque de un doble toque, o el segundo clic de un doble clic, borraba sin preguntar. Durante este margen la
 * confirmación no responde. 500 ms es el intervalo de doble clic por defecto de Windows (la prueba simuló un doble
 * toque de 120 ms); quien confirma de verdad tarda más en leer la pregunta.
 */
export const GUARDA_CONFIRMAR_MS = 500;

/**
 * Hace crecer el campo con lo que se escribe: mide cuántos renglones pide el texto y los deja en
 * `--campo-lineas`, de uno al máximo. Se mide con el campo en un renglón, porque un `textarea` nunca
 * informa de menos alto del que ya tiene.
 *
 * Se mide al cambiar el texto y también al cambiar el ancho del campo, que se estrecha mientras está
 * «Cancelar» y vuelve a ensancharse después sin que el texto cambie.
 */
function ajustarRenglones(el: HTMLTextAreaElement, maximo: number) {
  // Vacío es un renglón, sin medir: el navegador cuenta el marcador de posición en `scrollHeight` y,
  // con el campo estrecho, el marcador se parte en dos y dejaba el campo vacío en dos renglones.
  if (el.value === '') {
    el.style.setProperty('--campo-lineas', '1');
    return;
  }
  const estilo = getComputedStyle(el);
  const renglon = parseFloat(estilo.lineHeight);
  if (!(renglon > 0)) return; // sin maquetación no hay qué medir: se queda en un renglón
  el.style.setProperty('--campo-lineas', '1');
  const relleno = (parseFloat(estilo.paddingTop) || 0) + (parseFloat(estilo.paddingBottom) || 0);
  const pedidos = Math.round((el.scrollHeight - relleno) / renglon);
  el.style.setProperty('--campo-lineas', String(Math.min(maximo, Math.max(1, pedidos))));
  // Pasado el máximo el campo se desplaza por dentro. Con el cursor al final, lo último escrito queda a
  // la vista; si se está corrigiendo más arriba, no se mueve.
  if (el.selectionStart === el.value.length) el.scrollTop = el.scrollHeight;
}

function useRenglonesDelCampo(campo: RefObject<HTMLTextAreaElement | null>, texto: string, maximo: number, visible: boolean) {
  useLayoutEffect(() => {
    if (campo.current) ajustarRenglones(campo.current, maximo);
  }, [campo, texto, maximo, visible]);

  useEffect(() => {
    const el = campo.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Solo el ancho: el alto lo cambia la propia medición. El primer aviso llega al empezar a observar y
    // repasa la medida con la maquetación ya asentada.
    let ancho: number | undefined;
    let cuadro = 0;
    const observador = new ResizeObserver((entradas) => {
      const nuevo = entradas[0]?.contentRect.width;
      if (nuevo === undefined || nuevo === ancho) return;
      ancho = nuevo;
      // Se mide en el cuadro siguiente: cambiar el alto del campo dentro de su propio aviso deja al
      // observador con avisos sin entregar, y el navegador lo cuenta como un error de la página.
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => ajustarRenglones(el, maximo));
    });
    observador.observe(el);
    return () => {
      cancelAnimationFrame(cuadro);
      observador.disconnect();
    };
  }, [campo, maximo, visible]);
}

export { sinLocale };

function ListaTarjetas({ idMensaje, tarjetas, alVer }: { idMensaje: string; tarjetas: readonly Tarjeta[]; alVer: (tarjeta: DatosProyecto, identidad: string) => void }) {
  const t = useTranslations('common.robotChat');
  return (
    <ul aria-label={t('cards.label')} className="mt-1 flex w-full flex-col gap-1">
      {tarjetas.map((tarjeta) =>
        tarjeta.tipo === 'proyecto' ? (
          <TarjetaProyecto key={`p:${tarjeta.id}`} tarjeta={tarjeta} identidad={`${idMensaje}:${tarjeta.id}`} alVer={alVer} />
        ) : (
          <TarjetaCotizacion key={`c:${tarjeta.servicio}`} tarjeta={tarjeta} />
        ),
      )}
    </ul>
  );
}

/**
 * Texto de una respuesta del robot con las rutas internas de la lista (la política de privacidad del aviso
 * de autorización) como enlace. Cada trozo es un nodo de texto o un `Link` a una ruta fija: nunca HTML.
 * Lo que escribe el visitante no pasa por aquí.
 */
function TextoConEnlaces({ texto }: { texto: string }) {
  // Abre en pestaña nueva: el nombre del enlace lo dice (WCAG G201) sin añadir nada visible a la respuesta.
  const aviso = useTranslations('common.robotChat')('newTab');
  return (
    <>
      {partirEnlacesInternos(texto, ENLACES_INTERNOS_CHAT).map((trozo, i) =>
        trozo.tipo === 'texto' ? (
          <Fragment key={i}>{trozo.texto}</Fragment>
        ) : (
          <Link
            key={i}
            href={trozo.ruta}
            target="_blank"
            rel="noopener noreferrer"
            // Como el enlace del aviso de datos: en línea, con el área táctil en el relleno vertical y el anillo en el texto.
            className="group/enlace inline py-[16px] font-medium text-primary underline underline-offset-2 hover:opacity-90 focus-visible:outline-none [@media(pointer:fine)]:py-0"
          >
            <span className="rounded-sm group-focus-visible/enlace:ring-2 group-focus-visible/enlace:ring-primary">{trozo.ruta}</span>
            <span className="sr-only"> {aviso}</span>
          </Link>
        ),
      )}
    </>
  );
}

function Burbuja({
  m,
  etiquetas,
  pie,
  sinRotulo = false,
}: {
  m: MensajeChat;
  etiquetas: { usuario: string; asistente: string; cancelado: string; error: string };
  /** Lo que va bajo la burbuja, a todo el ancho (las tarjetas). */
  pie?: ReactNode;
  /** Sin rótulo de rol (el saludo: su lista ya lo nombra para los lectores de pantalla). */
  sinRotulo?: boolean;
}) {
  const esUsuario = m.rol === 'usuario';
  const nota = m.estado === 'cancelado' ? etiquetas.cancelado : m.estado === 'error' ? etiquetas.error : null;
  // La pantalla es estrecha en todas las disposiciones y el texto va grande: las respuestas del robot usan
  // todo el ancho del historial. Las del visitante siguen al 85 %, alineadas a la derecha.
  // El rol lo dicen la alineación y la burbuja; el rótulo queda para los lectores de pantalla, igual en todos.
  // La del visitante es un tinte del primario con la tinta del texto: en primario lleno parecía un botón.
  return (
    <li data-mensaje={m.id} className={`flex flex-col ${esUsuario ? 'items-end' : 'items-start'}`}>
      {!sinRotulo && <span className="sr-only">{esUsuario ? etiquetas.usuario : etiquetas.asistente}</span>}
      <p
        className={`whitespace-pre-wrap break-words rounded-2xl px-3 py-2 ${CUERPO} ${
          esUsuario ? 'max-w-[85%] border border-primary/40 bg-primary/15 text-text-main' : 'max-w-full border border-primary/20 bg-secondary-bg text-text-main'
        }`}
      >
        {esUsuario ? m.texto : <TextoConEnlaces texto={m.texto} />}
      </p>
      {nota && <span className={`mt-0.5 ${NOTA} italic text-text-muted`}>{nota}</span>}
      {pie}
    </li>
  );
}

/**
 * Esquinas redondeadas con el mismo radio visual (~13 px) en ambas orientaciones: los porcentajes
 * son sobre cada lado, así que se invierte la proporción en retrato (ancho 0.288 m, alto 0.498 m).
 */
const RADIO = { horizontal: 'rounded-[3%_/_4.5%]', vertical: 'rounded-[4.5%_/_2.6%]' } as const;

type Desborde = 'ninguno' | 'arriba' | 'abajo' | 'ambos';

/**
 * Máscara del historial según el lado que tiene contenido fuera de vista. Solo usa el canal alfa de la tinta
 * del tema (`--text-color`): ningún color literal. Una máscara no se anima, así que `motion-reduce` no cambia nada.
 */
const MASCARA: Record<Desborde, string> = {
  ninguno: '',
  abajo: '[mask-image:linear-gradient(to_bottom,var(--text-color)_calc(100%-28px),transparent)]',
  arriba: '[mask-image:linear-gradient(to_bottom,transparent,var(--text-color)_28px)]',
  ambos: '[mask-image:linear-gradient(to_bottom,transparent,var(--text-color)_28px,var(--text-color)_calc(100%-28px),transparent)]',
};

export interface ChatTabletProps {
  chat: RobotChat;
  /** Contenedor que el ancla de la escena proyecta sobre la pantalla de la tablet. */
  pantallaRef?: RefObject<HTMLDivElement | null>;
  /** Tablet en retrato (móvil o tablet en vertical): la pantalla es más alta que ancha. */
  vertical?: boolean;
  /** Escritorio (chat centrado): «Ver en vivo» abre la demo en una ventana flotante en vez de dentro de la pantalla. */
  escritorio?: boolean;
}

/**
 * Chat dentro de la pantalla de la tablet. Siempre montado: el contenedor lo coloca y deforma
 * el ancla de la escena (sin `style` propio para no pisar su escritura imperativa) y el diálogo
 * aparece con un fundido cuando el primer plano está asentado. Texto plano: nunca se inyecta HTML.
 *
 * El diálogo lleva el ámbito `.tablet-pantalla` (globals.css): dentro, los tokens de color y de fuente
 * tienen valores fijos, así que la pantalla se ve igual con cualquiera de las diez paletas del sitio.
 */
export function ChatTablet({ chat, pantallaRef, vertical = false, escritorio = false }: ChatTabletProps) {
  const t = useTranslations('common.robotChat');
  const { url: whatsappUrl, alPulsar: alPulsarWhatsApp } = useWhatsApp();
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

  // Visor de la demo en vivo: local y sin persistir. Solo existe con la pantalla lista y con la conversación
  // abierta: al cerrar el chat o limpiar la conversación se cierra.
  const [visor, setVisor] = useState<DatosProyecto | null>(null);
  const origenVisor = useRef<string | null>(null);
  const scrollGuardado = useRef<number | null>(null);
  const visorActivo = lista && chat.mensajes.length > 0 && visor !== null && esUrlHttps(visor.demo) ? visor : null;
  const hayVisor = visorActivo !== null;
  // En escritorio la demo va en una ventana flotante con su propia trampa de foco: la de la tablet se suspende y la
  // tablet queda inerte debajo, con la conversación a la vista.
  const visorFlotante = hayVisor && escritorio;
  useFocusTrap(dialogRef, lista, focoInicial, visorFlotante);
  const abrirVisor = useCallback((tarjeta: DatosProyecto, identidad: string) => {
    // Sin marco comprobado no hay visor (falla 1, segunda ronda): la tarjeta ofrece la pestaña nueva.
    if (!esUrlHttps(tarjeta.demo) || tarjeta.marco !== true) return;
    origenVisor.current = identidad;
    scrollGuardado.current = logRef.current?.scrollTop ?? null;
    setVisor(tarjeta);
  }, []);
  const cerrarVisor = useCallback(() => setVisor(null), []);
  // Si el visor deja de poder verse (chat cerrado, conversación limpia), se descarta para que no reaparezca al
  // volver. Es estado derivado: se ajusta durante el render, no en un efecto.
  if (!hayVisor && visor !== null) setVisor(null);

  // Al cerrar el visor el historial vuelve a montarse: se recupera el desplazamiento y el foco va al botón
  // «Ver en vivo» de la tarjeta que lo abrió.
  const habiaVisor = useRef(false);
  useEffect(() => {
    if (hayVisor) {
      habiaVisor.current = true;
      return;
    }
    if (!habiaVisor.current) return;
    habiaVisor.current = false;
    const origen = origenVisor.current;
    origenVisor.current = null;
    if (!lista) return;
    if (logRef.current && scrollGuardado.current !== null) logRef.current.scrollTop = scrollGuardado.current;
    scrollGuardado.current = null;
    const boton = origen ? Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('[data-tarjeta-ver]') ?? []).find((b) => b.dataset.tarjetaVer === origen) : undefined;
    (boton ?? logRef.current)?.focus({ preventScroll: true });
  }, [hayVisor, lista]);

  // Escape cierra el visor si está abierto y, si no, el chat (el robot guarda la tablet). Solo con la pantalla lista.
  const { cerrar } = chat;
  const escape = useCallback(() => (hayVisor ? cerrarVisor() : cerrar()), [hayVisor, cerrarVisor, cerrar]);
  useEffect(() => {
    if (!lista) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        escape();
      }
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [escape, lista]);

  // El botón desaparece al reiniciar: el foco va a donde iría al abrir (el campo; en táctil, el diálogo).
  const reiniciar = useCallback(() => {
    chat.limpiar();
    focoInicial()?.focus({ preventScroll: true });
  }, [chat, focoInicial]);

  const ocupado = chat.estado === 'pensando' || chat.estado === 'respondiendo';
  const enCurso: MensajeChat | null = chat.estado === 'respondiendo' ? (chat.mensajes[chat.mensajes.length - 1] ?? null) : null;
  const completos = enCurso ? chat.mensajes.slice(0, -1) : chat.mensajes;
  const vacio = chat.borrador.trim() === '';
  // Con transporte real, el visitante ve que es una IA y que se guarda la conversación antes de escribir.
  const presentacion = !chat.desarrollo;
  const avisoDatos = !chat.desarrollo && chat.mensajes.length === 0;
  // «Nueva conversación» al final del historial: solo con algo que reiniciar y con el robot quieto.
  const puedeReiniciar = !ocupado && chat.mensajes.some((m) => m.rol === 'usuario');

  // Borrar no se deshace y abre una conversación nueva (que cuenta para el límite por IP): se confirma en línea.
  // Se guarda cuántos mensajes había al pedirla; si llega otro, la confirmación caduca sola.
  const [confirmarEn, setConfirmarEn] = useState<number | null>(null);
  const confirmando = puedeReiniciar && confirmarEn === chat.mensajes.length;
  const preguntaReinicioId = useId();
  const reiniciarRef = useRef<HTMLButtonElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const focoTrasConfirmar = useRef<'cancelar' | 'reiniciar' | null>(null);
  useEffect(() => {
    const destino = focoTrasConfirmar.current;
    focoTrasConfirmar.current = null;
    if (destino === null) return;
    (destino === 'cancelar' ? cancelarRef : reiniciarRef).current?.focus({ preventScroll: true });
    // La confirmación es más alta que el botón y va al final del historial: se deja a la vista.
    if (destino === 'cancelar' && logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [confirmando]);
  const confirmacionDesde = useRef(0);
  const pedirReinicio = () => {
    confirmacionDesde.current = performance.now();
    focoTrasConfirmar.current = 'cancelar';
    setConfirmarEn(chat.mensajes.length);
  };
  const cancelarReinicio = () => {
    focoTrasConfirmar.current = 'reiniciar';
    setConfirmarEn(null);
  };
  const confirmarReinicio = () => {
    // Un toque dentro de la guarda es el segundo de un doble toque, no una confirmación: se ignora.
    if (performance.now() - confirmacionDesde.current < GUARDA_CONFIRMAR_MS) return;
    setConfirmarEn(null);
    reiniciar();
  };

  // Pista de desplazamiento: la máscara se pone solo en el borde que tiene contenido fuera de vista.
  const [desborde, setDesborde] = useState<Desborde>('ninguno');
  const medirDesborde = useCallback(() => {
    const el = logRef.current;
    if (!el) return;
    const arriba = el.scrollTop > 1;
    const abajo = el.scrollHeight - el.clientHeight - el.scrollTop > 1;
    setDesborde(arriba && abajo ? 'ambos' : arriba ? 'arriba' : abajo ? 'abajo' : 'ninguno');
  }, []);
  // Tras cada pintado (mensajes, tarjetas, cambio de pantalla): `setDesborde` no repinta si el valor no cambia.
  useEffect(medirDesborde);
  useEffect(() => {
    window.addEventListener('resize', medirDesborde);
    return () => window.removeEventListener('resize', medirDesborde);
  }, [medirDesborde]);

  // Autoscroll (sin animación: respeta prefers-reduced-motion). Sin conversación, el saludo desde su primer
  // renglón. Tras la pregunta, al final. La respuesta se ancla una vez por su inicio y no se mueve con los
  // tokens ni las tarjetas. Al reabrir el chat se vuelve a anclar la última respuesta.
  const anclado = useRef<string | null>(null);
  useEffect(() => {
    const el = logRef.current;
    if (!lista) anclado.current = null;
    if (!el) return;
    const accion = decidirDesplazamiento(chat.mensajes, anclado.current);
    if (accion.tipo === 'inicio') el.scrollTop = 0;
    else if (accion.tipo === 'final') el.scrollTop = el.scrollHeight;
    else if (accion.tipo === 'mensaje') {
      const nodo = Array.from(el.querySelectorAll<HTMLElement>('[data-mensaje]')).find((n) => n.dataset.mensaje === accion.id);
      if (!nodo) return;
      el.scrollTop = posicionAncla(nodo.offsetTop, el.scrollHeight, el.clientHeight);
      if (lista) anclado.current = accion.id;
    }
  }, [chat.mensajes, chat.estado, lista]);

  useRenglonesDelCampo(inputRef, chat.borrador, MAX_RENGLONES_CAMPO[vertical ? 'vertical' : 'horizontal'], lista);
  const contadorVisible = chat.borrador.length >= CONTADOR_VISIBLE_DESDE;
  const cercaDelTope = chat.borrador.length >= CONTADOR_ENFASIS_DESDE;
  const enElTope = chat.borrador.length >= MAX_CARACTERES_MENSAJE;

  const etiquetas = {
    usuario: t('roleUser'),
    asistente: t('roleAssistant'),
    cancelado: t('cancelled'),
    error: t('failed'),
  };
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
        inert={!lista || visorFlotante}
        onClick={detener}
        onKeyDown={(e) => {
          // Escape con el foco dentro; Tab no se detiene para que la trampa de foco (en document) lo vea.
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            escape();
          }
        }}
        onPointerDown={detener}
        data-orientacion={vertical ? 'vertical' : 'horizontal'}
        className={`tablet-pantalla group/pantalla flex h-full w-full flex-col overflow-hidden ${RADIO[vertical ? 'vertical' : 'horizontal']} bg-background outline-none text-text-main ${estado}`}
      >
        {/* En horizontal la tablet se ve más inclinada y la perspectiva aplasta la cabecera (44 → 38 px en pantalla): 52 px de maqueta la dejan en ≥44. */}
        <header className="flex h-[44px] [@media(pointer:coarse)_and_(orientation:landscape)]:h-[52px] [@media(pointer:fine)]:h-10 shrink-0 items-center justify-between gap-1 border-b border-primary/20 pl-2">
          {/* globals.css deja fuera de la pantalla su `h2 { font-size: 1.5rem !important }` de ≤375 px, que truncaba el título.
              En vertical, junto a WhatsApp y Cerrar, no cabe en un renglón: parte en dos, que caben en los 44 px. */}
          <h2 id={titleId} className={`min-w-0 ${vertical ? `line-clamp-2 ${NOTA}` : `truncate ${CUERPO}`} font-semibold text-text-main`}>
            {t('dialogTitle')}
          </h2>
          <div className="flex shrink-0 items-center">
            {/* WhatsApp con rótulo visible: un icono solo no dice a dónde lleva. Al abrir la pantalla, el halo late tres
                veces (3 s, bajo el límite de 5 s de WCAG 2.2.2) y desaparece: `forwards` lo deja en el último fotograma, de
                opacidad 0, y no en un disco fijo. Solo si se permite movimiento. Cerrada no corre: al reabrir vuelve a latir. */}
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${t('whatsappCta')} (${t('whatsappHint')})`}
              title={t('whatsappCta')}
              onClick={alPulsarWhatsApp}
              className={BTN_CABECERA}
            >
              <span aria-hidden="true" className="relative inline-flex">
                <span
                  data-halo
                  className={`absolute -inset-1 rounded-full ${lista ? 'motion-safe:bg-whatsapp/30 motion-safe:animate-[ping_1s_cubic-bezier(0,0,0.2,1)_3_forwards]' : ''}`}
                />
                <FaWhatsapp size={20} className="relative text-whatsapp" />
              </span>
              <span className={`${NOTA} font-semibold`}>{t('whatsappLabel')}</span>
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

        {visorActivo && !visorFlotante ? (
          <VisorProyecto key={visorActivo.id} tarjeta={visorActivo} vertical={vertical} alVolver={cerrarVisor} />
        ) : (
          <>
            {/* Región desplazable enfocable: el historial se puede leer con el teclado. */}
            <div
              ref={logRef}
              role="region"
              aria-label={t('historyLabel')}
              tabIndex={0}
              onScroll={medirDesborde}
              data-desborde={desborde === 'ninguno' ? undefined : desborde}
              className={`relative min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin] px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${MASCARA[desborde]}`}
            >
              {/* Presentación fija: no la genera el modelo, no se guarda ni se manda al servidor. */}
              {presentacion && (
                <ol aria-label={t('roleAssistant')} className="mb-1.5 flex flex-col">
                  <Burbuja m={{ id: 'presentacion', rol: 'asistente', texto: t('intro'), estado: 'ok' }} etiquetas={etiquetas} sinRotulo />
                </ol>
              )}
              {/* Aviso de datos dentro del flujo desplazable, entre el saludo y los arranques: como franja fija tapaba la
                  segunda fila de arranques, y tras ellos quedaba bajo el pliegue de un teléfono de 375 px, donde se podía
                  escribir sin verlo. Visible hasta el primer mensaje del visitante. */}
              {avisoDatos && (
                <p className={`mb-1.5 ${NOTA} text-text-muted`}>
                  {t('dataNotice')}{' '}
                  <Link
                    href={RUTA_POLITICA_PRIVACIDAD}
                    target="_blank"
                    rel="noopener noreferrer"
                    // En línea con el aviso: como caja atómica saltaba a un renglón aparte de 44 px. El área táctil sale
                    // del relleno vertical, que en un elemento en línea no separa los renglones; con ratón no hace falta.
                    // Va en píxeles: bajo 768 px de ancho la raíz del sitio mide 14 px y un relleno en `rem` dejaba el
                    // área táctil del teléfono en 42 px. Carga hacia arriba, sobre el relleno del saludo: los arranques
                    // van debajo y se pintan encima, así que un relleno hacia abajo no se podría pulsar.
                    className="group/enlace inline pt-[22px] pb-[6px] font-medium text-primary underline underline-offset-2 hover:opacity-90 focus-visible:outline-none [@media(pointer:fine)]:py-0"
                  >
                    {/* El anillo de foco va en el texto: en el enlace rodearía también el relleno y pisaría los renglones vecinos. */}
                    <span className="rounded-sm group-focus-visible/enlace:ring-2 group-focus-visible/enlace:ring-primary">{t('privacyLink')}</span>
                    <span className="sr-only"> {t('newTab')}</span>
                  </Link>
                </p>
              )}
              {/* Arranques: quien no sabe qué escribir tiene tres preguntas a un toque. Se van al empezar la conversación.
                  En vertical, dos columnas: en fila libre «Quiero una página» ocupaba sola la primera fila a 375 px y los
                  otros dos quedaban bajo el pliegue; así los dos de venta se ven enteros y «Ver trabajos» asoma debajo. */}
              {presentacion && chat.mensajes.length === 0 && (
                <div
                  role="group"
                  aria-label={t('starters.label')}
                  className={`mb-1.5 gap-1.5 ${vertical ? 'grid grid-cols-2' : 'flex flex-wrap'}`}
                >
                  {ARRANQUES.map((clave) => (
                    <button
                      key={clave}
                      type="button"
                      className={`${BTN} text-center`}
                      disabled={ocupado}
                      onClick={() => chat.enviar(t(`starters.${clave}`))}
                    >
                      {t(`starters.${clave}`)}
                    </button>
                  ))}
                </div>
              )}
              {/* Solo los mensajes completos están en la región viva: no se anuncia token a token. */}
              <ol aria-label={t('historyLabel')} aria-live="polite" aria-relevant="additions" className="flex flex-col gap-1.5">
                {completos.map((m) => (
                  <Burbuja
                    key={m.id}
                    m={m}
                    etiquetas={etiquetas}
                    pie={m.tarjetas && m.tarjetas.length > 0 ? <ListaTarjetas idMensaje={m.id} tarjetas={m.tarjetas} alVer={abrirVisor} /> : null}
                  />
                ))}
              </ol>
              {chat.desarrollo && completos.length === 0 && !enCurso && !ocupado && <p className={`${NOTA} text-text-muted`}>{t('empty')}</p>}
              {enCurso && (
                <ol aria-hidden="true" className="mt-1.5 flex flex-col gap-1.5">
                  <Burbuja m={enCurso} etiquetas={etiquetas} />
                </ol>
              )}
              {/* Las tarjetas del mensaje en curso quedan fuera del `aria-hidden`: tienen botones y enlaces. */}
              {enCurso?.tarjetas && enCurso.tarjetas.length > 0 && <ListaTarjetas idMensaje={enCurso.id} tarjetas={enCurso.tarjetas} alVer={abrirVisor} />}
              {/* Siempre montado: los lectores de pantalla anuncian el cambio de texto, no la inserción. */}
              <p role="status" className={chat.estado === 'pensando' ? `mt-1.5 ${NOTA} text-text-muted motion-safe:animate-pulse` : 'sr-only'}>
                {chat.estado === 'pensando' ? (chat.actividad ? t(`status.${chat.actividad}`) : t('thinking')) : ''}
              </p>
              {chat.estado === 'error' && chat.error && (
                <div role="alert" className={`mt-1.5 flex flex-col gap-1 rounded-lg border border-text-muted/60 bg-secondary-bg p-2 ${NOTA} text-text-main`}>
                  <span>{t(`errors.${chat.error}`)}</span>
                  {/* Tras un límite definitivo (429 sin Retry-After) reintentar vuelve a fallar: la salida es WhatsApp.
                      El de ritmo (`ritmo`) es pasajero y sí se reintenta. */}
                  {chat.error !== 'limite' && (
                    <button type="button" className={`${BTN_PRIMARIO} self-start`} onClick={chat.reintentar}>
                      {t('retry')}
                    </button>
                  )}
                  {/* Una salida humana cuando el robot falla. */}
                  <EnlaceWhatsApp className={`${BTN_TEXTO} self-start underline`} />
                </div>
              )}
              {confirmando && (
                <div
                  role="group"
                  aria-labelledby={preguntaReinicioId}
                  className="mt-1.5 flex flex-col items-center gap-1 text-center"
                  onKeyDown={(e) => {
                    // Escape aquí solo cancela; sin detenerlo subiría al diálogo y cerraría el chat.
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      cancelarReinicio();
                    }
                  }}
                >
                  <p id={preguntaReinicioId} className={`${NOTA} text-text-main`}>
                    {t('restartConfirm.question')}
                  </p>
                  <div className="flex flex-wrap justify-center gap-1">
                    <button type="button" className={BTN_CONFIRMAR} onClick={confirmarReinicio}>
                      {t('restartConfirm.confirm')}
                    </button>
                    <button ref={cancelarRef} type="button" className={BTN_TEXTO_SECUNDARIO} onClick={cancelarReinicio}>
                      {t('restartConfirm.cancel')}
                    </button>
                  </div>
                </div>
              )}
              {puedeReiniciar && !confirmando && (
                <div className="mt-1.5 flex justify-center">
                  <button ref={reiniciarRef} type="button" className={BTN_TEXTO_SECUNDARIO} onClick={pedirReinicio}>
                    <svg {...ICONO}>
                      <path d="M4 12a8 8 0 1 0 2.34-5.66M4 4v4h4" />
                    </svg>
                    {t('restart')}
                  </button>
                </div>
              )}
            </div>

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
              <div className="flex min-w-0 flex-1 flex-col">
                {/* Encima del campo y en el flujo: así no tapa lo escrito y «Enviar» sigue alineado con el campo. */}
                <span
                  id={hintId}
                  className={
                    contadorVisible
                      ? `self-end px-1 pb-0.5 ${NOTA} tabular-nums ${cercaDelTope ? 'font-semibold text-text-main' : 'text-text-muted'}`
                      : 'sr-only'
                  }
                >
                  <span className="sr-only">{t('inputHint')}. </span>
                  {t(enElTope ? 'counterAtLimit' : 'counter', { count: chat.borrador.length, max: MAX_CARACTERES_MENSAJE })}
                </span>
                {/* El campo deja de aceptar texto al llegar al tope: se anuncia una vez, al alcanzarlo. */}
                <span role="status" className="sr-only">
                  {enElTope ? t('limitReached', { max: MAX_CARACTERES_MENSAJE }) : ''}
                </span>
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
          </>
        )}
        {visorActivo && visorFlotante && <VisorProyecto key={visorActivo.id} tarjeta={visorActivo} vertical={false} flotante alVolver={cerrarVisor} />}
      </div>
    </div>
  );
}
