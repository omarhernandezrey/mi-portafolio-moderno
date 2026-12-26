/**
 * Lógica de `POST /api/bot/chat`. La ruta solo la llama con las dependencias
 * reales; las pruebas la llaman con un repositorio en memoria.
 *
 * Orden: Origin (403), cuerpo (400), freno en memoria (429), conversación
 * (409 si es de otra variante), límites de la base (429 SIN guardar), mensaje
 * guardado, aviso de conversación nueva, interruptor (variable de entorno Y ajuste del admin) y tope
 * de gasto (respaldo),
 * turno, uso sumado y avisos de gasto al cruzar el 70 % o el 90 % del tope.
 *
 * Los avisos a Omar (9.10) van uno por evento y nunca tumban la respuesta: un
 * aviso que lanza se registra y el turno sigue (en la ruta, Telegram va en `after`).
 *
 * Límite por IP: solo en producción (en local `clientIp` da siempre la misma).
 * Sin `BOT_IP_HASH_SECRET` en producción no se puede limitar: va el respaldo
 * sin guardar nada.
 */
import { z } from 'zod';

import type { DatosAviso, EventoAviso, MotivoRespaldoAviso } from '@/lib/bot/avisos';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import type { DependenciasBot } from '@/lib/bot/dependencias';
import {
  alcanzaTope,
  extraerIp,
  gastoActual,
  hashIp,
  revisarLimiteIp,
  revisarLimitesConversacion,
  umbralesCruzados,
  type ResultadoLimite,
} from '@/lib/bot/limites';
import { costoUsd } from '@/lib/bot/modelo';
import type { ConversacionBot } from '@/lib/bot/repositorio';
import { TEXTO_RESPALDO } from '@/lib/bot/respaldo';
import { ejecutarTurno } from '@/lib/bot/turno';
import { textoUsuarioSchema } from '@/lib/robot/chat/validation';
import { checkRateLimit } from '@/lib/rateLimit';

export const MAX_BYTES_CUERPO = 8_000;
const LIMITE_MEMORIA = { max: 40, ventanaMs: 60_000 };

const cuerpoSchema = z.object({
  sessionId: z.uuid(),
  mensaje: textoUsuarioSchema,
  pagina: z.string().max(300).optional(),
  referrer: z.string().max(500).nullish(),
  idioma: z.enum(['es', 'en']),
  dispositivo: z.enum(['mobile', 'desktop']),
});

const CABECERAS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
} as const;

function texto(status: number, cuerpo: string, estado?: 'ok' | 'respaldo'): Response {
  return new Response(cuerpo, {
    status,
    headers: { ...CABECERAS, ...(estado ? { 'X-Bot-Estado': estado } : {}) },
  });
}

/** Trozos de unas 4 palabras, conservando los espacios. */
export function trocear(t: string, palabras = 4): string[] {
  const piezas = t.match(/\S+\s*/g) ?? [t];
  const trozos: string[] = [];
  for (let i = 0; i < piezas.length; i += palabras) trozos.push(piezas.slice(i, i + palabras).join(''));
  return trozos;
}

function transmitir(t: string, estado: 'ok' | 'respaldo'): Response {
  const codificador = new TextEncoder();
  const trozos = trocear(t);
  const flujo = new ReadableStream<Uint8Array>({
    start(controlador) {
      for (const trozo of trozos) controlador.enqueue(codificador.encode(trozo));
      controlador.close();
    },
  });
  return new Response(flujo, { status: 200, headers: { ...CABECERAS, 'X-Bot-Estado': estado } });
}

