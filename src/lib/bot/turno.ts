/**
 * Un turno del bot: llama al modelo, ejecuta las herramientas que pida (máx.
 * 3 vueltas), revisa las cifras del texto final y, si hace falta, regenera
 * UNA vez. Cualquier fallo del modelo termina en el texto de respaldo.
 *
 * Reglas:
 *  - Solo se revisa y se emite el texto final (`end_turn`); el que viene antes
 *    de un `tool_use` se descarta.
 *  - El borrador rechazado no se guarda ni se emite.
 *  - El texto final pasa por `ajustarTextoFinal`: aviso oficial único y regalo visible.
 *  - El costo suma TODAS las llamadas del turno, incluso si acaba en respaldo.
 *  - El estado del negocio va en un mensaje `role:'system'` corto justo después
 *    del último mensaje del usuario (la API no lo acepta en otra posición);
 *    nunca en el bloque `system` cacheado.
 */
import { NOMBRE_SERVICIO } from '@/data/bot-ventas';
import type { ServicioConPrecio } from '@/data/precios';
import type { AvisarOmar } from '@/lib/bot/avisos';
import { revisarCifras } from '@/lib/bot/cifras';
import {
  HERRAMIENTAS,
  crearEstadoTurno,
  ejecutarHerramienta,
  type ContextoHerramientas,
} from '@/lib/bot/herramientas';
import { construirSystem } from '@/lib/bot/instrucciones';
import {
  MAX_TOKENS_SALIDA,
  MODELO_BOT,
  USO_CERO,
  sumarUso,
  type BloqueTexto,
  type BloqueToolResult,
  type BloqueToolUse,
  type ClienteModelo,
  type MensajeModelo,
  type UsoAcumulado,
} from '@/lib/bot/modelo';
import type { ConversacionBot, RepositorioBot } from '@/lib/bot/repositorio';
import { TEXTO_CIFRA_BLOQUEADA, TEXTO_RESPALDO } from '@/lib/bot/respaldo';
import type { UltimosPrecios } from '@/lib/bot/negociacion';
import { ajustarTextoFinal } from '@/lib/bot/textoFinal';

export const MAX_VUELTAS_HERRAMIENTAS = 3;
export const MAX_MENSAJES_HISTORIAL = 20;
export const PLAZO_TURNO_MS = 15_000;

export const NOTA_CORRECCION =
  'La respuesta anterior incluía una cifra no permitida. Escriba de nuevo la respuesta usando solo cifras ' +
  'que hayan devuelto las herramientas, sin porcentajes y sin repetir cifras del visitante.';

export interface DependenciasTurno {
  repo: RepositorioBot;
  cliente: ClienteModelo;
  avisarOmar: AvisarOmar;
  ultimosPrecios: () => UltimosPrecios | null;
  ahora: () => Date;
  /** Plazo de todo el turno. Por defecto 15 s. */
  plazoMs?: number;
}

export type MotivoRespaldo = 'api' | 'refusal' | 'vueltas' | 'cifra';

export interface ResultadoTurno {
  texto: string;
  estado: 'ok' | 'respaldo';
  motivo?: MotivoRespaldo;
  /** Uso sumado de todas las llamadas del turno. */
  uso: UsoAcumulado;
}

class FalloDelTurno extends Error {
  constructor(readonly motivo: MotivoRespaldo) {
    super(motivo);
  }
}

const sino = (v: unknown): string => (v ? 'sí' : 'no');

function mensajeDeEstado(conv: ConversacionBot, avisoMostrado: boolean): MensajeModelo {
  const cotizado = conv.quotedService
    ? (NOMBRE_SERVICIO[conv.quotedService as ServicioConPrecio] ?? conv.quotedService)
    : 'nada todavía';
  const lineas = [
    'Estado de esta conversación (solo para usted; no lo repita al visitante):',
    `- Idioma: ${conv.idioma}`,
    `- Cotizado: ${cotizado}`,
    `- Regalo ya dado: ${sino(conv.giftGivenAt)}`,
    `- Última oferta ya dada: ${sino(conv.discountGivenAt)}`,
    `- Aviso de autorización ya mostrado: ${sino(avisoMostrado)}`,
    `- Contacto ya guardado: ${sino(conv.visitorPhone || conv.visitorEmail)}`,
  ];
  return { role: 'system', content: lineas.join('\n') };
}

function esTexto(b: { type: string }): b is BloqueTexto {
  return b.type === 'text';
}
function esToolUse(b: { type: string }): b is BloqueToolUse {
  return b.type === 'tool_use';
}

/** Tope GLOBAL de llamadas al modelo en un turno, regeneración incluida. */
export const MAX_LLAMADAS_MODELO = 5;

