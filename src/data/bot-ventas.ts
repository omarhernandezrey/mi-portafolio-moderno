/**
 * Datos del bot de ventas del portafolio (fase 2 de 7 de la especificación
 * de diciembre de 2026). Solo español: el inglés tendrá su propia
 * especificación.
 *
 * Reglas de este archivo:
 *   - Ninguna cifra se escribe aquí. Todo precio sale de `precios.ts`
 *     (`PRECIOS_COP`, `EXTRAS_COP`, `COSTO_DOMINIO_ANUAL_COP`); la prueba
 *     `__tests__/unit/bot-ventas-datos.test.ts` lee este archivo y falla si
 *     aparece una cifra escrita a mano.
 *   - Los últimos precios de negociación NO viven aquí: el repositorio es
 *     público. Están en la variable de entorno del servidor
 *     `BOT_ULTIMOS_PRECIOS`, que lee `src/lib/bot/negociacion.ts`.
 *   - Las ofertas por tipo de negocio son la tabla de cotización, sin la
 *     lista de negocios de la búsqueda ni sus conteos.
 *
 * Decisiones confirmadas por Omar el 2026-12-12 (9.3 de la especificación).
 */
import {
  COSTO_DOMINIO_ANUAL_COP,
  EXTRAS_COP,
  PRECIOS_COP,
  formatoCop,
  type ServicioConPrecio,
} from '@/data/precios';
import { VITRINA } from '@/data/bot-vitrina';
import { projectsData } from '@/lib/projectsData';

/* ------------------------------------------------------------------ */
/* Precios en texto                                                    */
/* ------------------------------------------------------------------ */

export type ModoPrecio = 'fijo' | 'desde';

const MENSUALES: ReadonlySet<ServicioConPrecio> = new Set([
  'mantenimiento',
  'mantenimientoTienda',
  'retainer',
]);

/**
 * Precio de lista de un servicio tal como lo dice el bot. «desde» para los
 * servicios cuya cifra exacta confirma Omar; «al mes» y «la hora» donde toca.
 */
export function precioOferta(servicio: ServicioConPrecio, modo: ModoPrecio): string {
  const base = formatoCop(PRECIOS_COP[servicio].min);
  const sufijo = MENSUALES.has(servicio) ? ' al mes' : servicio === 'consultoriaHora' ? ' la hora' : '';
  return modo === 'desde' ? `desde ${base}${sufijo}` : `${base}${sufijo}`;
}

/** Cómo se paga cada servicio: una vez, cada mes o por hora de trabajo. */
export function tipoDePago(servicio: ServicioConPrecio): 'único' | 'mensual' | 'por hora' {
  if (MENSUALES.has(servicio)) return 'mensual';
  return servicio === 'consultoriaHora' ? 'por hora' : 'único';
}

/** Nombre sencillo de cada servicio, como lo dice el bot («página», no «landing»). */
export const NOMBRE_SERVICIO: Readonly<Record<ServicioConPrecio, string>> = {
  landing: 'Página de una vista',
  landingPremium: 'Página premium',
  corporativo: 'Sitio de varias secciones o varias sedes',
  ecommerce: 'Tienda con carrito y pagos',
  ecommerceMedida: 'Tienda a la medida',
  webAppMvp: 'Aplicación web',
  mvpStartup: 'MVP para startup',
  dashboard: 'Panel de datos',
  pwa: 'Aplicación web progresiva',
  automatizacion: 'Automatización: recordatorios, reservas y avisos',
  integracionApis: 'Integración con pagos, facturación o inventario',
  seoTecnico: 'SEO técnico y local',
  performance: 'Optimización de velocidad',
  auditoriaTecnica: 'Auditoría técnica',
  consultoriaHora: 'Asesoría o cambios por hora',
  mantenimiento: 'Mantenimiento mensual',
  mantenimientoTienda: 'Mantenimiento de tienda',
  retainer: 'Acompañamiento mensual',
};

/**
 * El mismo nombre, en inglés, para la tarjeta de cotización y el texto de `cotizar` cuando se cobra en dólares.
 * Traducción fiel de `NOMBRE_SERVICIO`: no añade ni quita nada.
 */
