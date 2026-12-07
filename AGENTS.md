# AGENT.md — Panduan Agen AI (Backend - TypeScript - Express.js)

Dokumen ini ditujukan untuk AI coding assistant yang bekerja di
repositori yang mengadopsinya. Tujuannya: setiap agen membaca
dokumentasi proyek secara lengkap dan mengikuti konvensi sebelum
menulis atau mengubah kode.

Sesuaikan nama proyek, path, dan daftar dokumen pada Bagian 1 dengan
kondisi repositori masing-masing.

---

## 1. WAJIB DIBACA SEBELUM MENULIS KODE

Setiap agen **wajib** membaca dokumen berikut berurutan sebelum
perubahan apa pun:

| Urutan | Dokumen                | Tujuan                                |
| ------ | ---------------------- | ------------------------------------- |
| 1      | `SOUL.md`              | Filosofi dan prinsip arsitektur       |
| 2      | `STRUCTURE.md`         | Struktur folder dan penempatan berkas |
| 3      | `COMMIT_CONVENTION.md` | Aturan penulisan commit message       |
| 4      | `SKILL.md`             | Cara menulis kode: pola dan template  |

Dokumen **spesifik proyek** (`README.md`, `PRD.md`, `CONTRIBUTING.md`,
atau dokumen lain yang disediakan pemilik proyek) dibaca **bila ada**.
Dokumen tersebut melengkapi aturan generik ini; jika tidak ada,
lanjutkan dengan set generik ini saja dan jangan berasumsi.

`SKILL.md` dibaca sesuai tugas: Bagian 0–3 dan 10 selalu, bagian
lainnya sesuai jenis perubahan (petunjuknya ada di Bagian 0 berkas itu).

Selain itu, agen **wajib** membaca skema database aktual **bila tugas
menyentuh query, model, mutasi, atau tipe data**:

- MySQL/PostgreSQL: `database/schema.sql`
- MongoDB: definisi schema di tiap `models/<Entitas>.ts` (tidak ada
  file schema terpusat, karena MongoDB tidak enforce skema)

Nama tabel/koleksi, kolom/field, dan enum di sana adalah **sumber
kebenaran** struktur data. Untuk tugas yang tidak menyentuh database,
dokumen ini tidak diperlukan.

---

## 2. ATURAN BAHASA

Tetapkan satu bahasa utama proyek (contoh: Indonesia formal untuk
narasi/komentar/response, Inggris untuk kode). Prinsipnya:

| Konteks                               | Bahasa                       |
| ------------------------------------- | ---------------------------- |
| Narasi dan komentar penjelasan        | Bahasa utama proyek          |
| Nama variabel, fungsi, tipe           | Inggris                      |
| Nama tabel/koleksi, kolom/field, enum | Inggris (`snake_case`)       |
| Istilah teknis baku                   | Inggris                      |
| Response API (`title`/`message`)      | Bahasa utama proyek          |
| Pesan commit                          | Lihat `COMMIT_CONVENTION.md` |

**Dilarang** menerjemahkan nama tabel/koleksi/kolom/field/enum/tipe
data.

---

## 3. ATURAN PENEMPATAN BERKAS

Sebelum membuat berkas baru, agen **wajib** membaca
`STRUCTURE.md`. Jangan menaruh berkas di lokasi yang tidak
sesuai. Jika ragu, tanyakan ke pengguna.

Batas folder yang paling sering salah (detail dan contoh di
`STRUCTURE.md` bagian "Batas folder `lib/`, `utils/`, dan `helpers/`"):

- **`lib/`** — **hanya** konfigurasi/instance library pihak ketiga
  (`pg.ts`, `mysql.ts`, `mongoose.ts`, `axios.ts`, `cloudinary.ts`,
  `mailer.ts`, `jwt.ts`, `password.ts`, `rateLimit.ts`) dan fungsi
  yang menyentuh instance tersebut (mis. `withTransaction` di
  `lib/pg.ts`, `verifyAccessToken` di `lib/jwt.ts`). **Bukan** tempat
  fungsi murni generik atau helper domain.
- **`utils/`** — fungsi murni **generik tanpa konteks domain**
  (`datetime.ts`, `generator.ts`, `string.ts`, `number.ts`). Diimpor
  sebagai namespace: `import * as Datetime from "@/utils/datetime.js"`.
  Tidak boleh mengimpor `lib/`, `helpers/`, atau `@types` domain.
