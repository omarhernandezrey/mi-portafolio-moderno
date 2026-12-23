# Plan SEO + GEO del portafolio (omarhernandezrey.com)

> **Estado al 23 dic 2026.** Omar aprobó este plan el 22 dic. Solo está aprobada
> la Tanda 1. Su PR 1 está en producción (PR #12, `c8c3dba`) y el dominio `www`
> (punto 14) está arreglado. Su PR 2 está hecho en la rama
> `feat/seo-identidad-ingeniero` y espera el visto bueno de Omar. Las Tandas 2 a
> 5 no están aprobadas.
>
> **Dónde seguir:** `PROGRESO.md`, bloque «SEO + GEO». Este archivo es copia del
> plan tal como se aprobó: los números de línea que cita son de ese día y lo que
> se hizo de verdad está en §6 de `PLAN_MAESTRO_DASHBOARD.md`.

## Contexto

Omar pidió «lo mejor en posicionamiento SEO y GEO». En el orden del proyecto
esto es la Fase 6 y la siguiente era la Fase 0: **aprobar este plan confirma que
se adelanta sobre las Fases 0–5.** Antes de proponer nada se midió producción y
el repo (22 dic 2026). La base técnica ya es buena; lo que falta son problemas
concretos, no «más etiquetas».

**Ya está bien (no se repite):** canonical y hreflang es/en/x-default,
`buildMetadata()` central (`src/lib/seo.ts`), JSON-LD en casi todas las páginas
(`src/components/seo/JsonLd.tsx`), sitemap y robots dinámicos, bots de IA
permitidos, Search Console y Bing verificados, RSS, endpoint de IndexNow, imagen
OG dinámica.

**Hallazgos medidos:**

| # | Hallazgo | Evidencia |
|---|---|---|
| 1 | La home es lenta en móvil | `analytics_vitals`, 28 días, solo `/` y `/en`: LCP p75 6,8 s (mediana 3,7 s, n=306), CLS p75 0,23 (n=251). INP p75 13 s con mediana 0,27 s (n=111): cola larga, sin causa atribuida todavía. El resto de páginas públicas está en verde en escritorio (LCP p75 0,9 s, n=323); en móvil solo hay 8 muestras. Incluye las visitas del propio Omar |
| 2 | Ninguna página pública se sirve cacheada | Todas responden `cache-control: private, no-store` y `x-vercel-cache: MISS`: cada visita de bot es una invocación de función |
| 3 | `www.omarhernandezrey.com` tiene el certificado vencido desde el 20 jul 2026 | `openssl s_client`: `notAfter=Jul 20 2026`. Además `www → raíz` y `/es → /` responden 307 (temporal) |
| 4 | El sitio se posiciona como freelance por precio; `PRODUCT.md` dice «que lo contraten como Ingeniero de Software» | Título, descripción, imagen OG, h1 y JSON-LD de la home; `OMAR_PROFILE.jobTitle` |
| 5 | Los 21 proyectos no tienen URL propia | Solo existen dentro del visor `Card.tsx` |
| 6 | 101 URLs `/comunidad/<uuid>` delgadas en el índice; lo que publica un visitante queda indexado al instante | 91 «Completé: curso…» (media 210 caracteres), 2 de visitantes («todo ok») |
| 7 | 270 landings servicio×ciudad muy parecidas entre sí | 69–72 % de texto compartido entre ciudades del mismo servicio (medido sobre la página entera, con cabecera y pie) |
| 8 | Imagen OG en `/api/og`, pero robots bloquea `/api/` | `src/app/robots.ts` |
| 9 | `/llms.txt` da 404; IndexNow no tiene quién lo llame; 304 URLs del sitemap llevan la fecha del día; los 7 posts traducidos no se enlazan por hreflang; `/en/` usa slugs en español | curl a producción, `src/app/sitemap.ts:15` |
| 10 | Las landings de ciudad declaran `LocalBusiness` en Miami, Chicago… sin presencia física | `servicios/[servicio]/[ciudad]/page.tsx:~251` |

**Decisiones de Omar (22 dic):** dos frentes (home, Sobre mí y Proyectos →
«Ingeniero de Software»; `/servicios`, `/blog`, `/calculadora` → freelance) ·
las 270 landings se deciden con datos de Search Console y no se tocan aún ·
comunidad: solo se indexa lo sustancial, nada se borra.

## Tandas

| Tanda | Qué | Necesita |
|---|---|---|
| **1. Base de rastreo, GEO e identidad** | Esta sesión: dos PR y una acción en Vercel. Detalle abajo | Nada |
| 2. Rendimiento de la home | Core Web Vitals móviles y render estático. Empieza midiendo (`systematic-debugging`). Sospechas sin confirmar: `getLocale()` en `src/app/layout.tsx:183`, `draftMode()` en la home, robot 3D y partículas | Sesión propia |
| 3. Prueba de trabajo | `/proyectos/[slug]` con los datos reales que ya existen; `Card.tsx` intacto; `impeccable shape`. Slugs en inglés bajo `/en/` con 308 | Aprobación de diseño |
| 4. Landings de ciudad | Conservar, enriquecer o consolidar con 308 según tráfico real | Export de Search Console |
| 5. Medición | Search Console y Bing por API en el panel; visitas desde asistentes de IA | Credenciales de `PROGRESO.md` §2 |

## Tanda 1 — detalle

Pruebas primero (TDD): hoy no existe ningún test de sitemap, robots, metadata
ni JSON-LD. Sin rediseño.

### PR 1 — rama `feat/seo-geo-base` (rastreo, indexación y GEO)

1. **Robots** (`src/app/robots.ts`): `Allow: /api/og` antes de
   `Disallow: /api/`, para que LinkedIn, X y Facebook puedan leer la imagen.
2. **Sitemap** (`src/app/sitemap.ts`): fecha real o ninguna. Blog:
   `updated ?? date`; comunidad: `created_at` (ya es real); servicios, ciudades
   y estáticas: solo si existe una fecha de revisión real, si no se omite
   `lastModified`. `x-default` en `altPair`.
3. **Comunidad**: función pura `esPostIndexable(post)` en `src/lib/feed.ts` =
   autor `owner` **y** (categoría `proyecto` o `skill`, **o** cuerpo ≥ 400
   caracteres). La usan `comunidad/[id]/page.tsx` (opción `noIndex` de
   `buildMetadata`) y el sitemap. Visitantes: siempre `noindex` y enlaces
   `rel="ugc nofollow"`.
   **Con los datos de hoy quedan indexados 8 de 101** (4 de proyecto, 2 de
   skill, 2 cursos largos); los otros 93 pasan a `noindex, follow`, siguen
   visibles y enlazados desde `/comunidad`. El umbral es una constante: con 300
   serían 18; con 200, 51.
4. **Blog**: frontmatter opcional `translation` (slug del par) y `updated` en
   `content/blog/*.mdx`; lo lee `src/lib/blog.ts`; `blog/[slug]/page.tsx` emite
   `alternates.languages` apuntando a la URL propia de cada idioma (nunca a
   `/en/blog/<slug-es>`, que redirige: ver l.310 y la nota de bucle en
   `src/i18n/routing.ts:8`) y `dateModified` real. Los 7 pares coinciden por
   título (p. ej. `cuanto-cuesta-ecommerce-colombia` ↔
   `how-much-ecommerce-colombia`); se confirma la estructura de cada par antes
   de enlazarlo. Los 3 posts solo en inglés quedan sin par.
5. **Landings de ciudad — única excepción a «no se tocan»**: el JSON-LD
   `["LocalBusiness","ProfessionalService"]` pasa a `Service` con `areaServed`
   y `provider: #person`, porque afirma un local que no existe. Solo marcado;
   ni texto, ni diseño, ni `FAQPage` nuevo.
6. **`/llms.txt` y `/llms-full.txt`** (`src/app/llms.txt/route.ts`,
   `src/app/llms-full.txt/route.ts`), generados de datos reales:
   `src/data/omarProfile.ts`, `src/data/servicios.ts`, `src/data/precios.ts`,
   `src/lib/blog.ts` y proyectos de `src/lib/portfolio/repository.ts`. Barato;
   no hay evidencia de que por sí solo mueva citas.
7. **IndexNow con llamador**: `.github/workflows/indexnow.yml`, con la misma
   autenticación que `vitals-check.yml` (`CRON_SECRET`), contra
   `POST /api/indexnow` (ya existe).
   - Se dispara al terminar bien un deploy de producción (`deployment_status`;
     si el repo no recibe ese evento, `push` a `main` con espera al deploy).
   - Envía las URLs de los `content/blog/*.mdx` cambiados en ese commit más
     `/blog` y `/en/blog`.
   - `workflow_dispatch` con lista manual para lo demás (p. ej. la home tras
     el PR 2).
8. **Docs**: `README.md` y `SEO.md` sin cifras sin respaldo («SEO Score
   98/100», «356 URLs indexadas»).

Tests nuevos en `__tests__/seo/`: robots, sitemap, `esPostIndexable`, pares de
blog (cada alternate existe y está en su idioma), `llms.txt`, y JSON-LD de
home, servicio, ciudad y post **con las propiedades obligatorias de cada tipo**.

### PR 2 — rama `feat/seo-identidad-ingeniero` (qué dice la home)

Va aparte porque cambia por qué búsquedas compite la home: así se puede medir
y revertir sola.

9. **Metadata de la home** (`[locale]/page.tsx:23` y `OG_PORTADA` y títulos
   por defecto en `src/app/layout.tsx:17,19,108,143`): título, descripción,
   subtítulo de la imagen OG y keywords sin precio ni «contrata».
   - ES — «Omar Hernández Rey | Ingeniero de Software Full Stack»
   - EN — «Omar Hernández Rey | Full Stack Software Engineer»
   - Descripción solo con hechos comprobables: stack, Bogotá, trabajo remoto
     con Colombia y EE. UU.
10. **h1 del hero** (`hero.h1` en `src/locales/{es,en}/common.json`):
    «Ingeniero de Software · Desarrollador Web Full Stack» / «Software Engineer
    · Full Stack Web Developer». Misma longitud que el actual. Antes de editar:
    `impeccable context` y `reference/craft-floor.md`.
11. **Entidad**: `OMAR_PROFILE.jobTitle` → «Software Engineer» y su
    `description`. Solo lo leen los JSON-LD de `layout.tsx:42` y
    `sobre-mi/page.tsx:224`; el CV usa su propia constante y su test no cambia.
    Se actualiza la nota de T-22 (`PLAN_MAESTRO_DASHBOARD.md:911`), que había
    dejado ese campo como «SEO freelance» a propósito.
12. **JSON-LD de la home**: el `ProfessionalService` con `priceRange` y
    «Proyectos desde…» (l.86-108) sale de la home; `/servicios` ya define el
    suyo (`servicios/page.tsx:133`) y se unifica el `@id`. `/sobre-mi` gana
    `ProfilePage` con `mainEntity: #person`.
13. Las secciones visibles de la home, `/servicios`, `/blog` y `/calculadora`
    no cambian.

### Fuera del repo

14. **`www`**: renovar el certificado y dejar `www → raíz` en 308, con el CLI
    de Vercel (`env -u VERCEL_TOKEN -u VERCEL_PROJECT_ID -u VERCEL_TEAM_ID -u
    VERCEL_ORG_ID npx vercel domains inspect …`). Primero se mira; el cambio se
    hace con el visto bueno de Omar, o son tres clics suyos en Vercel.

**Ejecución:** `implementer` para el PR 1, `reviewer` sobre el diff; después lo
mismo para el PR 2. Un subagente a la vez.

## Verificación

- `npm run verify` → «TODO EN VERDE» en cada rama.
- Local (`next build && next start`): `/robots.txt`, `/llms.txt`,
  `/sitemap.xml` (**422 → 329 URLs**), un post corto con `noindex`, un post de
  blog con su hreflang, JSON-LD de 4 URLs. Se guarda la tabla de rutas del
  build (estáticas y dinámicas) como línea base de la Tanda 2.
- PR 2: título y h1 de `/` y `/en`, y captura del hero a 375 px antes y después.
- **Cada merge a `main` despliega a producción: se hace con el visto bueno de
  Omar.** Luego `gh run watch`, los mismos `curl` contra producción,
  `openssl s_client` a `www` y 4 URLs en validator.schema.org.
- Evidencia en §6 de `PLAN_MAESTRO_DASHBOARD.md` y `PROGRESO.md` al día.
- A cargo de Omar: export de Search Console (Rendimiento → Páginas, 3 meses, e
  Indexación → Páginas); titular de LinkedIn y bio de GitHub iguales a la nueva
  identidad; reenviar el sitemap en Bing Webmaster.

## Lo que este plan no promete

Posiciones ni plazos. La Tanda 1 quita frenos y ordena la identidad. Qué mueve
más las búsquedas (rendimiento de la home o páginas de proyecto) no se sabe
todavía: lo dirá Search Console.
