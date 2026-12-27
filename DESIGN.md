---
name: Portafolio de Omar Hernández Rey
description: Portafolio de ingeniería con un panel propio que gobierna su contenido y sus métricas.
colors:
  primary: "#00cba9"
  accent: "#00a086"
  background: "#0d131a"
  secondary-background: "#1c2731"
  card: "#1c2731"
  text: "#e5e7eb"
  muted: "#b8bfca"
  admin-primary: "#f7931a"
  admin-on-primary: "#160c00"
  admin-accent: "#7dd3fc"
  admin-bg: "#06080b"
  admin-surface: "#0a0d11"
  admin-raised: "#151a21"
  admin-card: "#0e1217"
  admin-line: "#222a35"
  admin-ink: "#eef2f6"
  admin-muted: "#8b97a6"
  admin-success: "#34d399"
  admin-warning: "#facc15"
  admin-danger: "#fb7185"
  admin-info: "#60a5fa"
typography:
  display:
    fontFamily: "Fraunces, Georgia, serif"
  section:
    fontFamily: "Fraunces, Georgia, serif"
    fontSize: "clamp(1.125rem, 1rem + 0.6vw, 1.5rem)"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  metric:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2.4vw, 2.75rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.03em"
  metric-sm:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "clamp(1.25rem, 1rem + 1.2vw, 1.75rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "1rem"
  label:
    fontFamily: "Manrope, Segoe UI, Arial, sans-serif"
    fontSize: "0.8125rem"
    lineHeight: 1.2
    letterSpacing: "0.01em"
  kicker:
    fontFamily: "JetBrains Mono, Courier New, monospace"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.2em"
  # Pasos micro (T-24): metadatos densos del panel — marcas de tiempo,
  # badges, ejes de gráficas. Sin line-height ni tracking propios: heredan
  # del contexto, igual que los literales text-[9/10/11px] que oficializan.
  2xs:
    fontSize: "0.6875rem"
  3xs:
    fontSize: "0.625rem"
  4xs:
    fontSize: "0.5625rem"
rounded:
  chip: "0.625rem"
  field: "0.75rem"
  card: "1.25rem"
  panel: "1.75rem"
  canvas: "2rem"
  pill: "9999px"
  # Dentro de `.admin-shell` la misma escala se redefine más corta.
  admin-chip: "0.25rem"
  admin-field: "0.375rem"
  admin-card: "0.5rem"
  admin-panel: "0.625rem"
  admin-canvas: "0.75rem"
spacing:
  "1": "0.5rem"
  "2": "0.75rem"
  "3": "1rem"
  "4": "1.5rem"
  "5": "2rem"
  "6": "3rem"
  "7": "4.5rem"
  "8": "6rem"
  "9": "9rem"
components:
  button-primary:
    backgroundColor: "{colors.admin-primary}"
    textColor: "{colors.admin-bg}"
    rounded: "{rounded.admin-field}"
    padding: "8px 14px"
  button-secondary:
    backgroundColor: "{colors.admin-raised}"
    textColor: "{colors.admin-ink}"
    rounded: "{rounded.admin-field}"
    padding: "8px 14px"
  button-ghost:
    textColor: "{colors.admin-muted}"
    rounded: "{rounded.admin-field}"
    padding: "8px 14px"
  card:
    backgroundColor: "{colors.admin-card}"
    textColor: "{colors.admin-ink}"
    rounded: "{rounded.admin-card}"
    padding: "16px"
  input:
    backgroundColor: "{colors.admin-bg}"
    textColor: "{colors.admin-ink}"
    rounded: "{rounded.admin-field}"
    padding: "8px 12px"
    height: "44px"
  # El texto de la insignia lleva el color de su estado (éxito, aviso, peligro,
  # información); los estados neutros van en `admin-muted` sobre `admin-raised`.
  status-badge:
    textColor: "{colors.admin-muted}"
    rounded: "{rounded.admin-chip}"
---

# Design System: Portafolio de Omar Hernández Rey

