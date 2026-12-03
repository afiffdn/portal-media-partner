# DESIGN.md — Pedoman Visual Portal Media Partner Kota Palu

**Instansi:** Dinas Komunikasi, Informatika, Persandian dan Statistik Kota Palu (Diskominfosantik) — Bidang Pengelolaan Informasi dan Komunikasi Publik (PIKP)  
**Karakter Desain:** *Modern Government Digital Service — Professional, Clear, Trustworthy, and Human-Centered.*

---

## 1. Prinsip Desain & Disiplin Anti-Slop

Pedoman ini disusun mengikuti metodologi *UI UX Pro Max* dan *Anti-Slop (Mode During)* untuk memastikan antarmuka terasa seperti sistem layanan publik modern buatan tim produk profesional:

1. **Hierarki Informasi Jelas**: Satu titik fokus utama per layar; hindari tumpukan kartu berlapis (*cards within cards*). Gunakan garis pembatas tipis (`1px solid #E2E8F0`), ruang kosong terukur, dan tabel data yang rapi.
2. **Bebas Dekorasi Kosong**: Tidak ada gradien biru-ungu generik, tidak ada titik status berkedip (*pulsing dots*), tidak ada garis aksen kiri tebal (`border-l-4`), tidak ada header bergaya komentar kode (`// 01`), dan tidak ada tombol yang tidak berfungsi.
3. **Disiplin Metadata Tanpa Pill Berlebih (*Zero-Pill Discipline*)**: Metadata statis (kategori, tanggal, jumlah dokumen, periode) ditampilkan sebagai teks bersih dengan pemisah tipografis (`·`). Status verifikasi selalu memadukan warna semantik lembut dengan label teks eksplisit agar aksesibel bagi pengguna buta warna.
4. **Identitas Visual Netral**: Tidak menggunakan lambang/logo resmi Pemerintah Kota Palu yang tidak diberikan secara resmi. Portal memakai monogram tipografis netral (*PMP — Portal Media Partner Kota Palu*) sampai aset logo resmi ditetapkan oleh Diskominfosantik.
5. **Keterbacaan & Aksesibilitas (WCAG AA)**: Rasio kontras minimal `4.5:1` untuk teks normal dan `3:1` untuk teks besar, fokus keyboard terlihat jelas (`focus-visible`), target sentuh minimal `40px` (`44px` pada mobile), serta menghormati `prefers-reduced-motion`.

---

## 2. Sistem Warna (Proporsi 60-30-10)

| Peran | Token | Hex | Penggunaan |
| :--- | :--- | :--- | :--- |
| **60% Kanvas Netral** | `--color-civic-canvas` | `#F8FAFC` | Latar belakang utama halaman & ruang kerja |
| **60% Permukaan Utama** | `--color-civic-surface` | `#FFFFFF` | Panel tabel, formulir, header, dan sidebar |
| **30% Teks Utama** | `--color-civic-ink` | `#0F172A` | Judul, label penting, isi sel tabel |
| **30% Teks Sekunder** | `--color-civic-slate` | `#334155` | Paragraf bacaan, keterangan formulir |
| **30% Teks Redup** | `slate-500` | `#64748B` | Metadata, breadcrumb, caption tabel |
| **30% Garis Pemisah** | `--color-civic-border` | `#E2E8F0` | Garis batas tabel, divider 1px, input border |
| **10% Aksen Utama** | `--color-civic-navy` | `#0E3A5D` | Tombol aksi utama, tautan aktif, fokus |
| **Aksen Hover** | `--color-civic-navy-hover` | `#0A2B46` | Hover tombol aksi utama |
| **Semantik Sukses** | `emerald-700` | `#15803D` | Disetujui (*approved*), Media Aktif |
| **Semantik Peringatan** | `amber-700` | `#B45309` | Perlu Revisi (*revision_required*), Terjadwal |
| **Semantik Bahaya** | `red-700` | `#B91C1C` | Ditolak (*rejected*), Batas Waktu Lewat |
| **Semantik Informasi** | `sky-800` | `#075985` | Dikirim (*submitted*), Sedang Ditinjau (*under_review*) |

---

## 3. Sistem Tipografi (Aturan 2+1 Font)

