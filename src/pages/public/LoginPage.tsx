import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Lock,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import { generateStrongDefaultPassword } from '../../utils/passwordGen';
import { dropdownVariants } from '../../lib/motion';

interface BootstrapStatus {
  needs_bootstrap: boolean;
  auth_users_count: number;
  jwks_ready: boolean;
}

interface CreatedAccountInfo {
  email: string;
  role: string;
  label: string;
}

export function LoginPage() {
  const { user, signIn } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [bootstrapStatus, setBootstrapStatus] = useState<BootstrapStatus | null>(null);
  const [checkingBootstrap, setCheckingBootstrap] = useState(true);

  const [email, setEmail] = useState('superadmin@palukota.go.id');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [initialGeneratedPassword] = useState(() => generateStrongDefaultPassword(14));
  const [setupName, setSetupName] = useState('Super Admin Diskominfosantik');
  const [setupEmail, setSetupEmail] = useState('superadmin@palukota.go.id');
  const [setupPassword, setSetupPassword] = useState(initialGeneratedPassword);
  const [setupConfirm, setSetupConfirm] = useState(initialGeneratedPassword);
  const [showSetupPassword, setShowSetupPassword] = useState(true);
  const [includeRoles, setIncludeRoles] = useState(true);
  const [createdAccounts, setCreatedAccounts] = useState<CreatedAccountInfo[]>([]);

  const handleRegenerateSetupPassword = () => {
    const next = generateStrongDefaultPassword(14);
    setSetupPassword(next);
    setSetupConfirm(next);
    setShowSetupPassword(true);
  };

  const handleCopyPassword = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast('Kata sandi disalin ke papan klip.', 'info');
    } catch {
      showToast('Salin kata sandi secara manual dari kolom input.', 'info');
    }
  };

  useEffect(() => {
    if (user) {
      navigate(user.role_code === 'media_partner' ? '/media/dashboard' : '/admin/dashboard', {
        replace: true,
      });
    }
  }, [user, navigate]);

  useEffect(() => {
    apiRequest<BootstrapStatus>('/auth/bootstrap-status')
      .then((res) => setBootstrapStatus(res))
      .catch(() =>
        setBootstrapStatus({ needs_bootstrap: false, auth_users_count: 0, jwks_ready: false })
      )
      .finally(() => setCheckingBootstrap(false));
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (setupPassword.length < 10) {
      setErrorMsg('Kata sandi minimal 10 karakter demi keamanan akun instansi.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; accounts: CreatedAccountInfo[] }>(
        '/auth/bootstrap',
        {
          method: 'POST',
          body: {
            name: setupName,
            email: setupEmail,
            password: setupPassword,
            include_role_accounts: includeRoles,
          },
        }
      );
      setCreatedAccounts(res.accounts);
      setEmail(setupEmail);
      setPassword(setupPassword);
      setBootstrapStatus({
        needs_bootstrap: false,
        auth_users_count: res.accounts.length,
        jwks_ready: true,
      });
      showToast('Aktivasi Super Admin berhasil. Silakan klik Masuk ke Portal.', 'success');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyelesaikan aktivasi awal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }
    setSubmitting(true);
    try {
      const profile = await signIn(email, password);
      showToast(`Selamat datang, ${profile.name}.`, 'success');
      navigate(
        profile.role_code === 'media_partner' ? '/media/dashboard' : '/admin/dashboard',
        { replace: true }
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Autentikasi gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-5 sm:px-6 py-14 sm:py-20">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-9 shadow-[0_18px_45px_rgba(11,37,69,0.08)]">
        <div className="flex items-center gap-2.5 text-[#133C6D]">
          <span className="w-8 h-8 rounded-md bg-[#EFF4FA] border border-[#DCE4EF] flex items-center justify-center shrink-0">
            {bootstrapStatus?.needs_bootstrap ? (
              <ShieldCheck className="w-4 h-4 text-[#133C6D]" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4 text-[#133C6D]" aria-hidden="true" />
            )}
          </span>
          <span className="text-[11px] font-bold tracking-[0.16em] uppercase">
            {bootstrapStatus?.needs_bootstrap
              ? 'Aktivasi Awal Sistem (Satu Kali)'
              : 'Autentikasi Better Auth'}
          </span>
        </div>

        <h1 className="mt-4 font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-[#0F1E33]">
          {bootstrapStatus?.needs_bootstrap
            ? 'Tetapkan Akun Super Admin'
            : 'Masuk Portal Media Partner'}
        </h1>
        <p className="mt-2 text-sm text-[#5A6B82] leading-relaxed">
          {bootstrapStatus?.needs_bootstrap
            ? 'Nilai awal sudah diisi otomatis (dapat diubah kapan saja). Klik aktivasi untuk memulai — formulir ini terkunci otomatis setelah digunakan.'
            : 'Masuk menggunakan akun resmi Diskominfosantik atau akun Media Partner terdaftar.'}
        </p>

        <AnimatePresence>
          {errorMsg && (
            <motion.div
              key="login-error-alert"
              variants={dropdownVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-900"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {createdAccounts.length > 0 && (
            <motion.div
              key="bootstrap-success-box"
              variants={dropdownVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="mt-5 rounded-lg border border-[#DCE4EF] bg-[#EFF4FA] p-4 text-xs text-[#0F1E33] space-y-2"
            >
              <div className="flex items-center gap-1.5 font-semibold text-[#0B2545]">
                <CheckCircle2 className="w-4 h-4 text-[#133C6D]" aria-hidden="true" />
                <span>Akun berhasil diaktivasi (klik email untuk memilih peran):</span>
              </div>
              <ul className="space-y-1 font-mono text-[11px]">
                {createdAccounts.map((acc) => (
                  <li key={acc.email} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEmail(acc.email)}
                      className="text-left underline text-[#1D63B8] hover:text-[#0B2545]"
                    >
                      {acc.email}
                    </button>
                    <span className="font-sans text-[#5A6B82]">{acc.label}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>

        {checkingBootstrap ? (
          <div className="mt-6 h-40 rounded-lg civic-shimmer" />
        ) : bootstrapStatus?.needs_bootstrap ? (
          <form onSubmit={handleBootstrap} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="setup-name"
                className="block text-xs font-semibold text-[#0F1E33]"
              >
                Nama Lengkap Pengelola
              </label>
              <input
                id="setup-name"
                type="text"
                required
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-md focus:bg-white focus:outline-none focus:border-[#1D63B8]"
              />
            </div>

            <div>
              <label
                htmlFor="setup-email"
                className="block text-xs font-semibold text-[#0F1E33]"
              >
                Email Super Admin
              </label>
              <input
                id="setup-email"
                type="email"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-md focus:bg-white focus:outline-none focus:border-[#1D63B8]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="setup-password"
                  className="block text-xs font-semibold text-[#0F1E33] whitespace-nowrap"
                >
                  Kata Sandi Awal
                </label>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyPassword(setupPassword)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5A6B82] hover:text-[#0B2545] whitespace-nowrap"
                  >
                    <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Salin</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerateSetupPassword}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D63B8] hover:text-[#0B2545] hover:underline whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Acak Baru</span>
                  </button>
                </div>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="setup-password"
                  type={showSetupPassword ? 'text' : 'password'}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Masukkan kata sandi kuat"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-md focus:bg-white focus:outline-none focus:border-[#1D63B8]"
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword((v) => !v)}
                  aria-label={showSetupPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5A6B82] hover:text-[#0F1E33]"
                >
                  {showSetupPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#5A6B82]">
                Dibuat acak otomatis sebagai nilai awal — Anda dapat langsung pakai atau ganti sesuai
                keinginan.
              </p>
            </div>

            <div>
              <label
                htmlFor="setup-confirm"
                className="block text-xs font-semibold text-[#0F1E33]"
              >
                Konfirmasi Kata Sandi
              </label>
              <input
                id="setup-confirm"
                type={showSetupPassword ? 'text' : 'password'}
                required
                minLength={10}
                autoComplete="new-password"
                value={setupConfirm}
                onChange={(e) => setSetupConfirm(e.target.value)}
                placeholder="Ulangi kata sandi"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-md focus:bg-white focus:outline-none focus:border-[#1D63B8]"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#5A6B82] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={includeRoles}
                onChange={(e) => setIncludeRoles(e.target.checked)}
                className="mt-0.5 rounded border-[#CBD5E1] accent-[#0B2545]"
              />
              <span>
                Sekaligus inisialisasi akun uji peran (Admin PIKP, Operator, dan 2 akun Media
                Partner) menggunakan kata sandi yang sama agar seluruh alur RBAC dapat diverifikasi.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-5 text-[11px] font-bold tracking-[0.14em] uppercase text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors shadow-[0_6px_18px_rgba(11,37,69,0.2)] disabled:opacity-50"
            >
              {submitting ? 'Mengaktivasi...' : 'Aktivasi Super Admin & Kunci Setup'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-[#0F1E33]"
              >
                Email Resmi
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@palukota.go.id"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-md focus:bg-white focus:outline-none focus:border-[#1D63B8]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-[#0F1E33]"
              >
                Kata Sandi
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#F8FAFC] text-[#0F1E33] border border-[#CBD5E1] rounded-md focus:bg-white focus:outline-none focus:border-[#1D63B8]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  aria-label={showLoginPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5A6B82] hover:text-[#0F1E33]"
                >
                  {showLoginPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-5 text-[11px] font-bold tracking-[0.14em] uppercase text-white bg-[#0B2545] rounded-md hover:bg-[#133C6D] transition-colors shadow-[0_6px_18px_rgba(11,37,69,0.2)] disabled:opacity-50"
            >
              {submitting ? 'Memverifikasi Sesi...' : 'Masuk ke Portal'}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-[#E8EEF5] text-xs text-[#5A6B82] space-y-1.5">
          <p>
            Pendaftaran akun publik dinonaktifkan. Pembuatan atau pemulihan akun dilakukan melalui
            Admin Bidang PIKP Diskominfosantik Kota Palu.
          </p>
          <p>
            <Link to="/" className="text-[#1D63B8] font-semibold hover:text-[#0B2545] hover:underline">
              Kembali ke Beranda Publik
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
