import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, Search } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { apiRequest } from '../../services/api';
import { MOTION_SPRINGS } from '../../lib/motion';
import {
  EmptyState,
  LoadingSkeleton,
  MediaMonogram,
  PageHeader,
  Pagination,
} from '../../components/ui/Primitives';
import type { CategoryRecord, MediaPartnerRecord } from '../../shared/types';

export function MediaDirectoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [partners, setPartners] = useState<MediaPartnerRecord[]>([]);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [selectedCategory, setSelectedCategory] = useState(
    () => searchParams.get('category') || 'all'
  );
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const paramSearch = searchParams.get('search') ?? '';
    const paramCategory = searchParams.get('category') || 'all';
    setSearch((prev) => (prev !== paramSearch ? paramSearch : prev));
    setSelectedCategory((prev) => (prev !== paramCategory ? paramCategory : prev));
  }, [searchParams]);

  useEffect(() => {
    apiRequest<{ data: CategoryRecord[] }>('/public/categories')
      .then((res) => setCategories(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({
      page: String(page),
      per_page: '10',
    });
    if (search.trim()) params.set('search', search.trim());
    if (selectedCategory !== 'all') params.set('category', selectedCategory);

    apiRequest<{
      data: MediaPartnerRecord[];
      meta: { page: number; total_pages: number; total: number };
    }>(`/public/media-partners?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setPartners(res.data);
        setTotalPages(res.meta.total_pages);
        setTotalItems(res.meta.total);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat direktori media.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, selectedCategory, page]);

  const syncUrlParams = (nextSearch: string, nextCategory: string) => {
    const next = new URLSearchParams();
    if (nextSearch.trim()) next.set('search', nextSearch.trim());
    if (nextCategory !== 'all') next.set('category', nextCategory);
    setSearchParams(next, { replace: true });
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
    syncUrlParams(value, selectedCategory);
  };

  const handleCategoryChange = (slug: string) => {
    setSelectedCategory(slug);
    setPage(1);
    syncUrlParams(search, slug);
  };

  const handleReset = () => {
    setSearch('');
    setSelectedCategory('all');
    setPage(1);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
      <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#133C6D] mb-2.5">
        Direktori Resmi Kota Palu
      </p>

      <PageHeader
        title="Direktori Media Partner Aktif"
        description="Daftar resmi media massa yang menjalin kemitraan aktif bersama Pemerintah Kota Palu melalui Diskominfosantik Bidang PIKP."
      />

      {/* Filter Bar */}
      <div className="mt-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:max-w-sm">
          <label htmlFor="public-media-search" className="sr-only">
            Cari nama media, deskripsi, atau alamat
          </label>
          <Search
            className="w-4 h-4 text-[#5A6B82] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="public-media-search"
            type="search"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Cari nama media atau wilayah..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white text-[#0F1E33] placeholder:text-[#7A8BA0] border border-[#DCE4EF] rounded-md shadow-[0_2px_10px_rgba(11,37,69,0.03)] focus:outline-none focus:border-[#1D63B8]"
          />
        </div>

        {/* Interactive Category Filter Tabs */}
        <div
          role="group"
          aria-label="Filter kategori media"
          className="flex items-center gap-1 p-1 bg-[#EFF4FA] border border-[#DCE4EF] rounded-lg overflow-x-auto"
        >
          {[
            { slug: 'all', name: 'Semua Kategori' },
            ...categories.map((c) => ({ slug: c.slug, name: c.name })),
          ].map((tab) => {
            const active = selectedCategory === tab.slug;
            return (
              <button
                key={tab.slug}
                type="button"
                onClick={() => handleCategoryChange(tab.slug)}
                className={`relative px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'text-white' : 'text-[#4B5E75] hover:text-[#0B2545]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="public-category-tab"
                    transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRINGS.indicator}
                    className="absolute inset-0 bg-[#0B2545] rounded-md"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-5 text-xs text-[#5A6B82] font-mono tabular-nums">
        Menampilkan {partners.length} dari {totalItems} Media Partner aktif
      </p>

      <div className="mt-4">
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
            {error}
          </div>
        ) : partners.length === 0 ? (
          <EmptyState
            title="Media Partner tidak ditemukan"
            description="Tidak ada Media Partner aktif yang sesuai dengan kata kunci atau kategori yang dipilih."
            action={
              <button
                type="button"
                onClick={handleReset}
                className="px-5 py-2.5 text-[11px] font-bold tracking-[0.14em] uppercase text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors"
              >
                Reset Pencarian
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_8px_28px_rgba(11,37,69,0.045)]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.12em] uppercase text-[#0B2545]">
                  <th className="py-3.5 px-5">Nama Media</th>
                  <th className="py-3.5 px-5">Kategori</th>
                  <th className="py-3.5 px-5">Kontak Resmi</th>
                  <th className="py-3.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEF5] text-sm">
                {partners.map((mp) => (
                  <tr key={mp.id} className="hover:bg-[#F6F9FD] transition-colors">
                    <td className="py-4 px-5">
                      <div className="flex items-start gap-3.5">
                        <MediaMonogram monogram={mp.logo_monogram} size="sm" />
                        <div className="min-w-0">
                          <Link
                            to={`/media-partners/${mp.slug}`}
                            className="font-display font-bold text-[15px] text-[#0F1E33] hover:text-[#1D63B8] transition-colors"
                          >
                            {mp.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#5A6B82] line-clamp-1 max-w-md">
                            {mp.address}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-5 text-xs font-medium text-[#1E334E]">
                      {mp.categories.map((c) => c.name).join(' · ') || '—'}
                    </td>
                    <td className="py-4 px-5 text-xs text-[#1E334E]">
                      <p>{mp.email}</p>
                      <p className="mt-0.5 font-mono tabular-nums text-[#5A6B82]">{mp.phone}</p>
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex items-center gap-4">
                        <a
                          href={mp.website_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5A6B82] hover:text-[#0B2545] whitespace-nowrap"
                        >
                          <span>Website</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                        <Link
                          to={`/media-partners/${mp.slug}`}
                          className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] underline underline-offset-4 whitespace-nowrap"
                        >
                          Lihat Detail
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
      </div>
    </div>
  );
}
