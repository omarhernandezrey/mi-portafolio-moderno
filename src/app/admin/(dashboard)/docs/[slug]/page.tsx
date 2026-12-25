import React from 'react';
import { notFound } from 'next/navigation';
import { getDocBySlug, getAllDocs } from '@/lib/docs';
import { MDXRemote } from 'next-mdx-remote/rsc';
import { AdminCard, PageHeader } from '@/components/admin/ui';

export async function generateStaticParams() {
  const docs = await getAllDocs();
  return docs.map((doc) => ({
    slug: doc.slug,
  }));
}

// El título de la guía ya es el h1 de la página (PageHeader): el h1 del MDX
// queda como h2 solo para lectores de pantalla, para no repetir el nivel.
const components = {
  h1: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="sr-only" {...props} />,
  h2: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h2 className="mb-3 mt-8 text-xl font-bold text-admin-ink" {...props} />,
  h3: (props: React.HTMLAttributes<HTMLHeadingElement>) => <h3 className="mb-2 mt-6 text-lg font-bold text-primary" {...props} />,
  p: (props: React.HTMLAttributes<HTMLParagraphElement>) => <p className="mb-4 leading-relaxed text-text-muted" {...props} />,
  a: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80" {...props} />,
  ul: (props: React.HTMLAttributes<HTMLUListElement>) => <ul className="mb-4 list-disc space-y-2 pl-6 text-text-muted" {...props} />,
  ol: (props: React.HTMLAttributes<HTMLOListElement>) => <ol className="mb-4 list-decimal space-y-2 pl-6 text-text-muted" {...props} />,
  li: (props: React.LiHTMLAttributes<HTMLLIElement>) => <li {...props} />,
  strong: (props: React.HTMLAttributes<HTMLElement>) => <strong className="font-bold text-admin-ink" {...props} />,
  code: (props: React.HTMLAttributes<HTMLElement>) => <code className="admin-num break-words rounded-chip bg-admin-bg px-1.5 py-0.5 text-sm text-primary" {...props} />,
  pre: (props: React.HTMLAttributes<HTMLPreElement>) => <pre className="admin-num mb-6 overflow-x-auto rounded-field border border-admin-line bg-admin-bg p-4 text-sm text-admin-ink" {...props} />,
  // La cita se distingue por el fondo teñido y un borde fino completo: sin
  // barra lateral gruesa y sin cursiva.
  blockquote: (props: React.BlockquoteHTMLAttributes<HTMLQuoteElement>) => (
    <blockquote className="my-6 rounded-field border border-primary/20 bg-primary/5 px-4 py-3 text-text-muted not-italic" {...props} />
  ),
};

export default async function AdminDocDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);

  if (!doc) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 lg:space-y-5">
      <PageHeader
        title={doc.title}
        description={doc.description}
        back={{ href: '/admin/docs', label: 'la documentación' }}
      />

      <AdminCard padding="large">
        <article className="prose prose-invert prose-sm max-w-prose sm:prose-base">
          <MDXRemote source={doc.content} components={components} />
        </article>
      </AdminCard>
    </div>
  );
}
