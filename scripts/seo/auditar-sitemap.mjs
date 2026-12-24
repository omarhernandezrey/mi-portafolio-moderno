// Auditoría de indexabilidad del sitemap: cada URL de `/sitemap.xml` debe dar 200,
// declarar su propio canonical y no llevar `noindex`. Informa además de títulos y
// descripciones duplicados, tiempos de respuesta y cabecera de caché.
// Sirve contra un build local o contra producción:
//   node scripts/seo/auditar-sitemap.mjs https://omarhernandezrey.com
//   node scripts/seo/auditar-sitemap.mjs https://omarhernandezrey.com /tmp/sitemap-audit.json
// El segundo argumento es opcional: guarda una fila por URL (estado, canonical, robots,
// título, descripción, palabras) para cruzarla con «Páginas indexadas» de Search Console.
// Solo hace peticiones GET. Sale con código 1 si alguna URL no es indexable.
// Lo medido el 24 dic 2026 contra producción: 329 URLs, 0 fallos, 0 duplicados.
import { writeFileSync } from 'node:fs';

const BASE = (process.argv[2] ?? 'http://localhost:3111').replace(/\/$/, '');
const SALIDA = process.argv[3];
const UA = 'Mozilla/5.0 (compatible; auditoria-indexacion/1.0)';
const EN_PARALELO = 6;

const xml = await (await fetch(`${BASE}/sitemap.xml`, { headers: { 'user-agent': UA } })).text();
// El sitemap siempre lista el dominio de producción: se audita contra BASE.
const rutas = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
if (rutas.length === 0) {
  console.error(`✘ ${BASE}/sitemap.xml no lista ninguna URL`);
  process.exit(1);
}

const attr = (html, patron) => (html.match(patron) ?? [])[1] ?? '';
const sinDominio = (url) => url.replace(/^https?:\/\/[^/]+/, '').replace(/\/$/, '') || '/';

const filas = [];
let siguiente = 0;
async function trabajador() {
  while (siguiente < rutas.length) {
    const ruta = rutas[siguiente++];
    const inicio = performance.now();
    try {
      const r = await fetch(BASE + ruta, { redirect: 'manual', headers: { 'user-agent': UA } });
      const html = await r.text();
      const texto = html
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');
      filas.push({
        ruta: ruta.replace(/\/$/, '') || '/',
        estado: r.status,
        destino: r.headers.get('location'),
        xRobots: r.headers.get('x-robots-tag') ?? '',
        cache: r.headers.get('x-vercel-cache') ?? '',
        ms: Math.round(performance.now() - inicio),
        canonical: sinDominio(attr(html, /<link rel="canonical" href="([^"]*)"/)),
        robots: attr(html, /<meta name="robots" content="([^"]*)"/),
        titulo: attr(html, /<title>([^<]*)<\/title>/),
        descripcion: attr(html, /<meta name="description" content="([^"]*)"/),
        palabras: texto.split(' ').length,
      });
    } catch (error) {
      filas.push({ ruta, estado: `ERROR ${error instanceof Error ? error.message : error}` });
    }
  }
}
await Promise.all(Array.from({ length: EN_PARALELO }, trabajador));
if (SALIDA) writeFileSync(SALIDA, JSON.stringify(filas, null, 1));

const no200 = filas.filter((f) => f.estado !== 200);
const noindex = filas.filter((f) => /noindex/.test(`${f.robots ?? ''} ${f.xRobots ?? ''}`));
const canonicalAjeno = filas.filter((f) => f.estado === 200 && f.canonical !== f.ruta);
const duplicados = (campo) =>
  Object.entries(
    filas.reduce((grupos, f) => {
      if (f[campo]) (grupos[f[campo]] ??= []).push(f.ruta);
      return grupos;
    }, {}),
  ).filter(([, lista]) => lista.length > 1);
const tiempos = filas.map((f) => f.ms).filter(Boolean).sort((a, b) => a - b);
const percentil = (p) => tiempos[Math.floor(tiempos.length * p)] ?? 0;
const titulos = duplicados('titulo');
const descripciones = duplicados('descripcion');

const linea = (nombre, lista, detalle) => {
  console.log(`${lista.length === 0 ? '✔' : '✘'} ${nombre}: ${lista.length}`);
  lista.slice(0, 15).forEach((item) => console.log(`    ${detalle(item)}`));
};
console.log(`${BASE} — ${filas.length} URLs en el sitemap`);
linea('URLs que no dan 200', no200, (f) => `${f.ruta} → ${f.estado} ${f.destino ?? ''}`);
linea('URLs con noindex', noindex, (f) => `${f.ruta} [${f.robots} | ${f.xRobots}]`);
linea('URLs cuyo canonical apunta a otra', canonicalAjeno, (f) => `${f.ruta} → ${f.canonical || '(sin canonical)'}`);
linea('Títulos duplicados', titulos, ([t, lista]) => `«${t}» ×${lista.length}: ${lista.slice(0, 3).join(', ')}`);
linea('Descripciones duplicadas', descripciones, ([, lista]) => `×${lista.length}: ${lista.slice(0, 3).join(', ')}`);
console.log(`  Respuesta en ms: p50 ${percentil(0.5)}, p90 ${percentil(0.9)}, máx. ${tiempos.at(-1) ?? 0}`);
console.log(`  x-vercel-cache: ${JSON.stringify(filas.reduce((a, f) => ((a[f.cache] = (a[f.cache] ?? 0) + 1), a), {}))}`);
if (SALIDA) console.log(`  Detalle por URL: ${SALIDA}`);

process.exit(no200.length + noindex.length + canonicalAjeno.length > 0 ? 1 : 0);
