# Blueprint Pengembangan Aplikasi Liga Futsal Multi-Pondok

Dokumen ini adalah panduan arsitektur, skema database, sistem autentikasi, dan daftar koreksi teknis untuk membangun versi **Multi-Pondok (Multi-Tenant)** dari aplikasi **Liga Futsal** di proyek & database baru agar aplikasi pondok yang sudah berjalan tetap aman.

---

## 1. Tech Stack (Sama dengan Versi Sekarang)
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS + `lucide-react` + `html-to-image`
- **Backend:** Hono di Cloudflare Workers (`server/index.ts`)
- **Database:** Cloudflare D1 (SQLite) baru (buat database D1 terpisah di `wrangler.jsonc`)
- **Auth:** `hono/jwt` (sudah built-in di Hono) + `HttpOnly` Cookie + password hashing via Web Crypto API (`PBKDF2`)

---

## 2. Arsitektur Multi-Tenant (Per Pondok)

### Konsep URL & Akses
- **Halaman Landing / Daftar Pondok (`/`):**
  Menampilkan halaman utama platform (pilih pondok atau form daftar pondok baru / login admin).
- **Halaman Publik Pondok (`/:slug`, misal `/ibnu-abbas`):**
  Mode **Read-Only** untuk santri, ustadz, dan wali santri. Bisa melihat klasemen, jadwal, tim, top skor, dan export PNG/PDF **tanpa perlu login**.
- **Mode Admin Pondok (`/:slug` setelah login atau `/login`):**
  Hanya user yang terautentikasi untuk `pondok_id` tersebut yang bisa menambah/edit tim, membuat edisi, input/koreksi skor, dan menghapus data.
- **Superadmin (Opsional):**
  Untuk mengelola seluruh daftar pondok, menonaktifkan tenant, atau reset password admin pondok.

---

## 3. Skema Database D1 Baru (`schema.sql`)

```sql
-- 1. TABEL PONDOK (TENANT)
CREATE TABLE IF NOT EXISTS pondoks (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,          -- misal: 'ibnu-abbas', 'al-mukmin'
  name TEXT NOT NULL,                 -- misal: 'Liga Futsal Ibnu Abbas'
  subtitle TEXT DEFAULT '',           -- misal: 'Kompetisi Santri • ±5 Menit/Laga'
  points_win INTEGER NOT NULL DEFAULT 3,
  points_draw INTEGER NOT NULL DEFAULT 1,
  points_loss INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. TABEL USERS (ADMIN PONDOK & SUPERADMIN)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  pondok_id TEXT REFERENCES pondoks(id) ON DELETE CASCADE, -- NULL jika superadmin
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,        -- format: salt:hash (PBKDF2)
  role TEXT NOT NULL DEFAULT 'admin_pondok', -- 'superadmin' | 'admin_pondok'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. TABEL TEAMS (TIM / GRUP PER PONDOK)
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'bg-emerald-600',
  logo_text TEXT NOT NULL,
  members TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 4. TABEL EDITIONS (INFO EDISI PER PONDOK)
CREATE TABLE IF NOT EXISTS editions (
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  title TEXT NOT NULL,
  date_label TEXT DEFAULT '',
  PRIMARY KEY (pondok_id, round)
);

-- 5. TABEL MATCHES (JADWAL & SKOR PER PONDOK)
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  home_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  away_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  match_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming', -- 'upcoming' | 'finished'
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. TABEL MATCH_GOALS (PENCETAK GOL)
CREATE TABLE IF NOT EXISTS match_goals (
  id TEXT PRIMARY KEY,
  pondok_id TEXT NOT NULL REFERENCES pondoks(id) ON DELETE CASCADE,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_name TEXT NOT NULL
);

-- INDEXES UNTUK PERFORMA QUERY
CREATE INDEX IF NOT EXISTS idx_teams_pondok ON teams(pondok_id);
CREATE INDEX IF NOT EXISTS idx_matches_pondok_round ON matches(pondok_id, round);
CREATE INDEX IF NOT EXISTS idx_goals_pondok_match ON match_goals(pondok_id, match_id);
```

---

## 4. Rancangan API Endpoints (`server/index.ts`)

### A. Auth & Onboarding
- `POST /api/auth/register-pondok`
  - Input: `pondokName`, `slug`, `username`, `password`, `initialTeamsCount` (opsional, misal 4/6/8 tim awal)
  - Validasi `slug` unik (huruf kecil, angka, tanda `-`).
  - Simpan ke `pondoks` + `users` (`admin_pondok`) + auto-seed tim awal jika diminta.
- `POST /api/auth/login`
  - Verifikasi `username` & `password_hash`.
  - Set JWT di `HttpOnly`, `SameSite=Lax`, `Secure` cookie.
  - Payload JWT: `{ userId, pondokId, slug, role, exp }`.
- `POST /api/auth/logout` -> Hapus cookie.
- `GET /api/auth/me` -> Cek session user aktif (return user & info pondok).

### B. Publik (Read-Only, Tanpa Login)
- `GET /api/pondoks` -> Daftar pondok publik (untuk halaman pilih pondok).
- `GET /api/p/:slug/data` -> Ambil data `pondok`, `teams`, `matches`, `goals`, `editions` yang difilter `WHERE pondok_id = ?`.

