import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowUp,
  Globe,
  Home,
  Info,
  LayoutDashboard,
  LogIn,
  Mail,
  Newspaper,
  ShieldCheck,
  X,
} from 'lucide-react';
import { motion, useReducedMotion, useScroll } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { PageTransition } from '../motion/MotionPrimitives';
import {
  buttonTapTransition,
  MOTION_EASINGS,
  MOTION_SPRINGS,
} from '../../lib/motion';

const NAV_LINKS = [
  { to: '/', label: 'Beranda', mobileLabel: 'Beranda', end: true, Icon: Home },
  {
    to: '/media-partners',
    label: 'Direktori Media',
    mobileLabel: 'Direktori',
    end: false,
    Icon: Newspaper,
  },
  {
    to: '/about',
    label: 'Tentang Program',
    mobileLabel: 'Tentang',
    end: false,
    Icon: Info,
  },
] as const;

const SCROLL_COLLAPSE_Y = 120;
const SCROLL_RESET_Y = 72;
const RECOLLAPSE_SCROLL_DELTA = 140;

function KomdigiEmblemMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="8"
        fill="#133C6D"
        stroke="#38BDF8"
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />
      <path d="M11 24.5V11.5L19.5 18L11 24.5Z" fill="#F2B705" />
      <path
        d="M20.5 13.5C22.9 14.9 24.4 16.3 24.4 18C24.4 19.7 22.9 21.1 20.5 22.5"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M23.8 10.6C26.9 12.6 28.5 15.1 28.5 18C28.5 20.9 26.9 23.4 23.8 25.4"
        stroke="#38BDF8"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PublicLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const prefersReduced = useReducedMotion();
  const [scrolledPast, setScrolledPast] = useState(false);
  const [manualExpanded, setManualExpanded] = useState(false);
  const expandedAtScrollY = useRef<number | null>(null);
  const headerContainerRef = useRef<HTMLDivElement>(null);
  const circleBtnRef = useRef<HTMLButtonElement>(null);

  const isCollapsed = scrolledPast && !manualExpanded;

  const { scrollY } = useScroll();
  useEffect(() => {
    const handleScroll = (latest: number) => {
      if (latest > SCROLL_COLLAPSE_Y) {
        setScrolledPast(true);
        if (
          expandedAtScrollY.current !== null &&
          Math.abs(latest - expandedAtScrollY.current) > RECOLLAPSE_SCROLL_DELTA
        ) {
          expandedAtScrollY.current = null;
          setManualExpanded(false);
        }
      } else if (latest <= SCROLL_RESET_Y) {
        setScrolledPast(false);
        setManualExpanded(false);
        expandedAtScrollY.current = null;
      }
    };

    handleScroll(scrollY.get());
    return scrollY.on('change', handleScroll);
  }, [scrollY]);

  useEffect(() => {
    setManualExpanded(false);
    expandedAtScrollY.current = null;
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!manualExpanded) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && manualExpanded && scrolledPast) {
        setManualExpanded(false);
        expandedAtScrollY.current = null;
        requestAnimationFrame(() => circleBtnRef.current?.focus());
      }
    };

    const onPointerDown = (e: MouseEvent) => {
      if (!manualExpanded || !scrolledPast) return;
      if (
        headerContainerRef.current &&
        !headerContainerRef.current.contains(e.target as Node)
      ) {
        setManualExpanded(false);
        expandedAtScrollY.current = null;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [manualExpanded, scrolledPast]);

  const handleExpandFromCircle = () => {
    expandedAtScrollY.current = window.scrollY;
    setManualExpanded(true);
  };

  const handleCollapseToCircle = () => {
    expandedAtScrollY.current = null;
    setManualExpanded(false);
  };

  const dashboardHref =
    user?.role_code === 'media_partner' ? '/media/dashboard' : '/admin/dashboard';

  const scrollToTop = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const morphTransition = prefersReduced
    ? { duration: 0.01 }
    : {
        layout: {
          type: 'spring' as const,
          stiffness: 310,
          damping: 30,
          mass: 0.85,
        },
        borderRadius: {
          duration: 0.34,
          ease: MOTION_EASINGS.inOut,
        },
      };

  const mobilePortalHref = user ? dashboardHref : '/login';
  const MobilePortalIcon = user ? LayoutDashboard : LogIn;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F1F5FA] text-[#0F1E33]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-md focus:bg-[#0B2545] focus:text-white focus:text-xs focus:font-bold focus:tracking-wider focus:uppercase"
      >
        Lompat ke konten utama
      </a>

      {/* =====================================================================
          MOBILE COMPACT TOP BRAND BAR (< md) — Native App Header
         ===================================================================== */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 bg-[#0B2545]/98 backdrop-blur-md border-b border-white/10 shadow-[0_6px_20px_rgba(7,24,46,0.18)]">
        <div className="h-[54px] px-4 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 font-display text-[15px] font-bold tracking-[-0.02em] text-white whitespace-nowrap"
          >
            <KomdigiEmblemMark className="w-6 h-6" />
            <span>Portal Media Palu</span>
          </Link>
          <span className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#F2B705]">
            Diskominfosantik
          </span>
        </div>
      </div>

      {/* =====================================================================
          DESKTOP KOMDIGI NAVBAR (md+) — Morphs to Left Circle on Scroll
         ===================================================================== */}
      <header className="hidden md:block fixed top-4 inset-x-0 z-30 px-6 lg:px-8 pointer-events-none">
        <div
          ref={headerContainerRef}
          className={`w-full flex flex-col ${isCollapsed ? 'items-start' : 'items-center'}`}
        >
          <motion.div
            layout
            data-testid="public-navbar"
            data-collapsed={isCollapsed ? 'true' : 'false'}
            animate={{
              borderRadius: isCollapsed ? 9999 : 12,
            }}
            transition={morphTransition}
            style={{ borderRadius: isCollapsed ? 9999 : 12 }}
            className={`pointer-events-auto overflow-hidden flex items-center ${
              isCollapsed
                ? 'w-[54px] h-[54px] justify-center bg-[#0B2545]/96 backdrop-blur-md border-2 border-[#F2B705]/75 hover:border-[#F2B705] shadow-[0_14px_34px_rgba(7,24,46,0.40)]'
                : 'w-full max-w-6xl h-[62px] px-6 justify-between gap-6 bg-[#0B2545] border border-white/10 shadow-[0_10px_30px_rgba(11,37,69,0.22)]'
            }`}
          >
            {isCollapsed ? (
              <motion.button
                key="navbar-collapsed-trigger"
                ref={circleBtnRef}
                type="button"
                data-testid="navbar-circle-trigger"
                onClick={handleExpandFromCircle}
                whileHover={prefersReduced ? undefined : { scale: 1.07 }}
                whileTap={prefersReduced ? undefined : { scale: 0.93 }}
                transition={buttonTapTransition}
                aria-label="Buka menu navigasi Portal Media Palu"
                title="Klik untuk menampilkan menu navigasi"
                className="w-full h-full flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B705] rounded-full"
              >
                <motion.span layout="position" transition={morphTransition}>
                  <KomdigiEmblemMark className="w-7 h-7" />
                </motion.span>
              </motion.button>
            ) : (
              <>
                <Link
                  to="/"
                  className="inline-flex items-center gap-2.5 font-display text-[17px] font-bold tracking-[-0.02em] text-white whitespace-nowrap shrink-0 rounded-md px-1 -mx-1"
                >
                  <motion.span layout="position" transition={morphTransition}>
                    <KomdigiEmblemMark className="w-7 h-7" />
                  </motion.span>
                  <motion.span
                    initial={prefersReduced ? false : { opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: scrolledPast ? 0.08 : 0,
                      ease: MOTION_EASINGS.out,
                    }}
                  >
                    Portal Media Palu
                  </motion.span>
                </Link>

                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.24,
                    delay: scrolledPast ? 0.1 : 0,
                    ease: MOTION_EASINGS.out,
                  }}
                  className="flex items-center gap-6 lg:gap-7 shrink-0"
                >
                  <nav
                    aria-label="Navigasi utama"
                    className="flex items-center gap-7 lg:gap-8 h-full"
                  >
                    {NAV_LINKS.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          `relative py-2 inline-flex items-center text-xs font-semibold tracking-[0.04em] whitespace-nowrap shrink-0 transition-colors ${
                            isActive
                              ? 'text-[#F2B705]'
                              : 'text-white/85 hover:text-white'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span>{item.label}</span>
                            {isActive && (
                              <motion.span
                                layoutId="public-nav-indicator"
                                transition={
                                  prefersReduced
                                    ? { duration: 0.01 }
                                    : MOTION_SPRINGS.indicator
                                }
                                className="absolute -bottom-0.5 inset-x-0 h-[2px] rounded-full bg-[#F2B705]"
                                aria-hidden="true"
                              />
                            )}
                          </>
                        )}
                      </NavLink>
                    ))}
                  </nav>

                  <div className="flex items-center gap-2 shrink-0">
                    <motion.div
                      whileHover={prefersReduced ? undefined : { y: -1 }}
                      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                      transition={buttonTapTransition}
                    >
                      <Link
                        to={user ? dashboardHref : '/login'}
                        className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-md bg-[#F2B705] text-[#0B2545] hover:bg-[#DFA600] text-xs font-bold tracking-[0.04em] shadow-[0_4px_14px_rgba(242,183,5,0.22)] whitespace-nowrap shrink-0 transition-colors"
                      >
                        {user ? 'Dashboard' : 'Masuk Portal'}
                      </Link>
                    </motion.div>

                    {scrolledPast && manualExpanded && (
                      <button
                        type="button"
                        onClick={handleCollapseToCircle}
                        aria-label="Kecilkan bilah navigasi"
                        title="Kecilkan ke ikon lingkaran"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-white/10 border border-white/15 text-white/85 hover:text-white hover:bg-white/18 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </motion.div>
              </>
            )}
          </motion.div>
        </div>
      </header>

      {/* Main Content — consistent top clearance below fixed header across all public routes */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 focus:outline-none pt-[72px] md:pt-[94px]"
      >
        <PageTransition routeKey={location.pathname} variant="public">
          <Outlet />
        </PageTransition>
      </main>

      {/* =====================================================================
          MINIMALIST DEEP KOMDIGI NAVY FOOTER (Matches Reference Bottom Band)
         ===================================================================== */}
      <footer className="bg-[#0B2545] text-white border-t border-white/10 mt-12 pb-20 md:pb-0">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start pb-8 border-b border-white/12">
            <div className="md:col-span-5">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <KomdigiEmblemMark className="w-8 h-8" />
                <div>
                  <span className="block font-display text-base font-bold tracking-[-0.02em] text-white">
                    Portal Media Partner Kota Palu
                  </span>
                  <span className="block text-[11px] font-medium text-[#F2B705]">
                    Diskominfosantik · Bidang PIKP
                  </span>
                </div>
              </Link>
              <p className="mt-3 text-xs leading-relaxed text-white/70 max-w-md">
                Jl. Balai Kota Timur No. 1, Kel. Tanamodindi, Kec. Mantikulore, Kota Palu,
                Sulawesi Tengah 94111
              </p>
            </div>

            <div className="md:col-span-4">
              <h2 className="text-[11px] font-bold tracking-[0.14em] uppercase text-white/60 mb-3">
                Tautan Resmi Portal
              </h2>
              <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs text-white/80">
                <li>
                  <Link to="/" className="hover:text-[#F2B705] transition-colors">
                    Beranda Portal
                  </Link>
                </li>
                <li>
                  <Link to="/media-partners" className="hover:text-[#F2B705] transition-colors">
                    Direktori Media
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-[#F2B705] transition-colors">
                    Tentang Program
                  </Link>
                </li>
                <li>
                  <Link
                    to={user ? dashboardHref : '/login'}
                    className="hover:text-[#F2B705] transition-colors"
                  >
                    {user ? 'Ruang Kerja' : 'Masuk Portal'}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 md:text-right space-y-3">
              <div className="inline-flex items-center gap-2 text-xs text-white/85">
                <Mail className="w-4 h-4 text-[#F2B705]" aria-hidden="true" />
                <span className="font-mono">pikp@palukota.go.id</span>
              </div>
              <div className="flex md:justify-end items-center gap-2.5 text-white/75">
                <Link
                  to="/media-partners"
                  aria-label="Direktori Media Partner"
                  className="w-8 h-8 rounded-md bg-white/8 border border-white/12 inline-flex items-center justify-center hover:bg-white/15 hover:text-[#F2B705] transition-colors"
                >
                  <Globe className="w-4 h-4" />
                </Link>
                <Link
                  to="/about"
                  aria-label="Tata Kelola & Verifikasi PIKP"
                  className="w-8 h-8 rounded-md bg-white/8 border border-white/12 inline-flex items-center justify-center hover:bg-white/15 hover:text-[#F2B705] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-white/65">
            <span>
              © {new Date().getFullYear()} Pemerintah Kota Palu — Dinas Komunikasi, Informatika,
              Persandian dan Statistik
            </span>
            <a
              href="#top"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1.5 font-semibold text-white/90 hover:text-[#F2B705] transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <span>Kembali ke atas</span>
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          MOBILE NATIVE BOTTOM NAVIGATION BAR (< md)
         ===================================================================== */}
      <nav
        aria-label="Navigasi bawah mobile"
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0B2545]/98 backdrop-blur-lg border-t border-white/12 shadow-[0_-10px_30px_rgba(7,24,46,0.28)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-[64px] max-w-md mx-auto px-1">
          {NAV_LINKS.map((item) => {
            const Icon = item.Icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-[0.04em] transition-colors ${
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
                        layoutId="mobile-bottom-nav-indicator"
                        transition={
                          prefersReduced ? { duration: 0.01 } : MOTION_SPRINGS.indicator
                        }
                        className="absolute top-0 w-9 h-[3px] rounded-b-full bg-[#F2B705]"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`flex items-center justify-center w-9 h-7 rounded-lg transition-colors ${
                        isActive ? 'bg-[#133C6D]' : 'bg-transparent'
                      }`}
                    >
                      <Icon className="w-[19px] h-[19px]" aria-hidden="true" />
                    </span>
                    <span className="leading-none">{item.mobileLabel}</span>
                  </motion.span>
                )}
              </NavLink>
            );
          })}

          <NavLink
            to={mobilePortalHref}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-[0.04em] transition-colors ${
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
                    layoutId="mobile-bottom-nav-indicator"
                    transition={
                      prefersReduced ? { duration: 0.01 } : MOTION_SPRINGS.indicator
                    }
                    className="absolute top-0 w-9 h-[3px] rounded-b-full bg-[#F2B705]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`flex items-center justify-center w-9 h-7 rounded-lg transition-colors ${
                    isActive ? 'bg-[#133C6D]' : 'bg-[#F2B705]/15 text-[#F2B705]'
                  }`}
                >
                  <MobilePortalIcon className="w-[19px] h-[19px]" aria-hidden="true" />
                </span>
                <span className="leading-none">{user ? 'Dashboard' : 'Masuk'}</span>
              </motion.span>
            )}
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
