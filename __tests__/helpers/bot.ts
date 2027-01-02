/**
 * Utilidades de las pruebas del bot de ventas. Todo en memoria: ninguna
 * prueba toca la red, la API de Claude ni Supabase.
 *
 * Los «últimos precios» de aquí son SINTÉTICOS. Los reales viven solo en el
 * entorno privado y no pueden aparecer en el repositorio (es público).
 */
import type { AvisarOmar, DatosAviso, EventoAviso } from '@/lib/bot/avisos';
import { crearEstadoTurno, type ContextoHerramientas } from '@/lib/bot/herramientas';
import { PERFIL_BOT } from '@/lib/bot/modelo';
import type {
  BloqueRespuesta,
  ClienteModelo,
  ParametrosModelo,
  RespuestaModelo,
  UsoModelo,
} from '@/lib/bot/modelo';
import { projectsData } from '@/lib/projectsData';
import { leerUltimosPrecios, type UltimosPrecios } from '@/lib/bot/negociacion';
import type { ConversacionBot } from '@/lib/bot/repositorio';
import { crearRepositorioMemoria, type RepositorioMemoria } from '@/lib/bot/repositorioMemoria';

export const ULTIMOS_SINTETICOS = {
  landing: 211_000,
  landingPremium: 433_000,
  corporativo: 611_000,
  ecommerce: 877_000,
} as const;

export function ultimosSinteticos(): UltimosPrecios {
  const precios = leerUltimosPrecios(JSON.stringify(ULTIMOS_SINTETICOS));
  if (!precios) throw new Error('los últimos precios sintéticos no son válidos');
  return precios;
}

export const UUID_A = '3f0c2a52-6d1e-4b8a-9c57-0a1b2c3d4e5f';

export async function nuevaConversacion(
  repo: RepositorioMemoria,
  parcial: Partial<{ sessionId: string; idioma: 'es' | 'en' }> = {},
): Promise<ConversacionBot> {
  const { conversacion } = await repo.crear({
    sessionId: parcial.sessionId ?? UUID_A,
    idioma: parcial.idioma ?? 'es',
    startPage: '/',
    referrer: null,
    device: 'mobile',
    ipHash: null,
  });
  return conversacion;
}

export interface ContextoDePrueba extends ContextoHerramientas {
  repo: RepositorioMemoria;
  avisos: EventoAviso[];
}

export async function crearContexto(
  opciones: {
    idioma?: 'es' | 'en';
    ultimos?: UltimosPrecios | null;
    repo?: RepositorioMemoria;
    sessionId?: string;
  } = {},
): Promise<ContextoDePrueba> {
  const repo = opciones.repo ?? crearRepositorioMemoria();
  const conv = await nuevaConversacion(repo, { idioma: opciones.idioma, sessionId: opciones.sessionId });
  const avisos: EventoAviso[] = [];
  const avisarOmar: AvisarOmar = (evento) => {
    avisos.push(evento);
  };
  const ultimos = opciones.ultimos === undefined ? ultimosSinteticos() : opciones.ultimos;
  return {
    repo,
    conv,
    avisos,
    avisarOmar,
    ultimosPrecios: () => ultimos,
    ahora: () => new Date(repo.reloj()),
    estado: crearEstadoTurno(),
    proyectos: async () => projectsData,
    // Sin red en las pruebas: las demos se dan por enmarcables salvo que la prueba diga otra cosa.
    marcoPermitido: async () => true,
    conTarjetas: false,
  };
}

/** Nuevo turno sobre la misma conversación: el estado del turno se reinicia. */
export function nuevoTurno(ctx: ContextoDePrueba): void {
  ctx.estado = crearEstadoTurno();
}

/* ------------------------------------------------------------------ */
/* Cliente falso de Anthropic                                          */
/* ------------------------------------------------------------------ */

export type BloqueGuion =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string };

