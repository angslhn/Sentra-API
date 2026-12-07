# COMMIT_CONVENTION.md — Konvensi Commit (Express.js REST API)

Mengadopsi [Conventional Commits](https://www.conventionalcommits.org/)
dengan deskripsi bahasa utama proyek (formal).

---

## Format

```
<tipe>(<scope>): <deskripsi>
```

| Bagian         | Aturan                                              |
| -------------- | --------------------------------------------------- |
| `tipe`         | Wajib, salah satu dari daftar di bawah              |
| `scope`        | Wajib, area codebase (lihat daftar scope proyek)    |
| `deskripsi`    | Wajib, kata kerja di awal, huruf kecil, tanpa titik |
| Panjang header | Maksimal 150 karakter                               |

## Tipe

| Tipe       | Kapan dipakai                          |
| ---------- | -------------------------------------- |
| `feat`     | Fitur, endpoint, fungsi baru           |
| `fix`      | Perbaikan bug atau perilaku tak sesuai |
| `refactor` | Ubah struktur tanpa ubah perilaku      |
| `chore`    | Konfigurasi, dependensi, aset          |
| `docs`     | Dokumentasi saja                       |
| `test`     | Pengujian                              |
| `release`  | Penanda rilis versi                    |

Catatan: kata kerja bahasa utama (tambah, ubah, hapus, perbaiki,
lengkapi) dipakai di **deskripsi**, bukan sebagai tipe.

## Daftar Scope

Daftar ini **harus sama persis** dengan enum `scope-enum` di
`commitlint.config.mjs`. Kalau tidak sama, commit-nya ditolak linter.
Setiap scope dipetakan ke folder/berkas nyata (lihat `STRUCTURE.md`).

**Layer / infrastruktur**

| Scope        | Folder / berkas                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| `route`      | `src/routes/<domain>.route.ts`                                                                               |
| `controller` | `src/controllers/<domain>.controller.ts`                                                                     |
| `service`    | `src/services/<domain>.service.ts`                                                                           |
| `query`      | `src/queries/<entitas>.ts`                                                                                   |
| `validator`  | `src/validators/<domain>.validator.ts`                                                                       |
| `input`      | `src/validators/inputs/<entitas>.input.ts`                                                                   |
| `job`        | `src/jobs/<nama>.job.ts`                                                                                     |
| `ws`         | `src/websocket/<nama>.ws.ts`                                                                                 |
| `middleware` | `src/middlewares/`                                                                                           |
| `lib`        | `src/lib/` — instance library (`pg.ts`, `jwt.ts`, `password.ts`, `rateLimit.ts`, `ws.ts`)                    |
| `utils`      | `src/utils/` — fungsi murni generik (`datetime.ts`, `generator.ts`, `string.ts`)                             |
| `helper`     | `src/helpers/` — fungsi murni yang mengenal domain (`response-error.ts`, `response.ts`, `logger.ts`)         |
| `type`       | `src/@types/`                                                                                                |
| `config`     | `src/config/`, `src/app.ts`, `src/server.ts`, `tsconfig*.json`, `eslint.config.mjs`, `commitlint.config.mjs` |
| `database`   | `database/` — skema dan migrasi                                                                              |
| `docs`       | perubahan yang menyentuh beberapa dokumen sekaligus                                                          |
| `deps`       | `package.json`, `package-lock.json`                                                                          |

`validator` dan `input` sengaja dipisah: `validators/<domain>.validator.ts`
menggabungkan beberapa field jadi satu keputusan (boleh cek database),
sedangkan `validators/inputs/<entitas>.input.ts` murni memeriksa
bentuk/format satu field.

Jangan tertukar: `lib` ≠ `utils` ≠ `helper` ≠ `service`. `lib` untuk
konfigurasi/instance library pihak ketiga, `utils` untuk fungsi murni
generik, `helper` untuk fungsi murni yang mengenal domain, `service`
untuk logika domain dan transaksi.

**Domain** — satu alur bisnis spesifik:

| Scope       | Cakupan                                                        |
| ----------- | -------------------------------------------------------------- |
| `auth`      | registrasi, login, ubah kata sandi, kode recovery, sesi JWT    |
| `user`      | profil dan preferensi dashboard                                |
| `device`    | registri perangkat, kredensial + allowlist, channel/Vn, status |
| `zone`      | rumah/ruangan (Smart Home) dan wilayah (Smart City)            |
| `telemetry` | penerimaan, penyimpanan, dan agregasi data sensor              |
| `command`   | perintah aktuator, ack, dan status eksekusi                    |

**Dokumentasi** — scope mengikuti nama berkas: `readme`, `soul`,
`agents`, `structure`, `skill`, `code-review`, `commit-convention`,
`prd`, `authorization`. Pakai `docs` hanya bila satu commit menyentuh
beberapa dokumen sekaligus.

Menambah scope baru **wajib** mengubah dua tempat sekaligus: enum
`scope-enum` di `commitlint.config.mjs` dan tabel di atas.

### Kapan pakai scope layer vs scope domain

- **Scope layer** — perubahan infrastruktur/reusable yang tidak
  terikat satu alur bisnis spesifik (nambah helper baru, ubah
  konfigurasi lib, perbaiki middleware generic yang dipakai banyak
  domain, helper datetime di `utils/`).
- **Scope domain** — perubahan yang tentang satu alur bisnis
  spesifik, walau menyentuh banyak layer sekaligus (controller +
  service + route untuk fitur yang sama) — scope tetap satu nama
  domain, bukan dipecah jadi beberapa commit per layer kecuali
  memang perubahan logisnya terpisah.

Kalau ambigu (perubahan infrastruktur tapi cuma dipakai satu domain),
pilih scope domain — itu yang lebih informatif buat orang yang baca
commit log nanti.

## Contoh Benar

```
feat(auth): tambah endpoint ubah kata sandi
feat(device): tambah endpoint registrasi perangkat dengan tiga kredensial
feat(device): tambah allowlist device_id sebelum telemetri diproses
feat(telemetry): simpan agregat 10 detik per perangkat
feat(command): kirim perintah pending lewat response telemetri
feat(ws): dorong pembaruan channel ke dashboard
fix(controller): perbaiki status response hapus perangkat
fix(device): perbaiki pencocokan hash secret yang selalu gagal
refactor(validator): pecah validasi channel jadi per tipe
feat(query): tambah findActiveByDashboard untuk daftar perangkat
fix(middleware): perbaiki device-authorization yang menerima secret kosong
feat(job): tambah cron pembersihan telemetri kedaluwarsa
feat(lib): tambah pool PostgreSQL dengan withTransaction
feat(utils): tambah fungsi toIsoUtc untuk response ISO UTC
feat(helper): tambah builder response standar
chore(deps): tambah commitlint dan husky
chore(config): tambah environment variable secret JWT
chore(database): tambah migrasi tabel device_channels
docs(structure): perjelas batas folder lib, utils, dan helpers
docs(prd): lengkapi alur perintah aktuator
docs(commit-convention): samakan daftar scope dengan commitlint
```

## Penegakan Otomatis

- `commitlint.config.mjs` memeriksa tipe, scope, dan panjang header.
  Scope yang tidak ada di enum ditolak.
- `.husky/commit-msg` menjalankan `commitlint` untuk setiap pesan commit.
- `.husky/pre-commit` menjalankan `lint-staged` (ESLint + Prettier pada
  berkas yang di-stage), sehingga commit yang lolos juga sudah rapi.
- Kedua hook aktif setelah `git init` dan `npm install` menjalankan
  `prepare: husky`.

## Urutan Commit (hulu ke hilir)

Commit modul fondasi dulu agar tiap commit bisa berdiri sendiri:

```
config → database/schema → types → lib → utils → helpers → middlewares →
validators → queries → services → controllers → routes →
jobs atau websocket → fitur per domain
```

`lib` (konfigurasi/instance library) dan `utils` (fungsi murni
generik) ditaruh **sebelum** `helpers` (fungsi murni yang mengenal
domain), karena `helpers` biasanya bergantung pada tipe domain yang
sudah mapan, bukan sebaliknya. `middlewares` ditaruh setelah
`helpers`/`utils` karena middleware memakai `ResponseError`,
`requireUser`, dan helper lain di `helpers/`; middleware sendiri
tidak bergantung ke layer yang lebih dalam (`services/`, `queries/`).
`routes` paling belakang karena merakit semua layer di atasnya
(middleware + controller) jadi satu endpoint yang bisa diakses.

## Larangan

- Pesan tanpa tipe/scope/konteks (`update`, `fix bug`, `wip`).
- Satu commit berisi banyak perubahan tak berhubungan.
- Scope layer dipakai padahal perubahannya sebenarnya spesifik satu
  domain bisnis (pilih scope domain supaya commit log informatif).
- Scope `lib` dipakai untuk fungsi murni generik (pakai `utils`), atau
  scope `utils` dipakai untuk konfigurasi/instance library (pakai
  `lib`).
- Scope yang belum ada di enum `commitlint.config.mjs` (commit ditolak
  linter), atau scope yang tidak ada di daftar di atas.
