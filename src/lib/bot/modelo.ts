/**
 * Modelo del bot de ventas: identificador, precios, costo de cada llamada y
 * la interfaz mínima del cliente de Anthropic que usa el turno.
 *
 * El turno depende de `ClienteModelo`, no del SDK: las pruebas inyectan un
 * cliente falso que devuelve mensajes guionizados y nunca tocan la red. El
 * cliente real (`crearClienteAnthropic`) solo adapta el SDK a esa interfaz.
 */
import Anthropic from '@anthropic-ai/sdk';

export type IdModelo = 'claude-haiku-5-5' | 'claude-sonnet-5-5' | 'claude-opus-5-5';

export interface PrecioModelo {
  entrada: number;
  salida: number;
  escrituraCache: number;
  lecturaCache: number;
}

/**
 * USD por millón de tokens, con prompt de hasta 100K tokens (por encima los
 * precios suben ×5, pero el prompt del bot, unos 14.000 tokens de instrucciones
 * y los últimos 20 mensajes, nunca llega ahí). Caché de 5 minutos.
 */
export const PRECIOS_USD_POR_MTOK: Readonly<Record<IdModelo, PrecioModelo>> = {
  'claude-haiku-5-5': { entrada: 0.1, salida: 0.5, escrituraCache: 0.125, lecturaCache: 0.01 },
  'claude-sonnet-5-5': { entrada: 2, salida: 10, escrituraCache: 2.5, lecturaCache: 0.1 },
  'claude-opus-5-5': { entrada: 4, salida: 20, escrituraCache: 5, lecturaCache: 0.2 },
};

const COSTO_REFERENCIA = (p: PrecioModelo): number => p.entrada + p.salida + p.escrituraCache + p.lecturaCache;

/** Tarifa más cara de la tabla: se cobra a los modelos desconocidos para que el tope de gasto nunca subcuente. */
const PRECIO_MAS_CARO: PrecioModelo = Object.values(PRECIOS_USD_POR_MTOK).reduce((max, p) =>
  COSTO_REFERENCIA(p) > COSTO_REFERENCIA(max) ? p : max,
);

/** Precio del modelo que respondió. Casa por prefijo (ids con fecha); un modelo desconocido se cobra a la tarifa más cara. */
export function precioDe(modelo: string): PrecioModelo {
  const id = (Object.keys(PRECIOS_USD_POR_MTOK) as IdModelo[]).find((k) => modelo.startsWith(k));
  return id ? PRECIOS_USD_POR_MTOK[id] : PRECIO_MAS_CARO;
}

export type Esfuerzo = 'low' | 'medium' | 'high';
export type PensamientoModelo = { type: 'disabled' } | { type: 'adaptive'; display: 'omitted' };

export const PERFILES = {
  haiku: { nombre: 'haiku', id: 'claude-haiku-5-5', thinking: { type: 'disabled' }, esfuerzo: null, maxTokens: 350 },
  'haiku-razona-low': {
    nombre: 'haiku-razona-low',
    id: 'claude-haiku-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'low',
    maxTokens: 2048,
  },
  'haiku-razona-medium': {
    nombre: 'haiku-razona-medium',
    id: 'claude-haiku-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'medium',
    maxTokens: 2048,
  },
  'haiku-razona-high': {
    nombre: 'haiku-razona-high',
    id: 'claude-haiku-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'high',
    maxTokens: 2048,
  },
  'sonnet-razona-low': {
    nombre: 'sonnet-razona-low',
    id: 'claude-sonnet-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'low',
    maxTokens: 2048,
  },
  'opus-razona-low': {
    nombre: 'opus-razona-low',
    id: 'claude-opus-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'low',
    maxTokens: 2048,
  },
  // El razonamiento cuenta contra `max_tokens` aunque no se muestre: estos dos llevan más margen
  // que `low`. Medido el 26 dic 2026: el turno que más gastó usó 616 tokens (`medium`) y 727
  // (`high`) de los 4096, y ninguno se cortó.
  'opus-razona-medium': {
    nombre: 'opus-razona-medium',
    id: 'claude-opus-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'medium',
    maxTokens: 4096,
  },
  'opus-razona-high': {
    nombre: 'opus-razona-high',
    id: 'claude-opus-5-5',
    thinking: { type: 'adaptive', display: 'omitted' },
    esfuerzo: 'high',
    maxTokens: 4096,
  },
} as const satisfies Record<string, PerfilModeloBase>;

export type NombrePerfil = keyof typeof PERFILES;

interface PerfilModeloBase {
  readonly nombre: string;
  readonly id: IdModelo;
  readonly thinking: PensamientoModelo;
  readonly esfuerzo: Esfuerzo | null;
  readonly maxTokens: number;
}

