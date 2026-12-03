import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Newspaper,
  FolderTree,
  Users,
  Shield,
  CalendarClock,
  FileCheck2,
  History,
  Settings,
  Building2,
  Bell,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { PageTransition } from '../motion/MotionPrimitives';
import {
  buttonTapTransition,
  modalBackdropVariants,
  MOTION_EASINGS,
  MOTION_SPRINGS,
} from '../../lib/motion';

interface NavItem {
  label: string;
  mobileLabel: string;
  to: string;
  Icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const BREADCRUMB_MAP: Record<string, string> = {
  admin: 'Admin PIKP',
  media: 'Mitra Media',
  dashboard: 'Ringkasan',
  'media-partners': 'Media Partner',
  create: 'Tambah Baru',
  categories: 'Kategori Media',
  users: 'Akun Pengguna',
  roles: 'Peran & Hak Akses',
  'lpj-periods': 'Periode LPJ',
  'lpj-submissions': 'Verifikasi LPJ',
  'activity-logs': 'Riwayat Aktivitas',
  settings: 'Pengaturan',
  profile: 'Profil Media',
  submissions: 'Riwayat LPJ',
  notifications: 'Notifikasi',
};

export function DashboardLayout({ area }: { area: 'admin' | 'media' }) {
  const { user, unreadNotifications, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReduced = useReducedMotion();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sidebarOpen]);

  const adminNav: NavItem[] = [
    { label: 'Ringkasan', mobileLabel: 'Beranda', to: '/admin/dashboard', Icon: LayoutDashboard },
    { label: 'Media Partner', mobileLabel: 'Mitra', to: '/admin/media-partners', Icon: Newspaper },
    { label: 'Kategori Media', mobileLabel: 'Kategori', to: '/admin/categories', Icon: FolderTree },
    { label: 'Periode LPJ', mobileLabel: 'Periode', to: '/admin/lpj-periods', Icon: CalendarClock },
    { label: 'Verifikasi LPJ', mobileLabel: 'Verifikasi', to: '/admin/lpj-submissions', Icon: FileCheck2 },
    { label: 'Akun Pengguna', mobileLabel: 'Akun', to: '/admin/users', Icon: Users },
    { label: 'Peran & Akses', mobileLabel: 'Peran', to: '/admin/roles', Icon: Shield },
    { label: 'Riwayat Aktivitas', mobileLabel: 'Aktivitas', to: '/admin/activity-logs', Icon: History },
    { label: 'Pengaturan', mobileLabel: 'Setelan', to: '/admin/settings', Icon: Settings },
  ];

