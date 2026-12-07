# CODE_REVIEW.md — Audit Menyeluruh Pra-Production (Express.js REST API)

Dokumen ini adalah prosedur audit untuk agen AI yang diminta menganalisis
proyek Express.js (TypeScript, REST API + WebSocket opsional) secara
total menjelang production. Ini **bukan** panduan menulis kode (itu
`AGENT.md` dan `SKILL.md`) dan **bukan** pengujian penetrasi. Isinya: urutan
kerja, pertanyaan cek, aturan bukti, dan format laporan.

Dokumen ini sengaja ditulis sebagai prosedur bergerbang (tiap fase punya
output wajib) supaya model dengan kapasitas lebih kecil tetap bekerja
teratur, tidak loncat langkah, dan tidak mengarang temuan.

---

## 0. Kapan Dokumen Ini Berlaku

- Berlaku **hanya** saat pengguna meminta analisis total/audit, biasanya
  ketika proyek sudah selesai atau hampir production.
- **Tidak** berlaku saat development harian atau review PR kecil.
- Mode kerja: **review statis**.
  - Boleh: membaca kode, `tsc --noEmit`, `lint`, test yang ada, build
    bila diminta, `npm audit`, `npm outdated`, `gitleaks`, `grep`.
  - Tidak boleh: eksploitasi aktif, load test, menjalankan query ke
    database production, mengubah kode/skema/data.
- Pengujian penetrasi dan reverse engineering di luar cakupan dokumen ini.
- Reviewer **melapor, tidak mengubah kode** kecuali pengguna meminta.
- Standar yang dinilai adalah set dokumen generik ini
  (`SOUL.md`, `AGENT.md`, `STRUCTURE.md`, `SKILL.md`), plus dokumen
  spesifik proyek (`README`, `PRD`, `CONTRIBUTING`, atau padanannya)
  **bila ada**. Jika proyek tidak menyertakan dokumen generik ini,
  pakai praktik umum. Setiap temuan diberi label:
  - `[STANDAR PROYEK]` — melanggar dokumen generik ini atau dokumen
    spesifik proyek (sebut bagiannya).
  - `[PRAKTIK UMUM]` — tidak tertulis di dokumen mana pun, tapi
    praktik yang diterima luas.

---

## 1. Aturan Keras Agen

1. **Bukti wajib.** Temuan harus punya `file:baris` dan kutipan kode
   singkat. Tanpa itu statusnya **Hipotesis**, bukan temuan.
2. **Hipotesis tidak dibuang.** Dicatat di bagian terpisah dan tidak
   dihitung ke verdict.
3. **Dua pass.** Pass 1 mengumpulkan kandidat. Pass 2 memverifikasi
   ulang tiap kandidat dengan membaca kode sekitarnya, lapisan lain
   (middleware, guard di service, query scoping, constraint DB), dan
   test. Hanya yang lolos pass 2 masuk laporan sebagai temuan.
4. **Dilarang klaim dari ingatan soal library/framework.** Perilaku
   Express, driver DB/ORM, library JWT, dan library WebSocket
   **selalu** dicek ke dokumentasi versi di lockfile. Jika tidak bisa
   diakses, tandai "belum diverifikasi". Jangan menyarankan API yang
   tidak ada di versi terpasang.
5. **Dilarang overclaim.** Jangan menulis "aman" untuk bagian yang
   tidak diperiksa. Tulis "tidak ditemukan masalah pada yang
   diperiksa" dan rujuk Tabel Cakupan.
6. **Catatan antar-fase ke file.** Tiap fase menulis ringkasan ke
   `audit/fase-N.md` (folder bisa diganti sesuai permintaan pengguna).
   Fase berikutnya membaca catatan itu, bukan mengandalkan ingatan.
7. **Chunking.** Audit per domain/entitas (`auth`, `user`,
   `conversation`, dst.), jangan memuat seluruh repo sekaligus.
8. **Satu temuan, satu masalah.**
9. **Tidak berhenti di temuan pertama.** Selesaikan seluruh fase.
10. **Ragu = tanya atau hipotesis**, bukan menebak.
11. **Kode lama yang menyimpang** dari standar proyek dan di luar
    cakupan audit dilaporkan di **Catatan Legacy**.
12. **N/A wajib beralasan.**

---

## 2. Tingkat Keparahan

| Tingkat      | Definisi                                                                                                                                              | Contoh                                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Kritikal** | Bisa dieksploitasi untuk membocorkan/merusak data, mengambil alih akun, menembus autentikasi/otorisasi, atau eksekusi kode. Wajib beres sebelum rilis | Controller memanggil query langsung tanpa guard service, JWT secret lemah/hardcoded, SQL/NoSQL concat, event WS tanpa re-auth |
| **Tinggi**   | Celah/bug serius yang butuh kondisi tertentu, atau merusak integritas data                                                                            | IDOR, race condition saldo/stok, mass assignment pada `role`, endpoint sensitif tanpa rate limit, scope query hilang          |
| **Sedang**   | Pelanggaran dengan dampak terbatas, atau risiko pada skala tertentu                                                                                   | Validasi kurang ketat, query lambat tanpa index, status code tidak konsisten, pesan galat menyesatkan                         |
| **Rendah**   | Kualitas dan keterpeliharaan tanpa dampak runtime langsung                                                                                            | Penamaan/lokasi berkas, JSDoc hilang, `any` tersebar, DRY aman                                                                |
| **Opsional** | Saran. Perlu keputusan pengguna, tidak memengaruhi verdict                                                                                            | Optimasi query, penyederhanaan struktur kode                                                                                  |

**Aturan penentuan tingkat:**

- Pelanggaran Aturan Keamanan atau Larangan di `AGENT.md`
  minimal **Tinggi**.
- Naikkan satu tingkat jika menyentuh uang, data pribadi, atau
  autentikasi.
- Turunkan satu tingkat hanya jika ada lapisan lain yang **terbukti**
  menutup risikonya (sebut `file:baris`) — misal otorisasi hilang di
  service tapi scope query tetap membatasi ke `user_id` milik sendiri.
