import {
  direccionDeVariacion,
  formatearVariacion,
  mediaMovil,
  sumarCommits,
  velasSemanales,
} from '@/lib/metrics/series';

describe('series de métricas (compartidas por la tablet y el panel)', () => {
  const serie = Array.from({ length: 21 }, (_, i) => ({
    fecha: `2026-12-${String(i + 1).padStart(2, '0')}`,
    commits: [3, 0, 5, 2, 9, 1, 4][i % 7],
  }));

  describe('velasSemanales', () => {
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
  });

  describe('mediaMovil', () => {
    it('no inventa valores previos', () => {
      expect(mediaMovil([2, 4, 6, 8], 2)).toEqual([2, 3, 5, 7]);
    });
    it('con serie vacía devuelve vacío', () => {
      expect(mediaMovil([])).toEqual([]);
    });
  });

  describe('chip de variación', () => {
    it('sube, baja, igual y sin base', () => {
      expect(direccionDeVariacion(12.4)).toBe('sube');
      expect(direccionDeVariacion(-3)).toBe('baja');
      expect(direccionDeVariacion(0)).toBe('igual');
      expect(direccionDeVariacion(0.04)).toBe('igual');
      expect(direccionDeVariacion(null)).toBe('sinBase');
      expect(direccionDeVariacion(Number.NaN)).toBe('sinBase');
    });

    it('el texto lleva signo explícito, no solo color', () => {
      expect(formatearVariacion(12.4, 'es')).toBe('+12,4 %');
      expect(formatearVariacion(-3, 'es')).toBe('−3 %');
      expect(formatearVariacion(0, 'es')).toBe('0 %');
    });
  });

  describe('sumarCommits', () => {
    it('suma los últimos n días y tolera ventanas mayores que la serie', () => {
      expect(sumarCommits(serie, 7)).toBe(24);
      expect(sumarCommits(serie, 1000)).toBe(72);
      expect(sumarCommits([], 30)).toBe(0);
      expect(sumarCommits(serie, 0)).toBe(0);
    });
  });
});
