import { readFileSync } from 'fs';
import { join } from 'path';

// Montar RobotCompanion exige three.js/WebGL (RobotScene, useRobotBridge): inviable en jsdom.
// Se guarda la decisión a nivel de código fuente; el comportamiento real lo cubre cypress/e2e/bot.cy.ts.
const fuente = readFileSync(join(process.cwd(), 'src/components/robot/companion/RobotCompanion.tsx'), 'utf8');

describe('RobotCompanion y el transporte del chat', () => {
  it('usa el transporte real del bot', () => {
    expect(fuente).toMatch(/import \{ crearTransporteBot \} from '@\/lib\/robot\/chat\/transporteBot'/);
    expect(fuente).toMatch(/crearTransporteBot\(\{ idioma: locale \}\)/);
    expect(fuente).toMatch(/useLocale\(\)/);
  });

  it('RobotLab también pasa el locale de next-intl al transporte', () => {
    const lab = readFileSync(join(process.cwd(), 'src/components/robot/lab/RobotLab.tsx'), 'utf8');
    expect(lab).toMatch(/crearTransporteBot\(\{ idioma: locale \}\)/);
  });

  it('ya no usa el eco de desarrollo', () => {
    expect(fuente).not.toMatch(/echoTransport|crearEchoTransport/);
  });
});
