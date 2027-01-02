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
 * Latencia: mientras se guarda el mensaje del visitante se leen a la vez el interruptor, el gasto y si ya se mostró
 * el aviso de autorización; el historial va después porque tiene que incluir ese mensaje. En NDJSON el texto y las
 * tarjetas salen en cuanto el turno termina, `fin` cuando la respuesta ya está guardada, y la contabilidad (uso y
 * avisos de gasto) sigue después sin hacer esperar al visitante. Cada turno deja una línea `[bot] tiempos` con
 * el tiempo de cada fase (solo números).
 *
 * Los avisos a Omar (9.10) van uno por evento y nunca tumban la respuesta: un
 * aviso que lanza se registra y el turno sigue (en la ruta, Telegram va en `after`).
 *
 * Dos modos según `Accept`. Sin `application/x-ndjson` (pestañas viejas, `curl`): texto plano con `X-Bot-Estado`, y
 * al final una línea `titulo: demo` por proyecto mostrado. Con él: todo lo que puede responder con un código
 * distinto de 200 se decide ANTES de abrir el flujo (mismo `text/plain`); después va un flujo NDJSON (estado,
 * texto, tarjetas, fin) y el trabajo sigue dentro. Si el visitante cierra la pestaña a mitad, el turno termina y
 * se guarda igual: `mantenerVivo` (en la ruta, `after`) sostiene la función y `emitir` ignora al cliente ausente.
 * `request.signal` no se conecta a nada: que el cliente se vaya no aborta la llamada al modelo.
 *
 * Límite por IP: solo en producción (en local `clientIp` da siempre la misma).
 * Sin `BOT_IP_HASH_SECRET` en producción no se puede limitar: va el respaldo
 * sin guardar nada.
 */
import { z } from 'zod';

import { soloAvisosDeGasto, type DatosAviso, type EventoAviso, type MotivoRespaldoAviso } from '@/lib/bot/avisos';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import type { ConfiguracionBot, DependenciasBot } from '@/lib/bot/dependencias';
import {
  alcanzaTope,
  extraerIp,
  gastoActual,
  hashIp,
  MIN_MS_ENTRE_MENSAJES,
  revisarLimiteIp,
  revisarLimitesConversacion,
  umbralesCruzados,
  type ResultadoLimite,
} from '@/lib/bot/limites';
import { costoUsd } from '@/lib/bot/modelo';
import type { ConversacionBot } from '@/lib/bot/repositorio';
import { TEXTO_RESPALDO } from '@/lib/bot/respaldo';
import { crearCronometro, registrarTiempos, type Cronometro } from '@/lib/bot/tiempos';
import { ejecutarTurno } from '@/lib/bot/turno';
import { lineaNdjson, TIPO_NDJSON, type ClaveEstado, type EventoBot, type Tarjeta } from '@/lib/bot/tarjetas';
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

/**
 * Un 429 pasajero (ritmo o freno en memoria) dice con `Retry-After` cuándo reintentar, y la interfaz lo ofrece.
 * Los definitivos (30 mensajes, 3 conversaciones por IP) van sin él: reintentar no sirve y la salida es WhatsApp.
 */
function limitePasajero(cuerpo: string, esperaMs: number): Response {
  const r = texto(429, cuerpo);
  r.headers.set('Retry-After', String(Math.ceil(esperaMs / 1000)));
  return r;
}

