# Implementation Roadmap — Portal Media Partner Kota Palu

Dokumen ini merangkum peta jalan pengembangan bertahap sesuai standar operasional Diskominfosantik Kota Palu (Bidang PIKP):

| Phase | Ruang Lingkup | Status di Lingkungan AI Studio | Catatan Migrasi Produksi |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Discovery & Preflight Environment | **Selesai** | Verifikasi nyata Node 22, Better Auth, SQLite, ketiadaan PHP/Laravel & MySQL di container |
| **Phase 1** | Foundation, Design System (`DESIGN.md`), Layouts, Routing, Better Auth + JWT/JWKS, `.env.example`, Arsitektur | **Selesai** | Pada server produksi, pindahkan frontend SPA ke Next.js App Router dan arahkan adapter Better Auth ke `mysql2/promise` |
| **Phase 2** | Database ERD, 18 Tabel Bisnis + Pemisahan Auth DB, OpenAPI `/api/v1` Contract | **Selesai** | Jalankan migrasi Laravel Eloquent sesuai urutan di `docs/DATABASE_ERD.md` |
| **Phase 3** | Public Website (`/`, `/media-partners`, `/media-partners/:slug`, `/about`) terhubung ke database | **Selesai** | Terhubung ke `/api/v1/public/*` tanpa data hard-coded di UI |
| **Phase 4** | Admin Dashboard (Media Partner, Kategori, User, Role, Periode LPJ, Persyaratan, Target, Activity Logs, Settings) | **Selesai** | RBAC + backend policy aktif di seluruh endpoint `/api/v1/admin/*` |
| **Phase 5** | Media Partner Dashboard (Ringkasan, Profil, Periode LPJ, Riwayat Submission, Notifikasi) | **Selesai** | Isolasi tenant per `media_partner_users` diperiksa di server |
| **Phase 6** | Alur Kerja LPJ Penuh (Snapshot Target & Persyaratan, Multi-file Versioned Upload ke Private Storage, Submit, Review, Revisi, Approval, Izin Keterlambatan) | **Selesai** | Mendukung upload multi-file per batch/versi tanpa menimpa versi lama |
| **Phase 7** | Security Audit (`docs/SECURITY_AUDIT.md`) | **Selesai (Scope Lokal)** | Pemeriksaan source code, unit test RBAC/isolasi, audit dependensi; verifikasi sandbox eksternal Cloudflare ditandai `needs_validation` |
| **Phase 8** | Final Quality Assurance (`node:test`, `compile_applet`, `lint_applet`, Playwright Browser Review, Anti-Slop Delivery Gate) | **Selesai** | Laporan bukti nyata didokumentasikan di `docs/ANTI_SLOP_GATE.md` dan `docs/SECURITY_AUDIT.md` |