- Satu temuan = satu tingkat. Jangan menaikkan tingkat hanya karena
  jumlah temuannya banyak.
- Rantai celah kecil yang bisa digabung menjadi dampak besar
  dilaporkan sebagai **satu temuan rantai** dengan tingkat sesuai
  dampak akhirnya, plus rujukan ke temuan komponennya (mis. IDOR pada
  satu endpoint + ID yang mudah ditebak di endpoint lain, digabung
  jadi akses data massal — dilaporkan sebagai satu temuan
  Tinggi/Kritikal, bukan dua temuan kecil terpisah).
- Jika ragu antara dua tingkat, pilih yang lebih rendah **dan** tulis
  alasan keraguannya.

**Verdict akhir:**

| Kondisi                                  | Verdict                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------ |
| Ada minimal 1 Kritikal                   | **No-Go**                                                                      |
| Tidak ada Kritikal, ada minimal 1 Tinggi | **Go dengan syarat** (Tinggi wajib beres atau diterima tertulis oleh pengguna) |
| Tidak ada Kritikal/Tinggi                | **Go**                                                                         |

---

## 3. Fase 0 — Prasyarat

- [ ] Baca dokumen proyek generik berurutan: `SOUL`, `STRUCTURE`,
      `COMMIT_CONVENTION`, `AGENT`, `SKILL`. Dokumen spesifik
      proyek (`README`, `PRD`, `CONTRIBUTING`, atau padanannya) dibaca
      **bila ada** dan relevan dengan cakupan audit. Laporkan yang
      tidak ada, jangan berasumsi.
- [ ] Konfirmasi ke pengguna: cakupan, lokasi output audit, engine
      database (MySQL/PostgreSQL raw atau MongoDB/Mongoose), apakah
      ada WebSocket, apakah deployment multi-instance.
- [ ] Inventaris (grep/baca), simpan ke catatan:
  - versi Node, Express; `tsconfig` strict atau tidak
  - seluruh `routes/` dan method yang didaftarkan
  - **Daftar Endpoint Mutasi**: semua route dengan method
    POST/PUT/PATCH/DELETE
  - **Daftar Endpoint Sensitif**: login, register, OTP,
    forgot/reset password, dan endpoint mahal lain
  - **Daftar Query/Model Berat**: query dengan join/agregasi/
    pencarian atau tanpa paginasi
  - **Daftar Endpoint Baca Sensitif**: route `GET` yang mengembalikan
    data per-pengguna atau data sensitif (detail berdasarkan ID, daftar
    milik pengguna, ekspor, unduhan)
  - apakah proyek punya `websocket/` dan daftar event-nya
  - apakah proyek punya `jobs/` (cron/scheduled task)
- [ ] Konfirmasi: apakah boleh membangun database **scratch lokal**
      (bukan production, tanpa data asli) dari `schema.sql`/migrasi
      untuk memvalidasi SQL raw? Jika tidak, validasi SQL hanya
      statis (baca manual) dan dicatat di Tabel Cakupan.

**Output wajib:** `audit/fase-0.md`.

---

## 4. Fase 1 — Hulu (Fondasi)

Urutan tetap. Hulu menentukan apakah hilir bisa dipercaya.

### 1.1 Dependency & lockfile

- [ ] Lockfile ada dan ter-commit; versi sesuai `package.json`.
- [ ] `npm audit`: catat severity high/critical beserta apakah jalur
      kode rentan benar-benar dipakai.
- [ ] Library deprecated/tidak terpakai; salah tempat
      `dependencies`/`devDependencies`.

### 1.2 Dokumentasi library kritis

Baca dokumentasi **versi lockfile** untuk: Express (middleware order,
error handling), library JWT/session, driver DB (`pg`/`mysql2`) atau
Mongoose, validator, library upload, library WebSocket (`ws`/
`socket.io`), library rate limit. Cocokkan dengan pemakaian di kode.

- [ ] Opsi default yang tidak aman sudah diubah.
- [ ] API yang dipakai ada di versi terpasang dan tidak deprecated.
- [ ] Untuk `pg`: tipe kembalian driver dipahami sebelum dipakai di
      perhitungan (`NUMERIC` → string, `TIMESTAMPTZ` → `Date`).
- [ ] Untuk `mysql2`: `timezone: 'UTC'` diset di pool/connection agar
      kolom `DATETIME`/`TIMESTAMP` dibaca sebagai UTC.

### 1.3 Schema database (sumber kebenaran)

**MySQL/PostgreSQL:**

- [ ] Baca `database/schema.sql` **bila ada**. Jika proyek tidak
      memakai database SQL atau skema tidak tersedia, tandai
      "Tidak berlaku" beserta alasannya, dan jangan menilai
      constraint, index, atau migrasi.
- [ ] Constraint: `NOT NULL`, `UNIQUE`, `FOREIGN KEY`, `CHECK`; tipe
      data sesuai (uang bukan `FLOAT`).
- [ ] Index untuk kolom filter/join/order dan foreign key.
- [ ] **Kolom waktu bertipe UTC yang eksplisit**: PostgreSQL
      `timestamptz`; MySQL `DATETIME`/`TIMESTAMP` dengan koneksi
      `timezone: 'UTC'`. Kolom waktu yang menyimpan waktu lokal atau
      memakai offset hardcode adalah temuan.
- [ ] Migrasi (`migrations/000N_*.sql`) berurutan, tidak ada yang
      diedit setelah dijalankan, aman untuk data yang sudah ada.
- [ ] **RLS** — berlaku **kondisional**: jika proyek memakai Postgres
      dengan akses langsung dari banyak koneksi/role DB berbeda (mis.
      Supabase, atau multi-tenant dengan role DB terpisah per klien),
      RLS dicek (aktif di tabel
      sensitif, policy tidak longgar). Jika proyek memakai satu
      koneksi service (`pg`/`mysql2`) dengan otorisasi sepenuhnya di
      lapisan aplikasi (pola default repo Express kebanyakan), RLS
      **N/A** — catat alasannya dan pastikan lapisan aplikasi
      (middleware → guard service → scoping query, lihat 1.5) benar-
      benar menutup celahnya.

