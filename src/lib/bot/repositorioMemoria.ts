/**
 * Repositorio en memoria del bot de ventas. Lo usan las pruebas (nunca tocan
 * Supabase) y `scripts/bot-grabar.ts`. Respeta las mismas reglas que la base:
 * regalo y último precio condicionales, `session_id` único y un lead por
 * conversación (los de otras conversaciones con el mismo correo o celular solo se cuentan).
 */
import { AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN } from '@/data/bot-ventas';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { normalizarHistorial, notasConContactoRecurrente, servicioYPresupuestoDelLead, unirNotas } from '@/lib/bot/repositorio';
import type {
  CambiosConversacion,
  ConversacionBot,
  DatosLead,
  MensajeAGuardar,
  MensajeHistorial,
  NuevaConversacion,
  RepositorioBot,
  UsoAGuardar,
} from '@/lib/bot/repositorio';

export interface MensajeEnMemoria extends MensajeAGuardar {
  creadoEn: number;
}

export interface LeadEnMemoria extends DatosLead {
  id: string;
  creadoEn: number;
}

export interface ConversacionEnMemoria extends ConversacionBot {
  ipHash: string | null;
  startPage: string | null;
  referrer: string | null;
  device: string | null;
  creadaEn: number;
  summary?: string;
}

export interface RepositorioMemoria extends RepositorioBot {
  readonly conversaciones: ConversacionEnMemoria[];
  readonly mensajes: MensajeEnMemoria[];
  readonly leads: LeadEnMemoria[];
  /** Gasto que `gastoUsdDesde` devuelve además del de los mensajes guardados (para probar el tope). */
  gastoExtraUsd: number;
  /** Reloj de la «base»: las pruebas lo adelantan para probar el ritmo de 3 s. */
  reloj: () => number;
}

