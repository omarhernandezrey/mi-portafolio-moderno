import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-admin-line bg-admin-surface px-6 py-10 text-center ${className}`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-field border border-admin-line bg-admin-raised text-text-muted">
        {icon}
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-admin-ink">{title}</p>
        {description && (
          <p className="mx-auto max-w-sm text-xs leading-relaxed text-text-muted">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
