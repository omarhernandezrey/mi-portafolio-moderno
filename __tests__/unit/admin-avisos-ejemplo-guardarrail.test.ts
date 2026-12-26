/**
 * Guardarraíl: el atributo JSX `avisosDeEjemplo={` solo puede aparecer en el
 * laboratorio y en el armazón que lo reenvía. Si apareciera en cualquier otro
 * sitio, el panel real pintaría avisos de ejemplo en lugar de los de la base.
 */
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = process.cwd();
const PERMITIDOS = new Set([
  'src/app/[locale]/lab-panel/page.tsx',
  'src/components/admin/AdminFrame.tsx',
]);
const ATRIBUTO = /\bavisosDeEjemplo=\{/;

function archivosDeCodigo(carpeta: string): string[] {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(carpeta, entrada.name);
    if (entrada.isDirectory()) return archivosDeCodigo(ruta);
    return /\.(tsx?|jsx?)$/.test(entrada.name) ? [ruta] : [];
  });
}

describe('avisos de ejemplo: solo en el laboratorio', () => {
  const archivos = archivosDeCodigo(path.join(RAIZ, 'src')).map((ruta) =>
    path.relative(RAIZ, ruta).split(path.sep).join('/'),
  );

  it('recorre el código fuente (el guardarraíl no mira una carpeta vacía)', () => {
    expect(archivos.length).toBeGreaterThan(100);
    for (const permitido of PERMITIDOS) expect(archivos).toContain(permitido);
  });

  it('el atributo solo aparece en el laboratorio y en AdminFrame', () => {
    const conAtributo = archivos.filter((archivo) =>
      ATRIBUTO.test(fs.readFileSync(path.join(RAIZ, archivo), 'utf8')),
    );
    expect(conAtributo.sort()).toEqual([...PERMITIDOS].sort());
  });

  it('el laboratorio lo pasa en sus dos ramas', () => {
    const fuente = fs.readFileSync(path.join(RAIZ, 'src/app/[locale]/lab-panel/page.tsx'), 'utf8');
    expect(fuente.match(/\bavisosDeEjemplo=\{AVISOS_DE_PRUEBA\}/g)).toHaveLength(2);
  });
});
