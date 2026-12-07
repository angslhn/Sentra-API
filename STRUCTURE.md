# STRUCTURE.md — Struktur Proyek (Express.js REST API)

Acuan penempatan berkas agar konsisten seiring pertumbuhan proyek **Sentra**
(backend IoT Smart Home & Smart City). Dokumen ini melengkapi `AGENTS.md`
(aturan kerja) dan `SKILL.md` (pola penulisan kode).

> `database/schema.sql` sudah berisi skema awal dan `src/` sudah diisi lapisan
> fondasi (`config/`, `lib/`, `helpers/`, `middlewares/`) serta entry point
> (`app.ts`, `server.ts`). Struktur di bawah adalah **target** yang wajib
> diikuti saat fitur berikutnya ditambahkan.

---

## 1. Struktur Folder

Struktur target:

```
sentra/
├── database/                        schema.sql + migrations/
└── src/
    ├── @types/                      Tipe global TypeScript
    ├── config/                      Environment dan konstanta env
    ├── controllers/                 Terima req/res, panggil service
    ├── helpers/                     Fungsi murni yang mengenal domain/proyek
    ├── jobs/                        Cron/background job
    ├── lib/                         Konfigurasi/instance library pihak ketiga
    ├── middlewares/                 Middleware Express
    ├── routes/                      Definisi endpoint per domain
    ├── services/                    Business logic, orkestrasi
    ├── utils/                       Fungsi murni generik (datetime, generator, string)
    ├── validators/                  Validasi per domain
    │   └── inputs/                  Validasi per-field per entitas
    ├── websocket/                   Handler WebSocket (kalau ada)
    ├── app.ts                       Konfigurasi Express app
    └── server.ts                    Entry point (listen server)
```

### PostgreSQL (raw SQL, tanpa ORM)

```
database/
├── schema.sql
└── migrations/
    ├── 0001_create_users.sql
    └── 0002_create_devices.sql

src/
└── queries/
    └── user.ts                      camelCase, fungsi: findById, insert, updateById
```

Migration **manual berurutan** (`0001_`, `0002_`, dst) — bukan tool
migration (knex/node-pg-migrate). File migrasi yang sudah dijalankan
di environment manapun tidak pernah diedit; perubahan lanjutan selalu
file baru.

---

## 2. Peta Domain Sentra

Domain di bawah adalah rencana pembagian tanggung jawab. Satu domain
boleh tersebar di banyak layer dengan nama berkas yang sama (lihat
Aturan Umum 1).

| Domain      | Tanggung jawab                                                        | Layer utama                                       |
| ----------- | --------------------------------------------------------------------- | ------------------------------------------------- |
| `auth`      | Registrasi, login, ubah kata sandi, kode recovery, sesi JWT           | `routes`, `controllers`, `services`, `validators` |
| `user`      | Profil pengguna, preferensi dashboard (tanpa peran/admin)             | `controllers`, `services`, `queries`              |
| `device`    | Registri perangkat, kredensial + allowlist, status online, channel/Vn | `controllers`, `services`, `queries`, `ws`        |
| `zone`      | Rumah/ruangan (Smart Home) dan wilayah/zona (Smart City)              | `controllers`, `services`, `queries`              |
| `telemetry` | Penerimaan data sensor, penyimpanan riwayat, agregasi                 | `controllers`, `services`, `queries`, `ws`        |
| `command`   | Perintah aktuator, status eksekusi, antrean perintah                  | `controllers`, `services`, `queries`, `ws`        |

Saat domain baru ditambahkan, daftarkan juga scope-nya di
`COMMIT_CONVENTION.md` dan enum `commitlint.config.mjs` (bila berkas
tersebut sudah dibuat di proyek ini).

---

## 3. Penjelasan Setiap Direktori

### 3.1 `database/`

Menyimpan skema dan migrasi database. Berada di root repo sebagai
sibling `src/` karena bukan bagian dari kode aplikasi.

| Aturan       | Keterangan                                                         |
| ------------ | ------------------------------------------------------------------ |
| Isi          | `schema.sql` (sumber kebenaran) + `migrations/NNNN_nama.sql`       |
| Migrasi      | Berurutan manual, tidak pernah diedit setelah dijalankan           |
| Idempotensi  | `IF NOT EXISTS` hanya di `migrations/`; `schema.sql` untuk DB baru |
| Waktu        | Kolom waktu wajib UTC (`timestamptz` untuk PostgreSQL)             |
| Scope commit | `database`                                                         |