export function crearRepositorioMemoria(reloj: () => number = Date.now): RepositorioMemoria {
  const conversaciones: ConversacionEnMemoria[] = [];
  const mensajes: MensajeEnMemoria[] = [];
  const leads: LeadEnMemoria[] = [];
  let contador = 0;
  const nuevoId = (prefijo: string) => `${prefijo}-${++contador}`;

  const porId = (id: string): ConversacionEnMemoria => {
    const c = conversaciones.find((x) => x.id === id);
    if (!c) throw new Error('conversación inexistente');
    return c;
  };

  const repo: RepositorioMemoria = {
    conversaciones,
    mensajes,
    leads,
    gastoExtraUsd: 0,
    reloj,

    async buscarPorSession(sessionId) {
      return conversaciones.find((c) => c.sessionId === sessionId) ?? null;
    },

    async buscarPorId(conversacionId) {
      return conversaciones.find((c) => c.id === conversacionId) ?? null;
    },

    async crear(n: NuevaConversacion) {
      const existente = conversaciones.find((c) => c.sessionId === n.sessionId);
      if (existente) return { conversacion: existente, creada: false };
      const c: ConversacionEnMemoria = {
        id: nuevoId('conv'),
        sessionId: n.sessionId,
        variante: VARIANTE_BOT,
        idioma: n.idioma,
        botStatus: 'open',
        temperature: 'cold',
        quotedService: null,
        quotedPriceCop: null,
        businessType: null,
        giftGivenAt: null,
        giftDescription: null,
        discountGivenAt: null,
        discountPriceCop: null,
        consentAt: null,
        visitorName: null,
        visitorPhone: null,
        visitorEmail: null,
        tokensIn: 0,
        tokensOut: 0,
        costUsd: 0,
        ipHash: n.ipHash,
        startPage: n.startPage,
        referrer: n.referrer,
        device: n.device,
        creadaEn: reloj(),
        ...(n.esPrueba === true ? { esPrueba: true } : {}),
      };
      conversaciones.push(c);
      return { conversacion: c, creada: true };
    },

    async contarConversacionesDeIp(ipHash, desdeIso) {
      const desde = Date.parse(desdeIso);
      return conversaciones.filter((c) => c.ipHash === ipHash && c.creadaEn >= desde && c.esPrueba !== true).length;
    },

    async resumenMensajesUsuario(conversacionId) {
      const suyos = mensajes.filter((m) => m.conversacionId === conversacionId && m.role === 'user');
      const ultimo = suyos.at(-1)?.creadoEn;
      return { total: suyos.length, ultimoAt: ultimo === undefined ? null : new Date(ultimo).toISOString() };
    },

    async guardarMensaje(m) {
      mensajes.push({ ...m, creadoEn: reloj() });
    },

    async historial(conversacionId, limite): Promise<MensajeHistorial[]> {
      return normalizarHistorial(
        mensajes
          .filter((m) => m.conversacionId === conversacionId)
          .slice(-limite)
          .map((m) => ({ role: m.role, content: m.content })),
      );
    },

    async avisoAutorizacionMostrado(conversacionId) {
      return mensajes.some(
        (m) => m.conversacionId === conversacionId && m.role === 'assistant' && (m.content.includes(AVISO_AUTORIZACION) || m.content.includes(AVISO_AUTORIZACION_EN)),
      );
    },

    async actualizar(id, cambios: CambiosConversacion) {
      const c = porId(id);
      for (const [clave, valor] of Object.entries(cambios)) {
        if (valor !== undefined) (c as unknown as Record<string, unknown>)[clave] = valor;
      }
    },

    async sumarUso(id, _uso: UsoAGuardar) {
      const c = porId(id);
      const suyos = mensajes.filter((m) => m.conversacionId === id);
      c.tokensIn = suyos.reduce((t, m) => t + (m.tokensIn ?? 0), 0);
      c.tokensOut = suyos.reduce((t, m) => t + (m.tokensOut ?? 0), 0);
      c.costUsd = Number(suyos.reduce((t, m) => t + (m.costUsd ?? 0), 0).toFixed(6));
    },

    async guardarNegocio(id, negocio) {
      const c = porId(id);
      if (c.businessType !== null) return false;
      c.businessType = negocio;
      return true;
    },

    async concederRegalo(id, descripcion, ahoraIso) {
      const c = porId(id);
      if (c.giftGivenAt !== null) return false;
      c.giftGivenAt = ahoraIso;
      c.giftDescription = descripcion;
      return true;
    },

    async concederUltimoPrecio(id, precio, ahoraIso) {
      const c = porId(id);
      if (c.discountGivenAt !== null || c.giftGivenAt === null) return false;
      c.discountGivenAt = ahoraIso;
      c.discountPriceCop = precio;
      return true;
    },

    async guardarLead(d) {
      // Misma regla que en Supabase: un lead por conversación; los de otras conversaciones solo se cuentan.
      const propio = leads.find((l) => l.conversacionId === d.conversacionId);
      if (propio) {
        if (d.nombre) propio.nombre = d.nombre;
        if (d.correo) propio.correo = d.correo;
        if (d.telefono) propio.telefono = d.telefono;
        const vigente = servicioYPresupuestoDelLead(propio, d);
        if (vigente.servicio) propio.servicio = vigente.servicio;
        if (vigente.presupuesto) propio.presupuesto = vigente.presupuesto;
        propio.notas = unirNotas(propio.notas, d.notas);
        if (vigente.nota) propio.notas = unirNotas(propio.notas, vigente.nota);
        propio.consentAt ||= d.consentAt;
        return { id: propio.id, creado: false };
      }
      const correo = d.correo?.toLowerCase() ?? null;
      const previos = leads.filter(
        (l) => (correo && l.correo?.toLowerCase() === correo) || (d.telefono && l.telefono === d.telefono),
      );
      const masReciente = previos.length ? Math.max(...previos.map((l) => l.creadoEn)) : null;
      const lead: LeadEnMemoria = {
        ...d,
        notas: notasConContactoRecurrente(d.notas, previos.length, false, masReciente),
        id: nuevoId('lead'),
        creadoEn: reloj(),
      };
      leads.push(lead);
      return { id: lead.id, creado: true };
    },

    async gastoUsdDesde(desdeIso) {
      const desde = Date.parse(desdeIso);
      const guardado = mensajes
        .filter((m) => m.role === 'assistant' && m.creadoEn >= desde)
        .reduce((suma, m) => suma + (m.costUsd ?? 0), 0);
      return Number((guardado + repo.gastoExtraUsd).toFixed(6));
    },
  };
  return repo;
}
