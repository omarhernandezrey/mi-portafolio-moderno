"use client";

import React from "react";

interface ServiceCardProps {
  title: string;
  description: string;
  badge: string;
  onHire?: () => void;
}

/**
 * Tarjeta de servicio: categoría en mono, título en Fraunces, descripción y
 * acción al pie. El nombre del archivo se conserva por los imports; ya no hay
 * inclinación 3D.
 */
const ServiceCard3D = ({ title, description, badge, onHire }: ServiceCardProps) => {
  return (
    <article className="site-card site-card--interactive flex h-full flex-col p-5 sm:p-6">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--site-ink-faint)]">
        {badge}
      </p>
      <h3 className="site-title site-title--sm mt-3">{title}</h3>
      <p className="mt-3 text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
        {description}
      </p>
      <div className="mt-auto pt-6">
        <button type="button" onClick={onHire} className="site-btn site-btn--ghost w-full">
          Contratar
        </button>
      </div>
    </article>
  );
};

export default ServiceCard3D;
