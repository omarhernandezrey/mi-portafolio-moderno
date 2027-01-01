"use client";
import React from "react";
import NextLink from "next/link";
import { Link, usePathname } from "@/i18n/navigation";
import { useLocale } from "next-intl";
import {
  FaGithub,
  FaLinkedin,
  FaTwitter,
  FaEnvelope,
} from "react-icons/fa";
import { FiArrowUp } from "react-icons/fi";
import ScrollReveal from "./ScrollReveal";
import NewsletterForm from "./NewsletterForm";
import { useTranslation } from "../../hooks/useTranslation";
import { diaEnBogota } from "@/lib/metrics/agrupar";

/**
 * Año de Bogotá, no el de quien renderiza: el servidor va en UTC y el visitante en su zona, y en Nochevieja
 * (19:00–24:00 en Bogotá) cada lado escribía un año distinto y React lanzaba #418 al hidratar.
 */
const anioEnBogota = (): string => diaEnBogota(new Date())?.slice(0, 4) ?? "";

const ENLACE_LEGAL =
  "inline-flex min-h-11 min-w-11 items-center justify-center text-[color:var(--site-ink-faint)] transition-colors duration-fast hover:text-text-main";

const ENLACE_PIE =
  "inline-flex min-h-11 items-center text-[0.9375rem] text-[color:var(--site-ink-soft)] transition-colors duration-fast hover:text-text-main";

export default function Footer() {
  // usePathname aquí viene sin el prefijo de locale (next-intl lo resuelve
  // internamente) — comparar contra "/" sigue siendo válido en cualquier idioma.
  const pathname = usePathname();
  const locale = useLocale();
  const { t } = useTranslation();

  const handleLinkClick = (id: string) => {
    // Si estamos en otra página y es un link interno, redirigir al home con el ancla
    if (pathname !== "/" && id.startsWith("#")) {
      const prefix = locale === 'es' ? '' : `/${locale}`;
      window.location.href = `${prefix}/${id}`;
      return;
    }

    const element = document.querySelector(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const socialLinks = [
    {
      href: "https://github.com/omarhernandezrey",
      icon: FaGithub,
      label: "GitHub",
    },
    {
      href: "https://linkedin.com/in/omarhernandezrey",
      icon: FaLinkedin,
      label: "LinkedIn",
    },
    {
      href: "https://twitter.com/omarhernandezrey",
      icon: FaTwitter,
      label: "Twitter",
    },
    {
      href: "#contact",
      icon: FaEnvelope,
      label: "Email",
      isAnchor: true,
    },
  ];

  const navigationLinks = [
    { href: "/#about", label: t("footer.navigation.aboutMe") },
    { href: "/servicios", label: t("footer.navigation.services") },
    { href: "/blog", label: t("footer.navigation.blog") },
    { href: "/comunidad", label: t("footer.navigation.comunidad") },
    { href: "/calculadora", label: t("footer.navigation.calculator") },
    { href: "/faq", label: t("footer.navigation.faq") },
    { href: "/privacidad", label: t("footer.navigation.privacy") },
  ];

  return (
    <footer className="site-section site-section--rule text-text-main">
      <div className="site-wrap pb-16 md:pb-0">
        <div className="grid grid-cols-12 gap-x-[var(--grid-gutter)] gap-y-12">
          {/* Marca y descripción */}
          <div className="col-span-12 md:col-span-6 xl:col-span-3">
            <h2 className="site-title site-title--sm">{t("footer.name")}</h2>
            <p className="site-prose mt-4 max-w-[36ch]">
              {t("footer.description")}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  target={social.isAnchor ? "_self" : "_blank"}
                  rel={social.isAnchor ? undefined : "noopener noreferrer"}
                  onClick={(e) => {
                    if (social.isAnchor) {
                      e.preventDefault();
                      handleLinkClick(social.href);
                    }
                  }}
                  className="site-btn site-btn--ghost !h-11 !w-11 !p-0"
                >
                  <social.icon size={18} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>

          {/* Navegación */}
          <nav
            aria-label={t("footer.navigationTitle")}
            className="col-span-12 md:col-span-6 xl:col-span-3"
          >
            <h3 className="site-kicker mb-3">{t("footer.navigationTitle")}</h3>
            <ul className="grid grid-cols-2 gap-x-4 xl:grid-cols-1">
              {navigationLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className={ENLACE_PIE}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Newsletter */}
          <div className="col-span-12 md:col-span-6 xl:col-span-3">
            <h3 className="site-kicker mb-4">Newsletter</h3>
            <NewsletterForm />
          </div>

          {/* Ubicación y mapa */}
          <ScrollReveal y={16} className="col-span-12 md:col-span-6 xl:col-span-3">
            <h3 className="site-kicker mb-4">{t("footer.findMe")}</h3>
            <div className="h-44 w-full overflow-hidden rounded-card border border-[color:var(--site-line-strong)] sm:h-56 xl:h-48">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d497699.9973439676!2d-74.34209705000001!3d4.6097102!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x8e3f9bfd2da6cb29%3A0x239d635520a33914!2sBogot%C3%A1%2C%20Bogota%2C%20Colombia!5e0!3m2!1sen!2s!4v1703123456789!5m2!1sen!2s"
                allowFullScreen
                loading="lazy"
                className="h-full w-full border-none grayscale opacity-80 transition-opacity duration-base hover:opacity-100"
                title={t("footer.mapTitle")}
              />
            </div>
            <p className="mt-3 text-[0.8125rem] text-[color:var(--site-ink-faint)]">
              {t("footer.location")}
            </p>
          </ScrollReveal>
        </div>

        {/* Línea legal */}
        <div className="mt-14 flex flex-col gap-6 border-t border-[color:var(--site-line)] pt-6 text-[0.8125rem] text-[color:var(--site-ink-faint)] md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <p>© {anioEnBogota()} {t("footer.name")}. {t("footer.rights")}</p>
            <p>
              {t("footer.madeWith")} Next.js, Framer Motion & Tailwind {t("footer.in")} Bogotá.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <Link
              href="/privacidad"
              className={ENLACE_LEGAL}
            >
              {t("footer.navigation.privacy").toUpperCase()}
            </Link>
            <Link
              href="/faq"
              className={ENLACE_LEGAL}
            >
              FAQ
            </Link>
            <NextLink
              href="/status"
              className={ENLACE_LEGAL}
            >
              STATUS
            </NextLink>
            <button
              type="button"
              onClick={scrollToTop}
              className="site-btn site-btn--ghost"
            >
              {t("footer.backToTop")}
              <FiArrowUp size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
