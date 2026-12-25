"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ShieldCheck, ShieldOff, ShieldPlus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  AdminButton,
  ConfirmDialog,
  ErrorState,
  Input,
  PageHeader,
  Panel,
  Skeleton,
} from '@/components/admin/ui';

type Factor = { id: string; status: 'verified' | 'unverified'; friendlyName?: string | null };

type Enrolamiento = {
  factorId: string;
  qrCode: string;
  secret: string;
};

/**
 * Activar/desactivar MFA (T-19). Solo `owner`: lo exige
 * `ADMIN_PATH_PERMISSIONS['/admin/security']`. En cuanto queda un factor
 * verificado, `middleware.ts` y `AdminLayout` empiezan a exigir el desafío
 * de `/admin/mfa-challenge` en cada sesión nueva — no hace falta nada más
 * aquí para que se aplique.
 */
export default function SecurityPage() {
  const [cargando, setCargando] = useState(true);
  const [lecturaFallida, setLecturaFallida] = useState(false);
  const [factorVerificado, setFactorVerificado] = useState<Factor | null>(null);
  const [enrolamiento, setEnrolamiento] = useState<Enrolamiento | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmandoBaja, setConfirmandoBaja] = useState(false);

  const cargarFactores = useCallback(async () => {
    setCargando(true);
    const supabase = createClient();
    const { data, error: listError } = await supabase.auth.mfa.listFactors();
    // Un fallo de lectura no es «sin activar»: se avisa aparte.
    setLecturaFallida(Boolean(listError));
    setFactorVerificado(data?.totp?.find((f) => f.status === 'verified') ?? null);
    setCargando(false);
  }, []);

  useEffect(() => {
    cargarFactores();
  }, [cargarFactores]);

  const iniciarEnrolamiento = async () => {
    setError('');
    setOcupado(true);
    const supabase = createClient();
    const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    setOcupado(false);
    if (enrollError || !data) {
      setError('No se pudo iniciar la activación. Intenta de nuevo.');
      return;
    }
    setEnrolamiento({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
  };

  const verificarYActivar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!enrolamiento) return;
    setError('');
    setOcupado(true);
    const supabase = createClient();
    const { data: desafio, error: challengeError } = await supabase.auth.mfa.challenge({
      factorId: enrolamiento.factorId,
    });
    if (challengeError || !desafio) {
      setError('No se pudo generar el desafío. Intenta de nuevo.');
      setOcupado(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({
      factorId: enrolamiento.factorId,
      challengeId: desafio.id,
      code: codigo.trim(),
    });
    setOcupado(false);
    if (verifyError) {
      setError('Código incorrecto o expirado. Revisa tu app de autenticación e intenta de nuevo.');
      return;
    }
    setEnrolamiento(null);
    setCodigo('');
    await cargarFactores();
  };

  const desactivar = async () => {
    if (!factorVerificado) return;
    setError('');
    setOcupado(true);
    const supabase = createClient();
    const { error: unenrollError } = await supabase.auth.mfa.unenroll({
      factorId: factorVerificado.id,
    });
    setOcupado(false);
    setConfirmandoBaja(false);
    if (unenrollError) {
      // Callar aquí sería afirmar que la cuenta quedó sin segundo paso cuando
      // sigue teniéndolo (o al revés): el estado no se toca y se avisa.
      setError('No se pudo desactivar la verificación en dos pasos. Sigue activa; intenta de nuevo.');
      return;
    }
    await cargarFactores();
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Verificación en dos pasos"
        description="Un código de tu app de autenticación (Google Authenticator, 1Password…), además de tu correo, para entrar al panel."
      />

      {cargando ? (
        <Panel title="Estado de la verificación">
          <Skeleton className="h-24 w-full" />
        </Panel>
      ) : lecturaFallida ? (
        <ErrorState
          description="No se pudo leer el estado de la verificación en dos pasos. Intenta de nuevo en unos segundos."
          onRetry={cargarFactores}
        />
      ) : factorVerificado ? (
        <Panel
          title="Verificación activa"
          description="Cada sesión nueva pide el código, además del enlace de correo."
          actions={
            <AdminButton
              variant="danger"
              onClick={() => setConfirmandoBaja(true)}
              icon={<ShieldOff size={18} className="shrink-0" aria-hidden="true" />}
            >
              Desactivar
            </AdminButton>
          }
        >
          <p className="flex items-center gap-2 text-sm text-admin-ink">
            <ShieldCheck size={20} className="shrink-0 text-admin-success" aria-hidden="true" />
            Tu cuenta exige el segundo paso.
          </p>
        </Panel>
      ) : enrolamiento ? (
        <Panel
          title="Escanea el código"
          description="Ábrelo con tu app de autenticación y escribe el código de 6 dígitos que te muestre."
        >
          <div className="space-y-5">
            {/* Único fondo blanco del panel: un QR necesita fondo claro para poder leerse. */}
            <div className="flex justify-center rounded-field border border-admin-line bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- data URI de Supabase, no un recurso de /public */}
              <img src={enrolamiento.qrCode} alt="Código QR para activar la verificación en dos pasos" className="h-44 w-44" />
            </div>

            <p className="break-all text-center text-xs text-text-muted">
              ¿No puedes escanear? Clave manual: <span className="admin-num text-admin-ink">{enrolamiento.secret}</span>
            </p>

            <form onSubmit={verificarYActivar} className="space-y-4">
              <Input
                label="Código de 6 dígitos"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={codigo}
                onChange={(event) => setCodigo(event.target.value.replace(/\D/g, ''))}
                autoFocus
                className="admin-num text-center text-lg font-bold"
              />
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                <AdminButton
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEnrolamiento(null);
                    setCodigo('');
                    setError('');
                  }}
                >
                  Cancelar
                </AdminButton>
                <AdminButton type="submit" variant="primary" disabled={ocupado || codigo.length !== 6}>
                  {ocupado ? 'Verificando…' : 'Activar'}
                </AdminButton>
              </div>
            </form>
          </div>
        </Panel>
      ) : (
        <Panel
          title="Sin activar"
          description="Cualquiera con tu enlace de correo podría entrar al panel."
          actions={
            <AdminButton
              variant="primary"
              onClick={iniciarEnrolamiento}
              disabled={ocupado}
              icon={<ShieldPlus size={18} className="shrink-0" aria-hidden="true" />}
            >
              Activar
            </AdminButton>
          }
        >
          <p className="flex items-center gap-2 text-sm text-admin-ink">
            <ShieldOff size={20} className="shrink-0 text-text-muted" aria-hidden="true" />
            La verificación en dos pasos está desactivada.
          </p>
        </Panel>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-field border border-admin-danger/30 bg-admin-danger/10 p-3.5 text-xs font-medium leading-relaxed text-admin-danger"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <ConfirmDialog
        open={confirmandoBaja}
        onClose={() => setConfirmandoBaja(false)}
        onConfirm={desactivar}
        title="¿Desactivar la verificación en dos pasos?"
        description="Volverás a entrar solo con el enlace de correo. Puedes activarla de nuevo cuando quieras."
        confirmLabel="Desactivar"
        tone="danger"
        busy={ocupado}
      />
    </div>
  );
}
