import React from 'react';
import { getAllDocs } from '@/lib/docs';
import Link from 'next/link';
import { Book, ChevronRight, Clock3, FileText } from 'lucide-react';
import { EmptyState, KpiStrip, PageHeader, Panel, StatCard } from '@/components/admin/ui';

export const dynamic = 'force-dynamic';

function readingMinutes(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export default async function AdminDocsPage() {
  const docs = await getAllDocs();
  const totalMinutes = docs.reduce((total, doc) => total + readingMinutes(doc.content), 0);

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Documentación Interna"
        description="Procesos repetibles y guías para el equipo y subcontratistas."
      />

      {docs.length > 0 ? (
        <>
          <KpiStrip label="Resumen de la documentación" columns={2}>
            <StatCard
              title="Guías"
              value={docs.length.toString()}
              icon={<FileText />}
              description="Procesos documentados"
            />
            <StatCard
              title="Min de lectura"
              value={totalMinutes.toString()}
              icon={<Clock3 />}
              description="Todas las guías, a 200 palabras por minuto"
            />
          </KpiStrip>

          <Panel
            title="Guías"
            description="Resolver incidentes, generar propuestas y ejecutar despliegues con el mismo estándar."
            padding="none"
          >
            <ul className="divide-y divide-admin-line">
              {docs.map((doc, index) => (
                <li key={doc.slug}>
                  <Link
                    href={`/admin/docs/${doc.slug}`}
                    className="group flex min-h-11 items-start gap-3 px-4 py-3 transition-colors hover:bg-admin-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 md:px-5"
                  >
                    <span className="admin-num mt-0.5 w-6 shrink-0 text-xs text-text-muted">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-label font-semibold text-admin-ink group-hover:text-primary">
                        {doc.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-text-muted line-clamp-2">
                        {doc.description}
                      </span>
                    </span>
                    <span className="admin-num mt-0.5 shrink-0 text-xs text-text-muted">
                      {readingMinutes(doc.content)} min
                    </span>
                    <ChevronRight size={18} className="mt-0.5 shrink-0 text-text-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : (
        <EmptyState
          icon={<Book size={20} aria-hidden="true" />}
          title="Sin documentos"
          description="No se encontraron documentos de procesos"
        />
      )}
    </div>
  );
}