  const mediaNav: NavItem[] = [
    { label: 'Ringkasan', mobileLabel: 'Beranda', to: '/media/dashboard', Icon: LayoutDashboard },
    { label: 'Periode LPJ', mobileLabel: 'Periode', to: '/media/lpj-periods', Icon: CalendarClock },
    { label: 'Riwayat Pengiriman', mobileLabel: 'Riwayat', to: '/media/submissions', Icon: FileCheck2 },
    { label: 'Profil Media', mobileLabel: 'Profil', to: '/media/profile', Icon: Building2 },
    {
      label: 'Notifikasi',
      mobileLabel: 'Notif',
      to: '/media/notifications',
      Icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
  ];

  const navItems = area === 'admin' ? adminNav : mediaNav;

  const mobilePrimaryTabs: NavItem[] =
    area === 'admin'
      ? [adminNav[0], adminNav[1], adminNav[3], adminNav[4]]
      : [mediaNav[0], mediaNav[1], mediaNav[2], mediaNav[4]];

  const segments = location.pathname.split('/').filter(Boolean);
  const crumbs = segments.map((seg, i) => ({
    label: /^\d+$/.test(seg) ? `Detail #${seg}` : BREADCRUMB_MAP[seg] || seg,
    path: '/' + segments.slice(0, i + 1).join('/'),
    isLast: i === segments.length - 1,
  }));

  const handleSignOut = async () => {
    await signOut();
    showToast('Sesi berhasil diakhiri.', 'info');
    navigate('/login');
  };

  const renderSidebarContent = (instancePrefix: string) => (
    <div className="flex flex-col h-full bg-[#0B2545] text-white border-r border-white/10">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <Link to="/" className="min-w-0">
          <p className="font-display text-base font-extrabold tracking-[-0.02em] text-white truncate">
            Portal Media Palu
          </p>
          <p className="text-[11px] font-semibold text-[#F2B705] truncate">
            {area === 'admin' ? 'Diskominfosantik · PIKP' : 'Ruang Kerja Mitra Media'}
          </p>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Tutup sidebar"
          className="lg:hidden p-1.5 text-white/75 hover:text-white rounded"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Menu ruang kerja" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.Icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-[#0B2545]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId={`dashboard-sidebar-active-${instancePrefix}`}
                      transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRINGS.indicator}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="relative z-10 font-mono text-xs tabular-nums font-bold opacity-90">
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3">
        <Link
          to="/"
          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
        >
          <span>Lihat Portal Publik</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>

        <div className="px-3 py-2.5 bg-[#133C6D]/70 rounded-lg border border-white/12">
          <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
          <p className="text-[11px] text-white/70 truncate">
            {user?.role_name} · {user?.email}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-[11px] font-bold tracking-[0.12em] uppercase text-white border border-white/25 rounded-md hover:bg-white/10 active:scale-[0.985]"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#0F1E33] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent('desktop')}
      </aside>

      {/* Animated Mobile Sidebar Overlay (triggered from "Menu" tab in bottom nav) */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              key="mobile-sidebar-drawer"
              initial={prefersReduced ? { opacity: 0 } : { x: -280 }}
              animate={prefersReduced ? { opacity: 1 } : { x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { x: -280 }}
              transition={{ duration: 0.24, ease: MOTION_EASINGS.out }}
              className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl"
            >
              {renderSidebarContent('mobile')}
            </motion.div>
            <motion.button
              key="mobile-sidebar-backdrop"
              variants={modalBackdropVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              type="button"
              aria-label="Tutup menu samping"
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-[#0B2545]/55 backdrop-blur-[1px]"
            />
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs sm:text-sm text-[#5A6B82] truncate"
            >
              {crumbs.map((c, idx) => (
                <React.Fragment key={c.path}>
                  {idx > 0 && <span aria-hidden="true">/</span>}
                  {c.isLast ? (
                    <span className="font-semibold text-[#0F1E33] truncate">{c.label}</span>
                  ) : (
                    <Link to={c.path} className="hover:text-[#1D63B8] truncate">
                      {c.label}
                    </Link>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs text-[#5A6B82]">
            <span className="hidden sm:inline font-semibold text-[#0F1E33]">{user?.name}</span>
            <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">·</span>
            <span className="text-[#133C6D] font-semibold">{user?.role_name}</span>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:py-7 max-w-7xl w-full mx-auto">
          <PageTransition routeKey={location.pathname} variant="dashboard">
            <Outlet />
          </PageTransition>
        </main>
      </div>

      {/* Mobile Native Bottom Navigation Bar for Dashboard (< lg) */}
      <nav
        aria-label="Navigasi bawah ruang kerja"
        data-testid="dashboard-mobile-bottom-nav"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0B2545]/96 backdrop-blur-lg border-t border-white/12 shadow-[0_-10px_30px_rgba(7,24,46,0.28)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[64px] max-w-lg mx-auto px-1">
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.Icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-[0.03em] transition-colors ${
                    isActive ? 'text-[#F2B705]' : 'text-white/70 active:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <motion.span
                    whileTap={prefersReduced ? undefined : { scale: 0.9 }}
                    transition={buttonTapTransition}
                    className="relative flex flex-col items-center justify-center gap-1 w-full h-full"
                  >
                    {isActive && (
                      <motion.span
                        layoutId="dashboard-mobile-bottom-indicator"
                        transition={
                          prefersReduced ? { duration: 0.01 } : MOTION_SPRINGS.indicator
                        }
                        className="absolute top-0 w-8 h-[3px] rounded-b-full bg-[#F2B705]"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`relative flex items-center justify-center w-9 h-7 rounded-lg transition-colors ${
                        isActive ? 'bg-[#133C6D]' : 'bg-transparent'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                      {item.badge !== undefined && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#F2B705] text-[#0B2545] text-[9px] font-bold flex items-center justify-center tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </span>
                    <span className="leading-none truncate max-w-full px-0.5">
                      {item.mobileLabel}
                    </span>
                  </motion.span>
                )}
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Buka menu lainnya"
            className="relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-[0.03em] text-white/75 active:text-white"
          >
            <motion.span
              whileTap={prefersReduced ? undefined : { scale: 0.9 }}
              transition={buttonTapTransition}
              className="flex flex-col items-center justify-center gap-1 w-full h-full"
            >
              <span className="flex items-center justify-center w-9 h-7 rounded-lg">
                <Menu className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
              <span className="leading-none">Lainnya</span>
            </motion.span>
          </button>
        </div>
      </nav>
    </div>
  );
}