export const NOMBRE_SERVICIO_EN: Readonly<Record<ServicioConPrecio, string>> = {
  landing: 'One-page website',
  landingPremium: 'Premium website',
  corporativo: 'Multi-section or multi-location website',
  ecommerce: 'Online store with cart and payments',
  ecommerceMedida: 'Custom online store',
  webAppMvp: 'Web application',
  mvpStartup: 'Startup MVP',
  dashboard: 'Data dashboard',
  pwa: 'Progressive web app',
  automatizacion: 'Automation: reminders, bookings and notifications',
  integracionApis: 'Integration with payments, invoicing or inventory',
  seoTecnico: 'Technical and local SEO',
  performance: 'Speed optimization',
  auditoriaTecnica: 'Technical audit',
  consultoriaHora: 'Consulting or changes by the hour',
  mantenimiento: 'Monthly maintenance',
  mantenimientoTienda: 'Store maintenance',
  retainer: 'Monthly support',
};

/* ------------------------------------------------------------------ */
/* Qué incluye cada producto                                           */
/* ------------------------------------------------------------------ */

export interface Inclusion {
  readonly producto: ServicioConPrecio;
  readonly nombre: string;
  readonly precio: string;
  readonly pago: 'único' | 'mensual';
  readonly incluye: readonly string[];
  readonly noIncluye: readonly string[];
  readonly plazo: string;
  /**
   * Posiciones de `incluye` que se dicen en el mensaje de precio (las demás van en la tarjeta). Valen igual para
   * el español y el inglés.
   */
  readonly destacadas: readonly number[];
  /**
   * Lo mismo en inglés, para cuando se cotiza en dólares. Las posiciones coinciden con las de español. No nombra
   * Wompi: es la pasarela de Colombia y solo aplica al cobrar en pesos.
   */
  readonly en: {
    readonly incluye: readonly string[];
    readonly noIncluye: readonly string[];
    readonly plazo: string;
  };
}

const NO_INCLUYE_PAGINA = ['Dominio', 'Fotos profesionales', 'Logo', 'Redacción larga'] as const;
const DESDE_MATERIAL = 'desde que llegan las fotos y los textos';
const FROM_MATERIAL = 'from when the photos and texts arrive';
const NO_INCLUYE_PAGINA_EN = ['Domain', 'Professional photos', 'Logo', 'Long-form copywriting'] as const;

function inclusion(
  producto: ServicioConPrecio,
  datos: Omit<Inclusion, 'producto' | 'nombre' | 'precio'>,
): Inclusion {
  return { producto, nombre: NOMBRE_SERVICIO[producto], precio: precioOferta(producto, 'fijo'), ...datos };
}

