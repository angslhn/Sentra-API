# SKILL.md — Cara Menulis Kode Backend Express.js

Dokumen ini adalah panduan bagaimana menulis kode backend Express.js + TypeScript dengan PostgreSQL (raw SQL) yang konsisten dengan SOUL.md, AGENT.md, dan STRUCTURE.md. Gunakan setiap kali menambah atau mengubah endpoint, route, controller, service, query, validator, middleware, autentikasi (JWT, password, kode recovery, autentikasi perangkat), WebSocket, atau job. Berisi alur kerja, template kode per lapisan, pola query yang aman dan atomik, serta checklist self-check sebelum melapor. Peran dokumen lain:

| Dokumen          | Menjawab                                                     |
| ---------------- | ------------------------------------------------------------ |
| `SOUL.md`        | Mengapa: prinsip arsitektur                                  |
| `AGENT.md`       | Apa yang wajib/dilarang, dan kapan berhenti bertanya         |
| `STRUCTURE.md`   | Di mana berkas ditaruh dan bagaimana dinamai                 |
| `SKILL.md` (ini) | Bagaimana menulisnya: alur, template, pola, checklist        |
| `CODE_REVIEW.md` | Bagaimana kode diaudit (dipakai terpisah, bukan saat coding) |

Jika dokumen ini bertentangan dengan `SOUL.md`, `AGENT.md`, atau
`STRUCTURE.md`, dokumen-dokumen itu yang menang. Laporkan
pertentangannya ke pengguna (lihat `AGENT.md` Bagian 8).

---

## 0. Cara Memakai Dokumen Ini

1. **Selalu baca** Bagian 1, 2, 3, dan 10. Bagian lain dibaca sesuai tugas:

   | Tugas                                                | Bagian |
   | ---------------------------------------------------- | ------ |
   | Endpoint/CRUD baru                                   | 1–5    |
   | Mengubah query atau skema                            | 5      |
   | Login, register, JWT, ubah kata sandi, kode recovery | 6      |
   | Autentikasi perangkat (header + secret)              | 6.5    |
   | WebSocket, job/cron                                  | 7      |
   | Test, konfigurasi, logging                           | 8      |

2. **Tiru repo dulu.** Sebelum menulis, cari satu atau dua berkas serupa
   yang sudah ada (route/service domain lain) dan ikuti polanya persis.
   Template di bawah adalah _fallback_ bila belum ada contoh.
3. **Cocokkan asumsi template** dengan kode aktual sebelum memakainya:
   - `ResponseError(statusCode, title, message)` di
     `@/helpers/response-error.js`. Cek lokasi dan signature aslinya.
   - `req.user` bertipe `AuthUser` (augmentasi di `@types/globals.ts`).
   - `pool` dan `withTransaction` di `lib/pg.ts`.
   - `env` di `config/env.ts` (lihat 8.1) — field dan boolean turunan
     yang dipakai template bisa beda nama di proyek nyata; cocokkan dulu.
   - Validasi: contoh memakai fungsi TypeScript biasa. Jika
     `package.json` sudah punya library validasi (zod, joi, dll.), pakai
     itu. Jangan menambah dependency tanpa persetujuan (`AGENT.md` Bagian 9).
   - Route diekspor sebagai `export default router`.
   - Waktu: server mengembalikan ISO string UTC; konsumen (web/mobile)
     mengonversi ke zona perangkat (`STRUCTURE.md` Aturan Umum 8).
   - Contoh memakai **PostgreSQL** dan domain `story`. Di Sentra, domain
     nyata adalah `auth`, `user`, `device`, `zone`, `telemetry`, `command`,
     dan `alert` — `story` hanya ilustrasi bentuk kode.
4. Template bukan izin melewati checkpoint `AGENT.md` Bagian 10: perubahan
   skema database, dependency baru, dan hal yang menyentuh keamanan
   **ditanyakan dulu** ke pengguna.

---

## 1. Alur Menambah Fitur (Hulu → Hilir)

Urutan ini sama dengan urutan commit (`SOUL.md` poin 7): fondasi dulu,
konsumen kemudian.

1. **Skema** — perubahan tabel: `database/schema.sql` + file migrasi baru
   berurutan. _Checkpoint: tanya pengguna sebelum mengubah skema._ Kolom
   waktu wajib UTC (`timestamptz` di PostgreSQL).
2. **Tipe** — tipe baris/input di `@types/` (nama field = nama kolom).
3. **Query** — `queries/<entitas>.ts`.
4. **Validator** — `validators/inputs/<entitas>.input.ts`, lalu
   `validators/<domain>.validator.ts`.
5. **Service** — otorisasi kepemilikan (tanpa peran), aturan bisnis,
   transaksi.
6. **Controller** — tipis: baca request, validasi, panggil service, kirim
   response.
7. **Route** — pasang path, `authorization`, dan rate limiter bila
   endpoint sensitif.
8. **Test** — logika murni (validator, helper, kalkulasi di service,
   `utils/datetime.ts`).
9. **Verifikasi** — `tsc --noEmit`, lint, test, lalu checklist Bagian 10.

---

## 2. Kontrak Response dan Error

- Bentuk response: `{ title, message, data? }`. Sukses/gagal ditentukan
  oleh **status HTTP**, bukan field `status` di body.
- Kegagalan dilempar sebagai `ResponseError`. Controller hanya
  `try { ... } catch (err: unknown) { next(err); }`. `next(err)` ditulis
  eksplisit supaya aman di Express 4 maupun 5 (Express 4 tidak
  meneruskan promise yang ditolak secara otomatis; cek versi di
  lockfile).
- Error handler global (`middlewares/global-error.ts`) punya satu
  tugas: `ResponseError` → kirim status, `title`, `message` dari error
  itu; error lain → 500 dengan pesan generik. Stack, teks query, dan
  pesan database hanya ke log, **tidak pernah** ke response.
