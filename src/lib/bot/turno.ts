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
 *  - El estado del negocio (`mensajeDeEstado`, en `mensajeEstado.ts`) va en un
 *    mensaje `role:'system'` corto justo después
 *    del último mensaje del usuario (la API no lo acepta en otra posición);
 *    nunca en el bloque `system` cacheado.
 */
import type { AvisarOmar } from '@/lib/bot/avisos';
import { revisarCifras } from '@/lib/bot/cifras';
import {
  HERRAMIENTAS,
  crearEstadoTurno,
  ejecutarHerramienta,
  type ContextoHerramientas,
} from '@/lib/bot/herramientas';
import { construirSystem } from '@/lib/bot/instrucciones';
import { mensajeDeEstado, proyectosNombrados, tieneContacto } from '@/lib/bot/mensajeEstado';
import {
  PERFIL_BOT,
  USO_CERO,
  parametrosDePerfil,
  sumarUso,
  type BloqueTexto,
  type BloqueToolResult,
  type BloqueToolUse,
  type ClienteModelo,
  type MensajeModelo,
  type PerfilModelo,
  type UsoAcumulado,
} from '@/lib/bot/modelo';
import type { ConversacionBot, RepositorioBot } from '@/lib/bot/repositorio';
import { TEXTO_CIFRA_BLOQUEADA, TEXTO_RESPALDO } from '@/lib/bot/respaldo';
import type { UltimosPrecios } from '@/lib/bot/negociacion';
import type { ClaveEstado, Tarjeta } from '@/lib/bot/tarjetas';
import { ajustarTextoFinal } from '@/lib/bot/textoFinal';
import { crearCronometro, medirLlamada, type Cronometro } from '@/lib/bot/tiempos';
import type { Project } from '@/lib/projectsData';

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
  /** Proyectos publicados: de ahí sale la demo de las tarjetas de `mostrar_proyectos`. */
  proyectos: () => Promise<Project[]>;
  /** El cliente pidió el flujo NDJSON: solo entonces las cotizaciones llevan tarjeta. */
  conTarjetas?: boolean;
  /** Avisa qué hace el servidor mientras el visitante espera. Nunca puede tumbar el turno. */
  alEstado?: (clave: ClaveEstado) => void;
  ahora: () => Date;
  /** Plazo de todo el turno. Por defecto 15 s. */
  plazoMs?: number;
  /** Modelo, razonamiento y tope de salida. Por defecto `PERFIL_BOT` (el de producción). */
  perfil?: PerfilModelo;
  /** Cronómetro del turno (base, modelo, herramientas). Sin él se mide igual y no se registra. */
  cronometro?: Cronometro;
  /**
   * Lectura ya lanzada de `avisoAutorizacionMostrado` (el manejador la pide mientras guarda el mensaje del
   * visitante). Sin ella el turno la lee junto al historial. Si rechaza, el turno cae en respaldo como antes.
   */
  avisoMostrado?: Promise<boolean>;
}

/** `plazo`: venció `PLAZO_TURNO_MS`. `sin_texto`: la respuesta final no trajo texto (p. ej. el razonamiento consumió `max_tokens`). */
export type MotivoRespaldo = 'api' | 'plazo' | 'sin_texto' | 'refusal' | 'vueltas' | 'cifra';

export interface ResultadoTurno {
  texto: string;
  estado: 'ok' | 'respaldo';
  motivo?: MotivoRespaldo;
  /** Tarjetas del mensaje: las del turno si terminó `ok`; `[]` siempre que cae en respaldo. */
  tarjetas: Tarjeta[];
  /** Uso sumado de todas las llamadas del turno. */
  uso: UsoAcumulado;
  /** `model` de la última respuesta recibida en el turno; si no llegó ninguna, el id del perfil. */
  modelo: string;
}

class FalloDelTurno extends Error {
  constructor(readonly motivo: MotivoRespaldo) {
    super(motivo);
  }
}

function esTexto(b: { type: string }): b is BloqueTexto {
  return b.type === 'text';
}
function esToolUse(b: { type: string }): b is BloqueToolUse {
  return b.type === 'tool_use';
}

/** Qué estado se anuncia antes de ejecutar cada herramienta. */
const ESTADO_DE_HERRAMIENTA: Readonly<Record<string, ClaveEstado>> = {
  cotizar: 'cotizando',
  aplicar_concesion: 'cotizando',
  mostrar_proyectos: 'proyectos',
  pedir_datos: 'guardando',
  guardar_contacto: 'guardando',
  escalar_a_omar: 'avisando',
};

const MARCA_INTERNA = String.raw`(?:<?\/?antml:[\w-]+>?|<\/?answer>)`;
const MARCA_Y_RELLENO = new RegExp(`${MARCA_INTERNA}\\[?[ \\t]*`, 'gu');
/** Solo al principio: una marca con corchete a mitad de texto no autoriza a quitar el `]` final de la respuesta. */
const MARCA_ABRE_CORCHETE = new RegExp(`^\\s*${MARCA_INTERNA}\\[`, 'u');
const ALGUNA_MARCA = new RegExp(MARCA_INTERNA, 'u');

/** ¿El texto trae alguna marca interna? Usa la expresión del saneador: el arnés cuenta lo mismo que aquí se quita. */
export function tieneMarcaInterna(texto: string): boolean {
  return ALGUNA_MARCA.test(texto);
}

