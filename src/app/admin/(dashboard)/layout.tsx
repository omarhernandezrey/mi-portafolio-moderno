import React from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AdminFrame from '@/components/admin/AdminFrame';
import AdminClientWrapper from '@/components/admin/AdminClientWrapper';
import type { AdminRole } from '@/lib/admin/roles';
import { isEmailAllowed } from '@/lib/admin/access';
import { resolverRolDeUsuario } from '@/lib/admin/roleCache';
import { necesitaDesafioMfa } from '@/lib/admin/mfa';
import { serverEnv } from '@/config/env';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect('/admin/login');
  }

  if (!isEmailAllowed(user.email, serverEnv.ADMIN_ALLOWED_EMAILS)) {
    await supabase.auth.signOut();
    redirect('/admin/login?error=unauthorized');
  }

  const role: AdminRole | null = await resolverRolDeUsuario(user.id, () =>
    supabase.from('user_roles').select('role').eq('id', user.id).maybeSingle()
  );

  if (!role) {
    await supabase.auth.signOut();
    redirect('/admin/login?error=unauthorized');
  }

  // MFA (T-19): esta página vive fuera de (dashboard) (en /admin/mfa-challenge),
  // así que esta redirección nunca se dispara contra sí misma.
  if (role === 'owner') {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && necesitaDesafioMfa(aal)) {
      redirect('/admin/mfa-challenge');
    }
  }

  const email = user.email || '';

  return (
    <AdminClientWrapper>
      <AdminFrame role={role} email={email}>
        {children}
      </AdminFrame>
    </AdminClientWrapper>
  );
}
