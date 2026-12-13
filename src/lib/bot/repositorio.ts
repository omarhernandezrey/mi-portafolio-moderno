/**
 * Acceso a datos del bot de ventas.
 *
 * `RepositorioBot` es la interfaz que usan el turno, las herramientas y la
 * ruta; las pruebas la implementan en memoria (`repositorioMemoria.ts`) y el
 * servidor con Supabase (`crearRepositorioSupabase`, clave de servicio: las
 * tablas del bot no son legibles ni escribibles con la clave anónima).
 *
 * Reglas que viven aquí y no en el modelo:
 *   - el regalo y el último precio se conceden con un UPDATE condicional
 *     (`gift_given_at IS NULL`, `discount_given_at IS NULL`): dos peticiones
 *     a la vez no pueden dar dos regalos;
 *   - `messages` guarda solo texto (user o assistant);
 *   - la IP nunca llega aquí en claro: solo su huella (`ip_hash`).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN } from '@/data/bot-ventas';
import {
  FUENTE_LEAD_BOT,
  VARIANTE_BOT,
  type Dispositivo,
  type EstadoConversacion,
  type Temperatura,
} from '@/lib/bot/estado';
import type { IdiomaBot } from '@/lib/bot/cifras';

export interface ConversacionBot {
  id: string;
  sessionId: string;
  variante: string | null;
  idioma: IdiomaBot;
  botStatus: EstadoConversacion;
  temperature: Temperatura;
  quotedService: string | null;
  quotedPriceCop: number | null;
  /** Tipo de negocio que dijo el visitante (máx. 100 caracteres); se guarda una sola vez. */
  businessType: string | null;
  giftGivenAt: string | null;
  giftDescription: string | null;
  discountGivenAt: string | null;
  discountPriceCop: number | null;
  consentAt: string | null;
  visitorName: string | null;
  visitorPhone: string | null;
  visitorEmail: string | null;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}

export interface NuevaConversacion {
  sessionId: string;
  idioma: IdiomaBot;
  startPage: string | null;
  referrer: string | null;
  device: Dispositivo | null;
  ipHash: string | null;
}

export type CambiosConversacion = Partial<
  Pick<
    ConversacionBot,
    | 'botStatus'
    | 'temperature'
    | 'quotedService'
    | 'quotedPriceCop'
    | 'consentAt'
    | 'visitorName'
    | 'visitorPhone'
    | 'visitorEmail'
  >
> & {
  /** Resumen determinista de la cotización (servicio, precio, regalo, última oferta). */
  summary?: string;
};

export interface MensajeAGuardar {
  conversacionId: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string | null;
  tokensIn?: number;
  tokensOut?: number;
  costUsd?: number;
}

export interface MensajeHistorial {
  role: 'user' | 'assistant';
  content: string;
}

export interface DatosLead {
  conversacionId: string;
  nombre: string | null;
  telefono: string | null;
  correo: string | null;
  consentAt: string | null;
  notas: string;
  /** Nombre legible del servicio cotizado, para la columna «Servicio» del panel de leads. */
  servicio?: string | null;
  /** Precio vigente ya formateado (la última oferta si se dio, si no la cotización). */
  presupuesto?: string | null;
}

export interface UsoAGuardar {
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}