- Jangan membentuk response error sendiri di controller atau service.
- Respons data per-pengguna: `res.set("Cache-Control", "private, no-store")`.
- **Waktu di response selalu ISO string UTC** (`date.toISOString()` atau
  lewat `utils/datetime.ts`). Konsumen yang mengonversi ke zona
  perangkat. Jangan mengembalikan waktu lokal atau offset hardcode.

| Status | Dipakai untuk                                                 |
| ------ | ------------------------------------------------------------- |
| 200    | Sukses baca/ubah                                              |
| 201    | Resource baru dibuat                                          |
| 400    | Input tidak valid (tipe, panjang, format)                     |
| 401    | Belum masuk / token salah / token kedaluwarsa                 |
| 403    | Sudah masuk tapi dilarang aturan bisnis/izin lain             |
| 404    | Resource tidak ada **atau bukan milik pengguna** (pesan sama) |
| 409    | Konflik: duplikat atau status tidak mengizinkan               |
| 429    | Terlalu banyak request (rate limit)                           |
| 500    | Kesalahan tak terduga (pesan generik)                         |

Satu situasi, satu status di seluruh API. Status yang salah (200 untuk
kegagalan, 500 untuk input salah) adalah bug.

---

## 3. Aturan Per Lapisan

| Lapisan               | Tugas                                                                                   | Tidak boleh                                    |
| --------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `routes/`             | Pasang path, middleware, handler                                                        | Berisi logika                                  |
| `middlewares/`        | Autentikasi (identitas), rate limit                                                     | Otorisasi resource, aturan bisnis              |
| `controllers/`        | Baca `req`, validasi, panggil service, kirim `res`                                      | Memanggil `queries/`, aturan bisnis            |
| `services/`           | Otorisasi, aturan bisnis, transaksi, melempar `ResponseError`                           | `res.json()` / `res.status()`                  |
| `queries/`            | Akses data, scoping `user_id`                                                           | Aturan bisnis; keputusan boleh/tidak           |
| `validators/inputs/`  | Cek bentuk/format per field (murni)                                                     | Akses database, side effect                    |
| `validators/<domain>` | Menggabungkan field jadi satu keputusan; boleh cek ke database                          | `res.*`                                        |
| `lib/`                | Konfigurasi/instance library pihak ketiga; koneksi, sesi, token, password, rate limiter | Aturan bisnis; fungsi murni generik            |
| `utils/`              | Fungsi murni generik (datetime, generator)                                              | Impor `lib/`, `helpers/`, atau `@types` domain |
| `helpers/`            | Fungsi murni yang mengenal domain (`ResponseError`, `requireUser`, `logger`)            | Koneksi/instance library                       |

Konvensi kode (rinci di `AGENT.md` 4.1 dan 4.3, `STRUCTURE.md`):

- Named export per fungsi; impor sebagai namespace PascalCase:
  `import * as StoryService from "@/services/story.service.js"`.
- Impor memakai alias `@/` dan ekstensi `.js`.
- `utils/` yang mengekspor beberapa fungsi diimpor sebagai namespace:
  `import * as Datetime from "@/utils/datetime.js"`.
- Tipe return eksplisit di **semua** fungsi, termasuk callback inline.
- Tanpa `any`; data mentah dari client bertipe `unknown` lalu dipersempit.
- JSDoc di tiap fungsi (tujuan, `@param nama - deskripsi`, `@returns`),
  tanpa `{Tipe}`. Komentar inline menjelaskan **mengapa**.
- Tanpa `console.log` debugging.

---

## 4. Template Per Lapisan (PostgreSQL)

Contoh: domain `story` (cerita milik pengguna). Semua contoh di bagian ini
lolos `tsc --noEmit` mode strict.

### 4.1 Tipe — `@types/globals.ts`

Tiga hal yang ditiru: tipe baris memakai nama kolom apa adanya; tipe input
**terpisah** dari tipe baris (hanya field yang boleh dikirim client);
`req.user` hanya berisi identitas inti.

```ts
/** Identitas pengguna hasil decode JWT. Hanya identitas inti, tanpa konteks yang bisa basi. */
export interface AuthUser {
  id: string;
}

declare global {
  namespace Express {
    interface Request {
      /** Diisi middleware `authorization.ts`. Kosong pada route publik. */
      user?: AuthUser;
    }
  }
}

/** Baris tabel `stories`. Nama field mengikuti nama kolom (snake_case). */
export type StoryData = {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: Date;
};

/** Input hasil validasi untuk membuat cerita (hanya field yang diizinkan). */
export type CreateStoryInput = {
  title: string;
  content: string;
};
```

### 4.2 Query — `queries/story.ts`

Yang ditiru:

- Semua nilai lewat placeholder `$1, $2, ...`.
- **Scoping eksplisit**: `WHERE id = $1 AND user_id = $2`. Resource orang
  lain dan resource yang tidak ada sama-sama menghasilkan `undefined`.
- Kolom spesifik di `SELECT`, tanpa `SELECT *`.
- Nama kolom dinamis (urutan, kolom yang diubah) **dipetakan lewat
  allowlist** konstan, tidak pernah berasal langsung dari input.
- Fungsi query tidak melempar `ResponseError`; keputusan 404 ada di service.
- **Waktu disimpan UTC, dikirim UTC.** Query mengembalikan `Date` apa
  adanya; service mengubahnya jadi ISO string UTC sebelum masuk response.
  Konversi ke zona perangkat dilakukan konsumen, bukan server.
- **Kolom `DATE` dikecualikan.** Tanggal tanpa jam (mis. tanggal lahir)
  dikirim sebagai teks `YYYY-MM-DD`; di PostgreSQL `<kolom_date>::text`.

