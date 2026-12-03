import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, ArrowLeft, Clock } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  EmptyState,
  formatDateId,
  formatDateTimeId,
  LoadingSkeleton,
  Modal,
  PageHeader,
  StatusBadge,
} from '../../components/ui/Primitives';
import type {
  LpjPeriodRecord,
  LpjPeriodRequirementRecord,
  LpjTypeRecord,
  MediaPartnerRecord,
  PeriodStatus,
  PeriodType,
} from '../../shared/types';

export function AdminLpjPeriodListPage() {
  const { user } = useAuth();
  const [periods, setPeriods] = useState<LpjPeriodRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  useEffect(() => {
    apiRequest<{ data: LpjPeriodRecord[] }>('/admin/lpj-periods')
      .then((res) => setPeriods(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengelolaan Periode LPJ"
        description="Buat periode pelaporan fleksibel (bulanan, kegiatan, kontrak, atau khusus) dengan snapshot target Media Partner dan snapshot persyaratan dokumen."
        actions={
          canManage && (
            <Link
              to="/admin/lpj-periods/create"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Buat Periode LPJ</span>
            </Link>
          )
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : periods.length === 0 ? (
        <EmptyState
          title="Belum ada periode LPJ"
          description="Buat periode LPJ pertama untuk memulai pelaporan pertanggungjawaban Media Partner."
        />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Periode LPJ</th>
                <th className="py-3.5 px-4">Rentang Laporan</th>
                <th className="py-3.5 px-4">Deadline Pengumpulan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Target / Masuk / Disetujui</th>
                <th className="py-3.5 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {periods.map((p) => (
                <tr key={p.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5">
                    <Link
                      to={`/admin/lpj-periods/${p.id}`}
                      className="font-semibold text-[#0F1E33] hover:text-[#0B2545] hover:underline"
                    >
                      {p.name}
                    </Link>
                    <p className="text-xs text-[#5A6B82] capitalize">
                      Jenis: {p.period_type} · {p.requirement_count ?? 0} persyaratan
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#5A6B82]">
                    {formatDateId(p.report_start_date)} – {formatDateId(p.report_end_date)}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#0F1E33]/80">
                    {formatDateTimeId(p.submission_deadline_at)}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F1E33]/80">
                    {p.target_count ?? 0} / {p.submitted_count ?? 0} /{' '}
                    <span className="text-[#0B2545] font-semibold">{p.approved_count ?? 0}</span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <Link
                      to={`/admin/lpj-periods/${p.id}`}
                      className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                    >
                      Kelola Periode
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

interface DraftRequirement {
  lpj_type_id: number | null;
  name: string;
  description: string;
  is_required: boolean;
  allowed_extensions: string;
  max_size_mb: number;
  selected: boolean;
}

export function AdminLpjPeriodCreatePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [partners, setPartners] = useState<MediaPartnerRecord[]>([]);
  const [requirements, setRequirements] = useState<DraftRequirement[]>([]);

  const [name, setName] = useState('LPJ Publikasi Januari 2027');
  const [description, setDescription] = useState(
    'Laporan pertanggungjawaban publikasi program kerja dan kegiatan resmi Pemerintah Kota Palu untuk periode bulan Januari 2027.'
  );
  const [periodType, setPeriodType] = useState<PeriodType>('bulanan');
  const [reportStart, setReportStart] = useState('2027-01-01');
  const [reportEnd, setReportEnd] = useState('2027-01-31');
  const [subStart, setSubStart] = useState('2027-02-01T00:00');
  const [subDeadline, setSubDeadline] = useState('2027-02-15T23:59');
  const [status, setStatus] = useState<PeriodStatus>('open');
  const [targetMode, setTargetMode] = useState<'all_active' | 'selected'>('all_active');
  const [selectedPartnerIds, setSelectedPartnerIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest<{ data: MediaPartnerRecord[] }>('/admin/media-partners?status=active'),
      apiRequest<{ data: LpjTypeRecord[] }>('/admin/lpj-types'),
    ]).then(([pRes, tRes]) => {
      setPartners(pRes.data);
      setRequirements(
        tRes.data.map((t) => ({
          lpj_type_id: t.id,
          name: t.name,
          description: t.description,
          is_required: t.default_is_required,
          allowed_extensions: t.default_allowed_extensions,
          max_size_mb: t.default_max_size_mb,
          selected: true,
        }))
      );
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeReqs = requirements.filter((r) => r.selected);
    if (activeReqs.length === 0) {
      showToast('Pilih minimal satu persyaratan dokumen.', 'error');
      return;
    }
    if (targetMode === 'selected' && selectedPartnerIds.length === 0) {
      showToast('Pilih minimal satu Media Partner target.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ id: number }>('/admin/lpj-periods', {
        method: 'POST',
        body: {
          name,
          description,
          period_type: periodType,
          report_start_date: reportStart,
          report_end_date: reportEnd,
          submission_start_at: new Date(subStart).toISOString(),
          submission_deadline_at: new Date(subDeadline).toISOString(),
          status,
          target_mode: targetMode,
          target_media_partner_ids: targetMode === 'selected' ? selectedPartnerIds : [],
          requirements: activeReqs.map(({ selected: _s, ...rest }) => rest),
        },
      });
      showToast('Periode LPJ berhasil dibuat beserta snapshot target dan persyaratan.', 'success');
      navigate(`/admin/lpj-periods/${res.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat periode LPJ.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <Link
        to="/admin/lpj-periods"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Daftar Periode LPJ</span>
      </Link>

      <PageHeader
        title="Buat Periode LPJ Baru"
        description="Memisahkan tanggal masa laporan dan jadwal pengumpulan. Daftar target dan persyaratan disimpan sebagai snapshot permanen untuk periode ini."
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4">
          <h2 className="font-display font-bold text-base text-[#0F1E33]">
            1. Identitas &amp; Jadwal Periode
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="p-name" className="block text-xs font-semibold text-[#0F1E33]/85">
                Nama Periode LPJ
              </label>
              <input
                id="p-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: LPJ Januari 2027 atau LPJ Kegiatan Hari Jadi Kota Palu"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div>
              <label htmlFor="p-type" className="block text-xs font-semibold text-[#0F1E33]/85">
                Jenis Periode
              </label>
              <select
                id="p-type"
                value={periodType}
                onChange={(e) => setPeriodType(e.target.value as PeriodType)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              >
                <option value="bulanan">Bulanan</option>
                <option value="kegiatan">Kegiatan Pemerintah Kota</option>
                <option value="kontrak">Periode Kontrak</option>
                <option value="khusus">Periode Khusus</option>
              </select>
            </div>

            <div>
              <label htmlFor="p-status" className="block text-xs font-semibold text-[#0F1E33]/85">
                Status Awal Periode
              </label>
              <select
                id="p-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as PeriodStatus)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              >
                <option value="draft">Draf</option>
                <option value="scheduled">Terjadwal</option>
                <option value="open">Dibuka</option>
              </select>
            </div>

            <div>
              <label htmlFor="p-rstart" className="block text-xs font-semibold text-[#0F1E33]/85">
                Tanggal Awal Laporan
              </label>
              <input
                id="p-rstart"
                type="date"
                required
                value={reportStart}
                onChange={(e) => setReportStart(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div>
              <label htmlFor="p-rend" className="block text-xs font-semibold text-[#0F1E33]/85">
                Tanggal Akhir Laporan
              </label>
              <input
                id="p-rend"
                type="date"
                required
                value={reportEnd}
                onChange={(e) => setReportEnd(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div>
              <label htmlFor="p-sstart" className="block text-xs font-semibold text-[#0F1E33]/85">
                Mulai Pengumpulan Dokumen
              </label>
              <input
                id="p-sstart"
                type="datetime-local"
                required
                value={subStart}
                onChange={(e) => setSubStart(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div>
              <label htmlFor="p-send" className="block text-xs font-semibold text-[#0F1E33]/85">
                Deadline Pengumpulan Dokumen
              </label>
              <input
                id="p-send"
                type="datetime-local"
                required
                value={subDeadline}
                onChange={(e) => setSubDeadline(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="p-desc" className="block text-xs font-semibold text-[#0F1E33]/85">
                Keterangan Periode
              </label>
              <textarea
                id="p-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
            </div>
          </div>
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4">
          <h2 className="font-display font-bold text-base text-[#0F1E33]">
            2. Snapshot Target Media Partner
          </h2>
          <div className="flex flex-wrap gap-4 text-sm text-[#0F1E33]">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="targetMode"
                checked={targetMode === 'all_active'}
                onChange={() => setTargetMode('all_active')}
                className="accent-[#0B2545]"
              />
              <span>Semua Media Partner aktif saat ini ({partners.length} media)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="targetMode"
                checked={targetMode === 'selected'}
                onChange={() => setTargetMode('selected')}
                className="accent-[#0B2545]"
              />
              <span>Pilih Media Partner tertentu</span>
            </label>
          </div>
          {targetMode === 'selected' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {partners.map((mp) => (
                <label
                  key={mp.id}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 border border-[#E2E8F0] rounded-xl text-sm text-[#0F1E33] hover:bg-[#F6F9FD] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedPartnerIds.includes(mp.id)}
                    onChange={() =>
                      setSelectedPartnerIds((prev) =>
                        prev.includes(mp.id) ? prev.filter((x) => x !== mp.id) : [...prev, mp.id]
                      )
                    }
                    className="accent-[#0B2545]"
                  />
                  <span>{mp.name}</span>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4">
          <h2 className="font-display font-bold text-base text-[#0F1E33]">
            3. Snapshot Persyaratan Dokumen
          </h2>
          <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl overflow-hidden">
            {requirements.map((req, idx) => (
              <div
                key={req.name}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F6F9FD] transition-colors"
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={req.selected}
                    onChange={() =>
                      setRequirements((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, selected: !item.selected } : item
                        )
                      )
                    }
                    className="mt-1 accent-[#0B2545]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#0F1E33]">{req.name}</p>
                    <p className="text-xs text-[#5A6B82]">
                      Format: {req.allowed_extensions.toUpperCase()} · Maks {req.max_size_mb} MB
                    </p>
                  </div>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-[#0F1E33]/80 shrink-0">
                  <input
                    type="checkbox"
                    disabled={!req.selected}
                    checked={req.is_required}
                    onChange={() =>
                      setRequirements((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, is_required: !item.is_required } : item
                        )
                      )
                    }
                    className="accent-[#0B2545]"
                  />
                  <span>Wajib</span>
                </label>
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end gap-3">
          <Link
            to="/admin/lpj-periods"
            className="px-5 py-2.5 text-sm font-semibold border border-[#E2E8F0] rounded-md text-[#0F1E33] bg-white hover:bg-[#EFF4FA] transition-colors"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors disabled:opacity-50"
          >
            {submitting ? 'Menyimpan Periode...' : 'Simpan & Terbitkan Periode'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface PeriodDetailResponse {
  id: number;
  name: string;
  description: string;
  period_type: string;
  report_start_date: string;
  report_end_date: string;
  submission_start_at: string;
  submission_deadline_at: string;
  status: PeriodStatus;
  target_mode: string;
  requirements: LpjPeriodRequirementRecord[];
  targets: Array<{
    id: number;
    media_partner_id: number;
    media_partner_name: string;
    added_manually: boolean;
    late_permission_granted: boolean;
    late_permission_reason: string | null;
    extended_deadline_at: string | null;
    submission_id: number | null;
    submission_status: string | null;
    submitted_at: string | null;
  }>;
  available_partners_to_add: Array<{ id: number; name: string }>;
}

export function AdminLpjPeriodDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [period, setPeriod] = useState<PeriodDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [addPartnerId, setAddPartnerId] = useState('');

  // Late permission modal state
  const [lateTarget, setLateTarget] = useState<PeriodDetailResponse['targets'][number] | null>(
    null
  );
  const [lateReason, setLateReason] = useState('');
  const [lateExtended, setLateExtended] = useState('');
  const [lateSaving, setLateSaving] = useState(false);

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<{ data: PeriodDetailResponse }>(`/admin/lpj-periods/${id}`)
      .then((res) => setPeriod(res.data))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusUpdate = async (nextStatus: PeriodStatus) => {
    if (!id) return;
    try {
      await apiRequest(`/admin/lpj-periods/${id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      showToast(`Status periode diperbarui menjadi ${nextStatus}.`, 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status periode.', 'error');
    }
  };

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !addPartnerId) return;
    try {
      await apiRequest(`/admin/lpj-periods/${id}/targets`, {
        method: 'POST',
        body: { media_partner_id: Number(addPartnerId) },
      });
      showToast('Target Media Partner berhasil ditambahkan secara manual.', 'success');
      setAddPartnerId('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah target.', 'error');
    }
  };

  const handleLatePermission = async (granted: boolean) => {
    if (!id || !lateTarget) return;
    if (lateReason.trim().length < 5) {
      showToast('Alasan izin keterlambatan minimal 5 karakter.', 'error');
      return;
    }
    setLateSaving(true);
    try {
      await apiRequest(`/admin/lpj-periods/${id}/late-permissions`, {
        method: 'POST',
        body: {
          media_partner_id: lateTarget.media_partner_id,
          granted,
          reason: lateReason.trim(),
          extended_deadline_at: lateExtended ? new Date(lateExtended).toISOString() : null,
        },
      });
      showToast(
        granted ? 'Izin keterlambatan berhasil diberikan.' : 'Izin keterlambatan dicabut.',
        'success'
      );
      setLateTarget(null);
      setLateReason('');
      setLateExtended('');
      load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menyimpan izin keterlambatan.',
        'error'
      );
    } finally {
      setLateSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (!period) {
    return (
      <EmptyState
        title="Periode tidak ditemukan"
        description="Data periode LPJ tidak tersedia."
      />
    );
  }

  return (
    <div className="space-y-8">
      <Link
        to="/admin/lpj-periods"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Daftar Periode LPJ</span>
      </Link>

      <PageHeader
        title={period.name}
        description={`${period.description} Masa laporan: ${formatDateId(period.report_start_date)} – ${formatDateId(period.report_end_date)} · Deadline: ${formatDateTimeId(period.submission_deadline_at)}`}
        actions={
          canManage && (
            <div className="flex items-center gap-2">
              {period.status !== 'open' && (
                <button
                  type="button"
                  onClick={() => handleStatusUpdate('open')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
                >
                  Buka Periode
                </button>
              )}
              {period.status !== 'closed' && (
                <button
                  type="button"
                  onClick={() => handleStatusUpdate('closed')}
                  className="px-4 py-2 text-xs font-semibold text-[#0F1E33] border border-[#E2E8F0] bg-white rounded-md hover:bg-[#EFF4FA] transition-colors whitespace-nowrap"
                >
                  Tutup Periode
                </button>
              )}
            </div>
          )
        }
      />

      {/* Snapshot Requirements */}
      <section className="space-y-3.5">
        <h2 className="font-display font-bold text-base text-[#0F1E33]">
          Persyaratan Dokumen (Snapshot Periode)
        </h2>
        <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] overflow-hidden">
          {period.requirements.map((req) => (
            <div
              key={req.id}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F6F9FD] transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-[#0F1E33]">
                  {req.name}{' '}
                  <span className="text-xs font-normal text-[#5A6B82]">
                    ({req.is_required ? 'Wajib' : 'Opsional'})
                  </span>
                </p>
                <p className="text-xs text-[#5A6B82]">{req.description}</p>
              </div>
              <p className="text-xs font-mono text-[#5A6B82] whitespace-nowrap">
                {req.allowed_extensions.toUpperCase()} · Maks {req.max_size_mb} MB
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Target Media Partners & Late Permissions */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#0F1E33]">
              Snapshot Target Media Partner ({period.targets.length})
            </h2>
            <p className="text-xs text-[#5A6B82]">
              Media Partner baru yang terdaftar setelah periode dibuat tidak masuk otomatis kecuali
              ditambahkan manual.
            </p>
          </div>

          {canManage && period.available_partners_to_add.length > 0 && (
            <form onSubmit={handleAddTarget} className="flex items-center gap-2">
              <select
                aria-label="Tambah target Media Partner secara manual"
                value={addPartnerId}
                onChange={(e) => setAddPartnerId(e.target.value)}
                className="px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-md bg-white text-[#0F1E33] focus:outline-none focus:border-[#0B2545]"
              >
                <option value="">Tambah target manual...</option>
                {period.available_partners_to_add.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!addPartnerId}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-40 whitespace-nowrap"
              >
                Tambahkan
              </button>
            </form>
          )}
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Media Partner</th>
                <th className="py-3.5 px-4">Status LPJ</th>
                <th className="py-3.5 px-4">Izin Keterlambatan</th>
                <th className="py-3.5 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {period.targets.map((t) => (
                <tr key={t.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5">
                    <p className="font-semibold text-[#0F1E33]">{t.media_partner_name}</p>
                    {t.added_manually && (
                      <p className="text-[11px] text-[#5A6B82]">Ditambahkan manual</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={t.submission_status || 'draft'} />
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#5A6B82]">
                    {t.late_permission_granted ? (
                      <div>
                        <span className="font-semibold text-[#1D63B8]">Diizinkan</span>
                        {t.extended_deadline_at && (
                          <span className="ml-1.5 font-mono text-[#5A6B82]">
                            s/d {formatDateId(t.extended_deadline_at)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#5A6B82]/60">Tidak ada</span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-3.5">
                      {t.submission_id && (
                        <Link
                          to={`/admin/lpj-submissions/${t.submission_id}`}
                          className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                        >
                          Periksa LPJ
                        </Link>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setLateTarget(t);
                            setLateReason(t.late_permission_reason || '');
                            setLateExtended(
                              t.extended_deadline_at ? t.extended_deadline_at.slice(0, 16) : ''
                            );
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#5A6B82] hover:text-[#0B2545] whitespace-nowrap"
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Izin Telat</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(lateTarget)}
        onClose={() => setLateTarget(null)}
        title={`Izin Keterlambatan — ${lateTarget?.media_partner_name || ''}`}
        description="Izin keterlambatan diberikan secara eksplisit per Media Partner dan periode serta dicatat dalam audit log."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="late-reason" className="block text-xs font-semibold text-[#0F1E33]/85">
              Alasan Pemberian / Pencabutan Izin
            </label>
            <textarea
              id="late-reason"
              rows={3}
              required
              value={lateReason}
              onChange={(e) => setLateReason(e.target.value)}
              placeholder="Contoh: Kendala administratif surat pengantar redaksi yang telah dikonfirmasi ke Bidang PIKP."
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <label htmlFor="late-ext" className="block text-xs font-semibold text-[#0F1E33]/85">
              Deadline Tambahan (Opsional)
            </label>
            <input
              id="late-ext"
              type="datetime-local"
              value={lateExtended}
              onChange={(e) => setLateExtended(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E8EEF5]">
            {lateTarget?.late_permission_granted && (
              <button
                type="button"
                disabled={lateSaving}
                onClick={() => handleLatePermission(false)}
                className="px-4 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-md hover:bg-red-50"
              >
                Cabut Izin
              </button>
            )}
            <button
              type="button"
              disabled={lateSaving}
              onClick={() => handleLatePermission(true)}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
            >
              {lateSaving ? 'Menyimpan...' : 'Berikan Izin Keterlambatan'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
