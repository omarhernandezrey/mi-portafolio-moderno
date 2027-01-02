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
import type { Tarjeta } from '@/lib/bot/tarjetas';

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
  /** La abrió Omar con su sesión del panel: no gasta cupo, no avisa, no crea lead y no suma a los indicadores. */
  esPrueba?: boolean;
}

export interface NuevaConversacion {
  sessionId: string;
  idioma: IdiomaBot;
  startPage: string | null;
  referrer: string | null;
  device: Dispositivo | null;
  ipHash: string | null;
  /** Solo la marca el servidor, tras verificar la sesión del dueño (`sesionDueno.ts`). */
  esPrueba?: boolean;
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
  /** Tarjetas que el bot mostró con este mensaje (`messages.attachments`). */
  tarjetas?: readonly Tarjeta[];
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

/** Postgres (`42703`) y PostgREST (`PGRST204`): la columna que se nombró no existe todavía. */
export const COLUMNA_AUSENTE: ReadonlySet<string> = new Set(['42703', 'PGRST204']);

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
    ...(f.is_test === true ? { esPrueba: true } : {}),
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

/**
 * Servicio y presupuesto de un lead que ya existe: lo que tenía manda (el primero que se cotizó), y lo nuevo solo
 * rellena un hueco. Si la cotización nueva es distinta, no se pierde: va como nota («Cotización posterior: …»).
 */
export function servicioYPresupuestoDelLead(
  actual: { servicio?: string | null; presupuesto?: string | null },
  nuevo: { servicio?: string | null; presupuesto?: string | null },
): { servicio: string | null; presupuesto: string | null; nota: string | null } {
  const servicio = actual.servicio || nuevo.servicio || null;
  const presupuesto = actual.presupuesto || nuevo.presupuesto || null;
  const cambiaServicio = Boolean(actual.servicio && nuevo.servicio && actual.servicio !== nuevo.servicio);
  const cambiaPresupuesto = Boolean(actual.presupuesto && nuevo.presupuesto && actual.presupuesto !== nuevo.presupuesto);
  const detalle = [nuevo.servicio, nuevo.presupuesto].filter(Boolean).join(', ');
  return { servicio, presupuesto, nota: cambiaServicio || cambiaPresupuesto ? `Cotización posterior: ${detalle}` : null };
}

/** Tope de leads previos que se consultan por criterio (correo y celular). */
const TOPE_LEADS_PREVIOS = 50;

/**
 * Fecha `AAAA-MM-DD` en hora de Bogotá (UTC-5, sin horario de verano) de un instante ISO o en milisegundos.
 * `null` si el instante no se puede interpretar: `toISOString` lanzaría, y quien pide la fecha la usa en un
 * texto de apoyo que no debe tumbar la operación.
 */
export function fechaEnBogota(instante: string | number): string | null {
  const ms = typeof instante === 'number' ? instante : Date.parse(instante);
  const fecha = new Date(ms - 5 * 3600 * 1000);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString().slice(0, 10);
}

/**
 * Añade al final de las notas la línea que avisa a Omar de que el visitante ya había dejado datos antes.
 * Sin leads previos devuelve las notas tal cual. La fecha del más reciente va solo si se conoce.
 */
export function notasConContactoRecurrente(
  notas: string,
  previos: number,
  alMenos: boolean,
  masReciente: string | number | null,
): string {
  if (previos === 0) return notas;
  const cuantos = alMenos ? `al menos ${previos}` : String(previos);
  const fecha = masReciente === null ? null : fechaEnBogota(masReciente);
  const cuando = fecha ? ` (el más reciente, del ${fecha})` : '';
  const linea = `Contacto recurrente: ya había ${cuantos} lead(s) con este correo o celular${cuando}.`;
  return notas.trim() ? `${notas.trim()}\n${linea}` : linea;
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
      const fila: Fila = {
        session_id: nueva.sessionId,
        variant: VARIANTE_BOT,
        language: nueva.idioma,
        start_page: nueva.startPage,
        referrer: nueva.referrer,
        device: nueva.device,
        ip_hash: nueva.ipHash,
        bot_status: 'open',
        temperature: 'cold',
        // La columna solo se nombra para las de prueba: un visitante no depende de que la migración esté aplicada.
        ...(nueva.esPrueba === true ? { is_test: true } : {}),
      };
      const insertar = (f: Fila) =>
        db.from('conversations').upsert(f, { onConflict: 'session_id', ignoreDuplicates: true }).select('id');
      let { data: insertadas, error } = await insertar(fila);
      if (error && 'is_test' in fila && COLUMNA_AUSENTE.has(error.code ?? '')) {
        console.warn('[bot] conversations.is_test no existe: la conversación del dueño se crea sin marca de prueba (aplicar 20270102_bot_conversacion_prueba.sql)');
        const { is_test: _sinMarca, ...sinMarca } = fila;
        ({ data: insertadas, error } = await insertar(sinMarca));
      }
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
      const contar = (sinPruebas: boolean) => {
        const q = db
          .from('conversations')
          .select('id', { count: 'exact', head: true })
          .eq('ip_hash', ipHash)
          .gte('created_at', desdeIso);
        // Las conversaciones de prueba del dueño no gastan el cupo de los visitantes de su misma IP.
        return sinPruebas ? q.eq('is_test', false) : q;
      };
      let { count, error } = await contar(true);
      if (error && COLUMNA_AUSENTE.has(error.code ?? '')) {
        console.warn('[bot] conversations.is_test no existe: el cupo de la IP cuenta también las de prueba (aplicar 20270102_bot_conversacion_prueba.sql)');
        ({ count, error } = await contar(false));
      }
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
      const fila = {
        conversation_id: m.conversacionId,
        role: m.role,
        content: m.content,
        model: m.model ?? null,
        tokens_in: m.tokensIn ?? null,
        tokens_out: m.tokensOut ?? null,
        cost_usd: m.costUsd ?? null,
      };
      // `attachments` solo se nombra cuando hay tarjetas: un mensaje sin ellas no depende de la migración.
      if (!m.tarjetas || m.tarjetas.length === 0) {
        const { error } = await db.from('messages').insert(fila);
        lanzar('guardarMensaje', error);
        return;
      }
      const { error } = await db.from('messages').insert({ ...fila, attachments: m.tarjetas });
      if (error && COLUMNA_AUSENTE.has(error.code ?? '')) {
        // La columna puede no existir aún (vista previa y merge corren contra la misma base sin la migración):
        // el mensaje se guarda igual, sin tarjetas.
        console.warn('[bot] messages.attachments no existe: mensaje guardado sin tarjetas');
        const reintento = await db.from('messages').insert(fila);
        lanzar('guardarMensaje', reintento.error);
        return;
      }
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
      // Un lead `sales_bot` por conversación. Antes se fundía con cualquier lead del mismo correo o celular
      // y, si coincidía con uno viejo de otra fuente, no nacía ningún lead nuevo en el panel.
      const columnas = 'id, name, email, phone, consent_at, notes, service_requested, budget';
      const { data: propios, error: errorPropio } = await db
        .from('leads')
        .select(columnas)
        .eq('conversation_id', d.conversacionId)
        .eq('source', FUENTE_LEAD_BOT)
        .order('created_at', { ascending: true })
        .limit(1);
      lanzar('guardarLead/propio', errorPropio);
      const propio = ((propios as Fila[] | null) ?? [])[0] ?? null;

      if (propio) {
        // Los datos vigentes mandan (el visitante puede corregir su celular); un valor ausente no borra el guardado.
        // `status`, `source` y `created_at` no se tocan: Omar puede haber gestionado ya el lead.
        // El servicio y el presupuesto ya guardados no se pisan: una cotización posterior va como nota.
        const vigente = servicioYPresupuestoDelLead(
          { servicio: propio.service_requested as string | null, presupuesto: propio.budget as string | null },
          d,
        );
        const notas = unirNotas(propio.notes as string | null, d.notas);
        const cambios: Fila = { notes: vigente.nota ? unirNotas(notas, vigente.nota) : notas };
        if (d.nombre) cambios.name = d.nombre;
        if (d.correo) cambios.email = d.correo;
        if (d.telefono) cambios.phone = d.telefono;
        if (vigente.servicio) cambios.service_requested = vigente.servicio;
        if (vigente.presupuesto) cambios.budget = vigente.presupuesto;
        if ((propio.consent_at === null || propio.consent_at === undefined || propio.consent_at === '') && d.consentAt) {
          cambios.consent_at = d.consentAt;
        }
        const id = String(propio.id);
        const { error } = await db.from('leads').update(cambios).eq('id', id);
        lanzar('guardarLead/actualizar', error);
        return { id, creado: false };
      }

      // Leads anteriores del mismo contacto: solo se cuentan, no se tocan. Dos consultas separadas
      // (nada de `.or()` con el correo del visitante dentro: se interpretaría como sintaxis del filtro).
      const previos = new Map<string, string>();
      let alTope = false;
      const anotar = (filas: Fila[]) => {
        if (filas.length >= TOPE_LEADS_PREVIOS) alTope = true;
        for (const f of filas) previos.set(String(f.id), String(f.created_at ?? ''));
      };
      if (d.correo) {
        const { data, error } = await db
          .from('leads')
          .select('id, created_at')
          .ilike('email', literalIlike(d.correo))
          .order('created_at', { ascending: false })
          .limit(TOPE_LEADS_PREVIOS);
        lanzar('guardarLead/correo', error);
        anotar((data as Fila[] | null) ?? []);
      }
      if (d.telefono) {
        const { data, error } = await db
          .from('leads')
          .select('id, created_at')
          .eq('phone', d.telefono)
          .order('created_at', { ascending: false })
          .limit(TOPE_LEADS_PREVIOS);
        lanzar('guardarLead/celular', error);
        anotar((data as Fila[] | null) ?? []);
      }
      const masReciente = [...previos.values()].filter(Boolean).sort().at(-1) ?? null;
      const notas = notasConContactoRecurrente(d.notas, previos.size, alTope, masReciente);

      const campos: Fila = { conversation_id: d.conversacionId, consent_at: d.consentAt, notes: notas };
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
