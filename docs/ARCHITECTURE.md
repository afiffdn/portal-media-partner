# Arsitektur Sistem — Portal Media Partner Kota Palu

## 1. Laporan Phase 0 — Discovery & Preflight Environment

Pemeriksaan lingkungan runtime Google AI Studio dijalankan secara nyata sebelum implementasi kode:

| Komponen Lingkungan | Hasil Pemeriksaan Nyata | Implikasi Arsitektur |
| :--- | :--- | :--- |
| **Node.js** | `v22.23.5` (dengan dukungan native `node:sqlite`) | Mendukung Better Auth v1.x, Express 4, TypeScript, dan SQLite native tanpa kompilasi C++ |
| **npm** | `10.9.9` | Manajemen dependensi penuh tersedia |
| **Framework Starter AI Studio** | Vite 8 + React 19 + TypeScript + Tailwind CSS 4 + Express 4 (`port 3000`) | Container preview menjalankan dev server Node/Vite pada port 3000 |
| **PHP / Composer / Laravel** | **Tidak tersedia** (`php: not found`, `composer: not found`) | Backend Laravel tidak dapat dieksekusi langsung di dalam container AI Studio |
| **MySQL Server** | **Tidak tersedia** (`mysql: not found`) | Daemon MySQL tidak aktif di container; digunakan SQLite relasional terpisah di runtime preview dengan DDL/Migrasi MySQL siap produksi |
| **Better Auth + JWT/JWKS** | **Tersedia & Terverifikasi** (`better-auth`, `better-auth/plugins` `jwt()` & `bearer()`, `better-auth/node` `toNodeHandler`, `jose`) | Autentikasi asli Better Auth berjalan penuh dengan hashing `scrypt`, session DB terpisah, `/api/auth/token`, dan `/api/auth/jwks` |
| **Referensi Eksternal Skill** | Ringkasan dokumentasi resmi Better Auth, UI UX Pro Max, Anti-Slop, dan Cloudflare Security Audit diakses via pencarian web; CLI/sandbox khusus Cloudflare & UI UX Pro Max CLI tidak terpasang di container | Metodologi desain, aturan Anti-Slop, dan audit keamanan berbasis bukti kode diterapkan secara disiplin tanpa mengklaim eksekusi CLI/sandbox yang tidak tersedia |

---

## 2. Keputusan Arsitektur (Target Produksi vs Runtime AI Studio)

