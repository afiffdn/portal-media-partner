import React from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/ui/Primitives';
import {
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from '../../components/motion/MotionPrimitives';

export function AboutPage() {
  const roles = [
    {
      title: 'Super Admin',
      desc: 'Mengelola seluruh akun, peran dan kebijakan akses, data Media Partner, seluruh periode LPJ, konfigurasi sistem, serta seluruh riwayat audit.',
    },
    {
      title: 'Admin Bidang PIKP',
      desc: 'Mengelola data Media Partner, kategori, akun operasional, pembuatan periode LPJ beserta snapshot target dan persyaratan, verifikasi dan persetujuan LPJ, serta pemberian izin keterlambatan.',
    },
    {
      title: 'Operator Verifikator',
      desc: 'Memeriksa kelengkapan berkas LPJ, memberikan catatan pemeriksaan awal, dan memantau progres pelaporan sesuai batas kewenangan operasional.',
    },
    {
      title: 'Media Partner',
      desc: 'Mengelola informasi kontak profil yang diizinkan, mengunggah beberapa dokumen berversi per jenis persyaratan LPJ, mengirim LPJ, serta menindaklanjuti catatan revisi secara terisolasi hanya untuk medianya sendiri.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-8 py-12 lg:py-16 space-y-12">
      <div>
        <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#133C6D] mb-2.5">
          Tentang Program
        </p>
        <PageHeader
          title="Tentang Program Media Partner Kota Palu"
          description="Penyelenggaraan kemitraan informasi publik dan tata kelola pelaporan pertanggungjawaban (LPJ) pada Diskominfosantik Kota Palu, Bidang PIKP."
        />
      </div>

      <ScrollReveal>
        <section className="space-y-4 text-sm sm:text-base text-[#5A6B82] leading-relaxed max-w-prose">
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1E33]">
            Tujuan Sistem
          </h2>
          <p>
            <strong className="font-semibold text-[#0F1E33]">
              Portal Media Partner Kota Palu
            </strong>{' '}
            dibangun untuk mendukung tugas Dinas Komunikasi, Informatika, Persandian dan Statistik
            Kota Palu (Diskominfosantik), khususnya Bidang Pengelolaan Informasi dan Komunikasi
            Publik (PIKP), dalam mengelola basis data mitra media serta memverifikasi Laporan
            Pertanggungjawaban (LPJ) publikasi secara terstruktur dan berkelanjutan lintas tahun
            anggaran.
          </p>
          <p>
            Seluruh catatan Media Partner, periode pelaporan, versi dokumen unggahan, catatan
            revisi, dan izin keterlambatan dikelola dalam basis data relasional tanpa perlu
            membangun ulang sistem setiap tahun.
          </p>
        </section>
      </ScrollReveal>

      <section className="border-t border-[#E2E8F0] pt-10 space-y-6">
        <ScrollReveal>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0F1E33]">
            Empat Peran Pengguna Terotorisasi
          </h2>
        </ScrollReveal>
        <StaggerGroup className="divide-y divide-[#E8EEF5] border border-[#E2E8F0] rounded-xl bg-white shadow-[0_8px_26px_rgba(11,37,69,0.045)] text-sm overflow-hidden">
          {roles.map((r, idx) => (
            <StaggerItem key={r.title}>
              <div className="p-6 grid grid-cols-1 sm:grid-cols-12 gap-3 hover:bg-[#F6F9FD] transition-colors">
                <dt className="sm:col-span-4 font-display font-bold text-lg text-[#0F1E33]">
                  <span className="font-mono text-xs font-bold text-[#D49600] mr-2.5">
                    0{idx + 1}
                  </span>
                  {r.title}
                </dt>
                <dd className="sm:col-span-8 text-[#5A6B82] leading-relaxed">{r.desc}</dd>
              </div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </section>

      <ScrollReveal>
        <section className="bg-[#0B2545] text-white rounded-2xl p-7 sm:p-10 space-y-4 shadow-[0_18px_46px_rgba(11,37,69,0.16)]">
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#F2B705]">
            Akses Terotorisasi
          </p>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
            Ketentuan Akses &amp; Pendaftaran
          </h2>
          <p className="text-sm sm:text-[15px] text-white/80 leading-relaxed max-w-prose">
            Portal ini tidak membuka pendaftaran akun publik secara bebas. Akun Media Partner maupun
            akun pengelola dibuat dan dihubungkan oleh Administrator Bidang PIKP Diskominfosantik
            Kota Palu setelah verifikasi administrasi kerja sama.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3.5">
            <Link
              to="/media-partners"
              className="px-6 py-2.5 text-[11px] font-bold tracking-[0.14em] uppercase text-[#0B2545] bg-[#F2B705] rounded-md hover:bg-[#DFA600] transition-colors active:scale-[0.985]"
            >
              Direktori Media Aktif
            </Link>
            <Link
              to="/login"
              className="px-6 py-2.5 text-[11px] font-bold tracking-[0.14em] uppercase text-[#F2B705] border border-[#F2B705] rounded-md hover:bg-[#F2B705]/15 transition-colors active:scale-[0.985]"
            >
              Masuk ke Portal
            </Link>
          </div>
        </section>
      </ScrollReveal>
    </div>
  );
}
