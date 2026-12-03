import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  EmptyState,
  formatDateId,
  LoadingSkeleton,
  MediaMonogram,
  StatusBadge,
} from '../../components/ui/Primitives';
import type { MediaPartnerRecord } from '../../shared/types';

export function MediaDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [partner, setPartner] = useState<MediaPartnerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<{ data: MediaPartnerRecord }>(`/public/media-partners/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) setPartner(res.data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Media Partner tidak ditemukan.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
      <Link
        to="/media-partners"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Direktori Media</span>
      </Link>

      <div className="mt-7">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : error || !partner ? (
          <EmptyState
            title="Profil Media Tidak Tersedia"
            description={
              error ||
              'Data Media Partner yang diminta tidak ditemukan atau sudah tidak berstatus aktif pada direktori publik.'
            }
            action={
              <Link
                to="/media-partners"
                className="px-5 py-2.5 text-[11px] font-bold tracking-[0.14em] uppercase text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors"
              >
                Lihat Daftar Media Aktif
              </Link>
            }
          />
        ) : (
          <article className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden shadow-[0_10px_30px_rgba(11,37,69,0.055)]">
            <div className="p-6 sm:p-9 bg-[#F5F8FC] border-b border-[#DCE4EF] flex flex-col sm:flex-row sm:items-start justify-between gap-6">
              <div className="flex items-start gap-4">
                <MediaMonogram monogram={partner.logo_monogram} size="lg" />
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5A6B82]">
                    <span className="font-semibold text-[#133C6D]">
                      {partner.categories.map((c) => c.name).join(' · ')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <StatusBadge status="active" />
                  </div>
                  <h1 className="mt-2 font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-[#0F1E33]">
                    {partner.name}
                  </h1>
                  <p className="mt-1.5 text-xs font-mono text-[#5A6B82]">
                    Slug direktori: {partner.slug}
                  </p>
                </div>
              </div>

              <a
                href={partner.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[11px] font-bold tracking-[0.14em] uppercase text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Kunjungi Website</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="p-6 sm:p-9 space-y-8">
              <div>
                <h2 className="font-sans text-[11px] font-bold tracking-[0.16em] uppercase text-[#133C6D]">
                  Profil Redaksi &amp; Layanan
                </h2>
                <p className="mt-3 text-[15px] text-[#5A6B82] leading-relaxed max-w-prose">
                  {partner.description}
                </p>
              </div>

              <dl className="divide-y divide-[#E8EEF5] border-t border-b border-[#E8EEF5] text-sm">
                <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <dt className="font-medium text-[#5A6B82]">Website Resmi</dt>
                  <dd className="sm:col-span-2 text-[#0F1E33] break-all">
                    <a
                      href={partner.website_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-[#1D63B8] hover:text-[#0B2545] hover:underline"
                    >
                      {partner.website_url}
                    </a>
                  </dd>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <dt className="font-medium text-[#5A6B82]">Email Resmi</dt>
                  <dd className="sm:col-span-2 text-[#0F1E33]">{partner.email}</dd>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <dt className="font-medium text-[#5A6B82]">Nomor Telepon</dt>
                  <dd className="sm:col-span-2 text-[#0F1E33] font-mono tabular-nums">
                    {partner.phone}
                  </dd>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <dt className="font-medium text-[#5A6B82]">Alamat Redaksi</dt>
                  <dd className="sm:col-span-2 text-[#0F1E33]">{partner.address}</dd>
                </div>
                <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <dt className="font-medium text-[#5A6B82]">Pembaruan Data Terakhir</dt>
                  <dd className="sm:col-span-2 text-[#5A6B82] font-mono tabular-nums">
                    {formatDateId(partner.updated_at)}
                  </dd>
                </div>
              </dl>
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