export interface RepositorioBot {
  buscarPorSession(sessionId: string): Promise<ConversacionBot | null>;
  buscarPorId(conversacionId: string): Promise<ConversacionBot | null>;
  /**
   * Inserta con `ignoreDuplicates` sobre `session_id` y luego lee: sirve para la carrera de la primera
   * petición. `creada` es true solo para la petición cuya fila se insertó de verdad.
   */
  crear(nueva: NuevaConversacion): Promise<{ conversacion: ConversacionBot; creada: boolean }>;
  contarConversacionesDeIp(ipHash: string, desdeIso: string): Promise<number>;
  resumenMensajesUsuario(conversacionId: string): Promise<{ total: number; ultimoAt: string | null }>;
  guardarMensaje(mensaje: MensajeAGuardar): Promise<void>;
  /** Últimos `limite` mensajes de texto, del más viejo al más nuevo. */
  historial(conversacionId: string, limite: number): Promise<MensajeHistorial[]>;
  /** ¿Algún mensaje del asistente de esta conversación ya llevó el aviso de autorización? */
  avisoAutorizacionMostrado(conversacionId: string): Promise<boolean>;
  actualizar(conversacionId: string, cambios: CambiosConversacion): Promise<void>;
  /** Recalcula los totales de la conversación sumando sus mensajes (idempotente); `uso` es solo informativo. */
  sumarUso(conversacionId: string, uso: UsoAGuardar): Promise<void>;
  /** `true` si guardó el negocio; `false` si ya había uno (no sobrescribe). Atómico en la base. */
  guardarNegocio(conversacionId: string, negocio: string): Promise<boolean>;
  /** `true` si este llamado dio el regalo; `false` si ya había uno (no sobrescribe). */
  concederRegalo(conversacionId: string, descripcion: string, ahoraIso: string): Promise<boolean>;
  /** `true` si este llamado dio el último precio; `false` si ya se había dado o aún no hay regalo. */
  concederUltimoPrecio(conversacionId: string, precio: number, ahoraIso: string): Promise<boolean>;
  /** Crea el lead o, si el correo o el celular ya existen, lo actualiza. */
  guardarLead(datos: DatosLead): Promise<{ id: string; creado: boolean }>;
  /** Suma del costo (USD) de las respuestas desde `desdeIso`. `Infinity` si no se pudo sumar completo: nunca subestima. */
  gastoUsdDesde(desdeIso: string): Promise<number>;
}

/* ------------------------------------------------------------------ */
/* Implementación con Supabase                                         */
/* ------------------------------------------------------------------ */

export type Fila = Record<string, unknown>;

/** Páginas de 1000 filas al sumar el gasto; 10 páginas (10 000 respuestas) cubren de sobra un mes bajo el tope; si se llega al límite falla cerrado. */
const PAGINA_GASTO = 1000;
const MAX_PAGINAS_GASTO = 10;

function lanzar(operacion: string, error: { code?: string } | null): void {
  // Nunca se propaga el mensaje de la base: la ruta responde 500 genérico.
  if (error) throw new Error(`bot-db ${operacion}: ${error.code ?? 'error'}`);
}

export function aConversacion(f: Fila): ConversacionBot {
  const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0) || 0);
  const txt = (v: unknown) => (typeof v === 'string' ? v : null);
  return {
    id: String(f.id),
    sessionId: String(f.session_id),
    variante: txt(f.variant),
    idioma: f.language === 'en' ? 'en' : 'es',
    botStatus: (txt(f.bot_status) ?? 'open') as EstadoConversacion,
    temperature: (txt(f.temperature) ?? 'cold') as Temperatura,
    quotedService: txt(f.quoted_service),
    quotedPriceCop: f.quoted_price_cop == null ? null : num(f.quoted_price_cop),
    businessType: txt(f.business_type),
    giftGivenAt: txt(f.gift_given_at),
    giftDescription: txt(f.gift_description),
    discountGivenAt: txt(f.discount_given_at),
    discountPriceCop: f.discount_price_cop == null ? null : num(f.discount_price_cop),
    consentAt: txt(f.consent_at),
    visitorName: txt(f.visitor_name),
    visitorPhone: txt(f.visitor_phone),
    visitorEmail: txt(f.visitor_email),
    tokensIn: num(f.tokens_in),
    tokensOut: num(f.tokens_out),
    costUsd: num(f.cost_usd),
  };
}

