/**
 * Las fuentes de `next/font` llegan al elemento que las consume.
 *
 * `globals.css` construye las familias en `:root`
 * (`--main-font-family: var(--font-body), …`), es decir, en `<html>`. Las
 * variables `--font-*` las crea `next/font` en el elemento que recibe su clase
 * `.variable`. Mientras esa clase estuvo solo en `<body>`, `--font-body` no
 * existía en `<html>`: la declaración quedaba «inválida en tiempo de valor
 * calculado», el navegador la descartaba sin avisar y todo el texto de cuerpo
 * del sitio salía en la fuente por defecto (Times New Roman), en las diez
 * paletas y en producción.
 *
 * `css-variables-definidas.test.ts` no lo veía porque trata `--font-*` como
 * variables externas. Esta prueba cubre justo ese hueco.
 */
import fs from 'fs';
import path from 'path';

const RAIZ = path.join(__dirname, '..', '..');
const leer = (...partes: string[]): string =>
  fs.readFileSync(path.join(RAIZ, ...partes), 'utf8');

/** Comentarios fuera: una variable citada en una explicación no es un uso. */
function sinComentarios(texto: string): string {
  return texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

// Sin comentarios: los del layout citan `<html>` y `<body>` al explicarlo.
const layout = sinComentarios(leer('src', 'app', 'layout.tsx'));
const css = sinComentarios(leer('src', 'app', 'globals.css'));
const tailwind = sinComentarios(leer('tailwind.config.js'));

/** `const fraunces = Fraunces({ variable: "--font-display", … })` */
function fuentesDeclaradas(): Map<string, string> {
  const fuentes = new Map<string, string>();
  const patron =
    /const\s+(\w+)\s*=\s*\w+\(\{[\s\S]*?variable:\s*["'](--font-[a-z0-9-]+)["']/g;
  for (const m of layout.matchAll(patron)) fuentes.set(m[1], m[2]);
  return fuentes;
}

/** El `className` de la etiqueta de apertura de un elemento del layout. */
function claseDe(etiqueta: 'html' | 'body'): string {
  const apertura = layout.match(new RegExp(`<${etiqueta}\\b[\\s\\S]*?>`));
  return apertura ? apertura[0] : '';
}

function variablesDeFuenteUsadas(texto: string): Set<string> {
  return new Set(
    [...texto.matchAll(/var\(\s*(--font-[a-z0-9-]+)/g)].map((m) => m[1]),
  );
}

describe('fuentes de next/font', () => {
  const fuentes = fuentesDeclaradas();
  const variables = new Set(fuentes.values());

  it('encuentra las tres fuentes del sistema (la prueba no está vacía)', () => {
    expect([...variables].sort()).toEqual([
      '--font-body',
      '--font-display',
      '--font-mono',
    ]);
    expect(claseDe('html')).toMatch(/^<html\b/);
  });

  it('cada fuente pone su variable en <html>, donde :root la consume', () => {
    const html = claseDe('html');
    const ausentes = [...fuentes.keys()].filter(
      (nombre) => !html.includes(`${nombre}.variable`),
    );
    expect(ausentes).toEqual([]);
  });

  it(':root construye las familias con esas variables', () => {
    const raiz = css.match(/:root\s*\{([\s\S]*?)\n\}/);
    expect(raiz).not.toBeNull();
    const usadasEnRaiz = variablesDeFuenteUsadas(raiz![1]);
    expect(usadasEnRaiz.size).toBeGreaterThan(0);
    for (const v of usadasEnRaiz) expect(variables.has(v)).toBe(true);
  });

  it('ninguna var(--font-*) apunta a una fuente que no se carga', () => {
    const huerfanas: string[] = [];
    const origenes: Array<[string, string]> = [
      ['src/app/globals.css', css],
      ['tailwind.config.js', tailwind],
    ];
    for (const [archivo, texto] of origenes) {
      for (const v of variablesDeFuenteUsadas(texto)) {
        if (!variables.has(v)) huerfanas.push(`${v}  ←  ${archivo}`);
      }
    }
    expect(huerfanas).toEqual([]);
  });

  it('las utilidades font-sans y font-mono de Tailwind usan las familias del sistema', () => {
    const bloque = tailwind.match(/fontFamily:\s*\{([\s\S]*?)\n\s*\},/);
    expect(bloque).not.toBeNull();
    expect(bloque![1]).toMatch(/sans:[\s\S]*?var\(--main-font-family\)/);
    expect(bloque![1]).toMatch(/mono:[\s\S]*?var\(--mono-font-family\)/);
  });
});
