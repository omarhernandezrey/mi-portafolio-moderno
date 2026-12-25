"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import Image from "next/image";
import {
  AiOutlineClose,
  AiOutlineMenu,
  AiFillGithub,
  AiFillLinkedin,
} from "react-icons/ai";
import { MdColorLens } from "react-icons/md"; // Icono de paleta
import { usePalette } from "../../hooks/usePalette";
import { useTranslation } from "../../hooks/useTranslation";
import LanguageSelector from "./LanguageSelector";

interface NavbarMobileProps {
  isOpen: boolean;
  toggleMenu: () => void;
  closeMenu: () => void;
}

const SECCIONES = [
  "#hero",
  "#about",
  "#education",
  "#skills",
  "#projects",
  "#services",
  "#contact",
];

const SELECTOR_FOCALIZABLE =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const NavbarMobile: React.FC<NavbarMobileProps> = ({ isOpen, toggleMenu, closeMenu }) => {
  const pathname = usePathname();
  const locale = useLocale();
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLButtonElement | null>(null);
  const eraAbierto = useRef(false);
  const [activeSection, setActiveSection] = useState<string>("#hero");
  const { togglePalette } = usePalette();
  const { t } = useTranslation();

  // Bloqueo de scroll, foco inicial y devolución del foco al botón de menú.
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      const id = window.setTimeout(() => firstLinkRef.current?.focus(), 0);
      eraAbierto.current = true;
      return () => {
        window.clearTimeout(id);
        document.body.style.overflow = "";
      };
    }
    if (eraAbierto.current) {
      eraAbierto.current = false;
      toggleRef.current?.focus();
    }
    return undefined;
  }, [isOpen]);

  // Escape cierra el menú; Tab queda atrapado dentro del panel.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focalizables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(SELECTOR_FOCALIZABLE),
      );
      if (focalizables.length === 0) return;
      const primero = focalizables[0];
      const ultimo = focalizables[focalizables.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && activo === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, closeMenu]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + window.innerHeight / 2;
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
      closeMenu();
      return;
    }

    const element = document.querySelector(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth" });
    }
    closeMenu();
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

  // En páginas interiores las secciones de la portada no existen.
  const isHome = pathname === "/";

  const logo = (
    <Image
      src="/images/logo7.png"
      alt="Logo"
      width={40}
      height={40}
      className="h-10 w-10 rounded-full border border-[color:var(--site-line-strong)] object-contain"
    />
  );

  return (
    <div className="relative">
      {/* Barra */}
      <nav className="fixed inset-x-0 top-0 z-[90] border-b border-[color:var(--site-line)] bg-background/85 backdrop-blur-md">
        <div className="site-wrap flex h-16 items-center justify-between">
          <button
            type="button"
            onClick={() => handleLinkClick("#hero")}
            className="flex h-11 w-11 items-center justify-center rounded-full p-0"
            aria-label={`${t("navigation.go_to")} ${t("navigation.home")}`}
          >
            {logo}
          </button>
          <button
            ref={toggleRef}
            type="button"
            onClick={toggleMenu}
            className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
            aria-label={t("navigation.menu")}
            aria-controls="mobile-menu-panel"
            aria-expanded={isOpen}
          >
            <AiOutlineMenu size={22} aria-hidden="true" />
          </button>
        </div>
      </nav>

      {/* Panel opaco a pantalla completa. Es un diálogo modal: va por encima
          del robot acompañante (z 9999), que si no flota sobre sus controles. */}
      <div
        ref={panelRef}
        id="mobile-menu-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t("navigation.menu")}
        aria-hidden={!isOpen}
        className={`mobile-menu-panel fixed inset-0 z-[10001] flex h-screen-dvh flex-col bg-background pt-safe pb-safe duration-base ease-out-expo motion-reduce:transition-none ${
          // Al abrir, la visibilidad cambia en el acto (solo se anima la
          // opacidad): si también se animara, el primer enlace seguiría
          // oculto en el instante del foco inicial y el foco se quedaría fuera.
          isOpen
            ? "visible opacity-100 transition-opacity"
            : "invisible opacity-0 transition-[opacity,visibility]"
        }`}
        style={{ overscrollBehavior: "contain" }}
      >
        <div className="site-wrap flex h-16 shrink-0 items-center justify-between border-b border-[color:var(--site-line)]">
          <span className="flex h-11 w-11 items-center justify-center">{logo}</span>
          <button
            type="button"
            onClick={closeMenu}
            className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
            aria-label={`${t("actions.close")} ${t("navigation.menu").toLowerCase()}`}
          >
            <AiOutlineClose size={22} aria-hidden="true" />
          </button>
        </div>

        {/* Enlaces de navegación */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <ul className="site-wrap menu-links">
            {navLinks.map((link) => {
              const current = isHome && activeSection === link.id;
              return (
                <li key={link.id} className="border-b border-[color:var(--site-line)]">
                  <button
                    type="button"
                    onClick={() => handleLinkClick(link.id)}
                    className={`menu-link flex min-h-12 w-full items-center px-0 py-3 text-left text-[1.0625rem] font-medium transition-colors duration-fast hover:text-text-main ${
                      current ? "text-text-main" : "text-[color:var(--site-ink-soft)]"
                    }`}
                    aria-current={current ? "page" : undefined}
                    ref={link.id === "#hero" ? firstLinkRef : undefined}
                    aria-label={`${t("navigation.go_to")} ${link.label}`}
                  >
                    <span
                      className={
                        current
                          ? "underline decoration-primary decoration-1 underline-offset-8"
                          : undefined
                      }
                    >
                      {link.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Idioma, tema y redes */}
        <div className="shrink-0 border-t border-[color:var(--site-line)]">
          <div className="site-wrap flex flex-col gap-4 py-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[0.9375rem] text-[color:var(--site-ink-soft)]">
                {t("navigation.language")}
              </span>
              <LanguageSelector isMobile={true} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[0.9375rem] text-[color:var(--site-ink-soft)]">
                {t("theme.change")}
              </span>
              <button
                type="button"
                onClick={togglePalette}
                className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
                aria-label={t("actions.change_theme")}
                title={t("actions.change_theme")}
              >
                <MdColorLens size={22} aria-hidden="true" />
              </button>
            </div>
            <div className="social-icons flex items-center gap-2">
              <a
                href="https://github.com/omarhernandezrey"
                target="_blank"
                rel="noopener noreferrer"
                className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
                aria-label="GitHub"
              >
                <AiFillGithub size={22} aria-hidden="true" />
              </a>
              <a
                href="https://www.linkedin.com/in/omarhernandezrey/"
                target="_blank"
                rel="noopener noreferrer"
                className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
                aria-label="LinkedIn"
              >
                <AiFillLinkedin size={22} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NavbarMobile;
