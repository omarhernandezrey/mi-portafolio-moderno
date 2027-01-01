import { RUTA_POLITICA_PRIVACIDAD } from '@/data/bot-ventas';

/** Un trozo del texto de un mensaje: texto plano o una ruta interna que se pinta como enlace. */
export type TrozoMensaje = { tipo: 'texto'; texto: string } | { tipo: 'enlace'; ruta: string };

/**
 * Rutas internas que el chat convierte en enlace dentro de las respuestas del robot. Lista cerrada:
 * hoy solo la política, que el servidor anexa tal cual al aviso de autorización (`AVISO_AUTORIZACION`).
 */
export const ENLACES_INTERNOS_CHAT: readonly string[] = [RUTA_POLITICA_PRIVACIDAD];

const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Parte `texto` en trozos de texto y de enlace. Solo reconoce las `rutas` dadas, escritas como palabra
 * suelta: al principio o tras un espacio o un paréntesis, y seguidas del final, de un espacio o de un
 * signo de puntuación que cierra la frase. Así `https://otro.example/privacidad`, `/privacidad-falsa` o
 * `/privacidad?x=1` quedan como texto. Nada se interpreta como HTML: el componente pinta cada trozo
 * como nodo de texto o como un enlace cuyo destino es una de las rutas de la lista.
 */
export function partirEnlacesInternos(texto: string, rutas: readonly string[]): TrozoMensaje[] {
  if (texto === '') return [];
  if (rutas.length === 0) return [{ tipo: 'texto', texto }];
  // Sin lookbehind: Safari anterior a 16.4 lo rechaza y rompería cada burbuja. El carácter previo se captura aparte.
  const patron = new RegExp(`(^|[\\s(])(${rutas.map(escapar).join('|')})(?=$|\\s|[.,;:!?)»"”](?:$|\\s))`, 'g');
  const trozos: TrozoMensaje[] = [];
  let desde = 0;
  for (const m of texto.matchAll(patron)) {
    const i = (m.index ?? 0) + m[1].length;
    if (i > desde) trozos.push({ tipo: 'texto', texto: texto.slice(desde, i) });
    trozos.push({ tipo: 'enlace', ruta: m[2] });
    desde = i + m[2].length;
  }
  if (desde < texto.length) trozos.push({ tipo: 'texto', texto: texto.slice(desde) });
  return trozos;
}
