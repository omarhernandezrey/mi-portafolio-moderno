import { calcularResumenDePortafolio, type FilaMetricasRepo } from '@/lib/metrics/github-summary';
import { ActividadSchema, construirActividad, datosAlDia, DIAS_SERIE, ultimaCaptura } from '@/lib/robot/tablero/esquema';
import { cargarActividad } from '@/lib/robot/tablero/datos';
import { mediaMovil, velasSemanales } from '@/lib/metrics/series';
import { esRetratoPorPeso, pesosUiVertical } from '@/lib/robot/tablero/orientacion';
import { asegurarContraste, contraste, leerColor, mezclar } from '@/lib/robot/tablero/color';
import { construirTema } from '@/lib/robot/tablero/tema';

const HOY = '2026-12-14';

function filas(): FilaMetricasRepo[] {
  return [
    {
      repo: 'omarhernandezrey/secreto-privado',
      daily_activity: [
        { fecha: '2026-12-14', commits: 4 },
        { fecha: '2026-12-13', commits: 2 },
        { fecha: '2026-11-20', commits: 7 },
        { fecha: '2026-10-20', commits: 3 },
      ],
      languages_bytes: { TypeScript: 800, CSS: 200 },
    },
    {
      repo: 'omarhernandezrey/otro-repo',
      daily_activity: [{ fecha: '2026-12-14', commits: 1 }],
      languages_bytes: { TypeScript: 100, Python: 100 },
    },
  ];
}

describe('DTO de actividad', () => {
  const resumen = calcularResumenDePortafolio(filas(), HOY);
  const dto = construirActividad(resumen, HOY);

  it('cumple el esquema y completa 90 días con ceros', () => {
    expect(ActividadSchema.safeParse(dto).success).toBe(true);
    expect(dto.serie).toHaveLength(DIAS_SERIE);
    expect(dto.serie[DIAS_SERIE - 1]).toEqual({ fecha: HOY, commits: 5 });
    expect(dto.serie[DIAS_SERIE - 2]).toEqual({ fecha: '2026-12-13', commits: 2 });
    expect(dto.serie.find((d) => d.fecha === '2026-12-12')?.commits).toBe(0);
  });

  it('no filtra nombres de repositorios', () => {
    const json = JSON.stringify(dto);
    expect(json).not.toContain('secreto-privado');
    expect(json).not.toContain('otro-repo');
    expect(json).not.toContain('omarhernandezrey/');
    expect(Object.keys(dto)).not.toContain('commitsPorRepositorio');
  });

  it('refleja los agregados reales', () => {
    expect(dto.commits30).toBe(resumen.commitsUltimos30Dias);
    expect(dto.reposActivos).toBe(2);
    expect(dto.lenguajes[0].nombre).toBe('TypeScript');
  });

  it('rechaza campos de más y valores fuera de rango', () => {
    expect(ActividadSchema.safeParse({ ...dto, repos: ['x'] }).success).toBe(false);
    expect(ActividadSchema.safeParse({ ...dto, commits30: -1 }).success).toBe(false);
    expect(ActividadSchema.safeParse({ ...dto, hoy: 'ayer' }).success).toBe(false);
  });
});

describe('cargarActividad', () => {
  const dto = construirActividad(calcularResumenDePortafolio(filas(), HOY), HOY);
  const respuesta = (ok: boolean, cuerpo: unknown) => ({ ok, json: async () => cuerpo }) as Response;

  it('devuelve el DTO validado', async () => {
    const pedir = jest.fn().mockResolvedValue(respuesta(true, dto));
    await expect(cargarActividad(undefined, pedir)).resolves.toEqual(dto);
  });

  it('devuelve null con 503, red caída, JSON ajeno o cancelación (estado vacío, sin relleno)', async () => {
    await expect(cargarActividad(undefined, jest.fn().mockResolvedValue(respuesta(false, {})))).resolves.toBeNull();
    await expect(cargarActividad(undefined, jest.fn().mockRejectedValue(new Error('red')))).resolves.toBeNull();
    await expect(cargarActividad(undefined, jest.fn().mockResolvedValue(respuesta(true, { hola: 1 })))).resolves.toBeNull();
    const abortado = Object.assign(new Error('abort'), { name: 'AbortError' });
    await expect(cargarActividad(undefined, jest.fn().mockRejectedValue(abortado))).resolves.toBeNull();
  });
});

describe('velas semanales', () => {
  const serie = Array.from({ length: 21 }, (_, i) => ({ fecha: `2026-12-${String(i + 1).padStart(2, '0')}`, commits: [3, 0, 5, 2, 9, 1, 4][i % 7] }));

  it('agrupa de 7 en 7 terminando hoy: apertura, cierre, máximo y mínimo reales', () => {
    const v = velasSemanales(serie, 12);
    expect(v).toHaveLength(3);
    expect(v[0]).toEqual({ desde: '2026-12-01', apertura: 3, cierre: 4, maximo: 9, minimo: 0, total: 24 });
  });

  it('descarta los días sobrantes del principio y respeta el máximo de semanas', () => {
    const v = velasSemanales([{ fecha: '2026-11-30', commits: 99 }, ...serie], 2);
    expect(v).toHaveLength(2);
    expect(v[v.length - 1].desde).toBe('2026-12-15');
    expect(velasSemanales(serie.slice(0, 6))).toEqual([]);
  });

  it('la media móvil no inventa valores previos', () => {
    expect(mediaMovil([2, 4, 6, 8], 2)).toEqual([2, 3, 5, 7]);
  });
});

