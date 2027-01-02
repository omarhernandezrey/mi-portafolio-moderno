import { z } from 'zod';
import { leerTarjetas } from '@/lib/bot/tarjetas';
import type { MensajeChat } from './types';

/** v2 añade `tarjetas` a los mensajes. La v1 se migra al leer y se borra. */
export const CLAVE_STORAGE = 'robot-chat:v2';
export const CLAVE_STORAGE_V1 = 'robot-chat:v1';
export const MAX_MENSAJES_GUARDADOS = 50;
/**
 * El servidor cerró la conversación por cupo (429 definitivo). Se recuerda junto al historial para que, al
 * recargar, el mensaje del visitante no quede solo: vuelve con el aviso de límite y su salida a WhatsApp.
 */
export const CLAVE_LIMITE = 'robot-chat:limite';
const VALOR_LIMITE = '1';
/** Tope de caracteres por mensaje al validar lo leído (defensa ante datos manipulados). */
const MAX_TEXTO_GUARDADO = 20_000;

export type AlmacenChat = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// Las tarjetas se leen con tolerancia (`leerTarjetas`): una inválida se descarta sin perder el mensaje, y sin
// ninguna válida el campo no existe.
const mensajeSchema = z
  .object({
    id: z.string().min(1).max(100),
    rol: z.enum(['usuario', 'asistente']),
    texto: z.string().min(1).max(MAX_TEXTO_GUARDADO),
    estado: z.enum(['ok', 'cancelado', 'error']),
    tarjetas: z.unknown().optional(),
  })
  .transform(({ tarjetas, ...base }): MensajeChat => {
    const validas = leerTarjetas(tarjetas);
    return validas.length > 0 ? { ...base, tarjetas: validas } : base;
  });
const historialSchema = z.array(mensajeSchema).max(MAX_MENSAJES_GUARDADOS);

/** `sessionStorage` si existe y es accesible; si no (SSR, bloqueado, lanza), `null`. */
export function almacenSesion(): AlmacenChat | null {
  try {
    return typeof window !== 'undefined' && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function quitar(almacen: AlmacenChat, clave: string): void {
  try {
    almacen.removeItem(clave);
  } catch {
    /* nada más que hacer */
  }
}

/**
 * Lee y valida el historial. Datos ausentes, corruptos o inválidos: `[]` (y se descartan).
 * Si no hay v2 y hay un v1 válido, se migra: se escribe como v2 y se borra el v1.
 */
export function cargarHistorial(almacen: AlmacenChat | null = almacenSesion()): MensajeChat[] {
  if (!almacen) return [];
  try {
    const crudo = almacen.getItem(CLAVE_STORAGE);
    if (crudo !== null) {
      const r = historialSchema.safeParse(JSON.parse(crudo));
      if (r.success) return r.data;
      quitar(almacen, CLAVE_STORAGE);
      return [];
    }
    const crudoV1 = almacen.getItem(CLAVE_STORAGE_V1);
    if (crudoV1 === null) return [];
    let mensajes: MensajeChat[] = [];
    try {
      const r = historialSchema.safeParse(JSON.parse(crudoV1));
      if (r.success) mensajes = r.data;
    } catch {
      /* v1 roto: se borra abajo */
    }
    if (mensajes.length > 0) {
      try {
        almacen.setItem(CLAVE_STORAGE, JSON.stringify(mensajes));
      } catch {
        /* cuota llena: se usan los mensajes y se intenta de nuevo al guardar */
      }
    }
    quitar(almacen, CLAVE_STORAGE_V1);
    return mensajes;
  } catch {
    quitar(almacen, CLAVE_STORAGE);
    return [];
  }
}

/** Guarda como máximo los últimos 50 mensajes completos. Nunca lanza. */
export function guardarHistorial(mensajes: readonly MensajeChat[], almacen: AlmacenChat | null = almacenSesion()): void {
  if (!almacen) return;
  try {
    const validos = mensajes
      .filter((m) => m.estado === 'ok' && m.texto.length > 0)
      .slice(-MAX_MENSAJES_GUARDADOS)
      // `tarjetas` solo cuando hay.
      .map(({ tarjetas, ...resto }): MensajeChat => (tarjetas && tarjetas.length > 0 ? { ...resto, tarjetas } : resto));
    if (validos.length === 0) almacen.removeItem(CLAVE_STORAGE);
    else almacen.setItem(CLAVE_STORAGE, JSON.stringify(validos));
  } catch {
    /* cuota llena o storage bloqueado: el chat sigue funcionando sin persistir */
  }
}

export function borrarHistorial(almacen: AlmacenChat | null = almacenSesion()): void {
  try {
    almacen?.removeItem(CLAVE_STORAGE);
    almacen?.removeItem(CLAVE_STORAGE_V1);
    almacen?.removeItem(CLAVE_LIMITE);
  } catch {
    /* ignorado */
  }
}

/** ¿La conversación guardada terminó en el límite? Solo el valor exacto cuenta. Nunca lanza. */
export function cargarLimite(almacen: AlmacenChat | null = almacenSesion()): boolean {
  if (!almacen) return false;
  try {
    return almacen.getItem(CLAVE_LIMITE) === VALOR_LIMITE;
  } catch {
    return false;
  }
}

/** Marca o desmarca el límite. Nunca lanza. */
export function guardarLimite(activo: boolean, almacen: AlmacenChat | null = almacenSesion()): void {
  if (!almacen) return;
  try {
    if (activo) almacen.setItem(CLAVE_LIMITE, VALOR_LIMITE);
    else almacen.removeItem(CLAVE_LIMITE);
  } catch {
    /* storage bloqueado: tras recargar se verá el mensaje sin el aviso, como antes */
  }
}
