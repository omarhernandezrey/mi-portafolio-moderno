/**
 * @jest-environment jsdom
 */

/**
 * Primitivos del sitio público (`site-*`).
 *
 * Dos contratos:
 *  1. Los encabezados compartidos no inventan marcado: un solo titular con la
 *     etiqueta pedida, y ni rótulo ni dato lateral si no se les pasa.
 *  2. La capa `site-*` de `globals.css` no trae color propio y sus tintas
 *     derivadas llegan a 4.5:1 en las DIEZ paletas. La clara y la púrpura
 *     tienen un primario que no alcanza ese contraste; si alguien quita su
 *     excepción, el botón primario y los rótulos vuelven a ser ilegibles ahí.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, cleanup } from '@testing-library/react';
import SectionHeading from '@/components/shared/SectionHeading';
import PageHeader from '@/components/shared/PageHeader';

afterEach(cleanup);

describe('SectionHeading', () => {
  it('pinta el titular con la etiqueta pedida y nada más si no hay rótulo ni dato', () => {
    const { container } = render(<SectionHeading title="Proyectos" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Proyectos' })).toBeTruthy();
    expect(container.querySelector('.site-kicker')).toBeNull();
    expect(container.querySelector('.site-lead')).toBeNull();
    expect(container.querySelector('.site-heading__meta')).toBeNull();
  });

  it('pinta rótulo, entradilla y dato cuando se le pasan', () => {
    const { container } = render(
      <SectionHeading
        as="h3"
        id="educacion"
        kicker="Educación"
        title="Trayectoria"
        lead="Cursos y certificados."
        meta="172 cursos"
      />,
    );
    const titular = screen.getByRole('heading', { level: 3, name: 'Trayectoria' });
    expect(titular.id).toBe('educacion');
    expect(container.querySelector('.site-kicker')?.textContent).toBe('Educación');
    expect(container.querySelector('.site-lead')?.textContent).toBe('Cursos y certificados.');
    expect(container.querySelector('.site-heading__meta')?.textContent).toBe('172 cursos');
  });

  it('el rótulo no es un encabezado: no roba el lugar del titular', () => {
    render(<SectionHeading kicker="Conóceme" title="Sobre mí" />);
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });
});

describe('PageHeader', () => {
  it('pinta exactamente un h1 con el título que recibe', () => {
    render(
      <PageHeader title="Preguntas frecuentes" lead="Respuestas claras.">
        <a href="#contacto">Hablemos</a>
      </PageHeader>,
    );
    const titulares = screen.getAllByRole('heading');
    expect(titulares).toHaveLength(1);
    expect(titulares[0].tagName).toBe('H1');
    expect(titulares[0].textContent).toBe('Preguntas frecuentes');
    expect(screen.getByRole('link', { name: 'Hablemos' })).toBeTruthy();
  });

  it('sin acciones no deja un contenedor vacío', () => {
    const { container } = render(<PageHeader title="Privacidad" />);
    expect(container.querySelector('.site-page-header__actions')).toBeNull();
  });
});

// ── La capa CSS ──────────────────────────────────────────────────────────

const css = fs.readFileSync(
  path.join(__dirname, '..', '..', 'src', 'app', 'globals.css'),
  'utf8',
);

function capaSite(): string {
  const inicio = css.indexOf('SITIO PÚBLICO — primitivos `site-*`');
  const fin = css.indexOf('\nbody {\n  background-color: var(--background-color);');
  if (inicio === -1 || fin === -1 || fin < inicio) {
    throw new Error('No se encontró la capa site-* en globals.css');
  }
  return css.slice(inicio, fin);
}

type RGB = [number, number, number];

function hex(valor: string): RGB {
  let h = valor.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
}

function mezcla(a: RGB, b: RGB, parteDeA: number): RGB {
  return a.map((canal, i) => canal * parteDeA + b[i] * (1 - parteDeA)) as RGB;
}

function luminancia([r, g, b]: RGB): number {
  const lineal = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lineal(r) + 0.7152 * lineal(g) + 0.0722 * lineal(b);
}

function contraste(a: RGB, b: RGB): number {
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (clara + 0.05) / (oscura + 0.05);
}

const PALETAS = [':root', ...Array.from({ length: 9 }, (_, i) => `.palette${i + 2}`)];

function colorDe(paleta: string, variable: string): RGB {
  const inicio = css.indexOf(`${paleta} {`);
  const cuerpo = css.slice(inicio, css.indexOf('\n}', inicio));
  const m = cuerpo.match(new RegExp(`${variable}:\\s*(#[0-9a-fA-F]{3,6})`));
  if (!m) throw new Error(`${paleta} no define ${variable}`);
  return hex(m[1]);
}

describe('capa site-* de globals.css', () => {
  const capa = capaSite();
  // La excepción de contraste: qué paletas cambian de tinta.
  const excepcion = capa.match(/((?:\.palette\d+,?\s*)+)\{[^}]*--site-on-primary:\s*var\(--text-color\)/);
  const conExcepcion = new Set(excepcion ? excepcion[1].match(/\.palette\d+/g) : []);

  it('no trae ningún color propio: ni hex ni rgb()', () => {
    const sinComentarios = capa.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(sinComentarios.match(/#[0-9a-fA-F]{3,8}\b/g)).toBeNull();
    expect(sinComentarios.match(/\brgba?\(/g)).toBeNull();
  });

  it('no ilumina con sombras de color: la única sombra teñida es el anillo de foco del campo', () => {
    const sinComentarios = capa.replace(/\/\*[\s\S]*?\*\//g, '');
    const teñidas = [...sinComentarios.matchAll(/box-shadow:\s*([^;]+);/g)]
      .map((m) => m[1])
      .filter((v) => /--(primary|accent)-color/.test(v));
    expect(teñidas).toHaveLength(1);
    expect(teñidas[0]).toMatch(/^0 0 0 2px /);
  });

  it.each(PALETAS)('%s: el texto sobre el botón primario llega a 4.5:1', (paleta) => {
    const primario = colorDe(paleta, '--primary-color');
    const tinta = conExcepcion.has(paleta)
      ? colorDe(paleta, '--text-color')
      : colorDe(paleta, '--background-color');
    expect(contraste(tinta, primario)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(PALETAS)('%s: el primario usado como texto llega a 4.5:1 sobre el lienzo', (paleta) => {
    const lienzo = colorDe(paleta, '--background-color');
    const primario = colorDe(paleta, '--primary-color');
    const tinta = conExcepcion.has(paleta)
      ? mezcla(primario, colorDe(paleta, '--text-color'), 0.5)
      : primario;
    expect(contraste(tinta, lienzo)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(PALETAS)('%s: las tintas secundarias (80 % y 66 %) llegan a 4.5:1', (paleta) => {
    const lienzo = colorDe(paleta, '--background-color');
    const texto = colorDe(paleta, '--text-color');
    expect(contraste(mezcla(texto, lienzo, 0.8), lienzo)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(mezcla(texto, lienzo, 0.66), lienzo)).toBeGreaterThanOrEqual(4.5);
  });

  // Hasta el rediseño, por debajo de 376 px la hoja bajaba la raíz a 14px y
  // fijaba h1–h3 con !important en todo el sitio: los objetivos táctiles de
  // 2.75rem medían 38.5px y ningún titular podía tener tamaño propio justo en
  // el ancho al que se valida. La portada y /sobre-mi volvieron a su versión
  // anterior y cuentan con esa regla, así que solo se admite acotada a ellas
  // (#hero y #trayectoria); en el resto del sitio y en el panel, nunca.
  const ACOTADA = ':has(#hero, #trayectoria)';
  const selectoresCon = (patron: RegExp) => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
    return [...sinComentarios.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, , cuerpo]) => patron.test(cuerpo))
      .map(([, selector]) => selector.trim());
  };

  it('móvil: la fuente raíz solo encoge en la portada y /sobre-mi', () => {
    const raiz = selectoresCon(/font-size:\s*14px/).filter((s) => /(?:^|[\s,])(?:html|body)\b/.test(s));
    expect(raiz.length).toBeGreaterThan(0);
    for (const s of raiz) expect(s).toContain(ACOTADA);
  });

  it('móvil: h1–h3 solo se fuerzan con !important en la portada y /sobre-mi', () => {
    const titulares = selectoresCon(/font-size:[^;}]*!important/).filter((s) => /\bh[1-3]\b/.test(s));
    expect(titulares.length).toBeGreaterThan(0);
    for (const s of titulares) {
      expect(s).toContain(ACOTADA);
      expect(s).toContain(':not(:has(.admin-root))');
    }
  });

  // `html, body { overflow-x: hidden; overflow-y: auto }` hacía del body un
  // contenedor de desplazamiento que nunca desplaza (quien lo hace es la raíz),
  // y con eso `position: sticky` no pegaba en ninguna página: el resumen de la
  // calculadora, el índice de la FAQ y el del artículo se iban con el texto.
  // `clip` recorta igual el desborde horizontal sin crear ese contenedor.
  it('el body no es contenedor de desplazamiento: position: sticky pega', () => {
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const regla = sinComentarios.match(/@supports \(overflow: clip\)\s*\{\s*body\s*\{([^}]*)\}/);
    expect(regla).not.toBeNull();
    expect(regla![1]).toMatch(/overflow-x:\s*clip\s*!important/);
    expect(regla![1]).toMatch(/overflow-y:\s*visible\s*!important/);
  });

  // `accent-color`, `caret-color` y `scrollbar-color` se heredan. Puestas en un
  // `html` desnudo entraban en el panel con el primario de la paleta PÚBLICA:
  // el cursor de un campo de /admin salía del color que el visitante hubiera
  // elegido en el sitio, y la barra de la página, teñida sobre el lienzo
  // público. El panel tiene tema propio y aislado, así que estas reglas —y el
  // lienzo del body— dejan fuera todo /admin (`.admin-root`).
  it('lo que el sitio pinta en la raíz y en el body no entra en el panel', () => {
    const sinComentarios = capa.replace(/\/\*[\s\S]*?\*\//g, '');
    const reglas = [...sinComentarios.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map((m) => ({ selector: m[1].trim(), cuerpo: m[2] }))
      .filter((r) =>
        /(?:^|[\s;])(?:accent-color|caret-color|scrollbar-color|background-attachment)\s*:/.test(r.cuerpo),
      );
    // Dos reglas: el lienzo del body y las propiedades heredables de la raíz.
    expect(reglas).toHaveLength(2);
    for (const regla of reglas) {
      expect(regla.selector).toContain(':not(:has(.admin-root))');
      // Sin especificidad añadida: siguen pesando como una etiqueta desnuda.
      expect(regla.selector).toMatch(/:where\(/);
    }
  });

  it('las proporciones que mide esta prueba son las que declara la hoja', () => {
    expect(capa).toMatch(/--site-ink-soft:\s*color-mix\(in srgb, var\(--text-color\) 80%, var\(--background-color\)\)/);
    expect(capa).toMatch(/--site-ink-faint:\s*color-mix\(in srgb, var\(--text-color\) 66%, var\(--background-color\)\)/);
    expect(capa).toMatch(/--site-accent-ink:\s*color-mix\(in srgb, var\(--primary-color\) 50%, var\(--text-color\)\)/);
    expect([...conExcepcion].sort()).toEqual(['.palette10', '.palette4']);
  });
});
