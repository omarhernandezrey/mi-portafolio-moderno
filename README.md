# Omar Hernández Rey — Full Stack Developer & AI Solutions Architect

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.4.6-000000?style=for-the-badge&logo=next.js&logoColor=white&labelColor=000000" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white&labelColor=3178C6" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white&labelColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/Tailwind-3.4-06B6D4?style=for-the-badge&logo=tailwind-css&logoColor=white&labelColor=06B6D4" alt="Tailwind" />
  <a href="https://github.com/omarhernandezrey/mi-portafolio-moderno/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/omarhernandezrey/mi-portafolio-moderno/test.yml?branch=main&style=for-the-badge&label=Tests&logo=jest&logoColor=white" alt="Estado de la suite de tests en main" /></a>
</p>

<p align="center">
  <a href="https://omarhernandezrey.com" target="_blank">
    <strong>🚀 Producción: omarhernandezrey.com</strong>
  </a>
</p>

---

## 📊 SEO — Qué hay en el repositorio

Solo cifras contables desde el código. Las métricas de Search Console y de campo no se publican aquí.

| Elemento | Cantidad | Cómo se cuenta |
|----------|----------|----------------|
| **Posts del blog** | 17 (7 ES + 10 EN) | `ls content/blog/*.mdx \| wc -l` y `grep -l '^lang: "es"' content/blog/*.mdx \| wc -l` |
| **Páginas servicio×ciudad** | 270 URLs en el sitemap (9 servicios × 15 ciudades indexables × 2 idiomas) | `grep -c "^    id: " src/data/servicios.ts` y `sed -n '/CIUDADES_INDEXABLES = \[/,/as const/p' src/data/ciudades.ts \| grep -c "'"` |
| **Hubs de servicio** | 18 (9 servicios × 2 idiomas) | misma cuenta de servicios × 2 |

Además: `/llms.txt` y `/llms-full.txt` (resumen del sitio para modelos de lenguaje, generado desde los mismos datos y revalidado cada hora) y un workflow de IndexNow (`.github/workflows/indexnow.yml`) que avisa de los posts del blog que cambian en cada despliegue a producción.

---

## 🎯 SEO Architecture — Technical Deep Dive

### 1. Programmatic SEO Infrastructure

```
┌─────────────────────────────────────────────────────────────────┐
│                    SEO ARCHITECTURE LAYERS                      │
├─────────────────────────────────────────────────────────────────┤
│  LAYER 4: Contenido (17 posts MDX en content/blog)              │
│         ├── ES: 7 posts                                         │
│         └── EN: 10 posts                                        │
├─────────────────────────────────────────────────────────────────┤
│  LAYER 3: Páginas programáticas                                 │
│         ├── 9 servicios × 15 ciudades indexables × 2 idiomas    │
│         ├── Contenido local por ciudad (CIUDAD_CONTEXTO)        │
│         └── Solo las ciudades de CIUDADES_INDEXABLES            │
├─────────────────────────────────────────────────────────────────┤
│  LAYER 2: SEO técnico                                           │
│         ├── src/app/sitemap.ts (dinámico)                       │
│         ├── src/app/robots.ts                                   │
│         ├── Imágenes OG con next/og (src/app/api/og)            │
│         ├── /llms.txt y /llms-full.txt                          │
│         └── JSON-LD (ver tabla más abajo)                       │
├─────────────────────────────────────────────────────────────────┤
│  LAYER 1: Rendimiento y accesibilidad                           │
│         ├── Optimización de imágenes (AVIF/WebP en next.config) │
│         ├── Carga diferida de componentes pesados               │
│         └── ARIA y HTML semántico                               │
└─────────────────────────────────────────────────────────────────┘
```

### 2. Geographic Coverage Strategy

`src/data/ciudades.ts` define 81 ciudades (`grep -c "country: '" src/data/ciudades.ts`): 12 de Colombia, 53 de Estados Unidos y 16 de otros países. De ellas, **15 son indexables** (`CIUDADES_INDEXABLES`): 5 colombianas y 10 de EE. UU.

