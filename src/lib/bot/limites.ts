/**
 * Límites del bot de ventas. Todos se miden en la base de datos (no en
 * memoria del proceso), porque en Vercel cada petición puede caer en una
 * instancia distinta.
 *
 *   ritmo           3 s entre mensajes del mismo visitante.
 *   conversación    30 mensajes del usuario por conversación.
 *   IP              3 conversaciones nuevas por `ip_hash` cada 24 h (solo producción).
 *   gasto           5 USD al día y 90 al mes (días y meses de Bogotá).
 *
 * La IP nunca se guarda: se guarda un HMAC-SHA256 con `BOT_IP_HASH_SECRET`.
 */
import { createHmac } from 'node:crypto';

import {
  TEXTO_LIMITE_CONVERSACION,
  TEXTO_LIMITE_IP,
  TEXTO_LIMITE_RITMO,
} from '@/lib/bot/respaldo';
import type { RepositorioBot } from '@/lib/bot/repositorio';
import type { GastoAviso } from '@/lib/bot/avisos';

export const MIN_MS_ENTRE_MENSAJES = 3_000;
export const MAX_MENSAJES_POR_CONVERSACION = 30;
export const MAX_CONVERSACIONES_POR_IP = 3;
export const VENTANA_IP_MS = 24 * 60 * 60 * 1000;
export const TOPE_DIARIO_USD = 5;
export const TOPE_MENSUAL_USD = 90;

const OFFSET_BOGOTA_MS = -5 * 60 * 60 * 1000;

export type ResultadoLimite =
  | { ok: true }
  | { ok: false; motivo: 'ritmo' | 'conversacion' | 'ip'; texto: string };

export function hashIp(ip: string, secreto: string): string {
  return createHmac('sha256', secreto).update(ip).digest('hex');
}

/**
 * IP del visitante con la misma regla que `clientIp` de `rateLimit.ts`: `x-real-ip` (lo fija el proxy
 * de confianza) y, si falta, el ÚLTIMO valor de `x-forwarded-for`; el primero lo controla el cliente.
 * Sin ninguna, null.
 */
export function extraerIp(headers: Headers): string | null {
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real;
  const partes = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return partes.at(-1) ?? null;
}

/** Inicio (ISO UTC) del día actual en Bogotá (misma convención que `bogotaDayRange`, pero con reloj inyectable). */
export function inicioDiaBogota(ahora: Date): string {
  const bogota = new Date(ahora.getTime() + OFFSET_BOGOTA_MS);
  const inicio = Date.UTC(bogota.getUTCFullYear(), bogota.getUTCMonth(), bogota.getUTCDate(), 0, 0, 0, 0);
  return new Date(inicio - OFFSET_BOGOTA_MS).toISOString();
}

/** Inicio (ISO UTC) del mes actual en Bogotá. */
export function inicioMesBogota(ahora: Date): string {
  const bogota = new Date(ahora.getTime() + OFFSET_BOGOTA_MS);
  const inicio = Date.UTC(bogota.getUTCFullYear(), bogota.getUTCMonth(), 1, 0, 0, 0, 0);
  return new Date(inicio - OFFSET_BOGOTA_MS).toISOString();
}

/** Ritmo y tamaño de la conversación. Se llama ANTES de guardar el mensaje. */
export async function revisarLimitesConversacion(
  repo: RepositorioBot,
  conversacionId: string,
  ahora: Date,
): Promise<ResultadoLimite> {
  const { total, ultimoAt } = await repo.resumenMensajesUsuario(conversacionId);
  if (total >= MAX_MENSAJES_POR_CONVERSACION) {
    return { ok: false, motivo: 'conversacion', texto: TEXTO_LIMITE_CONVERSACION };
  }
  if (ultimoAt && ahora.getTime() - Date.parse(ultimoAt) < MIN_MS_ENTRE_MENSAJES) {
    return { ok: false, motivo: 'ritmo', texto: TEXTO_LIMITE_RITMO };
  }
  return { ok: true };
}

/** Solo para conversaciones NUEVAS: cuenta las de la misma IP en las últimas 24 h. */
export async function revisarLimiteIp(repo: RepositorioBot, ipHash: string, ahora: Date): Promise<ResultadoLimite> {
  const desde = new Date(ahora.getTime() - VENTANA_IP_MS).toISOString();
  const cuantas = await repo.contarConversacionesDeIp(ipHash, desde);
  return cuantas >= MAX_CONVERSACIONES_POR_IP ? { ok: false, motivo: 'ip', texto: TEXTO_LIMITE_IP } : { ok: true };
}

export interface GastoActual {
  dia: number;
  mes: number;
}

/** Gasto de la API (USD) del día y del mes en Bogotá. */
export async function gastoActual(repo: RepositorioBot, ahora: Date): Promise<GastoActual> {
  const [dia, mes] = await Promise.all([
    repo.gastoUsdDesde(inicioDiaBogota(ahora)),
    repo.gastoUsdDesde(inicioMesBogota(ahora)),
  ]);
  return { dia, mes };
}

export const alcanzaTope = (g: GastoActual): boolean => g.dia >= TOPE_DIARIO_USD || g.mes >= TOPE_MENSUAL_USD;

/** true si el gasto del día (5 USD) o del mes (90 USD) ya se alcanzó. */
export async function topeDeGastoAlcanzado(repo: RepositorioBot, ahora: Date): Promise<boolean> {
  return alcanzaTope(await gastoActual(repo, ahora));
}

export const UMBRALES_AVISO_GASTO = [
  { evento: 'gasto_90', fraccion: 0.9 },
  { evento: 'gasto_70', fraccion: 0.7 },
] as const;

export interface CruceDeUmbral {
  evento: (typeof UMBRALES_AVISO_GASTO)[number]['evento'];
  gasto: GastoAviso;
}

/**
 * Umbrales (70 % y 90 %) que este costo hizo cruzar, por periodo. Un aviso por
 * cruce: si un solo mensaje salta los dos, va solo el más alto. Sin estado
 * guardado: el gasto de antes y de después del mensaje basta para no repetir.
 */
export function umbralesCruzados(antes: GastoActual, costoUsd: number): CruceDeUmbral[] {
  if (!(costoUsd > 0)) return [];
  const periodos = [
    { periodo: 'dia' as const, previo: antes.dia, topeUsd: TOPE_DIARIO_USD },
    { periodo: 'mes' as const, previo: antes.mes, topeUsd: TOPE_MENSUAL_USD },
  ];
  const cruces: CruceDeUmbral[] = [];
  for (const { periodo, previo, topeUsd } of periodos) {
    const despues = previo + costoUsd;
    const u = UMBRALES_AVISO_GASTO.find(({ fraccion }) => previo < fraccion * topeUsd && despues >= fraccion * topeUsd);
    if (u) cruces.push({ evento: u.evento, gasto: { periodo, usd: Number(despues.toFixed(6)), topeUsd } });
  }
  return cruces;
}