```ts
import { pool } from '@/lib/pg.js';

import type { StoryData } from '@/@types/globals.js';

/** Kolom yang boleh diubah lewat `updateByIdAndOwner` (allowlist, bukan dari input). */
const UPDATABLE_COLUMNS = ['title', 'content'] as const;
type UpdatableColumn = (typeof UPDATABLE_COLUMNS)[number];

/** Kolom yang boleh dipakai untuk pengurutan; kunci = nilai dari client, nilai = nama kolom asli. */
const SORTABLE_COLUMNS = { created_at: 'created_at', title: 'title' } as const;
export type StorySortKey = keyof typeof SORTABLE_COLUMNS;

/**
 * Mengambil satu cerita milik pengguna tertentu.
 *
 * @param id - ID cerita.
 * @param userId - ID pemilik (dari `req.user`, bukan dari payload).
 * @returns cerita, atau `undefined` bila tidak ada ATAU bukan milik pengguna.
 */
export const findByIdAndOwner = async (
  id: string,
  userId: string,
): Promise<StoryData | undefined> => {
  const result = await pool.query<StoryData>(
    `
      SELECT id, user_id, title, content, created_at
        FROM stories
      WHERE id = $1 AND user_id = $2
    `,
    [id, userId],
  );
  return result.rows[0];
};

/**
 * Mengambil daftar cerita milik pengguna dengan paginasi.
 *
 * @param userId - ID pemilik.
 * @param options - batas, offset, kolom urut, dan arah urut (sudah divalidasi).
 * @returns daftar cerita.
 */
export const listByOwner = async (
  userId: string,
  options: {
    limit: number;
    offset: number;
    sortBy: StorySortKey;
    direction: 'asc' | 'desc';
  },
): Promise<StoryData[]> => {
  // Nama kolom/arah TIDAK boleh berasal langsung dari input: dipetakan
  // lewat allowlist. Semua NILAI tetap lewat placeholder.
  const column = SORTABLE_COLUMNS[options.sortBy];
  const direction = options.direction === 'asc' ? 'ASC' : 'DESC';
  const result = await pool.query<StoryData>(
    `
      SELECT id, user_id, title, content, created_at
        FROM stories
      WHERE user_id = $1
      ORDER BY ${column} ${direction}
      LIMIT $2 OFFSET $3
    `,
    [userId, options.limit, options.offset],
  );

  return result.rows;
};

/**
 * Menambah cerita baru.
 *
 * @param data - pemilik, judul, dan isi (sudah divalidasi).
 * @returns baris yang baru dibuat.
 */
export const insert = async (
  data: Pick<StoryData, 'user_id' | 'title' | 'content'>,
): Promise<StoryData> => {
  const result = await pool.query<StoryData>(
    `
      INSERT INTO stories 
        (
          user_id,
          title,
          content
        )
      VALUES ($1, $2, $3)
      RETURNING id, user_id, title, content, created_at
    `,
    [data.user_id, data.title, data.content],
  );

  const row = result.rows[0];

  if (!row) throw new Error('INSERT stories tidak mengembalikan baris');

  return row;
};

/**
 * Mengubah cerita milik pengguna; hanya kolom pada allowlist yang diproses.
 *
 * @param id - ID cerita.
 * @param userId - ID pemilik.
 * @param changes - field yang diubah (sudah divalidasi).
 * @returns baris setelah diubah, atau `undefined` bila tidak ada/bukan milik.
 */
export const updateByIdAndOwner = async (
  id: string,
  userId: string,
  changes: Partial<Pick<StoryData, UpdatableColumn>>,
): Promise<StoryData | undefined> => {
  const assignments: string[] = [];
  const values: unknown[] = [id, userId];
  for (const column of UPDATABLE_COLUMNS) {
    const value = changes[column];

    if (value !== undefined) {
      values.push(value);
      assignments.push(`${column} = $${values.length}`);
    }
  }

  if (assignments.length === 0) return findByIdAndOwner(id, userId);

  const result = await pool.query<StoryData>(
    `
      UPDATE stories
        SET ${assignments.join(', ')}
      WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, title, content, created_at
    `,
    values,
  );

  return result.rows[0];
};
```

### 4.3 Validator — `validators/inputs/` dan `validators/story.validator.ts`

Yang ditiru:

- Input mentah bertipe `unknown`; tipenya diperiksa, bukan diasumsikan.
- Validator domain **hanya mengambil field yang diizinkan** dan
  mengembalikan objek bertipe bersih. Ini mencegah mass assignment
  (`req.body` tidak pernah diteruskan mentah ke service atau query).
- `req.query` bisa berupa array atau objek bersarang (`?limit=1&limit=2`);
  tipenya diperiksa dan angkanya diberi batas maksimum.

```ts
/**
 * Memeriksa judul cerita. Murni cek bentuk, tanpa akses database.
 *
 * @param value - nilai mentah dari client (tipe tidak dipercaya).
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateTitle = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return 'Judul harus berupa teks.';

  const length = value.trim().length;
  if (length < 3 || length > 120) return 'Judul harus 3–120 karakter.';

  return undefined;
};

/**
 * Memeriksa isi cerita.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateContent = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return 'Isi harus berupa teks.';

  const length = value.trim().length;
  if (length < 1 || length > 20000) return 'Isi harus 1–20.000 karakter.';

  return undefined;
};

/**
 * Memeriksa format ID (contoh: UUID). Sesuaikan dengan tipe ID proyek.
 *
 * @param value - nilai mentah dari `req.params`.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateId = (value: unknown): string | undefined => {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof value !== 'string' || !uuid.test(value)) return 'ID tidak valid.';

  return undefined;
};
```

