/**
 * Avisos del panel `/admin` (campana y contadores del menú): composición pura.
 *
 * Sin red, sin base y sin `window`: el servidor lo usa para armar la respuesta
 * de `/api/admin/notifications` y el navegador para comparar dos respuestas
 * seguidas y pintar contadores. Quién ve qué se decide fuera, al leer
 * (`avisosPanelLectura.ts`); aquí solo se compone lo que ya llegó filtrado.
 */
import { etiquetaOrigenLead } from '@/lib/admin/origenLead';

export const MAX_AVISOS_PANEL = 8;

export type TipoAviso = 'bot_contacto' | 'bot_escalado' | 'bot_sin_leer' | 'lead_nuevo';

const TIPOS_AVISO: readonly TipoAviso[] = ['bot_contacto', 'bot_escalado', 'bot_sin_leer', 'lead_nuevo'];

export interface AvisoPanel {
  /** `bot:<id>:<bot_status>` o `lead:<id>`. Cambia si la conversación cambia de estado: es un aviso distinto. */
  clave: string;
  tipo: TipoAviso;
  titulo: string;
  detalle: string;
  /** ISO. Conversación: última actividad. Lead: creación. */
  fecha: string | null;
  /** Siempre una ruta interna del panel: `/admin/bot/<id>` o `/admin/leads/<id>`. */
  href: string;
}

export interface AvisosPanel {
  /** Cifra de la campana: conversaciones sin leer (si el rol las ve) + leads `new` que no son del robot. */
  total: number;
  /** Contador de «Bot de ventas». `null` = el rol no ve el robot. */
  conversacionesSinLeer: number | null;
  /** Contador de «Leads»: leads `new` que ese rol ve en /admin/leads?status=new. */
  leadsNuevos: number;
  /** Más recientes primero, como mucho `MAX_AVISOS_PANEL`. */
  avisos: AvisoPanel[];
  /** `total > avisos.length`. */
  hayMas: boolean;
}

export interface ConversacionSinLeer {
  id: string;
  botStatus: string;
  visitorName: string | null;
  ultimaActividad: string | null;
}

export interface LeadNuevo {
  id: string;
  name: string | null;
  source: string | null;
  createdAt: string | null;
}

export interface DatosAvisos {
  /** `null` = el rol no ve el robot. */
  bot: { sinLeer: number; recientes: readonly ConversacionSinLeer[] } | null;
  leads: {
    /** Leads `new` que no son del robot: suman a la campana. */
    nuevosOtrasFuentes: number;
    /** Leads `new` visibles para el rol: contador del menú. */
    nuevosVisibles: number;
    /** Leads `new` que no son del robot, los más recientes. */
    recientes: readonly LeadNuevo[];
  };
}

export interface ContadorDeMenu {
  cuenta: number;
  etiqueta: string;
}

/** Conteo saneado: entero, nunca negativo ni `NaN`. */
const conteo = (v: number): number => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** `Date.parse` o `null` si no hay fecha o no se entiende. */
function marca(fecha: string | null): number | null {
  if (fecha === null) return null;
  const ms = Date.parse(fecha);
  return Number.isFinite(ms) ? ms : null;
}

const nombreOr = (nombre: string | null, vacio: string): string => nombre?.trim() || vacio;

function avisoDeConversacion(c: ConversacionSinLeer): AvisoPanel {
  const [tipo, titulo]: [TipoAviso, string] =
    c.botStatus === 'with_contact'
      ? ['bot_contacto', 'Dejó sus datos']
      : c.botStatus === 'escalated'
        ? ['bot_escalado', 'Pide hablar con usted']
        : ['bot_sin_leer', 'Conversación sin leer'];
  return {
    clave: `bot:${c.id}:${c.botStatus}`,
    tipo,
    titulo,
    detalle: nombreOr(c.visitorName, 'Sin nombre'),
    fecha: c.ultimaActividad,
    href: `/admin/bot/${c.id}`,
  };
}

function avisoDeLead(l: LeadNuevo): AvisoPanel {
  return {
    clave: `lead:${l.id}`,
    tipo: 'lead_nuevo',
    titulo: 'Lead nuevo',
    detalle: `${nombreOr(l.name, 'Sin identificar')} · ${etiquetaOrigenLead(l.source)}`,
    fecha: l.createdAt,
    href: `/admin/leads/${l.id}`,
  };
}

/** Más reciente primero; sin fecha (o ilegible) al final; empate estable por clave. */
function masReciente(a: AvisoPanel, b: AvisoPanel): number {
  const ta = marca(a.fecha);
  const tb = marca(b.fecha);
  if (ta !== tb) {
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  }
  return a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0;
}

