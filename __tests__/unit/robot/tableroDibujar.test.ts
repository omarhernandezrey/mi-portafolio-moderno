import { direccionDeVariacion, formatearVariacion } from '@/lib/metrics/series';
import { calcularResumenDePortafolio } from '@/lib/metrics/github-summary';
import { construirActividad, type Actividad } from '@/lib/robot/tablero/esquema';
import {
  dibujarTablero,
  maqueta,
  TAMANO_APAISADO,
  TAMANO_RETRATO,
  type Ctx2D,
  type EstadoDibujo,
  type TableroTextos,
} from '@/lib/robot/tablero/dibujar';
import { construirTema } from '@/lib/robot/tablero/tema';

type C = [number, number, number];
const tema = construirTema({
  cardBg: [28, 39, 49] as C,
  texto: [229, 231, 235] as C,
  blanco: [255, 255, 255] as C,
  muted: [180, 180, 180] as C,
  primario: [0, 203, 169] as C,
  acento: [0, 160, 134] as C,
  exito: [52, 211, 153] as C,
  peligro: [251, 113, 133] as C,
  serie: Array.from({ length: 8 }, (_, i) => [60 + i * 15, 130, 210 - i * 12] as C),
  fuente: 'Manrope',
});

const textos = Object.fromEntries(
  ['enVivo', 'titulo', 'commits30', 'frente', 'sinBase', 'mediaMovil', 'porDia', 'ultimos30', 'racha', 'rachaMaxima', 'dias', 'reposActivos', 'reposActivosPie', 'lenguajePrincipal', 'commitsSemana', 'lenguajes', 'sinDatos', 'sinDatosDetalle', 'porDiaCorto'].map((k) => [k, `«${k}»`]),
) as unknown as TableroTextos;

interface Registro {
  llamadas: string[];
  textos: Array<{ texto: string; relleno: string }>;
}