Agar aplikasi **100% dapat dijalankan, diuji end-to-end, dan diaudit di AI Studio** sekaligus **siap diimplementasikan ke arsitektur target produksi (Next.js App Router + Better Auth + Laravel `/api/v1` + MySQL)**, struktur dibangun dengan pemisahan *trust boundary* yang identik:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Browser (React 19 SPA / Target Produksi: Next.js App Router)                 │
│  - Public Portal (/ , /media-partners , /about , /login)                     │
│  - Admin Workspace (/admin/*)                                                │
│  - Media Partner Workspace (/media/*)                                        │
│  - Service Layer terpisah (src/services/api.ts) memakai LARAVEL_API_BASE_URL │
│  - Zero localStorage token; zero BETTER_AUTH_SECRET di browser               │
└───────────────┬─────────────────────────────────────────┬────────────────────┘
                │ 1. Auth (HttpOnly Cookie / In-Memory)   │ 2. API Requests (/api/v1/*)
                ▼                                         ▼
┌────────────────────────────────────┐   ┌─────────────────────────────────────┐
│ Better Auth Service (/api/auth/*)  │   │ Business API Layer (/api/v1/*)      │
│  - Password hashing: scrypt        │   │  (Runtime: Express + Zod + Policies │
│  - Session management & revocation │   │   Produksi: Laravel 11 REST API)    │
│  - JWT Plugin (/api/auth/token)    │◄──┤  - Verifikasi JWT via JWKS (jose)   │
│  - JWKS Endpoint (/api/auth/jwks)  │   │    atau session server-side         │
│  - Rate limiting login             │   │  - Validasi iss, aud, sub, exp, alg │
│                                    │   │  - Mapping sub -> users internal    │
│  [DB 1: data/auth.sqlite]          │   │  - RBAC + Media Partner Isolation   │
│  (Produksi: MySQL palu_media_auth) │   │  - Private File Storage (non-public)│
└────────────────────────────────────┘   │  - Activity Audit Logs              │
                                         │                                     │
                                         │  [DB 2: data/portal_business.sqlite]│
                                         │  (Produksi: MySQL palu_media_portal)│
                                         └─────────────────────────────────────┘
```

### Pemisahan Database Identitas dan Bisnis
1. **Database Autentikasi (`data/auth.sqlite` -> produksi `palu_media_auth` MySQL)**: Dikelola eksklusif oleh Better Auth (`user`, `session`, `account`, `verification`, `jwks`). Password hash `scrypt` hanya tersimpan di sini, tidak pernah diduplikasi ke tabel bisnis.
2. **Database Operasional (`data/portal_business.sqlite` -> produksi `palu_media_portal` MySQL)**: Menyimpan 18 tabel bisnis (`roles`, `users`, `categories`, `media_partners`, `category_media_partner`, `media_partner_users`, `activity_logs`, `settings`, `lpj_periods`, `lpj_period_media`, `lpj_types`, `lpj_period_requirements`, `lpj_submissions`, `lpj_submission_items`, `lpj_submission_item_versions`, `lpj_files`, `lpj_reviews`, `notifications`). Tabel `users` menyimpan `auth_user_id` sebagai tautan ke identitas Better Auth tanpa kolom password.

---

## 3. Alur Integrasi Better Auth <-> Business API (Laravel / Express `/api/v1`)

1. Pengguna masuk melalui `/login` memanggil `POST /api/auth/sign-in/email` milik Better Auth.
2. Better Auth memverifikasi hash `scrypt`, membuat sesi tersimpan di database autentikasi, dan mengirim cookie `HttpOnly` (serta dukungan header bearer dalam memori JS apabila dijalankan dalam iframe lintas-situs).
3. Ketika berkomunikasi dengan layanan eksternal (Laravel `/api/v1`), BFF/server memperoleh JWT berumur pendek dari Better Auth (`/api/auth/token`).
4. Backend `/api/v1` memverifikasi tanda tangan kriptografis JWT menggunakan kunci publik dari JWKS (`/api/auth/jwks`) dengan library `jose` — memeriksa `signature`, `issuer`, `audience`, `subject`, `exp`, dan algoritma yang diizinkan (`EdDSA` / `RS256`).
5. Backend memetakan `sub` (`auth_user_id`) ke tabel `users` internal, memastikan status akun `is_active = 1`, lalu membaca `role` dari tabel `roles` dan relasi `media_partner_users` dari database bisnis.
6. **Aturan Wajib**: Role di klaim JWT atau request browser **tidak pernah dipercaya** sebagai sumber tunggal otorisasi. Setiap endpoint memeriksa Policy backend (RBAC + kepemilikan Media Partner).

---

## 4. Batasan Keamanan & Trust Boundaries

| Trust Boundary | Mekanisme Perlindungan |
| :--- | :--- |
| **Browser -> Better Auth** | Validasi origin terpercaya, login rate limiting, password hashing `scrypt`, tanpa registrasi publik bebas |
| **Browser -> Business API (`/api/v1`)** | Validasi skema ketat dengan `zod` (anti mass-assignment), proteksi akun nonaktif, verifikasi role & tenant ownership di server |
| **Upload / Download Dokumen LPJ** | Penyimpanan privat di luar direktori publik (`storage/private/lpj`), penamaan file acak UUID, validasi ekstensi + MIME + magic bytes + batas ukuran, pencegahan path traversal (`path.resolve` + prefix check), endpoint unduh terotorisasi per peran dan kepemilikan Media Partner |
| **Konfigurasi Secret** | `BETTER_AUTH_SECRET` dan konfigurasi sensitif hanya dibaca dari `process.env` di server (fallback in-memory 32-byte acak untuk dev); tidak pernah dikirim ke client bundle atau disimpan di `localStorage` |