export function componerAvisosPanel(datos: DatosAvisos, tope: number = MAX_AVISOS_PANEL): AvisosPanel {
  const limite = Number.isInteger(tope) && tope >= 1 ? tope : MAX_AVISOS_PANEL;
  const sinLeer = datos.bot === null ? null : conteo(datos.bot.sinLeer);
  const total = (sinLeer ?? 0) + conteo(datos.leads.nuevosOtrasFuentes);

  const avisos = [
    ...(datos.bot?.recientes ?? []).map(avisoDeConversacion),
    ...datos.leads.recientes.map(avisoDeLead),
  ]
    .sort(masReciente)
    .slice(0, limite);

  return {
    total,
    conversacionesSinLeer: sinLeer,
    leadsNuevos: conteo(datos.leads.nuevosVisibles),
    avisos,
    hayMas: total > avisos.length,
  };
}

/**
 * Qué avisos merecen una notificación emergente al comparar dos consultas seguidas.
 *
 * La primera carga nunca anuncia: lo pendiente ya estaba ahí. Si la lista
 * previa venía recortada (`hayMas`), un aviso viejo puede «subir» a la vista
 * porque se leyó uno más nuevo; eso no es una novedad, así que solo cuenta lo
 * estrictamente posterior al más reciente que ya se conocía. Sin fecha, no hay
 * forma de saber que es posterior: no se anuncia.
 */
export function avisosNuevos(previo: AvisosPanel | null, actual: AvisosPanel): AvisoPanel[] {
  if (previo === null) return [];
  const conocidas = new Set(previo.avisos.map((a) => a.clave));
  const candidatos = actual.avisos.filter((a) => !conocidas.has(a.clave));
  if (!previo.hayMas) return candidatos;

  const marcas = previo.avisos.map((a) => marca(a.fecha)).filter((m): m is number => m !== null);
  if (marcas.length === 0) return [];
  const ultimaConocida = Math.max(...marcas);
  return candidatos.filter((a) => {
    const m = marca(a.fecha);
    return m !== null && m > ultimaConocida;
  });
}

export function textoAvisoEmergente(nuevos: readonly AvisoPanel[]): string | null {
  if (nuevos.length === 0) return null;
  if (nuevos.length === 1) return `${nuevos[0].titulo}: ${nuevos[0].detalle}`;
  return `${nuevos.length} avisos nuevos`;
}

/** Contadores del menú por `href`; sin entrada cuando la cuenta es 0 o el rol no ve esa sección. */
export function contadoresDeMenu(avisos: AvisosPanel | null): Readonly<Record<string, ContadorDeMenu>> {
  const salida: Record<string, ContadorDeMenu> = {};
  if (avisos === null) return salida;
  const conversaciones = avisos.conversacionesSinLeer;
  if (conversaciones !== null && conversaciones > 0) {
    salida['/admin/bot'] = {
      cuenta: conversaciones,
      etiqueta: conversaciones === 1 ? '1 conversación sin leer' : `${conversaciones} conversaciones sin leer`,
    };
  }
  if (avisos.leadsNuevos > 0) {
    salida['/admin/leads'] = {
      cuenta: avisos.leadsNuevos,
      etiqueta: avisos.leadsNuevos === 1 ? '1 lead nuevo' : `${avisos.leadsNuevos} leads nuevos`,
    };
  }
  return salida;
}

export function etiquetaCampana(avisos: AvisosPanel | null): string {
  const total = avisos?.total ?? 0;
  if (total === 0) return 'Avisos';
  return total === 1 ? 'Avisos: 1 pendiente' : `Avisos: ${total} pendientes`;
}

const esConteo = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function esAvisoPanel(v: unknown): v is AvisoPanel {
  if (!esObjeto(v)) return false;
  return (
    typeof v.clave === 'string' &&
    typeof v.titulo === 'string' &&
    typeof v.detalle === 'string' &&
    typeof v.tipo === 'string' &&
    (TIPOS_AVISO as readonly string[]).includes(v.tipo) &&
    (v.fecha === null || typeof v.fecha === 'string') &&
    // La respuesta acaba en enlaces del panel: nunca se pinta un destino externo ni un esquema distinto.
    typeof v.href === 'string' &&
    v.href.startsWith('/admin/')
  );
}

/** Guarda estructural a mano (sin Zod: el módulo viaja al navegador y la forma es pequeña). */
export function esAvisosPanel(valor: unknown): valor is AvisosPanel {
  if (!esObjeto(valor)) return false;
  return (
    esConteo(valor.total) &&
    esConteo(valor.leadsNuevos) &&
    (valor.conversacionesSinLeer === null || esConteo(valor.conversacionesSinLeer)) &&
    typeof valor.hayMas === 'boolean' &&
    Array.isArray(valor.avisos) &&
    valor.avisos.every(esAvisoPanel)
  );
}
