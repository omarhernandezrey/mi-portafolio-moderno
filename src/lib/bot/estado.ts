/**
 * Valores que la base de datos acepta para el bot de ventas.
 *
 * Son las mismas listas que los CHECK de
 * `supabase/migrations/20261212_bot_ventas.sql`;
 * `__tests__/unit/bot-db-esquema.test.ts` falla si se separan.
 */

/** Tablas del bot. Ninguna es legible ni escribible con la clave anónima. */
export const TABLAS_BOT = ['conversations', 'messages', 'leads'] as const;
export type TablaBot = (typeof TABLAS_BOT)[number];

/** `conversations.bot_status`: abierta, con datos de contacto, escalada a Omar, cerrada. */
export const ESTADOS_CONVERSACION = ['open', 'with_contact', 'escalated', 'closed'] as const;
export type EstadoConversacion = (typeof ESTADOS_CONVERSACION)[number];

/** `conversations.temperature`: fría, tibia, caliente. */
export const TEMPERATURAS = ['cold', 'warm', 'hot'] as const;
export type Temperatura = (typeof TEMPERATURAS)[number];

/** `conversations.device`. */
export const DISPOSITIVOS = ['mobile', 'desktop'] as const;
export type Dispositivo = (typeof DISPOSITIVOS)[number];

/**
 * `leads.source`. `chatbot` es el chat retirado en T-25 (sus leads se
 * conservan); el bot de ventas usa `sales_bot` para no mezclarse con ellos.
 */
export const FUENTES_LEAD = ['contact_form', 'budget_calculator', 'chatbot', 'manual', 'sales_bot'] as const;
export type FuenteLead = (typeof FUENTES_LEAD)[number];

export const FUENTE_LEAD_BOT = 'sales_bot' as const satisfies FuenteLead;

/** `conversations.variant` de las conversaciones del bot de ventas (las viejas: A–D o null). */
export const VARIANTE_BOT = 'sales_bot';
