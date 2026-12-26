import { diaEnBogota, serieDiaria, serieMensual, serieSemanal, diaCubiertoDesde, serieCubierta } from '@/lib/metrics/agrupar';

/** 15 de diciembre de 2026, mediodía en Bogotá. */
const HOY = new Date('2026-12-15T17:00:00Z');

describe('diaEnBogota', () => {
  it('la madrugada UTC todavía es el día anterior en Bogotá (UTC−5)', () => {
    expect(diaEnBogota('2026-12-15T03:30:00Z')).toBe('2026-12-14');
    expect(diaEnBogota('2026-12-15T05:00:00Z')).toBe('2026-12-15');
    expect(diaEnBogota(HOY)).toBe('2026-12-15');
  });

  it('una fecha ilegible no se convierte en un día inventado', () => {
    expect(diaEnBogota('no es una fecha')).toBeNull();
  });
});

describe('serieDiaria', () => {
  it('un punto por día, hoy incluido, con cero donde no hubo filas', () => {
    const serie = serieDiaria(
      [{ fecha: '2026-12-15T15:00:00Z' }, { fecha: '2026-12-15T03:00:00Z' }, { fecha: '2026-12-13T12:00:00Z' }],
      4,
      HOY,
    );
    expect(serie).toEqual([
      { fecha: '2026-12-12', valor: 0 },
      { fecha: '2026-12-13', valor: 1 },
      { fecha: '2026-12-14', valor: 1 },
      { fecha: '2026-12-15', valor: 1 },
    ]);
  });

  it('suma `valor` si la fila lo trae e ignora lo que cae fuera de la ventana o no tiene fecha', () => {
    const serie = serieDiaria(
      [
        { fecha: '2026-12-15T15:00:00Z', valor: 250 },
        { fecha: '2026-12-15T16:00:00Z', valor: 100.5 },
        { fecha: '2026-11-01T16:00:00Z', valor: 999 },
        { fecha: null, valor: 999 },
        { fecha: 'basura', valor: 999 },
      ],
      2,
      HOY,
    );
    expect(serie).toEqual([
      { fecha: '2026-12-14', valor: 0 },
      { fecha: '2026-12-15', valor: 350.5 },
    ]);
  });

  it('sin días pedidos no hay serie', () => {
    expect(serieDiaria([{ fecha: '2026-12-15T15:00:00Z' }], 0, HOY)).toEqual([]);
  });
});

describe('serieSemanal', () => {
  it('cada punto suma 7 días seguidos y el último tramo termina hoy', () => {
    const serie = serieSemanal(
      [
        { fecha: '2026-12-15T15:00:00Z' }, // hoy
        { fecha: '2026-12-09T15:00:00Z' }, // primer día del último tramo
        { fecha: '2026-12-08T15:00:00Z' }, // último día del tramo anterior
        { fecha: '2026-12-01T15:00:00Z' }, // fuera: el tramo anterior empieza el 2
      ],
      2,
      HOY,
    );
    expect(serie).toEqual([
      { fecha: '2026-12-02', valor: 1 },
      { fecha: '2026-12-09', valor: 2 },
    ]);
  });
});

describe('serieMensual', () => {
  it('un punto por mes de calendario, el actual incluido, con ceros', () => {
    const serie = serieMensual(
      [
        { fecha: '2026-12-03T15:00:00Z', valor: 100 },
        { fecha: '2026-12-10T15:00:00Z', valor: 50 },
        { fecha: '2026-10-31T23:00:00Z', valor: 7 },
        { fecha: '2026-09-30T23:00:00Z', valor: 999 },
      ],
      3,
      HOY,
    );
    expect(serie).toEqual([
      { fecha: '2026-10-01', valor: 7 },
      { fecha: '2026-11-01', valor: 0 },
      { fecha: '2026-12-01', valor: 150 },
    ]);
  });

  it('el mes se decide con la hora de Bogotá, no con la UTC', () => {
    // 1 de diciembre 02:00 UTC = 30 de noviembre 21:00 en Bogotá.
    const serie = serieMensual([{ fecha: '2026-12-01T02:00:00Z' }], 2, HOY);
    expect(serie).toEqual([
      { fecha: '2026-11-01', valor: 1 },
      { fecha: '2026-12-01', valor: 0 },
    ]);
  });

  it('cruza el cambio de año', () => {
    const enero = new Date('2027-01-10T17:00:00Z');
    expect(serieMensual([], 3, enero).map((p) => p.fecha)).toEqual(['2026-11-01', '2026-12-01', '2027-01-01']);
  });
});

describe('cobertura de una lectura sin paginar', () => {
  const filas = [{ fecha: '2026-12-10T15:00:00Z' }, { fecha: '2026-11-20T15:00:00Z' }, { fecha: '2026-12-01T15:00:00Z' }];

  it('por debajo del tope, el histórico está completo', () => {
    expect(diaCubiertoDesde(filas, 1000)).toBeNull();
  });

  it('al llegar al tope, solo se garantiza lo posterior al día de la fila más antigua', () => {
    expect(diaCubiertoDesde(filas, 3)).toBe('2026-11-20');
  });

  it('una serie está cubierta si empieza después de ese día', () => {
    const diciembre = [{ fecha: '2026-12-01', valor: 2 }];
    const noviembre = [{ fecha: '2026-11-01', valor: 1 }, ...diciembre];
    expect(serieCubierta(noviembre, null)).toBe(true);
    expect(serieCubierta(diciembre, '2026-11-20')).toBe(true);
    expect(serieCubierta(noviembre, '2026-11-20')).toBe(false);
    // El propio día límite puede estar a medias: tampoco se da por cubierto.
    expect(serieCubierta([{ fecha: '2026-11-20', valor: 1 }], '2026-11-20')).toBe(false);
    expect(serieCubierta([], '2026-11-20')).toBe(false);
  });
});

describe('fechas de calendario sin hora', () => {
  it('una fecha `AAAA-MM-DD` (columna DATE) ya es un día: no se desplaza a Bogotá', () => {
    expect(diaEnBogota('2026-12-03')).toBe('2026-12-03');
    expect(serieMensual([{ fecha: '2026-12-01', valor: 40 }], 2, new Date('2026-12-15T17:00:00Z'))).toEqual([
      { fecha: '2026-11-01', valor: 0 },
      { fecha: '2026-12-01', valor: 40 },
    ]);
  });

  it('una fecha de calendario imposible no cuenta', () => {
    expect(diaEnBogota('2026-13-40')).toBeNull();
  });
});
