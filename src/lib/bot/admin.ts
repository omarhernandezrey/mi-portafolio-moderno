/**
 * Bandeja del admin del bot de ventas (fase 6): lista, detalle, lectura,
 * borrado e indicadores del mes.
 *
 * Solo para el servidor. Todas las funciones reciben el cliente de Supabase
 * (en producción `supabaseServer`, clave de servicio; las pruebas pasan un
 * falso) y solo ven conversaciones del bot (`variant = VARIANTE_BOT`): el
 * chat retirado en T-25 no aparece ni se puede borrar desde aquí.
 *
 * Los errores de la base se relanzan solo con el código (`bot-db <operación>:
 * <código>`); nunca con el mensaje, que describe el esquema.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  ESTADOS_CONVERSACION,
  TEMPERATURAS,
  VARIANTE_BOT,
  type EstadoConversacion,
  type Temperatura,
} from '@/lib/bot/estado';
import { TOPE_MENSUAL_USD, inicioMesBogota } from '@/lib/bot/limites';
import { COLUMNA_AUSENTE, aConversacion, crearRepositorioSupabase, type ConversacionBot, type Fila } from '@/lib/bot/repositorio';
import { leerTarjetas, type Tarjeta } from '@/lib/bot/tarjetas';

type Db = SupabaseClient;

/** Largo máximo del último mensaje que muestra la lista. */
export const RECORTE_ULTIMO_MENSAJE = 140;
export const POR_PAGINA_MAXIMO = 50;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esUuid(valor: unknown): valor is string {
  return typeof valor === 'string' && UUID.test(valor);
}

/** PostgREST: el rango pedido empieza después de la última fila (HTTP 416). */
const PAGINA_FUERA_DE_RANGO = 'PGRST103';

function lanzar(operacion: string, error: { code?: string } | null): void {
  if (error) throw new Error(`bot-db ${operacion}: ${error.code ?? 'error'}`);
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const entero = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
};

/* ------------------------------------------------------------------ */
/* Lista                                                               */
/* ------------------------------------------------------------------ */

export interface OpcionesLista {
  /** Un valor que no sea de `ESTADOS_CONVERSACION` se ignora. */
  estado?: string | null;
  /** Un valor que no sea de `TEMPERATURAS` se ignora. */
  temperatura?: string | null;
  /** Desde 1. */
  pagina: number;
  /** Hasta `POR_PAGINA_MAXIMO`. */
  porPagina: number;
}

export interface FilaConversacion {
  id: string;
  botStatus: EstadoConversacion;
  temperature: Temperatura;
  businessType: string | null;
  visitorName: string | null;
  /** Último mensaje de cualquier rol, recortado a 140 caracteres. */
  ultimoMensaje: string | null;
  ultimoMensajeAt: string | null;
  /** `read_at` vacío, o anterior al último mensaje del cliente. Nunca en una de prueba. */
  noLeida: boolean;
  createdAt: string;
  /** La abrió Omar con su sesión del panel: se muestra con la etiqueta «Prueba». */
  esPrueba?: true;
}

export interface ListaConversaciones {
  filas: FilaConversacion[];
  /** Conversaciones que cumplen los filtros (todas las páginas). */
  total: number;
  /** No leídas en toda la bandeja del bot, sin filtros. */
  noLeidas: number;
}

function recortar(contenido: string): string {
  const limpio = contenido.replace(/\s+/g, ' ').trim();
  return limpio.length > RECORTE_ULTIMO_MENSAJE ? `${limpio.slice(0, RECORTE_ULTIMO_MENSAJE - 1)}…` : limpio;
}

