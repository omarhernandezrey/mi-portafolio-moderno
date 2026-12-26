import React from 'react';

interface InfoItemProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  isLink?: boolean;
  href?: string;
}

export default function InfoItem({ icon, label, value, isLink, href }: InfoItemProps) {
  return (
    <div className="group/item flex items-start gap-3 rounded-field border border-transparent p-3 transition-colors hover:border-admin-line hover:bg-admin-raised/60">
      <div className="mt-0.5 shrink-0 text-text-muted transition-colors group-hover/item:text-primary">{icon}</div>
      <div className="overflow-hidden min-w-0">
        <p className="mb-1 text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">{label}</p>
        {isLink && href ? (
          <a 
            href={href} 
            target="_blank" 
            rel="noopener noreferrer"
            className="group/link flex min-w-0 items-center gap-1 text-sm font-semibold text-admin-ink transition-colors hover:text-primary"
          >
            <span className="truncate">{value}</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-0 group-hover/link:opacity-100 transition-opacity">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
            </svg>
          </a>
        ) : (
          <p className="truncate text-sm font-semibold text-admin-ink">{value}</p>
        )}
      </div>
    </div>
  );
}
