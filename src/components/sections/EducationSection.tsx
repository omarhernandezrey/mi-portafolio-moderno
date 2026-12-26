"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { educationData } from "../../lib/educationData";
import Image from "next/image";
import EducationModal from "../ui/EducationModal";
import ScrollReveal from "../shared/ScrollReveal";
import SectionHeading from "../shared/SectionHeading";
import FeaturedCertificates from "./FeaturedCertificates";
import { useTranslation } from "@/hooks/useTranslation";
import { highlightedCoursesData } from "@/lib/portfolio/source/badges";

// Icono de graduación personalizado
const GraduationCapIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 3L1 9l4 2.18v6L12 21l7-3.82v-6l2-1.09V17h2V9L12 3zm6.82 6L12 12.72 5.18 9 12 5.28 18.82 9zM17 15.99l-5 2.73-5-2.73v-3.72L12 15l5-2.73v3.72z" />
  </svg>
);

// Tipado para los ítems de educación
interface EducationItem {
  category: string;
  title: string;
  institution: string;
  duration: string;
  description: string;
  logo: string;
  certificate?: string | null;
  completionTimestamp?: number | null;
  isNew?: boolean;
}

const INITIAL_VISIBLE_ITEMS = 7;
const LOAD_MORE_STEP = 1;

const prefetchImageCache = new Set<string>();

const prefetchCertificate = (url?: string | null) => {
  if (!url || typeof window === "undefined") return;
  if (prefetchImageCache.has(url)) return;
  prefetchImageCache.add(url);
  const img = new window.Image();
  img.decoding = "async";
  img.loading = "eager";
  img.src = url;
};

// Las insignias destacadas vivían aquí inline. Ahora son datos puros en
// src/lib/portfolio/source/badges.ts para que el seed de `portfolio_badges`
// pueda importarlas. Mismo orden, mismos textos: el render no cambia.

const spanishMonths: Record<string, number> = {
  enero: 0,
  febrero: 1,
  marzo: 2,
  abril: 3,
  mayo: 4,
  junio: 5,
  julio: 6,
  agosto: 7,
  septiembre: 8,
  setiembre: 8,
  octubre: 9,
  noviembre: 10,
  diciembre: 11,
};

const normalizeSpanish = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[^\w\s]/g, '')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const parseSpanishDate = (duration?: string): number | null => {
  if (!duration) return null;
  const match = duration.match(/(?:Aprobado|Finalizado|Completado|Terminado) el ([0-9]{1,2}) de ([a-zA-ZÀ-ſ]+) de ([0-9]{4})/i);
  if (!match) return null;
  const [, dayStr, monthRaw, yearStr] = match;
  const monthKey = normalizeSpanish(monthRaw).replace(/\s+/g, '');
  const month = spanishMonths[monthKey];
  if (typeof month !== 'number') return null;
  const day = Number(dayStr);
  const year = Number(yearStr);
  const date = new Date(year, month, day);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
};

const parseEnglishDate = (duration?: string): number | null => {
  if (!duration) return null;
  const match = duration.match(/(?:Approved|Completed|Finished|Issued|Earned) on ([A-Za-z]+ \d{1,2}, \d{4})/i);
  if (!match) return null;
  const parsed = new Date(match[1]);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
};

const getCompletionTimestamp = (duration: string | { es?: string; en?: string }): number | null => {
  if (typeof duration === 'string') {
    return parseEnglishDate(duration) ?? parseSpanishDate(duration);
  }

  return (
    parseEnglishDate(duration.en) ??
    parseSpanishDate(duration.es) ??
    null
  );
};

// Función para obtener datos internacionalizados
const getLocalizedEducationData = (data: typeof educationData, language: string): EducationItem[] => {
  const lang = language as 'es' | 'en';
  
  return data
    .flatMap((category) =>
      category.items.map((item) => {
        const localizedDuration =
          typeof item.duration === 'string'
            ? item.duration
            : item.duration?.[lang] || item.duration?.es || '';
        const completionTimestamp = getCompletionTimestamp(item.duration ?? localizedDuration);

        return {
          category:
            typeof category.category === 'string'
              ? category.category
              : category.category[lang] || category.category.es,
          title:
            typeof item.title === 'string'
              ? item.title
              : item.title[lang] || item.title.es,
          institution:
            typeof item.institution === 'string'
              ? item.institution
              : item.institution[lang] || item.institution.es,
          duration: localizedDuration,
          description:
            typeof item.description === 'string'
              ? item.description
              : item.description[lang] || item.description.es,
          logo: item.logo,
          certificate: item.certificate,
          completionTimestamp,
          isNew: Boolean(item.isNew),
        };
      }),
    )
    .sort((a, b) => {
      const aDate = a.completionTimestamp ?? Number.NEGATIVE_INFINITY;
      const bDate = b.completionTimestamp ?? Number.NEGATIVE_INFINITY;
      if (aDate === bDate) return 0;
      return bDate - aDate;
    });
};