const CAMPOS_CAMBIOS: Record<keyof CambiosConversacion, string> = {
  botStatus: 'bot_status',
  temperature: 'temperature',
  quotedService: 'quoted_service',
  quotedPriceCop: 'quoted_price_cop',
  consentAt: 'consent_at',
  visitorName: 'visitor_name',
  visitorPhone: 'visitor_phone',
  visitorEmail: 'visitor_email',
  summary: 'summary',
};

/** Escapa `\`, `%` y `_` para usar un valor literal en `ilike`. */
/**
 * Deja un historial que el modelo acepta: empieza en `user` y no repite rol.
 * Los consecutivos del mismo rol se fusionan; lo previo al primer `user` se descarta.
 */
export function normalizarHistorial(mensajes: MensajeHistorial[]): MensajeHistorial[] {
  const salida: MensajeHistorial[] = [];
  for (const m of mensajes) {
    const ultimo = salida.at(-1);
    if (!ultimo) {
      if (m.role === 'user') salida.push({ ...m });
    } else if (ultimo.role === m.role) {
      ultimo.content = `${ultimo.content}\n\n${m.content}`;
    } else {
      salida.push({ ...m });
    }
  }
  return salida;
}

/** Notas del lead: lo nuevo va al final; no se repite lo que ya está. */
export function unirNotas(previas: string | null | undefined, nuevas: string): string {
  const antes = (previas ?? '').trim();
  const ahora = nuevas.trim();
  if (!antes) return ahora;
  if (!ahora || antes.includes(ahora)) return antes;
  return `${antes}\n${ahora}`;
}

function literalIlike(valor: string): string {
  return valor.replace(/[\\%_]/g, '\\$&');
}

