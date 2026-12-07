# PRD.md — Sentra IoT Smart Home & Smart City (Draft)

> **Status:** draf hasil diskusi, belum final. Dokumen ini merangkum alur dasar
> yang kita bahas dan masih perlu divalidasi lewat pengujian perangkat. Angka,
> skema payload, dan keputusan di dalamnya adalah usulan awal, bukan kontrak
> final.

---

## 1. Ringkasan

Sentra adalah backend IoT untuk dashboard **Smart Home** dan **Smart City**.
Perangkat mengirim telemetri ke server, server menyimpan data dan meneruskan
status ke dashboard, lalu dashboard dapat mengirim perintah ke perangkat
(mis. menyalakan lampu atau membuka pintu).

Fokus tahap ini adalah **demo** dengan:

- 1 laptop/VM sebagai server
- 1 smartphone sebagai dashboard
- 2 perangkat IoT: ESP32 DevKit dan ESP32-S3 DevKit
- Hosting sementara di VM gratis InstaBox

---

## 2. Tujuan Demo

1. Dua perangkat IoT dapat mengirim telemetri ke server secara berkala.
2. Dashboard dapat menampilkan data terbaru dan status perangkat.
3. Dashboard dapat mengirim perintah switch on/off dan aksi lain ke perangkat.
4. Perangkat melaporkan hasil eksekusi perintah (acknowledgement).
5. Pengguna dapat login dengan username dan kata sandi, serta mengelola profil
   dan kode recovery di halaman **Pengaturan**.
6. Dasbor hanya untuk melihat dan mengontrol (grafik, switch, tombol, status);
   seluruh konfigurasi perangkat dan channel berada di halaman **Pengaturan**.
7. Alur dapat berjalan meskipun perangkat berada di jaringan berbeda dari
   server (lewat internet), tanpa membuka port masuk ke perangkat.

---

## 3. Aktor dan Perangkat

| Aktor / Perangkat | Peran                                                   |
| ----------------- | ------------------------------------------------------- |
| Pengguna          | Membuka dashboard dan mengirim perintah                 |
| Smartphone        | Menampilkan dashboard                                   |
| Server            | REST API, WebSocket, penyimpanan data, antrean perintah |
| ESP32 DevKit      | Perangkat IoT #1 (sensor dan/atau aktuator)             |
| ESP32-S3 DevKit   | Perangkat IoT #2 (sensor dan/atau aktuator)             |

Setiap perangkat memiliki `device_id` unik, memakai `ID_DASHBOARD` milik akun,
dan `DASHBOARD_SECRET_KEY` sendiri. Hanya `device_id` yang terdaftar yang
diterima server.

---

## 4. Arsitektur Dasar

```text
ESP32 #1 ─┐
ESP32-S3 ─┼── HTTPS (outbound) ──► Server Sentra ──► PostgreSQL
          │                         ▲       │
Smartphone ┘── HTTPS/WSS ───────────┘       └── WebSocket ke dashboard
```

Prinsip utama:

1. **Perangkat selalu menjadi pihak yang menghubungi server.** Server tidak
   membuka koneksi masuk ke ESP32.
2. Semua lalu lintas perangkat melewati **HTTPS port 443**. Tidak menggunakan
   MQTT/raw TCP pada tahap demo.
3. Telemetri dan perintah menggunakan **JSON** sebagai format pertukaran data.
4. Dashboard memakai REST untuk aksi dan WebSocket untuk pembaruan status.

### 4.1 Protokol dan Perannya

| Jalur              | Protokol                  | Format | Fungsi                                           |
| ------------------ | ------------------------- | ------ | ------------------------------------------------ |
| Perangkat → server | HTTPS REST (outbound)     | JSON   | Telemetri, event, ack perintah                   |
| Server → perangkat | Response REST             | JSON   | Perintah ikut pada response POST telemetri       |
| Dashboard → server | HTTPS REST                | JSON   | Login, CRUD, pengaturan, kirim perintah          |
| Server → dashboard | WebSocket (WSS)           | JSON   | Telemetri live, status perangkat, hasil perintah |
| Server → database  | PostgreSQL (TCP internal) | SQL    | Simpan akun, perangkat, channel, telemetri       |

**Yang sengaja tidak dipakai pada tahap demo:**

- **MQTT** — butuh broker dan port tambahan; raw TCP tidak tersedia di paket
  gratis InstaBox.
- **Raw TCP/WebSocket dari perangkat** — perangkat tidak membuka listener dan
  tidak menjaga koneksi permanen; hemat RAM dan tahan koneksi buruk.
- **gRPC** — tooling di ESP32 terlalu berat untuk kebutuhan demo.
- **SSE** — bisa menggantikan WebSocket untuk arah server → dashboard, tetapi
  WebSocket juga memberi deteksi koneksi putus dan ruang untuk komunikasi dua
  arah nanti.
- **GraphQL** — tidak sepadan dengan ukuran proyek demo.

**Fallback:** jika proxy hosting ternyata tidak meneruskan WebSocket, dasbor
turun ke polling REST periodik (mis. 3–5 detik) tanpa mengubah kontrak REST.

---

## 5. Alur Telemetri 10 Detik

### 5.1 Sampling

- Perangkat membaca sensor setiap **1 detik**.
- Setiap **10 detik**, hasil bacaan dalam jendela tersebut diringkas dan
  dikirim ke server.
