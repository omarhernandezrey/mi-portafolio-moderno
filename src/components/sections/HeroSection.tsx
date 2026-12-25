"use client";

import React, { useRef, useEffect } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { puntoDeCorte } from "@/lib/tipografia/puntoDeCorte";

/**
 * Máquina de escribir propia, sin dependencias — tipea y borra en loop
 * infinito alternando entre `strings`. Deliberadamente NO usa la librería
 * typewriter-effect: esa usa requestAnimationFrame internamente, que Chrome
 * pausa por completo en pestañas ocultas/sin foco (comprobado leyendo su
 * código fuente); setTimeout no tiene ese problema.
 *
 * Arranca con la primera cadena ya escrita: así el nombre va en el HTML del
 * servidor (se lee sin JavaScript y es lo primero que pinta el navegador) y
 * el bucle empieza borrándola. Con «reducir movimiento» no hay bucle: la
 * primera cadena se queda fija.
 */
function useTypewriterLoop(
  strings: string[],
  { typeSpeed = 55, deleteSpeed = 30, pauseMs = 1800 } = {}
) {
  const [estado, setEstado] = React.useState({ indice: 0, texto: strings[0] ?? "" });

  useEffect(() => {
    const primera = strings[0] ?? "";
    setEstado({ indice: 0, texto: primera });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let stringIndex = 0;
    let charIndex = primera.length;
    let deleting = false;
    let timeoutId: ReturnType<typeof setTimeout>;

    const tick = () => {
      const current = strings[stringIndex] ?? "";
      if (!deleting) {
        charIndex++;
        setEstado({ indice: stringIndex, texto: current.slice(0, charIndex) });
        if (charIndex >= current.length) {
          timeoutId = setTimeout(() => {
            deleting = true;
            tick();
          }, pauseMs);
          return;
        }
        timeoutId = setTimeout(tick, typeSpeed);
      } else {
        charIndex--;
        setEstado({ indice: stringIndex, texto: current.slice(0, charIndex) });
        if (charIndex <= 0) {
          deleting = false;
          stringIndex = (stringIndex + 1) % strings.length;
        }
        timeoutId = setTimeout(tick, deleteSpeed);
      }
    };

    timeoutId = setTimeout(() => {
      deleting = true;
      tick();
    }, pauseMs);
    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strings.join("|"), typeSpeed, deleteSpeed, pauseMs]);

  return estado;
}

/**
 * Componente hoja aislado: el estado del tipeo cambia cada 30-55ms, y si
 * viviera en HeroSection cada tick re-renderizaría TODO el árbol. Eso saturaba el hilo
 * principal. Aislando el estado aquí, solo este nodo se vuelve a renderizar
 * en cada letra.
 *
 * El salto de línea está decidido de antemano (`puntoDeCorte`) y no lo elige
 * el navegador: si lo eligiera, cada palabra que no cabe saltaría a la línea
 * siguiente a medio teclear y recolocaría lo ya escrito.
 */
function TypedNameOrRole({ strings }: { strings: string[] }) {
  const { indice, texto } = useTypewriterLoop(strings);
  const corte = puntoDeCorte(strings[indice] ?? "");
  const enSegunda = corte !== -1 && texto.length > corte;
  const cursor = <span className="animate-pulse motion-reduce:animate-none">_</span>;
  return (
    <>
      <span className="block">
        {enSegunda ? texto.slice(0, corte) : texto}
        {!enSegunda && cursor}
      </span>
      <span className="block">
        {enSegunda && texto.slice(corte + 1)}
        {enSegunda && cursor}
      </span>
    </>
  );
}

const STACK_PRINCIPAL = ["React", "Next.js", "Node.js", "TypeScript"] as const;

const ESPECIFICACIONES = [
  { clave: "hero.spec.projects.label", valor: "hero.spec.projects.value" },
  { clave: "hero.spec.experience.label", valor: "hero.spec.experience.value" },
  { clave: "hero.spec.response.label", valor: "hero.spec.response.value" },
] as const;

const aplicarMarcas = (texto: string): string =>
  texto
    .replace(/\[\[b\]\](.*?)\[\[\/b\]\]/g, '<strong class="font-semibold text-text-main">$1</strong>')
    .replace(
      /\[\[hl\]\](.*?)\[\[\/hl\]\]/g,
      '<strong class="font-semibold text-text-main underline decoration-primary/70 decoration-1 underline-offset-4">$1</strong>'
    );