export interface RespuestaGuion {
  /** Modelo que «responde». Por defecto el del perfil de producción. */
  model?: string;
  bloques: BloqueGuion[];
  stop?: 'end_turn' | 'tool_use' | 'refusal' | 'max_tokens';
  uso?: Partial<UsoModelo>;
  /** Si la llamada transmite: tras entregar todo el texto espera esta promesa antes de terminar. */
  pausa?: Promise<void>;
  /** Si la llamada transmite: tras entregar el texto lanza este error (p. ej. la red se cortó a media respuesta). */
  fallaTrasTexto?: Error;
}

/** Un elemento del guion puede ser una respuesta o un error que el «cliente» lanza. */
export type ElementoGuion = RespuestaGuion | { error: Error };

export const USO_BASE: UsoModelo = {
  input_tokens: 1000,
  output_tokens: 60,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
};

export function respuestaDe(r: RespuestaGuion): RespuestaModelo {
  const usaHerramienta = r.bloques.some((b) => b.type === 'tool_use');
  return {
    model: r.model ?? PERFIL_BOT.id,
    content: r.bloques as BloqueRespuesta[],
    stop_reason: r.stop ?? (usaHerramienta ? 'tool_use' : 'end_turn'),
    usage: { ...USO_BASE, ...r.uso },
  };
}

export interface ClienteFalso extends ClienteModelo {
  /** Copia de los parámetros de cada llamada, en orden. */
  readonly llamadas: ParametrosModelo[];
  /** Respuestas del guion que no se llegaron a usar. */
  pendientes(): number;
  /** Por llamada: si pidió el texto mientras se escribe (`alTexto`). */
  readonly transmitidas: boolean[];
}

/** Trozos de una o dos palabras, como los que manda la API; concatenados dan el texto exacto. */
const trozosDeTexto = (t: string): string[] => t.match(/\s*\S+\s*/gu) ?? (t ? [t] : []);

export function crearClienteFalso(guion: readonly ElementoGuion[]): ClienteFalso {
  const cola = [...guion];
  const llamadas: ParametrosModelo[] = [];
  const transmitidas: boolean[] = [];
  return {
    llamadas,
    transmitidas,
    pendientes: () => cola.length,
    messages: {
      async create(params, opciones) {
        llamadas.push(JSON.parse(JSON.stringify(params)) as ParametrosModelo);
        transmitidas.push(typeof opciones?.alTexto === 'function');
        // Igual que la API real (400, comprobado contra claude-haiku-5-5): un `system` no puede ir
        // primero y solo puede seguir a un mensaje `user` (o a otro `system`).
        params.messages.forEach((m, i) => {
          if (m.role !== 'system') return;
          const previo = params.messages[i - 1]?.role;
          if (previo !== 'user' && previo !== 'system') {
            throw new Error(`400 messages.${i}: role 'system' must follow a 'user' message`);
          }
        });
        const siguiente = cola.shift();
        if (!siguiente) throw new Error('el guion del cliente falso se acabó');
        if ('error' in siguiente) throw siguiente.error;
        const alTexto = opciones?.alTexto;
        if (alTexto) {
          for (const b of siguiente.bloques) {
            if (b.type !== 'text') continue;
            for (const trozo of trozosDeTexto(b.text)) {
              alTexto(trozo);
              // Cede el turno entre trozos: el flujo NDJSON puede salir mientras la «API» sigue escribiendo.
              await new Promise((r) => setImmediate(r));
            }
          }
          if (siguiente.fallaTrasTexto) throw siguiente.fallaTrasTexto;
          if (siguiente.pausa) await siguiente.pausa;
        }
        return respuestaDe(siguiente);
      },
    },
  };
}

export const texto = (t: string): RespuestaGuion => ({ bloques: [{ type: 'text', text: t }] });
/** Bloque de razonamiento de prueba, con la firma que la API exige devolver intacta. */
export const razonamiento = (pensamiento = 'pienso', signature = 'firma-de-prueba'): BloqueGuion => ({
  type: 'thinking',
  thinking: pensamiento,
  signature,
});
export const herramienta = (name: string, input: unknown, id = `tu_${name}`): RespuestaGuion => ({
  bloques: [{ type: 'tool_use', id, name, input }],
});