- **`helpers/`** — fungsi murni yang **mengenal domain/proyek**
  (`response-error.ts`, `response.ts`, `logger.ts`, `auth-user.ts`,
  `signature.ts`). Tidak boleh menyimpan state atau koneksi.

Kalau agen menemukan kode lama yang menyimpang (mis. `formatDate` di
`lib/`, atau `axios.create` di `helpers/`), **laporkan** ke pengguna
(Bagian 8), jangan pindahkan diam-diam.

---

## 4. ATURAN PENULISAN KODE

### 4.1 TypeScript

- Gunakan TypeScript untuk semua berkas baru.
- **Hindari `any`**. Gunakan tipe spesifik atau `unknown`.
- Tipe global di satu lokasi terpusat (`@types/`); tipe lokal dekat
  modul yang memakainya.
- `interface` untuk objek yang bisa diperluas, `type` untuk union.
- Setiap fungsi WAJIB punya tipe return eksplisit (termasuk `void`
  dan `Promise<void>`, termasuk callback inline dan helper internal).
- Manfaatkan tipe yang sudah ada sebelum membuat tipe baru.

### 4.2 Express & REST API

- Alur request wajib lewat lapisan sesuai urutan: `routes/` →
  `middlewares/` → `controllers/` → `services/` →
  `queries/`/`models/` (lihat `STRUCTURE.md`).
- Controller **tidak boleh** memanggil `queries/`/`models/` langsung
  — wajib lewat `services/`.
- Service **tidak boleh** membentuk HTTP response (`res.json()`,
  `res.status()`) — itu tugas controller.
- Response error dilempar sebagai exception (`ResponseError`),
  ditangkap satu pintu oleh middleware error handler global, bukan
  try-catch yang membentuk response error sendiri-sendiri di tiap
  controller.
- Bentuk response `{ title, message, data? }`, peta status code, dan
  template tiap lapisan ada di `SKILL.md` — ikuti, jangan membuat
  bentuk sendiri.
- Event WebSocket (kalau proyek memakainya) mengikuti alur otorisasi
  yang sama seperti endpoint HTTP — identitas pengirim diverifikasi
  dari sesi koneksi, bukan dari payload event.

### 4.3 Dokumentasi Kode

- Setiap fungsi: blok JSDoc (tujuan, `@param nama - deskripsi`,
  `@returns deskripsi + tiap kasus hasil`). Tanpa `{Tipe}` di tag
  (tipe sudah terbaca dari signature — duplikasi berisiko basi).
- Tanpa `@throws` kecuali fungsi benar-benar melempar exception.
- Komentar inline menjelaskan MENGAPA, bukan APA.
- Konstanta/tipe/konfigurasi: JSDoc + komentar field yang butuh
  konteks.

### 4.4 Query Database

- Filter di level database, bukan di JavaScript.
- MySQL/PostgreSQL: **semua nilai dari luar masuk query lewat
  placeholder** (`$1`/`?`). Dilarang menyisipkan input ke string SQL
  (concat/template literal). Nama kolom atau arah urutan yang
  berasal dari input dipetakan lewat allowlist konstan, tidak disisipkan
  langsung.
- MongoDB: nilai dari client dipastikan bertipe yang diharapkan
  (mis. string) sebelum masuk filter/update; jangan meneruskan
  `req.body`/`req.query` mentah sebagai filter atau update
  (operator injection).
- MySQL/PostgreSQL: `SELECT` kolom spesifik, hindari `SELECT *` pada
  kode baru (kode lama yang masih memakainya mengikuti Bagian 8 —
  Protokol Ketidaksesuaian).
- MongoDB: `.select()`/projection spesifik, hindari mengambil
  seluruh dokumen kalau cuma butuh sebagian field.
- Normalisasi bentuk relasi/join di boundary fetch (service/query),
  bukan di controller.
- **Waktu selalu UTC di database.** Kolom waktu di PostgreSQL bertipe
  `timestamptz` (UTC); di MySQL `DATETIME`/`TIMESTAMP` dengan koneksi
  diset `timezone: 'UTC'`. Server **tidak** mengonversi ke zona waktu
  pengguna; response API mengembalikan **ISO string UTC**
  (`date.toISOString()` atau lewat `utils/datetime.ts`). Konversi ke
  zona perangkat dilakukan oleh **konsumen** (web/mobile), bukan
  server. Jangan menulis offset hardcode (`+07:00`) di mana pun.