```ts
import { ResponseError } from '@/helpers/response-error.js';

import * as StoryInput from '@/validators/inputs/story.input.js';

import type { CreateStoryInput } from '@/@types/globals.js';

/**
 * Memvalidasi body pembuatan cerita dan hanya mengambil field yang
 * diizinkan (mencegah mass assignment).
 *
 * @param body - `req.body` mentah.
 * @returns input bersih bertipe `CreateStoryInput`.
 */
export const validateCreate = (body: unknown): CreateStoryInput => {
  const source = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const error =
    StoryInput.validateTitle(source['title']) ?? StoryInput.validateContent(source['content']);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return {
    title: String(source['title']).trim(),
    content: String(source['content']).trim(),
  };
};

/**
 * Memvalidasi parameter daftar (halaman, batas, urutan) dari query string.
 * Nilai `query` bisa berupa array/objek (`?limit=1&limit=2`), jadi tipenya
 * diperiksa, bukan diasumsikan string.
 *
 * @param query - `req.query` mentah.
 * @returns parameter bersih dengan batas maksimum.
 */
export const validateListQuery = (
  query: Record<string, unknown>,
): {
  limit: number;
  offset: number;
  sortBy: 'created_at' | 'title';
  direction: 'asc' | 'desc';
} => {
  const toInt = (value: unknown, fallback: number): number => {
    if (value === undefined) return fallback;

    if (typeof value !== 'string' || !/^\d{1,6}$/.test(value)) {
      throw new ResponseError(400, 'Input Tidak Valid', 'Parameter angka tidak valid.');
    }

    return Number(value);
  };

  const limit = Math.min(toInt(query['limit'], 20), 100);
  const page = Math.max(toInt(query['page'], 1), 1);
  const sortBy = query['sortBy'] === 'title' ? 'title' : 'created_at';
  const direction = query['direction'] === 'asc' ? 'asc' : 'desc';

  return { limit, offset: (page - 1) * limit, sortBy, direction };
};
```

### 4.4 Service — `services/story.service.ts`

Yang ditiru: pemilik **selalu dari sesi** (`userId`), tidak dari input;
tidak ada resource atau bukan milik → 404 dengan pesan yang sama; service
tidak menyentuh `req`/`res`; waktu dikirim ISO string UTC.

```ts
import { ResponseError } from '@/helpers/response-error.js';

import * as StoryQuery from '@/queries/story.js';

import type { CreateStoryInput, StoryData } from '@/@types/globals.js';

/**
 * Bentuk cerita yang dikirim ke response: waktu sebagai ISO string UTC.
 * Konsumen (web/mobile) yang mengonversi ke zona perangkat.
 */
export type StoryResponse = Omit<StoryData, 'created_at'> & {
  created_at: string;
};

/**
 * Mengubah baris cerita menjadi bentuk response (waktu ISO string UTC).
 *
 * @param row - baris dari query.
 * @returns cerita dengan `created_at` sebagai ISO string.
 */
const toStoryResponse = (row: StoryData): StoryResponse => ({
  ...row,
  created_at: row.created_at.toISOString(),
});

/**
 * Mengambil satu cerita milik pengguna.
 *
 * @param id - ID cerita.
 * @param userId - ID pengguna dari sesi.
 * @returns cerita dalam bentuk response. Melempar 404 bila tidak ada
 * ATAU bukan milik pengguna (pesan sama, supaya keberadaan resource
 * orang lain tidak bocor).
 */
export const getStory = async (id: string, userId: string): Promise<StoryResponse> => {
  const story = await StoryQuery.findByIdAndOwner(id, userId);
  if (!story) throw new ResponseError(404, 'Tidak Ditemukan', 'Cerita tidak ditemukan.');

  return toStoryResponse(story);
};

/**
 * Membuat cerita baru; pemilik selalu berasal dari sesi.
 *
 * @param userId - ID pengguna dari sesi.
 * @param input - input yang sudah divalidasi.
 * @returns cerita yang baru dibuat dalam bentuk response.
 */
export const createStory = async (
  userId: string,
  input: CreateStoryInput,
): Promise<StoryResponse> => {
  const story = await StoryQuery.insert({
    user_id: userId,
    title: input.title,
    content: input.content,
  });

  return toStoryResponse(story);
};
```

### 4.5 Controller — `controllers/story.controller.ts`

Yang ditiru: identitas dari `requireUser(req)`; ID dari `req.params`
divalidasi dulu; tidak ada logika bisnis; semua error lewat `next(err)`.

```ts
import { requireUser } from '@/helpers/auth-user.js';
import { ResponseError } from '@/helpers/response-error.js';

import * as StoryService from '@/services/story.service.js';
import * as StoryValidator from '@/validators/story.validator.js';
import * as StoryInput from '@/validators/inputs/story.input.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Mengambil satu cerita milik pengguna yang sedang masuk.
 *
 * @param req - request; `params.id` adalah ID cerita.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);

    const idError = StoryInput.validateId(req.params['id']);

    if (idError) throw new ResponseError(400, 'Input Tidak Valid', idError);

    const story = await StoryService.getStory(String(req.params['id']), user.id);

    res.status(200).json({
      title: 'Berhasil',
      message: 'Cerita berhasil diambil.',
      data: story,
    });
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Membuat cerita baru.
 *
 * @param req - request; body berisi `title` dan `content`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);

    const input = StoryValidator.validateCreate(req.body);

    const story = await StoryService.createStory(user.id, input);

    res.status(201).json({
      title: 'Berhasil',
      message: 'Cerita berhasil dibuat.',
      data: story,
    });
  } catch (err: unknown) {
    next(err);
  }
};
```

Helper `requireUser` (buat di `helpers/auth-user.ts` bila belum ada):

```ts
import { ResponseError } from '@/helpers/response-error.js';

import type { Request } from 'express';
import type { AuthUser } from '@/@types/globals.js';

/**
 * Mengambil identitas pengguna dari `req.user` (hasil middleware
 * autentikasi). Identitas tidak pernah diambil dari body/query/params.
 *
 * @param req - request Express.
 * @returns identitas pengguna yang sudah terautentikasi.
 */
export const requireUser = (req: Request): AuthUser => {
  if (!req.user) {
    throw new ResponseError(
      401,
      'Tidak Terautentikasi',
      'Sesi tidak valid. Silakan masuk kembali.',
    );
  }

  return req.user;
};
```

### 4.6 Route — `routes/story.route.ts`

```ts
import { Router } from 'express';
import { authorization } from '@/middlewares/authorization.js';

import * as StoryController from '@/controllers/story.controller.js';

const router = Router();

router.get('/:id', authorization, StoryController.getById);
router.post('/', authorization, StoryController.create);

export default router;
```