export type { RepositorioMemoria };
export { crearRepositorioMemoria };

/* ------------------------------------------------------------------ */
/* Dependencias de la ruta                                             */
/* ------------------------------------------------------------------ */
import type { ConfiguracionBot, DependenciasBot } from '@/lib/bot/dependencias';
import type { ClienteModelo as ClienteM } from '@/lib/bot/modelo';

export const ORIGEN_OK = 'https://omarhernandezrey.com';

export interface AvisoRegistrado {
  evento: EventoAviso;
  datos: DatosAviso;
}

export function crearDependencias(
  opciones: {
    repo?: RepositorioMemoria;
    cliente?: ClienteM | null;
    config?: Partial<ConfiguracionBot>;
    ultimos?: UltimosPrecios | null;
    plazoMs?: number;
    /** Por defecto encendido, como el ajuste del admin en uso normal. */
    interruptorAdmin?: () => Promise<boolean>;
    /** Con `true`, la dependencia `mantenerVivo` guarda cada tarea en `tareas` (como lo hace `after` en la ruta). */
    conMantenerVivo?: boolean;
    /** Sesión del dueño en el panel (falla 2, segunda ronda). Sin ella, nadie es el dueño. */
    esSesionDueno?: (req: Request) => Promise<boolean>;
  } = {},
): DependenciasBot & {
  repo: RepositorioMemoria;
  avisos: EventoAviso[];
  avisosDatos: AvisoRegistrado[];
  /** Promesas recibidas por `mantenerVivo`, en orden. */
  tareas: Promise<unknown>[];
} {
  const repo = opciones.repo ?? crearRepositorioMemoria();
  const avisos: EventoAviso[] = [];
  const avisosDatos: AvisoRegistrado[] = [];
  const ultimos = opciones.ultimos === undefined ? ultimosSinteticos() : opciones.ultimos;
  const cliente = opciones.cliente === undefined ? null : opciones.cliente;
  const tareas: Promise<unknown>[] = [];
  return {
    repo,
    avisos,
    avisosDatos,
    tareas,
    ...(opciones.conMantenerVivo ? { mantenerVivo: (t: Promise<unknown>) => void tareas.push(t) } : {}),
    ...(opciones.esSesionDueno ? { esSesionDueno: opciones.esSesionDueno } : {}),
    cliente: () => cliente,
    avisarOmar: (evento, datos) => {
      avisos.push(evento);
      avisosDatos.push({ evento, datos });
    },
    ultimosPrecios: () => ultimos,
    proyectos: async () => projectsData,
    ahora: () => new Date(repo.reloj()),
    plazoMs: opciones.plazoMs,
    interruptorAdmin: opciones.interruptorAdmin ?? (async () => true),
    config: () => ({
      habilitado: true,
      ipSecret: 'secreto-de-prueba',
      esDev: false,
      esVistaPrevia: false,
      origenesPermitidos: [ORIGEN_OK],
      ...opciones.config,
    }),
  };
}

export function peticion(
  cuerpo: unknown,
  opciones: { origen?: string | null; ip?: string; host?: string; accept?: string; signal?: AbortSignal; cookie?: string } = {},
): Request {
  const headers = new Headers({ 'content-type': 'application/json', 'x-real-ip': opciones.ip ?? '203.0.113.9' });
  if (opciones.accept) headers.set('accept', opciones.accept);
  if (opciones.cookie) headers.set('cookie', opciones.cookie);
  if (opciones.host) headers.set('host', opciones.host);
  const origen = opciones.origen === undefined ? ORIGEN_OK : opciones.origen;
  if (origen) headers.set('origin', origen);
  return new Request('https://omarhernandezrey.com/api/bot/chat', {
    method: 'POST',
    headers,
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
    ...(opciones.signal ? { signal: opciones.signal } : {}),
  });
}

export const cuerpoValido = (mensaje: string, extra: Record<string, unknown> = {}) => ({
  sessionId: UUID_A,
  mensaje,
  pagina: '/',
  referrer: '',
  idioma: 'es',
  dispositivo: 'mobile',
  ...extra,
});
