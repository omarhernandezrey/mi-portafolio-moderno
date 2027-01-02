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
import { quitarMarcasInternas } from '@/lib/bot/marcas';
import { ajustarTextoFinal } from '@/lib/bot/textoFinal';
import { crearCronometro, medirLlamada, type Cronometro } from '@/lib/bot/tiempos';
import { suplantacionEnConversacion } from '@/lib/bot/suplantacion';
import { crearTransmisor } from '@/lib/bot/transmision';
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
  /** ¿La demo admite marco? Sin ella, las tarjetas de proyecto salen sin visor. */
  marcoPermitido?: (url: string) => Promise<boolean>;
  /** El cliente pidió el flujo NDJSON: solo entonces las cotizaciones llevan tarjeta. */
  conTarjetas?: boolean;
  /** Avisa qué hace el servidor mientras el visitante espera. Nunca puede tumbar el turno. */
  alEstado?: (clave: ClaveEstado) => void;
  /**
   * Con él el turno transmite: recibe el texto visible completo cada vez que cambia mientras el modelo escribe
   * (solo oraciones ya revisadas; ver `transmision.ts`). `''` retira lo mostrado: el texto venía antes de una
   * herramienta o tenía una cifra rechazada. Lo último recibido es siempre el principio del texto final, salvo
   * respaldo. Nunca puede tumbar el turno.
   */
  alAvance?: (textoVisible: string) => void;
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

export { quitarMarcasInternas, tieneMarcaInterna } from '@/lib/bot/marcas';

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
    marcoPermitido: dep.marcoPermitido,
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

  /** Lo que el visitante tiene en pantalla de este turno. */
  let visibleActual = '';
  /** Tras una cifra rechazada no se vuelve a transmitir en el turno: la regeneración llega entera. */
  let transmisionCerrada = false;
  const avanzar = (textoVisible: string): void => {
    if (textoVisible === visibleActual) return;
    visibleActual = textoVisible;
    try {
      dep.alAvance?.(textoVisible);
    } catch {
      /* la transmisión es de cortesía: el texto final llega igual */
    }
  };

  /**
   * Opciones de una llamada. Transmite si hay a quién y si el texto final va a empezar por lo transmitido: no tras
   * una cifra rechazada ni con un regalo concedido en el turno (su frase puede ir delante del texto).
   */
  function opcionesDeLlamada(): { signal: AbortSignal; alTexto?: (trozo: string) => void; primerTrozo: () => number | null } {
    const desde = crono.ahora();
    let primerTrozo: number | null = null;
    const base = { signal: control.signal, primerTrozo: () => primerTrozo };
    if (!dep.alAvance || transmisionCerrada || estado.regaloEnEsteTurno) return base;
    const transmisor = crearTransmisor({ idioma: conv.idioma, extras: cifrasPermitidasAhora, alAvance: avanzar });
    return {
      ...base,
      alTexto: (trozo) => {
        primerTrozo ??= crono.ahora() - desde;
        transmisor.alTexto(trozo);
      },
    };
  }

  /** Llama al modelo hasta tener un texto final. Lanza `FalloDelTurno` si no se puede. */
  async function hastaTextoFinal(mensajes: MensajeModelo[]): Promise<string> {
    for (let vuelta = 0; vuelta <= MAX_VUELTAS_HERRAMIENTAS; vuelta++) {
      if (llamadasAlModelo >= MAX_LLAMADAS_MODELO) throw new FalloDelTurno('vueltas');
      llamadasAlModelo++;
      if (vuelta > 0) anunciar('escribiendo');
      const { primerTrozo, ...opciones } = opcionesDeLlamada();
      const r = await medirLlamada(
        crono,
        () =>
          dep.cliente.messages.create(
            {
              ...parametrosDePerfil(perfil),
              system: construirSystem(),
              tools: [...HERRAMIENTAS],
              messages: mensajes,
              tool_choice: { type: 'auto' },
            },
            opciones,
          ),
        primerTrozo,
      );
      uso = sumarUso(uso, r.usage);
      // La API siempre lo envía; si faltara, el coste se calcula con el modelo del perfil en vez de romper el turno.
      if (typeof r.model === 'string' && r.model) modelo = r.model;

      if (r.stop_reason === 'refusal') throw new FalloDelTurno('refusal');

      const usos = r.content.filter(esToolUse);
      if (r.stop_reason === 'tool_use' && usos.length > 0) {
        // El texto previo a una herramienta no es la respuesta (se descarta): se retira antes de anunciar nada.
        avanzar('');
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
    // Mensajes del visitante en orden; el último es el de este turno. Si intenta suplantar o cambiar reglas, no hay concesiones.
    estado.suplantacionEnEsteTurno = suplantacionEnConversacion(historial.filter((m) => m.role === 'user').map((m) => m.content));
    const mensajes: MensajeModelo[] = historial.map((m) => ({ role: m.role, content: m.content }));
    const marcaEstado = mensajeDeEstado(conv, avisoMostrado, proyectosNombrados(historial));
    // La API solo acepta un `system` a mitad de conversación justo después de un mensaje `user`
    // (400 en cualquier otra posición): el estado va al final, tras el mensaje recién recibido.
    mensajes.push(marcaEstado);

    let texto = await hastaTextoFinal(mensajes);
    let revision = revisarCifras(texto, { idioma: conv.idioma, extras: cifrasPermitidasAhora() });

    if (!revision.ok) {
      // Una sola regeneración. El borrador rechazado no vuelve a entrar al contexto, ni queda en pantalla.
      transmisionCerrada = true;
      avanzar('');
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
