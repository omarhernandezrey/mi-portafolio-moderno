/**
 * Aviso a Omar por correo (además de Telegram) cuando el robot de ventas captura un contacto o pasa
 * la conversación a una persona.
 *
 *  - Sin red: el envío, el reloj de las marcas y el entorno llegan inyectados (como en `avisosTelegram.ts`).
 *  - Solo `contacto_guardado` y `escalado`; el resto sigue únicamente en Telegram.
 *  - «Sin novedad no hay mensaje»: cada aviso reclama una marca única en `notification_log` antes de enviar
 *    (mismos datos = mismo correo una sola vez) y cada conversación tiene un tope de correos.
 *  - Todo texto del visitante o del modelo es no confiable: se aplana, se recorta, se le desactivan las URL
 *    y se escapa para HTML. Los únicos enlaces son el del panel y el de WhatsApp (dígitos ya validados).
 *  - Un fallo solo se registra con su motivo, sin datos personales. La tarea nunca lanza.
 */
import { createHmac } from 'node:crypto';

import type { AvisarOmar, DatosAviso, EntornoAviso, EventoAviso } from '@/lib/bot/avisos';
import { desactivarUrls, enlaceWhatsAppCliente } from '@/lib/bot/avisosTelegram';
import type { ConversacionBot, MensajeHistorial, RepositorioBot } from '@/lib/bot/repositorio';
import { lineasResumen } from '@/lib/bot/resumen';

export const EVENTOS_CON_CORREO: ReadonlySet<EventoAviso> = new Set<EventoAviso>(['contacto_guardado', 'escalado']);
export const MAX_CORREOS_POR_CONVERSACION = 3;
export const MAX_MENSAJES_CORREO = 40;
/**
 * Mensajes que se piden al repositorio: más de los que caben. Pidiendo justo los que caben no hay forma de
 * saber si había más, y el correo nunca diría «últimos 40 mensajes». El doble cubre la conversación entera
 * (el robot la corta a los 30 mensajes del visitante) aunque el historial descarte o fusione filas al normalizar.
 */
const MAX_MENSAJES_LEIDOS = MAX_MENSAJES_CORREO * 2;

/** Eventos de `notification_log`. Todas sus claves empiezan por `<conversacionId>:` para poder borrarlas por prefijo. */
export const EVENTO_CORREO_CONTACTO = 'bot_correo_contacto';
export const EVENTO_CORREO_ESCALADO = 'bot_correo_escalado';
export const EVENTO_CORREO_CUPO = 'bot_correo_cupo';
export const EVENTOS_MARCA_CORREO = [EVENTO_CORREO_CONTACTO, EVENTO_CORREO_ESCALADO, EVENTO_CORREO_CUPO] as const;

const MAX_MENSAJE = 600;
const MAX_NOMBRE_ASUNTO = 30;
const MAX_CAMPO = 200;

export interface CorreoAviso {
  asunto: string;
  html: string;
  texto: string;
  replyTo?: string;
}

export interface OpcionesFormatoCorreo {
  /** URL base del panel, p. ej. `https://omarhernandezrey.com/admin`. */
  urlAdmin: string;
  /** Por omisión producción (sin marca). */
  entorno?: EntornoAviso;
}

const MARCA_ENTORNO: Record<Exclude<EntornoAviso, 'produccion'>, string> = {
  'vista-previa': '[vista previa]',
  desarrollo: '[desarrollo]',
};

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Aplana espacios y saltos (y caracteres de control), desactiva URL y recorta. Todavía sin escapar. */
function limpiar(texto: string, max: number): string {
  const plano = desactivarUrls(
    texto
      .replace(/\p{Cf}/gu, '')
      .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
      .trim(),
  );
  return plano.length > max ? `${plano.slice(0, max).replace(/\s+\S*$/, '')}…` : plano;
}

/** Una sola dirección, sin espacios ni saltos, de forma `x@y.z` y no más de 254 caracteres. */
function correoValido(correo: string | null): string | null {
  if (!correo || correo.length > 254) return null;
  return /^[^\s@<>,;"'()[\]\\]+@[^\s@<>,;"'()[\]\\]+\.[^\s@<>,;"'()[\]\\]+$/.test(correo) ? correo : null;
}

function nombreParaAsunto(nombre: string | null): string {
  const limpio = limpiar(nombre ?? '', MAX_NOMBRE_ASUNTO);
  return limpio || 'un visitante';
}