Endpoint yang rawan disalahgunakan (register, login, ubah kata sandi,
regenerasi kode recovery, autentikasi perangkat) wajib ditambah rate limiter
(6.4).

---

## 5. Pola Query yang Aman dan Benar

### 5.1 Parameterisasi

| Jangan                                                   | Gunakan                                                                                             |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `` `... WHERE id = '${id}'` `` (template literal/concat) | `"... WHERE id = $1"` dengan `[id]`                                                                 |
| `ORDER BY ${req.query.sort}`                             | Peta allowlist (`SORTABLE_COLUMNS`), lalu sisipkan hasil petanya                                    |
| `SET ${Object.keys(req.body)...}`                        | Daftar kolom allowlist (`UPDATABLE_COLUMNS`)                                                        |
| `LIMIT ${limit}` dari input mentah                       | `LIMIT $2` dengan nilai yang sudah divalidasi dan dibatasi                                          |
| `LIKE '%' + kata + '%'` disusun di SQL                   | `LIKE $1` dengan nilai `` `%${kata}%` `` (tanda `%`/`_` dari pengguna di-escape bila harus literal) |

Satu-satunya hal yang boleh disisipkan ke string SQL adalah **hasil
pemetaan allowlist konstan** (nama kolom, arah urutan), tidak pernah
nilai dari client.

### 5.2 Scoping dan Anti-Enumerasi

- Setiap query atas data milik pengguna memuat `user_id` di `WHERE`
  (lapisan ketiga di `SOUL.md` poin 5), meskipun service sudah memeriksa.
- Resource orang lain dan resource yang tidak ada → 404 dengan pesan
  yang sama. 403 hanya bila keberadaan resource memang boleh diketahui.
- Jangan mengembalikan kolom internal (hash password, token, dsb.):
  tulis daftar kolom di `SELECT`, dan bentuk objek respons dari field
  yang memang boleh keluar.

### 5.3 Atomik dan Transaksi

"Cek lalu tulis" di kode aplikasi adalah balapan. Jadikan **satu
statement** (cek di `WHERE`, lalu periksa `rowCount`), atau satu
transaksi bila melibatkan beberapa tabel.

Tambahkan `withTransaction` di `lib/pg.ts` bila belum ada (`pool` sudah ada di berkas itu):

```ts
import { Pool, type PoolClient } from 'pg';

import { env } from '@/config/env.js';

export const pool = new Pool({ connectionString: env.databaseUrl });

/**
 * Menjalankan beberapa query dalam satu transaksi: COMMIT bila sukses,
 * ROLLBACK bila ada exception (exception dilempar ulang ke pemanggil).
 *
 * @param work - fungsi yang menerima client transaksi; semua query di
 * dalamnya WAJIB memakai client ini, bukan `pool`.
 * @returns nilai kembalian `work`.
 */
export const withTransaction = async <T>(work: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await work(client);

    await client.query('COMMIT');

    return result;
  } catch (err: unknown) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
```

Contoh Sentra: mengambil command pending secara atomik. Dua proses yang
mencoba mengambil command yang sama tidak boleh berhasil dua-duanya.

```ts
import type { PoolClient } from 'pg';

/**
 * Mengambil command pending milik perangkat dan langsung menandainya
 * `sent` dalam satu statement, sehingga pengambilan tidak balapan.
 *
 * @param client - client transaksi dari `withTransaction`.
 * @param deviceId - ID perangkat.
 * @param limit - jumlah maksimum command per pengambilan.
 * @returns daftar command yang berhasil diklaim.
 */
export const claimPendingCommands = async (
  client: PoolClient,
  deviceId: string,
  limit: number,
): Promise<CommandRow[]> => {
  const result = await client.query<CommandRow>(
    `
      UPDATE commands
        SET status = 'sent', sent_at = now()
      WHERE id IN (
        SELECT id
          FROM commands
         WHERE device_id = $1
           AND status = 'pending'
           AND expires_at > now()
         ORDER BY created_at
         LIMIT $2
         FOR UPDATE SKIP LOCKED
      )
      RETURNING id, type, params, expires_at
    `,
    [deviceId, limit],
  );

  return result.rows;
};
```

Idempotensi telemetri: paket yang terkirim ulang tidak boleh menggandakan
data. Andalkan `UNIQUE (device_id, seq)` dan `ON CONFLICT DO NOTHING`, lalu
periksa `rowCount`.

```ts
await client.query(
  `
    INSERT INTO telemetry (device_id, seq, window_ms, recorded_at)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (device_id, seq) DO NOTHING
  `,
  [deviceId, seq, windowMs, recordedAt],
);
```

Aturan: semua query dalam transaksi memakai `client`, bukan `pool`;
exception apa pun (termasuk `ResponseError`) otomatis me-ROLLBACK lalu
diteruskan ke error handler global.

### 5.4 Paginasi dan Urutan

- Selalu ada batas maksimum (`limit` ≤ 100) dan nilai default; tidak ada
  endpoint daftar tanpa batas.
- Urutan memakai allowlist (lihat `listByOwner` di 4.2).
- Filter di database, bukan di JavaScript (`AGENT.md` 4.4).

### 5.5 Idempotensi

Operasi yang bisa terkirim ulang (command, telemetri, event) harus aman
dijalankan dua kali. Pilih salah satu:

- **Kunci unik alami** + `ON CONFLICT DO NOTHING` (mis. `(device_id, seq)`
  untuk telemetri).
- **ID command** yang disimpan perangkat; command dengan `id` sama tidak
  dieksekusi dua kali.
- **Kolom status** yang berubah atomik (`pending` → `sent` → `done`) dengan
  `WHERE status = ...`, bukan cek-lalu-tulis.

Jangan mengandalkan pengecekan di memori proses; dua request paralel atau
dua instance tetap bisa memproses hal yang sama.

### 5.6 Migrasi