- **Kolom `DATE` adalah pengecualian.** Tanggal tanpa jam (mis.
  tanggal lahir, tanggal acara) tidak punya zona waktu, jadi dikirim
  sebagai teks `YYYY-MM-DD` (`<kolom_date>::text` di PostgreSQL,
  `DATE_FORMAT(<kolom_date>, '%Y-%m-%d')` di MySQL) dan dibaca
  konsumen sebagai tanggal saja. Jangan diubah jadi objek `Date` UTC,
  karena tanggalnya bisa bergeser satu hari.

### 4.5 Testing

- Test ditaruh satu folder dengan kode yang diuji, suffix `.test.ts`
  atau `.spec.ts` (bukan folder `__tests__/` terpisah), kecuali
  proyek sudah punya konvensi lain — sesuaikan dan catat di sini.
- Prioritas ditulis test: logika murni tanpa side effect (helper,
  validator, fungsi kalkulasi di `services/`, `utils/datetime.ts`) —
  bukan yang butuh koneksi database langsung, kecuali proyek sudah
  punya setup integration test.
- Jangan tulis test hanya untuk menaikkan coverage tanpa menguji
  perilaku nyata (hindari test yang cuma assert fungsi "tidak error").
- Jalankan test yang relevan sebelum melapor ke pengguna (bagian 10),
  sejajar dengan `tsc --noEmit` dan `lint`.

---

## 5. ATURAN COMMIT

Ikuti `COMMIT_CONVENTION.md`. Jangan buat commit yang melanggarnya.
Satu commit = satu perubahan logis.

---

## 6. ATURAN KEAMANAN

- Jangan pernah menulis nilai asli environment variable ke kode/komentar.
- Jangan pernah commit berkas `.env*` lokal.
- Jangan pernah menonaktifkan/melunakkan middleware autentikasi
  (`authorization.ts`), rate limiter, atau guard otorisasi di
  `services/`.
- Selalu validasi input di server, bukan hanya mempercayai validasi
  client (mobile app/frontend lain yang konsumsi API ini).
- Jangan percaya data dari client (harga, biaya, ID pemilik, peran) —
  selalu ambil identitas dari `req.user` (hasil decode JWT), bukan
  dari body/payload request.
- Otorisasi milik server: middleware hanya memverifikasi identitas
  (autentikasi), validasi kepemilikan/peran resource wajib di dalam
  `services/`, dan scoping query (`WHERE user_id = $1`) tetap
  eksplisit di level query sebagai lapisan terakhir (lihat
  `SOUL.md` poin 5).
- Operasi lintas-baris yang harus atomic (cek + tulis) wajib di
  database (transaksi/function), bukan cek-lalu-tulis di aplikasi.
- Endpoint sensitif (signIn, signUp, OTP, forgot/reset password)
  wajib dilindungi rate limiter. Pada deployment multi-instance,
  counter limiter disimpan di store bersama, bukan memori proses.
- Password di-hash dengan algoritma adaptif (argon2id/bcrypt/scrypt);
  verifikasi JWT mengunci algoritma yang diizinkan; token reset/OTP
  acak, sekali pakai, kedaluwarsa singkat, dan disimpan ter-hash
  (detail di `SKILL.md` Bagian 6).
- Webhook masuk dari pihak ketiga: verifikasi signature atas raw
  body dan proses secara idempoten (detail di `SKILL.md` Bagian 7).
- Event WebSocket tidak otomatis dipercaya karena koneksinya sudah
  ter-autentikasi di awal — tetap verifikasi otorisasi per event
  yang menyentuh resource.

---

## 7. ATURAN PERUBAHAN DATABASE

### MySQL / PostgreSQL

1. Jangan ubah skema langsung di database production (lewat GUI/
   console provider) tanpa file migrasi.
2. Ubah `database/schema.sql` + buat file migrasi manual berurutan
   (`migrations/0001_...sql`, dst) untuk database yang sudah jalan.
3. Sertakan migrasi yang jelas (`ALTER TABLE`, `CREATE INDEX`, dsb.).
4. File migrasi yang sudah dijalankan di environment manapun tidak
   pernah diedit — perubahan lanjutan selalu file baru.
5. Perbarui tipe aplikasi (`@types/`) dan dokumen produk proyek
   (`PRD.md` atau padanannya) **bila ada** dan berdampak fitur.
6. **Kolom waktu wajib UTC.** PostgreSQL: `timestamptz`. MySQL:
   `DATETIME` atau `TIMESTAMP` dengan koneksi diset `timezone: 'UTC'`.
   Nilai yang disimpan adalah UTC; konversi ke zona perangkat
   dilakukan di konsumen, bukan di database atau server.

### MongoDB

