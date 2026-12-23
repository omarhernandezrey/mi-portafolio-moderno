const cargar = async () => import('../../../scripts/indexnow-urls.mjs');

const BASE = 'https://omarhernandezrey.com';

const mdx = (slug: string, lang?: string) =>
  `---\ntitle: "T"\nslug: "${slug}"\n${lang ? `lang: "${lang}"\n` : ''}date: "2026-01-01"\n---\ncuerpo`;

describe('indexnow-urls', () => {
  it('es -> /blog/<slug>, en -> /en/blog/<slug>, y añade los índices', async () => {
    const { urlsDesdeArchivos } = await cargar();
    const urls = urlsDesdeArchivos(BASE, [
      { ruta: 'content/blog/a.mdx', contenido: mdx('a', 'es') },
      { ruta: 'content/blog/b.mdx', contenido: mdx('b', 'en') },
    ]);
    expect(urls).toEqual([
      `${BASE}/blog/a`,
      `${BASE}/en/blog/b`,
      `${BASE}/blog`,
      `${BASE}/en/blog`,
    ]);
  });

  it('sin lang asume es (igual que src/lib/blog.ts)', async () => {
    const { urlsDesdeArchivos } = await cargar();
    expect(urlsDesdeArchivos(BASE, [{ ruta: 'content/blog/a.mdx', contenido: mdx('a') }])[0]).toBe(`${BASE}/blog/a`);
  });

  it('ignora lo que no es .mdx de content/blog o no tiene slug válido', async () => {
    const { urlsDesdeArchivos } = await cargar();
    expect(
      urlsDesdeArchivos(BASE, [
        { ruta: 'content/blog/a.md', contenido: mdx('a') },
        { ruta: 'README.mdx', contenido: mdx('a') },
        { ruta: 'content/blog/x.mdx', contenido: mdx('../etc/passwd') },
        { ruta: 'content/blog/y.mdx', contenido: '---\ntitle: "sin slug"\n---\n' },
      ]),
    ).toEqual([]);
  });

  it('sin posts válidos no devuelve índices', async () => {
    const { urlsDesdeArchivos } = await cargar();
    expect(urlsDesdeArchivos(BASE, [])).toEqual([]);
  });

  it('URLs manuales: separadas por espacios o saltos, solo del dominio base', async () => {
    const { urlsManuales } = await cargar();
    expect(urlsManuales(BASE, `${BASE}/blog/a\n${BASE}/en/blog/b  ${BASE}/blog/a`)).toEqual([
      `${BASE}/blog/a`,
      `${BASE}/en/blog/b`,
    ]);
  });

  it('URLs manuales ajenas o con prefijo engañoso lanzan error', async () => {
    const { urlsManuales } = await cargar();
    expect(() => urlsManuales(BASE, 'https://evil.com/x')).toThrow();
    expect(() => urlsManuales(BASE, `${BASE}.evil.com/x`)).toThrow();
    expect(() => urlsManuales(BASE, `${BASE}@evil.com/x`)).toThrow();
  });

  it('más de 100 URLs lanza error', async () => {
    const { urlsManuales } = await cargar();
    const muchas = Array.from({ length: 101 }, (_, i) => `${BASE}/blog/p${i}`).join('\n');
    expect(() => urlsManuales(BASE, muchas)).toThrow();
  });
});
