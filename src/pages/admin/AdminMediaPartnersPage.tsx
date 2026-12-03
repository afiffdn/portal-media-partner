import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Search, ArrowLeft, ExternalLink } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { apiRequest } from '../../services/api';
import { MOTION_SPRINGS } from '../../lib/motion';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  ConfirmDialog,
  EmptyState,
  formatDateId,
  LoadingSkeleton,
  MediaMonogram,
  PageHeader,
  StatusBadge,
} from '../../components/ui/Primitives';
import type { CategoryRecord, MediaPartnerRecord } from '../../shared/types';

export function AdminMediaPartnerListPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [partners, setPartners] = useState<MediaPartnerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [toggleTarget, setToggleTarget] = useState<MediaPartnerRecord | null>(null);
  const [toggling, setToggling] = useState(false);
  const prefersReduced = useReducedMotion();

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  const loadData = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);

    apiRequest<{ data: MediaPartnerRecord[] }>(`/admin/media-partners?${params.toString()}`)
      .then((res) => setPartners(res.data))
      .catch((err) => showToast(err.message || 'Gagal memuat Media Partner', 'error'))
      .finally(() => setLoading(false));
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await apiRequest(`/admin/media-partners/${toggleTarget.id}`, {
        method: 'PATCH',
        body: { is_active: !toggleTarget.is_active },
      });
      showToast(
        `Status ${toggleTarget.name} diubah menjadi ${!toggleTarget.is_active ? 'Aktif' : 'Nonaktif'}.`,
        'success'
      );
      setToggleTarget(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengelolaan Media Partner"
        description="Kelola data resmi seluruh Media Partner Pemerintah Kota Palu. Media nonaktif otomatis disembunyikan dari direktori publik tanpa menghapus riwayat LPJ."
        actions={
          canManage && (
            <Link
              to="/admin/media-partners/create"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Media Partner</span>
            </Link>
          )
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor="admin-mp-search" className="sr-only">
            Cari Media Partner
          </label>
          <Search
            className="w-4 h-4 text-[#5A6B82] absolute left-4 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="admin-mp-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama media, email, atau slug..."
            className="w-full pl-11 pr-4 py-2 text-sm bg-white text-[#0F1E33] placeholder:text-[#5A6B82]/65 border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#0B2545]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFF4FA] border border-[#DCE4EF] rounded-md self-start">
          {(
            [
              ['all', 'Semua'],
              ['active', 'Aktif'],
              ['inactive', 'Nonaktif'],
            ] as const
          ).map(([val, label]) => {
            const active = statusFilter === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  active ? 'text-white' : 'text-[#5A6B82] hover:text-[#0F1E33]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="admin-mp-filter-tab"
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
      ) : partners.length === 0 ? (
        <EmptyState
          title="Belum ada data Media Partner"
          description="Tidak ditemukan Media Partner sesuai filter saat ini."
        />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Nama Media</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Akun Terhubung</th>
                <th className="py-3.5 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {partners.map((mp) => (
                <tr key={mp.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-3">
                      <MediaMonogram monogram={mp.logo_monogram} size="sm" />
                      <div className="min-w-0">
                        <Link
                          to={`/admin/media-partners/${mp.id}`}
                          className="font-semibold text-[#0F1E33] hover:text-[#0B2545] hover:underline"
                        >
                          {mp.name}
                        </Link>
                        <p className="text-xs text-[#5A6B82]">{mp.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#5A6B82]">
                    {mp.categories.map((c) => c.name).join(' · ') || '—'}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={mp.is_active ? 'active' : 'inactive'} />
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0F1E33]/80">
                    {mp.linked_users_count ?? 0}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-3.5">
                      <Link
                        to={`/admin/media-partners/${mp.id}`}
                        className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                      >
                        Kelola
                      </Link>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => setToggleTarget(mp)}
                          className="text-xs font-medium text-[#5A6B82] hover:text-[#0F1E33] whitespace-nowrap"
                        >
                          {mp.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleActive}
        busy={toggling}
        variant={toggleTarget?.is_active ? 'danger' : 'primary'}
        title={toggleTarget?.is_active ? 'Nonaktifkan Media Partner?' : 'Aktifkan Media Partner?'}
        message={
          toggleTarget?.is_active
            ? `${toggleTarget.name} tidak akan tampil di direktori publik. Seluruh arsip LPJ historis tetap dipertahankan di basis data.`
            : `${toggleTarget?.name} akan kembali tampil pada direktori publik Portal Media Partner Kota Palu.`
        }
        confirmLabel={toggleTarget?.is_active ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan'}
      />
    </div>
  );
}

export function AdminMediaPartnerCreatePage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [name, setName] = useState('Suara Teluk Palu Online');
  const [description, setDescription] = useState(
    'Media pemberitaan daring yang berfokus pada informasi pembangunan daerah, layanan publik, dan kegiatan Pemerintah Kota Palu.'
  );
  const [websiteUrl, setWebsiteUrl] = useState('https://suaratelukpalu.id');
  const [email, setEmail] = useState('redaksi@suaratelukpalu.id');
  const [phone, setPhone] = useState('+62 451 421900');
  const [address, setAddress] = useState(
    'Jl. Moh. Yamin No. 48, Kel. Tatura Utara, Kec. Palu Selatan, Kota Palu'
  );
  const [isActive, setIsActive] = useState(true);
  const [selectedCats, setSelectedCats] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ data: CategoryRecord[] }>('/admin/categories')
      .then((res) => {
        setCategories(res.data);
        if (res.data.length > 0) {
          setSelectedCats((prev) => (prev.length > 0 ? prev : [res.data[0].id]));
        }
      })
      .catch(() => {});
  }, []);

  const toggleCat = (id: number) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCats.length === 0) {
      showToast('Pilih minimal satu kategori media.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: MediaPartnerRecord }>('/admin/media-partners', {
        method: 'POST',
        body: {
          name,
          description,
          website_url: websiteUrl,
          email,
          phone,
          address,
          is_active: isActive,
          category_ids: selectedCats,
        },
      });
      showToast(`Media Partner "${res.data.name}" berhasil ditambahkan.`, 'success');
      navigate(`/admin/media-partners/${res.data.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan Media Partner.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <Link
        to="/admin/media-partners"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Kembali ke Daftar Media Partner</span>
      </Link>

      <PageHeader
        title="Tambah Media Partner Baru"
        description="Daftarkan entitas media baru ke basis data operasional Diskominfosantik Kota Palu."
      />

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="sm:col-span-2">
            <label htmlFor="mp-name" className="block text-xs font-semibold text-[#0F1E33]/85">
              Nama Resmi Media Partner
            </label>
            <input
              id="mp-name"
              type="text"
              required
              minLength={3}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Sulteng Raya Online"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          <div>
            <label htmlFor="mp-website" className="block text-xs font-semibold text-[#0F1E33]/85">
              Website Resmi
            </label>
            <input
              id="mp-website"
              type="url"
              required
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          <div>
            <label htmlFor="mp-email" className="block text-xs font-semibold text-[#0F1E33]/85">
              Email Redaksi / Kerja Sama
            </label>
            <input
              id="mp-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="redaksi@media.id"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          <div>
            <label htmlFor="mp-phone" className="block text-xs font-semibold text-[#0F1E33]/85">
              Nomor Telepon
            </label>
            <input
              id="mp-phone"
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(0451) 421000"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2.5 text-sm text-[#0F1E33] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-[#CBD5E1] accent-[#0B2545]"
              />
              <span>Tampilkan sebagai Media Partner Aktif di publik</span>
            </label>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="mp-address" className="block text-xs font-semibold text-[#0F1E33]/85">
              Alamat Redaksi
            </label>
            <input
              id="mp-address"
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Jl. ..., Kota Palu, Sulawesi Tengah"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="mp-desc" className="block text-xs font-semibold text-[#0F1E33]/85">
              Deskripsi Media
            </label>
            <textarea
              id="mp-desc"
              rows={3}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Uraikan ruang lingkup pemberitaan dan layanan publikasi media..."
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs font-semibold text-[#0F1E33]/85 mb-2">
              Kategori Media (pilih minimal 1)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {categories.map((cat) => (
                <label
                  key={cat.id}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 border border-[#E2E8F0] rounded-xl text-sm text-[#0F1E33] hover:bg-[#F6F9FD] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedCats.includes(cat.id)}
                    onChange={() => toggleCat(cat.id)}
                    className="rounded border-[#CBD5E1] accent-[#0B2545]"
                  />
                  <span>{cat.name}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-[#E8EEF5] flex items-center justify-end gap-3">
          <Link
            to="/admin/media-partners"
            className="px-5 py-2.5 text-sm font-semibold text-[#0F1E33] border border-[#E2E8F0] rounded-md hover:bg-[#EFF4FA]"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Media Partner'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface DetailedPartner extends MediaPartnerRecord {
  linked_users: Array<{
    id: number;
    name: string;
    email: string;
    is_active: number;
    role_name: string;
    position_title: string | null;
  }>;
  submissions: Array<{
    id: number;
    status: string;
    submitted_at: string | null;
    period_name: string;
    period_status: string;
  }>;
}

export function AdminMediaPartnerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [partner, setPartner] = useState<DetailedPartner | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [selectedCats, setSelectedCats] = useState<number[]>([]);

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  useEffect(() => {
    if (!id) return;
    Promise.all([
      apiRequest<{ data: DetailedPartner }>(`/admin/media-partners/${id}`),
      apiRequest<{ data: CategoryRecord[] }>('/admin/categories'),
    ])
      .then(([pRes, cRes]) => {
        const p = pRes.data;
        setPartner(p);
        setCategories(cRes.data);
        setName(p.name);
        setDescription(p.description);
        setWebsiteUrl(p.website_url);
        setEmail(p.email);
        setPhone(p.phone);
        setAddress(p.address);
        setIsActive(p.is_active);
        setSelectedCats(p.categories.map((c) => c.id));
      })
      .catch((err) => showToast(err.message || 'Gagal memuat detail.', 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    try {
      await apiRequest(`/admin/media-partners/${id}`, {
        method: 'PATCH',
        body: {
          name,
          description,
          website_url: websiteUrl,
          email,
          phone,
          address,
          is_active: isActive,
          category_ids: selectedCats,
        },
      });
      showToast('Perubahan profil resmi Media Partner berhasil disimpan.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui data.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;
  if (!partner) {
    return (
      <EmptyState
        title="Media Partner tidak ditemukan"
        description="Data Media Partner yang dimaksud tidak tersedia."
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/admin/media-partners"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A6B82] hover:text-[#0B2545]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Daftar Media Partner</span>
        </Link>
        {partner.is_active && (
          <Link
            to={`/media-partners/${partner.slug}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
          >
            <span>Lihat halaman publik</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      <PageHeader
        title={partner.name}
        description={`Slug: ${partner.slug} · Terakhir diperbarui ${formatDateId(partner.updated_at)}`}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-4"
        >
          <h2 className="font-display font-bold text-base text-[#0F1E33]">
            Identitas Resmi Media
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="edit-name" className="block text-xs font-semibold text-[#0F1E33]/85">
                Nama Media
              </label>
              <input
                id="edit-name"
                type="text"
                disabled={!canManage}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
              />
            </div>
            <div>
              <label htmlFor="edit-web" className="block text-xs font-semibold text-[#0F1E33]/85">
                Website Resmi
              </label>
              <input
                id="edit-web"
                type="url"
                disabled={!canManage}
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
              />
            </div>
            <div>
              <label htmlFor="edit-email" className="block text-xs font-semibold text-[#0F1E33]/85">
                Email Resmi
              </label>
              <input
                id="edit-email"
                type="email"
                disabled={!canManage}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
              />
            </div>
            <div>
              <label htmlFor="edit-phone" className="block text-xs font-semibold text-[#0F1E33]/85">
                Nomor Telepon
              </label>
              <input
                id="edit-phone"
                type="text"
                disabled={!canManage}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-sm text-[#0F1E33]">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#0B2545]"
                />
                <span>Status Aktif</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="edit-address"
                className="block text-xs font-semibold text-[#0F1E33]/85"
              >
                Alamat Redaksi
              </label>
              <input
                id="edit-address"
                type="text"
                disabled={!canManage}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="edit-desc" className="block text-xs font-semibold text-[#0F1E33]/85">
                Deskripsi
              </label>
              <textarea
                id="edit-desc"
                rows={3}
                disabled={!canManage}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
              />
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold text-[#0F1E33]/85 mb-2">Kategori</p>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 border border-[#E2E8F0] rounded-md text-xs text-[#0F1E33] hover:bg-[#F6F9FD]"
                  >
                    <input
                      type="checkbox"
                      disabled={!canManage}
                      checked={selectedCats.includes(cat.id)}
                      onChange={() =>
                        setSelectedCats((prev) =>
                          prev.includes(cat.id)
                            ? prev.filter((x) => x !== cat.id)
                            : [...prev, cat.id]
                        )
                      }
                      className="accent-[#0B2545]"
                    />
                    <span>{cat.name}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {canManage && (
            <div className="pt-4 border-t border-[#E8EEF5] flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          )}
        </form>

        <div className="space-y-6">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-[#0F1E33]">
                Akun Pengguna Terhubung
              </h2>
              <Link
                to="/admin/users"
                className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
              >
                Kelola akun
              </Link>
            </div>
            {partner.linked_users.length === 0 ? (
              <p className="text-xs text-[#5A6B82]">Belum ada akun login yang dihubungkan.</p>
            ) : (
              <ul className="divide-y divide-[#E8EEF5] text-xs">
                {partner.linked_users.map((u) => (
                  <li key={u.id} className="py-2.5">
                    <p className="font-semibold text-[#0F1E33]">{u.name}</p>
                    <p className="text-[#5A6B82]">{u.email}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-3">
            <h2 className="font-display font-bold text-sm text-[#0F1E33]">Riwayat LPJ Media</h2>
            {partner.submissions.length === 0 ? (
              <p className="text-xs text-[#5A6B82]">Belum ada riwayat pengiriman LPJ.</p>
            ) : (
              <ul className="divide-y divide-[#E8EEF5] text-xs">
                {partner.submissions.map((s) => (
                  <li key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                    <Link
                      to={`/admin/lpj-submissions/${s.id}`}
                      className="font-semibold text-[#0F1E33] hover:text-[#0B2545] truncate"
                    >
                      {s.period_name}
                    </Link>
                    <StatusBadge status={s.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
