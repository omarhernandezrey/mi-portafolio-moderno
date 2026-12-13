import { z } from "zod";

const serverSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  TELEGRAM_BOT_TOKEN: z.string().min(1),
  TELEGRAM_CHAT_ID: z.string().min(1),
  TELEGRAM_BOT_USERNAME: z.string().optional(),
  /**
   * Secret que Telegram reenvía en `x-telegram-bot-api-secret-token`.
   * Opcional en el schema (el portafolio público funciona sin bot), pero sin
   * ella el webhook entrante queda deshabilitado y los comandos no responden,
   * así que `validate()` lo avisa aparte en vez de dejarlo pasar en silencio.
   */
  TELEGRAM_WEBHOOK_SECRET: z.string().min(1).optional(),
  ADMIN_ALLOWED_EMAILS: z.string().optional(),
  CRON_SECRET: z.string().min(10),
  /**
   * Secreto SOLO para `/api/cron/uptime-record`, pensado para dárselo a un
   * disparador externo (cron-job.org y similares) sin entregarle el
   * `CRON_SECRET` general.
   *
   * Importa porque ese general abre ONCE rutas, y entre ellas
   * `cron/database-cleanup` (borra filas), `newsletter/send` y
   * `cron/email-followup` (mandan correo a los suscriptores). Un servicio
   * gratuito de terceros no debería poder hacer nada de eso: con este
   * secreto, lo único que puede provocar es que se escriba una comprobación
   * de salud, que es inocuo.
   *
   * Opcional a propósito: sin definir, la ruta sigue aceptando el
   * `CRON_SECRET` general y nada se rompe.
   */
  UPTIME_CRON_SECRET: z.string().min(10).optional(),
  /** Solo lectura pública (`public_repo` o, si hay repos privados que contar, `repo`). Lo usa únicamente el cron de T-13. */
  GITHUB_TOKEN: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  NOTION_API_KEY: z.string().optional(),
  NOTION_DATABASE_ID: z.string().optional(),
  DEV_TO_API_KEY: z.string().optional(),
  HASHNODE_TOKEN: z.string().optional(),
  HASHNODE_PUBLICATION_ID: z.string().optional(),
  /** `true` habilita la página interna /robot-lab (banco de pruebas del robot 3D). Vacío = 404. */
  ROBOT_LAB_ENABLED: z.string().optional(),
  /** JSON con los últimos precios de negociación del bot (solo servidor). Vacía = el bot no rebaja. Lo valida src/lib/bot/negociacion.ts. */
  BOT_ULTIMOS_PRECIOS: z.string().optional(),
  /** Clave de la API de Claude para el bot de ventas (solo servidor; sin ella el bot responde con el respaldo). */
  ANTHROPIC_API_KEY: z.string().optional(),
  /** `true` enciende el bot de ventas. Cualquier otro valor lo deja apagado (respaldo). */
  BOT_VENTAS_ENABLED: z.string().optional(),
  /** Secreto del HMAC con que se guarda la huella de la IP (`ip_hash`). Sin él, en producción el bot responde con el respaldo. */
  BOT_IP_HASH_SECRET: z.string().optional(),
});