export default function HeroSection() {
  const projectsRef = useRef<HTMLElement | null>(null);
  const { t } = useTranslation();

  const handleViewProjects = () => {
    if (!projectsRef.current) {
      projectsRef.current = document.querySelector("#projects");
    }
    projectsRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleContact = () => {
    const contactSection = document.querySelector("#contact");
    contactSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      id="hero"
      className="relative w-full pt-16 pb-12 lg:pt-[72px] lg:pb-0 lg:flex lg:items-center lg:min-h-[min(100svh,56rem)]"
    >
      <div className="grid-editorial w-full items-center gap-y-10 py-10 lg:py-16">
        {/* Columna principal: rótulo + titular + descripción + CTA */}
        <div className="col-span-12 lg:col-span-7 [container-type:inline-size]">
          <h1
            className="hero-reveal site-kicker mb-6 !text-[0.75rem] !tracking-[0.16em] sm:!text-[0.8125rem]"
            style={{ "--reveal-y": "-12px" } as React.CSSProperties}
          >
            {t("hero.h1")}
          </h1>

          <p
            className="hero-reveal font-display italic text-[1.25rem] sm:text-2xl leading-tight text-[color:var(--site-ink-soft)] mb-2"
            style={{ "--reveal-delay": "0.08s" } as React.CSSProperties}
          >
            {t("hero.greeting")}
          </p>

          {/* Nombre + rol — una sola máquina de escribir en bucle que alterna
              entre ambos, siempre en dos líneas de alto fijo: el tecleo no
              mueve lo de abajo. El tamaño lo fija `.site-hero-name`
              (globals.css) para que la línea más larga llene la columna sin
              desbordar. El texto animado se oculta a los lectores de
              pantalla, que reciben las dos cadenas de una vez. */}
          <p className="sr-only">
            {t("hero.name")} — {t("hero.title")}
          </p>
          <div
            aria-hidden="true"
            className="hero-reveal site-hero-name mb-6 font-display font-normal text-text-main"
            style={{ "--reveal-delay": "0.16s" } as React.CSSProperties}
          >
            <TypedNameOrRole strings={[t("hero.name"), t("hero.title")]} />
          </div>

          <p
            className="hero-reveal site-lead mb-8 [&_strong]:text-text-main"
            style={{ "--reveal-delay": "0.24s" } as React.CSSProperties}
            dangerouslySetInnerHTML={{ __html: aplicarMarcas(t("hero.subtitle")) }}
          />

          <div
            className="hero-reveal flex flex-col gap-3 sm:flex-row sm:flex-wrap"
            style={{ "--reveal-delay": "0.32s" } as React.CSSProperties}
          >
            <button
              type="button"
              onClick={handleContact}
              className="site-btn site-btn--primary site-btn--lg w-full sm:w-auto"
              aria-label={t("hero.ariaLabel")}
            >
              {t("hero.ctaPrimary")}
            </button>
            <button
              type="button"
              onClick={handleViewProjects}
              className="site-btn site-btn--ghost site-btn--lg w-full sm:w-auto"
            >
              {t("hero.viewProjects")}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        {/* Ficha: estado y stack siempre; las tres cifras solo desde lg */}
        <aside
          className="hero-reveal col-span-12 lg:col-span-4 lg:col-start-9"
          style={{ "--reveal-y": "20px", "--reveal-delay": "0.4s" } as React.CSSProperties}
        >
          <div className="site-card p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-primary"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-text-main">{t("hero.status")}</p>
            </div>

            <dl className="site-spec mt-4 hidden lg:block">
              {ESPECIFICACIONES.map(({ clave, valor }) => (
                <div key={clave}>
                  <dt>{t(clave)}</dt>
                  <dd>{t(valor)}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5 border-t border-[color:var(--site-line)] pt-4">
              <p className="mb-2.5 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                {t("hero.stackLabel")}
              </p>
              <ul className="flex flex-wrap gap-2">
                {STACK_PRINCIPAL.map((tech) => (
                  <li key={tech} className="site-chip">
                    {tech}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