/** Contexto 2D falso: registra las llamadas y el `fillStyle` vigente en cada `fillText`. */
function falso(): { ctx: Ctx2D; reg: Registro } {
  const reg: Registro = { llamadas: [], textos: [] };
  const estado: Record<string, unknown> = { fillStyle: '' };
  const degradado = { addColorStop: () => undefined };
  const ctx = new Proxy(estado, {
    get(obj, prop: string) {
      if (prop in obj) return obj[prop];
      if (prop === 'measureText') return (s: string) => ({ width: s.length * 5 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => degradado;
      return (...args: unknown[]) => {
        reg.llamadas.push(prop);
        if (prop === 'fillText') reg.textos.push({ texto: String(args[0]), relleno: String(estado.fillStyle) });
      };
    },
    set(obj, prop: string, v) {
      obj[prop] = v;
      return true;
    },
  }) as unknown as Ctx2D;
  return { ctx, reg };
}

function dto(variacion: number | null, retrato = false): Actividad {
  const base = construirActividad(
    calcularResumenDePortafolio(
      [
        {
          repo: 'x',
          daily_activity: Array.from({ length: 60 }, (_, i) => ({ fecha: new Date(Date.UTC(2026, 9, 16 + i)).toISOString().slice(0, 10), commits: (i * 7) % 11 })),
          languages_bytes: { TypeScript: 70, CSS: 20, Python: 10 },
        },
      ],
      '2026-12-14',
    ),
    '2026-12-14',
    '2026-12-14',
  );
  void retrato;
  return { ...base, variacion30: variacion };
}

const est = (retrato: boolean, extra: Partial<EstadoDibujo> = {}): EstadoDibujo => ({ retrato, progreso: 1, tiempo: 0, ...extra });

function dibujar(datos: Actividad | null | undefined, e: EstadoDibujo) {
  const { ctx, reg } = falso();
  const t = e.retrato ? TAMANO_RETRATO : TAMANO_APAISADO;
  dibujarTablero(ctx, t.ancho, t.alto, datos, tema, textos, e, 'es');
  return reg;
}

describe('semántica del chip de variación', () => {
  it('sube, baja, igual y sin base', () => {
    expect(direccionDeVariacion(12.4)).toBe('sube');
    expect(direccionDeVariacion(-3)).toBe('baja');
    expect(direccionDeVariacion(0)).toBe('igual');
    expect(direccionDeVariacion(0.04)).toBe('igual');
    expect(direccionDeVariacion(null)).toBe('sinBase');
  });

  it('el texto lleva signo explícito, no solo color', () => {
    expect(formatearVariacion(12.4, 'es')).toBe('+12,4 %');
    expect(formatearVariacion(-3, 'es')).toBe('−3 %');
    expect(formatearVariacion(0, 'es')).toBe('0 %');
  });

  it('pinta el valor con el color de éxito al subir y de peligro al bajar, y con etiqueta', () => {
    const sube = dibujar(dto(12.4), est(false));
    const chipSube = sube.textos.find((t) => t.texto === '+12,4 %');
    expect(chipSube).toBeDefined();
    expect(chipSube?.relleno).toContain(`${Math.round(tema.exito[0])}, ${Math.round(tema.exito[1])}`);
    expect(sube.textos.some((t) => t.texto === '«frente»')).toBe(true);

    const baja = dibujar(dto(-8), est(false));
    const chipBaja = baja.textos.find((t) => t.texto === '−8 %');
    expect(chipBaja?.relleno).toContain(`${Math.round(tema.peligro[0])}, ${Math.round(tema.peligro[1])}`);
  });

  it('sin base de comparación muestra la etiqueta neutra y ninguna flecha de color', () => {
    const reg = dibujar(dto(null), est(false));
    expect(reg.textos.some((t) => t.texto === '«sinBase»')).toBe(true);
    expect(reg.textos.some((t) => /^[+−]/.test(t.texto))).toBe(false);
  });
});

describe('dibujarTablero', () => {
  it.each([false, true])('con datos pinta cifra, curva, tarjetas y ticker (retrato=%s)', (retrato) => {
    const reg = dibujar(dto(5), est(retrato));
    const d = dto(5);
    expect(reg.textos.some((t) => t.texto === String(d.commits30))).toBe(true);
    for (const k of ['titulo', 'enVivo', 'racha', 'reposActivos', 'lenguajePrincipal', 'commitsSemana', 'mediaMovil']) {
      expect(reg.textos.some((t) => t.texto === `«${k}»`)).toBe(true);
    }
    expect(reg.textos.some((t) => t.texto === 'TypeScript')).toBe(true);
    expect(reg.llamadas).toEqual(expect.arrayContaining(['stroke', 'fill', 'clip', 'roundRect']));
  });

  it('«EN VIVO» solo con la captura del día: con datos viejos o sin fecha no aparece y el pie dice de cuándo son', () => {
    expect(dibujar(dto(5), est(false)).textos.some((t) => t.texto === '«enVivo»')).toBe(true);
    const viejos = { ...dto(5), actualizado: '2026-12-10' };
    const reg = dibujar(viejos, est(false));
    expect(reg.textos.some((t) => t.texto === '«enVivo»')).toBe(false);
    expect(reg.textos.some((t) => t.texto === '10/12')).toBe(true);
    const { actualizado: _omitido, ...sinFecha } = dto(5);
    void _omitido;
    expect(dibujar(sinFecha, est(true)).textos.some((t) => t.texto === '«enVivo»')).toBe(false);
  });

  it('sin datos (null) dibuja el estado vacío neutro: «Sin datos», sin cifras ni curva', () => {
    const reg = dibujar(null, est(false));
    expect(reg.textos.some((t) => t.texto === '«sinDatos»')).toBe(true);
    expect(reg.textos.some((t) => t.texto === '«enVivo»')).toBe(false);
    expect(reg.textos.some((t) => /^\d/.test(t.texto))).toBe(false);
    expect(reg.llamadas).not.toContain('clip');
  });

  it('mientras carga (undefined) no dice «Sin datos» ni dibuja datos', () => {
    const reg = dibujar(undefined, est(true));
    expect(reg.textos.some((t) => t.texto === '«sinDatos»')).toBe(false);
    expect(reg.textos.every((t) => t.texto === '«titulo»')).toBe(true);
  });

  it('las cifras cuentan: a mitad del revelado la cifra es menor que el valor real', () => {
    const d = dto(5);
    const reg = dibujar(d, est(false, { progreso: 0.3 }));
    expect(reg.textos.some((t) => t.texto === String(d.commits30))).toBe(false);
  });

  it('con progreso 0 la etiqueta del último punto no aparece', () => {
    const reg = dibujar(dto(5), est(false, { progreso: 0 }));
    expect(reg.textos.some((t) => t.texto.endsWith('«porDiaCorto»'))).toBe(false);
  });
});

describe('maqueta', () => {
  it.each([
    ['apaisada', false, TAMANO_APAISADO],
    ['retrato', true, TAMANO_RETRATO],
  ] as const)('todas las piezas caben en el lienzo (%s)', (_n, retrato, tam) => {
    const m = maqueta(retrato);
    for (const r of [m.barra, m.cifra, m.grafica, m.velas, m.lenguajes, m.ticker, ...m.kpis]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(tam.ancho);
      expect(r.y + r.h).toBeLessThanOrEqual(tam.alto);
    }
  });
});