- Sensor yang tidak mendukung pembacaan 1 detik (mis. DHT22) mengikuti siklus
  bacaannya sendiri; jumlah sampel (`n`) dicatat apa adanya, bukan dipaksa 10.

### 5.2 Agregasi per Jenis Data

| Jenis data             | Contoh                      | Nilai yang dikirim                            |
| ---------------------- | --------------------------- | --------------------------------------------- |
| Sensor lambat / analog | suhu, kelembapan            | `avg`, `last`, `min`, `max`, `n`              |
| Sensor biner / status  | relay, pintu, gerakan       | nilai terakhir + flag perubahan               |
| Event kritis           | api, asap, gerakan mendadak | dikirim **langsung**, tidak menunggu 10 detik |
| Penghitung / pulsa     | jumlah kejadian             | `sum` dalam jendela                           |

**Usulan awal (draft):** data sensor lambat dikirim sebagai **rata-rata**
beserta nilai terakhir dan rentang minimum/maksimum. Rata-rata saja tidak
cukup karena bisa menyembunyikan lonjakan; nilai terakhir saja terlalu
berisik. Event kritis tidak pernah dirata-ratakan. Pendekatan ini masih perlu
diuji dengan data sensor sebenarnya.

### 5.3 Pengiriman

- Default: **satu POST per perangkat** setiap 10 detik. Satu POST membawa
  seluruh sensor yang terhubung ke perangkat tersebut di dalam objek
  `channels`; tidak ada endpoint terpisah per sensor.
- Perangkat lain mengirim POST-nya sendiri. Dua perangkat berarti dua POST
  per jendela, bukan satu POST per sensor.
- Jika terjadi event kritis, perangkat mengirim request tambahan segera.
- Jika koneksi gagal, perangkat menyimpan maksimal beberapa jendela terakhir
  dan mengirimkannya saat koneksi pulih (batas retensi ditentukan saat
  implementasi).

### 5.4 Kontrak Payload Telemetri

**Request dari ESP32 ke server:**

```json
{
  "device_id": "esp32-1",
  "seq": 120,
  "window_ms": 10000,
  "channels": {
    "V0": { "v": 29.4, "avg": 29.4, "min": 29.1, "max": 29.8, "n": 5 },
    "V1": { "v": 61, "avg": 61, "min": 59, "max": 63, "n": 5 },
    "V2": { "v": true },
    "V3": { "event": "pressed" }
  },
  "acks": ["cmd_122"]
}
```

**Response dari server ke ESP32:**

```json
{
  "server_time": "2026-12-07T10:15:30Z",
  "commands": [
    {
      "id": "cmd_123",
      "type": "relay.set",
      "params": { "channel": "V2", "value": true },
      "expires_at": "2026-12-07T10:16:00Z"
    }
  ]
}
```

Response telemetri sekaligus menjadi kanal pengambilan perintah. Dengan
interval 10 detik, latensi perintah berada di kisaran 0–10 detik.

### 5.5 Channel yang Belum Didaftarkan

Karena channel ditambahkan manual di Pengaturan, ada kemungkinan perangkat
mengirim `Vn` yang belum terdaftar. Aturan draf:

- Nilai untuk channel yang **sudah terdaftar** disimpan seperti biasa.
- Nilai untuk channel yang **belum terdaftar** tidak disimpan, tetapi tidak
  menggagalkan seluruh request; nama channel tersebut dikembalikan di response
  sebagai peringatan agar pengguna tahu perlu menambahkannya di Pengaturan.
- Server tidak membuat channel otomatis, supaya dasbor tidak tiba-tiba
  menampilkan widget yang tidak dikenal.

Bentuk response bila ada channel tak dikenal:

```json
{
  "server_time": "2026-12-07T10:15:30Z",
  "unknown_channels": ["V7"],
  "commands": []
}
```

---

## 6. Alur Perintah dan Switch Dashboard

1. Pengguna menekan switch di dashboard.
2. Dashboard mengirim `POST /api/devices/:id/commands` dengan JWT pengguna.
3. Server memvalidasi kepemilikan perangkat, lalu menyimpan command berstatus
   `pending` beserta **desired state**.
4. Perangkat mengambil command pada response POST telemetri berikutnya.
5. Perangkat mengeksekusi aktuator, lalu melaporkan **reported state** dan
   `ack` pada POST telemetri berikutnya.
6. Server menandai command `done`/`failed`, memperbarui state, lalu mengirim
   event status ke dashboard melalui WebSocket.
7. Switch di dashboard berubah dari `pending` menjadi `on`/`off` setelah
   reported state cocok.

**Contoh command:**

```json
{
  "type": "relay.set",
  "params": { "channel": "V2", "value": true }
}
```

Jenis aksi awal yang direncanakan:

| `type`         | `params`                     | Fungsi                     |
| -------------- | ---------------------------- | -------------------------- |
| `relay.set`    | `channel`, `value`           | Menyalakan/mematikan relay |
| `door.set`     | `value`                      | Membuka/menutup pintu      |
| `button.press` | `channel`                    | Memicu tombol/aksi sesaat  |
| `alarm.reset`  | —                            | Mereset alarm              |
| `schedule.set` | `channel`, `on_at`, `off_at` | Mengatur jadwal            |

Aksi baru ditambahkan sebagai `type` baru dengan `params` sendiri, tanpa
mengubah bentuk response.

### 6.1 Aturan Perintah

