// Comprobación de la identidad «Ingeniero de Software» (Tanda 1, PR 2): título, descripción,
// Open Graph, h1 y JSON-LD de la home, título, subtítulo y `ProfilePage` en /sobre-mi y catálogo de /servicios.
// 35 comprobaciones; 37 si se pasa una carpeta, porque además descarga las dos imágenes OG.
// Sirve contra un build local o contra producción. Contra producción falla hasta que la
// rama `feat/seo-identidad-ingeniero` esté mergeada: comprueba lo que esa rama cambia.
//   node scripts/seo/comprobar-identidad.mjs http://localhost:3111 <carpeta-de-salida>
// Solo hace peticiones GET. Si recibe la carpeta de salida, escribe en ella
// `og-portada-es.png` y `og-portada-en.png`; la carpeta debe existir.
// Sale con código 1 si alguna comprobación falla.
import { writeFile } from 'node:fs/promises';

const BASE = process.argv[2] ?? 'http://localhost:3111';
const SALIDA = process.argv[3];
const SITE = 'https://omarhernandezrey.com';
const filas = [];
const ok = (nombre, pasa, detalle = '') => filas.push(`${pasa ? '✔' : '✘'} ${nombre}${detalle ? ' — ' + detalle : ''}`);

const traer = async (ruta) => {
  const r = await fetch(BASE + ruta, { redirect: 'manual' });
  return { status: r.status, tipo: r.headers.get('content-type') ?? '', texto: await r.text() };
};
const decod = (s) => s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const meta = (html, attr, nombre) => decod((html.match(new RegExp(`<meta ${attr}="${nombre}" content="([^"]*)"`)) ?? [])[1] ?? '(ausente)');
const titulo = (html) => decod((html.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '(sin title)');
const h1 = (html) => [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => decod(m[1].replace(/<[^>]+>/g, '')).trim());
const nodos = (html) =>
  [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => {
    try { const d = JSON.parse(m[1]); return Array.isArray(d) ? d : d['@graph'] ?? [d]; } catch { return [{ '@type': 'JSON INVÁLIDO' }]; }
  });
const tipos = (html) => nodos(html).map((n) => [n['@type']].flat().join('+'));
const VENTA = /\$|COP|USD|contrat|\bhire\b|desde|asequible|affordable|gratis|\bfree\b/i;

// 1. Portada en ambos idiomas
const esperado = {
  '/': { t: 'Omar Hernández Rey | Ingeniero de Software Full Stack', h: 'Ingeniero de Software · Desarrollador Web Full Stack', canon: SITE },
  '/en': { t: 'Omar Hernández Rey | Full Stack Software Engineer', h: 'Software Engineer · Full Stack Web Developer', canon: `${SITE}/en` },
};
for (const [ruta, e] of Object.entries(esperado)) {
  const r = await traer(ruta);
  const d = meta(r.texto, 'name', 'description');
  const og = meta(r.texto, 'property', 'og:image');
  const canon = (r.texto.match(/<link rel="canonical" href="([^"]*)"/) ?? [])[1] ?? '(sin canonical)';
  const t = tipos(r.texto);
  const persona = nodos(r.texto).find((n) => n['@type'] === 'Person');
  const sitio = nodos(r.texto).find((n) => n['@type'] === 'WebSite');
  ok(`${ruta} · title`, r.status === 200 && titulo(r.texto) === e.t, titulo(r.texto));
  ok(`${ruta} · description sin precio ni gancho de venta`, d !== '(ausente)' && !VENTA.test(d) && d.length <= 155, `${d.length} car. · «${d}»`);
  ok(`${ruta} · og:title y og:description`, meta(r.texto, 'property', 'og:title') === e.t && meta(r.texto, 'property', 'og:description') === d, meta(r.texto, 'property', 'og:title'));
  ok(`${ruta} · og:image sin precio`, og.includes('/api/og?') && !VENTA.test(decodeURIComponent(og)), decodeURIComponent(og).replace(/^https?:\/\/[^/]+/, ''));
  ok(`${ruta} · canonical`, canon === e.canon, canon);
  ok(`${ruta} · un solo h1 con el texto nuevo`, h1(r.texto).length === 1 && h1(r.texto)[0] === e.h, JSON.stringify(h1(r.texto)));
  ok(`${ruta} · JSON-LD sin ProfessionalService`, t.length === 3 && ['WebSite', 'Person', 'Organization'].every((x) => t.includes(x)), t.join(', '));
  ok(`${ruta} · Person`, persona?.jobTitle === 'Software Engineer' && persona?.['@id'] === `${SITE}/#person`, `${persona?.jobTitle} · ${persona?.description}`);
  ok(`${ruta} · WebSite.name`, sitio?.name === 'Omar Hernández Rey', sitio?.name);
  ok(`${ruta} · ningún resto del texto antiguo en <head>`, !/Desarrollador Web Full Stack Colombia|Full Stack Web Developer Colombia/.test(r.texto.split('</head>')[0]));
  if (SALIDA && og.includes('/api/og?')) {
    const img = await fetch(BASE + og.replace(/^https?:\/\/[^/]+/, ''));
    const nombre = `${SALIDA}/og-portada-${ruta === '/' ? 'es' : 'en'}.png`;
    await writeFile(nombre, Buffer.from(await img.arrayBuffer()));
    ok(`${ruta} · la imagen OG se genera`, img.status === 200 && (img.headers.get('content-type') ?? '').startsWith('image/png'), nombre);
  }
}

// 2. Sobre mí: título, subtítulo visible y ProfilePage con la persona global
const ids = [];
const sobreMi = {
  '/sobre-mi': { t: 'Sobre Mí | Ingeniero de Software Full Stack Colombia', sub: 'Ingeniero de Software · Desarrollador Web Full Stack', viejo: 'Sobre Mí | Desarrollador Full Stack Colombia' },
  '/en/sobre-mi': { t: 'About Me | Full Stack Software Engineer Colombia', sub: 'Software Engineer · Full Stack Web Developer', viejo: 'About Me | Full Stack Developer Colombia' },
};
for (const ruta of ['/sobre-mi', '/en/sobre-mi']) {
  const r = await traer(ruta);
  const e = sobreMi[ruta];
  ok(`${ruta} · title`, r.status === 200 && titulo(r.texto) === e.t && e.t.length <= 60, titulo(r.texto));
  ok(`${ruta} · subtítulo visible bajo el h1`, new RegExp(`<p[^>]*font-display[^>]*>${e.sub}</p>`).test(r.texto), e.sub);
  ok(`${ruta} · el title antiguo ya no aparece en <head>`, !r.texto.split('</head>')[0].includes(e.viejo));
  const pp = nodos(r.texto).find((n) => n['@type'] === 'ProfilePage');
  ids.push(pp?.mainEntity?.['@id']);
  ok(`${ruta} · ProfilePage`, r.status === 200 && pp?.mainEntity?.['@type'] === 'Person' && pp?.mainEntity?.['@id'] === `${SITE}/#person` && Boolean(pp?.mainEntity?.name),
    `${tipos(r.texto).join(', ')} · url ${pp?.url} · mainEntity ${pp?.mainEntity?.['@id']}`);
  ok(`${ruta} · una sola identidad de persona`, new Set(JSON.stringify(nodos(r.texto)).match(/"[^"]*#person"/g) ?? []).size === 1);
}

// 3. Servicios: un único @id para el negocio en ambos idiomas
const cat = [];
for (const ruta of ['/servicios', '/en/servicios']) {
  const r = await traer(ruta);
  const ps = nodos(r.texto).find((n) => [n['@type']].flat().includes('ProfessionalService'));
  cat.push(ps?.['@id']);
  ok(`${ruta} · ProfessionalService sigue en servicios`, r.status === 200 && Boolean(ps), `${ps?.['@id']} · url ${ps?.url}`);
}
ok('servicios · mismo @id en español e inglés', cat[0] === cat[1] && cat[0] === `${SITE}/servicios#service-catalog`);

// 4. Lo que no debía cambiar
const svc = await traer('/servicios/desarrollo-web');
ok('/servicios/desarrollo-web sigue con Service y FAQPage', svc.status === 200 && ['Service', 'FAQPage'].every((x) => tipos(svc.texto).includes(x)), tipos(svc.texto).join(', '));
const llms = await traer('/llms.txt');
ok('/llms.txt abre con la identidad nueva', llms.status === 200 && /^> Software Engineer based in Bogotá/m.test(llms.texto), (llms.texto.split('\n').find((l) => l.startsWith('> ')) ?? '').slice(0, 150));

console.log(filas.join('\n'));
const hayFallos = filas.some((f) => f.startsWith('✘'));
console.log(hayFallos ? '\nHAY FALLOS' : `\nTODO CORRECTO (${filas.length} de ${filas.length})`);
if (hayFallos) process.exitCode = 1;
