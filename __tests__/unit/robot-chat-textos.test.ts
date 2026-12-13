import es from '@/locales/es/common.json';
import en from '@/locales/en/common.json';
import { AVISO_DATOS, PRIMER_MENSAJE, RUTA_POLITICA_PRIVACIDAD } from '@/data/bot-ventas';

describe('textos fijos del chat del bot', () => {
  it('es/common.json repite exactamente PRIMER_MENSAJE y AVISO_DATOS', () => {
    expect(es.robotChat.intro).toBe(PRIMER_MENSAJE);
    expect(es.robotChat.dataNotice).toBe(AVISO_DATOS);
    expect(es.robotChat.privacyLink.length).toBeGreaterThan(0);
  });

  it('en/common.json trae las mismas claves, avisa de la IA y del guardado', () => {
    expect(Object.keys(en.robotChat)).toEqual(expect.arrayContaining(['intro', 'dataNotice', 'privacyLink']));
    expect(en.robotChat.intro).toMatch(/artificial intelligence/i);
    expect(en.robotChat.dataNotice).toMatch(/saved/i);
  });

  it('la política de privacidad vive en /privacidad', () => {
    expect(RUTA_POLITICA_PRIVACIDAD).toBe('/privacidad');
  });
});