export const INCLUSIONES: readonly Inclusion[] = [
  inclusion('landing', {
    pago: 'único',
    incluye: [
      'Una vista con hasta 5 secciones',
      'Botón de WhatsApp',
      'Mapa y horarios',
      'Reseñas de sus clientes',
      'Se ve bien en el celular',
      'Certificado de seguridad',
      '2 rondas de ajustes',
    ],
    noIncluye: NO_INCLUYE_PAGINA,
    plazo: `3 días hábiles ${DESDE_MATERIAL}`,
    destacadas: [0, 1, 5],
    en: {
      incluye: [
        'One page with up to 5 sections',
        'WhatsApp button',
        'Map and opening hours',
        'Reviews from your customers',
        'Looks good on mobile',
        'Security certificate',
        '2 rounds of revisions',
      ],
      noIncluye: NO_INCLUYE_PAGINA_EN,
      plazo: `3 business days ${FROM_MATERIAL}`,
    },
  }),
  inclusion('landingPremium', {
    pago: 'único',
    incluye: [
      'Hasta 8 secciones',
      'Galería de trabajos o casos',
      'Perfiles del equipo',
      'Una sección por servicio o especialidad',
      '2 rondas de ajustes',
    ],
    noIncluye: NO_INCLUYE_PAGINA,
    plazo: `5 días hábiles ${DESDE_MATERIAL}`,
    destacadas: [0, 1, 2],
    en: {
      incluye: [
        'Up to 8 sections',
        'Gallery of work or case studies',
        'Team profiles',
        'One section per service or specialty',
        '2 rounds of revisions',
      ],
      noIncluye: NO_INCLUYE_PAGINA_EN,
      plazo: `5 business days ${FROM_MATERIAL}`,
    },
  }),
  inclusion('corporativo', {
    pago: 'único',
    incluye: [
      'Hasta 5 páginas: inicio, servicios, sedes, nosotros y contacto',
      'SEO básico',
      '2 rondas de ajustes',
    ],
    noIncluye: NO_INCLUYE_PAGINA,
    plazo: `8 días hábiles ${DESDE_MATERIAL}`,
    destacadas: [0, 1],
    en: {
      incluye: ['Up to 5 pages: home, services, locations, about us and contact', 'Basic SEO', '2 rounds of revisions'],
      noIncluye: NO_INCLUYE_PAGINA_EN,
      plazo: `8 business days ${FROM_MATERIAL}`,
    },
  }),
  inclusion('ecommerce', {
    pago: 'único',
    incluye: [
      'Carrito',
      'Pagos con Wompi',
      'Hasta 20 productos cargados',
      'Envíos',
      'Panel para que el dueño agregue productos',
    ],
    noIncluye: ['Dominio', 'Fotos de producto', 'Más de 20 productos'],
    plazo: `12 días hábiles ${DESDE_MATERIAL}`,
    destacadas: [0, 1, 2],
    en: {
      incluye: [
        'Shopping cart',
        'Online payment gateway',
        'Up to 20 products loaded',
        'Shipping',
        'Panel for the owner to add products',
      ],
      noIncluye: ['Domain', 'Product photos', 'More than 20 products'],
      plazo: `12 business days ${FROM_MATERIAL}`,
    },
  }),
  inclusion('mantenimiento', {
    pago: 'mensual',
    incluye: ['Cambios pequeños de texto y fotos', 'Copias de seguridad', 'Soporte por WhatsApp'],
    noIncluye: ['Dominio', 'Secciones o funciones nuevas'],
    plazo: 'Mensual, pago anticipado',
    destacadas: [0, 1, 2],
    en: {
      incluye: ['Small text and photo changes', 'Backups', 'WhatsApp support'],
      noIncluye: ['Domain', 'New sections or features'],
      plazo: 'Monthly, paid in advance',
    },
  }),
];

/* ------------------------------------------------------------------ */
/* Extras                                                              */
/* ------------------------------------------------------------------ */

export type ClaveExtra = keyof typeof EXTRAS_COP;

export interface Extra {
  readonly clave: ClaveExtra | 'hora';
  readonly descripcion: string;
  readonly precio: string;
}

export const EXTRAS: readonly Extra[] = [
  {
    clave: 'seccionAdicional',
    descripcion: 'Sección adicional en una página',
    precio: formatoCop(EXTRAS_COP.seccionAdicional),
  },
  {
    clave: 'productosAdicionales10',
    descripcion: 'Cada 10 productos adicionales en un catálogo o una tienda',
    precio: formatoCop(EXTRAS_COP.productosAdicionales10),
  },
  {
    clave: 'hora',
    descripcion: 'Cambios después de entregar, o incluidos en el mantenimiento',
    precio: precioOferta('consultoriaHora', 'fijo'),
  },
];

/* ------------------------------------------------------------------ */
/* Regalos de la negociación (paso 2 de la escalera)                   */
/* ------------------------------------------------------------------ */

/** Productos de pago único en los que el bot puede negociar solo. */
export const PRODUCTOS_NEGOCIABLES = ['landing', 'landingPremium', 'corporativo', 'ecommerce'] as const;
export type ProductoNegociable = (typeof PRODUCTOS_NEGOCIABLES)[number];

/**
 * Servicios que acompañan a un producto principal (se venden sobre una página o
 * tienda que ya existe). Cotizar uno no cambia el servicio principal de la
 * conversación. Todo lo que no está aquí es principal.
 */
export const SERVICIOS_COMPLEMENTARIOS: readonly ServicioConPrecio[] = [
  'seoTecnico',
  'performance',
  'auditoriaTecnica',
  'consultoriaHora',
  'mantenimiento',
  'mantenimientoTienda',
  'retainer',
];
export const esServicioComplementario = (s: string): boolean =>
  (SERVICIOS_COMPLEMENTARIOS as readonly string[]).includes(s);