### 3.2 `src/@types/`

Menyimpan tipe global TypeScript yang dipakai lintas modul.

| Aturan       | Keterangan                                                |
| ------------ | --------------------------------------------------------- |
| Isi          | `globals.ts` dan tipe domain global                       |
| Bukan untuk  | Tipe yang hanya dipakai satu modul (taruh dekat modulnya) |
| Scope commit | `type`                                                    |

### 3.3 `src/config/`

Menyimpan pembacaan environment dan konstanta yang bergantung pada env.

| Aturan       | Keterangan                                           |
| ------------ | ---------------------------------------------------- |
| Isi          | `env.ts` dan konstanta konfigurasi                   |
| Bukan untuk  | Nilai rahasia hardcode; secret hanya dibaca dari env |
| Scope commit | `config`                                             |

### 3.4 `src/lib/`

Menyimpan konfigurasi/instance library pihak ketiga dan fungsi yang
menyentuh instance tersebut.

| Aturan       | Keterangan                                                |
| ------------ | --------------------------------------------------------- |
| Isi          | `pg.ts`, `jwt.ts`, `password.ts`, `rateLimit.ts`, `ws.ts` |
| Bukan untuk  | Fungsi murni generik; helper domain; pesan/error          |
| Scope commit | `lib`                                                     |

### 3.5 `src/utils/`

Menyimpan fungsi murni generik **tanpa konteks domain**, tanpa I/O.

| Aturan       | Keterangan                                                           |
| ------------ | -------------------------------------------------------------------- |
| Isi          | `datetime.ts`, `generator.ts`, `string.ts`, `number.ts`              |
| Impor        | Sebagai namespace: `import * as Datetime from "@/utils/datetime.js"` |
| Bukan untuk  | Impor `lib/`, `helpers/`, atau `@types` domain; akses `process.env`  |
| Scope commit | `utils`                                                              |

### 3.6 `src/helpers/`

Menyimpan fungsi murni yang **mengenal domain/proyek**, tanpa I/O
infrastruktur.

| Aturan       | Keterangan                                                      |
| ------------ | --------------------------------------------------------------- |
| Isi          | `response.ts`, `response-error.ts`, `logger.ts`, `auth-user.ts` |
| Bukan untuk  | Koneksi/instance library; akses database                        |
| Scope commit | `helper`                                                        |

### 3.7 `src/middlewares/`

Menyimpan middleware Express yang dipakai lintas route.

| Aturan       | Keterangan                                                                           |
| ------------ | ------------------------------------------------------------------------------------ |
| Isi          | `authorization.ts`, `device-authorization.ts`, `global-error.ts`, `login-limiter.ts` |
| Bukan untuk  | Business logic domain (taruh di `services/`)                                         |
| Scope commit | `middleware`                                                                         |

### 3.8 `src/validators/`

Menyimpan validasi input, dipisah antara validasi domain dan per-field.

| Aturan       | Keterangan                                                                 |
| ------------ | -------------------------------------------------------------------------- |
| Isi          | `validators/<domain>.validator.ts`, `validators/inputs/<entitas>.input.ts` |
| Bukan untuk  | Query database atau side effect di `inputs/`                               |
| Scope commit | `validator`                                                                |

### 3.9 `src/queries/`

Menyimpan query SQL PostgreSQL per entitas.

| Aturan       | Keterangan                                                                                      |
| ------------ | ----------------------------------------------------------------------------------------------- |
| Isi          | `user.ts`, `device.ts`, `device-channel.ts`, `telemetry.ts`, `command.ts` (camelCase, singular) |
| Bukan untuk  | Business logic; bentuk HTTP response                                                            |
| Scope commit | `query`                                                                                         |

### 3.10 `src/services/`

Menyimpan business logic, orkestrasi lintas query, dan transaksi.

| Aturan       | Keterangan                                     |
| ------------ | ---------------------------------------------- |
| Isi          | `<domain>.service.ts` sesuai peta domain       |
| Bukan untuk  | `res.json()`/`res.status()`; akses `req`/`res` |
| Scope commit | `service`                                      |

### 3.11 `src/controllers/`

Menerima request, memanggil service, lalu membentuk response HTTP.

| Aturan       | Keterangan                              |
| ------------ | --------------------------------------- |
| Isi          | `<domain>.controller.ts`                |
| Bukan untuk  | Query database langsung; business logic |
| Scope commit | `controller`                            |

### 3.12 `src/routes/`

Merakit middleware dan controller menjadi endpoint per domain.

