/* -------------------------------------------------------------------------------------------------
   PremiumSkillsSection.tsx
   Sección de habilidades: lista densa con líneas finas, filtro por categoría y barra de un solo tono.
   - 100 % funcional y tipado en TypeScript.
   - Variables CSS hardcodeadas reemplazadas por sistema dinámico de paletas
--------------------------------------------------------------------------------------------------*/

"use client";

import { useRef, useState, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import SectionHeading from "../shared/SectionHeading";
import { useTranslation } from "@/hooks/useTranslation";
import ScrollReveal from "../shared/ScrollReveal";
import { skillsData, getLocalizedSkillsData, getLocalizedCategories } from "@/lib/skillsData";

/* -------------------------------------------------------------------------------------------------
   Tipos y datos
--------------------------------------------------------------------------------------------------*/
// type Skill = {
//   name: string;
//   percentage: string;
//   colorHex: string;
//   icon: string;
//   description: string;
//   category: string;
// };

/* -------------------------------------------------------------------------------------------------
   Constantes para la animación de las barras de progreso
--------------------------------------------------------------------------------------------------*/
const ANIMATION_DURATION = 1200; // duración por defecto

/* -------------------------------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------------------------------*/
const parsePercentage = (str: string): number =>
  Math.min(100, Math.max(0, parseInt(str.replace("%", ""), 10) || 0));

/* -------------------------------------------------------------------------------------------------
   Componente principal
--------------------------------------------------------------------------------------------------*/
export default function PremiumSkillsSection() {
  /* ----------------------- i18n y datos ----------------------- */
  const { t, language } = useTranslation();
  const localizedSkills = useMemo(() => getLocalizedSkillsData(skillsData, language), [language]);
  const localizedCategories = useMemo(() => getLocalizedCategories(skillsData, language), [language]);

  /* --------------------------- estados --------------------------- */
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  /* -------------------------- refs ---------------------------- */
  const animationRefs = useRef<Array<number | null>>([]);

  /* -------------------- filtrado por categoría -------------------- */
  const filteredSkills = useMemo(
    () =>
      selectedCategory === "All"
        ? localizedSkills
        : localizedSkills.filter((skill) => skill.category === selectedCategory),
    [selectedCategory, localizedSkills]
  );

  /* ---------------- valores de las barras ----------------
     Los valores EN REPOSO no son estado: son datos. Salen de `filteredSkills`
     y por eso se derivan. Solo la animación de hover —que es transitoria— vive
     en estado, y viaja junto a la firma de la lista a la que pertenece.

     Antes todo era estado, y hacía falta un efecto sobre
     `[selectedCategory, language]` que reescribía los valores, `hasAnimated` y
     `hoveredIndex`, y cancelaba a mano los `requestAnimationFrame` en vuelo.
     Ese efecto pintaba una vez los valores viejos sobre la lista nueva antes
     de corregir.

     Con la firma, tres cosas salen gratis:
       - cambiar de categoría o idioma devuelve las barras a su reposo en el
         MISMO render, sin efecto que lo observe después;
       - un frame de una animación vieja escribe con la firma anterior, así que
         deja de coincidir y se ignora solo — ya no hay que cancelar nada para
         que no ensucie la pantalla (se cancela igual, pero por CPU);
       - desaparecen `hasAnimated`, `animatedValuesRef`, `filteredSkillsRef` y
         el IntersectionObserver, que ya no tenían efecto observable: el
         observer ponía las barras llenas, que es exactamente lo que ahora da
         la derivación. */
  const firmaDeLista = `${selectedCategory}\u0000${language}`;

  const valoresEnReposo = useMemo(
    () => filteredSkills.map((skill) => parsePercentage(skill.percentage)),
    [filteredSkills],
  );

  const [animacion, setAnimacion] = useState<{
    firma: string;
    valores: number[];
  } | null>(null);

  const animatedValues =
    animacion && animacion.firma === firmaDeLista
      ? animacion.valores
      : valoresEnReposo;

  /* ---------------- función genérica de animación ---------------- */
  const animateToValue = useCallback(
    (
      index: number,
      target: number,
      duration: number = ANIMATION_DURATION,
      desde = 0,
    ) => {
      if (animationRefs.current[index]) {
        cancelAnimationFrame(animationRefs.current[index]!);
      }

      const start = performance.now();

      const animate = (now: number) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // easeOutCubic
        const current = Math.round(desde + (target - desde) * eased);

        setAnimacion((prev) => {
          // Base: lo que ya había de esta misma lista, o su reposo. Si la
          // lista cambió mientras la animación corría, este frame pertenece a
          // otra lista y se descarta.
          const base =
            prev && prev.firma === firmaDeLista ? prev.valores : valoresEnReposo;
          if (index >= base.length) return prev;
          const next = [...base];
          next[index] = current;
          return { firma: firmaDeLista, valores: next };
        });

        if (progress < 1) {
          animationRefs.current[index] = requestAnimationFrame(animate);
        } else {
          animationRefs.current[index] = null;
        }
      };

      animationRefs.current[index] = requestAnimationFrame(animate);
    },
    [firmaDeLista, valoresEnReposo],
  );

  /* ---------------- manejadores de hover ---------------- */
  const handleSkillHover = (idx: number) => {
    setHoveredIndex(idx);
    // Al pasar el mouse: volver a 0 y llenar rápidamente al porcentaje
    const target = parsePercentage(filteredSkills[idx].percentage);
    animateToValue(idx, target, 350, 0);
  };

  const handleSkillLeave = (idx: number) => {
    setHoveredIndex(null);
    // Al salir se descarta la animación y las barras vuelven a su reposo, que
    // es su porcentaje real. Antes había que escribir ese valor a mano en el
    // estado; ahora basta con dejar de tener animación.
    if (animationRefs.current[idx]) {
      cancelAnimationFrame(animationRefs.current[idx]!);
      animationRefs.current[idx] = null;
    }
    setAnimacion(null);
  };

  /* ------------------------------------------------------------------------------------------------
     Render
  -------------------------------------------------------------------------------------------------*/
  return (
    <section id="skills" className="site-section site-section--rule">
      <div className="site-wrap">
        <ScrollReveal y={16}>
          <SectionHeading
            kicker={t('skills.badge')}
            title={t('skills.title')}
            lead={t('skills.description')}
          />
        </ScrollReveal>

        {/* filtro de categorías: control segmentado */}
        <ScrollReveal y={12} className="mt-10">
          <div
            role="group"
            aria-label={t('skills.title')}
            className="flex flex-wrap gap-2"
          >
            <CategoryButton
              isActive={selectedCategory === "All"}
              label={t('skills.allSkills')}
              onClick={() => setSelectedCategory("All")}
            />

            {localizedCategories.map((cat) => (
              <CategoryButton
                key={cat}
                isActive={selectedCategory === cat}
                label={cat}
                onClick={() => setSelectedCategory(cat)}
              />
            ))}
          </div>
        </ScrollReveal>

        {/* lista de habilidades */}
        <ul className="mt-8 grid grid-cols-1 gap-x-12 border-b border-[color:var(--site-line)] lg:grid-cols-2">
          <AnimatePresence initial={false}>
            {filteredSkills.map((skill, idx) => {
              const currentValue = animatedValues[idx] || 0;
              const hovered = hoveredIndex === idx;

              return (
                <motion.li
                  key={`${skill.name}-${selectedCategory}`}
                  layout="position"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="group border-t border-[color:var(--site-line)] py-5 transition-colors duration-base"
                  style={{
                    backgroundColor: hovered ? "var(--site-surface)" : "transparent",
                  }}
                  onMouseEnter={() => handleSkillHover(idx)}
                  onMouseLeave={() => handleSkillLeave(idx)}
                >
                  <div className="flex items-start gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={skill.icon}
                      alt={skill.name}
                      width={32}
                      height={32}
                      className="mt-0.5 h-8 w-8 shrink-0 object-contain"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="text-base font-semibold text-text-main">
                          {skill.name}
                        </h3>
                        <span className="shrink-0 text-xl font-bold tabular-nums text-text-main">
                          {currentValue}%
                        </span>
                      </div>

                      <p className="mt-0.5 font-mono-label text-xs uppercase tracking-wider text-[color:var(--site-ink-faint)]">
                        {skill.category}
                      </p>

                      <p className="mt-2 text-sm leading-relaxed text-[color:var(--site-ink-soft)]">
                        {skill.description}
                      </p>

                      <div
                        role="progressbar"
                        aria-label={skill.name}
                        aria-valuenow={currentValue}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-3 h-0.5 w-full bg-[color:var(--site-line)]"
                      >
                        <div
                          className="h-full bg-primary"
                          style={{ width: `${currentValue}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------------------------------
   Componente auxiliar: botón de categoría
--------------------------------------------------------------------------------------------------*/
type CategoryButtonProps = {
  label: string;
  isActive: boolean;
  onClick: () => void;
};

function CategoryButton({ label, isActive, onClick }: CategoryButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isActive}
      className={`inline-flex min-h-11 touch-manipulation items-center whitespace-nowrap rounded-field border px-4 text-sm font-medium transition-colors duration-fast ${
        isActive
          ? "border-primary bg-[color:var(--site-surface)] text-text-main"
          : "border-[color:var(--site-line)] text-[color:var(--site-ink-soft)] hover:border-[color:var(--site-line-strong)] hover:text-text-main"
      }`}
    >
      {label}
    </button>
  );
}
