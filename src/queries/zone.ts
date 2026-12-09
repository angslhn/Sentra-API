import { pool } from '@/lib/pg.js';

import type { CreateZoneInput, UpdateZoneInput, ZoneData, ZoneKind } from '@/@types/globals.js';

/** Kolom zona yang dipakai untuk response. */
const COLUMNS = 'id, user_id, name, kind, created_at, updated_at';

/**
 * Mengambil daftar zona milik pengguna.
 *
 * @param userId - ID pemilik.
 * @param options - batas dan offset yang sudah divalidasi.
 * @returns daftar zona terurut nama.
 */
export const listByOwner = async (
  userId: string,
  options: { limit: number; offset: number },
): Promise<ZoneData[]> => {
  const result = await pool.query<ZoneData>(
    `
      SELECT ${COLUMNS}
        FROM zones
       WHERE user_id = $1
       ORDER BY name ASC
       LIMIT $2 OFFSET $3
    `,
    [userId, options.limit, options.offset],
  );

  return result.rows;
};

/**
 * Mengambil satu zona milik pengguna.
 *
 * @param id - ID zona.
 * @param userId - ID pemilik.
 * @returns zona, atau `undefined` bila tidak ada/bukan milik pengguna.
 */
export const findByIdAndOwner = async (
  id: string,
  userId: string,
): Promise<ZoneData | undefined> => {
  const result = await pool.query<ZoneData>(
    `
      SELECT ${COLUMNS}
        FROM zones
       WHERE id = $1 AND user_id = $2
    `,
    [id, userId],
  );

  return result.rows[0];
};

/**
 * Menambah zona baru.
 *
 * @param userId - ID pemilik dari sesi.
 * @param input - nama dan jenis zona yang sudah divalidasi.
 * @returns baris zona yang baru dibuat.
 */
export const insert = async (userId: string, input: CreateZoneInput): Promise<ZoneData> => {
  const result = await pool.query<ZoneData>(
    `
      INSERT INTO zones (user_id, name, kind)
      VALUES ($1, $2, $3)
      RETURNING ${COLUMNS}
    `,
    [userId, input.name, input.kind],
  );

  const row = result.rows[0];

  if (!row) throw new Error('INSERT zones tidak mengembalikan baris');

  return row;
};

/**
 * Mengubah zona milik pengguna. Hanya kolom pada allowlist yang diproses.
 *
 * @param id - ID zona.
 * @param userId - ID pemilik.
 * @param changes - field yang diubah (sudah divalidasi).
 * @returns baris setelah diubah, atau `undefined` bila tidak ada/bukan milik.
 */
export const updateByIdAndOwner = async (
  id: string,
  userId: string,
  changes: UpdateZoneInput,
): Promise<ZoneData | undefined> => {
  const assignments: string[] = [];
  const values: unknown[] = [id, userId];

  if (changes.name !== undefined) {
    values.push(changes.name);
    assignments.push(`name = $${values.length}`);
  }

  if (changes.kind !== undefined) {
    values.push(changes.kind satisfies ZoneKind);
    assignments.push(`kind = $${values.length}`);
  }

  if (assignments.length === 0) return findByIdAndOwner(id, userId);

  const result = await pool.query<ZoneData>(
    `
      UPDATE zones
         SET ${assignments.join(', ')}, updated_at = now()
       WHERE id = $1 AND user_id = $2
       RETURNING ${COLUMNS}
    `,
    values,
  );

  return result.rows[0];
};

/**
 * Menghapus zona milik pengguna. Perangkat di zona tersebut tidak dihapus;
 * `zone_id`-nya menjadi `NULL` lewat FK `ON DELETE SET NULL`.
 *
 * @param id - ID zona.
 * @param userId - ID pemilik.
 * @returns `true` bila ada baris terhapus.
 */
export const deleteByIdAndOwner = async (id: string, userId: string): Promise<boolean> => {
  const result = await pool.query('DELETE FROM zones WHERE id = $1 AND user_id = $2', [id, userId]);

  return (result.rowCount ?? 0) > 0;
};
