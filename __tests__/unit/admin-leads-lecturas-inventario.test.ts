/**
 * Guardarraíl: ninguna lectura de `leads` sin clasificar.
 *
 * Desde que el robot crea leads con `source = 'sales_bot'`, un `viewer` no debe
 * verlos (`src/lib/admin/leadsVisibles.ts`). El predicado solo sirve si se aplica
 * en TODA lectura que alcance a un `viewer`; una lectura nueva se colaría en
 * silencio. Por eso cada archivo de `src/` que lee `leads` debe estar en
 * exactamente una de tres listas.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { canAccessAdminPath } from '@/lib/admin/permissions';

const RAIZ = join(__dirname, '..', '..');

/** Lecturas que un `viewer` alcanza: aplican `leadsVisibles` (la prueba lo comprueba). */
const FILTRADAS_POR_ROL = [
  'src/app/admin/(dashboard)/leads/page.tsx',
  'src/app/admin/(dashboard)/leads/[id]/page.tsx',
  'src/app/admin/(dashboard)/negocio/page.tsx',
  'src/app/admin/(dashboard)/(resumen)/page.tsx',
  'src/app/admin/(dashboard)/tickets/page.tsx',
  'src/app/api/admin/leads/list/route.ts',
  'src/app/api/tickets/route.ts',
  'src/app/api/tickets/[id]/route.ts',
  'src/lib/admin/avisosPanelLectura.ts',
];

/** Rol mínimo `assistant` u `owner`: ya ven todo, no hay nada que filtrar. */
const ROL_MINIMO_ASSISTANT = [
  'src/app/api/admin/invoices/generate/route.ts',
  'src/app/api/admin/leads/route.ts',
  'src/app/api/admin/leads/[id]/industry/route.ts',
  'src/app/api/admin/leads/[id]/onboarding/route.ts',
  'src/app/api/admin/leads/[id]/status/route.ts',
  'src/app/api/admin/timer/route.ts',
  'src/app/api/admin/timer/report/route.ts',
  'src/app/api/payment/confirm/route.ts',
  'src/app/api/privacy/delete/route.ts',
  'src/app/admin/(dashboard)/invoices/page.tsx',
  // Las lecturas de `leads` de este módulo se usan solo desde /admin/bot y /api/admin/bot, ambos de rol
  // mínimo `assistant`. La lectura de avisos (la alcanza un `viewer`) toma de aquí únicamente
  // `contarNoLeidas` y `listarNoLeidasRecientes`, que leen `conversations` (no `leads`) y solo se llaman
  // si `veLeadsDelRobot(role)`.
  'src/lib/bot/admin.ts',
];

/** Flujos públicos con su propio control, tareas programadas y el propio robot. */
const AJENAS_AL_PANEL = [
  'src/app/api/calculator/route.ts',
  'src/app/api/cron/cleanup-cold-leads/route.ts',
  'src/app/api/cron/daily-summary/route.ts',
  'src/app/api/cron/database-cleanup/route.ts',
  'src/app/api/cron/email-followup/route.ts',
  'src/app/api/onboarding/brief/route.ts',
  'src/app/api/onboarding/contract/route.ts',
  'src/app/api/onboarding/pago/route.ts',
  'src/app/api/onboarding/verify/route.ts',
  'src/app/api/telegram/webhook/route.ts',
  'src/app/proposal/[id]/page.tsx',
  'src/lib/bot/repositorio.ts',
  'src/lib/chatbot/contactBridge.ts',
];

const CODIGO = /\.(ts|tsx)$/;
const recorrer = (dir: string): string[] =>
  readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return recorrer(ruta);
    return CODIGO.test(nombre) ? [ruta] : [];
  });

const aRelativa = (ruta: string) => ruta.slice(RAIZ.length + 1).split('\\').join('/');
const leer = (relativa: string) => readFileSync(join(RAIZ, relativa), 'utf8');

/** `from('leads')` con cualquier comilla, o el embebido `leads(` (no `getLeads(`). */
const LEE_LEADS = /\.from\(\s*['"`]leads['"`]\s*\)|(?<![A-Za-z0-9_])leads\(/;

const archivosQueLeenLeads = recorrer(join(RAIZ, 'src'))
  .map(aRelativa)
  .filter((r) => LEE_LEADS.test(leer(r)))
  .sort();

const CLASIFICADAS = [...FILTRADAS_POR_ROL, ...ROL_MINIMO_ASSISTANT, ...AJENAS_AL_PANEL];

describe('guardarraíl: toda lectura de `leads` está clasificada', () => {
  it('ningún archivo que lee `leads` queda sin clasificar', () => {
    const sinClasificar = archivosQueLeenLeads.filter((r) => !CLASIFICADAS.includes(r));
    expect({
      sinClasificar,
      que_hacer:
        'Clasifícalo: si lo alcanza un `viewer`, aplica `leadsVisibles` y añádelo a FILTRADAS_POR_ROL; ' +
        'si exige `assistant`/`owner` o no es del panel, añádelo a su lista con el motivo.',
    }).toEqual({ sinClasificar: [], que_hacer: expect.any(String) });
  });

  it('ninguna lista nombra un archivo que ya no lee `leads` (lista caduca)', () => {
    const caducadas = CLASIFICADAS.filter((r) => !archivosQueLeenLeads.includes(r));
    expect({ caducadas, que_hacer: 'Quítalo de la lista: ya no lee `leads`, o el archivo cambió de ruta.' }).toEqual({
      caducadas: [],
      que_hacer: expect.any(String),
    });
  });

  it('cada archivo está en exactamente una lista', () => {
    const repetidas = CLASIFICADAS.filter((r, i) => CLASIFICADAS.indexOf(r) !== i);
    expect(repetidas).toEqual([]);
  });
});

describe('guardarraíl: las lecturas filtradas por rol usan el predicado', () => {
  it.each(FILTRADAS_POR_ROL)('%s importa de @/lib/admin/leadsVisibles', (ruta) => {
    expect(leer(ruta)).toContain("from '@/lib/admin/leadsVisibles'");
  });
});

describe('guardarraíl: las lecturas de rol mínimo assistant lo son de verdad', () => {
  const rutasDeApi = ROL_MINIMO_ASSISTANT.filter((r) => r.startsWith('src/app/api/'));

  it.each(rutasDeApi)('%s no admite viewer en ningún requireAdmin', (ruta) => {
    const llamadas = [...leer(ruta).matchAll(/requireAdmin\(([^)]*)\)/g)].map((m) => m[1].trim());
    expect(llamadas.length).toBeGreaterThan(0);
    for (const argumento of llamadas) {
      expect(argumento).not.toBe('');
      expect(argumento).not.toMatch(/viewer/);
    }
  });

  it('la página de facturas no la alcanza un viewer', () => {
    expect(canAccessAdminPath('/admin/invoices', 'viewer')).toBe(false);
  });
});
