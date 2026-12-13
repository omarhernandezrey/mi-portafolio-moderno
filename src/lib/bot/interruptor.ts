/**
 * Lectura compartida del interruptor del bot, con la caché corta de
 * `conCacheCorta`. La usa el chat público (dependencias.ts) y la invalida la
 * API del admin al guardar, para que en la misma instancia el cambio se note
 * al instante.
 */
import { conCacheCorta, leerInterruptor } from '@/lib/bot/ajustes';
import { supabaseServer } from '@/lib/supabaseServer';

export const interruptorCacheado = conCacheCorta(() => leerInterruptor(supabaseServer));
