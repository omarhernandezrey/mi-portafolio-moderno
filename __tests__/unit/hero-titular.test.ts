/**
 * El titular de la portada teclea el nombre y el rol en dos líneas fijas. Su
 * tamaño (`.site-hero-name`, globals.css) está calculado para la línea más
 * larga de los textos actuales. Estas pruebas fijan el corte y avisan si
 * alguien cambia `hero.name` o `hero.title` por algo que ya no cabe.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { partirEnDos, puntoDeCorte } from "@/lib/tipografia/puntoDeCorte";

/** Caracteres de la línea más larga con la que se midió el divisor del CSS. */
const LINEA_MAS_LARGA_MEDIDA = "Web Full Stack".length;

const hero = (locale: "es" | "en") =>
  (
    JSON.parse(
      readFileSync(join(process.cwd(), `src/locales/${locale}/common.json`), "utf8"),
    ) as { hero: { name: string; title: string } }
  ).hero;

describe("puntoDeCorte", () => {
  it("parte por el espacio que deja las dos mitades más parejas", () => {
    expect(partirEnDos("Omar Hernández Rey")).toEqual(["Omar", "Hernández Rey"]);
    expect(partirEnDos("Desarrollador Web Full Stack")).toEqual([
      "Desarrollador",
      "Web Full Stack",
    ]);
    expect(partirEnDos("Full Stack Web Developer")).toEqual(["Full Stack", "Web Developer"]);
  });

  it("no parte una cadena sin espacios", () => {
    expect(puntoDeCorte("Omar")).toBe(-1);
    expect(partirEnDos("Omar")).toEqual(["Omar", ""]);
    expect(puntoDeCorte("")).toBe(-1);
  });

  it("no pierde ni duplica caracteres al partir", () => {
    for (const cadena of ["a b", "uno dos tres cuatro", " borde", "borde "]) {
      const [primera, segunda] = partirEnDos(cadena);
      expect(`${primera} ${segunda}`).toBe(cadena);
    }
  });
});

describe("titular de la portada", () => {
  it.each(["es", "en"] as const)(
    "en %s, ninguna línea supera la medida con la que se calculó el tamaño",
    (locale) => {
      const { name, title } = hero(locale);
      for (const cadena of [name, title]) {
        for (const linea of partirEnDos(cadena)) {
          // Si esto falla: vuelve a medir el ancho en em de la línea nueva y
          // ajusta el divisor de `.site-hero-name` en globals.css.
          expect(linea.length).toBeLessThanOrEqual(LINEA_MAS_LARGA_MEDIDA);
        }
      }
    },
  );

  it("el tamaño del titular sale de la columna, con respaldo por ancho de ventana", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const regla = css.slice(css.indexOf(".site-hero-name {"));
    expect(regla).toContain("white-space: nowrap");
    expect(regla).toContain("min-height: 2.16em");
    expect(css).toMatch(/@supports \(font-size: 1cqi\) \{\s*\.site-hero-name \{\s*font-size: min\(calc\(100cqi \/ 7\.5\), 5rem\)/);
  });
});
