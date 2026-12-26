/**
 * Vitrina del bot: los trabajos de Omar que puede mostrar como tarjeta con su demo en vivo.
 *
 * El modelo solo elige un `id` (es el enum de la herramienta `mostrar_proyectos`); el servidor arma la tarjeta
 * con estos textos y con la demo de `getProjects()`. Nada de aquí lleva cifras: la prueba
 * `__tests__/unit/bot-vitrina.test.ts` lo comprueba y exige que cada entrada case con un proyecto real.
 */

export interface EntradaVitrina {
  /** Estable, en kebab-case: es el enum de la herramienta. */
  readonly id: string;
  /** Último segmento de `Project.repository`. */
  readonly repositorio: string;
  /** Hasta 24 caracteres. */
  readonly nombre: string;
  /** Una línea, hasta 90 caracteres y sin dígitos. */
  readonly descripcion: { readonly es: string; readonly en: string };
  /** `true`: se puede nombrar como caso real; `false`: proyecto propio de Omar, no un cliente. */
  readonly casoReal: boolean;
}

export const VITRINA: readonly EntradaVitrina[] = [
  {
    id: 'tienda-lizz',
    repositorio: 'tienda_Lizz.io',
    nombre: 'Tienda Lizz',
    descripcion: { es: 'Tienda en línea con carrito, pagos y contacto.', en: 'Online store with cart, payments and contact.' },
    casoReal: true,
  },
  {
    id: 'enfermeria-roxana',
    repositorio: 'enfermeriaroxanapag',
    nombre: 'Roxana Enfermera',
    descripcion: {
      es: 'Página de servicios profesionales de enfermería.',
      en: 'Website for professional nursing services.',
    },
    casoReal: true,
  },
  {
    id: 'shopi',
    repositorio: '56-curso-react-practico-clase-21',
    nombre: 'Shopi',
    descripcion: {
      es: 'Tienda en línea con cuentas de usuario, carrito y catálogo.',
      en: 'Online store with user accounts, cart and catalog.',
    },
    casoReal: false,
  },
  {
    id: 'restaurante',
    repositorio: '38-Curso-de-CSS-Grid-B-sico.io',
    nombre: 'Your Restaurant',
    descripcion: {
      es: 'Sitio de restaurante con presentación del menú.',
      en: 'Restaurant website with menu presentation.',
    },
    casoReal: false,
  },
  {
    id: 'hamburguesas',
    repositorio: '36-Curso-de-Dise-o-para-Developers-html.io',
    nombre: 'Steam Hamburguesas',
    descripcion: {
      es: 'Página de hamburguesas artesanales con menú, promociones y contacto.',
      en: 'Craft burger page with menu, promotions and contact.',
    },
    casoReal: false,
  },
  {
    id: 'diccionario-dev',
    repositorio: 'diccionario-dev',
    nombre: 'Diccionario Dev',
    descripcion: {
      es: 'Plataforma de aprendizaje con buscador, cuentas de usuario y panel de administración.',
      en: 'Learning platform with search, user accounts and admin panel.',
    },
    casoReal: false,
  },
];

/** Tupla no vacía de ids, para `z.enum` y para el enum del esquema de la herramienta. */
export const IDS_VITRINA = VITRINA.map((v) => v.id) as [string, ...string[]];
