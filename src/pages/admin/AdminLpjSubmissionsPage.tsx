import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Search } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { apiRequest, downloadPrivateFile } from '../../services/api';
import { MOTION_SPRINGS } from '../../lib/motion';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  EmptyState,
  formatBytes,
  formatDateTimeId,
  LoadingSkeleton,
  Modal,
  PageHeader,
  StatusBadge,
  Timeline,
} from '../../components/ui/Primitives';
import type {
  LpjSubmissionDetail,
  LpjSubmissionSummary,
  ReviewDecision,
} from '../../shared/types';

export function AdminLpjSubmissionListPage() {
  const [submissions, setSubmissions] = useState<LpjSubmissionSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());
    apiRequest<{ data: LpjSubmissionSummary[] }>(`/admin/lpj-submissions?${params.toString()}`)
      .then((res) => setSubmissions(res.data))
      .finally(() => setLoading(false));
  }, [statusFilter, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verifikasi Pengiriman LPJ"
        description="Periksa kelengkapan dokumen per item persyaratan, catatan versi unggahan, dan tetapkan status verifikasi."
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:max-w-sm">
          <label htmlFor="sub-search" className="sr-only">
            Cari nama media atau periode
          </label>
          <Search
            className="w-4 h-4 text-[#5A6B82] absolute left-4 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="sub-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari Media Partner atau periode..."
            className="w-full pl-11 pr-4 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F1E33] placeholder:text-[#5A6B82]/65 focus:outline-none focus:border-[#0B2545]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFF4FA] border border-[#DCE4EF] rounded-md overflow-x-auto">
          {(
            [
              ['all', 'Semua'],
              ['submitted', 'Terkirim'],
              ['under_review', 'Ditinjau'],
              ['revision_required', 'Perlu Revisi'],
              ['approved', 'Disetujui'],
              ['rejected', 'Ditolak'],
            ] as const
          ).map(([val, label]) => {
            const active = statusFilter === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                  active ? 'text-white' : 'text-[#5A6B82] hover:text-[#0F1E33]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-submission-filter-tab"
                    transition={prefersReduced ? { duration: 0.01 } : MOTION_SPRINGS.indicator}
                    className="absolute inset-0 bg-[#0B2545] rounded-md"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : submissions.length === 0 ? (
        <EmptyState
          title="Tidak ada pengiriman LPJ"
          description="Belum ada pengiriman LPJ yang cocok dengan filter status atau pencarian saat ini."
        />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Media Partner</th>
                <th className="py-3.5 px-4">Periode LPJ</th>
                <th className="py-3.5 px-4">Status LPJ</th>
                <th className="py-3.5 px-4 text-right">Item Wajib Disetujui</th>
                <th className="py-3.5 px-4">Waktu Kirim</th>
                <th className="py-3.5 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {submissions.map((s) => (
                <tr key={s.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5 font-semibold text-[#0F1E33]">
                    {s.media_partner_name}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#5A6B82]">{s.period_name}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F1E33]/80">
                    {s.required_approved} / {s.required_total}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#5A6B82]">
                    {formatDateTimeId(s.submitted_at)}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <Link
                      to={`/admin/lpj-submissions/${s.id}`}
                      className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                    >
                      Verifikasi
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminLpjSubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [detail, setDetail] = useState<LpjSubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [reviewModal, setReviewModal] = useState<{
    itemId: number | null;
    title: string;
    decision: ReviewDecision;
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canApproveFinal = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<{ data: LpjSubmissionDetail }>(`/admin/lpj-submissions/${id}`)
      .then((res) => setDetail(res.data))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownload = async (fileId: number, filename: string) => {
    try {
      await downloadPrivateFile(fileId, filename);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh file privat.', 'error');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !reviewModal) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: LpjSubmissionDetail; message: string }>(
        `/admin/lpj-submissions/${id}/review`,
        {
          method: 'POST',
          body: {
            item_id: reviewModal.itemId,
            decision: reviewModal.decision,
            notes: reviewNotes,
          },
        }
      );
      setDetail(res.data);
      setReviewModal(null);
      setReviewNotes('');
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan keputusan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (!detail) {
    return (
      <EmptyState title="LPJ tidak ditemukan" description="Data submission LPJ tidak tersedia." />
    );
  }

  return (
    <div className="space-y-8">
      <Link
        to="/admin/lpj-submissions"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Daftar Verifikasi LPJ</span>
      </Link>

      <PageHeader
        title={`${detail.media_partner_name} — ${detail.period_name}`}
        description={`Status LPJ: ${detail.status} · Item wajib disetujui: ${detail.required_approved}/${detail.required_total} · Dikirim: ${formatDateTimeId(detail.submitted_at)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReviewModal({
                  itemId: null,
                  title: 'Minta Revisi LPJ',
                  decision: 'revision_required',
                });
                setReviewNotes('');
              }}
              className="px-4 py-2 text-xs font-semibold text-amber-900 border border-amber-300 bg-white rounded-md hover:bg-amber-50 whitespace-nowrap"
            >
              Minta Revisi
            </button>
            {canApproveFinal && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setReviewModal({
                      itemId: null,
                      title: 'Setujui Seluruh LPJ',
                      decision: 'approved',
                    });
                    setReviewNotes(
                      'Seluruh dokumen persyaratan wajib telah sesuai dan disetujui.'
                    );
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] whitespace-nowrap"
                >
                  Setujui LPJ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReviewModal({
                      itemId: null,
                      title: 'Tolak LPJ',
                      decision: 'rejected',
                    });
                    setReviewNotes('');
                  }}
                  className="px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 bg-white rounded-md hover:bg-red-50 whitespace-nowrap"
                >
                  Tolak
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Requirement Items & Document Versions */}
      <section className="space-y-4">
        <h2 className="font-display font-bold text-base text-[#0F1E33]">
          Daftar Item Persyaratan &amp; Riwayat Versi Dokumen
        </h2>
        <div className="space-y-4">
          {detail.items.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-sm font-bold text-[#0F1E33]">{item.requirement_name}</h3>
                    <span className="text-xs text-[#5A6B82]">
                      ({item.is_required ? 'Wajib' : 'Opsional'})
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 text-xs text-[#5A6B82]">{item.requirement_description}</p>
                  {item.reviewer_notes && (
                    <p className="mt-2.5 text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                      <strong>Catatan Verifikator:</strong> {item.reviewer_notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewModal({
                        itemId: item.id,
                        title: `Minta Revisi: ${item.requirement_name}`,
                        decision: 'revision_required',
                      });
                      setReviewNotes('');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-amber-900 border border-amber-300 rounded-md hover:bg-amber-50 whitespace-nowrap"
                  >
                    Revisi Item
                  </button>
                  {canApproveFinal && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewModal({
                          itemId: item.id,
                          title: `Setujui Item: ${item.requirement_name}`,
                          decision: 'approved',
                        });
                        setReviewNotes('Dokumen telah diperiksa dan dinyatakan lengkap.');
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold text-[#0B2545] border border-[#0B2545]/30 bg-[#EFF4FA] rounded-md hover:bg-[#0B2545] hover:text-white transition-colors whitespace-nowrap"
                    >
                      Setujui Item
                    </button>
                  )}
                </div>
              </div>

              {item.versions.length === 0 ? (
                <p className="text-xs text-[#5A6B82] italic">
                  Belum ada file diunggah oleh Media Partner untuk persyaratan ini.
                </p>
              ) : (
                <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl overflow-hidden">
                  {item.versions.map((ver) => (
                    <div key={ver.id} className="p-4 space-y-2.5 bg-[#F6F9FD]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6B82]">
                        <span className="font-mono font-semibold text-[#0B2545]">
                          Versi v{ver.version_number}
                        </span>
                        <span className="font-mono tabular-nums">
                          {ver.uploaded_by_name} · {formatDateTimeId(ver.created_at)}
                        </span>
                      </div>
                      {ver.upload_notes && (
                        <p className="text-xs text-[#5A6B82]">
                          Catatan unggahan: {ver.upload_notes}
                        </p>
                      )}
                      <ul className="space-y-1.5">
                        {ver.files.map((f) => (
                          <li
                            key={f.id}
                            className="flex items-center justify-between gap-3 bg-white border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0F1E33] truncate">
                                {f.original_filename}
                              </p>
                              <p className="text-[11px] font-mono text-[#5A6B82]">
                                {f.file_extension.toUpperCase()} · {formatBytes(f.file_size_bytes)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownload(f.id, f.original_filename)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B2545] border border-[#DCE4EF] bg-[#EFF4FA] rounded-md hover:bg-[#0B2545] hover:text-white transition-colors whitespace-nowrap shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Unduh Privat</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Review Timeline */}
      <section className="space-y-3.5">
        <h2 className="font-display font-bold text-base text-[#0F1E33]">
          Riwayat Pemeriksaan &amp; Review
        </h2>
        <Timeline
          entries={detail.reviews.map((r) => ({
            id: r.id,
            title: r.requirement_name ? `Item: ${r.requirement_name}` : 'Keputusan Pengiriman LPJ',
            subtitle: `${r.reviewer_name} (${r.reviewer_role})`,
            timestamp: r.created_at,
            status: r.decision,
            notes: r.notes,
          }))}
        />
      </section>

      <Modal
        open={Boolean(reviewModal)}
        onClose={() => setReviewModal(null)}
        title={reviewModal?.title || 'Catat Verifikasi'}
      >
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <div>
            <label htmlFor="rev-notes" className="block text-xs font-semibold text-[#0F1E33]/85">
              Catatan Pemeriksaan / Alasan Keputusan
            </label>
            <textarea
              id="rev-notes"
              rows={4}
              required
              minLength={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Tuliskan catatan yang jelas bagi Media Partner..."
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl text-[#0F1E33] focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviewModal(null)}
              className="px-4 py-2 text-sm font-semibold border border-[#E2E8F0] rounded-md text-[#0F1E33] hover:bg-[#EFF4FA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Keputusan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
