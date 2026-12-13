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
import { SITE_URL } from '@/lib/seo';
import { supabaseServer } from '@/lib/supabaseServer';
import type { AvisarOmar } from '@/lib/bot/avisos';
import { crearAvisarOmarTelegram } from '@/lib/bot/avisosTelegram';
import { notifyTelegram } from '@/lib/chatbot/telegram';
import { crearClienteAnthropic, type ClienteModelo } from '@/lib/bot/modelo';
import { leerUltimosPrecios, type UltimosPrecios } from '@/lib/bot/negociacion';
import { interruptorCacheado } from '@/lib/bot/interruptor';
import { crearRepositorioSupabase, type RepositorioBot } from '@/lib/bot/repositorio';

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
  ahora: () => Date;
  config: () => ConfiguracionBot;
  /**
   * Interruptor del admin (`bot_settings`), leído en cada petición. El bot responde solo si este y
   * `config().habilitado` están encendidos. Si lanza, la ruta lo trata como apagado.
   */
  interruptorAdmin: () => Promise<boolean>;
  /** Solo para pruebas: plazo del turno. */
  plazoMs?: number;
}

function origenesDelSitio(): string[] {
  const www = SITE_URL.replace('https://', 'https://www.');
  return [SITE_URL, www];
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
    // Telegram fuera del camino de la respuesta: `after` corre al terminar de responder.
    avisarOmar: crearAvisarOmarTelegram({ repo, enviar: notifyTelegram, programar: after, urlAdmin: `${SITE_URL}/admin` }),
    ultimosPrecios: () => leerUltimosPrecios(),
    ahora: () => new Date(),
    interruptorAdmin: () => interruptorCacheado.leer(),
    config: () => ({
      habilitado: serverEnv.BOT_VENTAS_ENABLED,
      ipSecret: serverEnv.BOT_IP_HASH_SECRET,
      esDev: clientEnv.IS_DEV,
      esVistaPrevia: process.env.VERCEL_ENV === 'preview',
      origenesPermitidos: origenesDelSitio(),
    }),
  };
  return cache;
}