| Aturan       | Keterangan                     |
| ------------ | ------------------------------ |
| Isi          | `<domain>.route.ts`            |
| Bukan untuk  | Business logic; query database |
| Scope commit | `route`                        |

### 3.13 `src/websocket/`

Menyimpan handler WebSocket untuk **server → dashboard** (telemetri live dan
status perangkat). Perangkat IoT **tidak** memakai WebSocket.

| Aturan       | Keterangan                                                             |
| ------------ | ---------------------------------------------------------------------- |
| Isi          | `<nama>.ws.ts`                                                         |
| Autentikasi  | JWT diperiksa saat handshake; identitas dari sesi, bukan payload event |
| Otorisasi    | Setiap event yang menyentuh perangkat dicek kepemilikannya             |
| Scope commit | `ws`                                                                   |

### 3.14 `src/jobs/`

Menyimpan cron/background job (mis. pembersihan telemetri lama).

| Aturan       | Keterangan      |
| ------------ | --------------- |
| Isi          | `<nama>.job.ts` |
| Scope commit | `job`           |

### 3.15 Berkas akar `src/`

| Berkas      | Isi                                               | Scope commit |
| ----------- | ------------------------------------------------- | ------------ |
| `app.ts`    | Konfigurasi Express app dan pemasangan middleware | `config`     |
| `server.ts` | Entry point, listen server, koneksi WebSocket     | `config`     |

---

## 4. Aturan Penempatan

| Jenis berkas                                                                                 | Lokasi                                                                | Suffix           |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------- |
| Route per domain                                                                             | `routes/<domain>.route.ts`                                            | `.route.ts`      |
| Controller per domain                                                                        | `controllers/<domain>.controller.ts`                                  | `.controller.ts` |
| Service per domain                                                                           | `services/<domain>.service.ts`                                        | `.service.ts`    |
| Query per entitas                                                                            | `queries/<entitas>.ts`                                                | tanpa suffix     |
| Validator domain/alur                                                                        | `validators/<domain>.validator.ts`                                    | `.validator.ts`  |
| Validator per-field per entitas                                                              | `validators/inputs/<entitas>.input.ts`                                | `.input.ts`      |
| Validator field lintas-entitas                                                               | `validators/inputs/shared.input.ts`                                   | `.input.ts`      |
| Cron/background job                                                                          | `jobs/<nama>.job.ts`                                                  | `.job.ts`        |
| Handler WebSocket                                                                            | `websocket/<nama>.ws.ts`                                              | `.ws.ts`         |
| Middleware generic                                                                           | `middlewares/<nama>.ts`                                               | tanpa suffix     |
| Middleware rate-limiter                                                                      | `middlewares/<fitur>-limiter.ts`                                      | `-limiter`       |
| Konfigurasi/instance library pihak ketiga (`pg`, `jwt`, `ws`, `rateLimit`)                   | `lib/<nama>.ts`                                                       | tanpa suffix     |
| Fungsi yang menyentuh instance library (mis. `withTransaction`, `verifyAccessToken`)         | `lib/<nama>.ts`                                                       | tanpa suffix     |
| Sesi, token, hash password, rate limiter                                                     | `lib/session.ts`, `lib/jwt.ts`, `lib/password.ts`, `lib/rateLimit.ts` | tanpa suffix     |
| Fungsi murni generik (datetime, generator, string, number)                                   | `utils/<nama>.ts`                                                     | tanpa suffix     |
| Fungsi murni yang mengenal domain/proyek (pesan, error, logger, response builder, auth-user) | `helpers/<nama>.ts`                                                   | tanpa suffix     |
| Tipe global                                                                                  | `@types/globals.ts`                                                   | —                |

### 4.1 Batas folder `lib/`, `utils/`, dan `helpers/`

Ini tiga folder yang paling sering tertukar. Batasnya **tegas**:

| Folder     | Isi                                                                                   | Contoh                                                          | Tidak boleh berisi                                                       |
| ---------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `lib/`     | Konfigurasi/instance library pihak ketiga dan fungsi yang menyentuh instance tersebut | `pg.ts`, `jwt.ts`, `password.ts`, `rateLimit.ts`, `ws.ts`       | Fungsi murni generik; helper domain; pesan/error                         |
| `utils/`   | Fungsi murni generik, **tanpa konteks domain**, tanpa I/O                             | `datetime.ts`, `generator.ts`, `string.ts`, `number.ts`         | Impor dari `lib/`, `helpers/`, atau `@types` domain; akses `process.env` |
| `helpers/` | Fungsi murni yang **mengenal domain/proyek**, tanpa I/O infrastruktur                 | `response-error.ts`, `response.ts`, `logger.ts`, `auth-user.ts` | Koneksi/instance library; akses database                                 |

