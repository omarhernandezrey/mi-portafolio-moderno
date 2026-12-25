/**
 * @jest-environment jsdom
 */
import type { Color } from '@/lib/robot/tablero/color';
import { construirTema, leerTemaDelDocumento } from '@/lib/robot/tablero/tema';

/**
 * El tablero se pinta en la pantalla de la tablet, cuyo tema es fijo (`.tablet-pantalla`): los tokens del
 * sitio se leen DENTRO de ese ámbito, no de `:root`, para que la paleta activa del visitante no los cambie.
 * jsdom no carga globals.css ni resuelve `var()`: se espía `getComputedStyle` y se anota qué nodo se consulta
 * (su clase y el `var(--x)` que se le acaba de asignar a `style.color`, que jsdom conserva tal cual).
 */
const OSCURA: Record<string, Color> = {
  '--card-bg-color': [28, 39, 49],
  '--text-color': [229, 231, 235],
  '--white-color': [255, 255, 255],
  '--muted-color': [184, 191, 202],
  '--primary-color': [0, 203, 169],
  '--accent-color': [0, 160, 134],
  '--chart-1': [5, 149, 131],
  '--chart-2': [101, 89, 195],
  '--chart-3': [172, 144, 8],
  '--chart-4': [171, 68, 142],
  '--chart-5': [8, 151, 190],
  '--chart-6': [198, 78, 49],
  '--chart-7': [127, 66, 166],
  '--chart-8': [72, 172, 81],
};
const CLARA: Record<string, Color> = {
  '--card-bg-color': [255, 255, 255],
  '--text-color': [45, 45, 45],
  '--white-color': [250, 250, 250],
  '--muted-color': [122, 122, 122],
  '--primary-color': [237, 52, 52],
  '--accent-color': [250, 92, 92],
  '--chart-1': [200, 30, 30],
  '--chart-2': [30, 200, 30],
  '--chart-3': [30, 30, 200],
  '--chart-4': [200, 200, 30],
  '--chart-5': [30, 200, 200],
  '--chart-6': [200, 30, 200],
  '--chart-7': [100, 100, 30],
  '--chart-8': [30, 100, 100],
};
const ESTADO: Record<string, Color> = {
  '--admin-success': [52, 211, 153],
  '--admin-danger': [251, 113, 133],
};
const FUENTE = 'Fuente de prueba';
const VARS_DEL_SITIO = Object.keys(OSCURA);
const VARS_DE_ESTADO = Object.keys(ESTADO);

interface Lectura {
  variable: string;
  clases: string[];
}

const rgb = (c: Color) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
const clasesDe = (nodo: Element): string[] => (nodo.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);

/** Espía `getComputedStyle`: anota cada lectura de color y responde según el ámbito del nodo. */
function espiar() {
  const lecturas: Lectura[] = [];
  const espia = jest.spyOn(window, 'getComputedStyle').mockImplementation((nodo: Element) => {
    const clases = clasesDe(nodo);
    const estilo = (nodo as HTMLElement).style;
    const referencia = /^var\((--[\w-]+)\)$/.exec(estilo.color);
    if (!referencia) return { color: '', fontFamily: FUENTE } as unknown as CSSStyleDeclaration;
    const variable = referencia[1];
    lecturas.push({ variable, clases });
    const color = ESTADO[variable] ?? (clases.includes('tablet-pantalla') ? OSCURA : CLARA)[variable];
    return { color: color ? rgb(color) : '', fontFamily: FUENTE } as unknown as CSSStyleDeclaration;
  });
  return { lecturas, espia };
}

describe('leerTemaDelDocumento: lee los tokens dentro del ámbito de la pantalla de la tablet', () => {
  let lecturas: Lectura[];

  beforeEach(() => {
    const e = espiar();
    lecturas = e.lecturas;
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('jsdom conserva el var() asignado a style.color (la sonda del test es fiable)', () => {
    jest.restoreAllMocks();
    const nodo = document.createElement('div');
    nodo.style.color = 'var(--x)';
    expect(nodo.style.color).toBe('var(--x)');
  });

  it.each(VARS_DEL_SITIO)('%s se lee sobre un nodo con la clase tablet-pantalla', (variable) => {
    leerTemaDelDocumento();
    const deEsta = lecturas.filter((l) => l.variable === variable);
    expect(deEsta.length).toBeGreaterThan(0);
    for (const l of deEsta) expect(l.clases).toContain('tablet-pantalla');
  });

  it.each(VARS_DE_ESTADO)('%s se lee sobre un nodo con la clase admin-shell', (variable) => {
    leerTemaDelDocumento();
    const deEsta = lecturas.filter((l) => l.variable === variable);
    expect(deEsta.length).toBeGreaterThan(0);
    for (const l of deEsta) expect(l.clases).toContain('admin-shell');
  });

  it('el tema sale de la entrada oscura del ámbito, no de la paleta clara del resto del documento', () => {
    const esperado = construirTema({
      cardBg: OSCURA['--card-bg-color'],
      texto: OSCURA['--text-color'],
      blanco: OSCURA['--white-color'],
      muted: OSCURA['--muted-color'],
      primario: OSCURA['--primary-color'],
      acento: OSCURA['--accent-color'],
      exito: ESTADO['--admin-success'],
      peligro: ESTADO['--admin-danger'],
      serie: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => OSCURA[`--chart-${n}`]),
      fuente: FUENTE,
    });
    expect(leerTemaDelDocumento()).toEqual(esperado);
  });

  it('no deja ninguna sonda en el documento', () => {
    const antes = document.documentElement.outerHTML;
    leerTemaDelDocumento();
    expect(document.querySelector('.tablet-pantalla')).toBeNull();
    expect(document.querySelector('.admin-shell')).toBeNull();
    expect(document.documentElement.outerHTML).toBe(antes);
  });
});