/** Trozos de unas 4 palabras, conservando los espacios (también los iniciales: un avance empieza con uno). */
export function trocear(t: string, palabras = 4): string[] {
  const piezas = t.match(/\s*\S+\s*/g) ?? [t];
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

/** El cliente pide el flujo de eventos solo por `Accept`; el cuerpo y su `Content-Type` no cambian. */
function pideNdjson(req: Request): boolean {
  return (req.headers.get('accept') ?? '').toLowerCase().includes(TIPO_NDJSON);
}

interface ResultadoTrabajo {
  texto: string;
  estado: 'ok' | 'respaldo';
  tarjetas: Tarjeta[];
}

/** Lo que el trabajo le cuenta al visitante mientras corre. Cada método es idempotente y nunca lanza. */
interface CanalTurno {
  alEstado(clave: ClaveEstado): void;
  /** Texto visible mientras el modelo escribe (ver `DependenciasTurno.alAvance`). Tras `contenido` no hace nada. */
  avance(textoVisible: string): void;
  /** Texto y tarjetas definitivos, en cuanto están: antes de guardar nada. */
  contenido(r: ResultadoTrabajo): void;
  /** Cierra el flujo. Va cuando la respuesta ya está guardada; lo que sigue (uso, avisos) no lo hace esperar. */
  fin(r: ResultadoTrabajo): void;
}

/**
 * Abre el flujo NDJSON y corre `trabajo` dentro. `emitir` nunca lanza: si el cliente se fue (`cancel()` del flujo o
 * un `enqueue` que falla) deja de emitir y el trabajo sigue hasta guardarlo todo. `mantenerVivo` recibe la tarea,
 * que nunca rechaza: un error antes de `fin` se registra (solo el nombre) y rompe el flujo, que el cliente toma como
 * fallo de red; uno después de `fin` solo se registra. Si el trabajo no usó el canal, contenido y fin van al final.
 */
function flujoNdjson(dep: DependenciasBot, trabajo: (canal: CanalTurno) => Promise<ResultadoTrabajo>): Response {
  const codificador = new TextEncoder();
  let controlador: ReadableStreamDefaultController<Uint8Array> | null = null;
  let cerrado = false;

  const emitir = (evento: EventoBot): void => {
    if (cerrado || !controlador) return;
    try {
      controlador.enqueue(codificador.encode(lineaNdjson(evento)));
    } catch {
      cerrado = true;
    }
  };
  const terminar = (error?: Error): void => {
    if (cerrado || !controlador) return;
    cerrado = true;
    try {
      if (error) controlador.error(error);
      else controlador.close();
    } catch {
      /* el cliente ya se fue */
    }
  };

  const flujo = new ReadableStream<Uint8Array>({
    start(c) {
      controlador = c;
    },
    cancel() {
      cerrado = true;
    },
  });

  let contenidoEmitido = false;
  let finEmitido = false;
  /** Texto que el visitante tiene en pantalla: al cerrar es exactamente el guardado. */
  let emitido = '';
  /** Lleva la pantalla a `objetivo`: si lo continúa manda solo lo nuevo; si no, `reiniciar` y el texto entero. */
  const sincronizar = (objetivo: string): void => {
    if (objetivo === emitido) return;
    if (!objetivo.startsWith(emitido)) {
      emitir({ t: 'reiniciar' });
      emitido = '';
    }
    for (const v of trocear(objetivo.slice(emitido.length))) if (v) emitir({ t: 'texto', v });
    emitido = objetivo;
  };
  const canal: CanalTurno = {
    alEstado: (clave) => emitir({ t: 'estado', clave }),
    avance(textoVisible) {
      if (!contenidoEmitido) sincronizar(textoVisible);
    },
    contenido(r) {
      if (contenidoEmitido) return;
      contenidoEmitido = true;
      sincronizar(r.texto);
      if (r.tarjetas.length > 0) emitir({ t: 'tarjetas', v: r.tarjetas });
    },
    fin(r) {
      if (finEmitido) return;
      canal.contenido(r);
      finEmitido = true;
      emitir({ t: 'fin', estado: r.estado });
      terminar();
    },
  };

  const tarea = (async () => {
    try {
      emitir({ t: 'estado', clave: 'pensando' });
      canal.fin(await trabajo(canal));
    } catch (error) {
      console.error(`[bot] error en el flujo: ${error instanceof Error ? error.name : 'error'}`);
      terminar(new Error('flujo interrumpido'));
    }
  })();
  // Si la garantía no está disponible (`after` fuera del contexto de una petición), el turno ya corre:
  // se responde igual. Lo contrario sería un 500 con el turno guardándose por detrás.
  try {
    dep.mantenerVivo?.(tarea);
  } catch (error) {
    console.warn(`[bot] mantenerVivo no disponible: ${error instanceof Error ? error.name : 'error'}`);
  }

  return new Response(flujo, { status: 200, headers: { ...CABECERAS, 'Content-Type': `${TIPO_NDJSON}; charset=utf-8` } });
}

/** Respaldo antes de guardar nada (producción sin secreto de IP), en el modo que pidió el cliente. */
function respaldoSinGuardar(dep: DependenciasBot, ndjson: boolean): Response {
  if (!ndjson) return transmitir(TEXTO_RESPALDO, 'respaldo');
  return flujoNdjson(dep, async () => ({ texto: TEXTO_RESPALDO, estado: 'respaldo', tarjetas: [] }));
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

interface EntradaTrabajo {
  dep: DependenciasBot;
  cfg: ConfiguracionBot;
  ahora: Date;
  conv: ConversacionBot;
  esNueva: boolean;
  mensaje: string;
  /** Solo el cliente NDJSON pinta la tarjeta de cotización. */
  conTarjetas: boolean;
  crono: Cronometro;
  /** Solo en NDJSON: por ahí salen estado, contenido y fin antes de que el trabajo termine. */
  salida?: CanalTurno;
}

/**
 * Lo que sigue a la validación, común a los dos modos: guardar el mensaje del visitante, interruptor, gasto,
 * turno, mensaje del asistente (con sus tarjetas), uso y avisos de gasto. El orden de lo que se GUARDA no cambia.
 * En paralelo con el mensaje del visitante van solo lecturas que no dependen de él: interruptor, gasto y aviso
 * mostrado. Las dos últimas se piden de antemano; si fallan y el turno no las necesita, no pasa nada.
 */
async function trabajar(e: EntradaTrabajo): Promise<ResultadoTrabajo> {
  let estado: 'ok' | 'respaldo' = 'respaldo';
  try {
    const r = await trabajarSinRegistro(e);
    estado = r.estado;
    // En texto plano el visitante recibe todo al final: primer texto y fin son el final del trabajo.
    e.crono.marcar('primerTexto');
    e.crono.marcar('fin');
    return r;
  } finally {
    registrarTiempos(e.crono, estado);
  }
}

async function trabajarSinRegistro(e: EntradaTrabajo): Promise<ResultadoTrabajo> {
  const { dep, cfg, ahora, conv, esNueva, crono, salida } = e;
  const conversacionId = conv.id;
  // Una conversación de prueba (la abrió Omar con su sesión) solo avisa del gasto, que es dinero real.
  const avisarOmar = conv.esPrueba === true ? soloAvisosDeGasto(dep.avisarOmar) : dep.avisarOmar;
  /** El aviso nunca bloquea ni tumba la respuesta. */
  const avisar = (evento: EventoAviso, datos: Omit<DatosAviso, 'conversacionId'>): void => {
    const fallo = (error: unknown) =>
      console.error(`[bot] aviso a Omar falló: ${error instanceof Error ? error.name : 'error'}`);
    try {
      const r = avisarOmar(evento, { conversacionId, ...datos });
      if (r instanceof Promise) r.catch(fallo);
    } catch (error) {
      fallo(error);
    }
  };
  /** Contenido al visitante, guardado de la respuesta y `fin`, en ese orden. */
  const responder = async (r: ResultadoTrabajo, guardar: () => Promise<void>): Promise<void> => {
    if (salida) {
      salida.contenido(r);
      crono.marcar('primerTexto');
    }
    await crono.medir('guardado', guardar);
    if (salida) {
      salida.fin(r);
      crono.marcar('fin');
    }
  };

  // Lecturas anticipadas: solo si el bot puede responder. El `catch` vacío evita un rechazo sin atender cuando el
  // turno no llega a usarlas; quien las espera después recibe el error igual.
  const lecturaGasto = cfg.habilitado ? gastoActual(dep.repo, ahora) : null;
  const lecturaAviso = cfg.habilitado ? dep.repo.avisoAutorizacionMostrado(conversacionId) : null;
  const sinRechazoSuelto = (p: Promise<unknown> | null): Promise<unknown> =>
    p ? p.catch(() => undefined) : Promise.resolve(undefined);

  // Doble llave: la variable de entorno (maestra) y el interruptor del admin. Con la variable apagada
  // ni se consulta el ajuste; si leerlo falla, el bot cuenta como apagado.
  const [, interruptor] = await crono.medir('base', () =>
    Promise.all([
      dep.repo.guardarMensaje({ conversacionId, role: 'user', content: e.mensaje }),
      cfg.habilitado ? interruptorEncendido(dep) : Promise.resolve(false),
      sinRechazoSuelto(lecturaGasto),
      sinRechazoSuelto(lecturaAviso),
    ]),
  );
  const cliente = cfg.habilitado && interruptor ? dep.cliente() : null;
  const gasto = cliente && lecturaGasto ? await lecturaGasto : null;
  const motivoRespaldo: MotivoRespaldoAviso | null = !cliente || !gasto ? 'apagado' : alcanzaTope(gasto) ? 'tope' : null;
  // Un aviso por conversación nueva, con su primer mensaje, responda el bot o el respaldo.
  if (esNueva) avisar('conversacion_nueva', { primerMensaje: e.mensaje, ...(motivoRespaldo ? { respaldo: motivoRespaldo } : {}) });
  if (motivoRespaldo || !cliente || !gasto) {
    const r: ResultadoTrabajo = { texto: TEXTO_RESPALDO, estado: 'respaldo', tarjetas: [] };
    await responder(r, () => dep.repo.guardarMensaje({ conversacionId, role: 'assistant', content: TEXTO_RESPALDO }));
    return r;
  }

  const res = await ejecutarTurno(
    {
      repo: dep.repo,
      cliente,
      avisarOmar,
      ultimosPrecios: dep.ultimosPrecios,
      proyectos: dep.proyectos,
      marcoPermitido: dep.marcoPermitido,
      ahora: dep.ahora,
      plazoMs: dep.plazoMs,
      conTarjetas: e.conTarjetas,
      alEstado: salida?.alEstado,
      ...(salida
        ? {
            alAvance: (textoVisible: string) => {
              salida.avance(textoVisible);
              if (textoVisible) crono.marcar('primerTexto');
            },
          }
        : {}),
      cronometro: crono,
      ...(lecturaAviso ? { avisoMostrado: lecturaAviso } : {}),
    },
    conv,
  );
  const resultado: ResultadoTrabajo = { texto: res.texto, estado: res.estado, tarjetas: res.tarjetas };
  const costo = costoUsd(res.uso, res.modelo);
  const tokensIn = res.uso.input_tokens + res.uso.cache_creation_input_tokens + res.uso.cache_read_input_tokens;
  await responder(resultado, () =>
    dep.repo.guardarMensaje({
      conversacionId,
      role: 'assistant',
      content: res.texto,
      model: res.uso.input_tokens + res.uso.output_tokens > 0 ? res.modelo : null,
      tokensIn,
      tokensOut: res.uso.output_tokens,
      costUsd: costo,
      ...(res.tarjetas.length > 0 ? { tarjetas: res.tarjetas } : {}),
    }),
  );
  // Desde aquí el visitante de NDJSON ya tiene su `fin`: lo que sigue solo lo espera el modo texto.
  await crono.medir('guardado', async () => {
    // `sumarUso` recalcula sumando los mensajes ya guardados: va después de guardar el del asistente.
    await dep.repo.sumarUso(conversacionId, { tokensIn, tokensOut: res.uso.output_tokens, costUsd: costo });
    // El cruce se decide sobre el total ya guardado (incluye lo que gastaron otras conversaciones
    // mientras este turno esperaba al modelo), no sobre la foto previa: así no se pierde el aviso.
    if (costo > 0) {
      const despues = await gastoActual(dep.repo, ahora);
      const antes = { dia: despues.dia - costo, mes: despues.mes - costo };
      for (const cruce of umbralesCruzados(antes, costo)) avisar(cruce.evento, { gasto: cruce.gasto });
    }
  });
  return resultado;
}

/** Nunca lanza: si la detección falla, la conversación es de visitante y el cupo se aplica. */
async function esSesionDelDueno(dep: DependenciasBot, req: Request): Promise<boolean> {
  if (!dep.esSesionDueno) return false;
  try {
    return (await dep.esSesionDueno(req)) === true;
  } catch {
    return false;
  }
}

export async function manejarChat(req: Request, dep: DependenciasBot): Promise<Response> {
  const crono = crearCronometro();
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

    const ndjson = pideNdjson(req);
    const ip = extraerIp(req.headers);
    if (!checkRateLimit(`bot:${ip ?? 'anonymous'}`, LIMITE_MEMORIA.max, LIMITE_MEMORIA.ventanaMs).allowed) {
      return limitePasajero('Un momento: escriba un mensaje a la vez.', LIMITE_MEMORIA.ventanaMs);
    }

    const cfg = dep.config();
    const ahora = dep.ahora();

    // En producción sin secreto no se puede limitar por IP: respaldo sin guardar.
    if (!cfg.esDev && !cfg.ipSecret) return respaldoSinGuardar(dep, ndjson);
    const ipHash = ip && cfg.ipSecret ? hashIp(ip, cfg.ipSecret) : null;
    if (!cfg.esDev && !ipHash) return respaldoSinGuardar(dep, ndjson);

    let conv: ConversacionBot | null = await crono.medir('base', () => dep.repo.buscarPorSession(entrada.sessionId));
    if (conv && conv.variante !== VARIANTE_BOT) return texto(409, 'Conversación no válida.');
    let esNueva = false;

    if (!conv) {
      // Solo al abrir la conversación: ¿es Omar con su sesión del panel? Entonces es de prueba y no gasta cupo.
      const esDueno = await crono.medir('base', () => esSesionDelDueno(dep, req));
      if (!cfg.esDev && ipHash && !esDueno) {
        const lim: ResultadoLimite = await crono.medir('base', () => revisarLimiteIp(dep.repo, ipHash, ahora));
        if (!lim.ok) return texto(429, lim.texto);
      }
      const creacion = await crono.medir('base', () =>
        dep.repo.crear({
          sessionId: entrada.sessionId,
          idioma: entrada.idioma,
          startPage: entrada.pagina ?? null,
          referrer: entrada.referrer ?? null,
          device: entrada.dispositivo,
          ipHash,
          ...(esDueno ? { esPrueba: true } : {}),
        }),
      );
      conv = creacion.conversacion;
      esNueva = creacion.creada;
      if (conv.variante !== VARIANTE_BOT) return texto(409, 'Conversación no válida.');
    } else {
      const id = conv.id;
      const lim = await crono.medir('base', () => revisarLimitesConversacion(dep.repo, id, ahora));
      if (!lim.ok) return lim.motivo === 'ritmo' ? limitePasajero(lim.texto, MIN_MS_ENTRE_MENSAJES) : texto(429, lim.texto);
    }

    const conversacion = conv;
    const trabajo = (salida?: CanalTurno) =>
      trabajar({ dep, cfg, ahora, conv: conversacion, esNueva, mensaje: entrada.mensaje, conTarjetas: ndjson, crono, salida });
    if (ndjson) return flujoNdjson(dep, (canal) => trabajo(canal));

    const resultado = await trabajo();
    // Las líneas `titulo: demo` son solo para quien no pinta tarjetas: lo guardado es el texto del turno.
    const enlaces = resultado.tarjetas.flatMap((t) => (t.tipo === 'proyecto' ? [`\n${t.titulo}: ${t.demo}`] : []));
    return transmitir(resultado.texto + enlaces.join(''), resultado.estado);
  } catch (error) {
    console.error(`[bot] error en la ruta: ${error instanceof Error ? error.name : 'error'}`);
    return texto(500, 'Error interno.');
  }
}
