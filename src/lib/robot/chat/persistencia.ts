import { z } from 'zod';
import type { MensajeChat } from './types';

export const CLAVE_STORAGE = 'robot-chat:v1';
export const MAX_MENSAJES_GUARDADOS = 50;
/** Tope de caracteres por mensaje al validar lo leído (defensa ante datos manipulados). */
const MAX_TEXTO_GUARDADO = 20_000;

export type AlmacenChat = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const mensajeSchema = z.object({
  id: z.string().min(1).max(100),
  rol: z.enum(['usuario', 'asistente']),
  texto: z.string().min(1).max(MAX_TEXTO_GUARDADO),
  estado: z.enum(['ok', 'cancelado', 'error']),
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

/** Lee y valida el historial. Datos ausentes, corruptos o inválidos: `[]` (y se descartan). */
export function cargarHistorial(almacen: AlmacenChat | null = almacenSesion()): MensajeChat[] {
  if (!almacen) return [];
  try {
    const crudo = almacen.getItem(CLAVE_STORAGE);
    if (crudo === null) return [];
    const r = historialSchema.safeParse(JSON.parse(crudo));
    if (r.success) return r.data;
    almacen.removeItem(CLAVE_STORAGE);
  } catch {
    try {
      almacen.removeItem(CLAVE_STORAGE);
    } catch {
      /* nada más que hacer */
    }
  }
  return [];
}

/** Guarda como máximo los últimos 50 mensajes completos. Nunca lanza. */
export function guardarHistorial(mensajes: readonly MensajeChat[], almacen: AlmacenChat | null = almacenSesion()): void {
  if (!almacen) return;
  try {
    const validos = mensajes.filter((m) => m.estado === 'ok' && m.texto.length > 0).slice(-MAX_MENSAJES_GUARDADOS);
    if (validos.length === 0) almacen.removeItem(CLAVE_STORAGE);
    else almacen.setItem(CLAVE_STORAGE, JSON.stringify(validos));
  } catch {
    /* cuota llena o storage bloqueado: el chat sigue funcionando sin persistir */
  }
}

export function borrarHistorial(almacen: AlmacenChat | null = almacenSesion()): void {
  try {
    almacen?.removeItem(CLAVE_STORAGE);
  } catch {
    /* ignorado */
  }
}
