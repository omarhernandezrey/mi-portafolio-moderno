import { getAllPosts, getPostBySlug, alternatesDeTraduccion } from '@/lib/blog';

const BASE = 'https://omarhernandezrey.com';

describe('pares de traducción del blog', () => {
  it('son simétricos, en idiomas distintos y ambos slugs existen', async () => {
    const posts = await getAllPosts();
    const porSlug = new Map(posts.map((p) => [p.slug, p]));
    const conPar = posts.filter((p) => p.translation);
    expect(conPar.length).toBe(14);
    for (const a of conPar) {
      const b = porSlug.get(a.translation as string);
      expect(b).toBeDefined();
      expect(b?.lang).not.toBe(a.lang);
      expect(b?.translation).toBe(a.slug);
    }
  });

  it('los 3 posts solo en inglés no tienen par', async () => {
    for (const slug of [
      'build-mvp-nextjs-30-days-process',
      'freelance-developer-vs-agency-web-project',
      'why-hire-colombian-developer-2026',
    ]) {
      const p = await getPostBySlug(slug);
      expect(p?.translation).toBeUndefined();
    }
  });

  it('solo llevan `updated` los posts con una revisión real, y es posterior a su fecha', async () => {
    // Añadir un slug aquí es afirmar que el contenido cambió ese día.
    const revisados: Record<string, string> = {
      'cuanto-cuesta-sitio-web-colombia-2026': '2026-12-22',
      'how-much-website-colombia-2026': '2026-12-22',
      'cuanto-cuesta-ecommerce-colombia': '2026-12-22',
      'how-much-ecommerce-colombia': '2026-12-22',
    };
    const posts = await getAllPosts();
    const conFecha = posts.filter((p) => p.updated);
    expect(Object.fromEntries(conFecha.map((p) => [p.slug, p.updated]))).toEqual(revisados);
    for (const p of conFecha) {
      expect(new Date(p.updated as string).getTime()).toBeGreaterThan(new Date(p.date).getTime());
    }
  });
});

describe('alternatesDeTraduccion', () => {
  it('cada alternate apunta a la URL propia de su idioma, con x-default en español', async () => {
    const es = await getPostBySlug('cuanto-cuesta-ecommerce-colombia');
    const en = await getPostBySlug('how-much-ecommerce-colombia');
    expect(es && en).toBeTruthy();
    if (!es || !en) return;
    const esperado = {
      es: `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`,
      en: `${BASE}/en/blog/how-much-ecommerce-colombia`,
      'x-default': `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`,
    };
    expect(await alternatesDeTraduccion(es, BASE)).toEqual(esperado);
    expect(await alternatesDeTraduccion(en, BASE)).toEqual(esperado);
  });

  it('nunca apunta a /en/blog/<slug-es> ni a /blog/<slug-en>', async () => {
    const posts = await getAllPosts();
    for (const p of posts.filter((x) => x.translation)) {
      const alt = await alternatesDeTraduccion(p, BASE);
      expect(alt).toBeDefined();
      const es = posts.find((x) => `${BASE}/blog/${x.slug}` === alt?.es);
      const en = posts.find((x) => `${BASE}/en/blog/${x.slug}` === alt?.en);
      expect(es?.lang).toBe('es');
      expect(en?.lang).toBe('en');
    }
  });

  it('un post sin par no emite languages', async () => {
    const p = await getPostBySlug('why-hire-colombian-developer-2026');
    expect(p && (await alternatesDeTraduccion(p, BASE))).toBeUndefined();
  });

  it('un par que apunta a un slug inexistente o del mismo idioma no emite languages', async () => {
    const p = await getPostBySlug('why-hire-colombian-developer-2026');
    if (!p) throw new Error('falta fixture');
    expect(await alternatesDeTraduccion({ ...p, translation: 'no-existe' }, BASE)).toBeUndefined();
    expect(await alternatesDeTraduccion({ ...p, translation: 'how-much-ecommerce-colombia' }, BASE)).toBeUndefined();
  });
});
