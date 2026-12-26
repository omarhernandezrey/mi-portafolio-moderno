/* ---------------------------------------------------------------------------
   ProjectsSection.tsx – envoltorio de la sección de proyectos: cabecera,
   buscador, rejilla y paginación. El visor de cada proyecto es `Card`.
--------------------------------------------------------------------------- */

"use client";
import React, { useState, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { track } from "@vercel/analytics";
import Card from "../shared/Card";
import ScrollReveal from "../shared/ScrollReveal";
import SectionHeading from "../shared/SectionHeading";
import { useTranslation } from "../../hooks/useTranslation";
import { getLocalizedProjectsData, type Project } from "../../lib/projectsData";
import { slugificar } from "../../lib/portfolio/slug";
import { coincideConBusqueda, paginar } from "../../lib/portfolio/projectSearch";

const PROJECTS_PER_PAGE = 4;

/** Botón de paginación: 44px, borde fino; la página actual lleva el borde del primario. */
const CLASE_PAGINA =
  "inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-field border px-3 text-sm font-semibold tabular-nums transition-colors duration-fast disabled:cursor-not-allowed disabled:opacity-40";
const CLASE_PAGINA_ACTIVA =
  "border-primary bg-[color:var(--site-surface)] text-text-main";
const CLASE_PAGINA_REPOSO =
  "border-[color:var(--site-line)] text-[color:var(--site-ink-soft)] enabled:hover:border-[color:var(--site-line-strong)] enabled:hover:text-text-main";

interface ProjectsSectionProps {
  /** Bilingüe, misma forma que `projectsData`: lo resuelve `getProjects()` en la página de servidor. */
  projects: Project[];
}

function Flecha({ direccion }: { direccion: "anterior" | "siguiente" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points={direccion === "anterior" ? "15 18 9 12 15 6" : "9 6 15 12 9 18"} />
    </svg>
  );
}

const ProjectsSection: React.FC<ProjectsSectionProps> = ({ projects }) => {
  /* ---------------- estados ---------------- */
  const { language, t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState<string>("");
  // Lo ÚLTIMO que pidió el visitante. La página que de verdad se pinta se
  // deriva más abajo acotándola a las páginas existentes.
  const [paginaPedida, setPaginaPedida] = useState<number>(1);
  const gridRef = useRef<HTMLDivElement | null>(null);

  /* ---------------- datos localizados con useMemo ---------------- */
  const localizedProjects = useMemo(
    () => getLocalizedProjectsData(projects, language),
    [projects, language]
  );

  /* ---------------- filtrado dinámico ---------------- */
  const filteredProjects = useMemo(
    () => localizedProjects.filter((p) => coincideConBusqueda(p, searchTerm)),
    [localizedProjects, searchTerm],
  );

  /* ---------------- paginación ---------------- */
  const totalPages = Math.max(
    1,
    Math.ceil(filteredProjects.length / PROJECTS_PER_PAGE),
  );

  // La página que se pinta se DERIVA durante el render, no se sincroniza con
  // un efecto. Antes había dos efectos para mantenerla: uno que la devolvía a
  // 1 al cambiar la búsqueda y otro que la recortaba cuando el filtro dejaba
  // menos páginas que la página actual. El segundo pintaba una vez la página
  // inexistente (rejilla vacía) y solo después corregía, así que filtrar
  // desde una página alta daba un parpadeo en blanco.
  //
  // `paginaPedida` es lo último que pidió el visitante; la página válida es
  // esa, acotada a las páginas que existen ahora mismo. Si el filtro se
  // estrecha, el recorte ocurre en el mismo render.
  const currentPage = Math.min(paginaPedida, totalPages);

  const paginatedProjects = useMemo(
    () => paginar(filteredProjects, currentPage, PROJECTS_PER_PAGE),
    [filteredProjects, currentPage],
  );

  // Cambiar la búsqueda vuelve a la primera página. Va aquí, en el manejador,
  // porque es consecuencia directa de una acción del visitante: no hace falta
  // un efecto que lo observe después.
  const cambiarBusqueda = (valor: string) => {
    setSearchTerm(valor);
    setPaginaPedida(1);
  };

  const goToPage = (page: number) => {
    const next = Math.min(Math.max(1, page), totalPages);
    if (next === currentPage) return;
    setPaginaPedida(next);
    if (typeof window !== "undefined" && gridRef.current) {
      const rect = gridRef.current.getBoundingClientRect();
      const top = window.scrollY + rect.top - 96;
      window.scrollTo({ top, behavior: "smooth" });
    }
  };

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | "ellipsis")[] = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    if (start > 2) pages.push("ellipsis");
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [totalPages, currentPage]);

  const mobilePageNumbers = useMemo(() => {
    const pageCount = Math.min(2, totalPages);
    const start = Math.min(
      Math.max(1, currentPage - 1),
      Math.max(1, totalPages - pageCount + 1),
    );
    return Array.from({ length: pageCount }, (_, index) => start + index);
  }, [totalPages, currentPage]);

  /* --------------------------------------------------------------------- */
  return (
    <section id="projects" className="site-section site-section--rule">
      <div className="site-wrap">
        <ScrollReveal y={16}>
          <SectionHeading
            kicker={t('projects.badge')}
            title={t('projects.title')}
            lead={t('projects.description')}
            meta={
              <>
                {t('projects.showingResults', { count: filteredProjects.length, total: localizedProjects.length })}
                {searchTerm && ` "${searchTerm}"`}
              </>
            }
          />
        </ScrollReveal>

        {/* buscador */}
        <ScrollReveal y={12} className="mt-10 w-full max-w-md">
          <div className="relative">
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--site-ink-faint)]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              aria-label={t('projects.searchPlaceholder')}
              placeholder={t('projects.searchPlaceholder')}
              value={searchTerm}
              onChange={(e) => cambiarBusqueda(e.target.value)}
              className="site-field !pl-10 !pr-12"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => cambiarBusqueda("")}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-[color:var(--site-ink-soft)] transition-colors duration-fast hover:text-text-main"
                aria-label="Limpiar búsqueda"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </ScrollReveal>

        {/* rejilla de proyectos */}
        <div
          ref={gridRef}
          className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-12 lg:gap-16"
        >
          <AnimatePresence>
            {paginatedProjects.map((p, i) => (
              <motion.div
                key={`${slugificar(p.title)}-${currentPage}`}
                layout="position"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, delay: i * 0.04 }}
                viewport={{ once: true, amount: 0.5 }}
                onViewportEnter={() => track("project_viewed", { project: slugificar(p.title) })}
              >
                <Card
                  title={p.title}
                  description={p.description}
                  technologies={p.technologies}
                  repository={p.repository}
                  demo={p.demo}
                  category={p.category}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* paginación */}
        {totalPages > 1 && (
          <nav
            className="mt-12 flex flex-col items-start gap-3 border-t border-[color:var(--site-line)] pt-6"
            aria-label={t('projects.paginationLabel')}
          >
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                aria-label={t('projects.previousPage')}
                className={`${CLASE_PAGINA} ${CLASE_PAGINA_REPOSO}`}
              >
                <Flecha direccion="anterior" />
              </button>

              {pageNumbers.map((p, idx) =>
                p === 'ellipsis' ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="flex h-11 w-8 shrink-0 select-none items-center justify-center text-sm text-[color:var(--site-ink-faint)]"
                    aria-hidden="true"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => goToPage(p)}
                    aria-current={p === currentPage ? 'page' : undefined}
                    aria-label={t('projects.goToPage', { page: p })}
                    className={`${CLASE_PAGINA} ${p === currentPage ? CLASE_PAGINA_ACTIVA : CLASE_PAGINA_REPOSO}`}
                  >
                    {p}
                  </button>
                ),
              )}

              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                aria-label={t('projects.nextPage')}
                className={`${CLASE_PAGINA} ${CLASE_PAGINA_REPOSO}`}
              >
                <Flecha direccion="siguiente" />
              </button>
            </div>

            <div className="flex items-center gap-2 sm:hidden">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                aria-label={t('projects.previousPage')}
                className={`${CLASE_PAGINA} ${CLASE_PAGINA_REPOSO}`}
              >
                <Flecha direccion="anterior" />
              </button>

              {mobilePageNumbers.map((page) => (
                <button
                  key={`mobile-${page}`}
                  type="button"
                  onClick={() => goToPage(page)}
                  aria-current={page === currentPage ? 'page' : undefined}
                  aria-label={t('projects.goToPage', { page })}
                  className={`${CLASE_PAGINA} ${page === currentPage ? CLASE_PAGINA_ACTIVA : CLASE_PAGINA_REPOSO}`}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                aria-label={t('projects.nextPage')}
                className={`${CLASE_PAGINA} ${CLASE_PAGINA_REPOSO}`}
              >
                <Flecha direccion="siguiente" />
              </button>
            </div>

            <p className="font-mono-label text-xs text-[color:var(--site-ink-faint)]">
              {t('projects.pageStatus', { current: currentPage, total: totalPages })}
            </p>
          </nav>
        )}

        {/* sin resultados */}
        {filteredProjects.length === 0 && (
          <div className="site-card site-card--flat mt-10 max-w-lg p-6 sm:p-8" role="status">
            <h3 className="text-lg font-semibold text-text-main">
              {t('projects.noResults')}
            </h3>
            <p className="mt-2 text-base leading-relaxed text-[color:var(--site-ink-soft)]">
              {t('projects.noResultsDescription')}
            </p>
            <button
              type="button"
              onClick={() => cambiarBusqueda("")}
              className="site-btn site-btn--ghost mt-5"
            >
              {t('projects.clearFilters')}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

export default ProjectsSection;