## Overview

**Creative North Star: "El Taller del Ingeniero"**

Un banco de trabajo ordenado: superficie oscura, herramientas precisas a la vista y etiquetas técnicas que dicen exactamente qué es cada cosa. Nada está de adorno. El carácter no viene de efectos, sino de la precisión: un titular serif con peso, una etiqueta monoespaciada con tracking amplio, una línea fina teñida que separa sin gritar.

El sistema es denso sin ser apretado. La información manda y el color se reserva para lo que es acción o estado. El panel de administración tiene mundo propio, «La Terminal de Mercado», descrito en su sección al final de este documento: lo que allí se dice sustituye, dentro de `.admin-shell`, a lo que dicen las secciones generales.

El trabajo debe leerse como hecho a mano por un equipo de diseño. Composición, jerarquía y ritmo se deciden caso por caso; no se aplican recetas de plantilla.

**Key Characteristics:**
- Superficie oscura con profundidad dada por dos gradientes radiales fijos y muy tenues, no por imágenes.
- Tres voces tipográficas con papeles separados: serif para titulares, sans para cuerpo y cifras, mono en mayúsculas para etiquetas.
- Separación por líneas finas teñidas del acento, no por cajas pesadas.
- Luz por desenfoque detrás de la superficie, nunca por halo alrededor.
- Diez paletas conmutables; el panel vive aislado en la suya.

## Colors

Un solo acento teal sobre azules casi negros, con una paleta de datos fija y aparte para las gráficas.

### Primary
- **Teal de Instrumento** (`primary`): acciones principales, estado activo, foco, enlaces y la marca de selección. Es el único color con voz propia en la interfaz. Dentro del panel ese mismo token vale **Naranja de Mercado** (`admin-primary`).

### Secondary
- **Teal Profundo** (`accent`) en el sitio público y **Cielo Tenue** (`admin-accent`) en el panel: segundo extremo de los gradientes a 135° y acentos de apoyo. Nunca compite con el primario en la misma pieza.

### Neutral
- **Tinta de Taller** (`background`, `admin-bg`): el lienzo.
- **Banco** (`secondary-background`, `card`, `admin-surface`, `admin-card`, `admin-raised`): superficies escalonadas; cada nivel es apenas más claro que el anterior.
- **Hilo** (`admin-line`): bordes y divisores del panel.
- **Papel** (`text`, `admin-ink`) y **Grafito** (`muted`, `admin-muted`): texto principal y secundario.

### Estado
- `admin-success`, `admin-warning`, `admin-danger`, `admin-info`: solo para comunicar estado, siempre con la tríada texto + borde al 20 % + fondo al 10 % y acompañados de etiqueta.

### Datos
- `chart-1` a `chart-8`: series de gráficas, en orden fijo. Además existen una rampa secuencial de un solo tono (`--chart-seq-1..7`) y una divergente con gris neutro al centro (`--chart-div-*`), definidas en `src/app/globals.css`.

### Named Rules
**La Regla de las Diez Paletas.** Los valores de este archivo son los de la paleta por defecto. El sitio tiene diez, conmutables en tiempo real, y todas viven como variables CSS en `src/app/globals.css`. Todo componente consume el token (`primary`, `accent`, `card-bg`, `admin-*`), nunca un hex literal: un hex quemado rompe las otras nueve.

**La Regla de la Paleta Intocable.** Los valores de las diez paletas no se modifican, no se «mejoran» y no se sustituyen. Son una decisión del propietario.

**La Regla del Color de Datos Fijo.** La paleta de gráficas es la única parte del sistema con color fijo, a propósito: fue calculada y verificada para distinguirse bajo daltonismo y contra la superficie. Las series se asignan en orden, nunca en ciclo; de la novena en adelante se agrupan en «Otros». Los colores de estado no se usan como serie.

**La Regla del Panel Aislado.** Todo lo que vive en `/admin` va dentro de `.admin-shell`, que redefine sus propias variables para que la única paleta clara del sitio no rompa su contraste.