export function crearRepositorioSupabase(db: SupabaseClient): RepositorioBot {
  return {
    async buscarPorSession(sessionId) {
      const { data, error } = await db.from('conversations').select('*').eq('session_id', sessionId).maybeSingle();
      lanzar('buscarPorSession', error);
      return data ? aConversacion(data as Fila) : null;
    },

    async buscarPorId(conversacionId) {
      const { data, error } = await db.from('conversations').select('*').eq('id', conversacionId).maybeSingle();
      lanzar('buscarPorId', error);
      return data ? aConversacion(data as Fila) : null;
    },

    async crear(nueva) {
      const { data: insertadas, error } = await db.from('conversations').upsert(
        {
          session_id: nueva.sessionId,
          variant: VARIANTE_BOT,
          language: nueva.idioma,
          start_page: nueva.startPage,
          referrer: nueva.referrer,
          device: nueva.device,
          ip_hash: nueva.ipHash,
          bot_status: 'open',
          temperature: 'cold',
        },
        { onConflict: 'session_id', ignoreDuplicates: true },
      ).select('id');
      lanzar('crear', error);
      const { data, error: errorLeer } = await db
        .from('conversations')
        .select('*')
        .eq('session_id', nueva.sessionId)
        .single();
      lanzar('crear/leer', errorLeer);
      // ON CONFLICT DO NOTHING RETURNING: solo devuelve la fila si esta petición la insertó.
      return { conversacion: aConversacion(data as Fila), creada: (insertadas?.length ?? 0) > 0 };
    },

    async contarConversacionesDeIp(ipHash, desdeIso) {
      const { count, error } = await db
        .from('conversations')
        .select('id', { count: 'exact', head: true })
        .eq('ip_hash', ipHash)
        .gte('created_at', desdeIso);
      lanzar('contarConversacionesDeIp', error);
      return count ?? 0;
    },

    async resumenMensajesUsuario(conversacionId) {
      const { count, error } = await db
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('conversation_id', conversacionId)
        .eq('role', 'user');
      lanzar('resumenMensajesUsuario/contar', error);
      const { data, error: errorUltimo } = await db
        .from('messages')
        .select('created_at')
        .eq('conversation_id', conversacionId)
        .eq('role', 'user')
        .order('created_at', { ascending: false })
        .limit(1);
      lanzar('resumenMensajesUsuario/ultimo', errorUltimo);
      const ultimo = (data as Fila[] | null)?.[0]?.created_at;
      return { total: count ?? 0, ultimoAt: typeof ultimo === 'string' ? ultimo : null };
    },

    async guardarMensaje(m) {
      const { error } = await db.from('messages').insert({
        conversation_id: m.conversacionId,
        role: m.role,
        content: m.content,
        model: m.model ?? null,
        tokens_in: m.tokensIn ?? null,
        tokens_out: m.tokensOut ?? null,
        cost_usd: m.costUsd ?? null,
      });
      lanzar('guardarMensaje', error);
    },

    async historial(conversacionId, limite) {
      const { data, error } = await db
        .from('messages')
        .select('role, content')
        .eq('conversation_id', conversacionId)
        .in('role', ['user', 'assistant'])
        .order('created_at', { ascending: false })
        .limit(limite);
      lanzar('historial', error);
      return normalizarHistorial(
        ((data as Fila[] | null) ?? [])
          .reverse()
          .map((f): MensajeHistorial => ({ role: f.role === 'assistant' ? 'assistant' : 'user', content: String(f.content) })),
      );
    },

    async avisoAutorizacionMostrado(conversacionId) {
      for (const aviso of [AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN]) {
        const { data, error } = await db
          .from('messages')
          .select('id')
          .eq('conversation_id', conversacionId)
          .eq('role', 'assistant')
          .like('content', `%${literalIlike(aviso)}%`)
          .limit(1);
        lanzar('avisoAutorizacionMostrado', error);
        if (((data as Fila[] | null) ?? []).length > 0) return true;
      }
      return false;
    },

    async actualizar(conversacionId, cambios) {
      const fila: Fila = {};
      for (const [clave, columna] of Object.entries(CAMPOS_CAMBIOS)) {
        const valor = cambios[clave as keyof CambiosConversacion];
        if (valor !== undefined) fila[columna] = valor;
      }
      if (Object.keys(fila).length === 0) return;
      const { error } = await db.from('conversations').update(fila).eq('id', conversacionId);
      lanzar('actualizar', error);
    },

    async sumarUso(conversacionId, _uso) {
      // Se recalcula desde los mensajes (30 como mucho): si dos turnos se solapan, el último
      // en escribir deja el total correcto en vez de perder un incremento.
      const { data, error } = await db
        .from('messages')
        .select('tokens_in, tokens_out, cost_usd')
        .eq('conversation_id', conversacionId);
      lanzar('sumarUso/leer', error);
      let tokensIn = 0;
      let tokensOut = 0;
      let costo = 0;
      for (const f of (data as Fila[] | null) ?? []) {
        tokensIn += Number(f.tokens_in ?? 0);
        tokensOut += Number(f.tokens_out ?? 0);
        costo += Number(f.cost_usd ?? 0);
      }
      const { error: errorEscribir } = await db
        .from('conversations')
        .update({ tokens_in: tokensIn, tokens_out: tokensOut, cost_usd: Number(costo.toFixed(6)) })
        .eq('id', conversacionId);
      lanzar('sumarUso/escribir', errorEscribir);
    },

    async guardarNegocio(conversacionId, negocio) {
      const { data, error } = await db
        .from('conversations')
        .update({ business_type: negocio })
        .eq('id', conversacionId)
        .is('business_type', null)
        .select('id');
      lanzar('guardarNegocio', error);
      return ((data as Fila[] | null) ?? []).length > 0;
    },

    async concederRegalo(conversacionId, descripcion, ahoraIso) {
      const { data, error } = await db
        .from('conversations')
        .update({ gift_given_at: ahoraIso, gift_description: descripcion })
        .eq('id', conversacionId)
        .is('gift_given_at', null)
        .select('id');
      lanzar('concederRegalo', error);
      return ((data as Fila[] | null) ?? []).length > 0;
    },

    async concederUltimoPrecio(conversacionId, precio, ahoraIso) {
      const { data, error } = await db
        .from('conversations')
        .update({ discount_given_at: ahoraIso, discount_price_cop: precio })
        .eq('id', conversacionId)
        .is('discount_given_at', null)
        .not('gift_given_at', 'is', null)
        .select('id');
      lanzar('concederUltimoPrecio', error);
      return ((data as Fila[] | null) ?? []).length > 0;
    },

    async guardarLead(d) {
      const columnas = 'id, name, email, phone, conversation_id, consent_at, notes, service_requested, budget';
      let existente: Fila | null = null;
      if (d.correo) {
        const { data, error } = await db.from('leads').select(columnas).ilike('email', literalIlike(d.correo)).limit(1);
        lanzar('guardarLead/correo', error);
        existente = ((data as Fila[] | null) ?? [])[0] ?? null;
      }
      if (!existente && d.telefono) {
        const { data, error } = await db.from('leads').select(columnas).eq('phone', d.telefono).limit(1);
        lanzar('guardarLead/celular', error);
        existente = ((data as Fila[] | null) ?? [])[0] ?? null;
      }

      if (existente) {
        // Solo se rellena lo vacío: un segundo contacto no pisa lo que ya se capturó (ni el consentimiento).
        const vacio = (v: unknown) => v === null || v === undefined || v === '';
        const cambios: Fila = { notes: unirNotas(existente.notes as string | null, d.notas) };
        if (vacio(existente.name) && d.nombre) cambios.name = d.nombre;
        if (vacio(existente.email) && d.correo) cambios.email = d.correo;
        if (vacio(existente.phone) && d.telefono) cambios.phone = d.telefono;
        if (vacio(existente.conversation_id)) cambios.conversation_id = d.conversacionId;
        if (vacio(existente.consent_at) && d.consentAt) cambios.consent_at = d.consentAt;
        if (vacio(existente.service_requested) && d.servicio) cambios.service_requested = d.servicio;
        if (vacio(existente.budget) && d.presupuesto) cambios.budget = d.presupuesto;
        const id = String(existente.id);
        const { error } = await db.from('leads').update(cambios).eq('id', id);
        lanzar('guardarLead/actualizar', error);
        return { id, creado: false };
      }

      const campos: Fila = { conversation_id: d.conversacionId, consent_at: d.consentAt, notes: d.notas };
      if (d.nombre) campos.name = d.nombre;
      if (d.correo) campos.email = d.correo;
      if (d.telefono) campos.phone = d.telefono;
      if (d.servicio) campos.service_requested = d.servicio;
      if (d.presupuesto) campos.budget = d.presupuesto;
      const { data, error } = await db
        .from('leads')
        .insert({ ...campos, source: FUENTE_LEAD_BOT, status: 'new' })
        .select('id')
        .single();
      lanzar('guardarLead/crear', error);
      return { id: String((data as Fila).id), creado: true };
    },

    async gastoUsdDesde(desdeIso) {
      let total = 0;
      for (let pagina = 0; pagina < MAX_PAGINAS_GASTO; pagina++) {
        const { data, error } = await db
          .from('messages')
          .select('cost_usd')
          .eq('role', 'assistant')
          .not('cost_usd', 'is', null)
          .gte('created_at', desdeIso)
          .order('created_at', { ascending: true })
          .range(pagina * PAGINA_GASTO, (pagina + 1) * PAGINA_GASTO - 1);
        lanzar('gastoUsdDesde', error);
        const filas = (data as Fila[] | null) ?? [];
        for (const f of filas) total += Number(f.cost_usd ?? 0);
        if (filas.length < PAGINA_GASTO) return Number(total.toFixed(6));
      }
      // Se agotaron las páginas sin ver el final: no se sabe cuánto es. Falla cerrado (tope alcanzado).
      return Number.POSITIVE_INFINITY;
    },
  };
}