**🇨🇴 Colombia (mercado principal)**
- Indexables: Bogotá, Medellín, Cali, Barranquilla, Bucaramanga
- Contenido en español con precios en COP

**🇺🇸 Estados Unidos (mercado secundario)**
- Indexables: Miami, New York, Austin, San Francisco, Chicago, Los Angeles, Houston, Seattle, Boston, Denver
- Contenido en inglés con precios en USD

---

---

## 🏗️ JSON-LD Schema Implementation

### Schema.org en el código

| Tipo | Ubicación | Propósito |
|------|-----------|-----------|
| **Person**, **Organization**, **WebSite** | `src/app/layout.tsx` | Identidad de la persona y del sitio |
| **ProfessionalService** | `src/app/[locale]/page.tsx` | Identidad profesional en la home |
| **FAQPage** | `/faq`, `/servicios/[servicio]`, y posts del blog que tienen sección FAQ | Preguntas frecuentes |
| **BlogPosting** | `/blog/[slug]` (`buildBlogPostingSchema` en `src/lib/seoSchemas.ts`) | Datos del artículo |
| **Service** | `/servicios/[servicio]` y `/servicios/[servicio]/[ciudad]` (`buildCityServiceSchema`) | Servicio con área atendida; sin dirección ni local físico |
| **BreadcrumbList** | páginas anidadas (faq, blog, servicios, sobre-mí, recursos, calculadora, comunidad) | Migas de pan |

También hay `CollectionPage`/`ItemList` (comunidad, recursos), `DiscussionForumPosting` (comunidad), `WebApplication` (calculadora) y `WebPage`/`Person` (sobre-mí).

### Schema Implementation

La entidad `Person` (`@id: https://omarhernandezrey.com/#person`) se construye en `src/app/layout.tsx` a partir de `OMAR_PROFILE` (`src/data/omarProfile.ts`), la única fuente de nombre, cargo, descripción, ciudad, `sameAs` y `knowsAbout`. Las demás páginas la referencian por `@id` (por ejemplo, `provider` en los `Service` de ciudad).

---

## 📝 Content Strategy — Blog Posts

### Contenido publicado (17 posts)

Cada post declara su idioma y, si existe, su traducción en el frontmatter (`lang`, `translation`).

| Español | Inglés |
|---------|--------|
| `cuanto-cuesta-sitio-web-colombia-2026` | `how-much-website-colombia-2026` |
| `cuanto-cuesta-ecommerce-colombia` | `how-much-ecommerce-colombia` |
| `cuanto-cobra-desarrollador-web-freelance-colombia` | `how-much-freelance-web-developer-colombia` |
| `conseguir-clientes-pagina-web-profesional` | `get-customers-professional-website-colombia` |
| `desarrollo-web-negocios-pequenos-colombia` | `web-development-small-business-colombia` |
| `landing-page-vs-sitio-web-colombia` | `landing-page-vs-website-colombia` |
| `react-vs-wordpress-empresas-colombia` | `react-vs-wordpress-business-colombia` |
| — | `build-mvp-nextjs-30-days-process` |
| — | `freelance-developer-vs-agency-web-project` |
| — | `why-hire-colombian-developer-2026` |

### Content Distribution Strategy

```
Blog Post
    ├── Internal Links → Service pages (authority distribution)
    ├── Social Sharing → LinkedIn, Twitter/X
    ├── Cross-posting → dev.to, Hashnode (canonical → original)
    ├── Newsletter → Weekly digest
    └── RSS Feed → Aggregators & bots
```

---

## 🔍 Technical SEO Specifications

### 1. Sitemap

Fuente: `src/app/sitemap.ts`, servido en `/sitemap.xml`. Incluye páginas estáticas, posts del blog (con fecha de modificación real y hreflang entre traducciones), hubs de servicio, servicio×ciudad solo de las ciudades indexables, y posts de comunidad sustanciales con rol `owner`.

