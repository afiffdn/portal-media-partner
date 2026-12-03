-- =============================================================================
-- PORTAL MEDIA PARTNER KOTA PALU — Initial Idempotent Seed Data (MySQL 8.0+)
-- =============================================================================

SET NAMES utf8mb4;

INSERT IGNORE INTO `schema_migrations` (`version`, `description`) VALUES
  ('20261202_001_initial_portal_schema', 'Inisialisasi 18 tabel inti Portal Media Partner & LPJ Kota Palu'),
  ('20261202_002_production_indexes', 'Penambahan indeks produksi pada seluruh tabel relasional utama');

INSERT IGNORE INTO `roles` (`code`, `name`, `description`, `permissions_json`) VALUES
  (
    'super_admin',
    'Super Admin',
    'Kewenangan penuh atas seluruh akun, peran, kebijakan akses, Media Partner, periode LPJ, dan seluruh log audit.',
    JSON_ARRAY('users.manage','roles.manage','media_partners.manage','categories.manage','lpj_periods.manage','lpj_submissions.approve','late_permissions.grant','audit_logs.view_all','settings.manage')
  ),
  (
    'admin',
    'Admin PIKP',
    'Kewenangan operasional pengelolaan Media Partner, kategori, akun operator/media, periode LPJ, verifikasi, persetujuan, dan izin keterlambatan.',
    JSON_ARRAY('users.manage_operational','media_partners.manage','categories.manage','lpj_periods.manage','lpj_submissions.approve','late_permissions.grant','audit_logs.view_operational','settings.manage')
  ),
  (
    'operator',
    'Operator Verifikator',
    'Akses operasional terbatas untuk memeriksa dokumen LPJ, memberi catatan pemeriksaan, dan melihat data Media Partner serta laporan.',
    JSON_ARRAY('media_partners.view','lpj_periods.view','lpj_submissions.inspect','lpj_submissions.note')
  ),
  (
    'media_partner',
    'Media Partner',
    'Akses khusus mitra media untuk mengelola profil terbatas, melihat periode LPJ tertarget, mengunggah dokumen berversi, dan mengirim perbaikan.',
    JSON_ARRAY('media_profile.edit_contact','media_lpj.view_assigned','media_lpj.upload','media_lpj.submit')
  );

INSERT IGNORE INTO `settings` (`key`, `value`, `group_name`, `description`) VALUES
  ('instansi_nama', 'Dinas Komunikasi, Informatika, Persandian dan Statistik Kota Palu', 'instansi', 'Nama resmi perangkat daerah pengelola portal'),
  ('bidang_nama', 'Bidang Pengelolaan Informasi dan Komunikasi Publik (PIKP)', 'instansi', 'Unit kerja pelaksana kemitraan media'),
  ('alamat_kantor', 'Jl. Balai Kota Timur No. 1, Kel. Tanamodindi, Kec. Mantikulore, Kota Palu, Sulawesi Tengah 94111', 'instansi', 'Alamat resmi kantor Diskominfosantik Kota Palu'),
  ('email_kontak', 'pikp@palukota.go.id', 'instansi', 'Email resmi pelayanan informasi dan kemitraan media'),
  ('max_file_size_mb', '10', 'upload_policy', 'Batas maksimal ukuran tiap file dokumen LPJ dalam MB (dapat disesuaikan)'),
  ('allowed_extensions', 'pdf,jpg,jpeg,png,webp,docx,xlsx', 'upload_policy', 'Daftar ekstensi file yang diperbolehkan untuk dokumen LPJ (dapat dikonfigurasi)'),
  ('portal_announcement', 'Pengumpulan LPJ Publikasi Desember 2026 telah dibuka. Pastikan seluruh dokumen persyaratan wajib terunggah sebelum batas waktu pengumpulan.', 'general', 'Pengumuman operasional pada area portal');

INSERT IGNORE INTO `categories` (`name`, `slug`, `description`, `is_active`) VALUES
  ('Media Siber', 'media-siber', 'Portal berita daring yang terverifikasi dan beroperasi di wilayah Kota Palu dan Sulawesi Tengah.', 1),
  ('Media Cetak', 'media-cetak', 'Surat kabar harian, mingguan, dan tabloid cetak lokal maupun regional.', 1),
  ('Televisi Lokal', 'televisi-lokal', 'Lembaga penyiaran televisi publik dan swasta dengan jangkauan siaran Kota Palu.', 1),
  ('Radio Siaran', 'radio-siaran', 'Lembaga penyiaran radio publik dan swasta untuk diseminasi informasi warga.', 1),
  ('Biro Media Nasional', 'biro-media-nasional', 'Kantor berita dan biro perwakilan media nasional yang bertugas di Sulawesi Tengah.', 1);

