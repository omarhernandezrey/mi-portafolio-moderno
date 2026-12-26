"use client";

import React from "react";
import { useTranslation } from "@/hooks/useTranslation";
import ScrollReveal from "../shared/ScrollReveal";
import SectionHeading from "../shared/SectionHeading";
import ProfileCard from "./ProfileCard";
import { resolveIcon } from "@/lib/portfolio/source/icon-registry";
import { interestsData, personalData as personalDataFields } from "@/lib/portfolio/source/about";

/** Claves de marcador del texto de «Sobre mí» → clave i18n que se pinta en negrita. */
const MARCADORES = [
  ["name", "about.name"],
  ["role", "about.role"],
  ["frontend", "about.frontend"],
  ["backend", "about.backend"],
  ["degree", "about.degree"],
  ["university", "about.university"],
  ["platform", "about.platform"],
] as const;

const AboutSection: React.FC = () => {
  const { t } = useTranslation();
  // CV único (ES/EN): Omar la coloca en public/files/.
  const cvDownloadPath = "/files/Omar_Hernandez_Rey_Full_Stack_Developer_CV.pdf";

  /* Los datos viven en src/lib/portfolio/source/about.ts; el módulo guarda
     las CLAVES de i18n y el texto lo resuelve t() aquí. */
  const personalData = personalDataFields.map((field) => ({
    label: t(field.labelKey),
    value: t(field.valueKey),
  }));

  const descripcion = MARCADORES.reduce(
    (texto, [marcador, clave]) => texto.replace(`[[${marcador}]]`, `<strong>${t(clave)}</strong>`),
    t("about.description")
  );

  return (
    <section id="about" className="site-section site-section--rule">
      <div className="site-wrap">
        <ScrollReveal y={24}>
          <SectionHeading kicker={t("about.badge")} title={t("about.title")} />
        </ScrollReveal>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)] lg:gap-y-0">
          <ScrollReveal y={24} className="lg:col-span-5">
            <ProfileCard name={t("about.name")} tagline={t("about.role")} cvPath={cvDownloadPath} />
          </ScrollReveal>

          <ScrollReveal y={24} delay={0.08} className="lg:col-span-7 lg:col-start-6">
            <div className="site-prose" dangerouslySetInnerHTML={{ __html: `<p>${descripcion}</p>` }} />

            <dl className="site-spec mt-8 max-w-[34rem] border-b border-[color:var(--site-line)]">
              {personalData.map((item) => (
                <div key={item.label}>
                  <dt>{item.label}</dt>
                  <dd>{item.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-12">
              <SectionHeading
                size="sm"
                as="h3"
                kicker={t("about.interests.badge")}
                title={t("about.interests.title")}
                className="!mb-5"
              />
              <ul className="grid grid-cols-1 border-t border-[color:var(--site-line)] sm:grid-cols-2">
                {interestsData.map((item) => {
                  const Icon = resolveIcon(item.iconKey);
                  return (
                    <li key={item.title} className="border-b border-[color:var(--site-line)]">
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[3.25rem] items-center gap-3 py-3 text-[0.9375rem] font-semibold !text-[color:var(--text-color)] transition-colors duration-base ease-out-expo hover:underline hover:decoration-primary hover:underline-offset-4"
                      >
                        {Icon ? (
                          <span className="text-[color:var(--site-accent-ink)]" aria-hidden="true">
                            <Icon size={20} strokeWidth={1.5} />
                          </span>
                        ) : null}
                        {item.title}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