### 2. Open Graph & Twitter Cards

| Property | Implementation | Value |
|----------|----------------|-------|
| `og:title` | Dynamic per page | Page-specific title |
| `og:description` | Dynamic per page | 155 chars, CTA-focused |
| `og:image` | `next/og` (`/api/og`) | 1200×630, auto-generated |
| `og:url` | Absolute URL | `https://omarhernandezrey.com/*` |
| `og:type` | Context-aware | website / article |
| `twitter:card` | `summary_large_image` | Rich preview |

### 3. Meta Descriptions

Máximo 155 caracteres (`DESCRIPTION_MAX` en `src/lib/seo.ts`). Cada página define la suya con `buildMetadata`.

---

## 🌐 Multi-Language SEO Strategy

### Language Targeting

| Idioma | URLs | hreflang |
|--------|------|----------|
| 🇪🇸 Español | sin prefijo: `/`, `/blog/*`, `/servicios/*` | `es` |
| 🇬🇧 Inglés | bajo `/en`: `/en`, `/en/blog/*`, `/en/servicios/*` | `en` |

Cada post del blog existe en un solo idioma; solo los posts con traducción emiten hreflang cruzado, apuntando a la URL propia de cada idioma (ejemplo real de `cuanto-cuesta-ecommerce-colombia`):

```html
<link rel="alternate" hreflang="es" href="https://omarhernandezrey.com/blog/cuanto-cuesta-ecommerce-colombia" />
<link rel="alternate" hreflang="en" href="https://omarhernandezrey.com/en/blog/how-much-ecommerce-colombia" />
<link rel="alternate" hreflang="x-default" href="https://omarhernandezrey.com/blog/cuanto-cuesta-ecommerce-colombia" />
```

---

---

## 🎯 Search Console & Indexing

### Search Console

✅ **Propiedad verificada** en Google Search Console y en Bing Webmaster Tools: `https://omarhernandezrey.com`
✅ **Sitemap:** `/sitemap.xml`

---

## 🚀 Performance Optimization

### Core Web Vitals

Objetivos: **LCP < 2,5 s**, **INP < 200 ms** y **CLS < 0,1**.

Las métricas de campo se registran en Supabase con `WebVitalsReporter` (tabla `analytics_vitals`). La optimización de la home en móvil está en curso; no se publican cifras medidas en este documento.

### Optimization Techniques

1. **Imágenes**
   - Componente `<Image />` de Next.js
   - Formatos AVIF/WebP (`images.formats` en `next.config`)
   - Carga diferida bajo el pliegue

2. **Código**
   - Importaciones dinámicas para componentes pesados
   - `generateStaticParams` declarado en blog, hubs de servicio y servicio×ciudad

---

## 📈 SEO KPIs & Objectives

### 3-Month Targets

| KPI | Month 1 | Month 3 | Month 6 | Month 12 |
|-----|---------|---------|---------|----------|
| **Impressions (GSC)** | 500/mes | 1,000/mes | 3,000/mes | 10,000/mes |
| **Clics orgánicos** | 20/mes | 50/mes | 150/mes | 500/mes |
| **Keywords top 30** | 2 | 5 | 15 | 30+ |
| **Leads orgánicos** | 1/mes | 3/mes | 8/mes | 20+/mes |
| **CTR promedio** | 1.5% | 2.5% | 3.5% | 5%+ |

---

## 🛠️ SEO Stack ($0/month)

| Tool | Purpose | Cost |
|------|---------|------|
| **Next.js Metadata API** | Meta tags, canonicals, alternates | $0 |
| **Schema.org JSON-LD** | Structured data | $0 |
| **next/og** | Dynamic OG images | $0 |
| **Google Search Console** | Indexing monitoring | $0 |
| **Bing Webmaster Tools** | Alternative search engine | $0 |
| **IndexNow Protocol** | Instant indexing | $0 |
| **Vercel Analytics** | Web vitals tracking | $0 |