**La Regla de la Pantalla Aislada.** Lo que se pinta en la pantalla de la tablet del robot (el chat y el tablero en reposo) va dentro de `.tablet-pantalla`, que redefine con valores fijos cada token que depende de la paleta: color, familia tipográfica y decorativos. Una pantalla no cambia de color con el sitio, así que se ve igual con las diez paletas. Los componentes siguen consumiendo tokens, sin hex literal, y el texto usa solo los dos tamaños del ámbito (`--pantalla-cuerpo` y `--pantalla-nota`), que suben con la disposición para que el cuerpo quede en 16 px o más ya proyectado en 3D.

## Typography

**Display Font:** Fraunces (con Georgia, serif)
**Body Font:** Manrope (con Segoe UI, Arial, sans-serif)
**Label/Mono Font:** JetBrains Mono (con Courier New, monospace)

**Character:** Una serif con carácter para lo que se lee primero, una sans geométrica y limpia para trabajar, y una mono que etiqueta como lo haría una pegatina de taller. El contraste entre las tres es deliberado y hace el trabajo que en otros sistemas hace el color.

### Hierarchy
- **Display** (Fraunces): titulares del sitio público y títulos de página.
- **Section** (Fraunces 600, fluido de 1.125 a 1.5rem, interlineado 1.15): títulos de sección. En el panel no hay serif: sus títulos van en Manrope.
- **Metric** (Manrope 700, fluido de 1.75 a 2.75rem, interlineado 0.95): la cifra protagonista de una tarjeta. Escala con el ancho para no desbordar a 375 px. Dentro del panel se pinta en JetBrains Mono 600 (ver «La Terminal de Mercado»).
- **Metric-sm** (Manrope 700, fluido de 1.25 a 1.75rem): cifras secundarias.
- **Body** (Manrope, 1rem): texto corrido. En campos de formulario, 16px en móvil y 14px desde `sm`.
- **Label** (Manrope, 0.8125rem): etiquetas de campo y texto de interfaz.
- **Kicker** (JetBrains Mono 600, 0.6875rem, tracking 0.2em, mayúsculas): rótulos sobre títulos y nombres de dato en el sitio público. El panel usa en su lugar el rótulo micro de su sección y nunca lo pone sobre un título.

### Named Rules
**La Regla de los 16 Píxeles.** Ningún campo editable baja de 16px en móvil. Por debajo, Safari en iOS hace zoom al enfocar y descoloca la pantalla.

**La Regla de la Cifra en Tinta.** Los números y las etiquetas van en color de texto, nunca en el color de la serie. La identidad la da la marca de color que los acompaña.

## Layout

Mobile-first en sentido estricto: cada pantalla se compone y se valida a 375 px, luego a 475 (`xs`) y solo al final desde 1024 (`lg`). Puntos de corte: los de Tailwind por defecto más `xs` 475px y `3xl` 1600px.

El panel usa barra lateral fija de 18rem desde `lg`; por debajo, cabecera de 4rem y un cajón lateral de hasta 22rem. Los objetivos táctiles miden al menos 44px. Las tablas no existen en móvil: cada fila se vuelve una tarjeta con título, línea de apoyo y pares etiqueta/valor, y la tabla aparece desde `lg`. Los diálogos entran como hoja inferior en móvil y se centran desde `sm`. Las pestañas se desplazan horizontalmente en lugar de partirse en dos líneas.

El sitio público usa una rejilla editorial de 12 columnas con ancho máximo de 90rem, canal `clamp(1rem, 3vw, 2rem)` y margen `clamp(1.25rem, 5vw, 4rem)`.

## Elevation & Depth

Híbrido de capas tonales y sombra difusa. La profundidad principal es tonal: cada superficie es un paso más clara que la que tiene debajo. La sombra existe pero se hunde, con spread negativo, de modo que la tarjeta parece asentada en la mesa y no flotando.