/**
 * Quita las marcas internas del modelo, sueltas o con forma de etiqueta, y los espacios que las siguen; el
 * `trim` final se lleva el salto de línea cuando la marca abría el texto. Medido en el piloto: 2 de 51 turnos,
 * los dos con esfuerzo `low`, empezaron con la línea `antml:answer`, que le habría llegado tal cual al visitante.
 * Otra variante medida después (1 de 16 turnos): la marca seguida de la respuesta entera entre corchetes; se
 * quita el corchete pegado a la marca y, si la respuesta termina en `]`, también ese cierre.
 */
export function quitarMarcasInternas(texto: string): string {
  const limpio = texto.replace(MARCA_Y_RELLENO, '').trim();
  return MARCA_ABRE_CORCHETE.test(texto) && limpio.endsWith(']') ? limpio.slice(0, -1).trimEnd() : limpio;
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
  const perfil = dep.perfil ?? PERFIL_BOT;
  let modelo: string = perfil.id;
  const crono = dep.cronometro ?? crearCronometro();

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
    proyectos: dep.proyectos,
    conTarjetas: dep.conTarjetas ?? false,
  };

  /** `alEstado` es de cortesía: si lanza, el turno sigue. */
  const anunciar = (clave: ClaveEstado): void => {
    try {
      dep.alEstado?.(clave);
    } catch {
      /* el aviso de estado no puede tumbar el turno */
    }
  };

  /** Llama al modelo hasta tener un texto final. Lanza `FalloDelTurno` si no se puede. */
  async function hastaTextoFinal(mensajes: MensajeModelo[]): Promise<string> {
    for (let vuelta = 0; vuelta <= MAX_VUELTAS_HERRAMIENTAS; vuelta++) {
      if (llamadasAlModelo >= MAX_LLAMADAS_MODELO) throw new FalloDelTurno('vueltas');
      llamadasAlModelo++;
      if (vuelta > 0) anunciar('escribiendo');
      const r = await medirLlamada(crono, () =>
        dep.cliente.messages.create(
          {
            ...parametrosDePerfil(perfil),
            system: construirSystem(),
            tools: [...HERRAMIENTAS],
            messages: mensajes,
            tool_choice: { type: 'auto' },
          },
          { signal: control.signal },
        ),
      );
      uso = sumarUso(uso, r.usage);
      // La API siempre lo envía; si faltara, el coste se calcula con el modelo del perfil en vez de romper el turno.
      if (typeof r.model === 'string' && r.model) modelo = r.model;

      if (r.stop_reason === 'refusal') throw new FalloDelTurno('refusal');

      const usos = r.content.filter(esToolUse);
      if (r.stop_reason === 'tool_use' && usos.length > 0) {
        if (vuelta === MAX_VUELTAS_HERRAMIENTAS) throw new FalloDelTurno('vueltas');
        const resultados: BloqueToolResult[] = [];
        for (const u of usos) {
          const clave = ESTADO_DE_HERRAMIENTA[u.name.trim().toLowerCase()];
          if (clave) anunciar(clave);
          const res = await crono.medir('herramientas', () => ejecutarHerramienta(u.name, u.input, ctx));
          cifrasDelTurno.push(...res.cifras);
          resultados.push({
            type: 'tool_result',
            tool_use_id: u.id,
            content: res.contenido,
            ...(res.esError ? { is_error: true } : {}),
          });
        }
        mensajes.push({ role: 'assistant', content: r.content });
        mensajes.push({ role: 'user', content: resultados });
        continue;
      }

      let texto = quitarMarcasInternas(
        r.content
          .filter(esTexto)
          .map((b) => b.text)
          .join(''),
      );
      // Cortado por el límite de salida: solo se dice lo que terminó en una oración completa.
      if (r.stop_reason === 'max_tokens') texto = recortarAUltimaOracion(texto);
      if (!texto) throw new FalloDelTurno('sin_texto');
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
    tarjetas: [],
    motivo,
    uso,
    modelo,
  });

  try {
    // El historial se lee después de guardar el mensaje del visitante: tiene que incluirlo.
    const [historial, avisoMostrado] = await crono.medir('base', () =>
      Promise.all([
        dep.repo.historial(conv.id, MAX_MENSAJES_HISTORIAL),
        dep.avisoMostrado ?? dep.repo.avisoAutorizacionMostrado(conv.id),
      ]),
    );
    const mensajes: MensajeModelo[] = historial.map((m) => ({ role: m.role, content: m.content }));
    const marcaEstado = mensajeDeEstado(conv, avisoMostrado, proyectosNombrados(historial));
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
        contactoGuardado: tieneContacto(conv),
        regaloDelTurno: estado.regaloEnEsteTurno ? (conv.giftDescription ?? null) : null,
      }),
      estado: 'ok',
      tarjetas: [...estado.tarjetas],
      uso,
      modelo,
    };
  } catch (error) {
    if (error instanceof FalloDelTurno) return respaldo(error.motivo);
    // Error de red, del SDK, plazo vencido o de una herramienta: se registra solo el nombre.
    console.error(`[bot] turno con respaldo: ${error instanceof Error ? error.name : 'error'}`);
    return respaldo(control.signal.aborted ? 'plazo' : 'api');
  } finally {
    clearTimeout(temporizador);
  }
}