1. Tidak ada file migrasi skema — perubahan field cukup diubah di
   `models/<Entitas>.ts` (schema Mongoose).
2. Karena MongoDB tidak enforce skema, dokumen lama yang belum punya
   field baru tetap ada di database. Tangani ini eksplisit di kode
   (default value di schema, atau migrasi data manual lewat script
   kalau field baru wajib ada nilainya).
3. Perbarui tipe aplikasi dan dokumen produk proyek (`PRD.md` atau
   padanannya) **bila ada** dan berdampak fitur.
4. **Tanggal waktu wajib disimpan UTC.** MongoDB menyimpan `Date`
   sebagai UTC secara default; jangan mengonversi ke zona lokal
   sebelum `save()`. Response API mengembalikan ISO string UTC.

---

## 8. PROTOKOL KETIDAKSESUAIAN

Jika kode yang sudah ada di proyek ternyata menyimpang dari dokumen
ini (pola lama, sebelum konvensi ini dibuat):

- Kode **baru** yang ditulis agen wajib ikut dokumen ini, bukan ikut
  pola lama yang menyimpang.
- Jangan diam-diam merapikan/me-refactor kode lama yang menyimpang di
  luar scope tugas yang diminta — itu melanggar Bagian 9 (Larangan)
  soal "mengubah berkas di luar scope tugas".
- Laporkan penyimpangan yang ditemukan ke pengguna sebagai catatan
  terpisah, biar pengguna yang putuskan mau dibiarkan atau dijadikan
  tugas refactor tersendiri.

Penyimpangan yang paling sering ditemukan:

- Fungsi murni generik (`formatDate`, `generator`) di `lib/` atau
  `helpers/` padahal seharusnya di `utils/`.
- Instance library (`axios.create`, `pg.Pool`, `mongoose.connect`) di
  `helpers/` padahal seharusnya di `lib/`.
- Kolom waktu bertipe `TIMESTAMP` tanpa timezone UTC yang eksplisit
  (MySQL), atau `timestamp` tanpa `timestamptz` (PostgreSQL).
- Offset zona waktu hardcode (`+07:00`) di kode.
- Response API mengembalikan waktu lokal, bukan ISO string UTC.

---

## 9. LARANGAN

- Menambah dependensi baru tanpa persetujuan pengguna.
- Menghapus berkas tanpa alasan yang jelas dan terverifikasi.
- Mengubah berkas di luar scope tugas.
- Melewati lapisan arsitektur (controller memanggil `queries/`/
  `models/` langsung tanpa lewat `services/`).
- `console.log` debugging tertinggal di kode.
- Komentar penjelasan logika dalam bahasa selain bahasa utama.
- Menggunakan `any` di TypeScript.
- Menulis nilai asli environment variable di kode.
- Menyimpan waktu lokal (bukan UTC) di database, atau menulis offset
  zona waktu hardcode (`+07:00`) di kode.
- Menaruh konfigurasi/instance library pihak ketiga di `helpers/`,
  atau fungsi murni generik di `lib/` (lihat `STRUCTURE.md`).
- Commit dengan pesan di luar konvensi.

---

## 10. ALUR KERJA AGEN

```text
1. Baca instruksi tugas dari pengguna
         ↓
2. Baca dokumentasi proyek generik (bagian 1), plus dokumen
   spesifik proyek dan skema database bila ada dan relevan
   dengan tugas, termasuk bagian `SKILL.md` yang relevan
         ↓
3. Identifikasi berkas yang terpengaruh (route/controller/service/
   query atau model mana yang perlu disentuh)
         ↓
4. Periksa apakah berkas tersebut sudah ada
         ↓
5. Cek apakah tugas memerlukan perubahan skema database
         ↓
   CHECKPOINT: skema DB berubah, dependency baru, atau
   menyentuh keamanan (bagian 6)? → berhenti, tanya pengguna dulu
         ↓
6. Implementasi perubahan (minimal, sesuai scope, ikuti urutan
   lapisan di bagian 4.2)
         ↓
7. Jalankan cek tipe (`tsc --noEmit`)
         ↓
8. Jalankan linter (`lint`) dan test relevan (bagian 4.5); untuk SQL
   raw baru, validasi sintaks bila DB scratch tersedia (`SKILL.md` 5.9)
         ↓
9. Self-check terhadap checklist `SKILL.md` Bagian 10
         ↓
10. Laporkan perubahan ke pengguna, termasuk penyimpangan yang
    ditemukan (bagian 8) bila ada
         ↓
11. Jika pengguna setuju, buat commit sesuai konvensi
```
