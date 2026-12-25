"use client";

import { useState } from 'react';
import { Link2, Loader2, Check, Copy } from 'lucide-react';
import { AdminButton } from '@/components/admin/ui';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminFetch } from '@/lib/admin/client-fetch';

export default function OnboardingLinkButton({ leadId }: { leadId: string }) {
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const toast = useAdminToast();

  const generate = async () => {
    setLoading(true);
    try {
      const data = await adminFetch<{ url: string }>(`/api/admin/leads/${leadId}/onboarding`, {
        method: 'POST',
      });
      setUrl(data.url);
      await navigator.clipboard.writeText(data.url).catch(() => {});
      setCopied(true);
      toast.success('Link de onboarding copiado al portapapeles');
      setTimeout(() => setCopied(false), 2500);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al generar el link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <AdminButton
        type="button"
        onClick={generate}
        disabled={loading}
        className="w-full"
        icon={
          loading ? (
            <Loader2 size={18} aria-hidden="true" className="shrink-0 animate-spin" />
          ) : copied ? (
            <Check size={18} aria-hidden="true" className="shrink-0 text-admin-success" />
          ) : (
            <Link2 size={18} aria-hidden="true" className="shrink-0" />
          )
        }
      >
        {loading ? 'Generando...' : copied ? '¡Copiado!' : 'Generar link de onboarding'}
      </AdminButton>
      {url && (
        <div className="flex items-center gap-2 rounded-field border border-admin-line bg-admin-bg py-1 pl-3 pr-1">
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-text-muted">{url}</code>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(url).catch(() => {});
              toast.success('Copiado');
            }}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-text-muted transition-colors hover:bg-admin-raised hover:text-admin-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            aria-label="Copiar link"
          >
            <Copy size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