- Kirim nilai eksplisit (`true`/`false`), bukan perintah `toggle`.
- Setiap command memiliki `id` unik dan `expires_at`.
- Perangkat menyimpan ID command terakhir yang sudah dieksekusi agar aman
  terhadap pengiriman ulang (idempotensi).
- Command yang kedaluwarsa ditandai `expired` dan tidak dieksekusi.
- Urutan command per perangkat dijaga; klik beruntun tidak boleh dieksekusi
  acak.
- `button.press` hanya berlaku untuk channel tombol dengan `direction`
  `out`/`both`; command ini **tidak** mengubah state on/off.

### 6.2 Alur Tombol (Momentary)

**Dari dasbor (arah `out`/`both`):**

1. Pengguna menekan tombol di dasbor.
2. Dasbor mengirim `POST /api/devices/:id/commands` dengan
   `{ "type": "button.press", "params": { "channel": "V4" } }`.
3. Server memvalidasi kepemilikan perangkat dan bahwa channel `V4` bertipe
   tombol dengan `direction` `out`/`both`.
4. Perangkat menerima command pada response telemetri berikutnya, menjalankan
   aksi **sekali**, lalu meng-ack.
5. Server menandai command `done`. Dasbor menampilkan indikator singkat
   (berhasil/gagal), bukan status on/off.

**Dari perangkat (arah `in`/`both`):**

1. Perangkat mendeteksi tombol fisik ditekan.
2. Event dikirim pada POST telemetri berikutnya (atau request event langsung
   bila dianggap kritis) sebagai `{ "event": "pressed" }` pada channel terkait.
3. Server menyimpan event sebagai riwayat dan meneruskannya ke dasbor lewat
   WebSocket.
4. Dasbor menampilkan notifikasi/riwayat tekan; tidak ada state yang berubah.

---

## 7. Model Data Awal

