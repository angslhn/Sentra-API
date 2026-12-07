# Sentra

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Express.js-5-404D59?style=for-the-badge&logo=express&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/WebSocket-010101?style=for-the-badge&logo=socketdotio&logoColor=white" />
</p>

> Backend REST API & real-time server untuk dashboard **IoT Smart Home** dan **Smart City** — menerima telemetri perangkat, mengeksekusi perintah aktuator, dan mendorong pembaruan status ke dashboard tanpa polling.

**Sentra** adalah backend terpusat yang mengelola perangkat IoT pada dua skala: rumah pintar dan kota pintar. Dibangun dengan **Node.js, Express, TypeScript, dan PostgreSQL**, aplikasi ini memadukan REST API untuk operasi request-response dengan WebSocket untuk aliran data sensor dan status perangkat secara real-time.

> **Status:** backend masih tahap awal. Skema database awal sudah ada di
> `database/schema.sql`, begitu pula lapisan fondasi (`config/`, `lib/`,
> `helpers/`, `middlewares/`) serta entry point `app.ts` dan `server.ts`.
> Endpoint bisnis belum diisi, sehingga dokumen ini masih menjadi acuan target
> pengembangan.

---

## Fitur Utama

### Smart Home

- **Kontrol Lampu Otomatis & Manual** — penjadwalan nyala/mati lampu berdasarkan waktu, tetap dapat dikontrol manual dari dashboard
- **Pintu Garasi Otomatis** — deteksi kendaraan untuk membuka garasi dan menutupnya kembali setelah kendaraan menjauh
- **Pintu Depan Terkendali** — pembukaan pintu melalui dashboard dengan pengamanan akses
- **Alarm Kebakaran** — notifikasi dan alarm saat sensor api mendeteksi bahaya
- **Monitoring Suhu & Kelembapan** — pengiriman data sensor secara berkala ke dashboard
- **Prioritas Keselamatan** — alarm keselamatan selalu mengalahkan perintah manual dan otomatis

### Smart City

- **Penerangan Jalan Umum** — pemantauan status dan penjadwalan lampu jalan per zona
- **Pemantauan Lingkungan** — pengumpulan data kualitas udara, suhu, dan kelembapan dari titik-titik kota
- **Manajemen Perangkat Terdistribusi** — registri perangkat per wilayah/zona beserta status online/offline
- **Telemetri Real-Time** — aliran data sensor ke dashboard melalui WebSocket

### Backend & API

- **REST API** — autentikasi pengguna, manajemen perangkat & zona, perintah aktuator, dan riwayat telemetri
- **WebSocket** — pengiriman status perangkat dan data sensor secara real-time
- **PostgreSQL** — penyimpanan perangkat, telemetri, dan riwayat perintah dengan waktu UTC
- **Keamanan Berlapis** — Helmet, CORS, rate limiter, dan validasi input di server
- **Lapisan Terpisah** — `routes` → `middlewares` → `controllers` → `services` → `queries`, tanpa melewati lapisan

> Modul Smart City masih berupa rencana. Detail akhirnya mengikuti kebutuhan dashboard.

---

## Tech Stack

### Framework & Bahasa

- **Node.js** — runtime server
- **Express.js 5** — framework HTTP
- **TypeScript** — bahasa utama, strict typing

### Database & Real-Time

- **PostgreSQL** — database utama, diakses lewat driver `pg` dengan query SQL langsung
- **`ws`** — WebSocket native untuk telemetri dan status perangkat

### Keamanan

- **Helmet** — header keamanan HTTP
- **CORS** — pembatasan origin
- **Express Rate Limit** — proteksi endpoint sensitif

### Tooling & Dev

- **ESLint + Prettier** — lint dan format kode
- **Nodemon** — hot reload saat development
- **`tsc` + `tsc-alias`** — build produksi
- **`dotenv-flow`** — manajemen environment

---

## Struktur Proyek

```text
sentra/
├── database/
│   └── schema.sql                   Skema database awal
├── src/                             Kode aplikasi
│   ├── @types/                      Tipe global TypeScript
│   ├── config/                      Environment dan konstanta
│   ├── controllers/                 Terima req/res, panggil service
│   ├── helpers/                     Fungsi murni yang mengenal domain
│   ├── jobs/                        Cron/background job
│   ├── lib/                         Konfigurasi/instance library pihak ketiga
│   ├── middlewares/                 Middleware Express
│   ├── queries/                     Query SQL per entitas
│   ├── routes/                      Definisi endpoint per domain
│   ├── services/                    Business logic dan orkestrasi
│   ├── utils/                       Fungsi murni generik
│   ├── validators/                  Validasi per domain
│   │   └── inputs/                  Validasi per-field per entitas
│   ├── websocket/                   Handler WebSocket
│   ├── app.ts                       Konfigurasi Express app
│   └── server.ts                    Entry point server
├── package.json
└── tsconfig.json
```

Aturan penempatan, penamaan, dan scope commit per folder dijelaskan lengkap di [`STRUCTURE.md`](./STRUCTURE.md).

---

## Arsitektur Sistem

Alur request wajib melewati lapisan berurutan agar logika bisnis tidak bercampur dengan HTTP:

```text
routes/ → middlewares/ → controllers/ → services/ → queries/ → PostgreSQL
```

Perangkat IoT dan dashboard berkomunikasi dengan API melalui REST untuk perintah/CRUD dan WebSocket untuk pembaruan real-time:

```mermaid
flowchart LR
    Device[Perangkat IoT] -->|HTTP Telemetri| API[Sentra API]
    API -->|WebSocket Status| Dashboard[Dashboard IoT]
    Dashboard -->|REST Perintah| API
    API --> DB[(PostgreSQL)]
```

