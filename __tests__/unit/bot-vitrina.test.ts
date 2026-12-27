/**
 * Vitrina del bot (`src/data/bot-vitrina.ts`): cada entrada casa con un proyecto real con demo `https:`,
 * no lleva cifras y produce tarjetas válidas en los dos idiomas.
 */
import { VITRINA, IDS_VITRINA } from '@/data/bot-vitrina';
import { revisarCifras } from '@/lib/bot/cifras';
import { ejecutarHerramienta } from '@/lib/bot/herramientas';
import { tarjetaProyectoSchema } from '@/lib/bot/tarjetas';
import { projectsData } from '@/lib/projectsData';

import { crearContexto } from '../helpers/bot';

const proyectoDe = (repositorio: string) => projectsData.filter((p) => p.repository.endsWith(`/${repositorio}`));

describe('vitrina del bot', () => {
  it('no está vacía y los ids son únicos, en kebab-case y coinciden con IDS_VITRINA', () => {
    expect(VITRINA.length).toBeGreaterThan(0);
    expect(IDS_VITRINA).toEqual(VITRINA.map((v) => v.id));
    expect(new Set(VITRINA.map((v) => v.id)).size).toBe(VITRINA.length);
    for (const v of VITRINA) expect(v.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('los nombres son únicos y los textos respetan los límites', () => {
    expect(new Set(VITRINA.map((v) => v.nombre)).size).toBe(VITRINA.length);
    for (const v of VITRINA) {
      expect(v.nombre.length).toBeLessThanOrEqual(24);
      for (const d of [v.descripcion.es, v.descripcion.en]) {
        expect(d.length).toBeGreaterThan(0);
        expect(d.length).toBeLessThanOrEqual(90);
        expect(d).not.toMatch(/\d/);
      }
      expect(v.nombre).not.toMatch(/\d/);
    }
  });

  it.each(VITRINA.map((v) => [v.id, v] as const))('%s casa con un solo proyecto con demo https', (_id, v) => {
    const encontrados = proyectoDe(v.repositorio);
    expect(encontrados).toHaveLength(1);
    expect(encontrados[0].demo).toMatch(/^https:\/\//);
  });

  it.each(VITRINA.flatMap((v) => [[v.id, 'es'] as const, [v.id, 'en'] as const]))('%s en %s produce una tarjeta válida', (id, idioma) => {
    const v = VITRINA.find((e) => e.id === id)!;
    const [p] = proyectoDe(v.repositorio);
    const tarjeta = { tipo: 'proyecto', id: v.id, titulo: v.nombre, descripcion: v.descripcion[idioma], demo: p.demo };
    expect(tarjetaProyectoSchema.safeParse(tarjeta).success).toBe(true);
  });

  it.each(VITRINA.map((v) => [v.id] as const))('%s: nombre y descripción pasan la revisión de cifras (es y en)', (id) => {
    const v = VITRINA.find((e) => e.id === id)!;
    expect(revisarCifras(`${v.nombre}. ${v.descripcion.es}`, { idioma: 'es' }).ok).toBe(true);
    expect(revisarCifras(`${v.nombre}. ${v.descripcion.en}`, { idioma: 'en' }).ok).toBe(true);
  });

  it.each(VITRINA.map((v) => [v.id] as const))('%s: el texto de la herramienta pasa la revisión de cifras', async (id) => {
    const ctx = await crearContexto();
    const r = await ejecutarHerramienta('mostrar_proyectos', { proyecto: id }, ctx);
    expect(r.esError).toBe(false);
    expect(revisarCifras(r.contenido, { idioma: 'es', extras: r.cifras })).toEqual({ ok: true, violaciones: [] });
    const ctxEn = await crearContexto({ idioma: 'en', sessionId: '00000000-0000-4000-8000-000000000001' });
    const rEn = await ejecutarHerramienta('mostrar_proyectos', { proyecto: id }, ctxEn);
    expect(revisarCifras(rEn.contenido, { idioma: 'en', extras: rEn.cifras }).ok).toBe(true);
  });
});
