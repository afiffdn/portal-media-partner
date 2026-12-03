import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCheck } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  EmptyState,
  formatDateId,
  formatDateTimeId,
  LoadingSkeleton,
  MediaMonogram,
  PageHeader,
  StatStrip,
  StatusBadge,
} from '../../components/ui/Primitives';
import type { MediaPartnerRecord, NotificationRecord } from '../../shared/types';

interface MediaDashboardData {
  media_partner: MediaPartnerRecord;
  stats: {
    assigned_periods: number;
    open_periods: number;
    revision_required: number;
    approved: number;
  };
  periods: Array<{
    id: number;
    name: string;
    period_type: string;
    report_start_date: string;
    report_end_date: string;
    submission_deadline_at: string;
    status: string;
    late_permission_granted: boolean;
    extended_deadline_at: string | null;
    submission_id: number | null;
    submission_status: string;
    submitted_at: string | null;
  }>;
  notifications: NotificationRecord[];
}

export function MediaDashboardPage() {
  const [data, setData] = useState<MediaDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<MediaDashboardData>('/media/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat dashboard media.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;
  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        {error || 'Data Media Partner tidak tersedia.'}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Ringkasan — ${data.media_partner.name}`}
        description="Pantau periode LPJ yang ditujukan kepada media Anda, batas waktu pengumpulan, catatan revisi, serta notifikasi dari Bidang PIKP."
        actions={
          <Link
            to="/media/lpj-periods"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
          >
            <span>Lihat Periode LPJ</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        }
      />

      <StatStrip
        items={[
          { label: 'Periode LPJ Ditugaskan', value: data.stats.assigned_periods },
          { label: 'Periode Sedang Dibuka', value: data.stats.open_periods },
          { label: 'Memerlukan Revisi', value: data.stats.revision_required },
          { label: 'LPJ Disetujui', value: data.stats.approved },
        ]}
      />

      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#0F1E33]">Periode LPJ Anda</h2>
          <Link
            to="/media/lpj-periods"
            className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
          >
            Semua periode
          </Link>
        </div>

        {data.periods.length === 0 ? (
          <EmptyState
            title="Belum ada periode LPJ ditugaskan"
            description="Media Partner Anda belum terdaftar sebagai target pada periode LPJ manapun saat ini."
          />
        ) : (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                  <th className="py-3.5 px-5">Periode LPJ</th>
                  <th className="py-3.5 px-4">Deadline</th>
                  <th className="py-3.5 px-4">Status Periode</th>
                  <th className="py-3.5 px-4">Status LPJ Anda</th>
                  <th className="py-3.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EEF5] text-sm">
                {data.periods.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F6F9FD] transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-[#0F1E33]">{p.name}</p>
                      <p className="text-xs text-[#5A6B82]">
                        Masa laporan {formatDateId(p.report_start_date)} –{' '}
                        {formatDateId(p.report_end_date)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#0F1E33]/80">
                      {formatDateTimeId(p.extended_deadline_at || p.submission_deadline_at)}
                      {p.late_permission_granted && (
                        <span className="block font-sans font-medium text-[#1D63B8]">
                          Izin keterlambatan aktif
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={p.submission_status} />
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <Link
                        to={`/media/lpj-periods/${p.id}`}
                        className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                      >
                        Isi / Kelola LPJ
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#0F1E33]">Notifikasi Terbaru</h2>
          <Link
            to="/media/notifications"
            className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
          >
            Lihat semua
          </Link>
        </div>
        <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] overflow-hidden">
          {data.notifications.length === 0 ? (
            <p className="p-5 text-sm text-[#5A6B82]">Belum ada notifikasi baru.</p>
          ) : (
            data.notifications.map((n) => (
              <div
                key={n.id}
                className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-[#F6F9FD] transition-colors"
              >
                <div>
                  <p
                    className={`text-sm ${
                      n.is_read ? 'text-[#5A6B82]' : 'font-semibold text-[#0F1E33]'
                    }`}
                  >
                    {n.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A6B82]">{n.message}</p>
                </div>
                <time className="text-[11px] font-mono tabular-nums text-[#5A6B82] shrink-0">
                  {formatDateTimeId(n.created_at)}
                </time>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export function MediaProfilePage() {
  const { showToast } = useToast();
  const [partner, setPartner] = useState<MediaPartnerRecord | null>(null);
  const [description, setDescription] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ data: MediaPartnerRecord }>('/media/profile')
      .then((res) => {
        const p = res.data;
        setPartner(p);
        setDescription(p.description);
        setWebsiteUrl(p.website_url);
        setEmail(p.email);
        setPhone(p.phone);
        setAddress(p.address);
      })
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ data: MediaPartnerRecord; message: string }>(
        '/media/profile',
        {
          method: 'PATCH',
          body: {
            description,
            website_url: websiteUrl,
            email,
            phone,
            address,
          },
        }
      );
      setPartner(res.data);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui profil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;
  if (!partner) return null;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Profil Media Partner"
        description="Anda dapat memperbarui informasi kontak dan deskripsi layanan. Perubahan nama resmi, slug, kategori, dan status kemitraan dikelola oleh Admin Diskominfosantik."
      />

      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] flex items-center gap-4">
        <MediaMonogram monogram={partner.logo_monogram} size="lg" />
        <div>
          <h2 className="font-display font-bold text-lg text-[#0F1E33]">{partner.name}</h2>
          <p className="text-xs text-[#5A6B82]">
            {partner.categories.map((c) => c.name).join(' · ')} · Slug: {partner.slug}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="m-web" className="block text-xs font-semibold text-[#0F1E33]/85">
              Website Resmi
            </label>
            <input
              id="m-web"
              type="url"
              required
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <label htmlFor="m-email" className="block text-xs font-semibold text-[#0F1E33]/85">
              Email Redaksi
            </label>
            <input
              id="m-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <label htmlFor="m-phone" className="block text-xs font-semibold text-[#0F1E33]/85">
              Nomor Telepon
            </label>
            <input
              id="m-phone"
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <label htmlFor="m-address" className="block text-xs font-semibold text-[#0F1E33]/85">
              Alamat Redaksi
            </label>
            <input
              id="m-address"
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="m-desc" className="block text-xs font-semibold text-[#0F1E33]/85">
              Deskripsi Media
            </label>
            <textarea
              id="m-desc"
              rows={4}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
        </div>
        <div className="pt-4 border-t border-[#E8EEF5] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function MediaNotificationsPage() {
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ data: NotificationRecord[] }>('/notifications')
      .then((res) => setNotifications(res.data))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (id: number) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    load();
    void refreshUser();
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    showToast('Seluruh notifikasi ditandai sudah dibaca.', 'success');
    load();
    void refreshUser();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifikasi"
        description="Pemberitahuan periode LPJ, hasil verifikasi dokumen, permintaan revisi, dan izin keterlambatan."
        actions={
          notifications.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F1E33] border border-[#E2E8F0] bg-white rounded-md hover:bg-[#EFF4FA] whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tandai Semua Dibaca</span>
            </button>
          )
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="Belum ada notifikasi"
          description="Pemberitahuan terkait periode LPJ dan hasil verifikasi akan tampil di sini."
        />
      ) : (
        <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                n.is_read ? '' : 'bg-[#EFF4FA]/60'
              }`}
            >
              <div>
                <p
                  className={`text-sm ${
                    n.is_read ? 'text-[#5A6B82]' : 'font-semibold text-[#0F1E33]'
                  }`}
                >
                  {n.title}
                </p>
                <p className="mt-1 text-sm text-[#5A6B82]">{n.message}</p>
                <p className="mt-1.5 text-xs font-mono tabular-nums text-[#5A6B82]/80">
                  {formatDateTimeId(n.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-3.5 shrink-0">
                {n.link_url && (
                  <Link
                    to={n.link_url}
                    className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                  >
                    Buka Tautan
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="text-xs font-medium text-[#5A6B82] hover:text-[#0F1E33] whitespace-nowrap"
                  >
                    Tandai Dibaca
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
