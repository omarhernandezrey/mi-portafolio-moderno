/**
 * Dependencias reales de la ruta del bot: Supabase, el cliente de Anthropic y
 * la configuración leída de `serverEnv`. Todo se crea la primera vez que se
 * pide y se reutiliza mientras la instancia siga viva.
 *
 * La ruta y el manejador reciben esto por parámetro; las pruebas lo sustituyen
 * por un repositorio en memoria y un cliente falso.
 */
import { after } from 'next/server';

import { clientEnv, serverEnv } from '@/config/env';
import { getProjects } from '@/lib/portfolio/repository';
import { SITE_URL } from '@/lib/seo';
import { supabaseServer } from '@/lib/supabaseServer';
import { combinarAvisos, type AvisarOmar, type EntornoAviso } from '@/lib/bot/avisos';
import { crearAvisarOmarCorreo } from '@/lib/bot/avisosCorreo';
import { crearAvisarOmarTelegram } from '@/lib/bot/avisosTelegram';
import { sendInternalNotification } from '@/lib/chatbot/email';
import { notifyTelegram } from '@/lib/chatbot/telegram';
import { liberarAviso, reclamarAviso } from '@/lib/notifications/dedupe';
import type { Project } from '@/lib/projectsData';
import { crearClienteAnthropic, type ClienteModelo } from '@/lib/bot/modelo';
import { leerUltimosPrecios, type UltimosPrecios } from '@/lib/bot/negociacion';
import { interruptorCacheado } from '@/lib/bot/interruptor';
import { crearRepositorioSupabase, type RepositorioBot } from '@/lib/bot/repositorio';
import { crearComprobadorMarco } from '@/lib/bot/marco';
import { crearDetectorDueno } from '@/lib/bot/sesionDueno';

export interface ConfiguracionBot {
  /** `BOT_VENTAS_ENABLED === 'true'`. */
  habilitado: boolean;
  /** Secreto del HMAC de la IP. Vacío = no se puede limitar por IP. */
  ipSecret: string;
  /** Fuera de producción: se permite localhost y no se limita por IP. */
  esDev: boolean;
  /** Vista previa de Vercel: se acepta el chat desde su propio host (la URL cambia en cada despliegue). */
  esVistaPrevia: boolean;
  /** Orígenes (esquema + host) desde los que se acepta el chat. */
  origenesPermitidos: readonly string[];
}

export interface DependenciasBot {
  repo: RepositorioBot;
  /** `null` si no hay clave de API: el bot responde con el respaldo. */
  cliente: () => ClienteModelo | null;
  avisarOmar: AvisarOmar;
  ultimosPrecios: () => UltimosPrecios | null;
  /** Proyectos publicados: de ahí sale la demo de las tarjetas de `mostrar_proyectos`. */
  proyectos: () => Promise<Project[]>;
  /** ¿La demo admite marco en el portafolio? Sin ella, las tarjetas de proyecto salen sin visor. */
  marcoPermitido?: (url: string) => Promise<boolean>;
  /**
   * ¿La petición viene de Omar con su sesión del panel (rol `owner` con MFA)? Se pregunta solo al abrir una
   * conversación; si dice que sí, la conversación es de prueba. Sin ella, todas son de visitante.
   */
  esSesionDueno?: (req: Request) => Promise<boolean>;
  ahora: () => Date;
  config: () => ConfiguracionBot;
  /**
   * Interruptor del admin (`bot_settings`), leído en cada petición. El bot responde solo si este y
   * `config().habilitado` están encendidos. Si lanza, la ruta lo trata como apagado.
   */
  interruptorAdmin: () => Promise<boolean>;
  /**
   * Mantiene viva la función hasta que la tarea termine, aunque el cliente cierre la conexión (en la ruta,
   * `after`). Sin ella (pruebas, arnés) el trabajo corre igual, sin esa garantía.
   */
  mantenerVivo?: (tarea: Promise<unknown>) => void;
  /** Solo para pruebas: plazo del turno. */
  plazoMs?: number;
}

function origenesDelSitio(): string[] {
  const www = SITE_URL.replace('https://', 'https://www.');
  return [SITE_URL, www];
}

/** Vista previa de Vercel, desarrollo o producción: fuera de producción los avisos llevan una marca. */
function entornoActual(): EntornoAviso {
  if (serverEnv.IS_VERCEL_PREVIEW) return 'vista-previa';
  if (clientEnv.IS_DEV) return 'desarrollo';
  return 'produccion';
}

let cache: DependenciasBot | null = null;

export function obtenerDependencias(): DependenciasBot {
  if (cache) return cache;
  let cliente: ClienteModelo | null = null;
  const repo = crearRepositorioSupabase(supabaseServer);
  cache = {
    repo,
    cliente: () => {
      const clave = serverEnv.ANTHROPIC_API_KEY;
      if (!clave) return null;
      cliente ??= crearClienteAnthropic(clave);
      return cliente;
    },
    // Telegram y correo fuera del camino de la respuesta (`after` corre al terminar de responder); cada canal
    // va aislado: si uno falla, el otro se envía igual.
    avisarOmar: combinarAvisos(
      crearAvisarOmarTelegram({
        repo,
        enviar: notifyTelegram,
        programar: after,
        urlAdmin: `${SITE_URL}/admin`,
        entorno: entornoActual(),
      }),
      crearAvisarOmarCorreo({
        repo,
        enviar: (c) => sendInternalNotification({ subject: c.asunto, html: c.html, text: c.texto, replyTo: c.replyTo }),
        programar: after,
        reclamar: reclamarAviso,
        liberar: liberarAviso,
        secreto: () => serverEnv.BOT_IP_HASH_SECRET,
        urlAdmin: `${SITE_URL}/admin`,
        entorno: entornoActual,
      }),
    ),
    ultimosPrecios: () => leerUltimosPrecios(),
    proyectos: () => getProjects(),
    marcoPermitido: crearComprobadorMarco({ origenPadre: SITE_URL }),
    // Importación diferida: el guardián del panel (cookies de Supabase) solo se carga si llega la cookie de sesión.
    esSesionDueno: crearDetectorDueno(async () => (await (await import('@/lib/admin/auth')).requireAdmin('owner')).ok),
    mantenerVivo: (tarea) => after(tarea),
    ahora: () => new Date(),
    interruptorAdmin: () => interruptorCacheado.leer(),
    config: () => ({
      habilitado: serverEnv.BOT_VENTAS_ENABLED,
      ipSecret: serverEnv.BOT_IP_HASH_SECRET,
      esDev: clientEnv.IS_DEV,
      esVistaPrevia: serverEnv.IS_VERCEL_PREVIEW,
      origenesPermitidos: origenesDelSitio(),
    }),
  };
  return cache;
}