**MongoDB:**

- [ ] Baca schema Mongoose di tiap `models/<Entitas>.ts` **bila ada**.
      Jika proyek tidak memakai MongoDB, tandai "Tidak berlaku"
      beserta alasannya.
- [ ] Field wajib (`required`), tipe, `unique` index, `ref` antar
      koleksi benar.
- [ ] Index untuk field yang sering difilter/diurutkan.
- [ ] Dokumen lama tanpa field baru ditangani eksplisit (default
      value di schema atau migrasi data manual) — lihat
      `AGENT.md` bagian 7.
- [ ] Field bertipe `Date` disimpan sebagai UTC (default Mongo);
      tidak ada konversi ke zona lokal sebelum `save()`.

Catat tabel/koleksi, kolom/field, enum. Ini rujukan Fase 2.

### 1.4 Lib infrastruktur (`lib/`, `utils/`, `helpers/`)

- [ ] Klien DB/SDK (`pg`/`mysql2`/`mongoose`) dikonfigurasi di
      `lib/`, pool/koneksi tidak dibuat ulang tiap request.
- [ ] Kredensial dari environment, tidak hardcoded.
- [ ] **`lib/` hanya berisi** konfigurasi/instance library pihak
      ketiga (`pg.ts`, `mysql.ts`, `mongoose.ts`, `axios.ts`,
      `cloudinary.ts`, `mailer.ts`, `jwt.ts`, `password.ts`,
      `rateLimit.ts`) dan fungsi yang menyentuh instance tersebut
      (`withTransaction`, `verifyAccessToken`). Fungsi murni generik
      di `lib/` adalah penyimpangan (`STRUCTURE.md`); catat di
      Catatan Legacy, jangan ubah diam-diam.
- [ ] **`utils/` berisi** fungsi murni generik (`datetime.ts`,
      `generator.ts`, `string.ts`); tidak mengimpor `lib/`,
      `helpers/`, atau `@types` domain.
- [ ] **`helpers/` berisi** fungsi murni yang mengenal domain
      (`response-error.ts`, `response.ts`, `logger.ts`,
      `auth-user.ts`, `signature.ts`); tidak menyimpan state atau
      koneksi.

### 1.5 Entry point & middleware global (`app.ts`, `index.ts`)

- [ ] Header keamanan terpasang (`helmet` atau setara): CSP,
      `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
      HSTS di production.
- [ ] CORS dikonfigurasi dengan allowlist origin, bukan `*` untuk
      endpoint ber-autentikasi.
- [ ] Body parser punya batas ukuran (`express.json({ limit })`).
- [ ] Middleware autentikasi (`middlewares/authorization.ts` atau
      setara) memverifikasi JWT (signature + `exp`, algoritma yang diizinkan
      dikunci), mengisi
      `req.user` dari hasil decode token, **bukan** dari header/body
      yang bisa dikontrol client.
- [ ] Token hanya berisi identitas inti (id pengguna, peran), bukan
      konteks yang mudah berubah (organisasi/entitas aktif) — konteks
      yang bisa berpindah diresolusi ulang dari database tiap
      request, bukan di-embed ke token (lihat `SOUL.md` poin 8).
- [ ] Middleware error handler global terpasang **terakhir**,
      menangkap `ResponseError` dan error tak terduga, membentuk
      response `{title, message, data?}` + status code konsisten,
      tidak membocorkan stack trace di production.
- [ ] Urutan middleware global benar: CORS → body parser → rate
      limiter umum (bila ada) → route-specific middleware → routes →
      404 handler → error handler.

### 1.6 Validator

- [ ] Semua input endpoint divalidasi di server (`validators/`),
      tidak hanya mempercayai validasi client/mobile app.
- [ ] Validasi per-field (`validators/inputs/`) tidak memanggil
      database; yang butuh database (cek duplikat, dst.) ada di level
      domain validator atau service.
- [ ] Batas panjang, rentang, format enum, bukan hanya "wajib ada".
- [ ] `query`/`params` bisa berbentuk array atau objek bersarang
      (`?id=1&id=2`, `?filter[$ne]=x`, tergantung query parser);
      validator memastikan tipe akhirnya (string/angka/enum), bukan
      hanya keberadaan field.
- [ ] Field tak dikenal diabaikan di layer berikutnya (cegah mass
      assignment — lihat Fase 3).
- [ ] Regex dicek dari ReDoS.

### 1.7 Environment & secret

- [ ] `.env*` tidak ter-commit; ada `.env.example` tanpa nilai asli.
- [ ] Secret production berbeda dari lokal/staging; JWT secret cukup
      panjang/acak, bukan string lemah.
- [ ] Tidak ada secret di kode/riwayat git (`gitleaks`).
- [ ] Validasi environment saat startup (gagal cepat jika variabel
      wajib tidak ada).

**Output wajib:** `audit/fase-1.md` berisi temuan kandidat per sub-bagian
dan N/A beserta alasannya.

---

## 5. Fase 2 — Hilir (Telusur Per Alur)

Ambil tiap item di **Daftar Endpoint Mutasi** (Rantai Telusur penuh),
lalu tiap item di **Daftar Endpoint Baca Sensitif** (Rantai Telusur
Jalur Baca, versi pendek). Prioritas: autentikasi → uang/saldo/stok →
upload → endpoint sensitif lain → WebSocket (bila ada) → endpoint baca
sensitif → sisanya. Untuk tiap alur isi satu **Kartu Alur** dan
telusuri rantai yang sesuai **berurutan, tanpa loncat**, sesuai urutan
lapisan di
`AGENT.md` 4.2: `routes/` → `middlewares/` → `controllers/` →
`services/` → `queries/`/`models/`.

### Rantai Telusur

Contoh alur: "update profil" (route → middleware → controller →
service → query/model).

1. **Route** — method, path, middleware apa saja yang dipasang
   sebelum controller (urutannya benar: auth dulu baru yang lain)?
2. **Middleware autentikasi** — memverifikasi token dan mengisi
   `req.user`? Tidak ada jalur yang lolos tanpa middleware ini untuk
   endpoint yang seharusnya privat?
3. **Payload dikirim dan diminta** — field apa dari client
   (body/query/params), dan field apa yang benar-benar dibaca
   controller/service? Cocokkan keduanya: ada yang berlebih (mass
   assignment, mis. `req.body` diteruskan mentah) atau kurang? Ada yang
   tidak boleh dipercaya (harga, `owner_id`, `role`)?
4. **Controller** — hanya membaca `req`, memanggil service yang
   sesuai, dan membentuk response? **Tidak** memanggil
   `queries/`/`models/` langsung (pelanggaran = Kritikal, lihat
   `AGENT.md` bagian 9)?
5. **Validasi** — tipe, panjang, rentang, format; pesan galat jelas
   tapi tidak membocorkan internal?
6. **Guard otorisasi di service** — identitas dari `req.user` (hasil
   middleware), **bukan** dari payload? Kepemilikan resource dicek di
   dalam service? Peran/role diperiksa sesuai kebutuhan endpoint?
7. **Scoping query** — lapisan terakhir: query/model tetap
   mem-filter eksplisit (`WHERE user_id = $1` / filter `_id` dan
   `owner`) walau guard di service sudah ada (pertahanan berlapis,
   `SOUL.md` poin 5)?
8. **Kecocokan dengan schema** — payload cocok dengan tipe, panjang,
   constraint, enum? Apa yang terjadi jika melanggar (ditangani lewat
   `ResponseError` atau jadi galat tak terduga)?
9. **Logika** — masuk akal? **Apakah langkah/field ini memang perlu?**
   (Ada konsumennya? Jika tidak, catat Opsional.)
10. **Race condition** — adakah "cek lalu tulis" di kode aplikasi? Ada
    pengaman di database (`UNIQUE`, `ON CONFLICT`, transaksi/`FOR