### C. Admin Pondok (Wajib Middleware Auth + Validasi Kepemilikan `pondok_id`)
Semua query mutasi **harus** menyertakan `AND pondok_id = ?` dari JWT user agar antar pondok tidak bisa saling ubah data:
- `PUT /api/p/:slug/settings` -> Edit nama liga, subtitle, aturan poin (`points_win`, `points_draw`, `points_loss`).
- `POST /api/p/:slug/teams` -> Tambah tim baru (pilih warna badge).
- `PUT /api/p/:slug/teams/:id` -> Edit nama, kode, warna, dan daftar anggota santri.
- `DELETE /api/p/:slug/teams/:id` -> Hapus tim (tolak atau beri peringatan jika tim sudah punya match).
- `POST /api/p/:slug/editions` -> Generate jadwal round-robin otomatis dari jumlah tim aktif pondok tersebut ($n(n-1)/2$ laga).
- `POST /api/p/:slug/editions/info` -> Simpan/update judul & tanggal edisi (`ON CONFLICT(pondok_id, round)`).
- `DELETE /api/p/:slug/editions/:round` -> Hapus 1 edisi beserta laga & gol di pondok tersebut.
- `POST /api/p/:slug/matches` -> Tambah laga satuan manual.
- `POST /api/p/:slug/matches/:id` -> Simpan/koreksi skor & pencetak gol.
- `DELETE /api/p/:slug/matches/:id` -> Hapus laga satuan.

---

## 5. Daftar Koreksi dari Kode Lama yang Wajib Dibenahi

1. **Hapus Teks & Branding Hardcoded:**
   - Ganti teks `"LIGA FUTSAL IBNU ABBAS"` di header, poster klasemen, `index.html`, dan `manifest.webmanifest` menjadi dinamis dari `pondok.name`.
   - Ganti teks `"6 Grup • ±5 Menit/Laga"` menjadi `pondok.subtitle` atau jumlah tim aktual (`${teams.length} Tim`).
   - Ganti label tombol `+ Edisi (15 Laga)` menjadi dinamis: `+ Edisi (${(teams.length * (teams.length - 1)) / 2} Laga)`.
2. **Tambah Fitur CRUD Tim Penuh:**
   - Versi lama hanya bisa edit 6 tim bawaan. Di versi baru harus bisa **Tambah Tim** (`POST`) dan **Hapus Tim** (`DELETE`), serta **pilih warna tim** (`bg-emerald-600`, `bg-blue-600`, dll).
3. **Perbaiki Key Top Scorer:**
   - Di `App.tsx` versi lama, agregasi gol memakai `e.playerName` sebagai key sehingga pemain dengan nama sama dari tim berbeda ikut tergabung.
   - **Koreksi:** Gunakan key `${e.teamId}::${e.playerName.trim().toLowerCase()}` dan tampilkan nama tim di bawah nama pemain.
4. **Urutan Pertandingan yang Konsisten:**
   - Di `utils.ts` versi lama, sorting laga mengandalkan `a.id.localeCompare(b.id, ..., { numeric: true })`.
   - **Koreksi:** Urutkan berdasarkan `round ASC, sort_order ASC, created_at ASC` agar pola `W/D/L` dan urutan kartu jadwal selalu akurat.
5. **Pisahkan Mode Kosong vs Mock Data:**
   - Di `App.tsx` versi lama, state awal langsung diisi `INITIAL_TEAMS` dan `INITIAL_MATCHES` (data Ibnu Abbas).
   - **Koreksi:** Untuk pondok baru yang masih kosong, tampilkan empty state yang jelas (misal: *"Belum ada tim. Tambahkan minimal 2 tim terlebih dahulu"*), bukan data mock pondok lain.
6. **Sinkronisasi Schema vs Backend:**
   - Pastikan seluruh kolom yang dipakai backend (seperti `editions`, `teams.members`, `sort_order`, `pondok_id`) benar-benar ada di `schema.sql`.
7. **Proteksi Tombol Edit di UI:**
   - Saat dibuka oleh santri/wali (belum login), sembunyikan seluruh tombol aksi admin (`+ Edisi`, `+ Laga`, `Input Hasil Laga`, `Edit Tim`, ikon `Hapus`, dan `Settings2`).
   - Sediakan tombol `Login Admin` yang rapi di header untuk masuk ke mode kelola.
8. **Environment Secret untuk JWT:**
   - Simpan `JWT_SECRET` di `.dev.vars` untuk lokal dan Cloudflare Workers Secret (`wrangler secret put JWT_SECRET`) untuk produksi. Jangan hardcode secret di kode.

---

## 6. Urutan Langkah Pengerjaan di Proyek Baru

1. **Setup Proyek & D1 Baru:**
   - Copy struktur proyek lama ke folder baru, ubah `name` & `database_name` di `wrangler.jsonc`, buat D1 database baru (`npx wrangler d1 create ...`), lalu apply `schema.sql`.
   - Set `JWT_SECRET` di `.dev.vars` dan Wrangler secrets.
2. **Implementasi Backend Multi-Tenant + Auth:**
   - Buat helper `hashPassword`, `verifyPassword` (Web Crypto PBKDF2), dan middleware `requirePondokAdmin` (`hono/jwt`).
   - Implementasi endpoint `/api/auth/*`, `/api/pondoks`, dan `/api/p/:slug/*`.
3. **Update Frontend Routing & State:**
   - Tambahkan routing sederhana (misal `react-router-dom` atau path parser) untuk `/` (landing/pilih pondok + register/login) dan `/:slug` (halaman liga pondok).
   - Pisahkan tampilan **Publik (Read-Only)** dan **Admin (Authenticated)**.
4. **Implementasi Koreksi Fleksibilitas:**
   - CRUD Tim (tambah/edit/hapus + pilih warna), dynamic match count round-robin, dynamic branding/poster, perbaikan key Top Scorer, serta filter Top Scorer per edisi.
5. **Verifikasi & Deploy:**
   - Jalankan `npm run lint` dan `npm run build`.
   - Test isolasi data antar 2 pondok berbeda (pastikan admin Pondok A tidak bisa mengubah data Pondok B).
   - Deploy dengan `wrangler deploy`.