interface Linea {
  etiqueta?: string;
  texto: string;
}

export function formatearAvisoCorreo(
  evento: EventoAviso,
  datos: DatosAviso,
  conv: ConversacionBot,
  historial: readonly MensajeHistorial[],
  op: OpcionesFormatoCorreo,
): CorreoAviso {
  const entorno = op.entorno ?? 'produccion';
  const marca = entorno === 'produccion' ? null : MARCA_ENTORNO[entorno];
  const nombre = nombreParaAsunto(conv.visitorName);
  const panel = `${op.urlAdmin}/bot/${datos.conversacionId}`;

  let titulo: string;
  let asunto: string;
  switch (evento) {
    case 'contacto_guardado':
      titulo = 'Datos de contacto capturados por el robot de ventas';
      asunto = `Robot de ventas: datos de contacto de ${nombre}`;
      break;
    case 'escalado':
      titulo = 'El robot de ventas le pasa una conversación';
      asunto = `Robot de ventas: ${nombre} pide hablar con usted`;
      break;
    default:
      titulo = 'Aviso del robot de ventas';
      asunto = 'Robot de ventas: aviso';
  }
  if (marca) asunto = `${marca} ${asunto}`;

  const contacto = [
    conv.visitorName ? { etiqueta: 'Nombre', texto: limpiar(conv.visitorName, 80) } : null,
    conv.visitorPhone ? { etiqueta: 'Celular', texto: limpiar(conv.visitorPhone, 30) } : null,
    conv.visitorEmail ? { etiqueta: 'Correo', texto: limpiar(conv.visitorEmail, 120) } : null,
  ].filter((l): l is { etiqueta: string; texto: string } => l !== null);
  const resumen: Linea[] = lineasResumen(conv).map((t) => ({ texto: limpiar(t, MAX_CAMPO) }));
  const motivo = evento === 'escalado' && datos.motivo ? limpiar(datos.motivo, MAX_MENSAJE) : null;
  const wa = enlaceWhatsAppCliente(conv);
  const mensajes = historial.slice(-MAX_MENSAJES_CORREO).map((m) => ({
    quien: m.role === 'user' ? 'Visitante' : 'Robot',
    texto: limpiar(m.content, MAX_MENSAJE),
  }));
  const recortado = historial.length > MAX_MENSAJES_CORREO;

  const lineaTexto = (l: Linea) => (l.etiqueta ? `${l.etiqueta}: ${l.texto}` : l.texto);
  const texto = [
    ...(marca ? [marca, ''] : []),
    titulo,
    ...(motivo ? ['', `Motivo: ${motivo}`] : []),
    '',
    'Contacto',
    ...contacto.map(lineaTexto),
    ...(wa ? [`WhatsApp: ${wa}`] : []),
    '',
    'Cotización',
    ...resumen.map(lineaTexto),
    '',
    `Conversación${recortado ? ` (últimos ${MAX_MENSAJES_CORREO} mensajes)` : ''}`,
    ...mensajes.map((m) => `${m.quien}: ${m.texto}`),
    '',
    `Panel: ${panel}`,
  ].join('\n');

  const li = (l: Linea) => `<li>${l.etiqueta ? `<strong>${escaparHtml(l.etiqueta)}:</strong> ` : ''}${escaparHtml(l.texto)}</li>`;
  const html = [
    '<div style="font-family: system-ui, -apple-system, \'Segoe UI\', Roboto, sans-serif; line-height: 1.5; max-width: 640px;">',
    marca ? `<p><strong>${escaparHtml(marca)}</strong></p>` : '',
    `<h2>${escaparHtml(titulo)}</h2>`,
    motivo ? `<p><strong>Motivo:</strong> ${escaparHtml(motivo)}</p>` : '',
    '<h3>Contacto</h3>',
    `<ul>${contacto.map(li).join('')}</ul>`,
    wa ? `<p><a href="${escaparHtml(wa)}">Escribirle por WhatsApp</a></p>` : '',
    '<h3>Cotización</h3>',
    `<ul>${resumen.map(li).join('')}</ul>`,
    `<h3>Conversación${recortado ? ` (últimos ${MAX_MENSAJES_CORREO} mensajes)` : ''}</h3>`,
    mensajes.map((m) => `<p><strong>${m.quien}:</strong> ${escaparHtml(m.texto)}</p>`).join(''),
    `<p><a href="${escaparHtml(panel)}">Abrir la conversación en el panel</a></p>`,
    '</div>',
  ]
    .filter(Boolean)
    .join('\n');

  const replyTo = correoValido(conv.visitorEmail);
  return { asunto, html, texto, ...(replyTo ? { replyTo } : {}) };
}

