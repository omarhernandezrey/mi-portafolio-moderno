/**
 * Modelo del bot de ventas: identificador, precios, costo de cada llamada y
 * la interfaz mínima del cliente de Anthropic que usa el turno.
 *
 * El turno depende de `ClienteModelo`, no del SDK: las pruebas inyectan un
 * cliente falso que devuelve mensajes guionizados y nunca tocan la red. El
 * cliente real (`crearClienteAnthropic`) solo adapta el SDK a esa interfaz.
 */
import Anthropic from '@anthropic-ai/sdk';

export const MODELO_BOT = 'claude-haiku-5-5';

/** Tope de tokens de salida por respuesta (9.12: unos 350). */
export const MAX_TOKENS_SALIDA = 350;

/**
 * USD por millón de tokens de Haiku 5.5 con prompt de hasta 100K tokens.
 * Por encima de 100K los precios suben ×5, pero el prompt del bot (unos 7.000
 * tokens de instrucciones y los últimos 20 mensajes) nunca llega ahí.
 */
export const PRECIO_USD_POR_MTOK = {
  entrada: 0.1,
  salida: 0.5,
  escrituraCache: 0.125, // caché de 5 minutos
  lecturaCache: 0.01,
} as const;

/** Uso que reporta la API. `input_tokens` NO incluye los tokens de caché; los de caché pueden venir en null. */
export interface UsoModelo {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

export const USO_CERO = {
  input_tokens: 0,
  output_tokens: 0,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
} as const satisfies Required<{ [K in keyof UsoModelo]: number }>;

export type UsoAcumulado = { -readonly [K in keyof typeof USO_CERO]: number };

/** Costo en USD de una llamada: cada campo se cobra a su tarifa, redondeado a 6 decimales. */
export function costoUsd(uso: UsoModelo): number {
  const p = PRECIO_USD_POR_MTOK;
  const total =
    uso.input_tokens * p.entrada +
    (uso.cache_creation_input_tokens ?? 0) * p.escrituraCache +
    (uso.cache_read_input_tokens ?? 0) * p.lecturaCache +
    uso.output_tokens * p.salida;
  return Number((total / 1_000_000).toFixed(6));
}

export function sumarUso(a: UsoModelo, b: UsoModelo): UsoAcumulado {
  return {
    input_tokens: a.input_tokens + b.input_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cache_creation_input_tokens: (a.cache_creation_input_tokens ?? 0) + (b.cache_creation_input_tokens ?? 0),
    cache_read_input_tokens: (a.cache_read_input_tokens ?? 0) + (b.cache_read_input_tokens ?? 0),
  };
}

/* ------------------------------------------------------------------ */
/* Interfaz mínima del cliente                                         */
/* ------------------------------------------------------------------ */

export interface BloqueTexto {
  type: 'text';
  text: string;
  cache_control?: { type: 'ephemeral' };
}
export interface BloqueToolUse {
  type: 'tool_use';
  id: string;
  name: string;
  input: unknown;
}
export interface BloqueToolResult {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
  is_error?: boolean;
}

export type BloqueRespuesta = BloqueTexto | BloqueToolUse | { type: string };

export interface MensajeModelo {
  /** `system` a mitad de conversación lo acepta el SDK (messages.d.ts). */
  role: 'user' | 'assistant' | 'system';
  content: string | Array<BloqueTexto | BloqueToolUse | BloqueToolResult>;
}

export interface DefinicionHerramienta {
  name: string;
  description: string;
  strict: true;
  eager_input_streaming: true;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
    additionalProperties: false;
  };
}

export interface ParametrosModelo {
  model: string;
  max_tokens: number;
  system: BloqueTexto[];
  tools: DefinicionHerramienta[];
  messages: MensajeModelo[];
  /** El thinking adaptativo viene encendido: se apaga. No se manda temperature, top_p ni top_k. */
  thinking: { type: 'disabled' };
  tool_choice: { type: 'auto' };
}

export interface RespuestaModelo {
  content: BloqueRespuesta[];
  stop_reason: string | null;
  usage: UsoModelo;
}

export interface ClienteModelo {
  messages: {
    create(params: ParametrosModelo, opciones?: { signal?: AbortSignal }): Promise<RespuestaModelo>;
  };
}

/** Cliente real. Sin reintentos del SDK: el plazo del turno es corto y el respaldo es la salida. */
export function crearClienteAnthropic(apiKey: string): ClienteModelo {
  const sdk = new Anthropic({ apiKey, maxRetries: 0 });
  return {
    messages: {
      async create(params, opciones) {
        // La forma de `params` coincide con MessageCreateParamsNonStreaming; el cast evita acoplar
        // la interfaz inyectable a los tipos (muy anchos) del SDK.
        const r = await sdk.messages.create(
          params as unknown as Anthropic.MessageCreateParamsNonStreaming,
          opciones,
        );
        return r as unknown as RespuestaModelo;
      },
    },
  };
}