Aturan singkat saat ragu:

1. Butuh **instance library** (koneksi DB, SDK, HTTP client) → `lib/`.
2. Tidak butuh instance, **tidak mengenal domain** (tanggal, angka, string) → `utils/`.
3. Tidak butuh instance, **mengenal domain** (`ResponseError`, `requireUser`, `hashDeviceSecret`) → `helpers/`.

Kalau masih ragu, tanya pengguna.

### 4.2 Validators

- `validators/<domain>.validator.ts` — validasi level domain/alur
  (mis. `auth.validator.ts`), menggabungkan beberapa field jadi satu
  keputusan (boleh/tidak lanjut), biasanya memanggil `inputs/` di
  baliknya.
- `validators/inputs/<entitas>.input.ts` — validasi per-field milik
  satu entitas (mis. `device.input.ts` isinya `name`, `zone_id`,
  `type`).
- `validators/inputs/shared.input.ts` — field yang genuinely dipakai
  lintas entitas dan tidak logis dimiliki satu entitas tertentu (mis.
  `otp`, `token`, `identifier` yang dipakai di alur auth tapi bukan
  field entitas User itu sendiri).

Field yang terlihat lintas-entitas tapi sebenarnya milik satu entitas
(mis. `password` — itu field User, dipakai ulang dari flow manapun)
tetap tinggal di `inputs/user.input.ts`. `shared.input.ts` khusus
untuk field yang memang bukan milik entitas mana pun.

---

## 5. Aturan Penamaan

| Jenis              | Konvensi                      | Contoh                                      |
| ------------------ | ----------------------------- | ------------------------------------------- |
| Route              | kebab-case + `.route.ts`      | `device.route.ts`                           |
| Controller         | kebab-case + `.controller.ts` | `device.controller.ts`                      |
| Service            | kebab-case + `.service.ts`    | `telemetry.service.ts`                      |
| Query (SQL)        | camelCase, tanpa suffix       | `device.ts` (di `queries/`)                 |
| Validator domain   | kebab-case + `.validator.ts`  | `auth.validator.ts`                         |
| Validator input    | kebab-case + `.input.ts`      | `device.input.ts`                           |
| Job                | kebab-case + `.job.ts`        | `telemetry-cleanup.job.ts`                  |
| WebSocket handler  | kebab-case + `.ws.ts`         | `telemetry.ws.ts`                           |
| Middleware generic | kebab-case                    | `authorization.ts`, `global-error.ts`       |
| Middleware limiter | `<fitur>-limiter.ts`          | `login-limiter.ts`                          |
| Helper / lib       | kebab-case                    | `response-error.ts`, `pg.ts`, `datetime.ts` |
| Fungsi (exported)  | camelCase                     | `findById`, `signUp`, `signIn`              |

Catatan: nama file entitas di `queries/` selalu **singular** (`device.ts`,
bukan `devices.ts`) — file merepresentasikan satu entitas/konsep, bukan
koleksi. Tabel di database boleh plural (`devices`), itu wajar karena tabel
memang menyimpan banyak baris; tapi file yang merepresentasikan entitas
tetap singular.

---

## 6. Pola Export

Semua layer (controllers, services, queries/models, validators)
memakai named export per fungsi, diimpor sebagai namespace dengan
alias PascalCase:

```ts
export const findById = async (id: string): Promise<DeviceData | undefined> => { ... }
export const updateById = async (data: Partial<DeviceData>): Promise<void> => { ... }
```

```ts
import * as DeviceService from '@/services/device.service.js';

await DeviceService.findById(id);
```

Alasan: satu file bisa punya banyak fungsi terkait tanpa membuat
banyak file kecil-kecil, dan pemanggil selalu jelas fungsi itu dari
domain mana (`DeviceService.findById`, bukan `findById` polos yang
ambigu begitu diimpor dari banyak tempat).

Untuk `utils/` yang mengekspor beberapa fungsi, aturannya sama:
diimpor sebagai namespace PascalCase (`import * as Datetime from
"@/utils/datetime.js"`). Untuk `lib/` dan `helpers/` yang mengekspor
**satu** hal utama, `export default` boleh dipakai; untuk yang
mengekspor beberapa hal setara, pakai named export. Tipe dan
konstanta pendukung **selalu named**, meskipun fungsi utamanya
default.