function origenValido(req: Request, dep: DependenciasBot): boolean {
  const origen = req.headers.get('origin');
  if (!origen) return false;
  const cfg = dep.config();
  if (cfg.origenesPermitidos.includes(origen)) return true;
  let url: URL;
  try {
    url = new URL(origen);
  } catch {
    return false;
  }
  if (cfg.esDev && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return true;
  const host = req.headers.get('host');
  // Mismo host: en dev y en la vista previa de Vercel, nunca en producción.
  return (cfg.esDev || cfg.esVistaPrevia) && host !== null && url.host === host;
}

/** Interruptor del admin; cualquier fallo al leerlo lo da por apagado (respaldo). */
async function interruptorEncendido(dep: DependenciasBot): Promise<boolean> {
  try {
    return (await dep.interruptorAdmin()) === true;
  } catch (error) {
    console.error(`[bot] interruptor del admin no disponible: ${error instanceof Error ? error.name : 'error'}`);
    return false;
  }
}

export async function manejarChat(req: Request, dep: DependenciasBot): Promise<Response> {
  try {
    if (!origenValido(req, dep)) return texto(403, 'Origen no permitido.');

    // Se rechaza por el tamaño declarado antes de leer el cuerpo, y de nuevo tras leerlo.
    const declarado = Number(req.headers.get('content-length'));
    if (Number.isFinite(declarado) && declarado > MAX_BYTES_CUERPO) return texto(413, 'Mensaje demasiado largo.');
    const crudo = await req.text();
    if (crudo.length > MAX_BYTES_CUERPO) return texto(413, 'Mensaje demasiado largo.');
    let json: unknown;
    try {
      json = JSON.parse(crudo);
    } catch {
      return texto(400, 'Solicitud no válida.');
    }
    const r = cuerpoSchema.safeParse(json);
    if (!r.success) return texto(400, 'Solicitud no válida.');
    const entrada = r.data;

    const ip = extraerIp(req.headers);
    if (!checkRateLimit(`bot:${ip ?? 'anonymous'}`, LIMITE_MEMORIA.max, LIMITE_MEMORIA.ventanaMs).allowed) {
      return texto(429, 'Un momento: escriba un mensaje a la vez.');
    }

    const cfg = dep.config();
    const ahora = dep.ahora();

    // En producción sin secreto no se puede limitar por IP: respaldo sin guardar.
    if (!cfg.esDev && !cfg.ipSecret) return transmitir(TEXTO_RESPALDO, 'respaldo');
    const ipHash = ip && cfg.ipSecret ? hashIp(ip, cfg.ipSecret) : null;
    if (!cfg.esDev && !ipHash) return transmitir(TEXTO_RESPALDO, 'respaldo');

    let conv: ConversacionBot | null = await dep.repo.buscarPorSession(entrada.sessionId);
    if (conv && conv.variante !== VARIANTE_BOT) return texto(409, 'Conversación no válida.');
    let esNueva = false;

    if (!conv) {
      if (!cfg.esDev && ipHash) {
        const lim: ResultadoLimite = await revisarLimiteIp(dep.repo, ipHash, ahora);
        if (!lim.ok) return texto(429, lim.texto);
      }
      const creacion = await dep.repo.crear({
        sessionId: entrada.sessionId,
        idioma: entrada.idioma,
        startPage: entrada.pagina ?? null,
        referrer: entrada.referrer ?? null,
        device: entrada.dispositivo,
        ipHash,
      });
      conv = creacion.conversacion;
      esNueva = creacion.creada;
      if (conv.variante !== VARIANTE_BOT) return texto(409, 'Conversación no válida.');
    } else {
      const lim = await revisarLimitesConversacion(dep.repo, conv.id, ahora);
      if (!lim.ok) return texto(429, lim.texto);
    }

    await dep.repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: entrada.mensaje });

    const conversacionId = conv.id;
    /** El aviso nunca bloquea ni tumba la respuesta. */
    const avisar = (evento: EventoAviso, datos: Omit<DatosAviso, 'conversacionId'>): void => {
      const fallo = (error: unknown) =>
        console.error(`[bot] aviso a Omar falló: ${error instanceof Error ? error.name : 'error'}`);
      try {
        const r = dep.avisarOmar(evento, { conversacionId, ...datos });
        if (r instanceof Promise) r.catch(fallo);
      } catch (error) {
        fallo(error);
      }
    };

    // Doble llave: la variable de entorno (maestra) y el interruptor del admin. Con la variable apagada
    // ni se consulta el ajuste; si leerlo falla, el bot cuenta como apagado.
    const encendido = cfg.habilitado && (await interruptorEncendido(dep));
    const cliente = encendido ? dep.cliente() : null;
    const gasto = cliente ? await gastoActual(dep.repo, ahora) : null;
    const motivoRespaldo: MotivoRespaldoAviso | null = !cliente || !gasto ? 'apagado' : alcanzaTope(gasto) ? 'tope' : null;
    // Un aviso por conversación nueva, con su primer mensaje, responda el bot o el respaldo.
    if (esNueva) avisar('conversacion_nueva', { primerMensaje: entrada.mensaje, ...(motivoRespaldo ? { respaldo: motivoRespaldo } : {}) });
    if (motivoRespaldo || !cliente || !gasto) {
      await dep.repo.guardarMensaje({ conversacionId, role: 'assistant', content: TEXTO_RESPALDO });
      return transmitir(TEXTO_RESPALDO, 'respaldo');
    }

    const res = await ejecutarTurno(
      {
        repo: dep.repo,
        cliente,
        avisarOmar: dep.avisarOmar,
        ultimosPrecios: dep.ultimosPrecios,
        proyectos: dep.proyectos,
        ahora: dep.ahora,
        plazoMs: dep.plazoMs,
      },
      conv,
    );
    const costo = costoUsd(res.uso, res.modelo);
    await dep.repo.guardarMensaje({
      conversacionId: conv.id,
      role: 'assistant',
      content: res.texto,
      model: res.uso.input_tokens + res.uso.output_tokens > 0 ? res.modelo : null,
      tokensIn: res.uso.input_tokens + res.uso.cache_creation_input_tokens + res.uso.cache_read_input_tokens,
      tokensOut: res.uso.output_tokens,
      costUsd: costo,
    });
    await dep.repo.sumarUso(conv.id, {
      tokensIn: res.uso.input_tokens + res.uso.cache_creation_input_tokens + res.uso.cache_read_input_tokens,
      tokensOut: res.uso.output_tokens,
      costUsd: costo,
    });
    // El cruce se decide sobre el total ya guardado (incluye lo que gastaron otras conversaciones
    // mientras este turno esperaba al modelo), no sobre la foto previa: así no se pierde el aviso.
    if (costo > 0) {
      const despues = await gastoActual(dep.repo, ahora);
      const antes = { dia: despues.dia - costo, mes: despues.mes - costo };
      for (const cruce of umbralesCruzados(antes, costo)) avisar(cruce.evento, { gasto: cruce.gasto });
    }
    return transmitir(res.texto, res.estado);
  } catch (error) {
    console.error(`[bot] error en la ruta: ${error instanceof Error ? error.name : 'error'}`);
    return texto(500, 'Error interno.');
  }
}
