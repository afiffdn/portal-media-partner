import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarCheck2,
  ChevronRight,
  Clock,
  FileCheck2,
  FileUp,
  FolderKanban,
  Globe,
  LayoutGrid,
  Mail,
  MapPin,
  Megaphone,
  Newspaper,
  Radio,
  ShieldCheck,
  Tv,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { apiRequest } from '../../services/api';
import type { CategoryRecord, MediaPartnerRecord, PublicStatistics } from '../../shared/types';
import { LoadingSkeleton } from '../../components/ui/Primitives';
import {
  AnimatedCounter,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from '../../components/motion/MotionPrimitives';
import {
  buttonTapTransition,
  heroContainerVariants,
  heroItemVariants,
  MOTION_EASINGS,
} from '../../lib/motion';

function getCategoryIcon(slug: string) {
  const s = slug.toLowerCase();
  if (s.includes('radio')) return Radio;
  if (s.includes('televisi') || s.includes('tv')) return Tv;
  if (s.includes('cetak')) return Newspaper;
  if (s.includes('biro') || s.includes('nasional')) return Building2;
  if (s === 'all') return LayoutGrid;
  return Globe;
}

/**
 * Minimalist Komdigi Civic Icon & Vector Architecture Illustration
 * Replaces heavy photographs with crisp geometric architecture, broadcast nodes, and subtle motion.
 */
function KomdigiCivicVectorArt({ prefersReduced }: { prefersReduced: boolean | null }) {
  return (
    <div
      aria-hidden="true"
      className="relative w-full h-full min-h-[250px] sm:min-h-[280px] flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#F4F8FD] via-[#E9F1FA] to-[#DCE8F6] px-6 py-8"
    >
      {/* Subtle Architectural Blueprint Grid */}
      <svg
        viewBox="0 0 440 300"
        fill="none"
        className="absolute inset-0 w-full h-full opacity-70"
      >
        <defs>
          <pattern id="civic-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#133C6D" strokeOpacity="0.08" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="440" height="300" fill="url(#civic-grid)" />
        {/* Soft Concentric Signal Arcs */}
        <circle cx="340" cy="60" r="95" stroke="#1D63B8" strokeOpacity="0.12" strokeWidth="1.2" />
        <circle cx="340" cy="60" r="145" stroke="#133C6D" strokeOpacity="0.08" strokeWidth="1.2" strokeDasharray="4 6" />
        {/* Minimalist Civic Hall Line Silhouette */}
        <path
          d="M52 252H388M86 252V148L220 96L354 148V252M128 252V164M174 252V164M266 252V164M312 252V164M112 148H328"
          stroke="#133C6D"
          strokeOpacity="0.16"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Layered Floating Minimalist Komdigi System Modules */}
      <div className="relative z-10 w-full max-w-[340px] space-y-3">
        <motion.div
          animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
          transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
          className="rounded-xl bg-white/95 backdrop-blur-sm border border-[#DCE4EF] p-4 shadow-[0_10px_28px_rgba(11,37,69,0.08)] flex items-center gap-3.5"
        >
          <span className="w-11 h-11 rounded-lg bg-[#0B2545] text-[#F2B705] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0B2545]">Verifikasi LPJ Terpadu</p>
            <p className="text-[11px] text-[#5A6B82] mt-0.5">
              Unggah berversi · Audit lintas tahun
            </p>
          </div>
        </motion.div>

        <div className="grid grid-cols-2 gap-3">
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, 4, 0] }}
            transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
            className="rounded-xl bg-white/95 backdrop-blur-sm border border-[#DCE4EF] p-3.5 shadow-[0_8px_22px_rgba(11,37,69,0.06)]"
          >
            <span className="w-8 h-8 rounded-md bg-[#EFF4FA] text-[#133C6D] flex items-center justify-center">
              <Newspaper className="w-4 h-4" />
            </span>
            <p className="mt-2.5 text-xs font-bold text-[#0F1E33]">Direktori Terbuka</p>
            <p className="text-[11px] text-[#5A6B82] mt-0.5">Mitra resmi aktif</p>
          </motion.div>

          <motion.div
            animate={prefersReduced ? undefined : { y: [0, -3, 0] }}
            transition={{ duration: 5.1, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
            className="rounded-xl bg-[#0B2545] text-white border border-white/10 p-3.5 shadow-[0_10px_24px_rgba(11,37,69,0.18)]"
          >
            <span className="w-8 h-8 rounded-md bg-[#133C6D] text-[#F2B705] flex items-center justify-center">
              <FileCheck2 className="w-4 h-4" />
            </span>
            <p className="mt-2.5 text-xs font-bold text-white">Arsip Digital</p>
            <p className="text-[11px] text-white/70 mt-0.5">Terstruktur &amp; aman</p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  const [stats, setStats] = useState<PublicStatistics | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [partners, setPartners] = useState<MediaPartnerRecord[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [filteringPartners, setFilteringPartners] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<PublicStatistics>('/public/statistics'),
      apiRequest<{ data: CategoryRecord[] }>('/public/categories'),
      apiRequest<{ data: MediaPartnerRecord[] }>('/public/media-partners?per_page=4'),
    ])
      .then(([statRes, catRes, mpRes]) => {
        if (!active) return;
        setStats(statRes);
        setCategories(catRes.data);
        setPartners(mpRes.data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat data portal.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCategorySelect = async (slug: string) => {
    setActiveCategory(slug);
    setFilteringPartners(true);
    try {
      const qs = new URLSearchParams({ per_page: '4' });
      if (slug !== 'all') qs.set('category', slug);
      const res = await apiRequest<{ data: MediaPartnerRecord[] }>(
        `/public/media-partners?${qs.toString()}`
      );
      setPartners(res.data);
    } catch {
      // keep previous partners on transient failure
    } finally {
      setFilteringPartners(false);
    }
  };

  const categoryTiles = [
    {
      slug: 'all',
      name: 'Semua Media',
      count: stats?.active_media_partners ?? 0,
    },
    ...categories.slice(0, 5).map((cat) => {
      const breakdown = stats?.categories_breakdown?.find((b) => b.slug === cat.slug);
      return {
        slug: cat.slug,
        name: cat.name,
        count: breakdown?.count ?? cat.active_media_count ?? 0,
      };
    }),
  ];

  const publicServices = [
    {
      title: 'Direktori Mitra',
      subtitle: 'Daftar media aktif',
      to: '/media-partners',
      Icon: Newspaper,
    },
    {
      title: 'Periode LPJ',
      subtitle: 'Alur & syarat',
      to: '/about',
      Icon: CalendarCheck2,
    },
    {
      title: 'Unggah LPJ',
      subtitle: 'Ruang kerja mitra',
      to: '/login',
      Icon: FileUp,
    },
  ] as const;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 space-y-5">
      {/* =====================================================================
          HERO PANEL — Minimalist Official Civic Banner (Vector + Icons, 0 Photos)
         ===================================================================== */}
      <section className="bg-white border border-[#DCE4EF] rounded-2xl overflow-hidden shadow-[0_6px_24px_rgba(11,37,69,0.04)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Copy Column */}
          <div className="lg:col-span-7 p-6 sm:p-9 lg:p-11 flex flex-col justify-center">
            <motion.div
              variants={heroContainerVariants}
              initial="hidden"
              animate="visible"
              className="max-w-xl"
            >
              <motion.p
                variants={heroItemVariants}
                className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#133C6D]"
              >
                Diskominfosantik Kota Palu · Bidang PIKP
              </motion.p>

              <motion.h1
                variants={heroItemVariants}
                className="mt-3 font-display text-[clamp(1.85rem,3.6vw,2.75rem)] font-extrabold leading-[1.14] tracking-[-0.028em] text-[#0B2545]"
              >
                Kemitraan Media yang{' '}
                <span className="text-[#1D63B8]">Transparan</span> &amp; Akuntabel
              </motion.h1>

              <motion.p
                variants={heroItemVariants}
                className="mt-3.5 text-sm sm:text-[15px] text-[#5A6B82] leading-relaxed max-w-lg"
              >
                Layanan resmi Pemerintah Kota Palu untuk akses direktori media partner aktif,
                penetapan periode pelaporan, dan verifikasi LPJ publikasi secara tertib lintas tahun
                anggaran.
              </motion.p>

              <motion.div
                variants={heroItemVariants}
                className="mt-6 flex flex-wrap items-center gap-3"
              >
                <motion.div
                  whileHover={prefersReduced ? undefined : { y: -1 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  transition={buttonTapTransition}
                >
                  <Link
                    to="/media-partners"
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-md bg-[#0B2545] text-white hover:bg-[#133C6D] text-xs font-bold tracking-[0.04em] transition-colors shadow-[0_6px_16px_rgba(11,37,69,0.18)] whitespace-nowrap"
                  >
                    <span>Akses Direktori</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </motion.div>

                <motion.div
                  whileHover={prefersReduced ? undefined : { y: -1 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  transition={buttonTapTransition}
                >
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 rounded-md bg-[#F2B705] text-[#0B2545] hover:bg-[#DFA600] text-xs font-bold tracking-[0.04em] transition-colors whitespace-nowrap"
                  >
                    <span>Masuk Ruang Kerja</span>
                  </Link>
                </motion.div>
              </motion.div>
            </motion.div>
          </div>

          {/* Right Minimalist Komdigi Architectural & Icon System Visual */}
          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#E6ECF3]">
            <KomdigiCivicVectorArt prefersReduced={prefersReduced} />
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {/* =====================================================================
          ROW 1 — LAYANAN UTAMA (3 ICON TILES) + PENGUMUMAN PERIODE AKTIF
          (Mirrors "Public Services" + "Latest Announcements & Notices")
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: 3 Minimalist Service Icon Tiles */}
        <ScrollReveal className="lg:col-span-6">
          <section className="h-full bg-white border border-[#DCE4EF] rounded-xl p-6 shadow-[0_4px_16px_rgba(11,37,69,0.03)]">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Layanan Publik Portal
              </h2>
              <span className="text-[11px] font-medium text-[#5A6B82]">Akses cepat</span>
            </div>

            <StaggerGroup className="grid grid-cols-3 gap-3">
              {publicServices.map((svc) => {
                const Icon = svc.Icon;
                return (
                  <StaggerItem key={svc.title}>
                    <motion.div
                      whileHover={prefersReduced ? undefined : { y: -2 }}
                      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                      transition={buttonTapTransition}
                      className="h-full"
                    >
                      <Link
                        to={svc.to}
                        className="group h-full flex flex-col items-center justify-center text-center p-4 rounded-lg bg-[#F6F9FD] hover:bg-[#EFF4FA] border border-[#E6ECF3] hover:border-[#1D63B8]/40 transition-colors"
                      >
                        <span className="w-11 h-11 rounded-lg bg-white border border-[#DCE4EF] text-[#133C6D] group-hover:bg-[#0B2545] group-hover:text-[#F2B705] group-hover:border-[#0B2545] flex items-center justify-center transition-colors shadow-[0_2px_6px_rgba(11,37,69,0.04)]">
                          <Icon className="w-5 h-5 stroke-[1.75]" aria-hidden="true" />
                        </span>
                        <span className="mt-3 text-xs sm:text-[13px] font-bold text-[#0F1E33] leading-snug">
                          {svc.title}
                        </span>
                        <span className="mt-0.5 text-[11px] text-[#5A6B82] hidden sm:block">
                          {svc.subtitle}
                        </span>
                      </Link>
                    </motion.div>
                  </StaggerItem>
                );
              })}
            </StaggerGroup>
          </section>
        </ScrollReveal>

        {/* Right: Live Operational Announcement & Active Period Notice */}
        <ScrollReveal delay={0.05} className="lg:col-span-6">
          <section className="h-full bg-white border border-[#DCE4EF] rounded-xl p-6 shadow-[0_4px_16px_rgba(11,37,69,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Pengumuman &amp; Informasi Periode
              </h2>
              <Link
                to="/login"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] whitespace-nowrap"
              >
                <span>Unggah LPJ</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <LoadingSkeleton rows={2} />
            ) : (
              <div className="flex items-start gap-4 p-4 rounded-lg bg-[#F6F9FD] border border-[#E6ECF3]">
                <span className="w-11 h-11 rounded-lg bg-[#0B2545] text-[#F2B705] flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0B2545]">
                    {stats?.open_lpj_periods
                      ? `${stats.open_lpj_periods} Periode Pelaporan LPJ Sedang Terbuka`
                      : 'Informasi Resmi Bidang PIKP Kota Palu'}
                  </p>
                  <p className="mt-1.5 text-xs sm:text-[13px] text-[#5A6B82] leading-relaxed">
                    {stats?.announcement ||
                      'Seluruh Mitra Media aktif dapat masuk ke ruang kerja untuk memantau periode LPJ dan mengunggah berkas pertanggungjawaban berversi.'}
                  </p>
                  <p className="mt-2.5 text-[11px] font-mono text-[#133C6D]">
                    {stats?.bidang_nama || 'Bidang Pengelolaan Informasi dan Komunikasi Publik (PIKP)'}
                  </p>
                </div>
              </div>
            )}
          </section>
        </ScrollReveal>
      </div>

      {/* =====================================================================
          ROW 2 — KATEGORI MEDIA (6 ICON TILES) + MITRA MEDIA AKTIF (ICON LIST)
          (Mirrors 3x2 Icon Grid + Structured 2-Column Programs List)
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: 3x2 Interactive Category Icon Grid */}
        <ScrollReveal className="lg:col-span-6">
          <section className="h-full bg-white border border-[#DCE4EF] rounded-xl p-6 shadow-[0_4px_16px_rgba(11,37,69,0.03)]">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Kategori Media Partner
              </h2>
              <Link
                to="/media-partners"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] whitespace-nowrap"
              >
                <span>Direktori Penuh</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <LoadingSkeleton rows={3} />
            ) : (
              <div
                role="group"
                aria-label="Filter kategori media partner"
                className="grid grid-cols-2 sm:grid-cols-3 gap-3"
              >
                {categoryTiles.map((tile) => {
                  const Icon = getCategoryIcon(tile.slug);
                  const isSelected = activeCategory === tile.slug;
                  return (
                    <motion.button
                      key={tile.slug}
                      type="button"
                      onClick={() => handleCategorySelect(tile.slug)}
                      whileHover={prefersReduced ? undefined : { y: -1.5 }}
                      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                      transition={buttonTapTransition}
                      className={`group flex flex-col items-center justify-center text-center p-4 rounded-lg border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0B2545] border-[#0B2545] text-white shadow-[0_8px_20px_rgba(11,37,69,0.16)]'
                          : 'bg-[#F6F9FD] border-[#E6ECF3] text-[#0F1E33] hover:bg-[#EFF4FA] hover:border-[#1D63B8]/40'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-[#133C6D] text-[#F2B705]'
                            : 'bg-white border border-[#DCE4EF] text-[#133C6D]'
                        }`}
                      >
                        <Icon className="w-5 h-5 stroke-[1.75]" aria-hidden="true" />
                      </span>
                      <span className="mt-2.5 text-xs font-bold leading-snug line-clamp-1">
                        {tile.name}
                      </span>
                      <span
                        className={`mt-0.5 text-[11px] font-mono tabular-nums ${
                          isSelected ? 'text-white/75' : 'text-[#5A6B82]'
                        }`}
                      >
                        {tile.count} mitra
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </section>
        </ScrollReveal>

        {/* Right: Clean Minimalist Media Partners Preview (Icon/Monogram-Led, Zero Photos) */}
        <ScrollReveal delay={0.05} className="lg:col-span-6">
          <section className="h-full bg-white border border-[#DCE4EF] rounded-xl p-6 shadow-[0_4px_16px_rgba(11,37,69,0.03)] flex flex-col">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-base font-bold text-[#0B2545]">
                  Mitra Media Terdaftar
                </h2>
                <p className="text-[11px] text-[#5A6B82] mt-0.5">
                  {activeCategory === 'all'
                    ? 'Menampilkan sebagian media aktif terverifikasi'
                    : `Filter aktif: ${
                        categories.find((c) => c.slug === activeCategory)?.name || activeCategory
                      }`}
                </p>
              </div>
              <Link
                to={
                  activeCategory === 'all'
                    ? '/media-partners'
                    : `/media-partners?category=${encodeURIComponent(activeCategory)}`
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] whitespace-nowrap"
              >
                <span>Lihat Semua</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex-1">
              {loading || filteringPartners ? (
                <LoadingSkeleton rows={4} />
              ) : partners.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center rounded-lg bg-[#F6F9FD] border border-[#E6ECF3] p-6 text-center">
                  <FolderKanban className="w-6 h-6 text-[#5A6B82]" aria-hidden="true" />
                  <p className="mt-2 text-xs text-[#5A6B82]">
                    Belum ada Media Partner aktif pada kategori ini.
                  </p>
                </div>
              ) : (
                <motion.div
                  key={activeCategory}
                  initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: MOTION_EASINGS.out }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  {partners.map((partner) => {
                    const primarySlug = partner.categories[0]?.slug || 'siber';
                    const CatIcon = getCategoryIcon(primarySlug);
                    return (
                      <Link
                        key={partner.id}
                        to={`/media-partners/${partner.slug}`}
                        className="group flex items-start gap-3 p-3.5 rounded-lg bg-[#F6F9FD] hover:bg-[#EFF4FA] border border-[#E6ECF3] hover:border-[#1D63B8]/40 transition-colors"
                      >
                        <span className="w-10 h-10 rounded-lg bg-white border border-[#DCE4EF] text-[#0B2545] group-hover:bg-[#0B2545] group-hover:text-[#F2B705] group-hover:border-[#0B2545] font-mono text-xs font-bold flex items-center justify-center shrink-0 transition-colors">
                          {partner.logo_monogram.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-xs sm:text-[13px] font-bold text-[#0F1E33] group-hover:text-[#1D63B8] transition-colors line-clamp-1">
                            {partner.name}
                          </h3>
                          <p className="mt-1 flex items-center gap-1 min-w-0 text-[11px] text-[#5A6B82]">
                            <CatIcon className="w-3 h-3 text-[#133C6D] shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {partner.categories.map((c) => c.name).join(' · ') || 'Media Partner'}
                            </span>
                          </p>
                          <p className="mt-1 text-[11px] text-[#5A6B82]/85 truncate">
                            {partner.email}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </motion.div>
              )}
            </div>
          </section>
        </ScrollReveal>
      </div>

      {/* =====================================================================
          ROW 3 — LAYANAN BANTUAN PIKP + STATISTIK PORTAL REAL-TIME
          (Mirrors "Citizen Support" + "Statistics" Bottom Panels)
         ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Support, Contact & LPJ Governance Overview */}
        <ScrollReveal className="lg:col-span-6">
          <section className="h-full bg-white border border-[#DCE4EF] rounded-xl p-6 shadow-[0_4px_16px_rgba(11,37,69,0.03)] flex flex-col justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Bantuan &amp; Tata Kelola PIKP
              </h2>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-[#E8EEF5]">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-lg bg-[#EFF4FA] text-[#133C6D] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F1E33]">Kontak Bidang PIKP</p>
                    <p className="mt-0.5 font-mono text-xs text-[#1D63B8] truncate">
                      pikp@palukota.go.id
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#5A6B82]">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Senin–Jumat, 08.00–16.00 WITA</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-lg bg-[#EFF4FA] text-[#133C6D] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F1E33]">Standar Verifikasi LPJ</p>
                    <p className="mt-0.5 text-[11px] text-[#5A6B82] leading-relaxed">
                      Periode · Unggah Berversi · Review Item · Arsip Audit
                    </p>
                    <Link
                      to="/about"
                      className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1D63B8] hover:text-[#0B2545]"
                    >
                      <span>Pelajari mekanisme</span>
                      <ChevronRight className="w-3 h-3" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 flex items-center justify-between gap-4 text-xs text-[#5A6B82]">
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 text-[#133C6D] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Jl. Balai Kota Timur No. 1, Mantikulore, Kota Palu
                </span>
              </div>
              <Link
                to="/about"
                className="text-xs font-semibold text-[#0B2545] hover:text-[#1D63B8] whitespace-nowrap shrink-0"
              >
                Info Instansi
              </Link>
            </div>
          </section>
        </ScrollReveal>

        {/* Right: Clean Tabular Statistics Panel */}
        <ScrollReveal delay={0.05} className="lg:col-span-6">
          <section className="h-full bg-white border border-[#DCE4EF] rounded-xl p-6 shadow-[0_4px_16px_rgba(11,37,69,0.03)] flex flex-col justify-between">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="font-display text-base font-bold text-[#0B2545]">
                Statistik Portal Real-Time
              </h2>
              <span className="w-8 h-1 rounded-full bg-[#F2B705]" aria-hidden="true" />
            </div>

            {loading ? (
              <LoadingSkeleton rows={2} />
            ) : (
              stats && (
                <dl className="grid grid-cols-2 gap-4">
                  {[
                    {
                      label: 'Media Partner Aktif',
                      value: stats.active_media_partners,
                      note: 'Terdaftar pada direktori',
                      Icon: Newspaper,
                    },
                    {
                      label: 'LPJ Terverifikasi',
                      value: stats.verified_submissions_total,
                      note: 'Disetujui Bidang PIKP',
                      Icon: FileCheck2,
                    },
                    {
                      label: 'Kategori Media',
                      value: stats.total_categories,
                      note: 'Siber, cetak, TV, radio, biro',
                      Icon: FolderKanban,
                    },
                    {
                      label: 'Periode LPJ Terbuka',
                      value: stats.open_lpj_periods,
                      note: 'Aktif menerima unggahan',
                      Icon: CalendarCheck2,
                    },
                  ].map((metric) => {
                    const Icon = metric.Icon;
                    return (
                      <div
                        key={metric.label}
                        className="p-3.5 rounded-lg bg-[#F6F9FD] border border-[#E6ECF3]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-[11px] font-semibold text-[#5A6B82]">
                            {metric.label}
                          </dt>
                          <Icon className="w-4 h-4 text-[#133C6D] shrink-0" aria-hidden="true" />
                        </div>
                        <dd className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#0B2545] tabular-nums leading-none">
                          <AnimatedCounter value={metric.value} />
                        </dd>
                        <p className="mt-1 text-[11px] text-[#5A6B82] line-clamp-1">{metric.note}</p>
                      </div>
                    );
                  })}
                </dl>
              )
            )}
          </section>
        </ScrollReveal>
      </div>
    </div>
  );
}
