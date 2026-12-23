import { getPostBySlug } from '@/lib/blog';
import { PRECIOS_COP } from '@/data/precios';

/**
 * El «desde» de la tienda online básica tiene una sola fuente: `PRECIOS_COP.ecommerce`.
 * Cada patrón captura la cifra en uno de los sitios donde un post la afirma.
 */
const AFIRMACIONES: Record<string, RegExp[]> = {
  'cuanto-cuesta-ecommerce-colombia': [
    /^### E-commerce básico: desde COP ([\d.,]+)$/m,
    /^\| \*\*Costo inicial\*\* \| [^|]+ \| \$([\d.,]+)–/m,
    /los precios comienzan en \*\*\$([\d.,]+) COP\*\*/,
    /\*\*Presupuesto mínimo realista\*\*: \$([\d.,]+) COP/,
  ],
  'how-much-ecommerce-colombia': [
    /^### Basic e-commerce: from \$([\d.,]+) COP$/m,
    /^\| \*\*Initial cost\*\* \| [^|]+ \| \$([\d.,]+)–/m,
    /prices start at \*\*\$([\d.,]+) COP\*\*/,
    /\*\*Minimum realistic budget\*\*: \$([\d.,]+) COP/,
  ],
  'cuanto-cuesta-sitio-web-colombia-2026': [
    /^\| E-commerce básico \(Shopify\/WooCommerce\) \| \$([\d.,]+) \|/m,
    /^\*\*Precio de desarrollo desde:\*\* \$([\d.,]+) COP \(ambas plataformas\)$/m,
  ],
  'how-much-website-colombia-2026': [
    /^\| Basic e-commerce \(Shopify\/WooCommerce\) \| \$([\d.,]+) \|/m,
    /^- \*\*E-commerce\*\*: \$([\d.,]+) - /m,
  ],
};

/** Descripción del frontmatter: «e-commerce [básico] desde/from <cifra>». */
const EN_DESCRIPCION = /e-commerce(?: básico)? (?:desde|from) (?:COP )?\$?([\d.,]+)(?: COP)?/i;

const aNumero = (cifra: string): number => Number(cifra.replace(/[.,]/g, ''));

describe('precio «desde» del e-commerce básico en el blog', () => {
  it.each(Object.entries(AFIRMACIONES))('%s coincide con precios.ts', async (slug, patrones) => {
    const post = await getPostBySlug(slug);
    expect(post).not.toBeNull();
    const cifras = patrones.map((patron) => {
      const hallado = (post?.content ?? '').match(patron);
      return hallado ? aNumero(hallado[1]) : `sin coincidencia: ${patron}`;
    });
    expect(cifras).toEqual(patrones.map(() => PRECIOS_COP.ecommerce.min));
  });

  it.each(Object.keys(AFIRMACIONES))('la descripción de %s coincide con precios.ts', async (slug) => {
    const post = await getPostBySlug(slug);
    const hallado = (post?.description ?? '').match(EN_DESCRIPCION);
    expect(hallado).not.toBeNull();
    expect(aNumero(hallado?.[1] ?? '')).toBe(PRECIOS_COP.ecommerce.min);
  });
});
