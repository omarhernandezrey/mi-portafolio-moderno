"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import Image from "next/image";
import { MdColorLens } from "react-icons/md";
import { usePalette } from "../../hooks/usePalette";
import { useTranslation } from "../../hooks/useTranslation";
import LanguageSelector from "./LanguageSelector";

const SECCIONES = [
  "#hero",
  "#about",
  "#education",
  "#skills",
  "#projects",
  "#services",
  "#contact",
];

const NavbarDesktop = () => {
  const pathname = usePathname();
  const locale = useLocale();
  const [activeSection, setActiveSection] = useState("#hero");
  const { togglePalette } = usePalette();
  const { t } = useTranslation();

  // Detecta la sección visible (solo tiene sentido en la portada).
  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 100;

      for (let i = SECCIONES.length - 1; i >= 0; i--) {
        const section = document.querySelector(SECCIONES[i]);
        if (
          section &&
          section.getBoundingClientRect().top + window.scrollY <= scrollPosition
        ) {
          setActiveSection(SECCIONES[i]);
          break;
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleLinkClick = (id: string) => {
    const prefix = locale === "es" ? "" : `/${locale}`;

    // Si estamos en otra página y es un link interno, redirigir al home con el ancla
    if (pathname !== "/" && id.startsWith("#")) {
      window.location.href = `${prefix}/${id}`;
      return;
    }

    const element = document.querySelector(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const navLinks = React.useMemo(
    () => [
      { id: "#hero", label: t("navigation.home") },
      { id: "#about", label: t("navigation.about") },
      { id: "#education", label: t("navigation.education") },
      { id: "#skills", label: t("navigation.skills") },
      { id: "#projects", label: t("navigation.projects") },
      { id: "#services", label: t("navigation.services") },
      { id: "#contact", label: t("navigation.contact") },
    ],
    [t],
  );

  // En páginas interiores las secciones de la portada no existen: no hay
  // enlace «actual» que marcar.
  const isHome = pathname === "/";

  return (
    <nav
      aria-label={t("navigation.menu")}
      className="fixed inset-x-0 top-0 z-50 border-b border-[color:var(--site-line)] bg-background/85 backdrop-blur-md"
    >
      <div className="site-wrap flex h-[4.5rem] items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => handleLinkClick("#hero")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full p-0"
          aria-label={t("navigation.home")}
        >
          <Image
            src="/images/logo7.png"
            alt="Logo"
            width={44}
            height={44}
            className="h-10 w-10 rounded-full border border-[color:var(--site-line-strong)] object-contain"
          />
        </button>

        <ul className="flex min-w-0 items-center gap-x-1 xl:gap-x-2">
          {navLinks.map((link) => {
            const current = isHome && activeSection === link.id;
            return (
              <li key={link.id}>
                <button
                  type="button"
                  onClick={() => handleLinkClick(link.id)}
                  aria-current={current ? "page" : undefined}
                  className={`relative inline-flex min-h-11 items-center px-3 text-[0.9375rem] font-medium transition-colors duration-fast hover:text-text-main ${
                    current
                      ? "text-text-main"
                      : "text-[color:var(--site-ink-soft)]"
                  }`}
                >
                  {link.label}
                  {current && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 bottom-1.5 h-px bg-primary"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSelector />
          <button
            type="button"
            onClick={togglePalette}
            className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
            aria-label={t("actions.change_theme")}
          >
            <MdColorLens size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </nav>
  );
};

export default NavbarDesktop;
