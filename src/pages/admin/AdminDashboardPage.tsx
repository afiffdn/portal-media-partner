import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowRight } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import {
  formatDateId,
  formatDateTimeId,
  LoadingSkeleton,
  PageHeader,
  StatStrip,
  StatusBadge,
} from '../../components/ui/Primitives';
import { AnimatedProgressBar } from '../../components/motion/MotionPrimitives';

interface AdminDashboardData {
  stats: {
    active_media_partners: number;
    inactive_media_partners: number;
    open_lpj_periods: number;
    pending_review_submissions: number;
    revision_required_submissions: number;
    approved_submissions: number;
    active_users: number;
  };
  periods_overview: Array<{
    id: number;
    name: string;
    period_type: string;
    status: string;
    submission_deadline_at: string;
    target_count: number;
    submitted_count: number;
    approved_count: number;
  }>;
  recent_submissions: Array<{
    id: number;
    status: string;
    submitted_at: string | null;
    updated_at: string;
    period_name: string;
    media_partner_name: string;
  }>;
  recent_activity: Array<{
    id: number;
    actor_email: string | null;
    actor_role: string | null;
    action: string;
    summary: string;
    created_at: string;
  }>;
}

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canCreate = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  useEffect(() => {
    apiRequest<AdminDashboardData>('/admin/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Ringkasan Operasional PIKP" />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {error || 'Data dashboard tidak tersedia.'}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Ringkasan Operasional PIKP"
        description="Pemantauan direktori Media Partner, status periode pelaporan LPJ, antrean verifikasi, dan aktivitas sistem."
        actions={
          canCreate && (
            <>
              <Link
                to="/admin/media-partners/create"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1E33] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#EFF4FA] hover:border-[#0B2545]/25 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah Media</span>
              </Link>
              <Link
                to="/admin/lpj-periods/create"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Buat Periode LPJ</span>
              </Link>
            </>
          )
        }
      />

      <StatStrip
        items={[
          {
            label: 'Media Partner Aktif',
            value: data.stats.active_media_partners,
            detail: `${data.stats.inactive_media_partners} nonaktif di arsip`,
          },
          {
            label: 'Periode LPJ Terbuka',
            value: data.stats.open_lpj_periods,
            detail: 'Aktif menerima unggahan',
          },
          {
            label: 'Menunggu Verifikasi',
            value: data.stats.pending_review_submissions,
            detail: `${data.stats.revision_required_submissions} menunggu revisi`,
          },
          {
            label: 'LPJ Disetujui',
            value: data.stats.approved_submissions,
            detail: `${data.stats.active_users} akun pengguna aktif`,
          },
        ]}
      />

      {/* Periode LPJ Progress Table */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#0F1E33]">
            Rekapitulasi Periode LPJ
          </h2>
          <Link
            to="/admin/lpj-periods"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
          >
            <span>Kelola semua periode</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Nama Periode</th>
                <th className="py-3.5 px-4">Jenis</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Batas Pengumpulan</th>
                <th className="py-3.5 px-4">Progres Persetujuan</th>
                <th className="py-3.5 px-4 text-right">Target</th>
                <th className="py-3.5 px-4 text-right">Masuk</th>
                <th className="py-3.5 px-5 text-right">Disetujui</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {data.periods_overview.map((p) => {
                const approvalRate =
                  p.target_count > 0 ? Math.round((p.approved_count / p.target_count) * 100) : 0;
                return (
                  <tr key={p.id} className="hover:bg-[#F6F9FD] transition-colors">
                    <td className="py-3.5 px-5 font-semibold text-[#0F1E33]">
                      <Link
                        to={`/admin/lpj-periods/${p.id}`}
                        className="hover:text-[#0B2545] hover:underline"
                      >
                        {p.name}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#5A6B82] capitalize">
                      {p.period_type}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#5A6B82]">
                      {formatDateId(p.submission_deadline_at)}
                    </td>
                    <td className="py-3.5 px-4 min-w-[140px]">
                      <div className="flex items-center gap-2.5">
                        <AnimatedProgressBar
                          percent={approvalRate}
                          colorClass={approvalRate >= 100 ? 'bg-[#0B2545]' : 'bg-[#F2B705]'}
                        />
                        <span className="text-[11px] font-mono tabular-nums text-[#5A6B82] w-9 text-right shrink-0">
                          {approvalRate}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0F1E33]/80">
                      {p.target_count}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0F1E33]/80">
                      {p.submitted_count}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono tabular-nums text-[#0B2545] font-semibold">
                      {p.approved_count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Operational Split: Recent Submissions & Activity Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#0F1E33]">
              Pengiriman LPJ Terbaru
            </h2>
            <Link
              to="/admin/lpj-submissions"
              className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
            >
              Semua pengiriman
            </Link>
          </div>
          <div className="border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] divide-y divide-[#E8EEF5] overflow-hidden">
            {data.recent_submissions.length === 0 ? (
              <p className="p-5 text-sm text-[#5A6B82]">Belum ada pengiriman LPJ.</p>
            ) : (
              data.recent_submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F6F9FD] transition-colors"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/admin/lpj-submissions/${sub.id}`}
                      className="text-sm font-semibold text-[#0F1E33] hover:text-[#0B2545] truncate block"
                    >
                      {sub.media_partner_name}
                    </Link>
                    <p className="text-xs text-[#5A6B82] truncate">{sub.period_name}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={sub.status} />
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5A6B82]">
                      {formatDateTimeId(sub.updated_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#0F1E33]">
              Aktivitas Sistem Terbaru
            </h2>
            <Link
              to="/admin/activity-logs"
              className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
            >
              Lihat log audit
            </Link>
          </div>
          <div className="border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] divide-y divide-[#E8EEF5] overflow-hidden">
            {data.recent_activity.length === 0 ? (
              <p className="p-5 text-sm text-[#5A6B82]">Belum ada catatan aktivitas.</p>
            ) : (
              data.recent_activity.map((log) => (
                <div key={log.id} className="px-5 py-3.5 hover:bg-[#F6F9FD] transition-colors">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5A6B82]">
                    <span className="font-mono font-medium text-[#0B2545]">{log.action}</span>
                    <time className="font-mono tabular-nums">{formatDateTimeId(log.created_at)}</time>
                  </div>
                  <p className="mt-1 text-sm text-[#0F1E33] leading-snug">{log.summary}</p>
                  {log.actor_email && (
                    <p className="mt-0.5 text-xs text-[#5A6B82]">
                      {log.actor_email} · {log.actor_role}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
