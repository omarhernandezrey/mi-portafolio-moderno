/**
 * Constantes de estilo de la pantalla de la tablet, compartidas por el chat, las tarjetas y el visor.
 * Salen de `ChatTablet.tsx` sin cambiar sus valores.
 */

// Los dos tamaños de texto de la pantalla. Salen de variables del ámbito `.tablet-pantalla`
// (globals.css), que suben con la disposición para que el cuerpo quede en ~16 px ya proyectado en 3D.
// Ningún `text-xs`/`text-sm` suelto: se quedarían pequeños donde la pantalla encoge.
export const CUERPO = 'text-[length:var(--pantalla-cuerpo)] leading-[1.4]';
export const NOTA = 'text-[length:var(--pantalla-nota)] leading-[1.3]';

// Con puntero fino (ratón) los controles se compactan a 36 px para dejar sitio a la conversación;
// en táctil conservan los 44 px. `p-0`/`py-0` anulan el relleno global de botones en móvil
// (globals.css, ≤768 px), que dejaba los iconos en 4 px.
// Alturas táctiles en px, no en rem: globals.css baja `html` a 14 px en pantallas ≤375 px y `h-11` quedaría en 38,5 px.
// Foco: los iconos tocan el borde de la pantalla, que recorta lo que sobresale, así que su anillo va por dentro.
export const BTN_ICONO =
  'inline-flex h-[44px] w-[44px] p-0 [@media(pointer:coarse)_and_(orientation:landscape)]:h-[52px] [@media(pointer:fine)]:h-10 [@media(pointer:fine)]:w-10 shrink-0 items-center justify-center rounded-lg text-text-main hover:bg-secondary-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-40';
// Control de la cabecera con rótulo visible (WhatsApp): mismo alto y foco que BTN_ICONO, ancho según el texto.
export const BTN_CABECERA =
  'inline-flex h-[44px] min-w-[44px] gap-1.5 px-2 py-0 [@media(pointer:coarse)_and_(orientation:landscape)]:h-[52px] [@media(pointer:fine)]:h-10 [@media(pointer:fine)]:min-w-10 shrink-0 items-center justify-center rounded-lg text-text-main hover:bg-secondary-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary';
// El contorno es el del campo (`text-muted/60`, 3,9:1 sobre la superficie): con `primary/20` no se distinguía.
export const BTN = `inline-flex min-h-[44px] min-w-[44px] [@media(pointer:fine)]:min-h-9 items-center justify-center rounded-lg border border-text-muted/60 bg-secondary-bg px-3 py-0 ${NOTA} text-text-main hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50`;
// Deshabilitado sin opacidad: superficie y tinta apagada (8,2:1), que se leen, y un contorno propio para
// no confundirse con el campo, que usa la misma superficie (el borde se reserva siempre: así no se mueve).
// El anillo de foco se separa del botón con el color de la pantalla; pegado a un botón del mismo color no se vería.
// Enviar mide 48 px en táctil: proyectada en 3D la pantalla encoge y 44 px quedaban en 43.
export const BTN_PRIMARIO = `inline-flex min-h-[48px] min-w-[44px] [@media(pointer:fine)]:min-h-9 shrink-0 items-center justify-center rounded-lg border border-transparent bg-primary px-3 py-0 ${NOTA} font-semibold text-background enabled:hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:border-text-muted/40 disabled:bg-secondary-bg disabled:text-text-muted`;
// Botón de texto con icono y rótulo visible (acciones al final del historial): sin contorno, tinta primaria.
// 48 px en táctil, como Enviar: proyectada la pantalla encoge ~1 % y con 44 medían 43,6 en un teléfono de 375 px.
export const BTN_TEXTO = `inline-flex min-h-[48px] [@media(pointer:fine)]:min-h-10 items-center gap-1.5 rounded-lg px-2 py-0 ${NOTA} font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary`;
// La misma forma para una acción secundaria (Nueva conversación): tinta apagada y peso normal, para que no compita
// con la respuesta ni con las acciones de venta. Al pasar el puntero sube a la tinta del texto.
export const BTN_TEXTO_SECUNDARIO = `inline-flex min-h-[48px] [@media(pointer:fine)]:min-h-10 items-center gap-1.5 rounded-lg px-2 py-0 ${NOTA} text-text-muted underline-offset-2 hover:text-text-main hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary`;

// Confirmar algo que borra (la conversación): contorno y tinta del texto, nunca el primario, que es de las acciones
// de venta. 48 px en táctil, como Enviar.
export const BTN_CONFIRMAR = `inline-flex min-h-[48px] min-w-[44px] [@media(pointer:fine)]:min-h-10 items-center justify-center rounded-lg border border-text-muted/60 bg-secondary-bg px-3 py-0 ${NOTA} font-semibold text-text-main hover:border-text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`;

export const ICONO = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