**Total SEO Infrastructure Cost: $0.00/month**

---

## 🏆 Feature Completeness Matrix

### Core Features

| Área | Estado | Tests |
|------|--------|-------|
| Chatbot AI 24/7 | ✅ | Parser, system prompt, failover |
| Multi-proveedor LLM | ✅ | 18 adaptadores con failover |
| Base de datos Supabase | ✅ | Conversations, leads, api_logs |
| Widget chat (voz + imagen) | ✅ | 3 idiomas (ES/EN/PT) |
| Notificaciones Telegram | ✅ | Webhook bidireccional |
| Catálogo + Playbook ventas | ✅ | 11 servicios, 12 objeciones |
| Admin Dashboard | ✅ | Leads, tickets, facturación |
| Opciones de pago | ✅ | PayPal, Wompi, Nequi (QR) |
| Agendado Cal.com | ✅ | Auto-detection timezone |
| GDPR/Privacidad | ✅ | Derecho al olvido |
| SEO Programático | ✅ | 270 URLs servicio×ciudad en el sitemap |
| Blog MDX | ✅ | 17 posts (7 ES, 10 EN) |
| OG Dinámico | ✅ | next/og |
| Lead Magnets | ✅ | PDFs gated por email |
| Newsletter | ✅ | Resend + Supabase |
| Calculadora presupuesto | ✅ | API + UI |
| RAG pgvector | ✅ | Citas proyectos reales |
| GitHub Actions | ✅ | 15 workflows |
| Status Page | ✅ | Pública |
| llms.txt | ✅ | `/llms.txt` y `/llms-full.txt` |
| IndexNow | ✅ | Workflow tras cada despliegue a producción |
| Webhooks | ✅ | Sistema eventos |
| Auto-onboarding | ✅ | Brief → contrato → pago |
| Generación propuestas | ✅ | Templates dinámicos |
| 6 Capas de testing | ✅ | Unit, integration, E2E, load, security |
| CI/CD GitHub Actions | ✅ | 4 jobs paralelos |
| Certificados dinámicos | ✅ | Rutas dinámicas |

### Tareas Pendientes (Solo Omar)

| Tarea | Descripción | Tipo |
|-------|-------------|------|
| ⚠️ 26.5 | Validación final chatbot — 10 escenarios | Manual |
| ⚠️ 31.6 | Validación correcciones auditoría | Manual |

---

## 📂 Project Structure

```
src/
├── app/                           # Next.js App Router
│   ├── [locale]/                  # Rutas públicas (es sin prefijo, en bajo /en)
│   │   ├── servicios/[servicio]/[ciudad]/  # Landings servicio×ciudad
│   │   ├── blog/[slug]/           # Posts MDX
│   │   ├── faq/                   # FAQPage schema
│   │   └── recursos/              # Lead magnets
│   ├── api/
│   │   ├── og/                    # Imágenes Open Graph dinámicas
│   │   ├── indexnow/              # Envío de URLs a IndexNow
│   │   └── ...                    # chat, health, calculator, cron, etc.
│   ├── admin/                     # Dashboard privado
│   ├── llms.txt/route.ts          # /llms.txt
│   ├── llms-full.txt/route.ts     # /llms-full.txt
│   ├── feed.xml/route.ts          # RSS del blog
│   ├── layout.tsx                 # Root layout + schemas
│   ├── sitemap.ts                 # Sitemap dinámico
│   └── robots.ts                  # Crawl directives
├── components/
│   └── seo/
│       └── JsonLd.tsx             # Componente JSON-LD
├── lib/
│   ├── seo.ts                     # buildMetadata y utilidades de metadatos
│   ├── seoSchemas.ts              # JSON-LD de Service (ciudad) y BlogPosting
│   ├── llms.ts                    # Generador de llms.txt
│   └── chatbot/                   # Core chatbot logic
├── data/
│   ├── servicios.ts               # 9 tipos de servicio
│   ├── ciudades.ts                # 81 ciudades (15 indexables)
│   └── ...
└── config/
    └── env.ts                     # Environment validation

content/
└── blog/                          # 17 posts MDX (7 ES, 10 EN)

scripts/
└── indexnow-urls.mjs              # Posts cambiados → URLs para IndexNow

public/
├── portfolio-preview.jpg          # OG fallback image
├── manifest.json                  # Web manifest
└── docs/                          # Templates & resources

__tests__/                         # Jest (unit e integration)

.github/workflows/                 # 15 workflows
├── test.yml                       # Pipeline principal de CI
├── indexnow.yml                   # IndexNow tras desplegar a producción
├── vitals-check.yml               # Revisión de Web Vitals
└── ...
```