UPDATE`, operasi atomik Mongo seperti `findOneAndUpdate`)?
    Bagaimana jika endpoint dipanggil dua kali/paralel? Untuk aksi
    yang menyentuh uang atau efek eksternal, adakah kunci idempotensi
    sehingga retry/klik ganda tidak memprosesnya dua kali?
11. **Transaksi** — keputusan per kasus:
    - Beberapa tabel/koleksi berubah dalam satu aksi → **transaksi
      wajib** (SQL transaction / Mongo session transaction).
    - Aksi sederhana satu tabel/dokumen → transaksi **tidak perlu**
      (catat Opsional bila berlebih).
    - Jika ada transaksi: commit/rollback benar, koneksi/session
      dilepas, tanpa I/O eksternal lambat di dalamnya.
12. **Side effect non-DB** (email, pembayaran, upload ke storage,
    kirim event WebSocket) — tidak bisa di-rollback transaksi. Urutan
    dan penanganan gagal separuh jalan benar?
13. **Simpan ke database** — query parameterized (tidak concat string
    untuk SQL; filter Mongo tidak menerima objek mentah dari body),
    kolom/field spesifik (bukan simpan seluruh payload mentah).
14. **Exception/ResponseError** — kegagalan dilempar sebagai
    `ResponseError` dengan status dan pesan yang sesuai, ditangkap
    error handler global, bukan try-catch lokal yang membentuk
    response sendiri-sendiri (pelanggaran `AGENT.md` 4.2). Pastikan
    error dari handler async benar-benar sampai ke error handler
    global: perilakunya berbeda antara Express 4 dan 5 (cek versi di
    lockfile). Tanpa penerusan itu, throw/reject di controller bisa
    menjadi unhandled rejection atau membuat request menggantung.
15. **Kontrak hasil** — response `{title, message, data?}` + status
    code sesuai Tabel Status Code di bawah; tidak membocorkan field
    sensitif (password hash, token internal). **Waktu dikirim sebagai
    ISO string UTC**, bukan `Date` mentah atau waktu lokal.
16. **Pesan gagal** — tiap kondisi gagal punya pesan sendiri sesuai
    konteks, **tanpa membuka enumerasi** (lihat Anti-Enumerasi).
17. **WebSocket terkait** (bila mutasi ini memicu event real-time) —
    event dikirim hanya ke koneksi yang berhak menerima (scoping per
    room/user), bukan broadcast ke semua koneksi.
18. **DRY** — logika berulang yang bisa disatukan?
    **Aturan keras:** gabungkan hanya jika semantiknya identik. Satu
    saja perbedaan perilaku, biarkan terpisah.
19. **Worst case di luar perkiraan** — periksa minimal: input ekstrem
    (string/file sangat besar, `null`, unicode), DB mati/timeout, pool
    habis, deadlock, request putus, retry, data lama tanpa field baru
    (terutama Mongo), desimal/uang, timezone. Apa yang terjadi di
    tiap kasus?

### Rantai Telusur Jalur Baca (versi pendek)

Untuk tiap item **Daftar Endpoint Baca Sensitif**. Jalur baca tidak
mengubah data, tetapi di sinilah IDOR dan kebocoran data paling sering
terjadi.

1. **Route & middleware** — method, path, dan middleware autentikasi
   terpasang dengan urutan yang benar?
2. **Controller** — tipis: hanya membaca `req`, memanggil service,
   membentuk response; tidak memanggil `queries/`/`models/` langsung.
3. **Parameter** — `params`/`query` (ID, filter, sort, halaman)
   divalidasi tipe dan rentangnya (termasuk kemungkinan array/objek
   bersarang); kolom sort dari allowlist?
4. **Guard & scope** — identitas dari `req.user`; kepemilikan dicek di
   service; query tetap di-scope (`WHERE user_id = $1` / filter `_id`
   dan `owner`)?
5. **Field respons** — hanya field yang dibutuhkan; tanpa password
   hash, token internal, atau kolom internal (di Mongo: projection
   `.select()`). **Waktu sebagai ISO string UTC**, bukan `Date`
   mentah.
6. **Caching** — respons per-pengguna memakai `Cache-Control:
private`/`no-store`?
7. **Anti-enumerasi** — resource milik pengguna lain dan resource yang
   tidak ada merespons sama (404)?
8. **Volume** — paginasi dengan batas maksimum; tidak ada daftar atau
   ekspor tanpa batas?
9. **Titik gagal** — isi Failure Register seperti jalur mutasi;
   kegagalan dilempar sebagai `ResponseError`.

**Output:** `audit/fase-2-baca-<alur>.md`.

### Failure Register (wajib per alur)

| ID     | Titik gagal    | Penyebab               | Dampak                       | Penanganan saat ini | Hasil ke pengguna                       | Penilaian     |
| ------ | -------------- | ---------------------- | ---------------------------- | ------------------- | --------------------------------------- | ------------- |
| FR-001 | insert pesan   | pelanggaran `UNIQUE`   | duplikat ditolak             | ditangkap           | `ResponseError` 409 + pesan jelas       | Baik          |
| FR-002 | kirim event WS | koneksi target offline | event hilang tanpa diketahui | tidak ada           | tidak ada fallback (mis. antrean/notif) | Temuan Sedang |

Baris tanpa penanganan menjadi kandidat temuan.

### Tabel Status Code

| Situasi                                          | Status                        |
| ------------------------------------------------ | ----------------------------- |
| Berhasil, mengembalikan data                     | 200                           |
| Berhasil membuat resource                        | 201                           |
| Berhasil tanpa isi                               | 204                           |
| Input malformed / gagal validasi                 | 400 (atau 422 jika konsisten) |
| Tidak terautentikasi                             | 401                           |
| Terautentikasi tapi tidak berhak                 | 403                           |
| Resource tidak ada **atau** bukan milik pengguna | 404                           |
| Konflik (duplikat, state tidak sesuai)           | 409                           |
| Payload terlalu besar                            | 413                           |
| Terlalu banyak request                           | 429                           |
| Kesalahan tak terduga                            | 500 (pesan generik)           |
| Dependensi down                                  | 503                           |

Satu situasi, satu status code di seluruh API. Status yang salah
(200 untuk kegagalan, 500 untuk input salah) adalah temuan Sedang.

### Anti-Enumerasi

- [ ] Login: pesan sama untuk "akun tidak ada" dan "password salah".
- [ ] Forgot/reset password dan OTP: respons sama baik identifier
      terdaftar maupun tidak.
- [ ] Register: tidak mengkonfirmasi jelas bahwa identifier sudah
      dipakai, atau trade-off ini diputuskan sadar dan tertulis.
- [ ] Resource milik pengguna lain diperlakukan seperti tidak ada
      (404), bukan "tidak berhak" (403) — kecuali proyek sengaja
      memilih 403 untuk alasan UX dan ini didokumentasikan.
- [ ] Perbedaan waktu respons antara akun ada vs tidak ada diperkecil.
- [ ] ID yang mudah ditebak (auto-increment) untuk resource sensitif
      dipertimbangkan, dikaitkan dengan ada tidaknya cek kepemilikan
      di tiap layer (guard service + scoping query).

### Checklist Khusus Autentikasi

Anti-Enumerasi di atas hanya sebagian dari auth. Periksa juga:

- [ ] Password disimpan dengan hash adaptif (argon2id/bcrypt/scrypt)
      dengan cost memadai; bukan hash cepat (MD5/SHA-\*) atau enkripsi
      yang bisa dibalik.
- [ ] Verifikasi JWT mengunci algoritma yang diizinkan (tidak menerima
      `none` atau algoritma lain), memeriksa `exp`; masa berlaku wajar;
      secret panjang dan acak.
- [ ] Token reset password/OTP: acak kriptografis, sekali pakai,
      kedaluwarsa singkat, disimpan ter-hash, ada batas percobaan salah.
- [ ] Token/sesi lama dicabut setelah ganti/reset password dan saat
      logout (bila ada mekanisme pencabutan); refresh token (jika ada)
      dirotasi.
- [ ] Aksi sensitif (ganti password/email, hapus akun) meminta
      verifikasi ulang bila sesuai kebutuhan proyek.

**Output wajib:** `audit/fase-2-<alur>.md` per alur mutasi,
`audit/fase-2-baca-<alur>.md` per alur baca, plus `audit/fase-2.md`
berisi indeks semua alur, statusnya (selesai/belum), dan rujukan ke
Failure Register masing-masing.

---

## 6. Fase 3 — Keamanan Lintas Fitur

- [ ] **Rate limit** — semua **Daftar Endpoint Sensitif** (login,
      register, OTP, forgot/reset password, kirim email) dilindungi
      rate limiter (`middlewares/<fitur>-limiter.ts`); limiter reset
      benar setelah berhasil, tidak bisa dibypass lewat header
      spoofing (`X-Forwarded-For` tanpa `trust proxy` yang benar).
- [ ] **Query/model berat** — tiap item Daftar Query/Model Berat:
      paginasi dengan batas maksimum, `limit` dibatasi, pencarian
      tidak bisa dibuat mahal sembarangan (regex Mongo tanpa anchor
      di field besar, `ILIKE '%kata%'` SQL di tabel besar).
- [ ] **Validitas SQL raw** (hanya jika proyek memakai SQL mentah:
      `pg`/`mysql2`, atau `raw`/`$queryRaw` pada ORM) — bukan temuan
      keamanan, tapi mencegah galat yang baru muncul di production:
  - Inventaris semua query raw yang **statis** (tanpa potongan string
    dari input). Query yang dirakit dinamis tidak divalidasi di sini;
    rujuk ke temuan injection.
  - Validasi tiap query ke DB scratch (lihat konfirmasi Fase 0),
    **tanpa mengeksekusi** dan tanpa data asli:
    - PostgreSQL: `PREPARE nama AS <query>` atau `EXPLAIN <query>`
      (tanpa `ANALYZE`). Placeholder memakai `$1, $2, ...`.
    - MySQL: `PREPARE nama FROM '<query>'`. Placeholder memakai `?`.
  - Yang tertangkap: salah ketik kata kunci, koma/kurung/`ON`/`GROUP BY`
    yang kurang, alias tidak dikenal, kolom atau tabel yang tidak ada,
    kolom ambigu pada `JOIN`, tipe tidak cocok.
  - Yang **tidak** tertangkap: kondisi `JOIN`/`WHERE` yang valid tapi
    salah logika, hasil yang keliru, performa. Jangan menulis "query
    benar"; tulis "lolos validasi sintaks dan skema".
  - Perintah dan perilaku `PREPARE`/`EXPLAIN` dicek ke dokumentasi versi
    DB yang dipakai (Aturan Keras no. 4).
  - Bukti temuan: `file:baris`, teks query, dan **pesan galat asli dari
    DB** (bukan parafrase). Tingkat keparahan mengikuti aturan yang
    ada: Sedang untuk jalur jarang dipakai; naik satu tingkat jika
    menyentuh uang, data pribadi, atau autentikasi.
  - Jika DB scratch tidak tersedia: tandai "belum diverifikasi" di
    Tabel Cakupan, jangan dianggap aman.
- [ ] **Injection — SQL** (MySQL/PostgreSQL) — tidak ada
      concat/template literal ke query; `ORDER BY`/nama kolom dinamis
      memakai allowlist.
- [ ] **Injection — NoSQL** (MongoDB) — input dari body/query tidak
      diteruskan mentah sebagai filter (cegah operator seperti
      `$ne`/`$gt`/`$where` disuntikkan); tipe input dipastikan
      string/angka sebelum dipakai di filter/update.
- [ ] **Prototype pollution** — merge/clone objek dari body/payload
      tanpa penyaringan kunci `__proto__`/`constructor`/`prototype`.
- [ ] **Command injection** — `exec`/`spawn`/`eval`/`new Function`
      yang menerima input pengguna.
- [ ] **Path traversal** — input pengguna dipakai membentuk path
      berkas (baca/tulis/upload) tanpa normalisasi/allowlist.
- [ ] **XSS** — bila ada endpoint yang mengembalikan HTML (template
      email, halaman reset password), konten dari input pengguna
      di-escape; `Content-Type` response API selalu `application/json`
      (bukan `text/html`) kecuali memang dimaksud.
- [ ] **CSRF** — endpoint mutasi yang mengandalkan cookie untuk
      autentikasi (bukan `Authorization: Bearer`) wajib proteksi CSRF
      (`sameSite`, token CSRF, atau pengecekan Origin). Jika seluruh
      API memakai Bearer token (bukan cookie), CSRF **N/A** — catat
      alasannya secara eksplisit.
- [ ] **Open redirect** — bila ada endpoint OAuth callback/magic link
      dengan parameter redirect (`redirect_uri`, `next`, `callback`)
      dari input pengguna, tujuan divalidasi (allowlist domain/path
      relatif). Jika tidak ada alur semacam ini, **N/A**.
- [ ] **Caching lintas pengguna** — response endpoint ber-sesi tidak
      di-cache bersama pengguna lain: header `Cache-Control:
private`/`no-store` pada endpoint yang mengembalikan data
      per-pengguna; jika ada reverse proxy/CDN di depan API, pastikan
      konfigurasinya tidak meng-cache response ber-autentikasi secara
      default.
- [ ] **Reconnaissance** — header `X-Powered-By` dimatikan
      (`app.disable('x-powered-by')` atau lewat `helmet`), tidak ada
      route/endpoint debug aktif di production, 404 tidak
      membocorkan struktur internal/stack.
- [ ] **Mass assignment** — `role`, `is_verified`, `owner_id`/`_id`
      tidak bisa diubah lewat body request; controller/service hanya
      meneruskan field yang diizinkan ke query/model, bukan seluruh
      `req.body` mentah.
- [ ] **Upload** — validasi isi (magic bytes, bukan hanya ekstensi),
      batas ukuran di server, nama berkas disanitasi, hasil upload
      tidak langsung bisa dieksekusi (mis. diupload ke folder yang
      bisa diakses sebagai static file dengan tipe berbahaya).
- [ ] **SSRF** — fitur yang fetch URL dari input pengguna (webhook,
      preview link) tidak bisa menjangkau IP internal/metadata cloud.
- [ ] **Webhook masuk dari pihak ketiga** (pembayaran dll.) — signature
      diverifikasi atas **raw body** (parser body untuk route ini tidak
      boleh mengubah isinya sebelum diverifikasi); secret dari
      environment; ada proteksi replay (timestamp dengan toleransi) dan
      idempotensi (event ID yang sama tidak diproses dua kali); respons
      sukses hanya setelah pemrosesan tercatat; endpoint tidak
      bergantung pada autentikasi pengguna biasa.
- [ ] **WebSocket** (bila proyek memakai `websocket/`) — autentikasi
      saat handshake (token diverifikasi sebelum koneksi diterima);
      identitas pengirim event diambil dari **sesi koneksi** (hasil
      autentikasi di awal), **bukan** dari payload event (lihat
      `SOUL.md` poin 10); otorisasi diperiksa ulang **per
      event** yang menyentuh resource (re-authorization, bukan cuma
      percaya koneksi sudah ter-autentikasi); Origin diperiksa saat
      handshake; ada batas ukuran pesan dan laju event per koneksi
      (cegah event flood); koneksi yang kadaluarsa tokennya ditutup,
      bukan dibiarkan terbuka tanpa batas.
- [ ] **Job/cron** (`jobs/`) — job yang menyentuh data sensitif punya
      logging; job yang bisa jalan dobel saat multi-instance (lihat
      Fase 6) ditangani; kegagalan job tidak diam-diam (ada log/alert).
- [ ] **Respons berlebih & logging** — tidak ada field internal di
      response (password hash, token refresh mentah); log tidak
      memuat password/token/PII.
- [ ] **Waktu** — kolom waktu di database UTC (`timestamptz` di
      PostgreSQL; `DATETIME`/`TIMESTAMP` dengan `timezone: 'UTC'` di
      MySQL; `Date` UTC di Mongo); response API mengembalikan **ISO
      string UTC**, bukan `Date` mentah atau waktu lokal; tidak ada
      offset hardcode (`+07:00`) di kode; kolom `DATE` dikirim
      sebagai teks `YYYY-MM-DD` (`<kolom>::text` /
      `DATE_FORMAT(<kolom>, '%Y-%m-%d')`) (`STRUCTURE.md` Aturan
      Umum 8–9, `SKILL.md` 4.2/4.4).

**Output wajib:** `audit/fase-3.md`.

---

## 7. Fase 4 — Optimasi Query (Saran)

Semua berstatus **Opsional** dan **perlu keputusan pengguna**. Syarat
mutlak: hasil dan tujuan tetap sama.

- [ ] `SELECT *` (SQL) / tanpa `.select()` projection (Mongo), kolom/
      field diambil tapi tidak dipakai.
- [ ] N+1 (query dalam loop) yang bisa jadi satu `JOIN`/`IN` (SQL)
      atau satu `$lookup`/`$in` (Mongo).
- [ ] Filter/agregasi di JavaScript padahal bisa di database
      (`WHERE`/`$match` vs filter array di service).
- [ ] Query tanpa index pendukung; regex tanpa anchor di koleksi besar.
- [ ] Paginasi `OFFSET`/`skip` besar (alternatif: keyset/cursor-based).
- [ ] Query berurutan yang bisa digabung tanpa mengubah hasil.

Untuk tiap saran, tulis: query sekarang, query usulan, **alasan
hasilnya setara**, estimasi manfaat ("diperkirakan" jika tidak diukur),
dan risiko/perubahan yang dibutuhkan (mis. migrasi index baru).

---

## 8. Fase 5 — Penyederhanaan Kode (Saran)

Berstatus **Opsional**. Syarat: keterbacaan bagi developer lain tidak
boleh turun.

- [ ] Controller yang berisi logika bisnis (seharusnya tipis, hanya
      memanggil service).
- [ ] Service duplikat dengan semantik identik; varian yang bisa jadi
      satu fungsi dengan parameter **hanya jika** perilaku identik.
- [ ] Helper yang sebenarnya lib (menyimpan state/koneksi) salah
      ditaruh di `helpers/`, atau sebaliknya. Fungsi murni generik di
      `lib/`/`helpers/` padahal seharusnya di `utils/`.
- [ ] `any` yang bisa diganti tipe spesifik tanpa banyak perubahan.
- [ ] Middleware yang bisa digabung tanpa mengubah urutan eksekusi
      yang dibutuhkan.
- [ ] Kode mati: route/controller/service/query tanpa pemanggil.

Jika penyederhanaan membuat kode lebih singkat tapi lebih sulit
dipahami, **jangan disarankan**.

**Output wajib:** `audit/fase-4-5.md` (saran Fase 4 dan Fase 5
digabung, semua berstatus Opsional).

---

## 9. Fase 6 — Kesiapan Production

- [ ] Build (`tsc`) lolos; tidak ada route/flag debug aktif di build
      produksi.
- [ ] `tsc --noEmit` dan `lint` bersih; tidak ada `console.log`
      tertinggal; tidak ada `any` pada boundary data.
- [ ] **Statelessness** — tidak ada state kritis disimpan di memori
      proses antar-request (sesi, counter, cache data pengguna) selain
      untuk optimasi yang aman di-reset; rate limiter memakai store
      bersama (Redis/DB) bila deployment multi-instance, bukan
      in-memory per proses.
- [ ] **WebSocket multi-instance** (bila proyek punya `websocket/` dan
      deployment bisa di-scale ke >1 instance) — peta koneksi aktif
      (`WsManager` atau setara) yang hanya hidup di memori satu
      instance **tidak cukup**: pengguna yang terhubung ke instance A
      tidak akan menerima event yang dikirim dari instance B. Wajib
      ada mekanisme pub/sub bersama (Redis adapter, atau setara)
      supaya event bisa disebarkan lintas instance. Jika deployment
      dipastikan selalu satu instance, catat sebagai keputusan sadar
      dan beri alasan (bukan default yang aman untuk masa depan).
- [ ] **Job/cron multi-instance** — job terjadwal (`jobs/`) tidak
      jalan dobel di tiap instance kalau di-scale (pakai lock
      terdistribusi, atau jalankan di satu instance khusus).
- [ ] Health check endpoint tersedia (jika deployment butuh, mis.
      load balancer/orchestrator).
- [ ] Logging terstruktur tanpa PII.
- [ ] Migrasi skema/data siap untuk database yang sudah berisi
      (termasuk kolom waktu baru bertipe UTC).
- [ ] Test untuk **jalur kritis** (auth, uang/stok, otorisasi) ada dan
      lolos (lihat `AGENT.md` 4.5).
- [ ] Graceful shutdown: koneksi DB/WebSocket ditutup rapi saat proses
      menerima sinyal stop (tidak request terpotong mendadak saat deploy).
- [ ] **Error tingkat proses** — handler `unhandledRejection` dan
      `uncaughtException` terpasang (log lalu keluar/restart terkendali),
      bukan membiarkan proses mati tanpa jejak atau hidup dalam state
      rusak.

**Output wajib:** `audit/fase-6.md`.

---

## 10. Fase 7 — Laporan Akhir

Sebelum menulis laporan, jalankan **Pass 2** (Aturan Keras no. 3) dan
simpan hasilnya ke `audit/pass-2.md`: tiap kandidat temuan ditandai
lolos / turun jadi Hipotesis / gugur, lengkap dengan alasannya.

Lalu tulis `audit/LAPORAN.md`. Temuan diurutkan dari **Kritikal →
Tinggi → Sedang → Rendah → Opsional**.

Template laporan `audit/LAPORAN.md` (salin blok di bawah apa adanya,
ganti placeholder `[Nama Proyek]` dan isi bagian-bagiannya):

```text
# Laporan Audit Pra-Production — [Nama Proyek]

