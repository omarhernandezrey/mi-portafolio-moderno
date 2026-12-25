"use client";

import React, { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  AlertCircle,
  CheckCircle,
  ArrowLeft,
  LockKeyhole,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import { AdminButton, Input } from '@/components/admin/ui';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get('error');
    if (err === 'unauthorized') {
      setError('No tienes permiso para acceder al panel de administración.');
    } else if (err === 'auth-code-error') {
      setError('El enlace de acceso expiró o es inválido. Solicita uno nuevo.');
    }
  }, []);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSuccess(false);
    setIsLoading(true);

    try {
      // Vía la API propia, no directo a Supabase: así hay un sitio donde
      // limitar los intentos antes de pedir el enlace (T-19).
      const response = await fetch('/api/auth/request-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || 'No se pudo enviar el enlace de acceso.');
      } else {
        setSuccess(true);
      }
    } catch (err) {
      setError('No se pudo conectar con el servicio de autenticación.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="admin-shell flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-field text-label font-semibold text-text-muted transition-colors hover:text-admin-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <ArrowLeft size={18} className="shrink-0" aria-hidden="true" />
          Volver al portafolio
        </Link>

        <div className="rounded-card border border-admin-line bg-card-bg p-6 shadow-e3 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-admin-ink">
            Admin Suite
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">
            Panel de administración. Introduce tu correo autorizado y recibirás
            un enlace mágico para acceder.
          </p>

          <div className="mt-6">
            {success ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-field border border-admin-success/30 bg-admin-success/10 p-4"
              >
                <div className="flex items-center gap-2 text-admin-success">
                  <CheckCircle size={18} className="shrink-0" aria-hidden="true" />
                  <h2 className="text-sm font-semibold">Enlace enviado</h2>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-text-muted">
                  Hemos enviado un acceso a{' '}
                  <strong className="break-all font-semibold text-admin-ink">{email}</strong>.
                  Revisa tu bandeja de entrada y la carpeta de spam.
                </p>
                <AdminButton
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSuccess(false);
                    setEmail('');
                  }}
                >
                  Intentar con otro correo
                </AdminButton>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-5" noValidate={false}>
                <Input
                  id="admin-email"
                  type="email"
                  label="Correo profesional"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="admin@tuproyecto.com"
                  required
                  autoFocus
                  startAdornment={<Mail size={18} />}
                  aria-describedby={error ? 'admin-login-error' : undefined}
                  aria-invalid={Boolean(error)}
                />

                {error && (
                  <div
                    id="admin-login-error"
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
                  disabled={isLoading}
                  className="w-full"
                  icon={
                    isLoading ? (
                      <Loader2
                        size={18}
                        aria-hidden="true"
                        className="shrink-0 animate-spin motion-reduce:animate-none"
                      />
                    ) : (
                      <Send size={18} aria-hidden="true" className="shrink-0" />
                    )
                  }
                >
                  {isLoading ? 'Enviando...' : 'Acceder ahora'}
                </AdminButton>

                <p className="flex items-start gap-2 text-xs leading-relaxed text-text-muted">
                  <LockKeyhole size={16} className="mt-px shrink-0" aria-hidden="true" />
                  <span>
                    Acceso restringido: solo los correos incluidos en la lista de
                    administradores pueden solicitar acceso.
                  </span>
                </p>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-text-muted">
          Autenticación con Supabase Auth.
        </p>
      </div>
    </div>
  );
}