/**
 * Cómo se llama al modelo. El razonamiento se descuenta de `max_tokens`: por eso los perfiles que
 * razonan llevan 2048. Sonnet 5.5 y Opus 5.5 rechazan `thinking: disabled` (400): no hay perfil suyo sin razonar.
 */
export interface PerfilModelo extends PerfilModeloBase {
  readonly nombre: NombrePerfil;
}

/**
 * Perfil que usa producción. Regla: el nivel de razonamiento más alto que responda con mediana de
 * 6 s o menos y sin respuestas caídas. El 26 dic 2026 (`npm run bot:medir`, solo el modelo) ganó
 * `high`; el 31 dic, ya con la respuesta transmitida y la función en gru1, la mediana de extremo a
 * extremo en producción con `high` fue de 6,0 s (8 turnos), sobre el tope: se baja a `medium`.
 * Cambiar de perfil es cambiar esta línea: el coste y los topes de gasto siguen al modelo que
 * respondió (`costoUsd`). Las tablas medidas están en `docs/bot-ventas.md`.
 */
export const PERFIL_BOT: PerfilModelo = PERFILES['opus-razona-medium'];

/** Parámetros del perfil para la llamada. `output_config` solo viaja si el perfil define esfuerzo. */
export function parametrosDePerfil(
  perfil: PerfilModelo,
): Pick<ParametrosModelo, 'model' | 'max_tokens' | 'thinking' | 'output_config'> {
  return {
    model: perfil.id,
    max_tokens: perfil.maxTokens,
    thinking: perfil.thinking,
    ...(perfil.esfuerzo !== null ? { output_config: { effort: perfil.esfuerzo } } : {}),
  };
}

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

/** Costo en USD de una llamada: cada campo se cobra a la tarifa del modelo que respondió, redondeado a 6 decimales. */
export function costoUsd(uso: UsoModelo, modelo: string): number {
  const p = precioDe(modelo);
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

/** Razonamiento del modelo: debe volver idéntico (con su `signature`) en el bucle de herramientas. */
export interface BloquePensamiento {
  type: 'thinking';
  thinking: string;
  signature: string;
}
export interface BloquePensamientoOculto {
  type: 'redacted_thinking';
  data: string;
}

export type BloqueRespuesta = BloqueTexto | BloqueToolUse | BloquePensamiento | BloquePensamientoOculto;

export interface MensajeModelo {
  /** `system` a mitad de conversación lo acepta el SDK (messages.d.ts). */
  role: 'user' | 'assistant' | 'system';
  content: string | Array<BloqueRespuesta | BloqueToolResult>;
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
  /** El thinking adaptativo viene encendido por defecto: el perfil lo apaga o lo configura. No se manda temperature, top_p ni top_k. */
  thinking: PensamientoModelo;
  output_config?: { effort: Esfuerzo };
  /** Siempre `auto`: un `tool_choice` forzado da 400 en Sonnet/Opus 5.5 y apaga el razonamiento en Haiku. */
  tool_choice: { type: 'auto' };
}

export interface RespuestaModelo {
  /** Modelo que respondió (la API lo devuelve siempre): con él se calcula el costo. */
  model: string;
  content: BloqueRespuesta[];
  stop_reason: string | null;
  usage: UsoModelo;
}

export interface OpcionesLlamada {
  signal?: AbortSignal;
  /**
   * Con él la llamada se transmite: cada trozo de texto llega aquí mientras el modelo escribe. La respuesta
   * devuelta es la misma que sin transmitir (el mensaje final completo). Nunca debe lanzar.
   */
  alTexto?: (trozo: string) => void;
}

export interface ClienteModelo {
  messages: {
    create(params: ParametrosModelo, opciones?: OpcionesLlamada): Promise<RespuestaModelo>;
  };
}

/** Cliente real. Sin reintentos del SDK: el plazo del turno es corto y el respaldo es la salida. */
export function crearClienteAnthropic(apiKey: string): ClienteModelo {
  const sdk = new Anthropic({ apiKey, maxRetries: 0 });
  return {
    messages: {
      async create(params, opciones) {
        const signal = opciones?.signal;
        const alTexto = opciones?.alTexto;
        // La forma de `params` coincide con la de los parámetros del SDK; el cast evita acoplar la interfaz
        // inyectable a sus tipos (muy anchos).
        if (alTexto) {
          const flujo = sdk.messages.stream(params as unknown as Anthropic.MessageStreamParams, { signal });
          flujo.on('text', (trozo) => alTexto(trozo));
          // `finalMessage` rechaza con el mismo error que `create` (red, API, aborto del plazo).
          return (await flujo.finalMessage()) as unknown as RespuestaModelo;
        }
        const r = await sdk.messages.create(params as unknown as Anthropic.MessageCreateParamsNonStreaming, { signal });
        return r as unknown as RespuestaModelo;
      },
    },
  };
}
