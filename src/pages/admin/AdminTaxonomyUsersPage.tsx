import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { generateStrongDefaultPassword } from '../../utils/passwordGen';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  EmptyState,
  formatDateTimeId,
  LoadingSkeleton,
  Modal,
  PageHeader,
  StatusBadge,
} from '../../components/ui/Primitives';
import type {
  ActivityLogRecord,
  CategoryRecord,
  MediaPartnerRecord,
  RoleCode,
  SystemSettingsMap,
} from '../../shared/types';

export function AdminCategoriesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('Media Komunitas Digital');
  const [description, setDescription] = useState(
    'Kanal informasi komunitas dan media digital lokal mitra Pemerintah Kota Palu.'
  );
  const [saving, setSaving] = useState(false);

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  const load = useCallback(() => {
    setLoading(true);
    apiRequest<{ data: CategoryRecord[] }>('/admin/categories')
      .then((res) => setCategories(res.data))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/categories', {
        method: 'POST',
        body: { name, description, is_active: true },
      });
      showToast('Kategori media berhasil ditambahkan.', 'success');
      setName('Media Komunitas Digital');
      setDescription(
        'Kanal informasi komunitas dan media digital lokal mitra Pemerintah Kota Palu.'
      );
      setModalOpen(false);
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menambah kategori.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (cat: CategoryRecord) => {
    try {
      await apiRequest(`/admin/categories/${cat.id}`, {
        method: 'PATCH',
        body: { is_active: !cat.is_active },
      });
      showToast(`Kategori ${cat.name} diperbarui.`, 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengelolaan Kategori Media"
        description="Klasifikasi jenis media yang tampil pada filter direktori publik dan pelaporan."
        actions={
          canManage && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Kategori</span>
            </button>
          )
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Nama Kategori</th>
                <th className="py-3.5 px-4">Slug</th>
                <th className="py-3.5 px-4">Deskripsi</th>
                <th className="py-3.5 px-4 text-right">Media Terkait</th>
                <th className="py-3.5 px-4">Status</th>
                {canManage && <th className="py-3.5 px-5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5 font-semibold text-[#0F1E33]">{cat.name}</td>
                  <td className="py-3.5 px-4 text-xs font-mono text-[#5A6B82]">{cat.slug}</td>
                  <td className="py-3.5 px-4 text-xs text-[#5A6B82] max-w-md">
                    {cat.description}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#0F1E33]/80">
                    {cat.active_media_count ?? 0}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={cat.is_active ? 'active' : 'inactive'} />
                  </td>
                  {canManage && (
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleActive(cat)}
                        className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
                      >
                        {cat.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Kategori Media">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="cat-name" className="block text-xs font-semibold text-[#0F1E33]/85">
              Nama Kategori
            </label>
            <input
              id="cat-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Media Komunitas Digital"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <label htmlFor="cat-desc" className="block text-xs font-semibold text-[#0F1E33]/85">
              Deskripsi
            </label>
            <textarea
              id="cat-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold border border-[#E2E8F0] rounded-md text-[#0F1E33] hover:bg-[#EFF4FA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  role_code: RoleCode;
  role_name: string;
  last_login_at: string | null;
  media_partners: Array<{ id: number; name: string }>;
}

export function AdminUsersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [partners, setPartners] = useState<MediaPartnerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('Admin Redaksi Mitra Media');
  const [email, setEmail] = useState('redaksi.mitra@media-palu.id');
  const [password, setPassword] = useState(() => generateStrongDefaultPassword(14));
  const [showPassword, setShowPassword] = useState(true);
  const [roleCode, setRoleCode] = useState<RoleCode>('media_partner');
  const [selectedMpIds, setSelectedMpIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';
  const isSuperAdmin = user?.role_code === 'super_admin';

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      apiRequest<{ data: AdminUserRow[] }>('/admin/users'),
      apiRequest<{ data: MediaPartnerRecord[] }>('/admin/media-partners'),
    ])
      .then(([uRes, mpRes]) => {
        setUsers(uRes.data);
        setPartners(mpRes.data);
        const firstActive = mpRes.data.find((m) => m.is_active) ?? mpRes.data[0];
        if (firstActive) {
          setSelectedMpIds((prev) => (prev.length > 0 ? prev : [firstActive.id]));
        }
      })
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: {
          name,
          email,
          password,
          role_code: roleCode,
          media_partner_ids: roleCode === 'media_partner' ? selectedMpIds : [],
        },
      });
      showToast('Akun pengguna berhasil dibuat dan didaftarkan ke Better Auth.', 'success');
      setModalOpen(false);
      setName('Admin Redaksi Mitra Media');
      setEmail('redaksi.mitra@media-palu.id');
      setPassword(generateStrongDefaultPassword(14));
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat akun.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (u: AdminUserRow) => {
    try {
      await apiRequest(`/admin/users/${u.id}`, {
        method: 'PATCH',
        body: { is_active: !u.is_active },
      });
      showToast(
        `Akun ${u.email} ${!u.is_active ? 'diaktifkan kembali' : 'dinonaktifkan dan sesinya dicabut'}.`,
        'success'
      );
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengelolaan Akun Pengguna"
        description="Akun dikelola terpusat melalui Better Auth tanpa pendaftaran publik. Menonaktifkan akun otomatis mencabut sesi login aktif."
        actions={
          canManage && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Buat Akun Pengguna</span>
            </button>
          )
        }
      />

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-5">Pengguna</th>
                <th className="py-3.5 px-4">Peran</th>
                <th className="py-3.5 px-4">Media Partner Terhubung</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Login Terakhir</th>
                {canManage && <th className="py-3.5 px-5 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-sm">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-5">
                    <p className="font-semibold text-[#0F1E33]">{u.name}</p>
                    <p className="text-xs text-[#5A6B82]">{u.email}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-semibold text-[#0B2545]">
                    {u.role_name}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#5A6B82]">
                    {u.media_partners.length > 0
                      ? u.media_partners.map((m) => m.name).join(', ')
                      : '—'}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={u.is_active ? 'active' : 'inactive'} />
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#5A6B82]">
                    {formatDateTimeId(u.last_login_at)}
                  </td>
                  {canManage && (
                    <td className="py-3.5 px-5 text-right">
                      {u.id !== user?.id && (isSuperAdmin || u.role_code !== 'super_admin') ? (
                        <button
                          type="button"
                          onClick={() => toggleStatus(u)}
                          className="text-xs font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                        >
                          {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      ) : (
                        <span className="text-xs text-[#5A6B82]/60">Terlindungi</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Akun Pengguna Baru">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="u-name" className="block text-xs font-semibold text-[#0F1E33]/85">
              Nama Lengkap
            </label>
            <input
              id="u-name"
              type="text"
              required
              minLength={3}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <label htmlFor="u-email" className="block text-xs font-semibold text-[#0F1E33]/85">
              Email Login
            </label>
            <input
              id="u-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            />
          </div>
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="u-pass" className="block text-xs font-semibold text-[#0F1E33]/85">
                Kata Sandi Awal (minimal 10 karakter)
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongDefaultPassword(14));
                  setShowPassword(true);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Acak Baru</span>
              </button>
            </div>
            <div className="relative mt-1.5">
              <input
                id="u-pass"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5A6B82] hover:text-[#0F1E33]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="u-role" className="block text-xs font-semibold text-[#0F1E33]/85">
              Peran (Role)
            </label>
            <select
              id="u-role"
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value as RoleCode)}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545]"
            >
              {isSuperAdmin && <option value="super_admin">Super Admin</option>}
              {isSuperAdmin && <option value="admin">Admin PIKP</option>}
              <option value="operator">Operator Verifikator</option>
              <option value="media_partner">Media Partner</option>
            </select>
          </div>
          {roleCode === 'media_partner' && (
            <div>
              <p className="text-xs font-semibold text-[#0F1E33]/85 mb-1.5">
                Hubungkan ke Media Partner
              </p>
              <div className="max-h-40 overflow-y-auto border border-[#E2E8F0] rounded-xl p-2.5 space-y-1 bg-[#F8FAFC]">
                {partners.map((mp) => (
                  <label
                    key={mp.id}
                    className="flex items-center gap-2 text-xs text-[#0F1E33] py-1"
                  >
                    <input
                      type="checkbox"
                      checked={selectedMpIds.includes(mp.id)}
                      onChange={() =>
                        setSelectedMpIds((prev) =>
                          prev.includes(mp.id) ? prev.filter((x) => x !== mp.id) : [...prev, mp.id]
                        )
                      }
                      className="accent-[#0B2545]"
                    />
                    <span>{mp.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E8EEF5]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold border border-[#E2E8F0] rounded-md text-[#0F1E33] hover:bg-[#EFF4FA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Buat Akun'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminRolesPage() {
  const [roles, setRoles] = useState<
    Array<{
      id: number;
      code: RoleCode;
      name: string;
      description: string;
      permissions: string[];
      users_count: number;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ data: typeof roles }>('/admin/roles')
      .then((res) => setRoles(res.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Peran dan Matriks Hak Akses (RBAC)"
        description="Seluruh kewenangan diperiksa di sisi server melalui backend Policy dan middleware otorisasi pada setiap permintaan API."
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)] overflow-hidden">
          {roles.map((r) => (
            <div key={r.id} className="p-6 space-y-3 hover:bg-[#F6F9FD] transition-colors">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-base text-[#0F1E33]">{r.name}</h2>
                  <p className="text-xs font-mono text-[#0B2545]">Kode peran: {r.code}</p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#5A6B82]">
                  {r.users_count} pengguna terdaftar
                </span>
              </div>
              <p className="text-sm text-[#5A6B82] leading-relaxed">{r.description}</p>
              <p className="text-xs text-[#5A6B82]">
                <strong className="font-semibold text-[#0F1E33]">Izin aktif: </strong>
                <span className="font-mono">{r.permissions.join(' · ')}</span>
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = actionFilter.trim() ? `?action=${encodeURIComponent(actionFilter.trim())}` : '';
    apiRequest<{ data: ActivityLogRecord[] }>(`/admin/activity-logs${qs}`)
      .then((res) => setLogs(res.data))
      .finally(() => setLoading(false));
  }, [actionFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Riwayat Aktivitas & Audit Log"
        description="Pencatatan tindakan penting sistem (login, perubahan data, periode LPJ, verifikasi, izin keterlambatan) tanpa menyimpan kata sandi atau token."
      />

      <div className="max-w-sm">
        <label htmlFor="log-filter" className="sr-only">
          Filter berdasarkan jenis aksi
        </label>
        <input
          id="log-filter"
          type="search"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter kode aksi (mis. lpj, auth, user)..."
          className="w-full px-4 py-2 text-sm bg-white text-[#0F1E33] placeholder:text-[#5A6B82]/65 border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#0B2545]"
        />
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : logs.length === 0 ? (
        <EmptyState
          title="Belum ada catatan aktivitas"
          description="Tidak ditemukan log aktivitas sesuai filter yang dimasukkan."
        />
      ) : (
        <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl bg-white shadow-[0_4px_20px_rgba(11,37,69,0.045)]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE4EF] bg-[#EFF4FA] text-[11px] font-bold tracking-[0.11em] uppercase text-[#0B2545]">
                <th className="py-3.5 px-4">Waktu</th>
                <th className="py-3.5 px-4">Aktor</th>
                <th className="py-3.5 px-4">Aksi</th>
                <th className="py-3.5 px-4">Ringkasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EEF5] text-xs">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-[#F6F9FD] transition-colors">
                  <td className="py-3.5 px-4 font-mono tabular-nums text-[#5A6B82] whitespace-nowrap">
                    {formatDateTimeId(log.created_at)}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#0F1E33]">{log.actor_email || 'Sistem'}</p>
                    <p className="text-[#5A6B82]">{log.actor_role || '—'}</p>
                  </td>
                  <td className="py-3.5 px-4 font-mono font-medium text-[#0B2545] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3.5 px-4 text-sm text-[#0F1E33]">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminSettingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [settings, setSettings] = useState<SystemSettingsMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const canManage = user?.role_code === 'super_admin' || user?.role_code === 'admin';

  useEffect(() => {
    apiRequest<{ data: SystemSettingsMap }>('/admin/settings')
      .then((res) => setSettings(res.data))
      .catch((err) => showToast(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      await apiRequest('/admin/settings', {
        method: 'PATCH',
        body: settings,
      });
      showToast('Pengaturan sistem berhasil disimpan.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) return <LoadingSkeleton rows={4} />;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Pengaturan Sistem & Kebijakan Upload"
        description="Konfigurasi identitas layanan dan batas unggahan dokumen LPJ yang dapat disesuaikan mengikuti ketentuan resmi Diskominfosantik Kota Palu."
      />

      <form
        onSubmit={handleSave}
        className="bg-white border border-[#E2E8F0] rounded-xl p-6 shadow-[0_4px_20px_rgba(11,37,69,0.045)] space-y-5"
      >
        <div>
          <label htmlFor="s-instansi" className="block text-xs font-semibold text-[#0F1E33]/85">
            Nama Instansi
          </label>
          <input
            id="s-instansi"
            type="text"
            disabled={!canManage}
            value={settings.instansi_nama}
            onChange={(e) => setSettings({ ...settings, instansi_nama: e.target.value })}
            className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
          />
        </div>

        <div>
          <label htmlFor="s-bidang" className="block text-xs font-semibold text-[#0F1E33]/85">
            Bidang Pengelola
          </label>
          <input
            id="s-bidang"
            type="text"
            disabled={!canManage}
            value={settings.bidang_nama}
            onChange={(e) => setSettings({ ...settings, bidang_nama: e.target.value })}
            className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="s-maxsize" className="block text-xs font-semibold text-[#0F1E33]/85">
              Batas Maksimal Ukuran File LPJ (MB)
            </label>
            <input
              id="s-maxsize"
              type="number"
              min={1}
              max={25}
              disabled={!canManage}
              value={settings.max_file_size_mb}
              onChange={(e) => setSettings({ ...settings, max_file_size_mb: e.target.value })}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
            />
          </div>
          <div>
            <label htmlFor="s-exts" className="block text-xs font-semibold text-[#0F1E33]/85">
              Ekstensi File Diizinkan (pisahkan koma)
            </label>
            <input
              id="s-exts"
              type="text"
              disabled={!canManage}
              value={settings.allowed_extensions}
              onChange={(e) => setSettings({ ...settings, allowed_extensions: e.target.value })}
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="s-announce" className="block text-xs font-semibold text-[#0F1E33]/85">
            Pengumuman Operasional Portal Publik
          </label>
          <textarea
            id="s-announce"
            rows={3}
            disabled={!canManage}
            value={settings.portal_announcement}
            onChange={(e) => setSettings({ ...settings, portal_announcement: e.target.value })}
            className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-xl focus:bg-white focus:outline-none focus:border-[#0B2545] disabled:bg-[#EFF4FA]"
          />
        </div>

        {canManage && (
          <div className="pt-4 border-t border-[#E8EEF5] flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