export const serverEnv = {
  get SUPABASE_URL() { return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ""; },
  get SUPABASE_ANON_KEY() { return process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""; },
  get SUPABASE_SERVICE_ROLE_KEY() { return process.env.SUPABASE_SERVICE_ROLE_KEY || ""; },
  get TELEGRAM_BOT_TOKEN() { return process.env.TELEGRAM_BOT_TOKEN || ""; },
  get TELEGRAM_CHAT_ID() { return process.env.TELEGRAM_CHAT_ID || ""; },
  get TELEGRAM_BOT_USERNAME() { return process.env.TELEGRAM_BOT_USERNAME || ""; },
  get TELEGRAM_WEBHOOK_SECRET() { return process.env.TELEGRAM_WEBHOOK_SECRET || ""; },
  /** Lista opcional separada por comas. Si está vacía, cualquier usuario con rol en user_roles puede entrar. */
  get ADMIN_ALLOWED_EMAILS() { return process.env.ADMIN_ALLOWED_EMAILS || ""; },
  get CRON_SECRET() { return process.env.CRON_SECRET || ""; },
  get UPTIME_CRON_SECRET() { return process.env.UPTIME_CRON_SECRET || ""; },
  get GITHUB_TOKEN() { return process.env.GITHUB_TOKEN || ""; },
  get NEWSLETTER_UNSUBSCRIBE_SECRET() { return process.env.NEWSLETTER_UNSUBSCRIBE_SECRET || ""; },
  get RESEND_API_KEY() { return process.env.RESEND_API_KEY || ""; },
  get NOTION_API_KEY() { return process.env.NOTION_API_KEY || ""; },
  get NOTION_DATABASE_ID() { return process.env.NOTION_DATABASE_ID || ""; },

  // Auto-submit keys
  get DEV_TO_API_KEY() { return process.env.DEV_TO_API_KEY || ""; },
  get HASHNODE_TOKEN() { return process.env.HASHNODE_TOKEN || ""; },
  get HASHNODE_PUBLICATION_ID() { return process.env.HASHNODE_PUBLICATION_ID || ""; },

  // Banco de pruebas del robot 3D (solo servidor)
  get ROBOT_LAB_ENABLED() { return process.env.ROBOT_LAB_ENABLED || ""; },

  // Bot de ventas: últimos precios de negociación (solo servidor)
  get BOT_ULTIMOS_PRECIOS() { return process.env.BOT_ULTIMOS_PRECIOS || ""; },
  get ANTHROPIC_API_KEY() { return process.env.ANTHROPIC_API_KEY || ""; },
  get BOT_VENTAS_ENABLED() { return process.env.BOT_VENTAS_ENABLED === "true"; },
  get BOT_IP_HASH_SECRET() { return process.env.BOT_IP_HASH_SECRET || ""; },
  /** Vista previa de Vercel (VERCEL_ENV lo pone Vercel; no existe en local). */
  get IS_VERCEL_PREVIEW() { return process.env.VERCEL_ENV === "preview"; },

  // SEO verification keys
  get INDEXNOW_API_KEY() { return process.env.INDEXNOW_API_KEY || ""; },

  // Función para validar solo cuando sea necesario
  validate() {
    if (typeof window !== "undefined") return;
    const result = serverSchema.safeParse(process.env);
    if (!result.success) {
      console.error("❌ Faltan variables de entorno en el servidor:", result.error.format());
    }
    // Opcional en el schema, pero su ausencia apaga una función completa:
    // sin ella el webhook de Telegram rechaza todos los updates.
    if (!process.env.TELEGRAM_WEBHOOK_SECRET) {
      console.error(
        "❌ TELEGRAM_WEBHOOK_SECRET sin configurar: el webhook de Telegram queda deshabilitado y los comandos (/leads, /conv, /reply, /auto, /help) no responderán."
      );
    }
  }
};

export const clientEnv = {
  get IS_DEV() { return process.env.NODE_ENV !== "production"; },
  get NEXT_PUBLIC_SUPABASE_URL() { return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || ""; },
  get NEXT_PUBLIC_SUPABASE_ANON_KEY() { return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ""; },
  get NEXT_PUBLIC_CALCOM_INTERVIEW_URL() { return process.env.NEXT_PUBLIC_CALCOM_INTERVIEW_URL || ""; },
  get NEXT_PUBLIC_CALCOM_CONSULT_URL() { return process.env.NEXT_PUBLIC_CALCOM_CONSULT_URL || ""; },
  get NEXT_PUBLIC_WHATSAPP_NUMBER() { return process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || ""; },
  get NEXT_PUBLIC_SITE_URL() { return process.env.NEXT_PUBLIC_SITE_URL || ""; },
  
  // URLs de Pago
  get NEXT_PUBLIC_PAYMENT_PAYPAL_URL() { return process.env.NEXT_PUBLIC_PAYMENT_PAYPAL_URL || ""; },
  get NEXT_PUBLIC_PAYMENT_WOMPI_URL() { return process.env.NEXT_PUBLIC_PAYMENT_WOMPI_URL || ""; },
  get NEXT_PUBLIC_PAYMENT_NEQUI_QR() { return process.env.NEXT_PUBLIC_PAYMENT_NEQUI_QR || ""; },

  // SEO verification (Google Search Console & Bing Webmaster)
  get NEXT_PUBLIC_GSC_VERIFICATION() { return process.env.NEXT_PUBLIC_GSC_VERIFICATION || ""; },
  get NEXT_PUBLIC_BING_VERIFICATION() { return process.env.NEXT_PUBLIC_BING_VERIFICATION || ""; },
};
