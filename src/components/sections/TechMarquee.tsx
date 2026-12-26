"use client";

import React from "react";
import { resolveIcon } from "@/lib/portfolio/source/icon-registry";
import {
  marqueeTechnologies,
  type MarqueeTechnology,
} from "@/lib/portfolio/source/technologies";
import SectionHeading from "../shared/SectionHeading";
import styles from "./TechMarquee.module.css";

// El stack completo (42 tecnologías) vivía aquí inline, con el icono en JSX.
// Ahora son datos puros en src/lib/portfolio/source/technologies.ts: el icono
// es una clave (`iconKey`) que resuelve el registro. Mismo orden, mismos
// nombres, mismos colores; el icono se sigue pintando sin props.

interface TechCardProps {
  tech: MarqueeTechnology;
}

const TechCard: React.FC<TechCardProps> = ({ tech }) => {
  const Icon = resolveIcon(tech.iconKey);

  return (
    <div className="group relative flex-shrink-0">
      <div className="relative flex h-24 w-24 flex-col items-center justify-center rounded-card border border-[color:var(--site-line)] bg-card-bg transition-[transform,border-color] duration-base ease-out-expo group-hover:-translate-y-1 group-hover:border-[color:var(--site-line-strong)] group-focus-within:-translate-y-1 group-focus-within:border-[color:var(--site-line-strong)] md:h-28 md:w-28">
        <div className="relative z-10 text-5xl md:text-6xl" style={{ color: tech.color }}>
          {/* Falso positivo de `react-hooks/static-components`: la regla ve una
              llamada a función devolviendo algo que se usa como componente y
              asume que se crea en cada render. `resolveIcon` NO crea nada —
              solo busca la clave en `portfolioIconRegistry`, un objeto
              constante a nivel de módulo (icon-registry.tsx:121), así que la
              referencia es estable entre renders. Verificado antes de
              silenciarlo. */}
          {/* eslint-disable-next-line react-hooks/static-components */}
          {Icon ? <Icon /> : null}
        </div>
      </div>
      <p className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 -translate-x-1/2 whitespace-nowrap rounded-chip border border-[color:var(--site-line-strong)] bg-card-bg px-2.5 py-1 font-mono text-xs text-text-main opacity-0 transition-opacity duration-base group-hover:opacity-100">
        {tech.name}
      </p>
    </div>
  );
};

interface TechRowProps {
  technologies: MarqueeTechnology[];
  rowIdPrefix: string;
  ariaLabel: string;
}

const TechRow: React.FC<TechRowProps> = ({ technologies, rowIdPrefix, ariaLabel }) => (
  <div className="relative isolate">
    <div className={`${styles.track} gap-6 relative z-10 pb-12`} aria-label={ariaLabel}>
      {technologies.map((tech, index) => (
        <TechCard key={`${rowIdPrefix}-a-${index}`} tech={tech} />
      ))}
      {technologies.map((tech, index) => (
        <TechCard key={`${rowIdPrefix}-b-${index}`} tech={tech} />
      ))}
    </div>
  </div>
);

const TechMarquee: React.FC = () => {
  return (
    <section className="site-section site-section--tight site-section--band overflow-hidden">
      <div className="site-wrap">
        <SectionHeading
          size="sm"
          kicker="Tecnologías" title="Stack Tecnológico" lead="Tecnologías y herramientas con las que trabajo"
          meta="Desarrollo Full Stack"
        />
      </div>

      <TechRow technologies={marqueeTechnologies} rowIdPrefix="stack" ariaLabel="Tech stack" />
    </section>
  );
};

export default TechMarquee;