INSERT IGNORE INTO `lpj_types` (`name`, `description`, `default_is_required`, `default_allowed_extensions`, `default_max_size_mb`, `is_active`) VALUES
  ('Surat Pengantar Resmi', 'Surat pengantar berkop resmi media yang ditandatangani pimpinan redaksi atau penanggung jawab kerja sama.', 1, 'pdf', 5, 1),
  ('Rekapitulasi Link Berita & Publikasi', 'Daftar tautan berita, jadwal tayang, atau kliping publikasi kegiatan Pemerintah Kota Palu selama masa laporan.', 1, 'pdf,xlsx,docx', 10, 1),
  ('Dokumentasi Publikasi / Tangkapan Layar', 'Bukti tayang publikasi berupa tangkapan layar portal, foto koran cetak, atau rekaman bukti siar.', 1, 'pdf,jpg,jpeg,png,webp', 10, 1),
  ('Laporan Kegiatan Kemitraan', 'Ringkasan capaian diseminasi informasi publik dan jangkauan pembaca/pemirsa pada periode pelaporan.', 0, 'pdf,docx', 10, 1);

INSERT IGNORE INTO `media_partners` (`name`, `slug`, `logo_monogram`, `description`, `website_url`, `email`, `phone`, `address`, `is_active`) VALUES
  ('Mercusuar Palu Online', 'mercusuar-palu-online', 'MP', 'Media lokal Sulawesi Tengah yang menyajikan berita pemerintahan daerah, pembangunan infrastruktur, pelayanan publik, dan ekonomi Kota Palu melalui edisi cetak dan portal daring.', 'https://mercusuar.web.id', 'redaksi@mercusuar-palu.example.id', '(0451) 421880', 'Jl. Basuki Rahmat No. 48, Birobuli Utara, Palu Selatan, Kota Palu', 1),
  ('Radar Sulteng Digital', 'radar-sulteng-digital', 'RS', 'Surat kabar harian dan portal berita regional yang meliput kebijakan publik Pemerintah Kota Palu, kegiatan sosial kemasyarakatan, serta literasi digital masyarakat.', 'https://radarsulteng.id', 'sekretariat@radarsulteng.example.id', '(0451) 457210', 'Jl. Yos Sudarso No. 22, Talise, Mantikulore, Kota Palu', 1),
  ('Palu Ekspres', 'palu-ekspres', 'PE', 'Portal informasi dan berita harian Kota Palu yang berfokus pada peliputan pelayanan publik, agenda perangkat daerah, dan pemberdayaan UMKM lokal.', 'https://paluekspres.id', 'redaksi@paluekspres.example.id', '(0451) 411340', 'Jl. Dewi Sartika No. 114, Petobo, Palu Selatan, Kota Palu', 1),
  ('Kaili Post', 'kaili-post', 'KP', 'Media siber lokal Kota Palu yang menghadirkan liputan cepat seputar tata kelola kota, kebijakan publik, pendidikan, serta kegiatan budaya Lembah Palu.', 'https://kailipost.com', 'redaksi@kailipost.example.id', '(0451) 482915', 'Jl. Prof. Moh. Yamin No. 65, Tatura Utara, Palu Selatan, Kota Palu', 1),
  ('TVRI Sulawesi Tengah', 'tvri-sulawesi-tengah', 'TV', 'Lembaga Penyiaran Publik televisi regional yang menyiarkan berita daerah, dialog interaktif kebijakan publik Pemerintah Kota Palu, dan edukasi kebencanaan.', 'https://tvrisulteng.go.id', 'kerjasama@tvrisulteng.example.go.id', '(0451) 423119', 'Jl. Soekarno Hatta Km. 4, Tondo, Mantikulore, Kota Palu', 1),
  ('RRI Pro 1 Palu', 'rri-pro-1-palu', 'RR', 'Saluran siaran radio publik untuk informasi pemerintahan, layanan pengaduan warga, peringatan dini cuaca, dan dialog lintas OPD di Kota Palu.', 'https://rri.co.id/palu', 'siaran@rripalu.example.go.id', '(0451) 421622', 'Jl. R.A. Kartini No. 39, Lolu Selatan, Palu Timur, Kota Palu', 1),
  ('ANTARA Biro Sulawesi Tengah', 'antara-biro-sulawesi-tengah', 'AN', 'Kantor berita nasional perwakilan Sulawesi Tengah yang mendiseminasikan berita resmi pembangunan Kota Palu ke jaringan media nasional.', 'https://sulteng.antaranews.com', 'birosulteng@antara.example.id', '(0451) 424071', 'Jl. Jenderal Sudirman No. 18, Besusu Tengah, Palu Timur, Kota Palu', 1);