### Shadow Vocabulary
- **e1** (`0 6px 18px -14px rgb(0 0 0 / 85%)`): controles pequeños, el pulgar de un interruptor.
- **e2** (`0 12px 32px -22px rgb(0 0 0 / 90%)`): burbujas y menús.
- **e3** (`0 18px 45px -32px rgb(0 0 0 / 95%)`): tarjetas. Es la sombra canónica del sistema.
- **e4** (`0 28px 70px -40px rgb(0 0 0 / 95%)`): diálogos y hojas.

### Named Rules
**La Regla de la Luz por Detrás.** La luz se hace con una mancha del acento al 10 % desenfocada (40, 80 o 140px) colocada detrás de la superficie. No se usan sombras de color ni halos alrededor de los elementos.

**Excepción — gráficas del panel.** Brillo (glow) en la serie principal y halo en el último punto, hechos con un filtro SVG sobre `var(--chart-*)` y solo dentro de `src/components/admin/metrics/` (aprobado por Omar, 15 dic). No se extiende a tarjetas, botones ni al sitio público.

## Shapes

Esquinas generosas y consistentes, con una escala corta y nombrada: chip (0.625rem), campo (0.75rem), tarjeta (1.25rem), panel (1.75rem) y lienzo (2rem); píldora completa para insignias y contadores. Los bordes son de un píxel, teñidos: el acento al 20 o 30 % en el sitio público y `admin-line` en el panel.

Dentro del panel la escala nombrada es la misma pero más corta (de 0.25 a 0.75rem) y la píldora queda para puntos de estado e interruptores. `AdminCard` ya usa la escala nombrada; su prop `radius` se conserva sin efecto.

## Components

Precisos y sobrios: contenidos, de líneas finas, con el color reservado para acción y estado. Los valores concretos del panel (radios, superficies, hover) están en «La Terminal de Mercado».

### Buttons
- **Shape:** esquina de campo; peso tipográfico fuerte.
- **Primary:** fondo del primario, texto del color del lienzo, relleno 8px 14px (12px de lado en la talla pequeña) y alto mínimo de 44px. La talla de solo icono es un cuadrado de 44px.
- **Secondary:** superficie apenas levantada con borde `admin-line`; al pasar el cursor sube un paso de superficie.
- **Ghost:** sin fondo ni borde, texto atenuado que se aclara al pasar.
- **Danger:** tríada de estado en rojo; nunca relleno sólido.
- **Focus:** anillo de 2px del primario al 40 %, más el contorno común del panel (ver «Foco» en «La Terminal de Mercado»).

### Cards / Containers
- **Corner Style:** tarjeta; panel para contenedores mayores.
- **Background:** `card-bg` opaco.
- **Shadow Strategy:** e3.
- **Border:** un píxel, `admin-line`.
- **Internal Padding:** 16px en móvil y 20px desde `md`; en `large`, 20 y 28px.

### Inputs / Fields
- **Style:** fondo del lienzo, opaco; borde `admin-line`, esquina de campo, relleno 8px 12px, alto mínimo 44px.
- **Focus:** borde del primario al 60 % más anillo de 2px al 40 %.
- **Error / Disabled:** borde de peligro al 60 % con mensaje que sustituye a la pista; deshabilitado al 50 % de opacidad.

### Chips
- **Style:** chip con punto de color, tríada texto + borde 20 % + fondo 10 %. Los estados neutros (frío, archivado, borrador) van sobre `admin-raised`.
- **State:** el color comunica estado y siempre va con su etiqueta.

### Navigation
- Pestañas con subrayado de 2px del primario sobre el borde del contenedor; la activa en tinta plena, el resto atenuadas. En móvil se desplazan con ajuste por pestaña. Contadores en mono dentro de un chip. Solo la pestaña activa apunta a su panel (`aria-controls`), porque es el único que existe en el documento.

### Visor de proyectos
Tres dispositivos (portátil, tableta, teléfono) con el sitio de cada proyecto funcionando dentro, también al tacto. Vive en `src/components/shared/Card.tsx`. Su geometría está ajustada a mano píxel a píxel. **No se modifica**: ni su marcado, ni sus estilos, ni su escala.

