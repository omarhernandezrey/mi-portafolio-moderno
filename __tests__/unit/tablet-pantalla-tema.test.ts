/**
 * Tema fijo de la pantalla de la tablet del robot (`.tablet-pantalla`).
 *
 * La tablet es una pantalla física dentro de la escena 3D: su aspecto no puede depender de la paleta
 * que el visitante tenga activa en el sitio. Igual que `.admin-shell` hace para el panel, el ámbito
 * `.tablet-pantalla` redefine con valores fijos todos los tokens que cambian con `:root.paletteN`.
 *
 * Es un test estático sobre el texto de src/app/globals.css (jsdom no carga la hoja de estilos).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { contraste, mezclar, type Color } from '@/lib/robot/tablero/color';

const cssCrudo = readFileSync(join(__dirname, '..', '..', 'src/app/globals.css'), 'utf8');
/** Sin comentarios: una palabra dentro de un comentario no debe contar como declaración. */
const css = cssCrudo.replace(/\/\*[\s\S]*?\*\//g, '');

const normalizar = (texto: string): string => texto.replace(/\s+/g, ' ').replace(/'/g, '"').trim();

function bloque(selector: string): string {
  const inicio = css.indexOf(`${selector} {`);
  if (inicio === -1) throw new Error(`No se encontró ${selector} en globals.css`);
  return css.slice(inicio, css.indexOf('}', inicio));
}

function valor(cuerpo: string, variable: string): string | undefined {
  const m = cuerpo.match(new RegExp(`${variable}:\\s*([^;]+);`));
  return m?.[1].trim();
}

/** Propiedades personalizadas declaradas en un cuerpo, con su valor. */
function declaraciones(cuerpo: string): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const m of cuerpo.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) mapa.set(m[1], m[2].trim());
  return mapa;
}

/** Cuerpos de todas las reglas cuyo selector casa con la expresión (sin llaves anidadas). */
function cuerposDe(selector: RegExp): string[] {
  const cuerpos: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (selector.test((m[1].split(';').pop() ?? '').trim())) cuerpos.push(m[2]);
  return cuerpos;
}