---

## 🧪 Testing Infrastructure

### 6-Layer Testing Strategy

```
┌─────────────────────────────────────────────────────────────┐
│  LAYER 6: Security (npm audit, anti-hardcode)              │
├─────────────────────────────────────────────────────────────┤
│  LAYER 5: Load (k6 — p95 < 3s)                             │
├─────────────────────────────────────────────────────────────┤
│  LAYER 4: E2E (Cypress — flujos completos)                 │
├─────────────────────────────────────────────────────────────┤
│  LAYER 3: Integration (API /chat con mocks)                │
├─────────────────────────────────────────────────────────────┤
│  LAYER 2: Unit (Jest — parsers, payments, prompts)         │
├─────────────────────────────────────────────────────────────┤
│  LAYER 1: Static (tsc --noEmit, lint)                      │
└─────────────────────────────────────────────────────────────┘
```

### Test Results

```
Test Suites: 192 passed, 192 total
Tests:       2499 passed, 2499 total
```

Salida de `npm run verify` (puerta de calidad del repositorio) del 22 de diciembre de 2026. La cifra crece con cada tarea: el estado al día lo da la insignia de CI de la cabecera.

---

## 🚀 Deployment & CI/CD

### GitHub Actions Pipeline

```yaml
Jobs (4 parallel):
├── unit-integration:  Jest (unitarias e integración)
├── build:            next build verification
├── security:         npm audit + check-no-hardcode (bloqueante)
└── e2e:              Cypress tests (main only)
```

### Registro de disponibilidad (`/status`)