/** Clave de «ya avisé de estos datos». Nunca lleva el celular ni el correo en claro: solo su huella con secreto. */
function claveContacto(conv: ConversacionBot, conversacionId: string, secreto: string): string {
  if (!secreto) return `${conversacionId}:sin-secreto`;
  const celular = (conv.visitorPhone ?? '').replace(/\D/g, '');
  const correo = (conv.visitorEmail ?? '').toLowerCase();
  const huella = createHmac('sha256', secreto).update(`correo-aviso:${celular}|${correo}`).digest('hex');
  return `${conversacionId}:${huella}`;
}

export interface OpcionesAvisarCorreo {
  repo: Pick<RepositorioBot, 'buscarPorId' | 'historial'>;
  enviar: (correo: CorreoAviso) => Promise<{ sent: boolean; reason?: string }>;
  /** Programa la tarea fuera del camino de la respuesta (en la ruta: `after`). */
  programar: (tarea: () => Promise<void>) => void;
  /** `true` solo la primera vez que se reclama `(evento, clave)`. */
  reclamar: (evento: string, clave: string) => Promise<boolean>;
  liberar: (evento: string, clave: string) => Promise<void>;
  /** Secreto del HMAC de la clave; vacío solo en desarrollo. */
  secreto: () => string;
  urlAdmin: string;
  entorno: () => EntornoAviso;
}

interface Marca {
  evento: string;
  clave: string;
}

export function crearAvisarOmarCorreo(op: OpcionesAvisarCorreo): AvisarOmar {
  return (evento, datos) => {
    if (!EVENTOS_CON_CORREO.has(evento)) return;
    op.programar(async () => {
      const reclamadas: Marca[] = [];
      const soltar = async () => {
        for (const m of reclamadas.splice(0)) {
          try {
            await op.liberar(m.evento, m.clave);
          } catch (error) {
            console.error(`[bot] correo ${evento}: no se pudo liberar la marca: ${error instanceof Error ? error.name : 'error'}`);
          }
        }
      };
      try {
        const conv = await op.repo.buscarPorId(datos.conversacionId);
        if (!conv) {
          console.info(`[bot] correo ${evento} omitido: conversación inexistente`);
          return;
        }

        const aviso: Marca =
          evento === 'escalado'
            ? { evento: EVENTO_CORREO_ESCALADO, clave: `${datos.conversacionId}:escalado` }
            : { evento: EVENTO_CORREO_CONTACTO, clave: claveContacto(conv, datos.conversacionId, op.secreto()) };
        if (!(await op.reclamar(aviso.evento, aviso.clave))) {
          console.info(`[bot] correo ${evento} omitido: ya avisado`);
          return;
        }
        reclamadas.push(aviso);

        let concedido = false;
        for (let n = 1; n <= MAX_CORREOS_POR_CONVERSACION && !concedido; n++) {
          const cupo: Marca = { evento: EVENTO_CORREO_CUPO, clave: `${datos.conversacionId}:${n}` };
          if (await op.reclamar(cupo.evento, cupo.clave)) {
            reclamadas.push(cupo);
            concedido = true;
          }
        }
        if (!concedido) {
          await soltar();
          console.info(`[bot] correo ${evento} omitido: tope de correos de la conversación`);
          return;
        }

        const historial = await op.repo.historial(datos.conversacionId, MAX_MENSAJES_LEIDOS);
        const correo = formatearAvisoCorreo(evento, datos, conv, historial, { urlAdmin: op.urlAdmin, entorno: op.entorno() });
        const r = await op.enviar(correo);
        if (r.sent) {
          console.info(`[bot] correo ${evento} enviado`);
          reclamadas.length = 0;
        } else {
          await soltar();
          console.warn(`[bot] correo ${evento} no enviado: ${r.reason ?? 'sin motivo'}`);
        }
      } catch (error) {
        await soltar();
        console.error(`[bot] correo ${evento} falló: ${error instanceof Error ? error.name : 'error'}`);
      }
    });
  };
}