## El panel `/admin`: La Terminal de Mercado

**Creative North Star: "La Terminal de Mercado"**

Decisión de Omar (diciembre de 2026): el panel deja de ser la versión sobria del Taller y tiene mundo propio, el de la pantalla de un operador. Negro casi puro, filetes de un píxel, cifras en monoespaciada tabular y un solo color con voz, el naranja, reservado a la acción. Es una superficie de operación: la ambición se expresa como precisión, jerarquía y densidad legible, nunca como espectáculo.

Todo lo de esta sección vale **solo dentro de `.admin-shell`** y sustituye allí a las secciones generales. El sitio público y sus diez paletas no cambian.

### Color
- **Superficies**, de abajo arriba: lienzo `admin-bg` (#06080b) → barra `admin-surface` (#0a0d11, cabeceras de tabla y de panel) → tarjeta `card-bg` (#0e1217) → realce `admin-raised` (#151a21, controles, relleno neutro y hover). Los separa el hilo `admin-line` (#222a35).
- **Texto**: tinta `admin-ink` (#eef2f6) y grafito `admin-muted` (#8b97a6). El grafito va siempre al 100 % de opacidad: da 6.3:1 sobre la tarjeta, 5.9:1 sobre el realce y 4.9:1 sobre el hilo; rebajarlo lo saca del mínimo de 4.5:1.
- **Naranja de Mercado** (`primary`, #f7931a): la acción primaria, el foco, la selección y el elemento activo de la navegación. El texto sobre naranja es el del lienzo (#06080b). Una sola acción primaria por vista.
- **Cielo Tenue** (`accent`, #7dd3fc): apoyo; nunca compite con el naranja en la misma pieza.
- **Estado**: `admin-success` (#34d399), `admin-warning` (#facc15), `admin-danger` (#fb7185), `admin-info` (#60a5fa). El aviso es amarillo a propósito, para no confundirse con el naranja de acción.
- **Datos**: `chart-1` a `chart-8`, sin cambios. Ejes en `chart-axis` y rejilla en `chart-grid`.

**La Regla de la Superficie Propia.** En el panel no hay velos: nada de `bg-white/*` ni `bg-black/*` como relleno o hover (la única excepción es el telón del diálogo). Lo que descansa va en `admin-raised`; lo que se enciende sobre una tarjeta, en `admin-raised/60`; lo que se enciende sobre un realce, en `admin-line/70`.

### Tipografía
- **Dos voces.** Manrope para todo el texto y todos los títulos; JetBrains Mono solo para cifras, identificadores y código (`admin-num`, `text-metric`, `text-metric-sm` y las columnas `align: 'right'` de `DataTable`). El texto corrido nunca va en monoespaciada.
- **Rótulo micro**: `text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted` (o `font-mono-label`). Sirve para cabeceras de columna y nombres de dato. No se pone sobre un título.
- **Mínimo 11px** (`text-2xs`). Los pasos `3xs` y `4xs` no se usan en el panel. Vale también para el texto dibujado en SVG: etiquetas de eje, marcas de fecha y el chip de variación van a 11px.
- **Cifras protagonistas** (`text-metric`, `text-metric-sm`): JetBrains Mono 600 con -0.04em. Cuando el valor de un indicador es texto («TypeScript», «Sin datos») vuelve a Manrope.
- **Cifras tabulares** en todo el panel (`tabular-nums` heredado), para que las columnas comparen.

### Forma y profundidad
- **Radios cortos**: chip 0.25rem, campo 0.375rem, tarjeta 0.5rem, panel 0.625rem, lienzo 0.75rem. Píldora solo para puntos de estado e interruptores.
- **Elevación casi plana**: e1 `0 1px 1px`, e2 `0 2px 6px -2px`, e3 `0 4px 14px -8px`, e4 `0 16px 40px -16px`. La profundidad la dan los pasos de superficie y los filetes, no la sombra.
- Sin cristal, sin desenfoque decorativo, sin degradados, sin `hover:scale`. La excepción de brillo de las gráficas sigue vigente y sigue limitada a `src/components/admin/metrics/`.
- **Foco**: todo lo que recibe el foco por teclado dentro del panel lleva un contorno de 2px del primario al 75 %, separado 2px. Es una regla de `.admin-shell`, no de cada componente, así que ninguno puede quedarse sin él; botones y campos le suman su anillo al 40 %.

### Composición
Contenedor de página `space-y-4 lg:space-y-5`. Tres formas cubren el panel, y su referencia viva está en `/lab-panel` (solo en desarrollo, con datos rotulados como de prueba):

- **Lista**: `PageHeader` con la acción principal → `KpiStrip` (solo si hay indicadores reales) → `FilterBar` → `DataTable` con `Pagination` en su pie.
- **Formulario**: `PageHeader` con vuelta → una sola `AdminCard` grande → `FormSection`s (título a la izquierda y campos a la derecha desde `lg`; apilados por debajo) → `FormActions`.
- **Detalle**: `PageHeader` con vuelta, estado en la descripción y acciones a la derecha → dos columnas desde `lg`: contenido en `Panel`es a la izquierda, ficha (`DetailList`) y controles a la derecha.

Un `Panel` no se anida en otro ni en una `AdminCard`. Un dato ausente se dice («Sin dato»), no se rellena.

### KPI y gráficas
- **Tira de KPI**: de 4 a 6 `StatCard` en un `KpiStrip`, cada una con contexto real. La variación (`ChipVariacion`, un chip de esquina corta) solo aparece cuando existe la base de comparación; sin ella se dice que no la hay.
- **Gráficas de terminal**, SVG a mano: línea de 2px con área y brillo, último valor marcado sobre el eje, cruz de lectura con etiquetas en ambos ejes, velas semanales, mapa de calor y barras. La gráfica principal no repite la cifra de su KPI.
- **Una gráfica no se pinta a un ancho supuesto**: reserva su alto y aparece cuando ha medido su contenedor.
- **Las velas declaran su escala**: resumen commits diarios de cada bloque de 7 días, no totales semanales.
- **Nada de «en vivo»**: el panel lee métricas preagregadas. No hay indicadores de directo, tickers ni variaciones sin comparación.
- Una ventana parcial de datos (los últimos N registros) se rotula como tal y no se grafica como periodo completo.

## Do's and Don'ts

### Do:
- **Do** consumir siempre tokens de color (`primary`, `accent`, `card-bg`, `admin-*`, `chart-*`).
- **Do** componer primero a 375 px y validar ahí antes de pensar en escritorio.
- **Do** usar los primitivos de `src/components/admin/ui/` (importados desde su `index.ts`) antes de crear uno nuevo.
- **Do** usar la escala nombrada de radio (`rounded-card`, `rounded-field`…) y de elevación (`shadow-e1`…`shadow-e4`).
- **Do** dar a cada objetivo táctil al menos 44px.
- **Do** mostrar solo cifras que vengan de la base de datos o de GitHub.
- **Do** acompañar todo color de estado o de serie con una etiqueta de texto.

### Don't:
- **Don't** escribir un hex literal en un componente.
- **Don't** cambiar ningún valor de las diez paletas.
- **Don't** tocar `src/components/shared/Card.tsx` más allá de su fuente de datos.
- **Don't** usar `src/components/ui/Button.tsx`: fija un azul ajeno al sistema.
- **Don't** usar halos ni sombras de color para iluminar.
- **Don't** mostrar tablas con desplazamiento horizontal en móvil.
- **Don't** ciclar los colores de serie ni reutilizar un color de estado como serie.
- **Don't** mostrar datos de ejemplo, inventados o de relleno.
- **Don't** usar en el panel velos blancos o negros, tarjetas anidadas, un rótulo sobre un título ni texto por debajo de 11px.