---

## 7. Ringkasan Scope Commit per Folder

Scope mengikuti `COMMIT_CONVENTION.md`. Scope baru wajib ditambahkan
ke `COMMIT_CONVENTION.md` dan enum `commitlint.config.mjs` (bila sudah
ada) sebelum dipakai.

| Folder / Berkas            | Scope        |
| -------------------------- | ------------ |
| `database/`                | `database`   |
| `src/@types/`              | `type`       |
| `src/config/`              | `config`     |
| `src/lib/`                 | `lib`        |
| `src/utils/`               | `utils`      |
| `src/helpers/`             | `helper`     |
| `src/middlewares/`         | `middleware` |
| `src/validators/`          | `validator`  |
| `src/queries/`             | `query`      |
| `src/services/`            | `service`    |
| `src/controllers/`         | `controller` |
| `src/routes/`              | `route`      |
| `src/websocket/`           | `ws`         |
| `src/jobs/`                | `job`        |
| Berkas `.md` di root repo  | `docs`       |
| `package.json`, dependensi | `deps`       |

Untuk perubahan yang menyentuh satu alur bisnis lintas layer
(controller + service + query untuk fitur yang sama), gunakan scope
**domain** (`auth`, `user`, `device`, `zone`, `telemetry`, `command`) —
bukan dipecah per layer.

---

## 8. Aturan Umum

1. Satu domain boleh tersebar di banyak folder layer (`routes/`,
   `controllers/`, `services/`, `validators/`) dengan nama file yang
   sama persis minus suffix — bukan dikelompokkan jadi satu folder
   per fitur.
2. Alur request: `routes/` → `middlewares/` (auth/validasi/rate-limit)
   → `controllers/` (bentuk request/response) → `services/`
   (business logic) → `queries/` (akses data).
3. Controller tidak boleh langsung memanggil `queries/` — wajib lewat
   `services/`. Service tidak boleh langsung membentuk HTTP response
   (`res.json()`) — itu tugas controller.
4. Batas tiga folder:
   - **`lib/`** — konfigurasi/instance library pihak ketiga
     (`pg.ts`, `jwt.ts`, `password.ts`, `rateLimit.ts`, `ws.ts`) dan
     fungsi yang menyentuh instance tersebut (mis. `withTransaction`,
     `verifyAccessToken`).
   - **`utils/`** — fungsi murni **generik tanpa konteks domain**
     (`datetime.ts`, `generator.ts`, `string.ts`, `number.ts`).
     Tidak boleh mengimpor `lib/`, `helpers/`, atau `@types` domain.
   - **`helpers/`** — fungsi murni yang **mengenal domain/proyek**
     (`response-error.ts`, `response.ts`, `logger.ts`, `auth-user.ts`).
     Tidak boleh menyimpan state atau koneksi.
5. Validasi per-field (`validators/inputs/`) tidak boleh memanggil
   database atau melakukan side effect — murni cek bentuk/format
   data. Validasi yang butuh cek ke database (mis. cek username sudah
   terdaftar) masuk ke `validators/<domain>.validator.ts`.
6. Migration SQL PostgreSQL berurutan manual, tidak pernah diedit
   setelah dijalankan di environment manapun — file baru untuk
   perubahan lanjutan.
7. `jobs/` dan `websocket/` hanya dipakai kalau proyek memang butuh
   background job/real-time — tidak wajib ada di semua proyek Express.
8. **Waktu selalu UTC di database.** Kolom waktu di PostgreSQL bertipe
   `timestamptz` (UTC). Server **tidak** mengonversi ke zona waktu
   pengguna; response API mengembalikan **ISO string UTC**
   (`date.toISOString()` atau lewat `utils/datetime.ts`). Konversi ke
   zona perangkat dilakukan oleh **konsumen** (web/mobile), bukan
   server. Jangan menulis offset hardcode (`+07:00`) di kode.
9. **Kolom `DATE` adalah pengecualian.** Tanggal tanpa jam (mis.
   tanggal lahir, tanggal acara) tidak punya zona waktu, jadi
   dikirim sebagai teks `YYYY-MM-DD` (`<kolom_date>::text` di
   PostgreSQL) dan dibaca konsumen sebagai tanggal saja. Jangan diubah
   jadi objek `Date` UTC, karena tanggalnya bisa bergeser satu hari.

---

Terakhir diperbarui: 2026
Berlaku untuk: Sentra v1.0+