/** Tokens que cambian con la paleta activa, más los de `:root` que se derivan de ellos. */
function tokensQueDependenDeLaPaleta(): Set<string> {
  const conjunto = new Set<string>();
  for (const cuerpo of cuerposDe(/^:root\.palette\d+$/)) for (const nombre of declaraciones(cuerpo).keys()) conjunto.add(nombre);
  const raiz = new Map<string, string>();
  for (const cuerpo of cuerposDe(/^:root$/)) for (const [nombre, v] of declaraciones(cuerpo)) raiz.set(nombre, v);
  let crecio = true;
  while (crecio) {
    crecio = false;
    for (const [nombre, v] of raiz) {
      if (conjunto.has(nombre)) continue;
      const referencias = [...v.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
      if (referencias.some((r) => conjunto.has(r))) {
        conjunto.add(nombre);
        crecio = true;
      }
    }
  }
  return conjunto;
}

const PANTALLA: Record<string, string> = {
  '--background-color': '#0d131a',
  '--secondary-background-color': '#1c2731',
  '--card-bg-color': '#1c2731',
  '--white-color': '#fff',
  '--text-color': '#e5e7eb',
  '--muted-color': '#b8bfca',
  '--primary-color': '#00cba9',
  '--accent-color': '#00a086',
  '--error-color': '#fb7185',
  '--primary-hover-color': 'color-mix(in srgb, var(--primary-color) 85%, #000)',
  '--accent-hover-color': 'color-mix(in srgb, var(--accent-color) 85%, #000)',
  '--inner-circle-bg-color': '#00cba9',
  '--inner-circle-text-color': '#0d131a',
  '--item-title-color-palette2': '#00cba9',
  '--loading-text-color-palette2': '#00cba9',
  '--loadmore-bg-color': '#1c2731',
  '--loadmore-border-color': '#00cba9',
  '--loadmore-hover-bg-color': '#142029',
  '--site-ink-soft': 'color-mix(in srgb, var(--text-color) 80%, var(--background-color))',
  '--site-ink-faint': 'color-mix(in srgb, var(--text-color) 66%, var(--background-color))',
  '--site-accent-ink': 'var(--primary-color)',
  '--site-on-primary': 'var(--background-color)',
  '--site-line': 'color-mix(in srgb, var(--primary-color) 14%, transparent)',
  '--site-line-strong': 'color-mix(in srgb, var(--primary-color) 30%, transparent)',
  '--site-surface': 'color-mix(in srgb, var(--card-bg-color) 60%, var(--background-color))',
  '--bold-gradient': 'none',
  '--gold-gradient': 'none',
  '--leaf-shadow': 'none',
  '--neon-glow': 'none',
  '--neon-text-glow': 'none',
  '--royal-glow': 'none',
  '--sunset-gradient': 'none',
  '--wave-shadow': 'none',
  '--main-font-family': 'var(--font-body), "Segoe UI", system-ui, sans-serif',
  '--heading-font-family': 'var(--font-body), "Segoe UI", system-ui, sans-serif',
  '--mono-font-family': 'var(--font-mono), ui-monospace, "Courier New", monospace',
  '--pantalla-cuerpo': '17px',
  '--pantalla-nota': '13px',
  '--campo-min': '48px',
  '--campo-relleno': 'max(4px, calc((var(--campo-min) - 2px) / 2 - var(--pantalla-cuerpo) * 0.65))',
  '--campo-lineas': '1',
};

describe('el tema fijo de la pantalla de la tablet no deja pasar la paleta del sitio', () => {
  it('redefine cada token que cambia con la paleta (cierre transitivo sobre :root)', () => {
    const tokens = tokensQueDependenDeLaPaleta();
    expect(tokens.has('--primary-color')).toBe(true);
    expect(tokens.size).toBeGreaterThanOrEqual(20);
    const declarados = declaraciones(bloque('.tablet-pantalla'));
    const faltan = [...tokens].filter((t) => !declarados.has(t)).sort();
    expect(faltan).toEqual([]);
  });
});

describe('el tema fijo de la pantalla de la tablet conserva sus valores exactos', () => {
  it('.tablet-pantalla', () => {
    const cuerpo = bloque('.tablet-pantalla');
    for (const [variable, esperado] of Object.entries(PANTALLA)) {
      const real = valor(cuerpo, variable);
      expect({ variable, valor: real === undefined ? undefined : normalizar(real) }).toEqual({
        variable,
        valor: normalizar(esperado),
      });
    }
  });
});

describe('contraste WCAG de los pares reales de la pantalla de la tablet', () => {
  const aColor = (texto: string): Color => {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(texto.trim());
    if (!m) throw new Error(`No es un color hex: ${texto}`);
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };
  /** `color` con opacidad `alfa` pintado sobre `fondo` opaco. */
  const componer = (color: Color, alfa: number, fondo: Color): Color => mezclar(fondo, color, alfa);

  /** Colores del bloque (nunca constantes del test). */
  const leer = () => {
    const cuerpo = bloque('.tablet-pantalla');
    const token = (nombre: string): Color => {
      const v = valor(cuerpo, nombre);
      if (v === undefined) throw new Error(`${nombre} no está en .tablet-pantalla`);
      return aColor(v);
    };
    return {
      P: token('--background-color'),
      S: token('--secondary-background-color'),
      texto: token('--text-color'),
      apagado: token('--muted-color'),
      primario: token('--primary-color'),
      error: token('--error-color'),
    };
  };
  type Colores = ReturnType<typeof leer>;

  const CASOS: Array<[string, (c: Colores) => [Color, Color], number]> = [
    ['texto sobre la pantalla', (c) => [c.texto, c.P], 4.5],
    ['texto sobre la burbuja y el campo', (c) => [c.texto, c.S], 4.5],
    ['apagado (notas) sobre la pantalla', (c) => [c.apagado, c.P], 4.5],
    ['apagado (placeholder y «Enviar» deshabilitado) sobre la superficie', (c) => [c.apagado, c.S], 4.5],
    ['primario (título, enlace) sobre la pantalla', (c) => [c.primario, c.P], 4.5],
    ['primario (título, enlace) sobre la superficie', (c) => [c.primario, c.S], 4.5],
    ['pantalla como texto sobre primario (burbuja del visitante y «Enviar»)', (c) => [c.P, c.primario], 4.5],
    ['pantalla como texto sobre primario al 90 % (hover de «Enviar»)', (c) => [c.P, componer(c.primario, 0.9, c.P)], 4.5],
    ['error sobre la pantalla', (c) => [c.error, c.P], 4.5],
    ['error sobre la superficie', (c) => [c.error, c.S], 4.5],
    ['contorno del campo (apagado al 60 %) frente a la pantalla', (c) => [componer(c.apagado, 0.6, c.S), c.P], 3],
    ['contorno del campo (apagado al 60 %) frente a la superficie', (c) => [componer(c.apagado, 0.6, c.S), c.S], 3],
    ['anillo de foco (primario) frente a la pantalla', (c) => [c.primario, c.P], 3],
    ['anillo de foco (primario) frente a la superficie', (c) => [c.primario, c.S], 3],
  ];

  it.each(CASOS)('%s', (_nombre, pares, minimo) => {
    const [a, b] = pares(leer());
    expect(contraste(a, b)).toBeGreaterThanOrEqual(minimo);
  });
});

describe('declaraciones del ámbito .tablet-pantalla', () => {
  it('fija esquema oscuro, fuente, color de texto y cursor; no pinta fondo propio', () => {
    const cuerpo = normalizar(bloque('.tablet-pantalla'));
    expect(cuerpo).toMatch(/(?<![-\w])color-scheme\s*:\s*dark\s*;/);
    expect(cuerpo).toMatch(/(?<![-\w])font-family\s*:\s*var\(--main-font-family\)\s*;/);
    expect(cuerpo).toMatch(/(?<![-\w])color\s*:\s*var\(--text-color\)\s*;/);
    expect(cuerpo).toMatch(/(?<![-\w])caret-color\s*:\s*var\(--primary-color\)\s*;/);
    // El fondo lo pone el diálogo con `bg-background`; el ámbito solo redefine tokens.
    expect(cuerpo).not.toMatch(/(?<![-\w])background(-color)?\s*:/);
  });
});

const HORIZONTAL = String.raw`\.tablet-pantalla\[data-orientacion=["']horizontal["']\]`;
const regla = new RegExp(`${HORIZONTAL}\\s*\\{([^{}]*)\\}`, 'g');
const media = new RegExp(
  // «No táctil» escrito como «fino o ninguno»: `not (pointer: coarse)` es de Media Queries 4 y un navegador
  // que no lo entienda descartaría la regla entera.
  String.raw`@media\s*\(\s*min-width\s*:\s*1024px\s*\)\s*and\s*\(\s*pointer\s*:\s*fine\s*\)\s*,\s*` +
    String.raw`\(\s*min-width\s*:\s*1024px\s*\)\s*and\s*\(\s*pointer\s*:\s*none\s*\)\s*\{\s*` +
    `${HORIZONTAL}\\s*\\{([^{}]*)\\}\\s*\\}`,
);
/** Con ratón (puntero fino) el campo baja su alto mínimo. */
const conRaton = /@media\s*\(\s*pointer\s*:\s*fine\s*\)\s*\{\s*\.tablet-pantalla\s*\{([^{}]*)\}\s*\}/;

/**
 * Evalúa en px una expresión de longitudes de CSS: números, `px`, `+ - * /`, paréntesis, `calc`, `max`, `min`
 * y `var(--x)` resuelta con `variables`. Solo lo que usan las medidas del campo.
 */
function evaluar(expresion: string, variables: Map<string, string>): number {
  const fuente = expresion.replace(/\s+/g, '');
  let i = 0;
  const fallo = (): never => {
    throw new Error(`No se pudo evaluar «${expresion}» en la posición ${i}`);
  };
  const suma = (): number => {
    let v = producto();
    while (fuente[i] === '+' || fuente[i] === '-') {
      const operador = fuente[i];
      i += 1;
      const d = producto();
      v = operador === '+' ? v + d : v - d;
    }
    return v;
  };
  const producto = (): number => {
    let v = atomo();
    while (fuente[i] === '*' || fuente[i] === '/') {
      const operador = fuente[i];
      i += 1;
      const d = atomo();
      v = operador === '*' ? v * d : v / d;
    }
    return v;
  };
  const cierra = (): void => {
    if (fuente[i] !== ')') fallo();
    i += 1;
  };
  const atomo = (): number => {
    const resto = fuente.slice(i);
    const variable = /^var\((--[\w-]+)\)/.exec(resto);
    if (variable) {
      i += variable[0].length;
      const declarado = variables.get(variable[1]);
      if (declarado === undefined) throw new Error(`Variable sin definir: ${variable[1]}`);
      return evaluar(declarado, variables);
    }
    const funcion = /^(calc|max|min)\(/.exec(resto);
    if (funcion) {
      i += funcion[0].length;
      const argumentos = [suma()];
      while (fuente[i] === ',') {
        i += 1;
        argumentos.push(suma());
      }
      cierra();
      if (funcion[1] === 'max') return Math.max(...argumentos);
      if (funcion[1] === 'min') return Math.min(...argumentos);
      return argumentos[0];
    }
    if (fuente[i] === '(') {
      i += 1;
      const v = suma();
      cierra();
      return v;
    }
    const numero = /^\d+(\.\d+)?(px)?/.exec(resto);
    if (!numero) return fallo();
    i += numero[0].length;
    return parseFloat(numero[0]);
  };
  const resultado = suma();
  if (i !== fuente.length) fallo();
  return resultado;
}

describe('tamaños de texto de la pantalla de la tablet por modo (en px)', () => {
  it('en horizontal el cuerpo pasa a 18 px y la nota no se redefine', () => {
    const m = media.exec(css);
    const fueraDeMedia = [...css.matchAll(regla)].find((r) => !m || r.index < m.index || r.index >= m.index + m[0].length);
    expect(fueraDeMedia).toBeDefined();
    const cuerpo = normalizar(fueraDeMedia?.[1] ?? '');
    expect(cuerpo).toMatch(/--pantalla-cuerpo\s*:\s*18px\s*;/);
    expect(cuerpo).not.toContain('--pantalla-nota');
  });

  it('con ratón y pantalla ancha (≥ 1024 px, no táctil) sube a 24 px y 16 px, después de la regla horizontal', () => {
    const m = media.exec(css);
    expect(m).not.toBeNull();
    const cuerpo = normalizar(m?.[1] ?? '');
    expect(cuerpo).toMatch(/--pantalla-cuerpo\s*:\s*24px\s*;/);
    expect(cuerpo).toMatch(/--pantalla-nota\s*:\s*16px\s*;/);
    const plana = [...css.matchAll(regla)].find((r) => !m || r.index < m.index || r.index >= m.index + m[0].length);
    expect(plana).toBeDefined();
    expect(m!.index).toBeGreaterThan(plana!.index);
  });
});

describe('medidas del campo de texto de la pantalla de la tablet', () => {
  // Viven en la hoja, con el resto del tema, y no en clases del componente: `css-variables-definidas.test.ts`
  // solo da por definida una variable que declara una hoja o un objeto de estilo.
  const componente = readFileSync(join(__dirname, '..', '..', 'src/components/robot/chat/ChatTablet.tsx'), 'utf8');
  /** El alto del campo, tal como lo escribe el componente: `h-[calc(…)]`. */
  const formulaDelAlto = /['"\s]h-\[(calc\([^\]\s'"]+\))\]/.exec(componente)?.[1];

  const capa = (cuerpo: string | undefined): Map<string, string> => {
    if (cuerpo === undefined) throw new Error('Falta una regla del ámbito .tablet-pantalla');
    return declaraciones(cuerpo);
  };
  const base = () => capa(bloque('.tablet-pantalla'));
  const horizontal = () => {
    const m = media.exec(css);
    return capa([...css.matchAll(regla)].find((r) => !m || r.index < m.index || r.index >= m.index + m[0].length)?.[1]);
  };
  const escritorio = () => capa(media.exec(css)?.[1]);
  const raton = () => capa(conRaton.exec(css)?.[1]);

  /** Las capas se aplican en orden, como la cascada: la última declaración gana. */
  const medir = (capas: Map<string, string>[], renglones = 1) => {
    const variables = new Map<string, string>();
    for (const c of capas) for (const [nombre, v] of c) variables.set(nombre, v);
    variables.set('--campo-lineas', String(renglones));
    return {
      minimo: evaluar('var(--campo-min)', variables),
      relleno: evaluar('var(--campo-relleno)', variables),
      cuerpo: evaluar('var(--pantalla-cuerpo)', variables),
      alto: evaluar(formulaDelAlto ?? '', variables),
    };
  };

  it('el componente toma de la hoja el alto mínimo, el relleno y el renglón de 1,3 de su fórmula', () => {
    expect(formulaDelAlto).toBeDefined();
    expect(formulaDelAlto).toContain('var(--campo-lineas)*var(--pantalla-cuerpo)*1.3');
    expect(componente).toMatch(/['"\s]min-h-\[var\(--campo-min\)\]/);
    expect(componente).toMatch(/['"\s]py-\[var\(--campo-relleno\)\]/);
    // El 1,3 de la fórmula es el interlineado del propio campo.
    expect(componente).toMatch(/!text-\[length:var\(--pantalla-cuerpo\)\] leading-\[1\.3\]/);
  });

  it('con un renglón el campo mide 48 px en táctil (pasa de 44 con margen) en las tres disposiciones', () => {
    const disposiciones = [
      { nombre: 'teléfono en vertical', capas: [base()], cuerpo: 17 },
      { nombre: 'teléfono apaisado', capas: [base(), horizontal()], cuerpo: 18 },
      { nombre: 'escritorio sin puntero fino', capas: [base(), horizontal(), escritorio()], cuerpo: 24 },
    ];
    for (const { nombre, capas, cuerpo } of disposiciones) {
      const m = medir(capas);
      expect({ nombre, cuerpo: m.cuerpo, minimo: m.minimo }).toEqual({ nombre, cuerpo, minimo: 48 });
      // El relleno sale de la fórmula, no del tope de 4 px: por eso el alto cae exacto en el mínimo.
      expect(m.relleno).toBeGreaterThan(4);
      expect(m.alto).toBeCloseTo(48, 5);
    }
  });

  it('con ratón nunca queda por debajo de 36 px, y cada renglón de más suma un renglón de texto', () => {
    const disposiciones = [
      [base(), raton()],
      [base(), raton(), horizontal()],
      [base(), raton(), horizontal(), escritorio()],
    ];
    for (const capas of disposiciones) {
      const uno = medir(capas);
      expect(uno.minimo).toBe(36);
      expect(uno.relleno).toBeGreaterThanOrEqual(4);
      expect(uno.alto).toBeGreaterThanOrEqual(36 - 1e-6);
      // Mientras el relleno no toque su tope, el alto es exactamente el mínimo.
      if (uno.relleno > 4) expect(uno.alto).toBeCloseTo(36, 5);
      expect(medir(capas, 3).alto - uno.alto).toBeCloseTo(2 * uno.cuerpo * 1.3, 5);
    }
  });

  it('con ratón (puntero fino) el alto mínimo baja a 36 px, después de la regla base', () => {
    const m = conRaton.exec(css);
    expect(m).not.toBeNull();
    expect(normalizar(m?.[1] ?? '')).toMatch(/^--campo-min\s*:\s*36px\s*;$/);
    expect(m!.index).toBeGreaterThan(css.indexOf('.tablet-pantalla {'));
  });
});

describe('reglas acompañantes del ámbito .tablet-pantalla', () => {
  it('define el color de la selección de texto', () => {
    expect(css).toMatch(/\.tablet-pantalla\s+::selection\s*\{[^{}]+\}/);
  });

  it('define el color de las barras de desplazamiento en todo el ámbito', () => {
    const cuerpos = cuerposDe(/^\.tablet-pantalla(\s*,\s*\.tablet-pantalla\s+\*|\s+\*)$/);
    expect(cuerpos.some((c) => /(?<![-\w])scrollbar-color\s*:/.test(c))).toBe(true);
  });
});

describe('aislamiento de la pantalla de la tablet frente a las reglas globales', () => {
  /** Selectores de toda regla cuyo bloque repinta `color` con el cursor encima. */
  function selectoresDeHoverGlobal(): string[] {
    const reglas = cssCrudo.match(/[^{}]+\{[^{}]*\}/g) ?? [];
    return reglas
      .map((regla) => {
        const [selector, cuerpo] = regla.split('{');
        return { selector: selector.replace(/\/\*[\s\S]*?\*\//g, '').trim(), cuerpo };
      })
      .filter(({ selector }) => /(^|,)\s*(a|button):hover/.test(selector))
      .filter(({ cuerpo }) => /(^|[;\s])color\s*:/.test(cuerpo))
      .flatMap(({ selector }) => selector.split(',').map((s) => s.trim()));
  }

  it('la regla global de hover excluye a la tablet y sigue excluyendo al panel', () => {
    const selectores = selectoresDeHoverGlobal();
    expect(selectores.length).toBeGreaterThan(0);
    for (const selector of selectores) {
      expect(selector).toContain(':not(:where(.tablet-pantalla *))');
      expect(selector).toContain(':not(:where(.admin-shell *))');
    }
  });

  it('la exclusión no sube la especificidad: no usa `:not(.tablet-pantalla …)` a secas', () => {
    for (const selector of selectoresDeHoverGlobal()) {
      expect(selector).not.toMatch(/:not\(\.tablet-pantalla/);
    }
  });

  it('en ≤ 375 px los títulos h1, h2 y h3 de la tablet no reciben el tamaño global con !important', () => {
    const inicio = css.indexOf('@media (max-width: 375px) {');
    expect(inicio).not.toBe(-1);
    let profundidad = 0;
    let fin = inicio;
    for (let i = css.indexOf('{', inicio); i < css.length; i++) {
      if (css[i] === '{') profundidad++;
      if (css[i] === '}' && --profundidad === 0) {
        fin = i;
        break;
      }
    }
    const cuerpoMedia = css.slice(css.indexOf('{', inicio) + 1, fin);
    const selectores = [...cuerpoMedia.matchAll(/([^{}]+)\{[^{}]*\}/g)]
      .map((m) => m[1].trim())
      // `main` limita la regla a la portada y /sobre-mi con `:has(#hero, #trayectoria)`.
      .filter((s) => /^html:not\(:has\(\.admin-root\)\)(?::has\([^)]*\))?\s+h[123]/.test(s));
    expect(selectores).toHaveLength(3);
    for (const selector of selectores) expect(selector).toContain(':not(:where(.tablet-pantalla *))');
  });
});
