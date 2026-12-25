"use client";

import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AdminButton, Input } from '@/components/admin/ui';
import { createClient } from '@/lib/supabase/client';

/**
 * Paso adicional de MFA (T-19): solo se llega aquí si `middleware.ts` /
 * `AdminLayout` detectaron que la sesión necesita completar el desafío
 * (`necesitaDesafioMfa`). Sin eso no hace falta — por eso esta página no
 * comprueba el rol por su cuenta: confía en que quien la enrutó ya decidió
 * que hacía falta.
 */
export default function MfaChallengePage() {
  const router = useRouter();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const supabase = createClient();
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      const factor = data?.totp?.find((f) => f.status === 'verified');
      if (listError || !factor) {
        if (!cancelado) {
          setError('No se encontró un factor de verificación activo. Vuelve a iniciar sesión.');
          setIsLoading(false);
        }
        return;
      }
      const { data: desafio, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: factor.id,
      });
      if (cancelado) return;
      if (challengeError || !desafio) {
        setError('No se pudo iniciar la verificación. Intenta de nuevo.');
        setIsLoading(false);
        return;
      }
      setFactorId(factor.id);
      setChallengeId(desafio.id);
      setIsLoading(false);
    })();
    return () => {
      cancelado = true;
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!factorId || !challengeId) return;
    setError('');
    setIsVerifying(true);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId,
        code: code.trim(),
      });
      if (verifyError) {
        setError('Código incorrecto o expirado. Pide uno nuevo desde tu app de autenticación.');
        setIsVerifying(false);
        return;
      }
      router.replace('/admin');
      router.refresh();
    } catch {
      setError('No se pudo verificar el código. Intenta de nuevo.');
      setIsVerifying(false);
    }
  };

  return (
    <div className="admin-shell flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-card border border-admin-line bg-card-bg p-6 shadow-e3 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-admin-ink">
          Verificación en dos pasos
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-muted">
          Introduce el código de 6 dígitos de tu app de autenticación.
        </p>

        {isLoading ? (
          <p role="status" className="mt-6 text-sm text-text-muted">
            Preparando la verificación…
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <Input
              id="mfa-code"
              type="text"
              label="Código de verificación"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              disabled={!challengeId}
              autoFocus
              startAdornment={<KeyRound size={18} />}
              className="admin-num pr-10 text-center text-lg tracking-[0.06em]"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'mfa-error' : undefined}
            />

            {error && (
              <div
                id="mfa-error"
                role="alert"
                className="flex items-start gap-2.5 rounded-field border border-admin-danger/30 bg-admin-danger/10 p-3.5 text-label font-medium leading-relaxed text-admin-danger"
              >
                <AlertCircle size={18} className="mt-px shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{error}</span>
              </div>
            )}

            <AdminButton
              type="submit"
              variant="primary"
              disabled={!challengeId || isVerifying || code.length !== 6}
              className="w-full"
            >
              {isVerifying ? 'Verificando…' : 'Verificar'}
            </AdminButton>
          </form>
        )}
      </div>
    </div>
  );
}
