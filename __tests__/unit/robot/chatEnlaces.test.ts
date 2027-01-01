/**
 * F5: la ruta de la política que el servidor anexa al aviso de autorización se pinta como enlace.
 * Solo rutas internas de una lista cerrada y con límites de palabra: nada del texto se interpreta como HTML
 * ni como URL arbitraria.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN, RUTA_POLITICA_PRIVACIDAD } from '@/data/bot-ventas';
import { ENLACES_INTERNOS_CHAT, partirEnlacesInternos } from '@/lib/robot/chat/enlaces';

const RUTAS = [RUTA_POLITICA_PRIVACIDAD];

describe('partirEnlacesInternos', () => {
  it('la lista del chat contiene solo la ruta de la política', () => {
    expect(ENLACES_INTERNOS_CHAT).toEqual([RUTA_POLITICA_PRIVACIDAD]);
  });

  it.each([
    ['es', AVISO_AUTORIZACION],
    ['en', AVISO_AUTORIZACION_EN],
  ])('parte el aviso oficial (%s) en texto + enlace + nada más', (_idioma, aviso) => {
    const trozos = partirEnlacesInternos(`Hola.\n\n${aviso}`, RUTAS);
    expect(trozos.filter((t) => t.tipo === 'enlace')).toEqual([{ tipo: 'enlace', ruta: RUTA_POLITICA_PRIVACIDAD }]);
    // Reconstruido da el mismo texto: no se pierde ni se añade nada.
    expect(trozos.map((t) => (t.tipo === 'texto' ? t.texto : t.ruta)).join('')).toBe(`Hola.\n\n${aviso}`);
  });

  it('reconoce la ruta seguida de puntuación', () => {
    expect(partirEnlacesInternos('Vea /privacidad.', RUTAS)).toEqual([
      { tipo: 'texto', texto: 'Vea ' },
      { tipo: 'enlace', ruta: '/privacidad' },
      { tipo: 'texto', texto: '.' },
    ]);
  });

  it.each([
    'https://malicioso.example/privacidad',
    'omarhernandezrey.com/privacidad',
    '/privacidad-falsa',
    '/privacidad/otra',
    '/privacidad?x=1',
    'javascript:/privacidad',
    '<a href="/privacidad">x</a>',
    '/terminos',
  ])('no convierte «%s»', (texto) => {
    expect(partirEnlacesInternos(texto, RUTAS).every((t) => t.tipo === 'texto')).toBe(true);
  });

  it('dos apariciones seguidas por espacio y entre paréntesis', () => {
    expect(partirEnlacesInternos('/privacidad y (/privacidad)', RUTAS)).toEqual([
      { tipo: 'enlace', ruta: '/privacidad' },
      { tipo: 'texto', texto: ' y (' },
      { tipo: 'enlace', ruta: '/privacidad' },
      { tipo: 'texto', texto: ')' },
    ]);
  });

  it('el patrón no usa lookbehind (Safari < 16.4 lo rechaza)', () => {
    const fuente = readFileSync(join(process.cwd(), 'src/lib/robot/chat/enlaces.ts'), 'utf8');
    expect(fuente).not.toMatch(/\(\?<[=!]/);
  });

  it('sin rutas devuelve el texto entero', () => {
    expect(partirEnlacesInternos('Política: /privacidad', [])).toEqual([{ tipo: 'texto', texto: 'Política: /privacidad' }]);
  });

  it('texto vacío da lista vacía', () => {
    expect(partirEnlacesInternos('', RUTAS)).toEqual([]);
  });
});