Ikuti `AGENT.md` Bagian 7: ubah `schema.sql` + file migrasi baru
berurutan, jangan mengedit migrasi yang sudah dijalankan. Migrasi harus
aman untuk data yang sudah ada (kolom baru yang `NOT NULL` perlu default
atau tahap backfill). **Kolom waktu wajib UTC** (`timestamptz` di
PostgreSQL).

`schema.sql` menggambarkan DB baru dari nol, jadi **tidak** memakai
`IF NOT EXISTS`. Idempotensi (`IF NOT EXISTS`, `ADD COLUMN IF NOT
EXISTS`, dsb.) hanya dipakai di file `migrations/` yang dijalankan pada
DB yang sudah berisi.

### 5.7 Memvalidasi SQL Raw

Salah ketik pada `JOIN`/alias/nama kolom baru ketahuan saat query jalan.
Bila pengguna mengizinkan **database scratch lokal** (bukan production,
tanpa data asli) yang dibangun dari `schema.sql`/migrasi:

- PostgreSQL: `PREPARE nama AS <query>` atau `EXPLAIN <query>` (tanpa
  `ANALYZE`, karena `ANALYZE` mengeksekusi query).
- Hanya untuk query statis. Query yang dirakit dinamis (nama kolom dari
  allowlist) diuji per kombinasi yang mungkin.
- Lolos validasi berarti sintaks dan skema benar, **bukan** logikanya
  benar. Perintah dicek ke dokumentasi versi DB yang dipakai.
- Tanpa scratch database: baca ulang query terhadap `schema.sql` dan
  laporkan "belum divalidasi ke database".

---

## 6. Autentikasi dan Sesi

### 6.1 Verifikasi Token

Middleware `authorization.ts` hanya memverifikasi **identitas**; otorisasi
resource ada di service. Kunci algoritma yang diizinkan, periksa
`exp`, dan ambil secret dari `config/env.ts` (bukan `process.env` langsung
atau hardcode).

```ts
import jwt from 'jsonwebtoken';

import { env } from '@/config/env.js';
import { ResponseError } from '@/helpers/response-error.js';

import type { AuthUser } from '@/@types/globals.js';
import type { NextFunction, Request, Response } from 'express';

/**
 * Memverifikasi access token dan mengembalikan identitas di dalamnya.
 * Algoritma yang diizinkan DIKUNCI; tanpa itu token dengan algoritma lain
 * bisa lolos verifikasi.
 *
 * @param token - JWT dari header `Authorization`.
 * @param secret - secret penanda tangan (dari `config/env.ts`, bukan hardcode).
 * @returns identitas pengguna. Melempar 401 bila token tidak valid/kedaluwarsa.
 */
export const verifyAccessToken = (token: string, secret: string): AuthUser => {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw new ResponseError(401, 'Tidak Terautentikasi', 'Token tidak valid.');
    }

    return { id: payload.sub };
  } catch (err: unknown) {
    if (err instanceof ResponseError) throw err;

    throw new ResponseError(401, 'Tidak Terautentikasi', 'Token tidak valid atau kedaluwarsa.');
  }
};

/**
 * Middleware autentikasi: mengisi `req.user` atau menolak dengan 401.
 * Hanya memverifikasi IDENTITAS; otorisasi resource ada di service.
 *
 * @param req - request.
 * @param _res - response (tidak dipakai).
 * @param next - lanjut ke handler berikutnya atau meneruskan error.
 * @returns tidak ada.
 */
export const authorization = (req: Request, _res: Response, next: NextFunction): void => {
  try {
    const header = req.header('authorization');

    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) throw new ResponseError(401, 'Tidak Terautentikasi', 'Token tidak ditemukan.');

    req.user = verifyAccessToken(token, env.jwtSecret);

    next();
  } catch (err: unknown) {
    next(err);
  }
};
```

Access token berumur pendek; token hanya berisi identitas inti
(`SOUL.md` poin 8). Bila ada refresh token: dirotasi tiap pemakaian dan
bisa dicabut.

### 6.2 Password

- Hash dengan algoritma adaptif: **argon2id**, bcrypt, atau scrypt, dengan
  cost yang memadai. Bukan MD5/SHA-\* dan bukan enkripsi yang bisa dibalik.
- Pakai library hashing yang sudah ada di `package.json`. Bila belum ada,
  minta persetujuan sebelum menambah dependency.
- Setelah password diganti, sesi/token lama dicabut.
- Jangan pernah mencatat password atau hash-nya ke log.

### 6.3 Anti-Enumerasi

