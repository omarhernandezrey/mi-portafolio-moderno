/**
 * Prueba EN VIVO (sale a la red): cada demo de la vitrina del bot debe poder verse dentro del visor del
 * portafolio. Falla si alguna deja de admitir marco (p. ej. vuelve a responder `X-Frame-Options`), que es lo
 * que rompió «Ver en vivo» de Roxana en la segunda ronda.
 *
 * No corre con `npm test` ni con `verify` (las cabeceras cambian fuera de este repositorio y no deben poner
 * en rojo un PR ajeno): la ejecuta `npm run test:vivo` y el flujo `.github/workflows/demos-marco.yml`, a diario
 * y cuando cambia la vitrina. Si falla, el bot ya no ofrece el visor de esa demo (cae a «Abrir en pestaña
 * nueva»), pero hay que arreglar la cabecera del sitio o quitarla de la vitrina.
 */
import { VITRINA } from '@/data/bot-vitrina';
import { crearComprobadorMarco, puedeEnmarcarse } from '@/lib/bot/marco';
import { projectsData } from '@/lib/projectsData';
import { SITE_URL } from '@/lib/seo';

jest.setTimeout(60_000);

const demoDe = (repositorio: string): string => {
  const p = projectsData.find((x) => x.repository.endsWith(`/${repositorio}`));
  if (!p) throw new Error(`La vitrina apunta a un repositorio que no está en projectsData: ${repositorio}`);
  return p.demo;
};

describe('las demos de la vitrina admiten marco en el portafolio (en vivo)', () => {
  it('la vitrina tiene seis demos', () => {
    expect(VITRINA).toHaveLength(6);
  });

  it.each(VITRINA.map((v) => [v.id, demoDe(v.repositorio)] as const))('%s (%s)', async (_id, demo) => {
    const res = await fetch(demo, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { accept: 'text/html' } });
    void res.body?.cancel().catch(() => undefined);
    const cabeceras = {
      estado: res.status,
      'x-frame-options': res.headers.get('x-frame-options'),
      'content-security-policy': res.headers.get('content-security-policy'),
    };
    // El detalle va en el mensaje para saber qué cabecera hay que cambiar.
    expect({ demo, ...cabeceras, admite: res.ok && puedeEnmarcarse(res.headers, res.url || demo, SITE_URL) }).toEqual({
      demo,
      ...cabeceras,
      admite: true,
    });
    // Y el comprobador que usa el bot dice lo mismo.
    await expect(crearComprobadorMarco({ origenPadre: SITE_URL, plazoMs: 20_000 })(demo)).resolves.toBe(true);
  });
});
