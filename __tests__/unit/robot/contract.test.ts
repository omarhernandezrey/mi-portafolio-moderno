import { PANTALLA } from '@/lib/robot/tabletScreen';
import raw from '@/lib/robot/contrato.json';
import {
  capaDe,
  clipsDeCapa,
  contrato,
  esAditivo,
  parseContrato,
  siguienteDe,
  tipoDe,
} from '@/lib/robot/contract';

describe('contrato del robot', () => {
  it('valida contrato.json y trae los 37 clips y 18 morphs', () => {
    expect(Object.keys(contrato.clips)).toHaveLength(37);
    expect(contrato.morph_targets).toHaveLength(18);
    expect(contrato.archivo).toBe('robotcito_v13.glb');
  });

  it('trae las medidas de la tablet del v10 y coinciden con PANTALLA', () => {
    expect(contrato.tablet).toMatchObject({ display_ancho: 0.4984, display_alto: 0.2884, z_max_decorados_frontales: 0.0112 });
    expect(PANTALLA.width).toBe(contrato.tablet?.display_ancho);
    expect(PANTALLA.height).toBe(contrato.tablet?.display_alto);
    expect(PANTALLA.z).toBeCloseTo((contrato.tablet?.z_max_decorados_frontales ?? 0) + 0.0005, 6);
  });

  it('capaDe / tipoDe / esAditivo', () => {
    expect(capaDe('Tablet_Sacar')).toBe('base');
    expect(capaDe('Mover_Arriba')).toBe('movimiento');
    expect(capaDe('Gesto_Feliz')).toBe('gesto');
    expect(capaDe('Parpadeo')).toBe('cara');
    expect(tipoDe('Tablet_Sacar')).toBe('una_vez');
    expect(tipoDe('Gesto_Hablar')).toBe('bucle');
    expect(esAditivo('Gesto_Feliz')).toBe(true);
    expect(esAditivo('Mover_Abajo')).toBe(true);
    expect(esAditivo('Tablet_Sostener')).toBe(false);
    expect(esAditivo('Guino')).toBe(false);
    expect(() => capaDe('Inexistente')).toThrow(/no está en el contrato/);
  });

  it('siguienteDe encadena las bases una_vez', () => {
    expect(siguienteDe('Tablet_Sacar')).toBe('Tablet_Sostener');
    expect(siguienteDe('Tablet_Presentar')).toBe('Tablet_Conversar');
    expect(siguienteDe('Tablet_Sostener')).toBeNull();
  });

  it('las variantes verticales de la tablet son bases de dos manos y encadenan', () => {
    for (const n of ['Tablet_Presentar_Vertical', 'Tablet_Conversar_Vertical', 'Tablet_Retirar_Vertical']) {
      expect(contrato.bases_dos_manos).toContain(n);
      expect(capaDe(n)).toBe('base');
    }
    expect(tipoDe('Tablet_Conversar_Vertical')).toBe('bucle');
    expect(siguienteDe('Tablet_Presentar_Vertical')).toBe('Tablet_Conversar_Vertical');
    expect(siguienteDe('Tablet_Retirar_Vertical')).toBe('Tablet_Sostener');
  });

  it('clipsDeCapa lista 11 bases y 3 clips de cara', () => {
    expect(clipsDeCapa('base')).toHaveLength(11);
    expect(clipsDeCapa('cara').sort()).toEqual(['Guino', 'Hablar_Boca', 'Parpadeo']);
  });

  it('rechaza un contrato inválido con un mensaje claro', () => {
    const roto = structuredClone(raw) as Record<string, unknown>;
    (roto.clips as Record<string, { tipo: string }>).Tablet_Sacar.tipo = 'raro';
    expect(() => parseContrato(roto)).toThrow(/contrato\.json del robot inválido/);
  });

  it('rechaza referencias cruzadas rotas', () => {
    const roto = structuredClone(raw) as Record<string, unknown>;
    (roto.siguiente as Record<string, string>).Tablet_Sacar = 'Gesto_Feliz';
    expect(() => parseContrato(roto)).toThrow(/siguiente/);
  });
});
