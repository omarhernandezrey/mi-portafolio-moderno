import { getAllPosts, getFaqSection, getPostBySlug } from '@/lib/blog';
import { extractHeadings } from '@/lib/blogToc';

const SLUG = 'cuanto-cuesta-sitio-web-colombia-2026';

/** Anclas `(#…)` de los enlaces internos del MDX, decodificadas. */
function anclasInternas(content: string): string[] {
  return [...content.matchAll(/\]\(#([^)]+)\)/g)].map((m) => decodeURIComponent(m[1]));
}

/** Contenido sin bloques de código, que es donde MDX no interpreta nada. */
function sinBloquesDeCodigo(content: string): string {
  return content.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, '').replace(/`[^`\n]*`/g, '');
}

describe('post «¿Cuánto cuesta un sitio web en Colombia?»', () => {
  it('conserva sus diez secciones', async () => {
    const post = await getPostBySlug(SLUG);
    expect(post).not.toBeNull();
    const h2 = extractHeadings(post?.content ?? '')
      .filter((h) => h.level === 2)
      .map((h) => h.text);
    expect(h2).toEqual([
      'Introducción',
      'Factores que determinan el costo de un sitio web',
      'Precios por tipo de sitio web en 2026',
      'Comparativa: freelance vs agencia de desarrollo',
      'Costos ocultos que nadie te cuenta',
      '¿Vale la pena pagar más? El retorno de inversión real',
      'Tecnologías y su impacto en el precio',
      'Precios regionales: Bogotá, Medellín, Cali y el resto del país',
      'Preguntas frecuentes',
      'Conclusión y próximos pasos',
    ]);
  });

  it('cada enlace de su índice apunta a un encabezado que existe', async () => {
    const post = await getPostBySlug(SLUG);
    const content = post?.content ?? '';
    const ids = new Set(extractHeadings(content).map((h) => h.id));
    const anclas = anclasInternas(content);
    expect(anclas).toHaveLength(10);
    expect(anclas.filter((a) => !ids.has(a))).toEqual([]);
  });

  it('expone sus seis preguntas frecuentes', async () => {
    const post = await getPostBySlug(SLUG);
    expect(getFaqSection(post?.content ?? '')).toHaveLength(6);
  });
});

describe('sintaxis que rompe la compilación de MDX', () => {
  it('ningún post usa anclajes `{#id}` ni «<» seguido de un dígito', async () => {
    const posts = await getAllPosts();
    expect(posts.length).toBeGreaterThan(0);
    const rotos: string[] = [];
    for (const { slug } of posts) {
      const post = await getPostBySlug(slug);
      const texto = sinBloquesDeCodigo(post?.content ?? '');
      if (/\{#[^}]*\}/.test(texto)) rotos.push(`${slug}: {#id}`);
      if (/<\d/.test(texto)) rotos.push(`${slug}: <dígito`);
    }
    expect(rotos).toEqual([]);
  });
});

describe('fechas del frontmatter', () => {
  it('`date` y `updated` son fechas AAAA-MM-DD que existen', async () => {
    const posts = await getAllPosts();
    const malas: string[] = [];
    for (const p of posts) {
      for (const [campo, valor] of [['date', p.date], ['updated', p.updated]] as const) {
        if (valor === undefined) continue;
        const fecha = new Date(valor);
        const legible =
          /^\d{4}-\d{2}-\d{2}$/.test(valor) &&
          !Number.isNaN(fecha.getTime()) &&
          fecha.toISOString().slice(0, 10) === valor;
        if (!legible) malas.push(`${p.slug}: ${campo} = ${valor}`);
      }
    }
    expect(malas).toEqual([]);
  });
});