describe('orientación por peso del morph', () => {
  it('supera 0,5 -> retrato; por debajo -> apaisado; en 0,5 conserva', () => {
    expect(esRetratoPorPeso([0.8, 0.9], false)).toBe(true);
    expect(esRetratoPorPeso([0.2, 0.1], true)).toBe(false);
    expect(esRetratoPorPeso([0.5, 0.5], true)).toBe(true);
    expect(esRetratoPorPeso([], true)).toBe(true);
    expect(esRetratoPorPeso([Number.NaN], false)).toBe(false);
  });

  it('lee los pesos del diccionario de morphs de cada malla', () => {
    const m = { morphTargetDictionary: { UI_Vertical: 1 }, morphTargetInfluences: [0, 0.75] };
    expect(pesosUiVertical([m, { morphTargetInfluences: [1] }], 'UI_Vertical')).toEqual([0.75]);
  });
});

describe('color y tema', () => {
  it('lee hex, rgb y color(srgb)', () => {
    expect(leerColor('#0d131a')).toEqual([13, 19, 26]);
    expect(leerColor('rgb(255, 111, 97)')).toEqual([255, 111, 97]);
    expect(leerColor('color(srgb 1 0 0.5)')).toEqual([255, 0, 127.5]);
    expect(leerColor('no es color')).toBeNull();
  });

  it('asegurarContraste alcanza el mínimo pedido', () => {
    const fondo: [number, number, number] = [10, 10, 14];
    expect(contraste(asegurarContraste([40, 40, 90], fondo, 4.5), fondo)).toBeGreaterThanOrEqual(4.5);
  });

  const entradas = (cardBg: [number, number, number], texto: [number, number, number]) => ({
    cardBg,
    texto,
    blanco: [255, 255, 255] as [number, number, number],
    muted: [180, 180, 180] as [number, number, number],
    primario: [0, 200, 170] as [number, number, number],
    acento: [0, 160, 130] as [number, number, number],
    exito: [52, 211, 153] as [number, number, number],
    peligro: [251, 113, 133] as [number, number, number],
    serie: Array.from({ length: 8 }, (_, i) => [40 + i * 20, 120, 200 - i * 10] as [number, number, number]),
    fuente: 'Manrope',
  });

  it('el fondo es oscuro en una paleta oscura y en la clara, con texto legible', () => {
    for (const e of [entradas([28, 39, 49], [229, 231, 235]), entradas([255, 255, 255], [20, 24, 30])]) {
      const t = construirTema(e);
      expect(t.fondo[0] + t.fondo[1] + t.fondo[2]).toBeLessThan(200);
      expect(contraste(t.texto, t.fondo)).toBeGreaterThan(7);
      expect(contraste(t.apagado, t.fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t.exito, t.fondo)).toBeGreaterThanOrEqual(4.5);
      expect(t.serie).toHaveLength(8);
    }
  });

  it('mezclar interpola', () => {
    expect(mezclar([0, 0, 0], [100, 200, 50], 0.5)).toEqual([50, 100, 25]);
  });
});

describe('«EN VIVO» solo si el dato lo respalda (extra del brief)', () => {
  const resumen = calcularResumenDePortafolio(filas(), HOY);

  it('el DTO lleva el día de la última captura; sin ella sigue siendo válido (respuestas viejas en caché)', () => {
    const con = construirActividad(resumen, HOY, '2026-12-14');
    expect(con.actualizado).toBe('2026-12-14');
    expect(ActividadSchema.safeParse(con).success).toBe(true);
    const sin = construirActividad(resumen, HOY);
    expect('actualizado' in sin).toBe(false);
    expect(ActividadSchema.safeParse(sin).success).toBe(true);
    expect(ActividadSchema.safeParse({ ...con, actualizado: '14/12/2026' }).success).toBe(false);
  });

  it('la última captura es la más reciente de las filas, en formato día', () => {
    expect(ultimaCaptura([{ captured_at: '2026-12-12' }, { captured_at: '2026-12-14T03:10:00+00:00' }, { captured_at: null }, {}])).toBe('2026-12-14');
    expect(ultimaCaptura([{ captured_at: 'ayer' }, {}])).toBeUndefined();
  });

  it('al día = captura de hoy o de ayer (el cron corre una vez al día); sin captura o más vieja, no', () => {
    const d = (actualizado?: string) => construirActividad(resumen, HOY, actualizado);
    expect(datosAlDia(d('2026-12-14'))).toBe(true);
    expect(datosAlDia(d('2026-12-13'))).toBe(true);
    // El cron escribe la fecha en UTC: de noche en Bogotá puede ir un día por delante.
    expect(datosAlDia(d('2026-12-15'))).toBe(true);
    expect(datosAlDia(d('2026-12-12'))).toBe(false);
    expect(datosAlDia(d())).toBe(false);
  });
});