1. **Display & Judul (`Plus Jakarta Sans`)**: Bobot `600` dan `700`, `text-wrap: balance` pada judul utama agar tidak ada kata tunggal yatim (*orphan words*).
2. **Teks Bacaan & Antarmuka (`Public Sans`)**: Bobot `400`, `500`, `600` — dirancang khusus untuk keterbacaan dokumen layanan publik pada ukuran `14px–16px` (`leading-relaxed`, panjang baris maksimal `65–75ch`).
3. **Data Numerik & Kode (`IBM Plex Mono` + `tabular-nums`)**: Digunakan khusus untuk angka statistik, nomor versi dokumen (`v1`, `v2`), tanggal deadline, slug, dan ID audit log agar kolom angka sejajar vertikal.

### Skala Tipografi
- **Hero Display**: `clamp(2rem, 3.5vw, 3rem)`, `font-semibold`, `tracking-tight`, `leading-[1.15]`
- **Judul Halaman (H1 Dashboard)**: `1.5rem` (`24px`), `font-semibold`, `tracking-tight`
- **Judul Seksi (H2)**: `1.125rem` (`18px`), `font-semibold`
- **Body**: `0.9375rem` (`15px`) publik / `0.875rem` (`14px`) dashboard
- **Metadata / Tabel Header**: `0.75rem` (`12px`), `font-medium`, tanpa penulisan kapital penuh berlebihan (*no all-caps shouting*)

---

## 4. Arsitektur Layout & Navigasi

### A. Area Publik (`/`, `/media-partners`, `/media-partners/:slug`, `/about`, `/login`)
- **Top Bar 3 Zona**:
  1. Kiri: Wordmark 1 baris (`Portal Media Partner Kota Palu`)
  2. Tengah: 3–4 tautan navigasi 1 baris (`Beranda`, `Direktori Media`, `Tentang Program`)
  3. Kanan: 1 tombol aksi utama (`Masuk Portal`) atau tautan kembali ke Dashboard jika sesi aktif
- **Kontainer**: Maksimal `1200px` (`max-w-6xl mx-auto px-4 sm:px-6 lg:px-8`).

### B. Area Admin (`/admin/*`) & Media Partner (`/media/*`)
- **Sidebar tetap (`256px` desktop, drawer responsif pada mobile/tablet)** dengan pengelompokan menu fungsional yang jelas.
- **Top Header Kontekstual**: Breadcrumb navigasi di kiri, identitas pengguna + peran + tombol keluar yang dapat diakses cepat di kanan.
- **Kepadatan Data**: Baris tabel `44px–52px`, rata kiri untuk teks, rata kanan untuk angka tabular, dilengkapi pencarian, filter, pagination, empty state, loading skeleton, serta dialog konfirmasi untuk tindakan berisiko.

---

## 5. Daftar Komponen Reusable (`src/components/ui/`)

- `PublicLayout`, `DashboardLayout` (Sidebar, Topbar, Breadcrumb)
- `PageHeader` (judul, deskripsi singkat, maksimal 1–2 aksi utama)
- `StatStrip` (strip metrik datar dengan pembatas garis 1px, bukan kartu menumpuk)
- `DataTable` & `Pagination` (pencarian, filter, empty state, loading skeleton)
- `StatusBadge` (indikator teks + ikon kecil semantik, konsisten dengan enum backend)
- `Modal` & `ConfirmDialog` (aksesibel dengan penutupan Escape dan fokus terjaga)
- `ToastProvider` (umpan balik sukses/error yang halus, durasi terukur)
- `FileUploader` (drag-and-drop / pemilih multi-file dengan validasi ukuran & format di klien dan server)
- `Timeline` (riwayat review, versi dokumen, dan jejak audit)
- `MediaMonogram` (identitas visual netral berbasis inisial media)

---

## 6. Kebijakan Gerak & Transisi
- Interaksi rutin (`hover`, `focus`, buka modal/drawer): `150ms–200ms` dengan kurva `cubic-bezier(0.16, 1, 0.3, 1)`.
- Hanya menganimasikan `opacity` dan `transform` (compositor-only).
- Seluruh konten kritikal langsung dapat dibaca tanpa menunggu animasi scroll.
