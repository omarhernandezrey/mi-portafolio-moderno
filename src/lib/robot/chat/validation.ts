import { z } from 'zod';
import type { MensajeChat, MensajeTransporte } from './types';

export const MAX_CARACTERES_MENSAJE = 1000;
/** Máximo de mensajes que se envían al transporte como contexto. */
export const MAX_MENSAJES_TRANSPORTE = 20;

// Caracteres de control salvo salto de línea (\n) y tabulador (\t), de ancho cero y
// bidireccionales. Se conserva U+200D (ZWJ): une emojis compuestos.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Normaliza saltos de línea, quita caracteres de control/bidireccionales y recorta. */
export function sanitizarTexto(texto: string): string {
  return texto.replace(/\r\n?/g, '\n').replace(CONTROL, '').trim();
}

export const textoUsuarioSchema = z
  .string()
  .transform(sanitizarTexto)
  .pipe(z.string().min(1, 'vacio').max(MAX_CARACTERES_MENSAJE, 'largo'));

export type ResultadoTexto = { ok: true; texto: string } | { ok: false; motivo: 'vacio' | 'largo' | 'invalido' };

export function validarTextoUsuario(entrada: unknown): ResultadoTexto {
  const r = textoUsuarioSchema.safeParse(entrada);
  if (r.success) return { ok: true, texto: r.data };
  const msg = r.error.issues[0]?.message;
  return { ok: false, motivo: msg === 'vacio' ? 'vacio' : msg === 'largo' ? 'largo' : 'invalido' };
}

/** Últimos mensajes completos (estado ok), como máximo 20, listos para el transporte. */
export function historialParaTransporte(mensajes: readonly MensajeChat[]): MensajeTransporte[] {
  return mensajes
    .filter((m) => m.estado === 'ok' && m.texto.length > 0)
    .slice(-MAX_MENSAJES_TRANSPORTE)
    .map(({ rol, texto }) => ({ rol, texto }));
}
