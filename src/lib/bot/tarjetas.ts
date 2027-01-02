/**
 * Contrato de lo que el bot manda además de texto: las tarjetas y los eventos del flujo NDJSON.
 *
 * Lo comparten el servidor, que arma cada tarjeta con datos reales (el modelo solo elige cuál), y el cliente,
 * que valida lo que recibe antes de pintarlo o guardarlo.
 *
 * Este archivo va también en el paquete del navegador: lógica pura, solo `zod`. No se importa aquí nada de
 * servidor (Supabase, `next/*`, `server-only`, ni el resto de `@/lib/bot/*`).
 *
 * Se lee con tolerancia: los campos que no se conocen se descartan y la tarjeta que no cumple se omite, sin
 * tirar el mensaje entero. Así una pestaña vieja y un servidor nuevo (o al revés) se siguen entendiendo.
 */
import { z } from 'zod';

/** Tipo MIME del flujo de eventos. El cliente lo pide en `Accept`; sin él, la ruta responde texto plano. */
export const TIPO_NDJSON = 'application/x-ndjson';

/** Tope de tarjetas en un mensaje: la pantalla de la tablet es pequeña. */
export const MAX_TARJETAS_POR_MENSAJE = 3;

const texto = (max: number) => z.string().trim().min(1).max(max);

/** Solo `https:`. La URL acaba en un `href` y en el `src` de un marco. */
export function esUrlHttps(valor: string): boolean {
  try {
    return new URL(valor).protocol === 'https:';
  } catch {
    return false;
  }
}
const urlHttps = z.string().max(500).refine(esUrlHttps);

/** Un proyecto de la vitrina. Título y descripción salen de `src/data/bot-vitrina.ts` y la demo de `getProjects()`. */
export const tarjetaProyectoSchema = z.object({
  tipo: z.literal('proyecto'),
  /** Id de la vitrina. */
  id: texto(60),
  titulo: texto(40),
  descripcion: texto(140),
  demo: urlHttps,
  /**
   * `true` solo si el servidor comprobó que la demo admite marco (`src/lib/bot/marco.ts`): entonces hay visor.
   * `false` o ausente (historial viejo): la acción principal es abrirla en una pestaña nueva.
   */
  marco: z.boolean().optional(),
});
export type TarjetaProyecto = z.infer<typeof tarjetaProyectoSchema>;

/** Una cotización. Los textos son los mismos que devuelve `cotizar`, sin reformular. */
export const tarjetaCotizacionSchema = z.object({
  tipo: z.literal('cotizacion'),
  /** Clave del servicio. */
  servicio: texto(60),
  nombre: texto(120),
  /** Precio ya formateado por el servidor, con su «desde» y su sufijo si los lleva. */
  precio: texto(80),
  /** «único», «mensual» o «por hora». */
  pago: texto(40),
  /** Solo en precios «desde»: el tope de la banda, ya formateado. */
  hasta: texto(40).nullable(),
  plazo: texto(200).nullable(),
  incluye: z.array(texto(300)).max(20),
  noIncluye: z.array(texto(300)).max(20),
  dominio: texto(400).nullable(),
  muestra: texto(300).nullable(),
});
export type TarjetaCotizacion = z.infer<typeof tarjetaCotizacionSchema>;

export const tarjetaSchema = z.discriminatedUnion('tipo', [tarjetaProyectoSchema, tarjetaCotizacionSchema]);
export type Tarjeta = z.infer<typeof tarjetaSchema>;

/** Identidad de una tarjeta dentro de un mensaje: no se repite el mismo proyecto ni la misma cotización. */
export const claveDeTarjeta = (t: Tarjeta): string => (t.tipo === 'proyecto' ? `proyecto:${t.id}` : `cotizacion:${t.servicio}`);

/**
 * Lee tarjetas de un origen no fiable (red, base de datos, almacenamiento del navegador). Cada elemento se
 * valida por separado: el inválido y el repetido se omiten, y se corta en el tope. Nunca lanza.
 */
export function leerTarjetas(valor: unknown): Tarjeta[] {
  if (!Array.isArray(valor)) return [];
  const vistas = new Set<string>();
  const tarjetas: Tarjeta[] = [];
  for (const elemento of valor) {
    if (tarjetas.length >= MAX_TARJETAS_POR_MENSAJE) break;
    const r = tarjetaSchema.safeParse(elemento);
    if (!r.success) continue;
    const clave = claveDeTarjeta(r.data);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    tarjetas.push(r.data);
  }
  return tarjetas;
}

/** Lo que el servidor está haciendo mientras el visitante espera. La interfaz traduce la clave. */
export const CLAVES_ESTADO = ['pensando', 'cotizando', 'proyectos', 'guardando', 'avisando', 'escribiendo'] as const;
export type ClaveEstado = (typeof CLAVES_ESTADO)[number];

/**
 * Una línea del flujo NDJSON (un objeto JSON por línea, terminada en `\n`):
 * - `estado`: qué hace el servidor ahora mismo; llega antes que el texto.
 * - `texto`: un trozo de la respuesta, ya revisada. Se concatenan en orden.
 * - `reiniciar`: lo recibido como `texto` en este turno se retira; lo que sigue lo reemplaza. Llega cuando el texto
 *   transmitido mientras el modelo escribía no es el principio del definitivo (herramienta, cifra rechazada, fallo).
 * - `tarjetas`: las tarjetas del mensaje; una sola vez, después del texto.
 * - `fin`: cierre del turno. `respaldo` si no respondió el modelo.
 */
export type EventoBot =
  | { t: 'estado'; clave: ClaveEstado }
  | { t: 'texto'; v: string }
  | { t: 'reiniciar' }
  | { t: 'tarjetas'; v: Tarjeta[] }
  | { t: 'fin'; estado: 'ok' | 'respaldo' };

const eventoCrudoSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('estado'), clave: z.enum(CLAVES_ESTADO) }),
  z.object({ t: z.literal('texto'), v: z.string().min(1).max(8000) }),
  z.object({ t: z.literal('reiniciar') }),
  z.object({ t: z.literal('tarjetas'), v: z.array(z.unknown()).max(50) }),
  z.object({ t: z.literal('fin'), estado: z.enum(['ok', 'respaldo']) }),
]);

/** Serializa un evento como una línea NDJSON. */
export const lineaNdjson = (evento: EventoBot): string => `${JSON.stringify(evento)}\n`;

/**
 * Interpreta una línea del flujo. `null` si está vacía, no es JSON, no es un evento conocido o es un evento
 * `tarjetas` sin ninguna tarjeta válida: el cliente la ignora y sigue leyendo.
 */
export function leerLineaNdjson(linea: string): EventoBot | null {
  const limpia = linea.trim();
  if (!limpia) return null;
  let crudo: unknown;
  try {
    crudo = JSON.parse(limpia);
  } catch {
    return null;
  }
  const r = eventoCrudoSchema.safeParse(crudo);
  if (!r.success) return null;
  if (r.data.t !== 'tarjetas') return r.data;
  const tarjetas = leerTarjetas(r.data.v);
  return tarjetas.length > 0 ? { t: 'tarjetas', v: tarjetas } : null;
}