## Ringkasan

- Verdict: Go / Go dengan syarat / No-Go
- Jumlah temuan: Kritikal X, Tinggi X, Sedang X, Rendah X, Opsional X
- Hipotesis (belum terverifikasi): X
- Tiga hal terpenting yang harus dibereskan: ...

## Tabel Cakupan

| Fase / Domain / Entitas | Diperiksa | Tidak diperiksa | Alasan |
| ----------------------- | --------- | --------------- | ------ |

## Temuan

### [F-001] Judul singkat — Kritikal

- Label: [STANDAR PROYEK] atau [PRAKTIK UMUM] (sebut bagian dokumen)
- Lokasi: `path/file.ts:baris`
- Kategori: keamanan / integritas data / performa / konvensi / dst.
- Bukti: kutipan kode singkat
- Skenario dampak: apa yang bisa terjadi, siapa yang terdampak
- Rekomendasi: langkah perbaikan konkret (pola, bukan sekadar "perbaiki")
- Status: Terverifikasi

(lanjut F-002 dst., urut keparahan)

## Failure Register Gabungan

(tabel dari Fase 2; baris tanpa penanganan sudah dirujuk ke temuan)

## Saran (Opsional)

(optimasi query & penyederhanaan kode, masing-masing dengan alasan
hasil setara, menunggu keputusan pengguna)