La página pública [`/status`](https://omarhernandezrey.com/status) muestra el
estado actual y un historial de 90 días. **Todo lo que muestra está medido**;
antes tenía una gráfica cuyas alturas eran `Math.random()` y afirmaba «100%
Stability» en cada barra, y se retiró.

```
uptime_checks  (tabla en Supabase, RLS activo, solo service_role)
   ← /api/cron/uptime-record      ← disparador horario
   ← /api/uptime/history           agrega por día
   ← la gráfica de /status
```

La comprobación vive en `src/lib/health/check.ts` y la comparten el cron y
`/api/health`, para que la página pública y el histórico no puedan contar
cosas distintas del mismo momento.

**La regla que gobierna la gráfica: un hueco no es un 100%.** Si el disparador
falla o el despliegue está caído, no se escribe fila; ese día aparece hueco y
etiquetado «sin datos», y el porcentaje global solo promedia los días con
datos. Rellenar los huecos con un valor optimista sería volver a inventar.

Las barras tienen altura uniforme y el color lleva el estado: si la altura
codificara el porcentaje, un 99% y un 100% serían indistinguibles a 12px de
alto y un día al 0% desaparecería justo cuando más importa verlo.

**Qué se mide hoy y qué no.** La base de datos sí: una consulta real. El
gateway de LLM **no** — reporta `unknown`, porque medirlo en cada comprobación
gastaría tokens. Antes decía `operational` sin llamar a nadie, lo que era
afirmar que estaba sano aunque estuviera caído.

**Sobre el disparador.** Lo lanza **cron-job.org** cada hora, con
`UPTIME_CRON_SECRET`: una llave que **solo** permite registrar una
comprobación — el `CRON_SECRET` general abre once rutas, incluidas las que
borran filas y envían correo.

Queda un workflow de GitHub Actions (`.github/workflows/uptime-record.yml`)
como respaldo, no como fuente principal: medido, cumplió 2 de ~17 ventanas
horarias, y las dos con casi una hora de retraso. No puede moverse a los crons
de Vercel mientras el proyecto esté en plan Hobby, porque la plataforma los
limita a uno diario y con una sola muestra el porcentaje del día solo podría
ser 100% o 0%.

Retención: `cron/database-cleanup` borra comprobaciones de más de 180 días, el
doble de la ventana que se muestra.

### Despliegue

Alojado en Vercel. Las páginas públicas se sirven dinámicas; no se usa ISR.

### Environment Configuration

```bash
# Development
npm run dev              # Turbopack

# Production build
npm run build           # Build de producción
npm run start           # Production server

# Testing
npm test                # Unit + integration
npm run test:e2e        # Cypress headless

# Quality
npm run lint            # ESLint
npm run check-no-hardcode  # Security check
npx tsc --noEmit        # Type check
```

---

## 📚 Documentation

1. **[SEO.md](./SEO.md)** — Auditoría y plan SEO de mayo de 2026 (documento histórico; el estado actual está en `PROGRESO.md`)
2. **[01-OPERACION_DIARIA.md](./01-OPERACION_DIARIA.md)** — Hábitos de conversión
3. **[02-MARKETING_DISTRIBUCION.md](./02-MARKETING_DISTRIBUCION.md)** — Canales de distribución
4. **[03-ESTRATEGIA_INGRESOS.md](./03-ESTRATEGIA_INGRESOS.md)** — Nicho y pricing
5. **[04-PLAN_B_OPENSOURCE.md](./04-PLAN_B_OPENSOURCE.md)** — Alternativas de emergencia
6. **[05-REGLAS_EJECUCION_IA.md](./05-REGLAS_EJECUCION_IA.md)** — Reglas para IAs
7. **[CHATBOT_TASKS.md](./CHATBOT_TASKS.md)** — Backlog completo (178 completadas)
8. **[AUDITORIA_CHATBOT_TASKS.md](./AUDITORIA_CHATBOT_TASKS.md)** — Auditoría retrospectiva

---

## 🔒 Security & Privacy

- ✅ **Rate limiting** por IP en `/api/chat`
- ✅ **Zero secrets** en código (script anti-hardcode en CI)
- ✅ **npm audit** en cada deploy (0 HIGH/CRITICAL)
- ✅ **GDPR compliance** — endpoint `/api/privacy/delete`
- ✅ **JWT auth** en admin con password hashing
- ✅ **CORS** configurado por dominio
- ✅ **Content Security Policy** headers

---

## 👤 Author

**Omar Hernández Rey** — Full Stack Developer & AI Solutions Architect

- 🌐 **Website:** [omarhernandezrey.com](https://omarhernandezrey.com)
- 💼 **LinkedIn:** [linkedin.com/in/omarhernandezrey](https://linkedin.com/in/omarhernandezrey)
- 🐙 **GitHub:** [github.com/omarhernandezrey](https://github.com/omarhernandezrey)
- 📧 **Email:** omarhernandezrey@gmail.com
- 📱 **WhatsApp:** +57 321 905 2878

---

## 📄 License

MIT License — Feel free to use this as a template for your own portfolio.

---

<p align="center">
  <strong>Built with ❤️ in Bogotá, Colombia</strong><br/>
  <sub>SEO-Optimized · AI-Powered · $0/month Infrastructure</sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Made%20with-Next.js-black?style=flat-square&logo=next.js" />
  <img src="https://img.shields.io/badge/Powered%20by-Groq-f55036?style=flat-square" />
  <img src="https://img.shields.io/badge/Hosted%20on-Vercel-black?style=flat-square&logo=vercel" />
</p>