- Login gagal: satu pesan untuk semua penyebab ("Username atau kata sandi
  salah"), dengan alur kerja yang kurang lebih sama lamanya.
- Registrasi: jangan membocorkan username mana yang sudah terdaftar lewat
  pesan yang berbeda-beda; cukup pesan generik.
- Resource orang lain = resource tidak ada (404 yang sama).

### 6.4 Rate Limiter

- Tiru limiter yang sudah ada di `middlewares/<fitur>-limiter.ts`.
- Wajib di register, login, ubah kata sandi, regenerasi kode recovery, dan
  autentikasi perangkat.
- Kunci per IP; untuk login tambah kunci per identifier (username).
- Di belakang proxy/load balancer, `trust proxy` harus diset benar;
  kalau tidak, semua klien tampak satu IP atau IP bisa dipalsukan lewat
  header.
- Deployment multi-instance: counter di store bersama (database/Redis),
  bukan memori proses (`SOUL.md` poin 9 dan 11).

### 6.5 Autentikasi Perangkat

Perangkat IoT **tidak** memakai JWT. Identitasnya dibuktikan oleh tiga nilai
yang dikirim di header request:

| Header            | Isi                    | Sifat             |
| ----------------- | ---------------------- | ----------------- |
| `X-Device-Id`     | `DEVICE_ID`            | Publik, allowlist |
| `X-Dashboard-Id`  | `ID_DASHBOARD`         | Publik            |
| `X-Device-Secret` | `DASHBOARD_SECRET_KEY` | **Rahasia**       |

Aturan:

- Secret dibuat acak berentropi tinggi (minimal 32 byte) saat perangkat
  ditambahkan, ditampilkan **sekali**, lalu disimpan sebagai hash.
- Gunakan **hash deterministik** (SHA-256; boleh HMAC dengan pepper dari
  `config/env.ts` bila ingin lapisan tambahan) supaya secret bisa dicari
  lewat indeks unik. Jangan memakai argon2/bcrypt untuk secret ini: hash
  adaptif tidak bisa dipakai sebagai kunci pencarian.
- Hash secret diberi constraint **unik**; dua perangkat tidak boleh berbagi
  secret.
- `DEVICE_ID` harus terdaftar dan berstatus aktif (allowlist) **sebelum**
  data diproses.
- Cocokkan ketiga nilai: device terdaftar, dashboard cocok, hash secret
  cocok. Gagal → 401 dengan pesan generik.
- Secret tidak boleh masuk URL, query string, log, atau pesan error.
- Rate limit percobaan autentikasi perangkat per IP dan per `DEVICE_ID`.
- Rotasi secret = ganti hash di baris perangkat itu saja; `DEVICE_ID` dan
  `ID_DASHBOARD` tidak berubah.

```ts
import { createHash } from 'node:crypto';

/**
 * Menghitung hash secret perangkat untuk disimpan dan dicari.
 * Deterministik supaya bisa dipakai sebagai kunci indeks unik.
 *
 * @param secret - secret mentah dari header perangkat.
 * @returns hash hex yang disimpan di kolom `dashboard_secret_hash`.
 */
export const hashDeviceSecret = (secret: string): string =>
  createHash('sha256').update(secret).digest('hex');
```

Middleware `device-authorization.ts` hanya memverifikasi identitas perangkat
dan mengisi konteks perangkat (mis. `req.device`), bukan aturan bisnis.
Keputusan boleh/tidak memproses data tetap di `services/`.

### 6.6 Kode Recovery Akun

- Dibuat acak, ditampilkan **sekali**, disimpan sebagai hash (SHA-256).
- Tidak dipakai untuk login pada tahap demo; hanya cadangan milik pengguna.
- Regenerasi wajib memverifikasi kata sandi saat ini, lalu mengganti hash
  lama. Kode lama otomatis tidak berlaku.
- Kode tidak boleh dikirim lewat response selain saat dibuat/diregenerasi.
- Alur _memakai_ kode recovery (reset kata sandi) belum dibuat.

---

## 7. WebSocket dan Job

### 7.1 WebSocket

Sentra memakai WebSocket **satu arah server → dashboard** untuk telemetri live
dan status perangkat. Perangkat IoT tidak memakai WebSocket; perintah dari
dasbor tetap lewat REST.

- Autentikasi dilakukan saat handshake (JWT), bukan lewat payload event.
- Koneksi hanya boleh menerima data perangkat milik pengguna tersebut;
  scoping dicek saat langganan, bukan hanya saat koneksi dibuka.
- Server tidak menerima event yang mengubah resource lewat WebSocket pada
  tahap demo — semua aksi tetap REST supaya validasi dan otorisasi satu jalur.
- Kirim pesan ringkas (hanya field yang ditampilkan), batasi laju pesan per
  koneksi, dan putuskan koneksi yang tidak aktif.
- State koneksi di memori hanya untuk koneksi itu sendiri; data yang harus
  bertahan hidup disimpan di database.

### 7.2 Job / Cron

- Job bersifat **idempoten**: aman dijalankan ulang atau dua kali.
- Multi-instance: kunci di database (mis. advisory lock atau
  `SELECT ... FOR UPDATE SKIP LOCKED`) supaya satu job tidak jalan
  ganda; jangan mengandalkan variabel di memori.
- Gagal → dicatat ke log tanpa data sensitif dan tidak menjatuhkan
  proses.

---

## 8. Konfigurasi, Log, dan Test

### 8.1 Konfigurasi

- Semua nilai env dibaca lewat `config/env.ts`, tidak tersebar sebagai
  `process.env.X` di seluruh kode. Env wajib diperiksa saat startup
  (gagal cepat).
- Objek konfigurasi diekspor dengan nama **lowercase** (`env`), selaras
  dengan aturan penamaan `lib/`/`config/` di `STRUCTURE.md`
  (camelCase, bukan SCREAMING_CASE). Field-nya juga camelCase
  (`env.databaseUrl`, `env.jwtSecret`).
- `env` menyediakan **boolean turunan** (`isProduction`,
  `isDevelopment`, `isTest`) dihitung **sekali** di `config/env.ts`,
  supaya perbandingan `process.env.NODE_ENV !== "production"` tidak
  ditulis ulang di tiap berkas (mis. konfigurasi `trust proxy`, opsi
  cookie, logger). Field mentah (`env.nodeEnv`) tetap tersedia untuk
  kasus yang butuh nilai aslinya.
- Jangan menulis nilai env asli ke kode, komentar, atau log
  (`AGENT.md` Bagian 6).

```ts
// config/env.ts

/**
 * Membaca env wajib; gagal cepat bila kosong.
 *
 * @param name - nama variabel.
 * @returns nilai variabel.
 */
const required = (name: string): string => {
  const value = process.env[name];

  if (!value) throw new Error(`Environment variable ${name} wajib diisi.`);

  return value;
};

const nodeEnv = process.env['NODE_ENV'] ?? 'development';

export const env = {
  // Field mentah — dipakai bila nilai aslinya memang dibutuhkan.
  nodeEnv,
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),

  // Boolean turunan — dipanggil di tempat lain, bukan dibandingkan
  // ulang (`env.isProduction`, bukan `env.nodeEnv === "production"`).
  isProduction: nodeEnv === 'production',
  isDevelopment: nodeEnv === 'development',
  isTest: nodeEnv === 'test',
} as const;
```

### 8.2 Logging

- Pakai logger proyek. Dilarang `console.log` debugging.
- Jangan mencatat password, token, header `Authorization`, body penuh
  endpoint auth, atau data pribadi.
- Log menyimpan detail internal; response ke client hanya pesan generik.

### 8.3 Test

- Letakkan di samping kode yang diuji (`*.test.ts`), pakai framework
  yang sudah ada di `package.json` (`AGENT.md` 4.5).
- Prioritas: logika murni tanpa database. Contoh yang layak diuji:
  - validator: tipe salah, terlalu panjang, array pada `query`, field
    ekstra diabaikan;
  - `hashDeviceSecret`: deterministik (secret sama → hash sama), secret
    berbeda → hash berbeda;
  - kalkulasi di service dan helper;
  - `utils/datetime.ts`: `toIsoUtc` menghasilkan ISO string berakhiran
    `Z`, `formatLocal` (bila ada di server untuk log/laporan) memakai
    `timeZone` eksplisit agar deterministik.
- Test harus menguji perilaku nyata, bukan sekadar "fungsi tidak error".

---

## 9. Jangan → Gunakan (Ringkas)

| Jangan                                                  | Gunakan                                                     |
| ------------------------------------------------------- | ----------------------------------------------------------- |
| Nilai input di-concat ke string SQL                     | Placeholder + allowlist untuk nama kolom                    |
| `req.body` mentah masuk query / `UPDATE`                | Validator domain yang mengambil field satu per satu         |
| `owner_id`/kredensial/status dari body                  | `req.user` dan nilai dari database                          |
| Controller memanggil `queries/`                         | Controller → service → query                                |
| `res.status(...)` di service                            | Service melempar `ResponseError`                            |
| `try/catch` di controller yang membentuk response error | `catch (err: unknown) { next(err); }`                       |
| `SELECT *`                                              | Daftar kolom eksplisit                                      |
| 403 untuk resource orang lain                           | 404 yang sama dengan resource tidak ada                     |
| `jwt.verify(token, secret)` tanpa opsi                  | `jwt.verify(token, secret, { algorithms: [...] })`          |
| Bandingkan token/secret dengan `===`                    | `timingSafeEqual`                                           |
| Secret perangkat disimpan mentah / di URL               | Hash deterministik + header, tampilkan sekali               |
| Counter rate limit di memori (multi-instance)           | Store bersama                                               |
| `process.env["X"]` langsung di tengah kode              | `env.<field>` dari `config/env.ts`                          |
| `ENV` SCREAMING_CASE / `nodeEnv !== "production"`       | `env` lowercase dengan boolean turunan (`env.isProduction`) |
| Daftar tanpa batas                                      | `limit` default + maksimum                                  |
| `any`, `console.log`, komentar bahasa campuran          | `unknown` + penyempitan tipe, logger, bahasa utama proyek   |
| Konfigurasi/instance library di `helpers/`              | `lib/<nama>.ts` (mis. `lib/pg.ts`, `lib/ws.ts`)             |
| Fungsi murni generik di `lib/`                          | `utils/<nama>.ts` (mis. `utils/datetime.ts`)                |
| Menyimpan waktu lokal / offset hardcode (`+07:00`)      | Simpan UTC, response ISO string UTC, konversi di konsumen   |
| `TIMESTAMP`/`timestamp` tanpa UTC yang eksplisit        | `timestamptz` (PostgreSQL)                                  |

---

## 10. Self-Check Sebelum Melapor

Periksa diff sendiri terhadap daftar ini. Item yang tidak berlaku ditulis
"N/A", bukan dilewati.

- [ ] Urutan lapisan benar; controller tidak menyentuh query;
      service tidak menyentuh `res`.
- [ ] Berkas baru ditaruh di folder yang benar: `lib/` hanya
      konfigurasi/instance library; `utils/` fungsi murni generik;
      `helpers/` fungsi murni yang mengenal domain (`STRUCTURE.md`
      bagian "Batas folder `lib/`, `utils/`, dan `helpers/`").
- [ ] Semua nilai dari luar masuk query lewat placeholder; nama kolom
      dinamis hanya dari allowlist.
- [ ] Query atas data pengguna ter-scope (`user_id`/`owner_id`) dan
      memilih kolom spesifik.
- [ ] Identitas dan pemilik dari `req.user`; tidak ada nilai penentu
      (pemilik, kredensial, status) dari body.
- [ ] Tidak ada `req.body`/`req.query` mentah masuk ke service atau query;
      tipe `query`/`params` diperiksa (array/objek ditolak).
- [ ] Operasi cek-lalu-tulis sudah atomik; transaksi memakai `client`.
- [ ] Aksi command/telemetri punya idempotensi.
- [ ] Waktu di database UTC (`timestamptz` di PostgreSQL); response API ISO
      string UTC; tidak ada offset hardcode (`+07:00`). Kolom `DATE` dikirim
      sebagai teks `YYYY-MM-DD`.
- [ ] Error dilempar sebagai `ResponseError` dengan status benar (Bagian
      2); `catch` hanya `next(err)`; tidak ada detail internal di response.
- [ ] Resource orang lain dan tidak ada → 404 sama; tidak ada
      enumerasi lewat pesan atau status.
- [ ] Endpoint sensitif punya rate limiter; JWT mengunci algoritma;
      secret perangkat, kode recovery, dan token diperlakukan sesuai
      Bagian 6.
- [ ] Env dibaca lewat `env` (`config/env.ts`), bukan `process.env.X`
      tersebar; cek environment pakai boolean turunan
      (`env.isProduction`), bukan perbandingan string berulang.
- [ ] Daftar punya `limit` maksimum dan urutan dari allowlist.
- [ ] Tidak ada `any`, `console.log`, secret, atau data sensitif di log.
- [ ] Setiap fungsi punya tipe return eksplisit dan JSDoc sesuai `AGENT.md`.
- [ ] SQL raw baru sudah divalidasi ke DB scratch, atau dicatat "belum
      divalidasi".
- [ ] `tsc --noEmit`, lint, dan test relevan lolos.
- [ ] Penyimpangan pola lama yang ditemukan (bukan bagian tugas)
      **dilaporkan**, tidak diubah diam-diam (`AGENT.md` Bagian 8).
