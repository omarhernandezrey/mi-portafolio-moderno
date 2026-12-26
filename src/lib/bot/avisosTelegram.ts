/**
 * Avisos a Omar por Telegram (9.10).
 *
 *  - El envío NUNCA va en el camino de la respuesta: se programa con `programar`
 *    (en la ruta, `after()` de Next) y el turno sigue sin esperar a Telegram.
 *  - Todo texto que viene del visitante o del modelo se recorta y se escapa para
 *    Markdown (legado) de Telegram; si aun así falla, el helper reintenta en
 *    texto plano.
 *  - Un fallo solo se registra con su motivo, sin datos personales.
 */
import type { AvisarOmar, DatosAviso, EntornoAviso, EventoAviso } from '@/lib/bot/avisos';
import type { ConversacionBot, RepositorioBot } from '@/lib/bot/repositorio';
import { lineasResumen, nombreServicio } from '@/lib/bot/resumen';
import type { TelegramSendResult } from '@/lib/chatbot/telegram';

export const MAX_TEXTO_VISITANTE = 300;

/** Escapa los caracteres de entidad del Markdown legado de Telegram. */
export function escaparMarkdown(texto: string): string {
  return texto.replace(/([_*`[])/g, '\\$1');
}

/** Desactiva las URL (`hxxps://dominio[.]tld`) para que Telegram no las vuelva enlaces en el aviso a Omar. */
export function desactivarUrls(texto: string): string {
  return texto.replace(/\b(?:https?:\/\/|www\.)\S+/gi, (url) => url.replace(/^http/i, 'hxxp').replace(/\./g, '[.]'));
}

/** Recorta (sin partir palabras a la mitad si se puede), aplana saltos, desactiva URL y escapa. */
export function textoSeguro(texto: string, max = MAX_TEXTO_VISITANTE): string {
  const plano = desactivarUrls(texto.replace(/\s+/g, ' ').trim());
  const corto = plano.length > max ? `${plano.slice(0, max).replace(/\s+\S*$/, '')}…` : plano;
  return escaparMarkdown(corto);
}

/** `wa.me` al celular del cliente (10 dígitos que empiezan por 3) con un saludo; null si no hay celular válido. */
export function enlaceWhatsAppCliente(conv: ConversacionBot): string | null {
  const digitos = (conv.visitorPhone ?? '').replace(/\D/g, '');
  const local = digitos.length === 12 && digitos.startsWith('57') ? digitos.slice(2) : digitos;
  if (!/^3\d{9}$/.test(local)) return null;
  const nombre = conv.visitorName?.split(' ')[0] ?? '';
  const servicio = nombreServicio(conv.quotedService);
  const saludo =
    conv.idioma === 'en'
      ? `Hi ${nombre}, this is Omar Hernández. I'm writing about the quote${servicio ? ` for ${servicio}` : ''} you asked for on my website.`
      : `Hola ${nombre}, soy Omar Hernández. Le escribo por la cotización${servicio ? ` de ${servicio}` : ''} que pidió en mi página.`;
  return `https://wa.me/57${local}?text=${encodeURIComponent(saludo.replace(/\s+/g, ' '))}`;
}

const usd = (v: number): string => `US$${v.toFixed(2)}`;

function lineasContacto(conv: ConversacionBot): string[] {
  const wa = enlaceWhatsAppCliente(conv);
  return [
    conv.visitorName ? `Nombre: ${textoSeguro(conv.visitorName, 80)}` : null,
    conv.visitorPhone ? `Celular: ${textoSeguro(conv.visitorPhone, 20)}` : null,
    conv.visitorEmail ? `Correo: ${textoSeguro(conv.visitorEmail, 120)}` : null,
    wa ? `WhatsApp: ${escaparMarkdown(wa)}` : null,
  ].filter((l): l is string => l !== null);
}

export interface OpcionesFormato {
  /** URL base del panel, p. ej. `https://omarhernandezrey.com/admin`. */
  urlAdmin: string;
  /** Por omisión producción (sin marca). */
  entorno?: EntornoAviso;
}

const MARCA_ENTORNO: Record<Exclude<EntornoAviso, 'produccion'>, string> = {
  'vista-previa': '[vista previa]',
  desarrollo: '[desarrollo]',
};

/** Texto del aviso. `conv` puede faltar si la conversación ya no existe. */
export function formatearAviso(
  evento: EventoAviso,
  datos: DatosAviso,
  conv: ConversacionBot | null,
  op: OpcionesFormato,
): string {
  const enlace = `Panel: ${escaparMarkdown(`${op.urlAdmin}/bot/${datos.conversacionId}`)}`;
  const resumen = conv ? lineasResumen(conv).map(escaparMarkdown) : [];
  let lineas: Array<string | null>;

  switch (evento) {
    case 'conversacion_nueva':
      lineas = [
        '*Conversación nueva* en el bot de ventas',
        datos.primerMensaje ? `Primer mensaje: «${textoSeguro(datos.primerMensaje)}»` : null,
        datos.respaldo === 'apagado'
          ? 'Respondió el texto fijo: el bot está apagado. Contéstele usted.'
          : datos.respaldo === 'tope'
            ? 'Respondió el texto fijo: se alcanzó el tope de gasto. Contéstele usted.'
            : 'Responde el bot.',
        conv ? `Idioma: ${conv.idioma}` : null,
        enlace,
      ];
      break;
    case 'contacto_guardado':
      lineas = ['*Datos capturados* en el bot de ventas', ...(conv ? lineasContacto(conv) : []), ...resumen, enlace];
      break;
    case 'escalado':
      lineas = [
        '*Conversación pasada a usted* por el bot de ventas',
        datos.motivo ? `Motivo: ${textoSeguro(datos.motivo)}` : null,
        ...(conv ? lineasContacto(conv) : []),
        ...resumen,
        enlace,
      ];
      break;
    case 'cifra_bloqueada':
      lineas = [
        '*Cifra bloqueada* en el bot de ventas',
        'El bot intentó dos veces una cifra no permitida y respondió el texto fijo. Revise la conversación.',
        enlace,
      ];
      break;
    case 'gasto_70':
    case 'gasto_90': {
      const g = datos.gasto;
      // Un solo mensaje puede saltar varios umbrales: se muestra el porcentaje real, nunca menos que el umbral.
      const umbral = evento === 'gasto_70' ? 70 : 90;
      const porcentaje = g ? Math.max(umbral, Math.floor((g.usd / g.topeUsd) * 100)) : umbral;
      lineas = [
        `*Gasto de la API al ${porcentaje} %* del tope ${g?.periodo === 'dia' ? 'diario' : 'mensual'}`,
        g ? `Van ${usd(g.usd)} de ${usd(g.topeUsd)}. Al llegar al tope el bot responde el texto fijo.` : null,
      ];
      break;
    }
  }
  const texto = lineas.filter((l): l is string => l !== null).join('\n');
  const entorno = op.entorno ?? 'produccion';
  // El corchete abre un enlace en el Markdown legado de Telegram: se escapa como el resto del texto.
  return entorno === 'produccion' ? texto : `${escaparMarkdown(MARCA_ENTORNO[entorno])} ${texto}`;
}

export interface OpcionesAvisarTelegram extends OpcionesFormato {
  repo: Pick<RepositorioBot, 'buscarPorId'>;
  enviar: (texto: string) => Promise<TelegramSendResult>;
  /** Programa la tarea fuera del camino de la respuesta (en la ruta: `after`). */
  programar: (tarea: () => Promise<void>) => void;
}

export function crearAvisarOmarTelegram(op: OpcionesAvisarTelegram): AvisarOmar {
  return (evento, datos) => {
    op.programar(async () => {
      try {
        const conv = await op.repo.buscarPorId(datos.conversacionId);
        const r = await op.enviar(formatearAviso(evento, datos, conv, op));
        if (r.sent) console.info(`[bot] aviso ${evento} enviado`);
        else console.warn(`[bot] aviso ${evento} no enviado: ${r.reason ?? 'sin motivo'}`);
      } catch (error) {
        console.error(`[bot] aviso ${evento} falló: ${error instanceof Error ? error.name : 'error'}`);
      }
    });
  };
}
