/**
 * Transmisor del texto del modelo mientras escribe. Del texto crudo que llega a trozos solo deja salir lo que ya es
 * definitivo, con las mismas reglas que el texto final:
 *  - oraciones completas (puntuación final seguida de espacio: un punto de miles no corta una cifra);
 *  - sin marcas internas del modelo (si la respuesta abre con marca y corchete no se transmite nada);
 *  - sin avisos de autorización o privacidad propios del modelo: el oficial lo pone el servidor al final;
 *  - sin cifras que no salgan de los datos o de las herramientas del turno.
 * En cuanto una oración no pasa, la transmisión se detiene para esa llamada: lo que falte llega con el texto final.
 * Así lo transmitido es siempre el principio del texto final, salvo que el turno lo retire (herramienta, cifra
 * rechazada o fallo), y para eso está el evento `reiniciar`.
 */
import { revisarCifras } from '@/lib/bot/cifras';
import { abreConMarcaYCorchete, quitarMarcasInternas } from '@/lib/bot/marcas';
import { esAviso, oraciones } from '@/lib/bot/textoFinal';

export interface OpcionesTransmisor {
  idioma: 'es' | 'en';
  /** Cifras que las herramientas del turno ya devolvieron; se consultan en cada corte. */
  extras: () => Iterable<number>;
  /** Recibe el texto visible completo cada vez que crece. Si lanza, la transmisión sigue. */
  alAvance: (textoVisible: string) => void;
}

export interface Transmisor {
  /** Un trozo más del texto crudo, tal como llega de la API. Nunca lanza. */
  alTexto(trozo: string): void;
  /** Lo último que se anunció como visible. */
  visible(): string;
}

/** Corte posible: puntuación final (y su cierre) seguida de espacio. Mismo criterio que `oraciones`. */
const CORTE = /[.!?…]+["»”')\]]*(?=\s)/gu;

/** Párrafos como en el texto final: recortados, sin vacíos, separados por una línea en blanco. */
const normalizar = (t: string): string =>
  t
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join('\n\n');

export function crearTransmisor({ idioma, extras, alAvance }: OpcionesTransmisor): Transmisor {
  let crudo = '';
  /** Hasta dónde del texto crudo ya se revisaron cortes. */
  let revisado = 0;
  let visible = '';
  let detenido = false;

  const admisible = (candidato: string): boolean =>
    !oraciones(candidato).some(esAviso) && revisarCifras(candidato, { idioma, extras: extras() }).ok;

  return {
    alTexto(trozo) {
      if (detenido || !trozo) return;
      try {
        crudo += trozo;
        if (abreConMarcaYCorchete(crudo)) {
          detenido = true;
          return;
        }
        let nuevo = visible;
        const corte = new RegExp(CORTE.source, CORTE.flags);
        corte.lastIndex = revisado;
        for (let m = corte.exec(crudo); m; m = corte.exec(crudo)) {
          const fin = m.index + m[0].length;
          const candidato = normalizar(quitarMarcasInternas(crudo.slice(0, fin)));
          if (!admisible(candidato)) {
            detenido = true;
            break;
          }
          nuevo = candidato;
          revisado = fin;
        }
        if (nuevo === visible) return;
        visible = nuevo;
      } catch {
        // Una revisión que falla no tumba la llamada: se deja de transmitir y el texto llega completo al final.
        detenido = true;
        return;
      }
      try {
        alAvance(visible);
      } catch {
        /* la interfaz es de cortesía: si falla, la transmisión sigue y el texto final llega igual */
      }
    },
    visible: () => visible,
  };
}