## Hipotesis

(kandidat yang tidak lolos verifikasi, untuk ditinjau manual)

## Catatan Legacy

(penyimpangan kode lama dari standar proyek, di luar cakupan audit)

## Tidak Diperiksa

(daftar eksplisit; jangan dihapus walau kosong)

## Keputusan yang Dibutuhkan dari Pengguna

1. ...
```

**Aturan penulisan laporan:**

- Bahasa utama proyek untuk narasi; identifier tetap Inggris.
- Rekomendasi harus konkret, mis. "tambahkan guard kepemilikan di
  `services/message.service.ts` sebelum `MessageQuery.deleteById`
  dipanggil, dan pastikan query tetap di-scope dengan `sender_id`" —
  bukan "perbaiki otorisasi".
- Tidak ada temuan tanpa bukti. Tidak ada klaim "aman" tanpa rujukan cakupan.

---

## 11. Larangan

- Mengubah kode, skema, atau data tanpa diminta.
- Menjalankan eksploitasi aktif atau query ke database production.
- Melaporkan temuan tanpa `file:baris` dan bukti.
- Menyatakan "aman/tidak ada masalah" untuk bagian yang tidak diperiksa.
- Menyarankan API Express/library yang belum diverifikasi ke versi terpasang.
- Menggabungkan komponen/logika berbeda dengan dalih DRY.
- Mencampur temuan audit dengan Catatan Legacy.
- Menyalin nilai asli secret ke laporan (tulis lokasinya, masking nilainya).

---

## 12. Adaptasi ke Stack Lain

Prosedur ini (fase, rantai telusur, severity, laporan) berlaku generik
untuk REST API berbasis Node.js/TypeScript apa pun. Untuk framework
backend lain (Fastify, Koa, NestJS, Hono, dll.), petakan:

| Istilah di dokumen                 | Padanan yang dicari                                                |
| ---------------------------------- | ------------------------------------------------------------------ |
| `middlewares/authorization.ts`     | hook/plugin/guard autentikasi tingkat request                      |
| `routes/` → `controllers/` →       | urutan lapisan setara (mis. NestJS: Controller → Service →         |
| `services/` → `queries/`/`models/` | Repository); pastikan prinsip "tidak lewati lapisan" tetap berlaku |
| `ResponseError` + error handler    | mekanisme exception filter / centralized error handling framework  |
| `websocket/` (`ws`/`socket.io`)    | adapter real-time framework terkait (mis. NestJS Gateway)          |
| rate limiter per route             | middleware/plugin rate limit setara di framework tersebut          |

Bagian yang spesifik Express diganti padanan di framework terkait
setelah dokumentasinya diverifikasi (Aturan Keras no. 4).

## 13. Alur Ringkas

```text
Fase 0: prasyarat → konfirmasi pengguna (engine DB, WebSocket,
        multi-instance), baca dokumen, inventaris (endpoint mutasi,
        endpoint baca sensitif, endpoint sensitif, query/model berat,
        websocket/, jobs/)
        ↓ (gerbang: audit/fase-0.md)
