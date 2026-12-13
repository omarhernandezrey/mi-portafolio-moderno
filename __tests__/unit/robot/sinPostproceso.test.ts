/**
 * El bloom (EffectComposer HalfFloat de @react-three/postprocessing) hacía parpadear al robot
 * «como un televisor con mala señal» en escritorio (12 dic 2026). El robot se pinta sin composer,
 * con el ACES del propio renderer. Este test impide que vuelva.
 */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const RAIZ = join(__dirname, '../../..');

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : /\.(ts|tsx)$/.test(n) ? [ruta] : [];
  });
}

describe('robot sin postproceso', () => {
  it('ningún archivo de src importa postprocessing', () => {
    const culpables = archivos(join(RAIZ, 'src')).filter((f) =>
      /from ['"](@react-three\/)?postprocessing['"]/.test(readFileSync(f, 'utf8')),
    );
    expect(culpables).toEqual([]);
  });

  it('package.json no declara las dependencias del composer', () => {
    const pkg = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(deps['@react-three/postprocessing']).toBeUndefined();
    expect(deps.postprocessing).toBeUndefined();
  });
});
