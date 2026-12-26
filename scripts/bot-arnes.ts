/**
 * Piezas comunes de `bot-grabar.ts` y `bot-medir.ts`: lectura segura del
 * entorno y cliente real que acumula tokens y coste. Nada de aquí imprime la
 * clave ni los precios.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { formatoCop } from '../src/data/precios';
import {
  costoUsd,
  crearClienteAnthropic,
  PERFIL_BOT,
  type BloqueToolUse,
  type ClienteModelo,
  type PerfilModelo,
  type RespuestaModelo,
} from '../src/lib/bot/modelo';
import { leerUltimosPrecios, type UltimosPrecios } from '../src/lib/bot/negociacion';
import type { ConversacionBot, RepositorioBot } from '../src/lib/bot/repositorio';
import { projectsData } from '../src/lib/projectsData';
import { ejecutarTurno, type ResultadoTurno } from '../src/lib/bot/turno';

export const RAIZ = join(__dirname, '..');

export function salir(script: string, motivo: string): never {
  console.error(`${script}: ${motivo}`);
  process.exit(1);
}

/** Lee `.env.local` sin imprimir nada. */
export function leerEnvLocal(): Record<string, string> {
  const ruta = join(RAIZ, '.env.local');
  if (!existsSync(ruta)) return {};
  const salida: Record<string, string> = {};
  for (const linea of readFileSync(ruta, 'utf8').split('\n')) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(linea);
    if (!m) continue;
    salida[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return salida;
}

/** Misma lista de precios, sin importar espacios ni orden de claves. */
function canonico(crudo: string | undefined): string | null {
  const precios = leerUltimosPrecios(crudo);
  if (!precios) return null;
  return JSON.stringify(Object.entries(precios).sort(([a], [b]) => a.localeCompare(b)));
}

export interface EntornoArnes {
  apiKey: string;
  /** Valor crudo de BOT_ULTIMOS_PRECIOS sintético. */
  sinteticos: string;
  ultimosPrecios: () => UltimosPrecios | null;
  /** Textos de los últimos precios REALES: no pueden aparecer en nada que se guarde. */
  prohibidos: string[];
}

/** Valida el entorno: precios sintéticos distintos de los reales y clave disponible. */
export function prepararEntorno(script: string): EntornoArnes {
  const local = leerEnvLocal();
  const sinteticos = process.env.BOT_ULTIMOS_PRECIOS;
  const propios = canonico(sinteticos);
  if (!sinteticos || !propios) salir(script, 'falta un BOT_ULTIMOS_PRECIOS sintético y válido en el entorno.');
  const reales = canonico(local.BOT_ULTIMOS_PRECIOS);
  if (reales && reales === propios) {
    salir(script, 'BOT_ULTIMOS_PRECIOS es igual al de .env.local (el real). Use valores sintéticos: lo grabado se versiona.');
  }
  const apiKey = process.env.ANTHROPIC_API_KEY || local.ANTHROPIC_API_KEY;
  if (!apiKey) salir(script, 'falta ANTHROPIC_API_KEY (entorno o .env.local).');

  const prohibidos: string[] = [];
  for (const v of Object.values(leerUltimosPrecios(local.BOT_ULTIMOS_PRECIOS) ?? {})) {
    prohibidos.push(String(v), formatoCop(v));
  }
  return { apiKey, sinteticos, ultimosPrecios: () => leerUltimosPrecios(sinteticos), prohibidos };
}

export interface TurnoMedido {
  resultado: ResultadoTurno;
  /** Modelo que respondió el turno (`model` de la última respuesta). */
  modelo: string;
  /** Motivo del respaldo; `undefined` si el turno salió bien. */
  motivo: ResultadoTurno['motivo'];
}

/** Ejecuta un turno con el perfil indicado (por defecto el de producción) y expone modelo y motivo. */
export async function ejecutarTurnoMedido(
  medido: ClienteMedido,
  repo: RepositorioBot,
  conv: ConversacionBot,
  entorno: Pick<EntornoArnes, 'ultimosPrecios'>,
  perfil: PerfilModelo = PERFIL_BOT,
): Promise<TurnoMedido> {
  const resultado = await ejecutarTurno(
    {
      repo,
      cliente: medido.cliente,
      avisarOmar: async () => undefined,
      ultimosPrecios: entorno.ultimosPrecios,
      // Datos locales, nunca `getProjects` (lee la base). El cliente web real siempre pide tarjetas: se mide ese camino.
      proyectos: async () => projectsData,
      conTarjetas: true,
      ahora: () => new Date(),
      perfil,
    },
    conv,
  );
  return { resultado, modelo: resultado.modelo, motivo: resultado.motivo };
}

export interface ClienteMedido {
  cliente: ClienteModelo;
  /** Respuestas del modelo desde el último `reiniciar`. */
  respuestas: RespuestaModelo[];
  tokensIn: number;
  tokensOut: number;
  costo: number;
  /** Nombres de tool_use de las respuestas desde el último `reiniciar`, en orden. */
  herramientas: () => string[];
  reiniciar: () => void;
}

/** Envuelve el cliente real de Anthropic para acumular tokens, coste y respuestas. */
export function crearClienteMedido(apiKey: string): ClienteMedido {
  const real = crearClienteAnthropic(apiKey);
  const estado: ClienteMedido = {
    respuestas: [],
    tokensIn: 0,
    tokensOut: 0,
    costo: 0,
    herramientas: () =>
      estado.respuestas.flatMap((r) =>
        r.content.filter((b): b is BloqueToolUse => b.type === 'tool_use').map((b) => b.name),
      ),
    reiniciar: () => {
      estado.respuestas = [];
    },
    cliente: {
      messages: {
        async create(params, opciones) {
          const r = await real.messages.create(params, opciones);
          estado.respuestas.push(r);
          estado.tokensIn += r.usage.input_tokens + (r.usage.cache_creation_input_tokens ?? 0) + (r.usage.cache_read_input_tokens ?? 0);
          estado.tokensOut += r.usage.output_tokens;
          estado.costo += costoUsd(r.usage, r.model);
          return r;
        },
      },
    },
  };
  return estado;
}