Fase 1: hulu → dependency → docs library → skema DB/model → lib/ →
        entry point & middleware global → validator → env & secret
        ↓ (gerbang: audit/fase-1.md)
Fase 2: hilir → dua jalur, mengikuti lapisan
        routes → middlewares → controllers → services → queries/models:
        • mutasi: tiap endpoint POST/PUT/PATCH/DELETE → rantai
          telusur penuh (termasuk event WebSocket yang dipicu)
        • baca: tiap endpoint GET sensitif → rantai telusur jalur baca
        → Failure Register + checklist autentikasi + anti-enumerasi
        ↓ (gerbang: audit/fase-2.md = indeks semua fase-2-<alur>.md)
Fase 3: keamanan lintas-fitur (statis: rate limit, injection, CSRF,
        webhook masuk, WebSocket, job/cron, waktu)
        ↓ (gerbang: audit/fase-3.md)
Fase 4–5: saran optimasi query dan penyederhanaan kode (Opsional)
        ↓ (audit/fase-4-5.md)
Fase 6: kesiapan production (stateless, WebSocket & job multi-instance,
        graceful shutdown, error tingkat proses)
        ↓ (gerbang: audit/fase-6.md)
Pass 2: verifikasi ulang semua kandidat temuan
        ↓ (audit/pass-2.md)
Fase 7: audit/LAPORAN.md + verdict → serahkan ke pengguna
```
