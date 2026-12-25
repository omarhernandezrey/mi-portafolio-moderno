/**
 * Índice del espacio por el que una cadena se parte en dos líneas: el que
 * deja las dos mitades más parejas («Omar / Hernández Rey», «Desarrollador /
 * Web Full Stack»). Devuelve -1 si la cadena no tiene espacios.
 *
 * Lo usa el titular de la portada, que teclea su texto letra a letra: el
 * salto se decide de antemano para que no lo elija el navegador a medio
 * teclear, que recolocaría lo ya escrito.
 */
export function puntoDeCorte(cadena: string): number {
  let mejor = -1;
  let mejorLargo = Infinity;
  for (let i = cadena.indexOf(" "); i !== -1; i = cadena.indexOf(" ", i + 1)) {
    const largo = Math.max(i, cadena.length - i - 1);
    if (largo < mejorLargo) {
      mejorLargo = largo;
      mejor = i;
    }
  }
  return mejor;
}

/** Las dos líneas en que queda partida la cadena (la segunda, vacía si no hay corte). */
export function partirEnDos(cadena: string): [string, string] {
  const corte = puntoDeCorte(cadena);
  return corte === -1 ? [cadena, ""] : [cadena.slice(0, corte), cadena.slice(corte + 1)];
}