export interface Regalo {
  readonly descripcion: string;
  readonly valor: number;
}

const MES_MANTENIMIENTO: Regalo = {
  descripcion: `Primer mes de mantenimiento, que vale ${formatoCop(PRECIOS_COP.mantenimiento.min)}`,
  valor: PRECIOS_COP.mantenimiento.min,
};
const SECCION_EXTRA: Regalo = {
  descripcion: `Una sección extra, que vale ${formatoCop(EXTRAS_COP.seccionAdicional)}`,
  valor: EXTRAS_COP.seccionAdicional,
};

/**
 * Un solo regalo por conversación, solo si el cliente insiste. En la tienda
 * son 10 productos, no el mantenimiento de tienda. Mensualidades, hora,
 * extras y servicios «desde» no llevan regalo ni rebaja: lo decide Omar.
 */
export const REGALOS: Readonly<Record<ProductoNegociable, readonly Regalo[]>> = {
  landing: [MES_MANTENIMIENTO, SECCION_EXTRA],
  landingPremium: [MES_MANTENIMIENTO, SECCION_EXTRA],
  corporativo: [MES_MANTENIMIENTO, SECCION_EXTRA],
  ecommerce: [
    {
      descripcion: `10 productos adicionales cargados, que valen ${formatoCop(EXTRAS_COP.productosAdicionales10)}`,
      valor: EXTRAS_COP.productosAdicionales10,
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Condiciones que el bot promete                                      */
/* ------------------------------------------------------------------ */

export const CONDICIONES = {
  idioma: 'es',
  presentacion: 'Asistente de Omar',
  pago: {
    anticipoPorcentaje: 50,
    momentoAnticipo: 'al aprobar la muestra',
    saldoPorcentaje: 50,
    momentoSaldo: 'al entregar',
    mantenimiento: 'mensual anticipado',
  },
  vigenciaCotizacionDias: 15,
  respuestaOmarDiasHabiles: 1,
  muestra: { gratis: true, horasMaximas: 1 },
  rondasDeAjustes: 2,
  dominio: {
    texto:
      `El dominio no está incluido: lo compra el cliente a su nombre, para que sea suyo. ` +
      `Vale entre ${formatoCop(COSTO_DOMINIO_ANUAL_COP.min)} y ${formatoCop(COSTO_DOMINIO_ANUAL_COP.max)} al año. ` +
      'Omar lo acompaña a comprarlo y lo conecta sin costo. Si todavía no quiere dominio, ' +
      'la página sale con una dirección gratuita y el dominio se pone cuando lo compre.',
  },
  /**
   * Omar maneja el hosting si el cliente paga mantenimiento, pero falta
   * confirmar un plan que permita uso comercial. Hasta entonces el bot no lo
   * promete: si preguntan, lo pasa a Omar.
   */
  hosting: { prometer: false },
  /** Temas legales y tributarios: el bot no responde, los pasa a Omar. */
  temasParaOmar: ['factura', 'IVA', 'contrato'],
} as const;

/** Primer mensaje del chat. Es fijo: no lo genera el modelo. */
export const PRIMER_MENSAJE =
  'Soy el asistente de Omar Hernández, ingeniero de software en Bogotá. ' +
  'Funciono con inteligencia artificial y Omar lee cada conversación. ' +
  'Cuénteme qué negocio tiene y le digo qué le sirve y cuánto vale.';

/** Aviso visible antes del primer mensaje, con enlace a la política. */
export const AVISO_DATOS = 'Esta conversación se guarda para poder atenderle.';
export const RUTA_POLITICA_PRIVACIDAD = '/privacidad';

/**
 * Autorización que el servidor anexa, tal cual, a cada mensaje en que el bot
 * pide los datos de contacto (9.7). Se guarda en el mensaje del asistente: esa
 * es la constancia de que se mostró antes de capturar el contacto. Lo rige la
 * ley colombiana de protección de datos; conviene que un abogado revise el texto.
 */
export const AVISO_AUTORIZACION =
  'Al enviarlos autoriza a Omar Hernández a contactarlo sobre esta cotización. ' +
  `Política de privacidad: ${RUTA_POLITICA_PRIVACIDAD}`;

/** Versión en inglés del mismo aviso, para conversaciones en `en`. Misma ruta; nada añadido. */
export const AVISO_AUTORIZACION_EN =
  'By sending them you authorize Omar Hernández to contact you about this quote. ' +
  `Privacy policy: ${RUTA_POLITICA_PRIVACIDAD}`;

/* ------------------------------------------------------------------ */
/* Qué cotizar según el negocio y lo que pida                          */
/* ------------------------------------------------------------------ */

export const TIPOS_DE_NEGOCIO = [
  'Talleres de motos',
  'Odontología',
  'Veterinarias',
  'Estudios de tatuajes',
  'Tiendas de ropa',
  'Floristerías',
  'Ópticas',
  'Fisioterapia',
  'Talleres mecánicos',
  'Ferreterías',
  'Lavanderías',
  'Salones de belleza y spa',
  'Restaurantes',
  'Cerrajerías',
  'Calzado',
  'Marroquinería',
] as const;

export type TipoDeNegocio = (typeof TIPOS_DE_NEGOCIO)[number] | 'Cualquier negocio';

export interface Cotizacion {
  readonly servicio: ServicioConPrecio;
  readonly modo: ModoPrecio;
}

export interface Oferta extends Cotizacion {
  readonly siPide: string;
  /** Extra que se suma si pasa de lo incluido (p. ej. más de 20 productos). */
  readonly extra?: ClaveExtra;
  readonly nota?: string;
  readonly ventaSiguiente: Cotizacion;
}

export interface OfertasNegocio {
  readonly tipos: readonly TipoDeNegocio[];
  /** La venta siguiente que se le anuncia a ese tipo de negocio. */
  readonly ventaSiguiente: Cotizacion;
  readonly ofertas: readonly Oferta[];
}

const fijo = (servicio: ServicioConPrecio): Cotizacion => ({ servicio, modo: 'fijo' });
const desde = (servicio: ServicioConPrecio): Cotizacion => ({ servicio, modo: 'desde' });
const oferta = (
  siPide: string,
  cotiza: Cotizacion,
  ventaSiguiente: Cotizacion,
  opciones: Pick<Oferta, 'extra' | 'nota'> = {},
): Oferta => ({ siPide, ...cotiza, ventaSiguiente, ...opciones });

const MAS_PRODUCTOS = { extra: 'productosAdicionales10' } as const;
const PAGINA = fijo('landing');
const PREMIUM = fijo('landingPremium');
const SEDES = fijo('corporativo');
const TIENDA = fijo('ecommerce');
const AUTOMATIZACION = desde('automatizacion');
const INTEGRACION = desde('integracionApis');
const SEO = desde('seoTecnico');
const MANTENIMIENTO = fijo('mantenimiento');
const MANTENIMIENTO_TIENDA = fijo('mantenimientoTienda');
const ACOMPANAMIENTO = fijo('retainer');

/**
 * Regla para elegir entre página y premium: hasta 5 secciones es página. Si
 * pide galería grande, perfiles del equipo o más de 5 secciones, es premium.
 */
export const OFERTAS_POR_NEGOCIO: readonly OfertasNegocio[] = [
  {
    tipos: ['Talleres de motos'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta('Página con servicios, marcas que atiende, horarios y cita por WhatsApp', PAGINA, MANTENIMIENTO),
      oferta('Una sección por servicio y galería de trabajos: pintura, personalización, accesorios', PREMIUM, SEO),
      oferta('Catálogo de repuestos, cascos y accesorios, hasta 20 productos', PAGINA, TIENDA, MAS_PRODUCTOS),
      oferta('Tienda de repuestos y accesorios con carrito y pagos', TIENDA, MANTENIMIENTO_TIENDA),
      oferta('Recordatorios de cambio de aceite y revisión', AUTOMATIZACION, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Talleres mecánicos'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta(
        'Página con servicios (frenos, suspensión, sincronización), horarios y cotización por WhatsApp',
        PAGINA,
        MANTENIMIENTO,
      ),
      oferta('Una sección por servicio, marcas que atiende y galería de trabajos', PREMIUM, SEO),
      oferta('Recordatorios de cambio de aceite y de revisión tecnomecánica', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Órdenes de trabajo e historial de cada vehículo', desde('webAppMvp'), ACOMPANAMIENTO),
    ],
  },
  {
    tipos: ['Odontología'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta('Página con tratamientos y agenda por WhatsApp', PAGINA, PREMIUM),
      oferta(
        'Página de un solo tratamiento (ortodoncia, diseño de sonrisa, odontopediatría, radiología) con valoración por WhatsApp',
        PAGINA,
        PREMIUM,
      ),
      oferta('Galería de casos, especialidades y perfiles de doctores', PREMIUM, SEO),
      oferta('Varias sedes', SEDES, MANTENIMIENTO),
      oferta('Recordatorios de cita', AUTOMATIZACION, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Veterinarias'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta('Página con servicios, horarios y cita por WhatsApp, o botón de urgencias', PAGINA, MANTENIMIENTO),
      oferta('Página de atención a domicilio, o de baño y peluquería con precios y reserva', PAGINA, AUTOMATIZACION),
      oferta('Una sección por especialidad y perfiles del equipo', PREMIUM, SEO),
      oferta('Catálogo de alimentos y medicamentos, hasta 20 productos', PAGINA, TIENDA, MAS_PRODUCTOS),
      oferta('Tienda con carrito y pagos', TIENDA, MANTENIMIENTO_TIENDA),
      oferta('Recordatorios de cita y vacunas', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Varias sedes', SEDES, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Estudios de tatuajes'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta('Página con portafolio de trabajos, artistas, ubicación y reserva por WhatsApp', PAGINA, MANTENIMIENTO),
      oferta('Portafolio por artista y por estilo, cuidados del tatuaje y preguntas frecuentes', PREMIUM, AUTOMATIZACION),
      oferta('Reservas con recordatorio automático', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Cobrar en línea el anticipo de la cita', INTEGRACION, MANTENIMIENTO),
      oferta('Catálogo de piercing, joyería y productos de cuidado, hasta 20 productos', PAGINA, TIENDA, MAS_PRODUCTOS),
    ],
  },
  {
    tipos: ['Tiendas de ropa', 'Calzado', 'Marroquinería'],
    ventaSiguiente: TIENDA,
    ofertas: [
      oferta('Catálogo de una página, hasta 20 productos, pedidos por WhatsApp', PAGINA, TIENDA, MAS_PRODUCTOS),
      oferta('Catálogo por categorías, hasta 60 productos', PREMIUM, TIENDA),
      oferta('Catálogo que el dueño actualiza solo, como ropa de segunda que cambia cada semana', PAGINA, TIENDA, {
        nota: 'Se alimenta desde una hoja de cálculo. La venta siguiente es la tienda con panel propio.',
      }),
      oferta('Página con cotizador para uniformes, dotaciones y equipos', PAGINA, PREMIUM),
      oferta('Sastrería y arreglos: servicios, precios de referencia y cita para medidas', PAGINA, MANTENIMIENTO),
      oferta('Tienda con carrito y pagos', TIENDA, MANTENIMIENTO_TIENDA),
      oferta('Mayoristas con precios por volumen y cuentas de clientes', desde('ecommerceMedida'), MANTENIMIENTO_TIENDA),
    ],
  },
  {
    tipos: ['Floristerías'],
    ventaSiguiente: TIENDA,
    ofertas: [
      oferta('Catálogo de arreglos con precios, hasta 20, y pedido a domicilio por WhatsApp', PAGINA, TIENDA, MAS_PRODUCTOS),
      oferta('Catálogo por ocasión (cumpleaños, amor, condolencias, eventos), hasta 60 arreglos', PREMIUM, TIENDA),
      oferta('Página para bodas y eventos con formulario de cotización', PAGINA, PREMIUM),
      oferta('Tienda con carrito y pagos', TIENDA, MANTENIMIENTO_TIENDA),
      oferta('Recordarles a sus clientes las fechas especiales', AUTOMATIZACION, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Ópticas'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta('Página con examen visual, servicios, promociones y cita por WhatsApp', PAGINA, MANTENIMIENTO),
      oferta('Catálogo de monturas y gafas de sol, hasta 20', PAGINA, TIENDA, MAS_PRODUCTOS),
      oferta('Catálogo por marca o por tipo, hasta 60 monturas', PREMIUM, TIENDA),
      oferta('Tienda con carrito y pagos', TIENDA, MANTENIMIENTO_TIENDA),
      oferta('Recordatorios de control visual', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Varias sedes', SEDES, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Fisioterapia'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta(
        'Página con tratamientos, perfil profesional, atención en consultorio o a domicilio y cita por WhatsApp',
        PAGINA,
        MANTENIMIENTO,
      ),
      oferta('Una sección por tratamiento y perfiles del equipo', PREMIUM, SEO),
      oferta('Recordatorios de cita y de sesiones pendientes', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Varias sedes', SEDES, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Ferreterías'],
    ventaSiguiente: TIENDA,
    ofertas: [
      oferta('Catálogo de una página, hasta 20 productos, con pedido y domicilio por WhatsApp', PAGINA, TIENDA, MAS_PRODUCTOS),
      oferta('Catálogo por categorías, hasta 60 productos', PREMIUM, TIENDA),
      oferta('Página con formulario de cotización para obras', PAGINA, PREMIUM),
      oferta('Tienda con carrito y pagos', TIENDA, MANTENIMIENTO_TIENDA),
      oferta(
        'Precios por volumen y cuentas para constructores y contratistas',
        desde('ecommerceMedida'),
        MANTENIMIENTO_TIENDA,
      ),
    ],
  },
  {
    tipos: ['Lavanderías'],
    ventaSiguiente: MANTENIMIENTO,
    ofertas: [
      oferta('Página con servicios, precios y recogida a domicilio por WhatsApp', PAGINA, MANTENIMIENTO),
      oferta('Una sección por servicio (lavado en seco, edredones, tapetes) y servicio a empresas', PREMIUM, SEO),
      oferta('Aviso automático de «su ropa está lista»', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Varias sedes', SEDES, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Salones de belleza y spa'],
    ventaSiguiente: AUTOMATIZACION,
    ofertas: [
      oferta('Carta de servicios con precios y reserva por WhatsApp', PAGINA, MANTENIMIENTO),
      oferta('Galería grande de trabajos, paquetes y bonos', PREMIUM, AUTOMATIZACION),
      oferta('Reservas con recordatorio automático', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Vender bonos de regalo o cobrar el anticipo en línea', INTEGRACION, MANTENIMIENTO),
    ],
  },
  {
    tipos: ['Restaurantes'],
    ventaSiguiente: TIENDA,
    ofertas: [
      oferta('Menú con fotos, QR para las mesas y pedidos por WhatsApp', PAGINA, MANTENIMIENTO),
      oferta('Reservas de mesa con confirmación automática', AUTOMATIZACION, MANTENIMIENTO),
      oferta('Pedidos en línea con pago', TIENDA, MANTENIMIENTO_TIENDA),
    ],
  },
  {
    tipos: ['Cerrajerías'],
    ventaSiguiente: SEO,
    ofertas: [
      oferta('Página con botón de llamada y WhatsApp de urgencia, zonas que cubre y servicio 24 horas', PAGINA, SEO),
      oferta(
        'Una sección por servicio: apertura de puertas, carros, cajas fuertes, duplicado de llaves',
        PREMIUM,
        SEO,
      ),
      oferta('Aparecer mejor cuando buscan «cerrajero cerca»', SEO, MANTENIMIENTO),
      oferta('Catálogo de chapas y cerraduras, hasta 20 productos', PAGINA, TIENDA, MAS_PRODUCTOS),
    ],
  },
  {
    // La sección adicional en una página se cotiza con EXTRAS.
    tipos: ['Cualquier negocio'],
    ventaSiguiente: MANTENIMIENTO,
    ofertas: [
      oferta('Que le mantengan la página', MANTENIMIENTO, ACOMPANAMIENTO, {
        nota: 'Si es una tienda, se cotiza el mantenimiento de tienda.',
      }),
      oferta('Un cambio puntual o una asesoría', fijo('consultoriaHora'), MANTENIMIENTO),
      oferta('Aparecer mejor en Google', SEO, fijo('auditoriaTecnica')),
      oferta('Que la página cargue más rápido', desde('performance'), MANTENIMIENTO),
      oferta('Que se revise una página o tienda que ya tiene', fijo('auditoriaTecnica'), fijo('consultoriaHora')),
      oferta('Conectar la página con pagos, facturación o inventario', INTEGRACION, MANTENIMIENTO),
      oferta('«Una app» para sus clientes', desde('pwa'), ACOMPANAMIENTO),
      oferta('Ver ventas, citas o pedidos en un panel', desde('dashboard'), ACOMPANAMIENTO),
      oferta(
        'Un sistema interno: inventario, órdenes de trabajo, agenda de varios profesionales',
        desde('webAppMvp'),
        ACOMPANAMIENTO,
      ),
      oferta('Lanzar un producto digital nuevo', desde('mvpStartup'), ACOMPANAMIENTO),
      oferta('Cambios todas las semanas, varias sedes o tienda activa', ACOMPANAMIENTO, desde('dashboard')),
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Respuestas a objeciones                                             */
/* ------------------------------------------------------------------ */

export interface Objecion {
  readonly pregunta: string;
  readonly respuesta: string;
}

/**
 * Respuestas cortas de la sección 6, en tercera persona: el bot es el
 * asistente de Omar, no Omar. «Está caro» sostiene el precio (paso 1 de la
 * escalera); el regalo y el último precio los decide el servidor.
 */
export const OBJECIONES: readonly Objecion[] = [
  {
    pregunta: '¿Cuánto vale?',
    respuesta:
      `La página queda en ${precioOferta('landing', 'fijo')}, pago único: sus servicios, horarios, ` +
      'ubicación y botón de WhatsApp. Primero Omar le muestra cómo queda y usted decide.',
  },
  {
    pregunta: '¿Eso incluye el dominio?',
    respuesta:
      'El dominio lo compra usted a su nombre para que sea suyo y no dependa de nadie; vale entre ' +
      `${formatoCop(COSTO_DOMINIO_ANUAL_COP.min)} y ${formatoCop(COSTO_DOMINIO_ANUAL_COP.max)} al año. ` +
      'Omar lo acompaña a comprarlo y lo conecta sin costo.',
  },
  {
    pregunta: 'Quiero vender por internet',
    respuesta:
      `Hay dos caminos. Catálogo con pedidos por WhatsApp, ${precioOferta('landing', 'fijo')} hasta 20 productos. ` +
      `O tienda completa con carrito y pagos, ${precioOferta('ecommerce', 'fijo')}. ¿Cuántos productos maneja?`,
  },
  {
    pregunta: 'Está caro / ahora no',
    respuesta:
      'La muestra no le cuesta nada: véala primero y decida. El dominio queda a su nombre ' +
      'y el mantenimiento es opcional.',
  },
  {
    pregunta: '¿Y después qué pago?',
    respuesta:
      'Nada obligatorio: solo la renovación anual de su dominio. Si quiere que Omar le haga los ' +
      `cambios y le cuide la página, son ${precioOferta('mantenimiento', 'fijo')}.`,
  },
  {
    pregunta: 'Ya me cotizaron más barato',
    respuesta:
      '¿Le dejan ver la página antes de pagar y el dominio queda a su nombre? ' +
      'Omar le muestra la suya ya hecha y usted compara.',
  },
];

/* ------------------------------------------------------------------ */
/* Casos reales (los clientes que el bot puede nombrar como tales)    */
/* ------------------------------------------------------------------ */

export interface CasoReal {
  readonly nombre: string;
  readonly descripcion: string;
  readonly url: string;
}

/** Se derivan de la vitrina (`bot-vitrina.ts`): los trabajos con `casoReal`, con la demo publicada en `projectsData`. */
export const CASOS_REALES: readonly CasoReal[] = VITRINA.filter((v) => v.casoReal)
  .map((v): CasoReal | null => {
    const proyecto = projectsData.find((p) => p.repository.endsWith(`/${v.repositorio}`));
    return proyecto?.demo ? { nombre: v.nombre, descripcion: v.descripcion.es, url: proyecto.demo } : null;
  })
  .filter((c): c is CasoReal => c !== null);
