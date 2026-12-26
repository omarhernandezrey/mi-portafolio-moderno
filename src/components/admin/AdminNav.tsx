"use client";

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ShieldCheck,
  LogOut,
  LayoutDashboard,
  Briefcase,
  FolderKanban,
  Gauge,
  GraduationCap,
  LayoutGrid,
  Users,
  Clock,
  Menu,
  X,
  CreditCard,
  Webhook,
  BookOpen,
  Ticket,
  Mail,
  Activity,
  ScrollText,
  MessagesSquare,
  Bot,
  BarChart3,
  Search,
  ExternalLink,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { motion, AnimatePresence } from 'framer-motion';
import { NAV_ITEMS } from '@/lib/admin/permissions';
import { ADMIN_ROLE_LABELS, type AdminRole } from '@/lib/admin/roles';
import { contadoresDeMenu, type AvisosPanel, type ContadorDeMenu } from '@/lib/admin/avisosPanel';
import { useAvisosPanel } from '@/hooks/useAvisosPanel';
import { CountBadge } from '@/components/admin/ui';
import CampanaAvisos from '@/components/admin/CampanaAvisos';

const NAV_ICONS: Record<string, LucideIcon> = {
  '/admin': LayoutDashboard,
  '/admin/negocio': Briefcase,
  '/admin/proyectos': FolderKanban,
  '/admin/skills': Gauge,
  '/admin/educacion': GraduationCap,
  '/admin/contenido': LayoutGrid,
  '/admin/leads': Users,
  '/admin/bot': Bot,
  '/admin/tickets': Ticket,
  '/admin/feed': MessagesSquare,
  '/admin/timer': Clock,
  '/admin/invoices': CreditCard,
  '/admin/reports/time': BarChart3,
  '/admin/subscribers': Mail,
  '/admin/webhooks': Webhook,
  '/admin/logs': Activity,
  '/admin/audit': ScrollText,
  '/admin/security': ShieldCheck,
  '/admin/docs': BookOpen,
};

/** Las dos áreas de T-08. El orden aquí es el orden en que se muestran las pestañas. */
const AREAS = [
  { id: 'portfolio', label: 'Portafolio', href: '/admin' },
  { id: 'negocio', label: 'Negocio', href: '/admin/negocio' },
] as const;

// Indexado por área: el mismo `group` ('core'…) significa cosas distintas en
// cada área, así que la etiqueta no puede ser compartida (si no, el día que
// Portafolio tenga su propio grupo "core", vería el rótulo "CRM" encima).
const GROUP_LABELS: Record<(typeof AREAS)[number]['id'], Record<'core' | 'ops' | 'system', string>> = {
  negocio: { core: 'CRM', ops: 'Operaciones', system: 'Sistema' },
  portfolio: { core: 'Contenido', ops: 'Operaciones', system: 'Sistema' },
};

interface AdminNavProps {
  role: AdminRole;
  userEmail?: string;
  /** Solo el laboratorio: avisos de ejemplo en lugar de consultar la API. */
  avisosDeEjemplo?: AvisosPanel;
}

/**
 * Los cuatro componentes de abajo (`NavLink`, `AreaSwitch`, `NavGroups`,
 * `UserCard`) vivían DENTRO de `AdminNav`. Definidos así, React los trata
 * como un tipo de componente distinto en cada render del padre: desmonta y
 * remonta todo el árbol del nav en cada cambio de estado (abrir el menú
 * móvil, por ejemplo) en vez de actualizarlo. Lo que antes eran cierres
 * ahora son props explícitos.
 */
type NavItemConIcono = (typeof NAV_ITEMS)[number] & {
  icon: React.ComponentType<{ size?: number; className?: string }>;
};

type AreaId = (typeof AREAS)[number]['id'];

/**
 * Altura de fila. En el riel de escritorio la fila es densa (36 px) con
 * puntero fino y vuelve a 44 px en cuanto el dispositivo es táctil; en el
 * cajón móvil siempre son 44 px.
 */
const FILA_DENSA = 'min-h-9 [@media(pointer:coarse)]:min-h-11';
const FILA_TACTIL = 'min-h-11';