const enLista = <T extends string>(lista: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (lista as readonly string[]).includes(v);

/**
 * No leídas en toda la bandeja: la columna generada `no_leida` (migración
 * 20261213) ya compara `read_at` con el último mensaje del cliente, así que es
 * un conteo exacto, sin topes. Las de prueba (Omar con su sesión, migración
 * 20270102) nunca cuentan como pendientes.
 */
export async function contarNoLeidas(db: Db): Promise<number> {
  const { count, error } = await db
    .from('conversations')
    .select('id', { count: 'exact', head: true })
    .eq('variant', VARIANTE_BOT)
    .eq('no_leida', true)
    .eq('is_test', false);
  lanzar('contarNoLeidas', error);
  return count ?? 0;
}

export interface ConversacionNoLeida {
  id: string;
  botStatus: EstadoConversacion;
  visitorName: string | null;
  ultimaActividad: string | null;
}

/** Las no leídas más recientes de la bandeja, con tope: es lo que enumera la campana del panel. */
export async function listarNoLeidasRecientes(db: Db, tope: number): Promise<ConversacionNoLeida[]> {
  const n = Number.isFinite(tope) ? Math.min(POR_PAGINA_MAXIMO, Math.max(1, Math.floor(tope))) : 1;
  // Sin `nullsFirst`: `last_activity_at` es NOT NULL en la base (migración 20261213).
  const { data, error } = await db
    .from('conversations')
    .select('id, bot_status, visitor_name, last_activity_at')
    .eq('variant', VARIANTE_BOT)
    .eq('no_leida', true)
    .eq('is_test', false)
    .order('last_activity_at', { ascending: false })
    .limit(n);
  lanzar('listarNoLeidasRecientes', error);
  return ((data as Fila[] | null) ?? []).flatMap((c): ConversacionNoLeida[] => {
    const id = texto(c.id);
    if (id === null) return [];
    return [
      {
        id,
        botStatus: (texto(c.bot_status) ?? 'open') as EstadoConversacion,
        visitorName: texto(c.visitor_name),
        ultimaActividad: texto(c.last_activity_at),
      },
    ];
  });
}

export async function listarConversaciones(db: Db, opciones: OpcionesLista): Promise<ListaConversaciones> {
  const pagina = Number.isFinite(opciones.pagina) ? Math.max(1, Math.floor(opciones.pagina)) : 1;
  const porPagina = Number.isFinite(opciones.porPagina)
    ? Math.min(POR_PAGINA_MAXIMO, Math.max(1, Math.floor(opciones.porPagina)))
    : 25;
  const desde = (pagina - 1) * porPagina;

  // Mismos filtros para la página y, si hace falta, para el conteo aparte.
  const filtros: [string, string][] = [['variant', VARIANTE_BOT]];
  if (enLista(ESTADOS_CONVERSACION, opciones.estado)) filtros.push(['bot_status', opciones.estado]);
  if (enLista(TEMPERATURAS, opciones.temperatura)) filtros.push(['temperature', opciones.temperatura]);

  let consulta = db
    .from('conversations')
    .select('id, bot_status, temperature, business_type, visitor_name, no_leida, is_test, created_at', { count: 'exact' });
  for (const [col, valor] of filtros) consulta = consulta.eq(col, valor);
  const { data, error, count } = await consulta
    .order('last_activity_at', { ascending: false })
    .range(desde, desde + porPagina - 1);
  // Una página más allá del total (un enlace guardado con ?page=3 tras borrar
  // conversaciones) es una página vacía, no un error: PostgREST responde 416
  // sin las filas ni el total, así que el total se cuenta aparte.
  if (error?.code === PAGINA_FUERA_DE_RANGO) {
    let conteo = db.from('conversations').select('id', { count: 'exact', head: true });
    for (const [col, valor] of filtros) conteo = conteo.eq(col, valor);
    const r = await conteo;
    lanzar('listarConversaciones', r.error);
    return { filas: [], total: r.count ?? 0, noLeidas: await contarNoLeidas(db) };
  }
  lanzar('listarConversaciones', error);
  const convs = (data as Fila[] | null) ?? [];

  // Una sola RPC con el último mensaje de cada conversación de la página (nunca una consulta por
  // conversación, y sin un `limit` global que dejaba sin mensaje a las conversaciones largas).
  const ultimo = new Map<string, { contenido: string; at: string }>();
  if (convs.length > 0) {
    const { data: msgs, error: errorMsgs } = await db.rpc('bot_ultimos_mensajes', {
      p_ids: convs.map((c) => String(c.id)),
    });
    lanzar('listarConversaciones', errorMsgs);
    for (const m of (msgs as Fila[] | null) ?? []) {
      ultimo.set(String(m.conversation_id), { contenido: String(m.content ?? ''), at: texto(m.created_at) ?? '' });
    }
  }

  const filas = convs.map((c): FilaConversacion => {
    const id = String(c.id);
    const u = ultimo.get(id);
    return {
      id,
      botStatus: (texto(c.bot_status) ?? 'open') as EstadoConversacion,
      temperature: (texto(c.temperature) ?? 'cold') as Temperatura,
      businessType: texto(c.business_type),
      visitorName: texto(c.visitor_name),
      ultimoMensaje: u ? recortar(u.contenido) : null,
      ultimoMensajeAt: u?.at ?? null,
      noLeida: c.no_leida === true && c.is_test !== true,
      createdAt: texto(c.created_at) ?? '',
      ...(c.is_test === true ? { esPrueba: true as const } : {}),
    };
  });

  return { filas, total: count ?? filas.length, noLeidas: await contarNoLeidas(db) };
}

/* ------------------------------------------------------------------ */
/* Detalle                                                             */
/* ------------------------------------------------------------------ */

export interface ConversacionDetalle extends ConversacionBot {
  businessType: string | null;
  summary: string | null;
  device: string | null;
  startPage: string | null;
  referrer: string | null;
  readAt: string | null;
  createdAt: string | null;
  /** Hora del último mensaje; no cambia al marcarla leída (a diferencia de `updated_at`). */
  ultimaActividad: string | null;
  /** Sin abrir, o el cliente escribió después de abrirla (columna generada `no_leida`). */
  noLeida: boolean;
  /** Último mensaje del cliente según la base (`last_user_message_at`); lo usa `marcarLeida`. */
  ultimoMensajeClienteAt: string | null;
}

export interface MensajeDetalle {
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  /** Tarjetas que el bot mostró con el mensaje (`messages.attachments`); vacío si no hay o la columna no existe. */
  tarjetas: Tarjeta[];
}

export interface LeadEnlazado {
  id: string;
  status: string;
}

export interface DetalleConversacion {
  conversacion: ConversacionDetalle;
  /** Orden cronológico. */
  mensajes: MensajeDetalle[];
  lead: LeadEnlazado | null;
}

export async function detalleConversacion(db: Db, id: string): Promise<DetalleConversacion | null> {
  if (!esUuid(id)) return null;

  const { data, error } = await db
    .from('conversations')
    .select('*')
    .eq('id', id)
    .eq('variant', VARIANTE_BOT)
    .maybeSingle();
  lanzar('detalleConversacion', error);
  if (!data) return null;
  const fila = data as Fila;

  /** Si `attachments` aún no existe (migración sin aplicar), se repite la lectura sin la columna. */
  const leerMensajes = async () => {
    const pedir = (columnas: string) =>
      db.from('messages').select(columnas).eq('conversation_id', id).order('created_at', { ascending: true });
    const con = await pedir('role, content, created_at, attachments');
    if (con.error && COLUMNA_AUSENTE.has(con.error.code ?? '')) return pedir('role, content, created_at');
    return con;
  };
  const [mensajes, lead] = await Promise.all([
    leerMensajes(),
    db.from('leads').select('id, status').eq('conversation_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  lanzar('detalleConversacion', mensajes.error);
  lanzar('detalleConversacion', lead.error);

  const l = lead.data as Fila | null;
  return {
    conversacion: {
      ...aConversacion(fila),
      businessType: texto(fila.business_type),
      summary: texto(fila.summary),
      device: texto(fila.device),
      startPage: texto(fila.start_page),
      referrer: texto(fila.referrer),
      readAt: texto(fila.read_at),
      createdAt: texto(fila.created_at),
      ultimaActividad: texto(fila.last_activity_at),
      noLeida: fila.no_leida === true,
      ultimoMensajeClienteAt: texto(fila.last_user_message_at),
    },
    mensajes: ((mensajes.data as Fila[] | null) ?? []).map(
      (m): MensajeDetalle => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content ?? ''),
        createdAt: texto(m.created_at) ?? '',
        tarjetas: leerTarjetas(m.attachments),
      }),
    ),
    lead: l ? { id: String(l.id), status: String(l.status ?? '') } : null,
  };
}

/* ------------------------------------------------------------------ */
/* Leída y borrado                                                     */
/* ------------------------------------------------------------------ */

/**
 * Marca leída la conversación hasta `vistoHasta`: el `last_user_message_at`
 * que la página acaba de mostrar, leído de la propia base. Así no depende del
 * reloj de la aplicación (si iba atrasado respecto a la base, `read_at` quedaba
 * por detrás del último mensaje y la conversación seguía «sin leer» para
 * siempre), y un mensaje que llega entre la lectura y esta escritura sigue sin
 * leer, porque es posterior a `vistoHasta`. Sin mensajes del cliente, usa la
 * hora actual: `no_leida` solo mira entonces si `read_at` está vacío.
 *
 * Solo escribe si está sin leer: cada UPDATE es un evento de Realtime, y
 * escribir en cada visita hacía que el detalle se refrescara a sí mismo sin
 * fin. Un id que no es uuid no hace nada.
 */
export async function marcarLeida(db: Db, id: string, vistoHasta: string | null = null): Promise<void> {
  if (!esUuid(id)) return;
  const hasta = vistoHasta !== null && Number.isFinite(Date.parse(vistoHasta)) ? vistoHasta : new Date().toISOString();
  const { error } = await db
    .from('conversations')
    .update({ read_at: hasta })
    .eq('id', id)
    .eq('variant', VARIANTE_BOT)
    .or('read_at.is.null,no_leida.eq.true');
  lanzar('marcarLeida', error);
}

export interface ResultadoBorrado {
  /** La conversación del bot existía (y se borró). */
  existia: boolean;
  /** Había un lead enlazado; se conserva, sin enlace. */
  teniaLead: boolean;
}

/**
 * Borra una conversación del bot; sus mensajes caen en cascada y su lead se
 * conserva sin enlace (`on delete set null`, migración 20261213): la base
 * desenlaza en la misma sentencia, sin un paso intermedio que pueda quedar a
 * medias. Si ya no existía (otro borrado ganó), `existia` es false.
 */
export async function borrarConversacion(db: Db, id: string): Promise<ResultadoBorrado> {
  const nada: ResultadoBorrado = { existia: false, teniaLead: false };
  if (!esUuid(id)) return nada;

  // Solo para el aviso «tenía lead»; si esta lectura falla no se borra nada.
  const { count: leads, error: errorLead } = await db
    .from('leads')
    .select('id', { count: 'exact', head: true })
    .eq('conversation_id', id);
  lanzar('borrarConversacion', errorLead);

  const { data: borradas, error: errorBorrar } = await db
    .from('conversations')
    .delete()
    .eq('id', id)
    .eq('variant', VARIANTE_BOT)
    .select('id');
  lanzar('borrarConversacion', errorBorrar);

  const existia = ((borradas as Fila[] | null) ?? []).length > 0;
  return existia ? { existia: true, teniaLead: (leads ?? 0) > 0 } : nada;
}

/* ------------------------------------------------------------------ */
/* Indicadores del mes                                                 */
/* ------------------------------------------------------------------ */

/** Lo que cuenta la base para un mes (`bot_conteos_mes`). */
export interface ConteosMes {
  conversaciones: number;
  /** `with_contact`, o con celular o correo no vacíos. */
  conDatos: number;
  /** Con `quoted_service` no vacío. */
  cotizaciones: number;
}

export interface EntradaKpis {
  /** Mes actual (hora de Bogotá). */
  actual: ConteosMes;
  /** Mes anterior. */
  anterior: ConteosMes;
  /** Gasto de la API en lo que va del mes, en USD. */
  gastoMesUsd: number;
}

export interface ValorConAnterior {
  valor: number;
  anterior: number;
}

export interface Kpis {
  conversaciones: ValorConAnterior;
  /** `with_contact`, o con celular o correo. */
  conDatos: ValorConAnterior;
  /** Con datos ÷ conversaciones del mes (0 a 1); `null` sin conversaciones. */
  tasaCaptura: number | null;
  /** Conversaciones con `quoted_service`. */
  cotizaciones: ValorConAnterior;
  /** `fraccion` = usd ÷ tope; puede pasar de 1 (la interfaz la recorta). */
  gasto: { usd: number; topeUsd: number; fraccion: number };
  /** Gasto del mes ÷ conversaciones con datos; `null` si ninguna dejó datos. */
  costoPorLead: number | null;
}

export function calcularKpis(entrada: EntradaKpis): Kpis {
  const { actual, anterior, gastoMesUsd: usd } = entrada;
  return {
    conversaciones: { valor: actual.conversaciones, anterior: anterior.conversaciones },
    conDatos: { valor: actual.conDatos, anterior: anterior.conDatos },
    tasaCaptura: actual.conversaciones === 0 ? null : actual.conDatos / actual.conversaciones,
    cotizaciones: { valor: actual.cotizaciones, anterior: anterior.cotizaciones },
    gasto: { usd, topeUsd: TOPE_MENSUAL_USD, fraccion: Number.isFinite(usd) ? usd / TOPE_MENSUAL_USD : 1 },
    costoPorLead: actual.conDatos === 0 ? null : usd / actual.conDatos,
  };
}

async function conteosMes(db: Db, desde: string, hasta: string | null): Promise<ConteosMes> {
  const { data, error } = await db.rpc('bot_conteos_mes', { p_desde: desde, p_hasta: hasta });
  lanzar('cargarKpis', error);
  const fila = ((data as Fila[] | null) ?? [])[0] ?? {};
  return {
    conversaciones: entero(fila.conversaciones),
    conDatos: entero(fila.con_datos),
    cotizaciones: entero(fila.cotizaciones),
  };
}

/** Mes actual y anterior en hora de Bogotá (los cuenta la base), y el gasto del mes (misma suma que el tope del bot). */
export async function cargarKpis(db: Db, ahora: Date): Promise<Kpis> {
  const inicioActual = inicioMesBogota(ahora);
  // Un milisegundo antes del inicio de este mes cae dentro del mes anterior.
  const inicioAnterior = inicioMesBogota(new Date(Date.parse(inicioActual) - 1));

  const [actual, anterior, gastoMesUsd] = await Promise.all([
    conteosMes(db, inicioActual, null),
    conteosMes(db, inicioAnterior, inicioActual),
    crearRepositorioSupabase(db).gastoUsdDesde(inicioActual),
  ]);
  return calcularKpis({ actual, anterior, gastoMesUsd });
}
