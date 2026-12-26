"use client";

import { useMemo } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { servicesData, getLocalizedServicesData } from "@/lib/servicesData";
import ServiceCard3D from "@/components/shared/ServiceCard3D";
import ScrollReveal from "@/components/shared/ScrollReveal";
import SectionHeading from "@/components/shared/SectionHeading";

const irAContacto = () => {
  document.querySelector("#contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
};

export default function ServicesSection() {
  const { t, language } = useTranslation();
  const localizedServices = useMemo(() => getLocalizedServicesData(servicesData, language), [language]);

  return (
    <section id="services" className="site-section site-section--rule">
      <div className="site-wrap">
        <ScrollReveal y={24}>
          <SectionHeading
            kicker={t("services.badge")}
            title={t("services.title")}
            lead={t("services.description")}
          />
        </ScrollReveal>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {localizedServices.map((service, index) => (
            <ScrollReveal key={service.title} y={24} delay={index * 0.06} className="h-full">
              <ServiceCard3D
                title={service.title}
                description={service.description}
                badge={service.badge}
                onHire={irAContacto}
              />
            </ScrollReveal>
          ))}
        </div>

        <ScrollReveal y={16} delay={0.2} className="mt-10">
          <button
            type="button"
            onClick={irAContacto}
            className="site-btn site-btn--primary site-btn--lg w-full sm:w-auto"
            aria-label={t("hero.ariaLabel")}
          >
            {t("services.cta")}
            <span aria-hidden="true">→</span>
          </button>
        </ScrollReveal>
      </div>
    </section>
  );
}