function Marca({ className = '' }: { className?: string }) {
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-chip bg-primary text-background ${className}`}
    >
      <ShieldCheck size={17} strokeWidth={2.25} />
    </span>
  );
}

function NavLink({
  item,
  esRutaActiva,
  onClick,
  tactil = false,
  contador,
}: {
  item: NavItemConIcono;
  esRutaActiva: (href: string) => boolean;
  onClick?: () => void;
  tactil?: boolean;
  contador?: ContadorDeMenu;
}) {
  const isActive = esRutaActiva(item.href);
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      className={`group flex items-center gap-2.5 rounded-field px-2.5 text-label font-medium transition-colors duration-fast ${
        tactil ? FILA_TACTIL : FILA_DENSA
      } ${
        isActive
          ? 'bg-admin-raised font-semibold text-admin-ink'
          : 'text-text-muted hover:bg-admin-raised/60 hover:text-admin-ink'
      }`}
    >
      <Icon
        size={tactil ? 20 : 18}
        className={`shrink-0 transition-colors duration-fast ${
          isActive ? 'text-primary' : 'text-text-muted group-hover:text-admin-ink'
        }`}
      />
      <span className="truncate">{item.label}</span>
      {contador && <CountBadge count={contador.cuenta} label={contador.etiqueta} className="ml-auto shrink-0" />}
    </Link>
  );
}

// Enlaces entre rutas, no pestañas que cambian de panel en la misma
// página: por eso no llevan role="tablist"/"tab" (que promete flechas de
// teclado que esto no tiene), sino el mismo patrón aria-current que ya usa
// NavLink justo arriba.
function AreaSwitch({ areaActiva, tactil = false }: { areaActiva: AreaId; tactil?: boolean }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-0.5 rounded-field border border-admin-line bg-admin-bg p-0.5">
      {AREAS.map((area) => {
        const activa = area.id === areaActiva;
        return (
          <Link
            key={area.id}
            href={area.href}
            aria-current={activa ? 'page' : undefined}
            className={`flex items-center justify-center rounded-chip px-2 text-label font-semibold transition-colors duration-fast ${
              tactil ? FILA_TACTIL : FILA_DENSA
            } ${
              activa
                ? 'bg-admin-raised text-admin-ink shadow-e1'
                : 'text-text-muted hover:text-admin-ink'
            }`}
          >
            {area.label}
          </Link>
        );
      })}
    </div>
  );
}

function NavGroups({
  itemsDelArea,
  areaActiva,
  mostrarEncabezadosDeGrupo,
  esRutaActiva,
  onNavigate,
  tactil = false,
  contadores,
}: {
  itemsDelArea: NavItemConIcono[];
  areaActiva: AreaId;
  mostrarEncabezadosDeGrupo: boolean;
  esRutaActiva: (href: string) => boolean;
  onNavigate?: () => void;
  tactil?: boolean;
  contadores?: Readonly<Record<string, ContadorDeMenu>>;
}) {
  return (
    <div className="space-y-5">
      {(['core', 'ops', 'system'] as const).map((group) => {
        const groupItems = itemsDelArea.filter((item) => item.group === group);
        if (groupItems.length === 0) return null;

        return (
          <div key={group}>
            {mostrarEncabezadosDeGrupo && (
              <div className="mb-1.5 px-2.5 text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">
                {GROUP_LABELS[areaActiva][group]}
              </div>
            )}
            <div className="space-y-0.5">
              {groupItems.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  esRutaActiva={esRutaActiva}
                  onClick={onNavigate}
                  tactil={tactil}
                  contador={contadores?.[item.href]}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BuscadorLeads() {
  return (
    <form action="/admin/leads" className="group relative">
      <Search
        size={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted transition-colors group-focus-within:text-primary"
      />
      <input
        type="search"
        name="q"
        placeholder="Buscar leads..."
        aria-label="Buscar leads"
        className="min-h-11 w-full rounded-field border border-admin-line bg-admin-bg py-2 pl-9 pr-3 text-label font-medium text-admin-ink outline-none transition-colors placeholder:text-admin-muted/70 focus:border-primary/60 lg:min-h-9 lg:[@media(pointer:coarse)]:min-h-11"
      />
    </form>
  );
}

function UserCard({
  userInitial,
  userEmail,
  roleLabel,
}: {
  userInitial: string;
  userEmail?: string;
  roleLabel: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-chip border border-admin-line bg-admin-raised text-xs font-bold text-admin-ink">
        {userInitial}
      </div>
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-admin-ink">{userEmail}</p>
        <p className="mt-0.5 truncate text-2xs text-text-muted">{roleLabel}</p>
      </div>
    </div>
  );
}

export default function AdminNav({ role, userEmail, avisosDeEjemplo }: AdminNavProps) {
  const pathname = usePathname();
  const { avisos, fallo } = useAvisosPanel({ ruta: pathname, avisosFijos: avisosDeEjemplo });
  const contadores = contadoresDeMenu(avisos);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null);
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null);

  const getSupabase = () => {
    if (!supabaseRef.current) supabaseRef.current = createClient();
    return supabaseRef.current;
  };

  const navItems = NAV_ITEMS.map((item) => ({
    ...item,
    icon: NAV_ICONS[item.href] || LayoutDashboard,
  }));

  // Misma regla que ya usaba cada NavLink para "activo": '/admin' sin más
  // no debe encenderse para '/admin/negocio' ni ningún otro destino que
  // también empiece por ese prefijo.
  const esRutaActiva = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);

  const visibleItems = navItems.filter((item) => item.roles.includes(role));
  // El área activa la decide la URL, no un estado aparte: así un enlace
  // directo o el botón atrás del navegador siempre abren en la pestaña que
  // corresponde, sin desincronizarse.
  const itemActivo = visibleItems.find((item) => esRutaActiva(item.href));
  const areaActiva: (typeof AREAS)[number]['id'] = itemActivo?.area === 'negocio' ? 'negocio' : 'portfolio';
  // T-32: el grupo «Sistema» (webhooks, logs, auditoría, seguridad, ayuda)
  // estaba declarado `area: 'negocio'` e invisible desde Portafolio, aunque
  // es transversal a las dos áreas — se muestra en ambas.
  const itemsDelArea = visibleItems.filter((item) => item.area === areaActiva || item.group === 'system');
  // Con una sola área presente (hoy, Portafolio) el encabezado de grupo
  // ("CRM"…) sería ruido redundante con la pestaña de arriba: se oculta.
  const gruposConContenido = (['core', 'ops', 'system'] as const).filter((g) =>
    itemsDelArea.some((item) => item.group === g)
  );
  const mostrarEncabezadosDeGrupo = gruposConContenido.length > 1;

  const roleLabel = ADMIN_ROLE_LABELS[role];
  const userInitial = userEmail?.[0]?.toUpperCase() || '?';

  const closeMobileMenu = (restoreFocus = false) => {
    setIsMobileMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => mobileMenuButtonRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    document.documentElement.classList.add('admin-menu-open');
    document.body.classList.add('admin-menu-open');
    const focusTimer = window.setTimeout(() => {
      mobileCloseButtonRef.current?.focus();
    }, 80);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileMenu(true);
        return;
      }

      if (event.key !== 'Tab' || !mobileMenuRef.current) return;

      const focusable = Array.from(
        mobileMenuRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => !element.hasAttribute('hidden'));

      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.documentElement.classList.remove('admin-menu-open');
      document.body.classList.remove('admin-menu-open');
    };
  }, [isMobileMenuOpen]);

  const handleLogout = async () => {
    await getSupabase().auth.signOut();
    window.location.href = '/admin/login';
  };

  // Contexto de la página actual para la barra superior y la cabecera móvil:
  // sustituye al rótulo que cada página ponía sobre su título.
  const contextoActual =
    itemActivo?.group === 'system'
      ? GROUP_LABELS[areaActiva].system
      : (AREAS.find((area) => area.id === areaActiva)?.label ?? 'Panel');
  const paginaActual = itemActivo?.label ?? 'Panel';

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-60 flex-col border-r border-admin-line bg-admin-surface lg:flex">
        <div className="flex h-12 shrink-0 items-center border-b border-admin-line px-3">
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
            <Marca />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold leading-none tracking-tight text-admin-ink">
                Admin Suite
              </span>
              <span className="mt-1 block truncate text-2xs leading-none text-text-muted">
                Omar Hernández
              </span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Navegación principal">
          <AreaSwitch areaActiva={areaActiva} />
          {areaActiva === 'negocio' && (
            <div className="mb-4">
              <BuscadorLeads />
            </div>
          )}
          <NavGroups
            itemsDelArea={itemsDelArea}
            areaActiva={areaActiva}
            mostrarEncabezadosDeGrupo={mostrarEncabezadosDeGrupo}
            esRutaActiva={esRutaActiva}
            contadores={contadores}
          />
        </nav>

        <div className="space-y-1 border-t border-admin-line p-2">
          <div className="px-1 py-1.5">
            <UserCard userInitial={userInitial} userEmail={userEmail} roleLabel={roleLabel} />
          </div>
          <button
            onClick={handleLogout}
            className={`flex w-full items-center gap-2.5 rounded-field px-2.5 text-label font-medium text-text-muted transition-colors duration-fast hover:bg-admin-danger/10 hover:text-admin-danger ${FILA_DENSA}`}
          >
            <LogOut size={18} className="shrink-0" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Barra superior de escritorio: dónde estoy, y la salida al sitio. */}
      <div className="fixed left-60 right-0 top-0 z-40 hidden h-12 items-center justify-between gap-4 border-b border-admin-line bg-admin-bg px-6 lg:flex xl:px-8">
        <p className="flex min-w-0 items-center gap-1.5 text-label">
          <span className="shrink-0 text-text-muted">{contextoActual}</span>
          <ChevronRight size={14} className="shrink-0 text-text-muted" aria-hidden="true" />
          <span className="truncate font-semibold text-admin-ink">{paginaActual}</span>
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            href="/"
            target="_blank"
            rel="noreferrer"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-field px-2.5 text-label font-medium text-text-muted transition-colors duration-fast hover:bg-admin-raised/60 hover:text-admin-ink ${FILA_DENSA}`}
          >
            Ver sitio
            <ExternalLink size={14} className="shrink-0" />
          </Link>
          <CampanaAvisos avisos={avisos} fallo={fallo} denso />
        </div>
      </div>

      <header className="fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-2 border-b border-admin-line bg-admin-surface pl-2 pr-2 lg:hidden">
        <Link
          href="/admin"
          aria-label="Admin Suite: ir al resumen"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <Marca />
        </Link>
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-2xs text-text-muted">{contextoActual}</span>
          <span className="block truncate text-sm font-semibold text-admin-ink">{paginaActual}</span>
        </p>

        <div className="flex shrink-0 items-center gap-1">
          {areaActiva === 'negocio' && (
            <Link
              href="/admin/leads"
              aria-label="Buscar leads"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-text-muted transition-colors hover:bg-admin-raised/60 hover:text-admin-ink"
            >
              <Search size={20} />
            </Link>
          )}
          <CampanaAvisos avisos={avisos} fallo={fallo} />
          <button
            ref={mobileMenuButtonRef}
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            aria-label="Abrir menú de administración"
            aria-controls="admin-mobile-nav"
            aria-expanded={isMobileMenuOpen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-admin-ink transition-colors hover:bg-admin-raised/60"
          >
            <Menu size={22} />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => closeMobileMenu(true)}
              aria-hidden="true"
              className="fixed inset-0 z-[55] bg-admin-bg/80 lg:hidden"
            />
            <motion.div
              ref={mobileMenuRef}
              id="admin-mobile-nav"
              role="dialog"
              aria-modal="true"
              aria-label="Navegación de administración"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 340 }}
              className="fixed inset-y-0 right-0 z-[60] flex w-[min(88vw,21rem)] flex-col border-l border-admin-line bg-admin-surface shadow-e4 lg:hidden"
            >
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-admin-line pl-3 pr-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Marca />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold leading-none tracking-tight text-admin-ink">
                      Admin Suite
                    </p>
                    <p className="mt-1 truncate text-2xs leading-none text-text-muted">{roleLabel}</p>
                  </div>
                </div>
                <button
                  ref={mobileCloseButtonRef}
                  type="button"
                  onClick={() => closeMobileMenu(true)}
                  aria-label="Cerrar menú de administración"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-text-muted transition-colors hover:bg-admin-raised/60 hover:text-admin-ink"
                >
                  <X size={22} />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto p-3" aria-label="Navegación principal móvil">
                <AreaSwitch areaActiva={areaActiva} tactil />
                {areaActiva === 'negocio' && (
                  <div className="mb-4">
                    <BuscadorLeads />
                  </div>
                )}
                <NavGroups
                  itemsDelArea={itemsDelArea}
                  areaActiva={areaActiva}
                  mostrarEncabezadosDeGrupo={mostrarEncabezadosDeGrupo}
                  esRutaActiva={esRutaActiva}
                  onNavigate={() => closeMobileMenu()}
                  tactil
                  contadores={contadores}
                />
              </nav>

              <div className="space-y-1 border-t border-admin-line p-3">
                <div className="px-1 pb-2">
                  <UserCard userInitial={userInitial} userEmail={userEmail} roleLabel={roleLabel} />
                </div>
                <Link
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className={`flex items-center gap-2.5 rounded-field px-2.5 text-label font-medium text-text-muted transition-colors duration-fast hover:bg-admin-raised/60 hover:text-admin-ink ${FILA_TACTIL}`}
                >
                  <ExternalLink size={20} className="shrink-0" />
                  Ver sitio
                </Link>
                <button
                  onClick={handleLogout}
                  className={`flex w-full items-center gap-2.5 rounded-field px-2.5 text-label font-medium text-admin-danger transition-colors duration-fast hover:bg-admin-danger/10 ${FILA_TACTIL}`}
                >
                  <LogOut size={20} className="shrink-0" />
                  Cerrar sesión
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
