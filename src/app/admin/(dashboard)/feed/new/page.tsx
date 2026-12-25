'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, Loader2, Link2 } from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  AdminCard,
  Checkbox,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  Select,
  Textarea,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';

const CATEGORY_OPTIONS = [
  { value: 'general', label: 'General' },
  { value: 'status', label: 'Actualización' },
  { value: 'curso', label: 'Curso' },
  { value: 'skill', label: 'Skill' },
  { value: 'proyecto', label: 'Proyecto' },
  { value: 'postulacion', label: 'Postulación laboral' },
];

const LANG_OPTIONS = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' },
];

interface FormData {
  lang: 'es' | 'en';
  category: string;
  title: string;
  body: string;
  link_url: string;
  image_urls: string;
  pinned: boolean;
}

const INITIAL: FormData = {
  lang: 'es',
  category: 'general',
  title: '',
  body: '',
  link_url: '',
  image_urls: '',
  pinned: false,
};

export default function NewFeedPostPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormData>(INITIAL);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.body.trim()) {
      setError('El contenido de la publicación es obligatorio.');
      return;
    }
    setError('');
    setLoading(true);

    const image_urls = form.image_urls
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);

    try {
      await adminFetch('/api/admin/feed/posts', {
        method: 'POST',
        body: JSON.stringify({
          lang: form.lang,
          category: form.category,
          title: form.title || undefined,
          body: form.body,
          link_url: form.link_url || undefined,
          image_urls,
          pinned: form.pinned,
        }),
      });

      setDone(true);
      setTimeout(() => router.push('/admin/feed'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear la publicación.');
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div
        role="status"
        className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center"
      >
        <CheckCircle size={32} className="shrink-0 text-admin-success" aria-hidden="true" />
        <div>
          <h2 className="text-xl font-bold text-admin-ink">Publicación creada</h2>
          <p className="mt-1 text-sm text-text-muted">Redirigiendo a Comunidad...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 lg:space-y-5">
      <PageHeader
        title="Nueva publicación"
        description="Publica una novedad en el feed de comunidad."
        back={{ href: '/admin/feed', label: 'comunidad' }}
      />

      <AdminCard padding="large">
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormSection title="Contenido" description="Idioma, categoría y texto de la publicación." columns={2}>
            <Select
              label="Idioma"
              value={form.lang}
              onChange={set('lang')}
              options={LANG_OPTIONS}
              required
            />
            <Select
              label="Categoría"
              value={form.category}
              onChange={set('category')}
              options={CATEGORY_OPTIONS}
              required
            />

            <Input
              label="Título (opcional)"
              type="text"
              value={form.title}
              onChange={set('title')}
              placeholder="Ej: Completé el curso de Agile Explorer"
              maxLength={120}
              containerClassName="sm:col-span-2"
            />

            <Textarea
              label="Cuerpo"
              value={form.body}
              onChange={set('body')}
              placeholder="Cuenta la novedad..."
              rows={5}
              required
              maxLength={5000}
              showCount
              containerClassName="sm:col-span-2"
            />

            <Input
              label="Link (opcional)"
              type="url"
              value={form.link_url}
              onChange={set('link_url')}
              placeholder="https://..."
              startAdornment={<Link2 size={18} className="shrink-0" aria-hidden="true" />}
              containerClassName="sm:col-span-2"
            />

            <Textarea
              label="Imágenes — una URL por línea (opcional, hasta 10)"
              value={form.image_urls}
              onChange={set('image_urls')}
              placeholder={'https://...\n/images/...'}
              rows={3}
              containerClassName="sm:col-span-2"
            />

            <Checkbox
              label="Fijar al inicio del feed"
              checked={form.pinned}
              onChange={(e) => setForm((prev) => ({ ...prev, pinned: e.target.checked }))}
              className="sm:col-span-2"
            />
          </FormSection>

          {error && (
            <div
              role="alert"
              className="rounded-field border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger"
            >
              {error}
            </div>
          )}

          <FormActions note="El cuerpo de la publicación es obligatorio.">
            <AdminButtonLink href="/admin/feed">Cancelar</AdminButtonLink>
            <AdminButton
              type="submit"
              variant="primary"
              disabled={loading}
              icon={
                loading ? (
                  <Loader2 size={18} className="shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle size={18} className="shrink-0" aria-hidden="true" />
                )
              }
            >
              {loading ? 'Publicando...' : 'Publicar'}
            </AdminButton>
          </FormActions>
        </form>
      </AdminCard>
    </div>
  );
}