---

## Setup & Instalasi

### Prasyarat

- Node.js versi LTS
- PostgreSQL
- npm

### Langkah

```bash
# Clone repositori
git clone <url-repositori> sentra
cd sentra

# Instal dependensi
npm install

# Salin contoh env, lalu isi nilainya
cp .env.example .env

# Jalankan di mode development
npm run dev

# Cek server (respons: {"title":"OK","message":"Server berjalan."})
curl http://localhost:3000/health
```

### Environment Variables

Proyek memakai `dotenv-flow`. Salin `.env.example` menjadi `.env` di root proyek, lalu isi nilainya (jangan di-commit). Variabel wajib yang kosong menggagalkan startup.

| Variabel                       | Wajib | Default       | Keterangan                                        |
| ------------------------------ | ----- | ------------- | ------------------------------------------------- |
| `NODE_ENV`                     | Tidak | `development` | Mode aplikasi (`development`/`test`/`production`) |
| `PORT`                         | Tidak | `3000`        | Port HTTP server                                  |
| `DATABASE_URL`                 | Ya    | —             | Connection string PostgreSQL                      |
| `JWT_SECRET`                   | Ya    | —             | Secret penanda tangan JWT, minimal 32 karakter    |
| `CORS_ORIGIN`                  | Tidak | kosong        | Origin dashboard yang diizinkan, dipisahkan koma  |
| `TELEMETRY_RETENTION_DAYS`     | Tidak | `7`           | Retensi telemetri dalam hari                      |
| `DEVICE_OFFLINE_AFTER_SECONDS` | Tidak | `60`          | Ambang perangkat dianggap offline                 |
| `COMMAND_TTL_SECONDS`          | Tidak | `30`          | Umur command sebelum ditandai `expired`           |

### Scripts

| Perintah           | Fungsi                                      |
| ------------------ | ------------------------------------------- |
| `npm run dev`      | Jalankan server dengan Nodemon (hot reload) |
| `npm run build`    | Kompilasi TypeScript ke `dist/`             |
| `npm start`        | Jalankan hasil build (`dist/server.js`)     |
| `npm run lint`     | Periksa kode dengan ESLint                  |
| `npm run lint:fix` | Perbaiki pelanggaran lint otomatis          |
| `npm run format`   | Format kode dengan Prettier                 |

### Setup Database

Skema awal berada di `database/schema.sql`. Terapkan ke PostgreSQL:

```bash
psql "$DATABASE_URL" -f database/schema.sql
```

Perubahan lanjutan pada database yang sudah berjalan wajib lewat berkas migrasi berurutan di `database/migrations/` (`0001_...sql`, `0002_...sql`, dst).

---

## Dokumentasi Proyek

Dokumen proyek berikut semuanya berupa berkas `*.md`; dokumen konvensi dibaca berurutan sebelum menulis kode:

| Urutan | Dokumen                | Penjelasan                                                                                                           |
| ------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1      | `README.md`            | Gambaran umum proyek, fitur, arsitektur, dan cara memulai (dokumen ini).                                             |
| 2      | `SOUL.md`              | Filosofi dan prinsip arsitektur: kontrak response, atomicity, keamanan berlapis, statelessness.                      |
| 3      | `AGENTS.md`            | Panduan agen: dokumen wajib baca, aturan bahasa, penempatan berkas, keamanan, dan protokol ketidaksesuaian.          |
| 4      | `STRUCTURE.md`         | Struktur folder, aturan penempatan/penamaan berkas, pola export, dan scope commit per folder.                        |
| 5      | `COMMIT_CONVENTION.md` | Format commit (`<tipe>(<scope>): <deskripsi>`), daftar tipe dan scope, serta penegakan lewat commitlint + husky.     |
| 6      | `SKILL.md`             | Cara menulis kode: kontrak response, template per lapisan, pola query aman, autentikasi, WebSocket, dan job.         |
| 7      | `PRD.md`               | **Rancangan/perencanaan produk** — alur dasar telemetri, perintah, dan keputusan demo (masih draft, bukan final).    |
| 8      | `CODE_REVIEW.md`       | Prosedur audit menyeluruh sebelum production: fase prasyarat, fondasi, telusur per alur, dan format laporan temuan.  |
| 9      | `AUTHORIZATION.md`     | Batas kewenangan agen di mesin: larangan menulis di lokasi sistem, pembacaan secret, dan pengelolaan file sementara. |

---

## Roadmap

- [x] Skema database PostgreSQL (`database/schema.sql`): akun, zona, perangkat, channel, state, telemetri, perintah
- [ ] Lapisan fondasi backend: config, koneksi PostgreSQL, helper response, middleware error, entry point Express
- [ ] Autentikasi pengguna dan otorisasi per perangkat/zona
- [ ] REST API manajemen perangkat dan pengiriman perintah aktuator
- [ ] WebSocket untuk telemetri dan status perangkat real-time
- [ ] Integrasi perangkat IoT: pengiriman telemetri dan penerimaan perintah
- [ ] Modul Smart City: penerangan jalan dan pemantauan lingkungan
- [ ] UI Dasbor (grafik, switch, status) dan halaman Pengaturan (profil, perangkat, channel) — ditunda sampai API stabil

---

## Keamanan

- Jangan pernah menulis nilai asli environment variable, token, atau kredensial perangkat ke kode, dokumentasi, maupun riwayat commit
- Seluruh validasi input dilakukan di server; identitas pengguna diambil dari sesi/JWT, bukan dari body request
- Operasi lintas baris yang harus atomik dijalankan di database (transaksi), bukan cek-lalu-tulis di aplikasi

---

## Developer

**Aang Solihin**
