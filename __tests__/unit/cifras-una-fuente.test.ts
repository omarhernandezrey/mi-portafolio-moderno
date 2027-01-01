/**
 * Guardarraíl: las cifras de perfil (años de experiencia, proyectos
 * destacados, tiempo de respuesta) salen de una sola fuente, `src/data/cifras.ts`.
 * Antes la portada decía «3+ años» y /servicios «5+ años» y «+30 proyectos».
 */
import fs from 'node:fs';
import path from 'node:path';
import { CIFRAS, aniosMas, masDeAnios, masDeAniosInicial, destacadosMas, respuestaMenosDe } from '@/data/cifras';
import es from '@/locales/es/common.json';
import en from '@/locales/en/common.json';

const RAIZ = process.cwd();
const FUENTE = 'src/data/cifras.ts';

function archivos(carpeta: string): string[] {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    if (e.isDirectory()) return archivos(ruta);
    return /\.(tsx?|jsx?)$/.test(e.name) ? [ruta] : [];
  });
}
const rel = (r: string) => path.relative(RAIZ, r).split(path.sep).join('/');
const codigo = archivos(path.join(RAIZ, 'src')).map(rel).filter((r) => r !== FUENTE);
const leer = (r: string) => fs.readFileSync(path.join(RAIZ, r), 'utf8');

describe('cifras de perfil: una sola fuente', () => {
  it('la fuente guarda las cifras conservadoras y sus formatos es/en', () => {
    expect(CIFRAS).toEqual({ aniosExperiencia: 3, proyectosDestacados: 6, respuestaHoras: 24 });
    expect(aniosMas('es')).toBe('3+ años');
    expect(aniosMas('en')).toBe('3+ years');
    expect(masDeAnios('es')).toBe('más de 3 años');
    expect(masDeAnios('en')).toBe('more than 3 years');
    expect(masDeAniosInicial('es')).toBe('Más de 3 años');
    expect(masDeAniosInicial('en')).toBe('More than 3 years');
    expect(destacadosMas('es')).toBe('6+ destacados');
    expect(destacadosMas('en')).toBe('6+ featured');
    expect(respuestaMenosDe('es')).toBe('< 24h');
  });

  const PROHIBIDOS: [string, RegExp][] = [
    ['+30 proyectos', /\+30\b/],
    ['5+ años de experiencia', /\b5\+ ?(años|years)/i],
    ['valor "5+" suelto', /value: '5\+'|value: 5, suffix: '\+'/],
    ['16+ proyectos', /(?<!iOS )\b16\+/],
    ['proyectos entregados', /Proyectos entregados|Projects delivered/],
    ['3+ años escrito a mano', /\b3\+ ?(años|years)/i],
    ['más de 3 años escrito a mano', /[Mm]ás de 3 años|(more than|over) 3 years/],
  ];

  it.each(PROHIBIDOS)('ningún archivo de src escribe a mano: %s', (_n, patron) => {
    const culpables = codigo.filter((r) => patron.test(leer(r)));
    expect(culpables).toEqual([]);
  });

  it.each([
    'src/components/sections/HeroSection.tsx',
    'src/components/blog/BlogArchive.tsx',
    'src/app/[locale]/servicios/page.tsx',
    'src/app/[locale]/servicios/[servicio]/[ciudad]/page.tsx',
    'src/app/[locale]/blog/[slug]/page.tsx',
    'src/app/[locale]/sobre-mi/page.tsx',
    'src/app/[locale]/faq/page.tsx',
  ])('%s importa la fuente', (r) => {
    expect(leer(r)).toMatch(/from '@\/data\/cifras'|from "@\/data\/cifras"/);
  });

  it('los textos de los locales coinciden con la fuente de respuesta', () => {
    const h = String(CIFRAS.respuestaHoras);
    for (const texto of [
      es.hero.responseTime,
      es.hero.subtitle,
      en.hero.subtitle,
      en.hero.responseTime,
      es.contact.form.trust,
      en.contact.form.trust,
    ]) {
      expect(texto).toContain(h);
    }
  });
});