// Componente para mostrar el logo en la línea de tiempo con fallback seguro
function TimelineLogo({
  logo,
  institution,
}: {
  logo: string;
  institution: string;
}) {
  const [imgError, setImgError] = useState(false);

  if (!logo || imgError) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-field border border-[color:var(--site-line-strong)] text-[color:var(--site-ink-soft)]">
        <GraduationCapIcon size={18} />
      </div>
    );
  }

  return (
    <Image
      src={logo}
      alt={`${institution} logo`}
      width={80}
      height={80}
      className="h-10 w-10 shrink-0 rounded-field object-cover"
      onError={() => setImgError(true)}
    />
  );
}

// Función para aplanar los datos (deprecada, ahora usamos getLocalizedEducationData)
// const flattenEducationData = (data: typeof educationData): EducationItem[] => {
//   return data.flatMap((category) =>
//     category.items.map((item) => ({
//       category: category.category,
//       ...item,
//     })),
//   );
// };

const EducationSection = () => {
  const { t, language, isHydrated } = useTranslation();
  const allItems = useMemo<EducationItem[]>(
    () => getLocalizedEducationData(educationData, language),
    [language],
  );
  const totalItems = allItems.length;
  const latestItem = allItems.find((item) => item.isNew) ?? allItems[0] ?? null;
  const currentLanguage = language === 'en' ? 'en' : 'es';
  const fallbackTotalLabel = currentLanguage === 'en'
    ? `${totalItems} courses completed`
    : `${totalItems} cursos completados`;
  const highlightedCourses = useMemo(() => {
    const baseList = highlightedCoursesData.map((course) => ({
      id: course.id,
      title: course.title[currentLanguage],
      institution: course.institution[currentLanguage],
      summary: course.summary[currentLanguage],
      logo: course.logo,
      certificate: course.certificate ?? null,
    }));

    if (latestItem && !baseList.some(c => c.id === 'latest-course')) {
      const summaryText = currentLanguage === 'en'
        ? 'Most recently completed course — latest achievement in my learning journey.'
        : 'Curso más reciente — último logro en mi camino de aprendizaje.';
      return [{
        id: 'latest-course',
        title: latestItem.title,
        institution: latestItem.institution,
        summary: summaryText,
        logo: latestItem.logo,
        certificate: latestItem.certificate ?? null,
        isNew: true,
      }, ...baseList];
    }

    return baseList.map(c => ({ ...c, isNew: false }));
  }, [currentLanguage, latestItem]);
  const highlightCount = highlightedCourses.length;

  // De los cuatro estados que había aquí, solo uno era irreductible. La
  // ventana es una CUENTA, y `visibleItems` y `hasMore` se calculan de esa
  // cuenta más `allItems`; mantenerlos en estado aparte obligaba a reescribir
  // los cuatro a la vez cada vez que cambiaba la lista, con un render de más y
  // la posibilidad de que se desincronizaran entre sí.
  //
  // La cuenta viaja junto a la lista a la que pertenece: si `allItems` cambia
  // (es un `useMemo` por idioma), la ventana vuelve al primer tramo sin
  // necesidad de un efecto que lo observe.
  const [ventana, setVentana] = useState<{
    cantidad: number;
    lista: EducationItem[];
  }>(() => ({
    cantidad: Math.min(INITIAL_VISIBLE_ITEMS, allItems.length),
    lista: allItems,
  }));
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const visibleCount =
    ventana.lista === allItems
      ? Math.min(ventana.cantidad, allItems.length)
      : Math.min(INITIAL_VISIBLE_ITEMS, allItems.length);
  const visibleItems = useMemo(
    () => allItems.slice(0, visibleCount),
    [allItems, visibleCount],
  );
  const hasMore = visibleCount < allItems.length;
  const [selectedItem, setSelectedItem] = useState<EducationItem | null>(null);
  const loadMoreTimeout = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadMoreItems = useCallback(() => {
    if (visibleCount >= allItems.length) return;

    setIsLoading(true);

    const nextCount = Math.min(visibleCount + LOAD_MORE_STEP, allItems.length);

    if (loadMoreTimeout.current) {
      clearTimeout(loadMoreTimeout.current);
    }

    // El retardo es deliberado: da tiempo a que se vea el estado de carga.
    loadMoreTimeout.current = setTimeout(() => {
      setVentana({ cantidad: nextCount, lista: allItems });
      setIsLoading(false);
      loadMoreTimeout.current = null;
    }, 250);
  }, [visibleCount, allItems]);

  useEffect(() => {
    return () => {
      if (loadMoreTimeout.current) {
        clearTimeout(loadMoreTimeout.current);
      }
    };
  }, []);

  const openModal = (item: EducationItem) => {
    setSelectedItem(item);
  };

  const closeModal = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (e) e.stopPropagation?.();
    setSelectedItem(null);
  };

  return (
    <section
      id="education"
      className="site-section site-section--rule"
      aria-labelledby="education-title"
    >
      <div className="site-wrap">
        <ScrollReveal y={16}>
          <SectionHeading
            id="education-title"
            kicker={isHydrated ? t('education.badge') : 'Educación'}
            title={isHydrated ? t('education.headerTitle') : 'Mi Trayectoria Académica'}
            meta={
              isHydrated
                ? t('education.totalCount', { count: totalItems })
                : fallbackTotalLabel
            }
          />
        </ScrollReveal>

        <div className="relative mt-10 pl-6 sm:pl-8">
          <div
            className="absolute bottom-0 left-[3px] top-0 w-px bg-[color:var(--site-line-strong)]"
            aria-hidden="true"
          />

          <div className="flex flex-col gap-4">
            {visibleItems.map((item, index) => {
              const isLatest = Boolean(item.isNew || (latestItem && item === latestItem));

              return (
                <div
                  key={index}
                  className={`timeline-item site-card site-card--flat site-card--interactive relative cursor-pointer p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-5${
                    isLatest ? ' latest-item border-primary' : ''
                  }`}
                  onClick={() => openModal(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openModal(item);
                    }
                  }}
                  onMouseEnter={() => prefetchCertificate(item.certificate)}
                  onFocus={() => prefetchCertificate(item.certificate)}
                  onTouchStart={() => prefetchCertificate(item.certificate)}
                  tabIndex={0}
                  role="button"
                  aria-haspopup="dialog"
                  aria-labelledby={`education-item-title-${index}`}
                >
                  <span
                    className="absolute -left-6 top-7 h-[7px] w-[7px] rounded-full bg-primary sm:-left-8"
                    aria-hidden="true"
                  />
                  <div className="flex items-start gap-4">
                    <TimelineLogo
                      logo={item.logo}
                      institution={item.institution}
                    />
                    <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-8">
                      <h3
                        id={`education-item-title-${index}`}
                        className="text-base font-semibold leading-snug text-text-main [overflow-wrap:anywhere]"
                      >
                        {item.title}
                        {isLatest && (
                          <span className="site-chip ml-3 align-middle">
                            {isHydrated ? t('education.latestBadge') : 'Nuevo'}
                          </span>
                        )}
                      </h3>
                      <div className="mt-2 sm:mt-0 sm:text-right">
                        <p className="font-mono-label text-xs text-[color:var(--site-ink-faint)] [overflow-wrap:anywhere]">
                          {item.institution}
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--site-ink-faint)]">
                          {item.duration}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <button
                type="button"
                className="timeline-item load-more site-btn site-btn--ghost self-start"
                onClick={() => !isLoading && loadMoreItems()}
                aria-disabled={isLoading}
                aria-label={isHydrated ? t('education.loadMoreEducation') : 'Cargar más educación'}
              >
                {isHydrated ? t('education.loadMore') : 'Cargar Más'}
              </button>
            )}
          </div>
        </div>

        {isLoading && (
          <p className="mt-4 text-sm text-[color:var(--site-ink-soft)]" role="status">
            {isHydrated ? t('education.loading') : 'Cargando más...'}
          </p>
        )}

        {highlightCount > 0 && <FeaturedCertificates courses={highlightedCourses} />}

        {selectedItem && (
          <EducationModal
            isOpen={true}
            onClose={closeModal}
            title={selectedItem.title}
            institution={selectedItem.institution}
            duration={selectedItem.duration}
            description={selectedItem.description}
            logo={selectedItem.logo}
            certificate={selectedItem.certificate}
          />
        )}
      </div>
    </section>
  );
};

export default EducationSection;