| Entitas           | Isi pokok                                                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`           | Akun dashboard, `id_dashboard`, username, hash kata sandi, hash kode recovery                                                                                                                  |
| `zones`           | Ruangan (Smart Home) atau wilayah (Smart City)                                                                                                                                                 |
| `devices`         | Perangkat: `device_id` unik, nama tampilan, di bawah satu `id_dashboard`, hash `dashboard_secret_key`, zona, status aktif/online                                                               |
| `device_channels` | Channel/Vn per perangkat: `key`, `kind`, `data_type`, `widget`, `unit`, `min`, `max`, `enum_values` (untuk status), label switch, `direction` (untuk tombol); unik pada `(device_id, channel)` |
| `device_states`   | Desired state dan reported state per channel stateful (switch/status); tombol momentary tidak disimpan di sini                                                                                 |
| `telemetry`       | Satu baris per paket telemetri (per jendela 10 detik); nilai tiap channel disimpan sebagai JSONB; tersimpan UTC                                                                                |
| `commands`        | Antrean perintah, status, waktu kedaluwarsa, waktu ack                                                                                                                                         |

Detail kolom, tipe, dan indeks ditulis saat pembuatan `database/schema.sql`.

### 7.1 Penyimpanan Telemetri: PostgreSQL Murni vs TimescaleDB

**Keputusan tahap demo: PostgreSQL murni, tanpa extension.** TimescaleDB
dicatat sebagai opsi lanjutan, bukan bagian fondasi.

Alasan:

- Skala demo kecil. Dua perangkat dengan satu POST per 10 detik menghasilkan
  sekitar 17.280 paket/hari; berapa pun baris per paket, PostgreSQL biasa
  dengan indeks yang benar masih jauh dari batas.
- Lebih sedikit titik gagal di VM gratis: satu service database, tanpa
  background job extension yang harus ikut hidup setelah mesin pause.
- Tidak ada lock-in. TimescaleDB adalah **extension PostgreSQL**, bukan database
  berbeda, sehingga driver `pg`, query, dan pola migrasi tidak berubah bila
  nanti dipasang.
- Columnstore, retention policy, dan continuous aggregate di TimescaleDB
  berlisensi TSL (gratis untuk self-host, tetapi bukan Apache-2). Untuk demo
  tidak ada kebutuhan yang menuntut fitur tersebut.

**Aturan desain agar siap dipindahkan ke hypertable:**

1. Tabel `telemetry` punya kolom `recorded_at timestamptz NOT NULL` sebagai
   kolom waktu utama, dan `received_at timestamptz NOT NULL` terpisah untuk
   waktu terima server.
2. **Satu baris per paket, bukan per channel.** Satu POST telemetri = satu
   baris; nilai tiap channel disimpan di kolom `channels` bertipe `jsonb`.
   Cara ini menjaga idempotensi tetap sederhana (`seq` mewakili satu paket),
   meniru bentuk payload apa adanya, dan menghasilkan baris paling sedikit.
   Konsekuensinya query grafik satu channel mengekstrak `channels->'V0'`;
   untuk skala demo ini tidak masalah. Bila nanti butuh agregasi/kompresi
   TimescaleDB, tabel per-channel diturunkan sebagai langkah migrasi.
3. Idempotensi demo memakai `UNIQUE (device_id, seq)` — satu `seq` = satu
   baris.
4. Index grafik: `(device_id, recorded_at DESC)`; query riwayat selalu memakai
   rentang `recorded_at`, bukan memindai seluruh tabel.
5. **Retensi demo: 7 hari.** Job berkala menghapus baris yang lebih lama dari
   7 hari. Partisi bulanan baru relevan bila retensi diperpanjang; keduanya
   tidak butuh extension.

**Catatan penting saat migrasi ke hypertable:** hypertable mewajibkan setiap
`UNIQUE`/`PRIMARY KEY` memuat kolom partisi waktu. Artinya
`UNIQUE (device_id, seq)` tidak bisa dipakai apa adanya; versi hypertable harus
`(device_id, recorded_at, seq)`. Supaya retry tidak menghasilkan `recorded_at`
baru, nilai itu harus berasal dari **waktu jendela perangkat**, bukan waktu
terima. Konsekuensinya payload telemetri perlu membawa penanda waktu jendela
(mis. `ts`) — perubahan kontrak yang dikerjakan bersamaan dengan migrasi, bukan
sekarang. Alternatifnya: buat tabel hypertable baru dan salin data, tanpa
mengubah payload.

**Kapan evaluasi TimescaleDB:**

- tabel telemetri mendekati puluhan juta baris atau disk mendekati penuh;
- butuh grafik jam/hari yang cepat (continuous aggregate);
- butuh kompresi data lama, bukan hanya menghapus;
- jumlah perangkat bertambah dan retensi ingin lebih dari tiga bulan.

Bila beralih: pasang extension `timescaledb` (rilis 2.32.x mendukung PostgreSQL
15–18), set `shared_preload_libraries`, lalu konversi tabel yang ada dengan
`create_hypertable(..., migrate_data => true)`; chunk 1 hari dan retention
policy 7 hari. Columnstore baru relevan bila retensi diperpanjang — dengan
retensi 7 hari, manfaat utamanya hanya pada pengelolaan chunk.

---

## 8. Alur Akun, Login, dan Profil (Draft)

### 8.1 Model Akun

- **Tidak ada peran admin.** Setiap akun adalah pengguna dashboard biasa.
- Username unik per akun.
- Satu akun dapat memiliki lebih dari satu perangkat (perlu dikonfirmasi).

### 8.2 Registrasi

1. Pengguna mengisi username dan kata sandi.
2. Server memvalidasi bentuk input dan memastikan username belum dipakai.
3. Akun dibuat; kata sandi disimpan sebagai hash.
4. Registrasi tidak memakai verifikasi email/OTP pada tahap ini.
5. Setelah registrasi berhasil, pengguna masuk dengan username dan kata sandi
   yang sama.

### 8.3 Login

1. Pengguna mengisi username dan kata sandi.
2. Server memverifikasi hash kata sandi.
3. Jika valid, sesi dibuat (JWT/session) dan pengguna diarahkan ke dashboard.
4. Login dibatasi rate limiter dan pesan gagal dibuat generik agar tidak
   membocorkan username mana yang terdaftar.

### 8.4 Profil

- **Ubah kata sandi:** wajib memasukkan kata sandi saat ini, lalu kata sandi
  baru dua kali. Setelah berhasil, sesi lain sebaiknya dicabut.
- **Kode recovery:** setiap akun memiliki kode recovery unik. Kode ditampilkan
  sekali dan **dapat disalin/disimpan sendiri oleh pengguna** (mis. dicatat
  atau diunduh). Server menyimpannya sebagai hash dan tidak dapat
  menampilkannya lagi. Kode dapat **digenerate ulang** hanya dengan memasukkan
  kata sandi saat ini; kode lama otomatis tidak berlaku.

### 8.5 Yang Belum Ada

- Alur lupa kata sandi (forgot password).
- Verifikasi email/OTP.
- Peran admin/operator.

### 8.6 Aturan Keamanan Akun

- Kata sandi di-hash dengan algoritma adaptif, bukan disimpan sebagai teks.
- Kode recovery berentropi tinggi dan disimpan server sebagai hash. Server
  tidak dapat menampilkannya lagi setelah dibuat; pengguna harus menyalin atau
  menyimpannya saat kode ditampilkan.
- Registrasi, login, ubah kata sandi, dan regenerasi kode recovery dilindungi
  rate limiter.
- Username dinormalisasi (trim, aturan huruf besar/kecil) sebelum disimpan.

> **Catatan:** alur untuk _memakai_ kode recovery (mis. reset kata sandi)
> belum dibuat pada tahap ini. Kode disimpan pengguna sebagai cadangan dan
> dapat dipakai pada pengembangan berikutnya.

---

## 9. Provisioning dan Kredensial Perangkat (Draft)

### 9.1 Konsep

Ada tiga nilai dengan cakupan berbeda:

| Nilai                  | Cakupan              | Sifat            | Fungsi                                          |
| ---------------------- | -------------------- | ---------------- | ----------------------------------------------- |
| `DEVICE_ID`            | Satu per perangkat   | Identitas publik | Menandai perangkat; harus terdaftar (allowlist) |
| `ID_DASHBOARD`         | Satu per akun/dasbor | Identitas publik | Dikirim semua perangkat milik akun tersebut     |
| `DASHBOARD_SECRET_KEY` | Satu per perangkat   | Rahasia          | Dibuktikan perangkat pada header request        |

Contoh: satu akun memiliki `ID_DASHBOARD = dash_abc` dan tiga perangkat ESP.
Ketiga perangkat memakai `ID_DASHBOARD` yang sama, tetapi masing-masing
memiliki `DEVICE_ID` dan `DASHBOARD_SECRET_KEY` sendiri. Data ketiganya masuk
ke dasbor `dash_abc`.

**Aturan:**

- `ID_DASHBOARD` boleh sama untuk banyak perangkat dalam satu akun.
- `DEVICE_ID` **unik per perangkat** dan dibuat server saat perangkat
  ditambahkan.
- `DASHBOARD_SECRET_KEY` **wajib unik per perangkat** dan tidak boleh dipakai
  perangkat lain.
- `DEVICE_ID` bukan rahasia (muncul di log dan payload), jadi tidak boleh
  menjadi satu-satunya faktor autentikasi. Yang membuktikan identitas adalah
  secret.

### 9.2 Pembuatan dan Rotasi

1. `ID_DASHBOARD` dibuat saat akun terdaftar.
2. Saat pengguna menambahkan perangkat, server membuat `DEVICE_ID` dan
   `DASHBOARD_SECRET_KEY` baru yang unik untuk perangkat itu.
3. Setelah perangkat dibuat, muncul **pop-up berisi tiga nilai** yang perlu
   di-_compile_ ke firmware:
   - `DEVICE_ID`
   - `ID_DASHBOARD`
   - `DASHBOARD_SECRET_KEY`
4. Pop-up menyediakan tombol **salin** dan **unduh**, serta peringatan bahwa
   secret hanya ditampilkan sekali.
5. Server menyimpan secret sebagai hash; nilai aslinya tidak dapat ditampilkan
   lagi.
6. Rotasi secret dilakukan per perangkat; secret lama langsung tidak berlaku,
   `DEVICE_ID` dan `ID_DASHBOARD` tidak berubah.
7. Satu secret tidak boleh dipakai oleh lebih dari satu perangkat.
8. Nilai dari pop-up ditanam di firmware sebagai konstanta (mis. berkas
   konfigurasi lokal yang tidak di-commit). Konsekuensinya, rotasi secret
   memerlukan flash ulang.

### 9.3 Autentikasi Request Perangkat

- Perangkat mengirim `DEVICE_ID`, `ID_DASHBOARD`, dan `DASHBOARD_SECRET_KEY`
  pada header request melalui HTTPS (mis. `X-Device-Id`, `X-Dashboard-Id`,
  `X-Device-Secret`).
- **Allowlist:** hanya `DEVICE_ID` yang terdaftar dan berstatus aktif yang
  diterima. `DEVICE_ID` asing langsung ditolak sebelum data diproses, sehingga
  perangkat tak dikenal tidak bisa menulis telemetri meskipun menebak secret.
- Server mencocokkan ketiganya: `DEVICE_ID` terdaftar, `ID_DASHBOARD` milik
  akun yang sama, dan hash secret cocok.
- **Identitas perangkat ditentukan dari secret**, bukan dari `device_id` di
  body. Jika `device_id` dikirim di body, nilainya hanya dipakai sebagai
  pemeriksaan silang; ketidakcocokan ditolak, bukan dipercaya.
- `DEVICE_ID` dan hash secret masing-masing diberi constraint unik.
- Pesan gagal autentikasi dibuat generik agar tidak membocorkan mana yang
  salah.
- Secret tidak boleh diletakkan di URL, log, dokumentasi, atau repositori.
- Percobaan autentikasi perangkat dibatasi rate limiter.
- Jika satu secret bocor, rotasi hanya perangkat tersebut; perangkat lain
  tetap berjalan.

### 9.4 Channel dan Vn

- Setiap perangkat memiliki ruang channel/Vn sendiri (mis. `V0`–`Vn`).
- Channel **tidak global**. `V1` milik perangkat A bukan `V1` milik perangkat
  B.
- Keunikan dijaga dengan pasangan `(device_id, channel)`, bukan `channel`
  saja.
- Nama `Vn` **boleh sama** di perangkat berbeda; yang dilarang adalah dua
  channel dengan nama sama di dalam satu perangkat.
- Daftar channel/Vn untuk setiap perangkat **ditambahkan manual oleh pengguna**
  di halaman **Pengaturan**; perangkat tidak mendaftarkan channel sendiri.
- Saat menambah channel, pengguna memilih jenis nilai dan widget yang
  diinginkan (grafik, gauge, switch, tombol, atau status).
- Dasbor hanya merender widget dari channel yang sudah dikonfigurasi.
- Channel yang belum terdaftar di Pengaturan tetapi dikirim perangkat tidak
  ditampilkan di dasbor (lihat 5.5).
- Satu perangkat tidak boleh memakai channel yang sudah menjadi milik
  perangkat lain; channel baru ditambahkan ke perangkat yang bersangkutan.
- Menambah channel yang sudah ada pada perangkat yang sama ditolak (duplikat),
  dan perubahan hanya boleh dilakukan lewat menu ubah.

### 9.5 Kepemilikan

- Dasbor dimiliki satu akun; perangkat berada di bawah dasbor tersebut.
- Hanya pemilik akun yang boleh melihat, mengubah, merotasi kredensial, dan
  menghapus perangkat.
- Server memeriksa kepemilikan di lapisan service, bukan hanya di UI.

### 9.6 Format Data Channel dan Widget

Agar dasbor tahu cara menampilkan data, setiap channel memiliki metadata yang
diisi pengguna saat **menambahkan Vn secara manual** di halaman **Pengaturan**.
Perangkat hanya mengirim nilai; server mencocokkannya dengan metadata yang
sudah terdaftar.

| Field         | Contoh                                                  | Fungsi                               |
| ------------- | ------------------------------------------------------- | ------------------------------------ |
| `channel`     | `V0`                                                    | Identitas channel pada perangkat     |
| `key`         | `temperature`                                           | Nama stabil untuk pemakaian internal |
| `kind`        | `sensor` / `actuator` / `event` / `status`              | Perilaku channel                     |
| `data_type`   | `number` / `boolean` / `string`                         | Tipe nilai                           |
| `widget`      | `line_chart` / `gauge` / `switch` / `button` / `status` | Tampilan di dashboard                |
| `unit`        | `°C`                                                    | Satuan (opsional)                    |
| `min`/`max`   | `0` / `100`                                             | Skala grafik (opsional)              |
| `enum_values` | `["red", "yellow", "green"]`                            | Daftar nilai sah untuk `status`      |
| `true_label`  | `Nyala`                                                 | Label nilai `true` pada `switch`     |
| `false_label` | `Mati`                                                  | Label nilai `false` pada `switch`    |
| `direction`   | `in` / `out` / `both`                                   | Arah interaksi khusus `event`/tombol |

Di UI Pengaturan, pilihan jenis nilai cukup ditampilkan sederhana:

| Pilihan di UI       | Artinya                                                  | Widget hasil |
| ------------------- | -------------------------------------------------------- | ------------ |
| Nilai sensor        | Angka yang dikirim berkala                               | `line_chart` |
| Nilai sensor (dial) | Angka dengan batas bawah/atas                            | `gauge`      |
| Saklar              | Boolean `true`/`false`                                   | `switch`     |
| Tombol              | Event sesaat, bisa dari perangkat, dasbor, atau keduanya | `button`     |
| Status              | Teks keadaan (mis. `open`/`closed`)                      | `status`     |

**Switch dan status adalah enum, tetapi berbeda sifat:**

| Aspek            | `switch` (boolean)                       | `status` (enum teks)                       |
| ---------------- | ---------------------------------------- | ------------------------------------------ |
| Jumlah nilai     | Tetap 2                                  | 2 atau lebih, ditentukan pengguna          |
| Nilai            | `true`/`false` (dikirim `1`/`0`)         | Bebas, mis. `red`, `yellow`, `green`       |
| Menambah nilai   | Tidak bisa; sudah pasti dua              | Bisa kapan saja lewat Pengaturan           |
| Label tampilan   | `true_label`/`false_label` dapat diubah  | Teks nilai itu sendiri, mis. `Merah`       |
| Contoh pemakaian | Lampu nyala/mati, pintu terbuka/tertutup | Indikator kualitas: `red`/`yellow`/`green` |

Jadi:

- **`switch` = enum tertutup dua nilai.** Dasbor selalu menampilkan switch
  on/off; yang bisa disesuaikan hanya labelnya.
- **`status` = enum terbuka.** Pengguna mendaftarkan daftar nilai yang sah
  saat membuat channel, dan boleh menambah nilai baru kemudian.
- **`button`/`event` bukan enum.** Nilainya event sesaat, bukan keadaan yang
  dipilih dari daftar.

**Tidak ada mode teks bebas.** Setiap channel `status` wajib memiliki
`enum_values`; channel status tanpa daftar nilai ditolak saat dibuat. Aturan
validasi daftar nilai:

- Minimal 2 nilai, maksimal 20 nilai per channel.
- Setiap nilai maksimal 32 karakter, tanpa spasi di awal/akhir.
- Nilai dibandingkan **case-sensitive** setelah `trim`, jadi
  `Red` dan `red` dianggap berbeda. UI menyarankan huruf kecil.
- Nilai tidak boleh duplikat dalam satu channel.
- Nilai tidak boleh dihapus jika masih dipakai sebagai `desired state` atau
  `reported state` aktif pada channel tersebut.

**Contoh menambah channel status dengan tiga nilai:**

```json
{
  "channel": "V3",
  "key": "air_quality",
  "kind": "status",
  "data_type": "string",
  "widget": "status",
  "enum_values": ["red", "yellow", "green"]
}
```

Menambah nilai baru (`"blue"`) dilakukan lewat ubah channel dan hanya
berlaku untuk data berikutnya; data lama tidak berubah. Menghapus nilai yang
sudah pernah dipakai tidak menghapus histori, tetapi nilai itu tidak lagi
diterima pada telemetri baru.

**Tombol bisa dua arah.** Channel tombol memakai field `direction`:

| `direction` | Perilaku                                                                           | Contoh                        |
| ----------- | ---------------------------------------------------------------------------------- | ----------------------------- |
| `in`        | Perangkat melaporkan event ke server; dasbor hanya menampilkan riwayat/status      | Bel pintu ditekan             |
| `out`       | Dasbor mengirim perintah sesaat ke perangkat; tidak ada event masuk                | Sirine dibunyikan dari dasbor |
| `both`      | Keduanya: event fisik dilaporkan, dan dasbor boleh memicu aksi yang sama dari jauh | Tombol pintu fisik + remot    |

Aturan tombol:

- Tombol bersifat **momentary**, bukan state. Tidak ada `on`/`off` yang
  disimpan di `device_states`.
- Aksi dari dasbor memakai command `button.press` dengan `channel`; ack cukup
  menandai perintah selesai dijalankan.
- Event dari perangkat dikirim pada `channels` sebagai
  `{ "event": "pressed" }` (atau nilai event lain sesuai kesepakatan).
- `direction` `out`/`both` wajib memiliki jalur perintah; `in` tidak.
- Server menolak `button.press` untuk channel yang bukan `out`/`both`.
- Riwayat tekan disimpan sebagai event, bukan perubahan state.

Pemetaan widget yang diizinkan:

| `kind`     | `data_type`        | Widget yang cocok     |
| ---------- | ------------------ | --------------------- |
| `sensor`   | `number`           | `line_chart`, `gauge` |
| `actuator` | `boolean`          | `switch`              |
| `event`    | `string`/`boolean` | `button`, `status`    |
| `status`   | `string`           | `status`              |

**Contoh isian saat menambah channel di Pengaturan (request ke server):**

```json
{
  "channel": "V0",
  "key": "temperature",
  "kind": "sensor",
  "data_type": "number",
  "widget": "line_chart",
  "unit": "°C",
  "min": 0,
  "max": 60
}
```

Perangkat **tidak mengirim metadata**. Perangkat hanya mengirim nilai pada
channel yang sudah didaftarkan, misalnya:

```json
{
  "channels": {
    "V0": { "v": 29.4, "avg": 29.4, "min": 29.1, "max": 29.8, "n": 5 },
    "V1": { "v": true },
    "V2": { "event": "pressed" }
  }
}
```

Channel dapat diubah jenisnya di Pengaturan kapan saja (mis. `V2` dari
`button` menjadi `switch`). Perubahan hanya berlaku untuk data yang masuk
setelahnya; data lama tetap tersimpan.

**Bentuk nilai telemetri per jenis channel:**

| Jenis      | Contoh nilai                                                   |
| ---------- | -------------------------------------------------------------- |
| `sensor`   | `{ "v": 29.4, "avg": 29.4, "min": 29.1, "max": 29.8, "n": 5 }` |
| `actuator` | `{ "v": true }`                                                |
| `event`    | `{ "event": "pressed" }`                                       |
| `status`   | `{ "v": "open" }`                                              |

Server memvalidasi bahwa `widget` cocok dengan `kind`/`data_type`, sehingga
pengguna tidak bisa memasang widget yang tidak sesuai dengan bentuk nilainya.
Selain itu:

- `actuator` hanya menerima `true`/`false` (atau `1`/`0` yang dinormalisasi
  menjadi boolean).
- `status` hanya menerima nilai yang ada di `enum_values` channel tersebut.
- Nilai `status` di luar daftar tidak disimpan dan dilaporkan sebagai
  `invalid_channels` pada response, sama seperti channel tak dikenal (5.5).

### 9.7 Pembagian Halaman (Draft)

Aplikasi web dibagi menjadi dua area dengan tanggung jawab yang tegas:

**Dasbor — hanya lihat dan kontrol**

- Grafik nilai sensor (riwayat maupun nilai terbaru).
- Switch untuk aktuator.
- Tombol untuk event/aksi, ditampilkan menurut `direction` channel (aksi
  remot, riwayat tekan, atau keduanya).
- Indikator status perangkat (online/offline) dan pemilih perangkat.
- Tidak ada formulir pengaturan, tidak ada input metadata channel.

**Pengaturan — semua pengelolaan**

- Profil: ubah kata sandi dan kelola kode recovery.
- Manajemen perangkat: tambah, ubah nama, hapus, lihat status. Setelah
  menambah, muncul pop-up tiga nilai (`DEVICE_ID`, `ID_DASHBOARD`,
  `DASHBOARD_SECRET_KEY`) untuk disalin/diunduh dan di-_compile_ ke firmware.
- Kredensial: lihat `ID_DASHBOARD`, salin/rotasi `DASHBOARD_SECRET_KEY` per
  perangkat.
- Channel/Vn: **tambah channel secara manual** per perangkat, ubah jenis nilai
  dan widget (`line_chart`, `gauge`, `switch`, `button`, `status`), atur
  satuan dan skala, arah tombol (`in`/`out`/`both`), lalu hapus channel.
- Zona/ruangan untuk pengelompokan perangkat.

Alasan pemisahan: dasbor tetap ringkas dan aman untuk penggunaan sehari-hari,
sedangkan tindakan yang mengubah konfigurasi atau kredensial dilakukan di
tempat khusus sehingga tidak sengaja tertekan.

---

## 10. Hosting Demo: InstaBox Free

| Aspek        | Ketentuan                                                                 |
| ------------ | ------------------------------------------------------------------------- |
| Mesin        | 1 mesin, 4 vCPU / 8 GiB, disk 20 GiB                                      |
| Akses publik | URL HTTPS per port yang dipublikasikan (bukan IP dedicated)               |
| Port         | HTTP/HTTPS lewat proxy; raw TCP belum tersedia di free plan               |
| Idle pause   | 30 menit, tidak dapat diubah                                              |
| Wake         | Request ke URL publik membangunkan mesin (dapat menunggu hingga 45 detik) |
| Max run      | 120 menit per run, dapat diperpanjang hingga 480 menit                    |
| Cooldown     | 5–20 menit (pertama), 60–75 menit (kedua), 120–135 menit (berikutnya)     |
| Egress       | 100 GiB/bulan                                                             |

Konsekuensi yang diterima pada tahap demo:

- Perintah dan telemetri harus tahan terhadap koneksi yang putus saat mesin
  pause.
- Perangkat memakai timeout request yang panjang dan retry.
- Sesi demo dijaga di bawah 2 jam agar tidak terkena batas max run.
- URL publik bukan rahasia; autentikasi perangkat wajib aktif.

---

## 11. Keandalan

- Perangkat mengirim ulang command yang belum di-ack pada jendela berikutnya.
- Server menyimpan `seq` terakhir per perangkat untuk mendeteksi data hilang
  atau duplikat.
- Server menyimpan timestamp penerimaan dalam UTC; timestamp perangkat tidak
  dijadikan satu-satunya acuan.
- Status online ditentukan dari heartbeat/telemetri terakhir dengan ambang
  waktu yang ditentukan saat implementasi.
- Dashboard menampilkan state `pending` bila perangkat belum mengonfirmasi.

---

## 12. Keamanan

- Setiap perangkat memakai `DASHBOARD_SECRET_KEY` unik; secret disimpan sebagai
  hash di server dan tidak pernah ditulis ke log.
- Endpoint dashboard memakai autentikasi pengguna (JWT) dan otorisasi
  kepemilikan perangkat di lapisan service.
- Validasi `type` dan `params` command dilakukan di server dengan allowlist.
- Tidak menulis kredensial ke kode atau repositori.
- Berkas konfigurasi firmware yang berisi `DASHBOARD_SECRET_KEY` disimpan
  lokal dan di-_gitignore_, tidak pernah di-commit.
- Untuk demo, validasi sertifikat TLS di perangkat diupayakan aktif; mode
  insecure hanya boleh dipakai sementara dan tidak untuk produksi.

---

## 13. Non-Goals (Tahap Demo)

- MQTT broker dan raw TCP.
- Klaster server atau high availability.
- Aplikasi mobile native.
- Dashboard UI final.
- Mode status teks bebas tanpa daftar nilai (semua `status` wajib enum ketat).
- Retensi data jangka panjang dan analitik lanjutan.
- Integrasi pihak ketiga selain yang diperlukan demo.

---

## 14. Risiko

| Risiko                          | Dampak                 | Mitigasi                                              |
| ------------------------------- | ---------------------- | ----------------------------------------------------- |
| VM pause saat demo              | Data/perintah tertunda | Timeout panjang, retry, sesi < 2 jam                  |
| Cooldown max run                | Data bolong 5–20 menit | Terima untuk demo, atau pindah VPS                    |
| TLS di ESP32                    | Kesulitan koneksi      | Siapkan root CA, fallback insecure hanya untuk demo   |
| URL publik diketahui orang lain | Akses tidak sah        | Secret perangkat, rate limit, rotasi secret           |
| Interval 10 detik               | Switch terasa lambat   | Polling perintah lebih cepat atau WebSocket nanti     |
| Proxy hosting menolak WebSocket | Status tidak live      | Fallback polling REST 3–5 detik                       |
| Data 10 detik menumpuk          | Disk 20 GiB penuh      | Retensi pendek, hapus berkala, opsi TimescaleDB (7.1) |

---

## 15. Pertanyaan Terbuka

1. Apakah latensi switch 0–10 detik dapat diterima untuk demo, atau perlu
   polling perintah terpisah setiap 2 detik?
2. Apakah kedua perangkat memakai sensor yang sama, atau berbeda sehingga
   daftar `channels` perlu dibuat fleksibel per perangkat?
3. Apakah perangkat perlu menyimpan buffer saat offline, dan berapa banyak?
4. Kapan alur pemakaian kode recovery (mis. reset kata sandi) akan dibuat?
5. Apakah satu akun boleh memiliki banyak perangkat, dan bagaimana batasnya?
6. **(Ditunda)** Channel tombol `both` yang memakai aksi berbeda untuk tekan
   fisik dan tekan dasbor; sementara ini satu channel = satu aksi.

> **Sudah diputuskan:** tidak ada panel admin. Konfigurasi channel/Vn dan
> kredensial perangkat dikelola pengguna sendiri di halaman **Pengaturan**
> (lihat 9.7). Dasbor menampilkan grafik, switch, tombol, dan status.

> **Sudah diputuskan:** provisioning memakai pop-up tiga nilai
> (`DEVICE_ID`, `ID_DASHBOARD`, `DASHBOARD_SECRET_KEY`) saat perangkat
> ditambahkan, lalu nilainya di-_compile_ ke firmware. Rotasi secret berarti
> flash ulang.

> **Sudah diputuskan:** telemetri tahap demo disimpan di **PostgreSQL murni**
> tanpa extension; TimescaleDB hanya opsi lanjutan beserta syarat desainnya
> (lihat 7.1). Bentuk baris: **satu baris per paket** dengan `channels` JSONB,
> idempotensi `UNIQUE (device_id, seq)`, dan **retensi 7 hari**.

---

## 16. Milestone

1. Finalisasi PRD dan kontrak payload.
2. Skema database dan lapisan fondasi backend.
3. Registrasi, login, ubah kata sandi, dan kode recovery.
4. Provisioning perangkat (`ID_DASHBOARD` + secret per perangkat) dan pengaturan channel/Vn manual (jenis nilai + widget).
5. Endpoint telemetri + penyimpanan.
6. Antrean command + ack + state.
7. Halaman **Pengaturan** (profil, perangkat, kredensial, channel/Vn, widget).
8. Dasbor minimum (grafik, switch, status) yang hanya membaca konfigurasi.
9. Uji dengan 2 perangkat melalui InstaBox.
10. Evaluasi latensi, keandalan, dan kebutuhan pindah ke VPS.
11. (Opsional, di luar demo) Evaluasi migrasi telemetri ke TimescaleDB bila
    data menumpuk atau butuh agregasi/kompresi (7.1).
