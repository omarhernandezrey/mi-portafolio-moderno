// src/lib/utils.ts

import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge solo conoce la escala de Tailwind por defecto. Sin declararle
 * los tokens propios de `tailwind.config.js`, toma `text-label` o `text-2xs`
 * por un COLOR y los descarta en cuanto aparece `text-admin-ink` detrás: el
 * tamaño desaparecía en silencio y el texto heredaba el del contenedor. Lo
 * mismo con los radios y las sombras por rol, que no se pisaban entre sí.
 * Si se añade un token a esas tres escalas del config, se añade aquí.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["kicker", "label", "metric", "metric-sm", "section", "2xs", "3xs", "4xs"],
      radius: ["field", "chip", "card", "panel", "canvas"],
      shadow: ["e1", "e2", "e3", "e4"],
    },
  },
});

// Combina clases Tailwind condicionalmente y evita conflictos
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Formatea fechas en español (ej: 1 de junio de 2025)
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
}

// Debounce: evita ejecuciones repetidas durante un intervalo
export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number,
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}