/** Recorta un texto cortado por `max_tokens` al último final de oración; '' si no hay ninguno. */
export function recortarAUltimaOracion(texto: string): string {
  const m = /^[\s\S]*[.!?…](?=\s|$|["»”)\]])/u.exec(texto);
  return m ? m[0].trim() : '';
}

export async function ejecutarTurno(dep: DependenciasTurno, conv: ConversacionBot): Promise<ResultadoTurno> {
  let uso: UsoAcumulado = { ...USO_CERO };
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), dep.plazoMs ?? PLAZO_TURNO_MS);
  const estado = crearEstadoTurno();
  const cifrasDelTurno: number[] = [];
  let llamadasAlModelo = 0;

  /** El aviso a Omar nunca bloquea el turno: si falla se registra solo el nombre del error, sin datos personales. */
  const avisar: AvisarOmar = async (evento, datos) => {
    try {
      await dep.avisarOmar(evento, datos);
    } catch (error) {
      console.error(`[bot] aviso a Omar falló: ${error instanceof Error ? error.name : 'error'}`);
    }
  };

  const ctx: ContextoHerramientas = {
    repo: dep.repo,
    conv,
    avisarOmar: avisar,
    ultimosPrecios: dep.ultimosPrecios,
    ahora: dep.ahora,
    estado,
  };

  /** Llama al modelo hasta tener un texto final. Lanza `FalloDelTurno` si no se puede. */
  async function hastaTextoFinal(mensajes: MensajeModelo[]): Promise<string> {
    for (let vuelta = 0; vuelta <= MAX_VUELTAS_HERRAMIENTAS; vuelta++) {
      if (llamadasAlModelo >= MAX_LLAMADAS_MODELO) throw new FalloDelTurno('vueltas');
      llamadasAlModelo++;
      const r = await dep.cliente.messages.create(
        {
          model: MODELO_BOT,
          max_tokens: MAX_TOKENS_SALIDA,
          system: construirSystem(),
          tools: [...HERRAMIENTAS],
          messages: mensajes,
          thinking: { type: 'disabled' },
          tool_choice: { type: 'auto' },
        },
        { signal: control.signal },
      );
      uso = sumarUso(uso, r.usage);

      if (r.stop_reason === 'refusal') throw new FalloDelTurno('refusal');

      const usos = r.content.filter(esToolUse);
      if (r.stop_reason === 'tool_use' && usos.length > 0) {
        if (vuelta === MAX_VUELTAS_HERRAMIENTAS) throw new FalloDelTurno('vueltas');
        const resultados: BloqueToolResult[] = [];
        for (const u of usos) {
          const res = await ejecutarHerramienta(u.name, u.input, ctx);
          cifrasDelTurno.push(...res.cifras);
          resultados.push({
            type: 'tool_result',
            tool_use_id: u.id,
            content: res.contenido,
            ...(res.esError ? { is_error: true } : {}),
          });
        }
        mensajes.push({ role: 'assistant', content: r.content as Array<BloqueTexto | BloqueToolUse> });
        mensajes.push({ role: 'user', content: resultados });
        continue;
      }

      let texto = r.content
        .filter(esTexto)
        .map((b) => b.text)
        .join('')
        .trim();
      // Cortado por el límite de salida: solo se dice lo que terminó en una oración completa.
      if (r.stop_reason === 'max_tokens') texto = recortarAUltimaOracion(texto);
      if (!texto) throw new FalloDelTurno('api');
      return texto;
    }
    throw new FalloDelTurno('vueltas');
  }

  function cifrasPermitidasAhora(): number[] {
    return conv.discountGivenAt && conv.discountPriceCop
      ? [...cifrasDelTurno, conv.discountPriceCop]
      : cifrasDelTurno;
  }

  const respaldo = (motivo: MotivoRespaldo, texto = TEXTO_RESPALDO): ResultadoTurno => ({
    texto,
    estado: 'respaldo',
    motivo,
    uso,
  });

  try {
    const historial = await dep.repo.historial(conv.id, MAX_MENSAJES_HISTORIAL);
    const avisoMostrado = await dep.repo.avisoAutorizacionMostrado(conv.id);
    const mensajes: MensajeModelo[] = historial.map((m) => ({ role: m.role, content: m.content }));
    const marcaEstado = mensajeDeEstado(conv, avisoMostrado);
    // La API solo acepta un `system` a mitad de conversación justo después de un mensaje `user`
    // (400 en cualquier otra posición): el estado va al final, tras el mensaje recién recibido.
    mensajes.push(marcaEstado);

    let texto = await hastaTextoFinal(mensajes);
    let revision = revisarCifras(texto, { idioma: conv.idioma, extras: cifrasPermitidasAhora() });

    if (!revision.ok) {
      // Una sola regeneración. El borrador rechazado no vuelve a entrar al contexto.
      mensajes.push({ role: 'system', content: NOTA_CORRECCION });
      texto = await hastaTextoFinal(mensajes);
      revision = revisarCifras(texto, { idioma: conv.idioma, extras: cifrasPermitidasAhora() });
      if (!revision.ok) {
        await avisar('cifra_bloqueada', { conversacionId: conv.id });
        return respaldo('cifra', TEXTO_CIFRA_BLOQUEADA);
      }
    }

    return {
      texto: ajustarTextoFinal(texto, {
        idioma: conv.idioma,
        pidioDatos: estado.pidioDatos,
        regaloDelTurno: estado.regaloEnEsteTurno ? (conv.giftDescription ?? null) : null,
      }),
      estado: 'ok',
      uso,
    };
  } catch (error) {
    if (error instanceof FalloDelTurno) return respaldo(error.motivo);
    // Error de red, del SDK, plazo vencido o de una herramienta: se registra solo el nombre.
    console.error(`[bot] turno con respaldo: ${error instanceof Error ? error.name : 'error'}`);
    return respaldo('api');
  } finally {
    clearTimeout(temporizador);
  }
}
