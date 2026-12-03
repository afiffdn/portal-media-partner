import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Upload, Send } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { apiRequest, downloadPrivateFile } from '../../services/api';
import { dropdownVariants, MOTION_EASINGS } from '../../lib/motion';
import { useToast } from '../../contexts/ToastContext';
import {
  ConfirmDialog,
  EmptyState,
  formatBytes,
  formatDateId,
  formatDateTimeId,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
  Timeline,
} from '../../components/ui/Primitives';
import type {
  LpjPeriodRecord,
  LpjSubmissionDetail,
  LpjSubmissionSummary,
} from '../../shared/types';

interface AssignedPeriodRow extends LpjPeriodRecord {
  late_permission_granted: boolean;
  late_permission_reason: string | null;
  extended_deadline_at: string | null;
  submission_id: number | null;
  submission_status: string;
  submitted_at: string | null;
  required_count: number;
}

export function MediaLpjPeriodsPage() {
  const [periods, setPeriods] = useState<AssignedPeriodRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ data: AssignedPeriodRow[] }>('/media/lpj-periods')
      .then((res) => setPeriods(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daftar Periode LPJ"
        description="Periode pelaporan yang ditargetkan kepada Media Partner Anda. Pilih periode untuk mengunggah dokumen persyaratan atau melihat riwayat versi."
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : periods.length === 0 ? (
        <EmptyState
          title="Belum ada periode LPJ"
          description="Belum ada periode pelaporan LPJ yang ditujukan kepada Media Partner Anda."
        />
      ) : (
        <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] overflow-hidden">
          {periods.map((p) => (
            <div
              key={p.id}
              className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F6F9FD] transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#5A6B82]">
                  <span className="capitalize font-medium text-[#0B2545]">{p.period_type}</span>
                  <span aria-hidden="true">·</span>
                  <StatusBadge status={p.status} />
                  <span aria-hidden="true">·</span>
                  <span>Status LPJ:</span>
                  <StatusBadge status={p.submission_status} />
                </div>
                <h2 className="font-display font-bold text-base text-[#0F1E33]">{p.name}</h2>
                <p className="text-xs text-[#5A6B82]">{p.description}</p>
                <p className="text-xs font-mono tabular-nums text-[#5A6B82]">
                  Masa laporan: {formatDateId(p.report_start_date)} –{' '}
                  {formatDateId(p.report_end_date)} · Deadline:{' '}
                  {formatDateTimeId(p.extended_deadline_at || p.submission_deadline_at)}
                </p>
              </div>

              <Link
                to={`/media/lpj-periods/${p.id}`}
                className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap shrink-0"
              >
                Buka Formulir LPJ
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MediaLpjPeriodDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [period, setPeriod] = useState<LpjPeriodRecord | null>(null);
  const [submission, setSubmission] = useState<LpjSubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Per-requirement upload notes, drag-over, & busy state
  const [uploadNotes, setUploadNotes] = useState<Record<number, string>>({});
  const [selectedFiles, setSelectedFiles] = useState<Record<number, FileList | null>>({});
  const [uploadingReqId, setUploadingReqId] = useState<number | null>(null);
  const [dragOverReqId, setDragOverReqId] = useState<number | null>(null);
  const prefersReduced = useReducedMotion();

  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitNotes, setSubmitNotes] = useState('');
  const [submittingLpj, setSubmittingLpj] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    apiRequest<{ period: LpjPeriodRecord; submission: LpjSubmissionDetail }>(
      `/media/lpj-periods/${id}`
    )
      .then((res) => {
        setPeriod(res.period);
        setSubmission(res.submission);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat periode LPJ.'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const canModify =
    submission?.status === 'draft' || submission?.status === 'revision_required';

  const handleUpload = async (requirementId: number) => {
    if (!id) return;
    const files = selectedFiles[requirementId];
    if (!files || files.length === 0) {
      showToast('Pilih minimal satu file sebelum mengunggah.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('requirement_id', String(requirementId));
    if (uploadNotes[requirementId]?.trim()) {
      formData.append('notes', uploadNotes[requirementId].trim());
    }
    Array.from(files).forEach((f) => formData.append('files', f));

    setUploadingReqId(requirementId);
    try {
      const res = await apiRequest<{ message: string; submission: LpjSubmissionDetail }>(
        `/media/lpj-periods/${id}/upload`,
        {
          method: 'POST',
          body: formData,
          isFormData: true,
        }
      );
      setSubmission(res.submission);
      setUploadNotes((prev) => ({ ...prev, [requirementId]: '' }));
      setSelectedFiles((prev) => ({ ...prev, [requirementId]: null }));
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.', 'error');
    } finally {
      setUploadingReqId(null);
    }
  };

  const handleSubmitLpj = async () => {
    if (!id) return;
    setSubmittingLpj(true);
    try {
      const res = await apiRequest<{ message: string; data: LpjSubmissionDetail }>(
        `/media/lpj-periods/${id}/submit`,
        {
          method: 'POST',
          body: { notes: submitNotes.trim() || undefined },
        }
      );
      setSubmission(res.data);
      setSubmitDialogOpen(false);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim LPJ.', 'error');
    } finally {
      setSubmittingLpj(false);
    }
  };

  const handleDownload = async (fileId: number, filename: string) => {
    try {
      await downloadPrivateFile(fileId, filename);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh file.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error || !period || !submission) {
    return (
      <div className="space-y-4">
        <Link
          to="/media/lpj-periods"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Daftar Periode LPJ</span>
        </Link>
        <EmptyState
          title="Akses Periode LPJ Ditolak"
          description={error || 'Periode LPJ tidak tersedia untuk akun Anda.'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Link
        to="/media/lpj-periods"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Daftar Periode LPJ</span>
      </Link>

      <PageHeader
        title={period.name}
        description={`Masa laporan: ${formatDateId(period.report_start_date)} – ${formatDateId(period.report_end_date)} · Batas pengumpulan: ${formatDateTimeId(submission.extended_deadline_at || period.submission_deadline_at)}`}
        actions={
          canModify && (
            <button
              type="button"
              onClick={() => setSubmitDialogOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>
                {submission.status === 'revision_required' ? 'Kirim Ulang Revisi LPJ' : 'Kirim LPJ'}
              </span>
            </button>
          )
        }
      />

      {/* Submission Summary Bar */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_4px_20px_rgba(11,37,69,0.045)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#5A6B82]">Status Pengiriman:</span>
            <StatusBadge status={submission.status} />
          </div>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-mono tabular-nums text-[#0F1E33]/80">
            Dokumen wajib terunggah: {submission.required_uploaded}/{submission.required_total}
          </span>
          <span className="text-[#CBD5E1]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-mono tabular-nums text-[#0B2545] font-semibold">
            Disetujui: {submission.required_approved}/{submission.required_total}
          </span>
        </div>
        {submission.late_permission_granted && (
          <p className="text-xs text-[#1D63B8] font-semibold">
            Izin keterlambatan aktif: {submission.late_permission_reason}
          </p>
        )}
      </div>

      {!canModify && (
        <div className="rounded-xl border border-[#DCE4EF] bg-[#EFF4FA] px-5 py-3.5 text-xs text-[#5A6B82]">
          Dokumen LPJ saat ini terkunci karena status{' '}
          <strong className="text-[#0F1E33]">{submission.status}</strong>. Perubahan dokumen hanya
          dapat dilakukan jika Admin Bidang PIKP meminta revisi atau membuka kembali pengiriman.
        </div>
      )}

      {/* Requirement Items Upload Workspace */}
      <section className="space-y-4">
        <h2 className="font-display font-bold text-base text-[#0F1E33]">
          Persyaratan Dokumen &amp; Unggah Berversi
        </h2>

        {submission.items.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display font-bold text-base text-[#0F1E33]">
                    {item.requirement_name}
                  </h3>
                  <span className="text-xs text-[#5A6B82]">
                    ({item.is_required ? 'Wajib' : 'Opsional'})
                  </span>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-1 text-xs text-[#5A6B82] leading-relaxed">
                  {item.requirement_description}
                </p>
                <p className="mt-1 text-xs font-mono text-[#5A6B82]">
                  Format diizinkan: {item.allowed_extensions.toUpperCase()} · Maks{' '}
                  {item.max_size_mb} MB per file · Mendukung banyak file per versi
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#0B2545] font-medium shrink-0">
                Versi terkini:{' '}
                {item.current_version_number > 0 ? `v${item.current_version_number}` : 'Belum ada'}
              </span>
            </div>

            {item.reviewer_notes && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                <strong>Catatan Verifikator: </strong>
                {item.reviewer_notes}
              </div>
            )}

            {/* Multi-file versioned uploader with drag-over visual state & animated upload progress */}
            {canModify && item.status !== 'approved' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverReqId(item.lpj_period_requirement_id);
                }}
                onDragLeave={() => setDragOverReqId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverReqId(null);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    setSelectedFiles((prev) => ({
                      ...prev,
                      [item.lpj_period_requirement_id]: e.dataTransfer.files,
                    }));
                  }
                }}
                className={`rounded-xl border p-4 space-y-3 transition-colors duration-200 ${
                  dragOverReqId === item.lpj_period_requirement_id
                    ? 'border-[#0B2545] bg-[#EFF4FA] ring-2 ring-[#0B2545]/15'
                    : 'border-[#DCE4EF] bg-[#F6F9FD]'
                }`}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`file-input-${item.lpj_period_requirement_id}`}
                      className="block text-xs font-semibold text-[#0F1E33]/85"
                    >
                      Pilih atau Tarik File ke Sini (mendukung banyak file)
                    </label>
                    <input
                      id={`file-input-${item.lpj_period_requirement_id}`}
                      type="file"
                      multiple
                      onChange={(e) =>
                        setSelectedFiles((prev) => ({
                          ...prev,
                          [item.lpj_period_requirement_id]: e.target.files,
                        }))
                      }
                      className="mt-1.5 block w-full text-xs text-[#5A6B82] file:mr-3 file:py-1.5 file:px-3.5 file:rounded-md file:border file:border-[#CBD5E1] file:text-xs file:font-semibold file:bg-white file:text-[#0B2545] hover:file:bg-[#EFF4FA]"
                    />
                    {selectedFiles[item.lpj_period_requirement_id]?.length ? (
                      <p className="mt-1 text-[11px] font-mono font-medium text-[#0B2545]">
                        {selectedFiles[item.lpj_period_requirement_id]!.length} file siap diunggah
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <label
                      htmlFor={`note-input-${item.lpj_period_requirement_id}`}
                      className="block text-xs font-semibold text-[#0F1E33]/85"
                    >
                      Catatan Versi Unggahan (Opsional)
                    </label>
                    <input
                      id={`note-input-${item.lpj_period_requirement_id}`}
                      type="text"
                      value={uploadNotes[item.lpj_period_requirement_id] || ''}
                      onChange={(e) =>
                        setUploadNotes((prev) => ({
                          ...prev,
                          [item.lpj_period_requirement_id]: e.target.value,
                        }))
                      }
                      placeholder="Misal: Perbaikan tanda tangan pimpinan redaksi"
                      className="mt-1.5 w-full px-3.5 py-2 text-xs bg-white text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#0B2545]"
                    />
                  </div>
                </div>

                {/* Animated Upload Progress Indicator */}
                <AnimatePresence>
                  {uploadingReqId === item.lpj_period_requirement_id && (
                    <motion.div
                      key={`upload-progress-${item.lpj_period_requirement_id}`}
                      variants={dropdownVariants}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      className="space-y-1.5"
                      aria-live="polite"
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#0B2545] font-semibold">
                        <span>
                          Memvalidasi konten file &amp; menyimpan ke direktori privat...
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#DCE4EF] overflow-hidden">
                        <motion.div
                          initial={{ x: '-100%' }}
                          animate={prefersReduced ? { x: '0%' } : { x: '100%' }}
                          transition={{
                            duration: 1.1,
                            repeat: prefersReduced ? 0 : Infinity,
                            ease: MOTION_EASINGS.inOut,
                          }}
                          className="h-full w-1/2 rounded-full bg-[#0B2545]"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-[#5A6B82]">
                    Unggahan baru akan tercatat sebagai versi v{item.current_version_number + 1}{' '}
                    tanpa menghapus versi lama.
                  </p>
                  <button
                    type="button"
                    disabled={uploadingReqId === item.lpj_period_requirement_id}
                    onClick={() => handleUpload(item.lpj_period_requirement_id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadingReqId === item.lpj_period_requirement_id
                        ? 'Mengunggah...'
                        : `Unggah Versi v${item.current_version_number + 1}`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Version History */}
            {item.versions.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#0F1E33]/85">Riwayat Versi Dokumen</p>
                <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl overflow-hidden">
                  {item.versions.map((ver) => (
                    <div key={ver.id} className="p-4 space-y-2 bg-[#F8FAFC]">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6B82]">
                        <span className="font-mono font-semibold text-[#0B2545]">
                          Versi v{ver.version_number}
                        </span>
                        <span className="font-mono tabular-nums">
                          {ver.uploaded_by_name} · {formatDateTimeId(ver.created_at)}
                        </span>
                      </div>
                      {ver.upload_notes && (
                        <p className="text-xs text-[#5A6B82]">{ver.upload_notes}</p>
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
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B2545] border border-[#DCE4EF] bg-[#EFF4FA] rounded-md hover:bg-[#0B2545] hover:text-white transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Unduh</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Review History */}
      <section className="space-y-3.5">
        <h2 className="font-display font-bold text-base text-[#0F1E33]">
          Riwayat Verifikasi &amp; Revisi
        </h2>
        <Timeline
          entries={submission.reviews.map((r) => ({
            id: r.id,
            title: r.requirement_name ? `Item: ${r.requirement_name}` : 'Status LPJ',
            subtitle: `${r.reviewer_name} (${r.reviewer_role})`,
            timestamp: r.created_at,
            status: r.decision,
            notes: r.notes,
          }))}
        />
      </section>

      <ConfirmDialog
        open={submitDialogOpen}
        onClose={() => setSubmitDialogOpen(false)}
        onConfirm={handleSubmitLpj}
        busy={submittingLpj}
        title="Kirim LPJ untuk Verifikasi?"
        message="Setelah dikirim, dokumen LPJ akan terkunci selama proses pemeriksaan Bidang PIKP. Pastikan seluruh persyaratan wajib telah terunggah dengan benar."
        confirmLabel="Ya, Kirim LPJ Sekarang"
      />
    </div>
  );
}

export function MediaSubmissionsPage() {
  const [submissions, setSubmissions] = useState<LpjSubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ data: LpjSubmissionSummary[] }>('/media/submissions')
      .then((res) => setSubmissions(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Riwayat Pengiriman LPJ"
        description="Seluruh arsip pelaporan LPJ milik Media Partner Anda beserta status verifikasi dan kelengkapan dokumen wajib."
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : submissions.length === 0 ? (
        <EmptyState
          title="Belum ada riwayat pengiriman"
          description="Buka menu Periode LPJ untuk mulai mengunggah dokumen persyaratan periode yang tersedia."
          action={
            <Link
              to="/media/lpj-periods"
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D]"
            >
              Lihat Periode LPJ
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Periode LPJ</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Wajib Terunggah</th>
                <th className="py-3.5 px-4">Waktu Kirim</th>
                <th className="py-3.5 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {submissions.map((s) => (
                <tr key={s.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5 font-semibold text-[#0F1E33]">{s.period_name}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#0F1E33]/80">
                    {s.required_uploaded} / {s.required_total}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#5A6B82]">
                    {formatDateTimeId(s.submitted_at)}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <Link
                      to={`/media/submissions/${s.id}`}
                      className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                    >
                      Lihat Detail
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

export function MediaSubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [detail, setDetail] = useState<LpjSubmissionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ data: LpjSubmissionDetail }>(`/media/submissions/${id}`)
      .then((res) => setDetail(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat detail LPJ.'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleDownload = async (fileId: number, filename: string) => {
    try {
      await downloadPrivateFile(fileId, filename);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunduh file.', 'error');
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !detail) {
    return (
      <EmptyState
        title="Detail LPJ Tidak Dapat Diakses"
        description={error || 'Data pengiriman tidak ditemukan atau milik Media Partner lain.'}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/media/submissions"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Riwayat Pengiriman</span>
      </Link>

      <PageHeader
        title={`Detail LPJ — ${detail.period_name}`}
        description={`Status: ${detail.status} · Dikirim: ${formatDateTimeId(detail.submitted_at)}`}
        actions={
          (detail.status === 'draft' || detail.status === 'revision_required') && (
            <Link
              to={`/media/lpj-periods/${detail.lpj_period_id}`}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] whitespace-nowrap"
            >
              Unggah Perbaikan / Lengkapi
            </Link>
          )
        }
      />

      <div className="space-y-4">
        {detail.items.map((item) => (
          <div
            key={item.id}
            className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm text-[#0F1E33]">
                {item.requirement_name}
              </h3>
              <StatusBadge status={item.status} />
            </div>
            {item.reviewer_notes && (
              <p className="text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                <strong>Catatan Admin:</strong> {item.reviewer_notes}
              </p>
            )}
            {item.versions.map((ver) => (
              <div
                key={ver.id}
                className="text-xs border-t border-[#E8EEF5] pt-2.5 space-y-1.5"
              >
                <p className="font-mono text-[#0B2545] font-medium">
                  Versi v{ver.version_number} · {formatDateTimeId(ver.created_at)}
                </p>
                {ver.files.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2">
                    <span className="text-[#0F1E33] truncate">{f.original_filename}</span>
                    <button
                      type="button"
                      onClick={() => handleDownload(f.id, f.original_filename)}
                      className="inline-flex items-center gap-1 text-[#1D63B8] hover:text-[#0B2545] font-semibold hover:underline shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Unduh</span>
                    </button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>

      <section className="space-y-3.5">
        <h2 className="font-display font-bold text-base text-[#0F1E33]">Riwayat Review</h2>
        <Timeline
          entries={detail.reviews.map((r) => ({
            id: r.id,
            title: r.requirement_name ? `Item: ${r.requirement_name}` : 'Status LPJ',
            subtitle: `${r.reviewer_name} (${r.reviewer_role})`,
            timestamp: r.created_at,
            status: r.decision,
            notes: r.notes,
          }))}
        />
      </section>
    </div>
  );
}
